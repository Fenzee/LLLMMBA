import { NextRequest, NextResponse } from 'next/server';
import {
  generateGeminiJson,
  resolveGeminiKey,
  sanitizeMermaidCode,
} from '@/lib/geminiServer';
import type { KeyTerm, Language, SlideRecommendations, SlideVisualMeta } from '@/types/echo';

interface TranslateSlideBody {
  smartTitle?: string;
  summaryBullets?: string[];
  keyTerm?: KeyTerm | null;
  recommendations?: SlideRecommendations | null;
  mermaidCode?: string | null;
  visualMeta?: SlideVisualMeta | null;
  targetLang?: Language;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as TranslateSlideBody;
    const targetLang: Language = body.targetLang === 'en' ? 'en' : 'id';
    const apiKey = resolveGeminiKey(req.headers.get('x-gemini-key'));

    const payload = {
      smartTitle: body.smartTitle || '',
      summaryBullets: Array.isArray(body.summaryBullets) ? body.summaryBullets : [],
      keyTerm: body.keyTerm || null,
      recommendations: body.recommendations || null,
      mermaidCode: body.mermaidCode || '',
      visualLabels: body.visualMeta?.visualLabels || [],
      mascotTip: body.visualMeta?.mascotTip || '',
      analogy: body.visualMeta?.analogy || '',
    };

    if (!payload.smartTitle && payload.summaryBullets.length === 0) {
      return NextResponse.json({ translated: false, ...payload });
    }

    const langName = targetLang === 'en' ? 'natural, concise English' : 'natural, clear Bahasa Indonesia';

    const prompt = `Translate EVERY human-readable text field in this lecture slide JSON into ${langName}.
Keep technical keywords/SQL/code tokens accurate, and keep Mermaid flowchart syntax strictly valid (flowchart TD with quoted labels like A["Label"]).

Input JSON:
${JSON.stringify(payload)}

Return ONLY valid JSON with the exact same keys:
{
  "smartTitle": "...",
  "summaryBullets": ["..."],
  "keyTerm": { "term": "...", "definition": "..." } | null,
  "recommendations": { "prerequisite": "...", "askLecturerQuestion": "...", "nextStudyTopic": "..." } | null,
  "mermaidCode": "...",
  "visualLabels": ["..."],
  "mascotTip": "...",
  "analogy": "..."
}`;

    const aiData = await generateGeminiJson<typeof payload>(apiKey, prompt);
    if (!aiData) {
      return NextResponse.json({
        translated: false,
        smartTitle: payload.smartTitle,
        summaryBullets: payload.summaryBullets,
        keyTerm: payload.keyTerm,
        recommendations: payload.recommendations,
        mermaidCode: payload.mermaidCode,
        visualMeta: body.visualMeta ? { ...body.visualMeta } : null,
      });
    }

    const nextVisualMeta: SlideVisualMeta | null = body.visualMeta
      ? {
          ...body.visualMeta,
          visualLabels: Array.isArray(aiData.visualLabels)
            ? aiData.visualLabels.map(String)
            : body.visualMeta.visualLabels,
          mascotTip: aiData.mascotTip?.trim() || body.visualMeta.mascotTip,
          analogy: aiData.analogy?.trim() || body.visualMeta.analogy,
          sourceLang: targetLang,
        }
      : { sourceLang: targetLang };

    return NextResponse.json({
      translated: true,
      smartTitle: aiData.smartTitle?.trim() || payload.smartTitle,
      summaryBullets:
        Array.isArray(aiData.summaryBullets) && aiData.summaryBullets.length > 0
          ? aiData.summaryBullets.map(String)
          : payload.summaryBullets,
      keyTerm: aiData.keyTerm?.term ? aiData.keyTerm : payload.keyTerm,
      recommendations: aiData.recommendations?.askLecturerQuestion
        ? aiData.recommendations
        : payload.recommendations,
      mermaidCode: aiData.mermaidCode
        ? sanitizeMermaidCode(aiData.mermaidCode, targetLang)
        : payload.mermaidCode,
      visualMeta: nextVisualMeta,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to translate slide' },
      { status: 500 }
    );
  }
}
