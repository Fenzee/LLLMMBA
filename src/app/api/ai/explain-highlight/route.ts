import { NextRequest, NextResponse } from 'next/server';
import {
  fallbackExplainHighlight,
  generateGeminiJson,
  resolveGeminiKey,
  sanitizeMermaidCode,
  type ExplainHighlightOutput,
} from '@/lib/geminiServer';
import type { Language } from '@/types/echo';

interface ExplainBody {
  highlightedText?: string;
  slideContext?: string;
  transcriptContext?: string;
  lang?: Language;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ExplainBody;
    const highlightedText = (body.highlightedText || '').trim();
    const slideContext = (body.slideContext || '').trim();
    const transcriptContext = (body.transcriptContext || '').trim();
    const lang: Language = body.lang === 'en' ? 'en' : 'id';

    if (!highlightedText) {
      return NextResponse.json({ error: 'highlightedText is required' }, { status: 400 });
    }

    const apiKey = resolveGeminiKey(req.headers.get('x-gemini-key'));
    const langInstruction =
      lang === 'id'
        ? 'CRITICAL: Regardless of whether the highlighted text or slide is in English or Indonesian, translate and respond strictly in clear, friendly Bahasa Indonesia.'
        : 'CRITICAL: Regardless of whether the highlighted text or slide is in Indonesian or English, translate and respond strictly in clear, accessible English.';

    const prompt = `You are EchoLecture's visual accessibility tutor helping a student who highlighted a confusing phrase during class.
${langInstruction}

Highlighted text: "${highlightedText}"
Slide context: "${slideContext}"
Lecturer spoken context: "${transcriptContext}"

Return ONLY valid JSON:
{
  "simplifiedExplanation": "2 crisp sentences explaining the concept without jargon",
  "analogy": "1 relatable everyday campus/real-world analogy",
  "mermaidCode": "Valid Mermaid flowchart TD (3-5 nodes, always quote labels like A[\"Step 1\"]) visualizing how this concept works"
}`;

    const aiData = await generateGeminiJson<Partial<ExplainHighlightOutput>>(apiKey, prompt);
    const fallback = fallbackExplainHighlight({ highlightedText, lang });

    return NextResponse.json({
      simplifiedExplanation: aiData?.simplifiedExplanation?.trim() || fallback.simplifiedExplanation,
      analogy: aiData?.analogy?.trim() || fallback.analogy,
      mermaidCode: sanitizeMermaidCode(aiData?.mermaidCode || fallback.mermaidCode, lang),
      poweredBy: aiData ? 'gemini-flash-lite' : 'smart-fallback',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to explain highlighted text' },
      { status: 500 }
    );
  }
}
