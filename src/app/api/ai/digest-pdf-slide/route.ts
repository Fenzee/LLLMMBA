import { NextRequest, NextResponse } from 'next/server';
import {
  fallbackAutoSlide,
  generateGeminiJson,
  resolveGeminiKey,
  sanitizeMermaidCode,
  type AutoSlideOutput,
} from '@/lib/geminiServer';
import type { Language, PptSlideType, SlideVisualMeta, VisualScene } from '@/types/echo';

interface DigestPdfBody {
  rawText?: string;
  slideNumber?: number;
  roomTitle?: string;
  lang?: Language;
}

interface DigestAiPayload extends Partial<AutoSlideOutput> {
  isCoreMaterial?: boolean;
  visualScene?: VisualScene;
  visualLabels?: string[];
  mascotTip?: string;
  slideType?: PptSlideType;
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

function pickFallbackScene(text: string): VisualScene {
  const lower = text.toLowerCase();
  if (/sql|join|table|tabel|database|query|group by|select/.test(lower)) return 'database_tables';
  if (/vs|versus|perbedaan|berbeda|compare|dibanding/.test(lower)) return 'compare_vs';
  if (/gagal|error|jebakan|hati-hati|warning|salah|penting|ujian/.test(lower)) return 'warning_trap';
  if (/graph|graf|tree|node|dijkstra|network|jaringan/.test(lower)) return 'network_graph';
  if (/langkah|step|proses|alur|flowchart|tahap/.test(lower)) return 'process_steps';
  return 'concept_intro';
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as DigestPdfBody;
    const rawText = (body.rawText || '').trim();
    const slideNumber = Number(body.slideNumber || 1);
    const roomTitle = (body.roomTitle || '').trim();
    const lang: Language = body.lang === 'en' ? 'en' : 'id';

    if (!rawText) {
      return NextResponse.json({ error: 'rawText is required' }, { status: 400 });
    }

    const apiKey = resolveGeminiKey(req.headers.get('x-gemini-key'));
    const langRule =
      lang === 'en'
        ? 'CRITICAL LANGUAGE RULE: Even if the PDF text is in Indonesian, TRANSLATE and write EVERY single output field strictly in natural, crisp English.'
        : 'ATURAN BAHASA WAJIB: Meskipun teks PDF berbahasa Inggris, TERJEMAHKAN dan tulis SELURUH field output secara eksklusif dalam Bahasa Indonesia yang jernih dan mudah dipahami (istilah teknis baku boleh dipertahankan).';

    const prompt = `You are EchoLecture, a university study co-pilot that strips away clutter from dense lecture PDFs and extracts ONLY the core learning material.
${langRule}

Rules:
- COMPLETELY IGNORE page numbers, repeated document headers/footers, code line numbers, raw data table rows, and filler text.
- Focus 100% on the core concept, rule, or takeaway that a student must understand from this slide.
- Keep bullets super concise (max 16 words each, 3 to 4 bullets).

Course Title: ${roomTitle || 'University Lecture'}
PDF Page Number: ${slideNumber}
Extracted PDF Page Text:
"""
${rawText.slice(0, 3500)}
"""

Return ONLY valid JSON:
{
  "isCoreMaterial": true,
  "smartTitle": "Clean, topic-specific 4-8 word heading (NEVER the document header or page number)",
  "summaryBullets": ["Core takeaway 1", "Core takeaway 2", "Core takeaway 3"],
  "keyTerm": { "term": "Primary concept/keyword", "definition": "Simple 1-sentence explanation" },
  "mermaidCode": "Valid Mermaid flowchart TD (3-4 nodes max, always quote labels like A[\"Step\"]) explaining the concept",
  "recommendations": {
    "prerequisite": "1 short sentence on prerequisite concept",
    "askLecturerQuestion": "1 thoughtful question a student can ask about this page",
    "nextStudyTopic": "Short keywords for next topic"
  },
  "isExamImportant": false,
  "slideType": "concept",
  "visualScene": "concept_intro | compare_vs | process_steps | database_tables | warning_trap | network_graph | analogy_story | summary_trophy",
  "visualLabels": ["Short visual label 1", "Short visual label 2", "Short visual label 3"],
  "mascotTip": "One friendly 1-sentence memory tip summarizing this slide"
}`;

    const aiData = await generateGeminiJson<DigestAiPayload>(apiKey, prompt);
    const fb = fallbackAutoSlide({
      transcriptText: rawText,
      existingSlideText: rawText,
      slideNumber,
      mode: 'pdf',
      lang,
    });

    const chosenScene: VisualScene =
      aiData?.visualScene && VALID_SCENES.has(aiData.visualScene)
        ? aiData.visualScene
        : pickFallbackScene(rawText);

    const visualMeta: SlideVisualMeta = {
      slideType: aiData?.slideType || 'concept',
      visualScene: chosenScene,
      visualLabels:
        Array.isArray(aiData?.visualLabels) && aiData.visualLabels.length > 0
          ? aiData.visualLabels.slice(0, 3).map(String)
          : [fb.keyTerm.term, `Slide #${slideNumber}`],
      mascotTip:
        aiData?.mascotTip?.trim() ||
        (lang === 'en'
          ? `Focus on how ${fb.keyTerm.term} works in practice!`
          : `Fokus pahami cara kerja ${fb.keyTerm.term} ya!`),
      isCoreMaterial: aiData?.isCoreMaterial !== false,
      sourceLang: lang,
    };

    return NextResponse.json({
      smartTitle: aiData?.smartTitle?.trim() || fb.smartTitle,
      summaryBullets:
        Array.isArray(aiData?.summaryBullets) && aiData.summaryBullets.length > 0
          ? aiData.summaryBullets.slice(0, 4).map(String)
          : fb.summaryBullets,
      keyTerm:
        aiData?.keyTerm?.term && aiData?.keyTerm?.definition
          ? { term: String(aiData.keyTerm.term), definition: String(aiData.keyTerm.definition) }
          : fb.keyTerm,
      mermaidCode: sanitizeMermaidCode(aiData?.mermaidCode || fb.mermaidCode, lang),
      recommendations: aiData?.recommendations?.askLecturerQuestion
        ? {
            prerequisite: String(aiData.recommendations.prerequisite || fb.recommendations.prerequisite),
            askLecturerQuestion: String(aiData.recommendations.askLecturerQuestion),
            nextStudyTopic: String(aiData.recommendations.nextStudyTopic || fb.recommendations.nextStudyTopic),
          }
        : fb.recommendations,
      isExamImportant: Boolean(aiData?.isExamImportant ?? fb.isExamImportant),
      visualMeta,
      poweredBy: aiData ? 'gemini-flash-lite' : 'smart-fallback',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to digest PDF slide' },
      { status: 500 }
    );
  }
}
