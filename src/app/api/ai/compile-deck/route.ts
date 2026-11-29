import { NextRequest, NextResponse } from 'next/server';
import {
  generateGeminiJson,
  resolveGeminiKey,
  sanitizeMermaidCode,
} from '@/lib/geminiServer';
import { detectExamEmphasis } from '@/lib/slideMatcher';
import type {
  KeyTerm,
  Language,
  PptSlideType,
  SlideRecommendations,
  SlideVisualMeta,
  VisualScene,
} from '@/types/echo';

interface RawTranscriptItem {
  text: string;
  start_sec: number;
  end_sec?: number;
  is_important?: boolean;
}

interface CompileDeckBody {
  roomTitle?: string;
  transcripts?: RawTranscriptItem[];
  lang?: Language;
}

export interface CompiledDeckSlide {
  slideNumber: number;
  smartTitle: string;
  summaryBullets: string[];
  keyTerm: KeyTerm;
  mermaidCode: string;
  recommendations: SlideRecommendations;
  isExamImportant: boolean;
  startTimestampSec: number;
  rawExcerpt: string;
  visualMeta: SlideVisualMeta;
}

const VALID_SCENES = new Set<VisualScene>([
  'concept_intro',
  'compare_vs',
  'process_steps',
  'database_tables',
  'warning_trap',
  'network_graph',
  'analogy_story',
  'summary_trophy',
]);

const VALID_TYPES = new Set<PptSlideType>([
  'cover',
  'concept',
  'comparison',
  'process',
  'warning',
  'summary',
]);

function chunkTranscriptForLongLecture(
  items: RawTranscriptItem[],
  maxChunkChars = 9500
): Array<{ startSec: number; text: string }> {
  const chunks: Array<{ startSec: number; text: string }> = [];
  let buf: string[] = [];
  let len = 0;
  let chunkStart = items[0]?.start_sec ?? 0;

  for (const item of items) {
    const line = `[${Math.round(item.start_sec)}s] ${item.text.trim()}`;
    if (len + line.length > maxChunkChars && buf.length > 0) {
      chunks.push({ startSec: chunkStart, text: buf.join('\n') });
      buf = [];
      len = 0;
      chunkStart = item.start_sec;
    }
    buf.push(line);
    len += line.length + 1;
  }

  if (buf.length > 0) {
    chunks.push({ startSec: chunkStart, text: buf.join('\n') });
  }
  return chunks;
}

function buildFallbackDeck(
  roomTitle: string,
  transcripts: RawTranscriptItem[],
  lang: Language
): CompiledDeckSlide[] {
  const safeItems =
    transcripts.length > 0
      ? transcripts
      : [
          {
            text:
              lang === 'en'
                ? 'Core lecture summary generated from the live session.'
                : 'Ringkasan inti kuliah dari rekaman sesi live.',
            start_sec: 0,
          },
        ];

  const slideCount = Math.min(6, Math.max(3, safeItems.length));
  const perSlide = Math.max(1, Math.ceil(safeItems.length / slideCount));
  const scenes: VisualScene[] = [
    'concept_intro',
    'process_steps',
    'compare_vs',
    'warning_trap',
    'analogy_story',
    'summary_trophy',
  ];
  const types: PptSlideType[] = ['cover', 'process', 'comparison', 'warning', 'concept', 'summary'];

  const slides: CompiledDeckSlide[] = [];
  for (let i = 0; i < slideCount; i++) {
    const slice = safeItems.slice(i * perSlide, (i + 1) * perSlide);
    if (slice.length === 0) break;
    const joined = slice.map((s) => s.text).join(' ');
    const sentences = joined
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 8);

    const startSec = Number(slice[0].start_sec || 0);
    const scene = i === slideCount - 1 ? 'summary_trophy' : scenes[i % scenes.length];
    const slideType = i === slideCount - 1 ? 'summary' : types[i % types.length];

    slides.push({
      slideNumber: i + 1,
      smartTitle:
        i === 0
          ? roomTitle || (lang === 'en' ? 'Lecture Overview' : 'Ringkasan Kuliah')
          : sentences[0]?.slice(0, 58).replace(/[.!?]+$/, '') ||
            (lang === 'en' ? `Key Topic ${i + 1}` : `Materi Inti ${i + 1}`),
      summaryBullets:
        sentences.length > 0
          ? sentences.slice(0, 3).map((s) => (s.length > 200 ? `${s.slice(0, 197)}...` : s))
          : [joined.slice(0, 200)],
      keyTerm: {
        term: lang === 'en' ? `Core Concept #${i + 1}` : `Konsep Inti #${i + 1}`,
        definition: sentences[0] || joined.slice(0, 120),
      },
      mermaidCode: sanitizeMermaidCode(
        lang === 'en'
          ? `flowchart TD\n  A["Topic ${i + 1}"] --> B["Core Rule"]\n  B --> C["Key Takeaway"]`
          : `flowchart TD\n  A["Topik ${i + 1}"] --> B["Aturan Inti"]\n  B --> C["Kesimpulan"]`,
        lang
      ),
      recommendations:
        lang === 'en'
          ? {
              prerequisite: 'Review the opening definition before practicing.',
              askLecturerQuestion: 'Could you share one real-world edge case for this topic?',
              nextStudyTopic: 'Practice exercises & review quiz',
            }
          : {
              prerequisite: 'Pahami definisi dasar pada awal pembahasan terlebih dahulu.',
              askLecturerQuestion: 'Pak/Bu, contoh kasus nyata paling sering dari konsep ini apa?',
              nextStudyTopic: 'Latihan soal & kuis review',
            },
      isExamImportant: slice.some((s) => s.is_important || detectExamEmphasis(s.text, lang)),
      startTimestampSec: startSec,
      rawExcerpt: joined.slice(0, 400),
      visualMeta: {
        slideType,
        visualScene: scene,
        visualLabels: [
          lang === 'en' ? `Part ${i + 1}` : `Bagian ${i + 1}`,
          lang === 'en' ? 'Core Idea' : 'Ide Inti',
          lang === 'en' ? 'Takeaway' : 'Intisari',
        ],
        mascotTip:
          lang === 'en'
            ? 'Remember the main takeaway before moving to the next slide!'
            : 'Ingat poin intinya sebelum lanjut ke slide berikutnya!',
        analogy:
          lang === 'en'
            ? 'Think of this step like organizing a clear study checklist before an exam.'
            : 'Bayangkan seperti menyusun checklist belajar yang urut agar tidak ada langkah terlewat.',
        isCompiledPpt: true,
        isCoreMaterial: true,
        sourceLang: lang,
      },
    });
  }

  return slides;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CompileDeckBody;
    const roomTitle = (body.roomTitle || 'EchoLecture Session').trim();
    const transcripts = Array.isArray(body.transcripts)
      ? body.transcripts.filter((t) => t?.text && t.text.trim().length > 0)
      : [];
    const lang: Language = body.lang === 'en' ? 'en' : 'id';

    if (transcripts.length === 0) {
      return NextResponse.json({ error: 'No transcript segments to compile' }, { status: 400 });
    }

    const apiKey = resolveGeminiKey(req.headers.get('x-gemini-key'));
    const langRule =
      lang === 'en'
        ? 'CRITICAL: Regardless of whether the lecturer spoke in Indonesian or English, write the ENTIRE PPT slide deck strictly in clear, engaging English.'
        : 'WAJIB: Meskipun dosen berbicara dalam Bahasa Inggris atau campur, tulis SELURUH deck PPT secara eksklusif dalam Bahasa Indonesia yang jernih, menarik, dan mudah dipahami.';

    // Map-Reduce compression for very long 2-3 hour lectures (>11,000 chars)
    const chunks = chunkTranscriptForLongLecture(transcripts, 9500);
    let sourceMaterialForDeck = chunks.map((c) => c.text).join('\n');

    if (chunks.length > 1 && apiKey) {
      const chapterSummaries: string[] = [];
      for (let idx = 0; idx < chunks.length; idx++) {
        const ch = chunks[idx];
        const mapPrompt = `Compress Chapter ${idx + 1} (starting at ${Math.round(ch.startSec)}s) of a long university lecture transcript into detailed structured topic notes preserving exact timestamps [Xs], technical terms, examples, and exam hints.
${langRule}

Transcript chunk:
${ch.text}

Return ONLY JSON: { "chapterDigest": "Concise structured bullet notes with [Xs] timestamps" }`;

        const mapOut = await generateGeminiJson<{ chapterDigest?: string }>(apiKey, mapPrompt);
        chapterSummaries.push(
          `--- CHAPTER ${idx + 1} (start ${Math.round(ch.startSec)}s) ---\n${
            mapOut?.chapterDigest || ch.text.slice(0, 2200)
          }`
        );
      }
      sourceMaterialForDeck = chapterSummaries.join('\n\n');
    }

    const targetSlideCount = Math.min(10, Math.max(4, Math.min(8, transcripts.length + 2)));

    const reducePrompt = `You are EchoLecture's Presentation Deck Designer. Turn this full timestamped lecture transcript into a clean, engaging, easy-to-understand visual PPT slide deck (${targetSlideCount} slides, between 4 and 10 slides) that students love studying from!
${langRule}

Structure the deck like an awesome educational presentation:
- Slide 1 ("cover"): Clear overview of what the lecture covers & why it matters.
- Middle slides ("concept", "comparison", "process", "warning"): Break the lecture into logical, digestible visual slides — strip filler chatter, focus ONLY on core material!
- Final slide ("summary"): Crisp exam recap & key takeaways.

Choose the best "visualScene" from ONLY these exact IDs:
"concept_intro" | "compare_vs" | "process_steps" | "database_tables" | "warning_trap" | "network_graph" | "analogy_story" | "summary_trophy"

Course Title: ${roomTitle}
Timestamped Lecture Content:
${sourceMaterialForDeck.slice(0, 18000)}

Return ONLY valid JSON:
{
  "slides": [
    {
      "slideNumber": 1,
      "slideType": "cover",
      "smartTitle": "Punchy 4-8 word slide headline",
      "summaryBullets": ["Complete concise takeaway sentence 1 (10-18 words, never truncate with ellipsis)", "Complete sentence 2", "Complete sentence 3"],
      "keyTerm": { "term": "Main Keyword", "definition": "Clear 1-sentence meaning" },
      "analogy": "1 relatable everyday analogy making this slide effortless to understand",
      "mermaidCode": "Valid Mermaid flowchart TD (3-4 nodes max, quoted labels like A[\"Step\"])",
      "recommendations": {
        "prerequisite": "1 short prerequisite note",
        "askLecturerQuestion": "1 smart question to ask the lecturer",
        "nextStudyTopic": "Short keywords to practice next"
      },
      "isExamImportant": false,
      "startTimestampSec": 0,
      "rawExcerpt": "Short 1-sentence excerpt from the lecturer matching this slide",
      "visualScene": "concept_intro",
      "visualLabels": ["Short Label 1 (2-4 words)", "Short Label 2", "Short Label 3"],
      "mascotTip": "Short cute 1-sentence study tip from Bloxy explaining the trick to remember this slide"
    }
  ]
}`;

    interface RawAiSlide {
      slideNumber?: number;
      slideType?: PptSlideType;
      smartTitle?: string;
      summaryBullets?: string[];
      keyTerm?: KeyTerm;
      analogy?: string;
      mermaidCode?: string;
      recommendations?: SlideRecommendations;
      isExamImportant?: boolean;
      startTimestampSec?: number;
      rawExcerpt?: string;
      visualScene?: VisualScene;
      visualLabels?: string[];
      mascotTip?: string;
    }

    const aiDeck = await generateGeminiJson<{ slides?: RawAiSlide[] }>(apiKey, reducePrompt);
    const fallbackSlides = buildFallbackDeck(roomTitle, transcripts, lang);

    if (!aiDeck?.slides || !Array.isArray(aiDeck.slides) || aiDeck.slides.length === 0) {
      return NextResponse.json({
        slides: fallbackSlides,
        chapterCount: chunks.length,
        poweredBy: 'smart-fallback',
      });
    }

    const normalizedSlides: CompiledDeckSlide[] = aiDeck.slides.slice(0, 12).map((s, idx) => {
      const fb = fallbackSlides[idx % fallbackSlides.length];
      const scene: VisualScene =
        s.visualScene && VALID_SCENES.has(s.visualScene)
          ? s.visualScene
          : fb.visualMeta.visualScene || 'concept_intro';
      const slideType: PptSlideType =
        s.slideType && VALID_TYPES.has(s.slideType)
          ? s.slideType
          : fb.visualMeta.slideType || 'concept';

      return {
        slideNumber: idx + 1,
        smartTitle: s.smartTitle?.trim() || fb.smartTitle,
        summaryBullets:
          Array.isArray(s.summaryBullets) && s.summaryBullets.length > 0
            ? s.summaryBullets.slice(0, 4).map(String)
            : fb.summaryBullets,
        keyTerm:
          s.keyTerm?.term && s.keyTerm?.definition
            ? { term: String(s.keyTerm.term), definition: String(s.keyTerm.definition) }
            : fb.keyTerm,
        mermaidCode: sanitizeMermaidCode(s.mermaidCode || fb.mermaidCode, lang),
        recommendations: s.recommendations?.askLecturerQuestion
          ? {
              prerequisite: String(s.recommendations.prerequisite || fb.recommendations.prerequisite),
              askLecturerQuestion: String(s.recommendations.askLecturerQuestion),
              nextStudyTopic: String(s.recommendations.nextStudyTopic || fb.recommendations.nextStudyTopic),
            }
          : fb.recommendations,
        isExamImportant: Boolean(s.isExamImportant),
        startTimestampSec: Number(s.startTimestampSec ?? fb.startTimestampSec ?? 0),
        rawExcerpt: String(s.rawExcerpt || fb.rawExcerpt),
        visualMeta: {
          slideType,
          visualScene: scene,
          visualLabels:
            Array.isArray(s.visualLabels) && s.visualLabels.length > 0
              ? s.visualLabels.slice(0, 3).map((v) => String(v).slice(0, 32))
              : fb.visualMeta.visualLabels,
          mascotTip: s.mascotTip?.trim() || fb.visualMeta.mascotTip,
          analogy: s.analogy?.trim() || fb.visualMeta.analogy,
          isCompiledPpt: true,
          isCoreMaterial: true,
          sourceLang: lang,
        },
      };
    });

    return NextResponse.json({
      slides: normalizedSlides,
      chapterCount: chunks.length,
      poweredBy: 'gemini-flash-lite',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to compile lecture PPT deck' },
      { status: 500 }
    );
  }
}
