import { NextRequest, NextResponse } from 'next/server';
import {
  fallbackGenerateQuiz,
  generateGeminiJson,
  resolveGeminiKey,
} from '@/lib/geminiServer';
import type {
  HighlightExplanation,
  Language,
  QuizQuestion,
  SlideRecord,
  TranscriptSegment,
} from '@/types/echo';

interface GenerateQuizBody {
  slides?: SlideRecord[];
  transcriptSegments?: TranscriptSegment[];
  highlights?: HighlightExplanation[];
  questionCount?: number;
  lang?: Language;
}

const DEFAULT_QUESTION_COUNT = 5;
const MIN_QUESTION_COUNT = 3;
const MAX_QUESTION_COUNT = 20;

function clampQuestionCount(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_QUESTION_COUNT;
  return Math.max(MIN_QUESTION_COUNT, Math.min(MAX_QUESTION_COUNT, Math.round(n)));
}

/**
 * Merges ALL core slide material (summaries, key terms, analogies, and raw PDF text for undigested pages)
 * plus ALL transcript segments & highlight explanations within a safe token budget.
 */
function buildUnifiedMaterialPayload(
  slides: SlideRecord[],
  transcriptSegments: TranscriptSegment[],
  highlights: HighlightExplanation[]
) {
  const coreSlides = slides.filter((s) => s.visual_meta?.isCoreMaterial !== false);
  const effectiveSlides = (coreSlides.length > 0 ? coreSlides : slides)
    .slice()
    .sort((a, b) => a.slide_number - b.slide_number);

  // Adaptive per-slide budget so even a 60-slide PDF or 12-slide PPT fits completely in context
  const maxRawPerSlide =
    effectiveSlides.length > 35 ? 240 : effectiveSlides.length > 15 ? 420 : 750;

  const mergedSlides = effectiveSlides.map((s) => {
    const cleanRaw = (s.raw_text || '').replace(/\s+/g, ' ').trim();
    return {
      slideNumber: s.slide_number,
      title: s.smart_title || `Slide ${s.slide_number}`,
      bullets: Array.isArray(s.summary_bullets) ? s.summary_bullets : [],
      keyTerm: s.key_term?.term ? `${s.key_term.term}: ${s.key_term.definition}` : undefined,
      analogy: s.visual_meta?.analogy || undefined,
      examImportant: Boolean(s.is_exam_important),
      startSec: Number(s.start_timestamp_sec || 0),
      // Include raw text excerpt so undigested PDF slides are STILL covered in the combined quiz!
      rawExcerpt:
        cleanRaw.length > 0 && (!s.summary_bullets || s.summary_bullets.length === 0)
          ? cleanRaw.slice(0, maxRawPerSlide)
          : cleanRaw.slice(0, Math.min(200, maxRawPerSlide)),
    };
  });

  // Merge all transcript segments (sampling evenly if an extreme 2-3 hour lecture exceeds 160 segments)
  let selectedSegments = transcriptSegments;
  if (transcriptSegments.length > 140) {
    const step = transcriptSegments.length / 140;
    selectedSegments = Array.from({ length: 140 }, (_, i) =>
      transcriptSegments[Math.min(transcriptSegments.length - 1, Math.floor(i * step))]
    );
  }

  const mergedTranscripts = selectedSegments.map((seg) => ({
    slideNumber: seg.slide_number,
    startSec: Math.round(Number(seg.start_sec || 0)),
    examHint: Boolean(seg.is_important),
    text: (seg.text || '').trim().slice(0, 260),
  }));

  const mergedHighlights = highlights.slice(0, 12).map((h) => ({
    slideNumber: h.slide_number,
    topic: h.highlighted_text.slice(0, 100),
    explanation: h.simplified_explanation.slice(0, 200),
  }));

  return {
    mergedSlides,
    mergedTranscripts,
    mergedHighlights,
    coveredSlideCount: effectiveSlides.length,
    coveredTranscriptCount: transcriptSegments.length,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as GenerateQuizBody;
    const slides = Array.isArray(body.slides) ? body.slides : [];
    const transcriptSegments = Array.isArray(body.transcriptSegments) ? body.transcriptSegments : [];
    const highlights = Array.isArray(body.highlights) ? body.highlights : [];
    const lang: Language = body.lang === 'en' ? 'en' : 'id';
    const questionCount = clampQuestionCount(body.questionCount);

    const apiKey = resolveGeminiKey(req.headers.get('x-gemini-key'));
    const langInstruction =
      lang === 'id'
        ? `CRITICAL: Regardless of whether the source slides or transcript are in English or Indonesian, translate and write ALL ${questionCount} questions, options, explanations, and transcriptExcerpt strictly in clear Bahasa Indonesia.`
        : `CRITICAL: Regardless of whether the source slides or transcript are in Indonesian or English, translate and write ALL ${questionCount} questions, options, explanations, and transcriptExcerpt strictly in clear English.`;

    const unified = buildUnifiedMaterialPayload(slides, transcriptSegments, highlights);

    const prompt = `You are EchoLecture's comprehensive post-lecture quiz builder.
${langInstruction}

UNIFIED MATERIAL RULE:
- You are given ALL core lecture materials combined from the entire session (every core slide/PDF page, all key terms, student highlights, and the full timestamped transcript).
- Generate EXACTLY ${questionCount} high-quality multiple-choice questions that SYNTHESIZE and DISTRIBUTE evenly across the ENTIRE combined material (from beginning, middle, and end — do NOT cluster all questions on just one slide!).
- Prioritize concepts marked examImportant/examHint where available, plus core conceptual understanding and practical application.
- CRITICAL: Each question MUST map to a real "slideNumber" and realistic "audioTimestampSec" from the provided materials so clicking Audio Seek jumps straight to the matching explanation!
- Every question MUST have exactly 4 distinct, non-trivial answer options (A-D) and vary "correctIndex" naturally across 0, 1, 2, 3.

Combined Core Slides (${unified.coveredSlideCount} slides):
${JSON.stringify(unified.mergedSlides).slice(0, 18000)}

Combined Timestamped Transcript (${unified.coveredTranscriptCount} segments):
${JSON.stringify(unified.mergedTranscripts).slice(0, 10000)}

${unified.mergedHighlights.length > 0 ? `Student Highlight Explanations:\n${JSON.stringify(unified.mergedHighlights)}` : ''}

Return ONLY valid JSON with EXACTLY ${questionCount} items in "questions":
{
  "questions": [
    {
      "id": "q-1",
      "question": "Clear comprehensive question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 1,
      "explanation": "Clear 1-2 sentence explanation of why the answer is correct",
      "slideNumber": 1,
      "audioTimestampSec": 0,
      "transcriptExcerpt": "Exact short sentence spoken or written on that slide"
    }
  ]
}`;

    const aiData = await generateGeminiJson<{ questions?: Partial<QuizQuestion>[] }>(apiKey, prompt);
    const fallback = fallbackGenerateQuiz({
      slides,
      transcriptSegments,
      lang,
      questionCount,
    });

    let questions: QuizQuestion[] = fallback;
    if (Array.isArray(aiData?.questions) && aiData.questions.length > 0) {
      const normalizedAi = aiData.questions.slice(0, questionCount).map((q, idx) => {
        const fb = fallback[idx % fallback.length];
        const opts =
          Array.isArray(q.options) && q.options.length === 4
            ? (q.options.map(String) as [string, string, string, string])
            : fb.options;
        const cIdx =
          typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < 4
            ? q.correctIndex
            : fb.correctIndex;
        return {
          id: `q-${idx + 1}`,
          question: String(q.question || fb.question),
          options: opts,
          correctIndex: cIdx,
          explanation: String(q.explanation || fb.explanation),
          slideNumber: Number(q.slideNumber || fb.slideNumber),
          audioTimestampSec: Number(q.audioTimestampSec ?? fb.audioTimestampSec),
          transcriptExcerpt: String(q.transcriptExcerpt || fb.transcriptExcerpt),
        };
      });

      // Pad cleanly from fallback if Gemini returned slightly fewer than requested
      while (normalizedAi.length < questionCount) {
        const fb = fallback[normalizedAi.length % fallback.length];
        normalizedAi.push({ ...fb, id: `q-${normalizedAi.length + 1}` });
      }
      questions = normalizedAi;
    }

    return NextResponse.json({
      questions,
      questionCount: questions.length,
      coveredSlideCount: unified.coveredSlideCount,
      coveredTranscriptCount: unified.coveredTranscriptCount,
      poweredBy: aiData?.questions?.length ? 'gemini-flash-lite' : 'smart-fallback',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate quiz' },
      { status: 500 }
    );
  }
}
