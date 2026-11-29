import { NextRequest, NextResponse } from 'next/server';
import {
  fallbackAutoSlide,
  generateGeminiJson,
  resolveGeminiKey,
  sanitizeMermaidCode,
  type AutoSlideOutput,
} from '@/lib/geminiServer';
import { detectExamEmphasis } from '@/lib/slideMatcher';
import { autoCorrectTranscript, extractSlideKeywords } from '@/lib/transcriptCorrector';
import type { Language, RoomMode } from '@/types/echo';

interface AutoSlideBody {
  transcriptText?: string;
  latestSentence?: string;
  existingSlideText?: string;
  slideNumber?: number;
  mode?: RoomMode;
  lang?: Language;
  slideVocabulary?: string[];
}

interface GeminiAutoSlidePayload extends Partial<AutoSlideOutput> {
  correctedLatestTranscript?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AutoSlideBody;
    const rawTranscript = (body.transcriptText || '').trim();
    const rawLatest = (body.latestSentence || rawTranscript).trim();
    const existingSlideText = (body.existingSlideText || '').trim();
    const slideNumber = Number(body.slideNumber || 1);
    const mode: RoomMode = body.mode === 'pdf' ? 'pdf' : 'auto_slide';
    const lang: Language = body.lang === 'en' ? 'en' : 'id';

    if (!rawTranscript && !existingSlideText) {
      return NextResponse.json({ error: 'Missing transcript or slide text' }, { status: 400 });
    }

    const providedVocabulary = Array.isArray(body.slideVocabulary)
      ? body.slideVocabulary
          .filter((term): term is string => typeof term === 'string' && term.trim().length > 0)
          .map((term) => term.trim())
      : [];

    const slideVocabulary =
      providedVocabulary.length > 0
        ? providedVocabulary.slice(0, 40)
        : existingSlideText
          ? extractSlideKeywords([{ raw_text: existingSlideText }])
          : undefined;

    const fullCorrection = autoCorrectTranscript(rawTranscript, lang, slideVocabulary);
    const latestCorrection = autoCorrectTranscript(rawLatest, lang, slideVocabulary);
    const transcriptText = fullCorrection.correctedText;

    const apiKey = resolveGeminiKey(req.headers.get('x-gemini-key'));
    const langInstruction =
      lang === 'id'
        ? 'Regardless of whether the source PDF or spoken transcript is in Indonesian or English, translate and write ALL output fields strictly in clear, natural Bahasa Indonesia (keep standard technical keywords intact).'
        : 'Regardless of whether the source PDF or spoken transcript is in Indonesian or English, translate and write ALL output fields strictly in clear, concise academic English.';

    const vocabularyLine =
      slideVocabulary && slideVocabulary.length > 0
        ? `\nSlide Vocabulary (preserve exact spelling when referenced): ${slideVocabulary.slice(0, 20).join(', ')}`
        : '';

    const prompt = `You are EchoLecture, a real-time classroom accessibility AI for Deaf/Hard-of-Hearing and ADHD students.
${langInstruction}
Convert the lecturer's live spoken words (and optional existing PDF slide text) into an ultra-readable, low-cognitive-load Smart Slide.
Also fix any remaining speech-to-text misspellings of academic/technical terms (e.g. flowchart, algorithm, Dijkstra, binary tree, database, slide, real-time) inside "correctedLatestTranscript" while preserving the lecturer's exact meaning.

Mode: ${mode}
Slide Number: ${slideNumber}
Existing PDF Slide Context: ${existingSlideText || '(None - pure voice-to-slide mode)'}${vocabularyLine}
Full Slide Speech Context: ${transcriptText}
Latest Spoken Sentence to Proofread: ${latestCorrection.correctedText}

Return ONLY valid JSON with this exact schema:
{
  "correctedLatestTranscript": "Clean, accurately spelled version of Latest Spoken Sentence",
  "smartTitle": "Crisp 4-8 word slide title",
  "summaryBullets": ["Concise bullet 1 (max 16 words)", "Concise bullet 2", "Concise bullet 3"],
  "keyTerm": { "term": "Main concept term", "definition": "Simple 1-sentence definition" },
  "mermaidCode": "Valid Mermaid flowchart LR diagram (3-4 nodes max, always quote labels like A[\"Label\"]) illustrating the idea",
  "recommendations": {
    "prerequisite": "1 short sentence on prerequisite knowledge needed",
    "askLecturerQuestion": "1 smart, practical question the student could ask the lecturer right now",
    "nextStudyTopic": "Short keywords for what to study next"
  },
  "shouldCreateNewSlide": false,
  "isExamImportant": false
}`;

    const aiData = await generateGeminiJson<GeminiAutoSlidePayload>(apiKey, prompt);
    const fallback = fallbackAutoSlide({
      transcriptText,
      existingSlideText,
      slideNumber,
      mode,
      lang,
    });

    const examDetected = Boolean(aiData?.isExamImportant) || detectExamEmphasis(transcriptText, lang);

    const result: AutoSlideOutput = {
      smartTitle: aiData?.smartTitle?.trim() || fallback.smartTitle,
      summaryBullets:
        Array.isArray(aiData?.summaryBullets) && aiData.summaryBullets.length > 0
          ? aiData.summaryBullets.slice(0, 4).map(String)
          : fallback.summaryBullets,
      keyTerm:
        aiData?.keyTerm?.term && aiData?.keyTerm?.definition
          ? { term: String(aiData.keyTerm.term), definition: String(aiData.keyTerm.definition) }
          : fallback.keyTerm,
      mermaidCode: sanitizeMermaidCode(aiData?.mermaidCode || fallback.mermaidCode, lang),
      recommendations: aiData?.recommendations?.askLecturerQuestion
        ? {
            prerequisite: String(aiData.recommendations.prerequisite || fallback.recommendations.prerequisite),
            askLecturerQuestion: String(aiData.recommendations.askLecturerQuestion),
            nextStudyTopic: String(aiData.recommendations.nextStudyTopic || fallback.recommendations.nextStudyTopic),
          }
        : fallback.recommendations,
      shouldCreateNewSlide: Boolean(aiData?.shouldCreateNewSlide ?? fallback.shouldCreateNewSlide),
      isExamImportant: examDetected,
    };

    const correctedLatestTranscript =
      aiData?.correctedLatestTranscript?.trim() || latestCorrection.correctedText;

    return NextResponse.json({
      ...result,
      correctedLatestTranscript,
      fixes: latestCorrection.fixes,
      poweredBy: aiData ? 'gemini-flash-lite' : 'smart-fallback',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to synthesize smart slide' },
      { status: 500 }
    );
  }
}
