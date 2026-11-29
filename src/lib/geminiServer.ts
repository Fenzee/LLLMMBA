import { GoogleGenAI } from '@google/genai';
import type {
  Language,
  QuizQuestion,
  RoomMode,
  SlideRecommendations,
  SlideRecord,
  TranscriptSegment,
} from '@/types/echo';
import { detectExamEmphasis } from './slideMatcher';

export function resolveGeminiKey(reqHeaderKey: string | null): string {
  const fromHeader = (reqHeaderKey || '').trim();
  if (fromHeader) return fromHeader;
  return (process.env.GEMINI_API_KEY || '').trim();
}

export function sanitizeMermaidCode(raw: string | null | undefined, lang: Language): string {
  if (!raw || typeof raw !== 'string') {
    return lang === 'id'
      ? 'flowchart LR\n  A["Penjelasan Dosen"] --> B["Konsep Inti"]\n  B --> C["Contoh Penerapan"]'
      : 'flowchart LR\n  A["Lecturer Input"] --> B["Core Concept"]\n  B --> C["Practical Example"]';
  }
  let cleaned = raw
    .replace(/```mermaid/gi, '')
    .replace(/```/g, '')
    .replace(/→/g, '-->')
    .trim();

  if (!cleaned.startsWith('flowchart') && !cleaned.startsWith('graph')) {
    cleaned = `flowchart TD\n${cleaned}`;
  }

  // Fix space-padded pipe labels like `-->| "Label" |` -> `-->|"Label"|`
  cleaned = cleaned.replace(/(-->|-.->|==>)\s*\|\s*"?([^"|]+?)"?\s*\|/g, (_, arrow, label) => {
    const safe = String(label).replace(/"/g, "'").trim();
    return `${arrow}|"${safe}"|`;
  });

  // Normalize unquoted bracket labels to safe quoted labels so Mermaid never crashes on parentheses or colons
  cleaned = cleaned.replace(/([A-Za-z0-9_]+)\[([^"\]]+)\]/g, (_, id, label) => {
    const safeLabel = String(label).replace(/"/g, "'").replace(/[<>]/g, '').trim();
    return `${id}["${safeLabel}"]`;
  });

  return cleaned;
}

const GEMINI_TEXT_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
];

export async function generateGeminiJson<T>(
  apiKey: string,
  prompt: string
): Promise<T | null> {
  if (!apiKey) return null;
  const ai = new GoogleGenAI({ apiKey });

  for (const model of GEMINI_TEXT_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.35,
        },
      });
      const text = response.text?.trim();
      if (!text) continue;
      const cleaned = text.replace(/^```json/i, '').replace(/```$/i, '').trim();
      return JSON.parse(cleaned) as T;
    } catch (err) {
      console.warn(
        `[EchoLecture Gemini ${model} fallback]:`,
        err instanceof Error ? err.message : err
      );
    }
  }
  return null;
}

export interface AutoSlideOutput {
  smartTitle: string;
  summaryBullets: string[];
  keyTerm: { term: string; definition: string };
  mermaidCode: string;
  recommendations: SlideRecommendations;
  shouldCreateNewSlide: boolean;
  isExamImportant: boolean;
}

export function fallbackAutoSlide(params: {
  transcriptText: string;
  existingSlideText: string;
  slideNumber: number;
  mode: RoomMode;
  lang: Language;
}): AutoSlideOutput {
  const { transcriptText, existingSlideText, slideNumber, lang } = params;
  const combined = `${transcriptText} ${existingSlideText}`.trim();
  const sentences = combined
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);

  const isExamImportant = detectExamEmphasis(transcriptText, lang);
  const words = combined
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 5);

  const uniqueKeywords = Array.from(new Set(words)).slice(0, 5);
  const mainKeyword = uniqueKeywords[0] || (lang === 'id' ? 'Konsep Utama' : 'Core Concept');

  const smartTitle =
    sentences[0]?.slice(0, 64).replace(/[.!?]+$/, '') ||
    (lang === 'id' ? `Ringkasan Slide ${slideNumber}: ${mainKeyword}` : `Slide ${slideNumber}: ${mainKeyword}`);

  const bullets =
    sentences.length > 0
      ? sentences.slice(0, 4).map((s) => (s.length > 115 ? `${s.slice(0, 112)}...` : s))
      : [
          lang === 'id'
            ? 'Poin utama dirangkum langsung dari penjelasan dosen secara real-time.'
            : 'Key points extracted directly from the lecturer explanation in real time.',
        ];

  const keyTerm = {
    term: mainKeyword.charAt(0).toUpperCase() + mainKeyword.slice(1),
    definition:
      sentences[1] ||
      sentences[0] ||
      (lang === 'id'
        ? 'Konsep inti yang ditekankan dosen pada segmen ini.'
        : 'Core concept emphasized by the lecturer in this segment.'),
  };

  const mermaidCode = sanitizeMermaidCode(
    lang === 'id'
      ? `flowchart LR\n  A["${mainKeyword}"] --> B["Proses Inti"]\n  B --> C["Hasil Belajar"]`
      : `flowchart LR\n  A["${mainKeyword}"] --> B["Core Process"]\n  B --> C["Key Outcome"]`,
    lang
  );

  const recommendations: SlideRecommendations =
    lang === 'id'
      ? {
          prerequisite: `Pahami kembali dasar ${uniqueKeywords[1] || mainKeyword} sebelum melangkah ke kasus lanjutan.`,
          askLecturerQuestion: `Pak/Bu, pada kondisi batas apa ${mainKeyword} tidak lagi optimal digunakan?`,
          nextStudyTopic: uniqueKeywords.slice(0, 3).join(' • ') || 'Latihan Kasus & Kompleksitas',
        }
      : {
          prerequisite: `Review foundational ${uniqueKeywords[1] || mainKeyword} rules before diving into edge cases.`,
          askLecturerQuestion: `When does ${mainKeyword} hit its practical limitation or worst-case boundary?`,
          nextStudyTopic: uniqueKeywords.slice(0, 3).join(' • ') || 'Worked Examples & Edge Cases',
        };

  return {
    smartTitle,
    summaryBullets: bullets,
    keyTerm,
    mermaidCode,
    recommendations,
    shouldCreateNewSlide: transcriptText.length > 260,
    isExamImportant,
  };
}

export interface ExplainHighlightOutput {
  simplifiedExplanation: string;
  analogy: string;
  mermaidCode: string;
}

export function fallbackExplainHighlight(params: {
  highlightedText: string;
  lang: Language;
}): ExplainHighlightOutput {
  const { highlightedText, lang } = params;
  const snippet = highlightedText.slice(0, 70).trim();
  const terms = highlightedText
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4)
    .slice(0, 3);

  const t1 = terms[0] || (lang === 'id' ? 'Input Awal' : 'Input');
  const t2 = terms[1] || (lang === 'id' ? 'Aturan Inti' : 'Core Rule');
  const t3 = terms[2] || (lang === 'id' ? 'Hasil Akhir' : 'Outcome');

  if (lang === 'id') {
    return {
      simplifiedExplanation: `Intinya, bagian "${snippet}..." menjelaskan bagaimana ${t1} diproses bertahap memakai ${t2} supaya menghasilkan ${t3} yang paling efisien tanpa langkah berulang.`,
      analogy: `Bayangkan seperti mencari rute tercepat di aplikasi ojek online: kamu selalu memilih persimpangan terdekat yang pasti aman dulu, lalu memperbarui estimasi waktu ke tujuan berikutnya.`,
      mermaidCode: sanitizeMermaidCode(
        `flowchart TD\n  A["Mulai: ${t1}"] --> B["Cek Kondisi ${t2}"]\n  B -->|"Memenuhi"| C["Perbarui Nilai ${t3}"]\n  B -->|"Belum Lebih Baik"| D["Pertahankan Nilai Lama"]`,
        'id'
      ),
    };
  }

  return {
    simplifiedExplanation: `In simple terms, "${snippet}..." explains how ${t1} is evaluated step-by-step via ${t2} to arrive at the cleanest ${t3} without redundant work.`,
    analogy: `Think of it like a campus navigation app: you lock in the closest confirmed shortcut first, then update estimated arrival times for neighboring buildings.`,
    mermaidCode: sanitizeMermaidCode(
      `flowchart TD\n  A["Start: ${t1}"] --> B["Evaluate ${t2}"]\n  B -->|"Better Path"| C["Update ${t3}"]\n  B -->|"No Improvement"| D["Keep Current Best"]`,
      'en'
    ),
  };
}

export function fallbackGenerateQuiz(params: {
  slides: SlideRecord[];
  transcriptSegments: TranscriptSegment[];
  lang: Language;
  questionCount?: number;
}): QuizQuestion[] {
  const { slides, transcriptSegments, lang } = params;
  const count = Math.max(3, Math.min(20, Math.round(params.questionCount || 5)));
  const coreSlides = slides.filter((s) => s.visual_meta?.isCoreMaterial !== false);
  const poolSlides = coreSlides.length > 0 ? coreSlides : slides;
  const sortedSlides = [...poolSlides].sort((a, b) => a.slide_number - b.slide_number);
  const questions: QuizQuestion[] = [];

  for (let i = 0; i < count; i++) {
    const seg =
      transcriptSegments.length > 0
        ? transcriptSegments[Math.floor((i * transcriptSegments.length) / count) % transcriptSegments.length]
        : undefined;
    const slide =
      (sortedSlides.length > 0
        ? sortedSlides[Math.floor((i * sortedSlides.length) / count) % sortedSlides.length]
        : undefined) || sortedSlides.find((s) => s.slide_number === seg?.slide_number);

    const slideNum = slide?.slide_number ?? seg?.slide_number ?? 1;
    const timestamp = Number(seg?.start_sec ?? slide?.start_timestamp_sec ?? i * 10);
    const title = slide?.smart_title || `Slide ${slideNum}`;
    const rawSnippet = (slide?.raw_text || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    const excerpt =
      slide?.summary_bullets?.[i % Math.max(1, slide?.summary_bullets?.length || 1)] ||
      seg?.text ||
      rawSnippet ||
      (lang === 'id'
        ? 'Konsep utama dijelaskan oleh dosen pada bagian ini.'
        : 'Core concept explained by the lecturer here.');
    const keyName = slide?.key_term?.term || title;
    const templateIdx = i % 5;

    if (lang === 'id') {
      questions.push({
        id: `q-${i + 1}`,
        question:
          templateIdx === 0
            ? `Apa fokus utama yang dibahas pada Slide ${slideNum} ("${title}")?`
            : templateIdx === 1
              ? `Mengapa konsep "${keyName}" pada Slide ${slideNum} ditekankan dalam materi kuliah?`
              : templateIdx === 2
                ? `Berdasarkan pembahasan Slide ${slideNum} (detik ke-${Math.round(timestamp)}), mekanisme apa yang terjadi?`
                : templateIdx === 3
                  ? `Hal penting apa yang perlu diperhatikan saat menerapkan materi "${title}"?`
                  : `Pernyataan mana yang paling tepat merangkum inti materi Slide ${slideNum}?`,
        options: [
          excerpt.length > 120 ? `${excerpt.slice(0, 117)}...` : excerpt,
          'Mengabaikan urutan langkah evaluasi agar semua data diproses acak.',
          'Menghapus seluruh struktur data sebelum inisialisasi nilai awal.',
          'Menggunakan asumsi tetap tanpa memperbarui status langkah.',
        ],
        correctIndex: 0,
        explanation: `Pada Slide ${slideNum}, materi menegaskan: "${excerpt}"`,
        slideNumber: slideNum,
        audioTimestampSec: timestamp,
        transcriptExcerpt: seg?.text || excerpt,
      });
    } else {
      questions.push({
        id: `q-${i + 1}`,
        question:
          templateIdx === 0
            ? `What is the primary focus covered on Slide ${slideNum} ("${title}")?`
            : templateIdx === 1
              ? `Why is the concept "${keyName}" on Slide ${slideNum} emphasized in this lecture?`
              : templateIdx === 2
                ? `According to Slide ${slideNum} (around ${Math.round(timestamp)}s), what mechanism occurs?`
                : templateIdx === 3
                  ? `Which key rule must be respected when applying "${title}"?`
                  : `Which statement best summarizes the core takeaway from Slide ${slideNum}?`,
        options: [
          excerpt.length > 120 ? `${excerpt.slice(0, 117)}...` : excerpt,
          'Skipping step-by-step state updates and picking entries randomly.',
          'Discarding initial baseline bounds before checking constraints.',
          'Assuming constant cost across all branches without validation.',
        ],
        correctIndex: 0,
        explanation: `On Slide ${slideNum}, the core material states: "${excerpt}"`,
        slideNumber: slideNum,
        audioTimestampSec: timestamp,
        transcriptExcerpt: seg?.text || excerpt,
      });
    }
  }

  return questions;
}
