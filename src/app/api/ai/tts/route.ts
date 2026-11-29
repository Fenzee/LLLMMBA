import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { resolveGeminiKey } from '@/lib/geminiServer';
import type { Language } from '@/types/echo';

const GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
  'gemini-2.5-flash-preview-tts',
];

function sanitizeTextForTts(raw: string): string {
  return raw
    // Remove fenced code blocks
    .replace(/```[\s\S]*?```/g, ' ')
    // Unwrap inline code
    .replace(/`([^`]+)`/g, '$1')
    // Unwrap markdown images and links
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Strip raw URLs
    .replace(/https?:\/\/[^\s<>()]+/gi, ' ')
    .replace(/\bwww\.[^\s<>()]+/gi, ' ')
    // Strip markdown headings, blockquotes, horizontal rules, and line-start bullets
    .replace(/^\s*[-=_]{3,}\s*$/gm, ' ')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+•▪▸◦‣⁃]\s+/gm, '')
    // Strip markdown emphasis/strikethrough markers
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    // Convert arrows and inline bullet/table separators to natural brief pauses
    .replace(/\s*(?:-->|<--|==>|<==|->|<-|=>|[→←↔⇒⇐⇔➜➔➤▶►|•▪▸◦‣⁃])\s*/g, ', ')
    // Remove stray markdown symbols and quotes that break prompt framing
    .replace(/[*#~`"]+/g, '')
    // Strip decorative emojis so TTS does not read icon descriptions aloud
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    // Turn line breaks into sentence pauses
    .replace(/\r?\n+/g, '. ')
    // Clean punctuation spacing and duplicates
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])\s*[,;]+/g, '$1')
    .replace(/([.!?])\s*\./g, '$1')
    .replace(/\.{2,}/g, '.')
    .replace(/^[,;:\s.]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapPcm16AsWav(pcmBase64: string, sampleRate = 24000): string {
  const pcmBuf = Buffer.from(pcmBase64, 'base64');
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * 2;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcmBuf.length, 40);

  return Buffer.concat([header, pcmBuf]).toString('base64');
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { text?: string; lang?: Language };
    const text = sanitizeTextForTts(body.text || '').slice(0, 600).trim();
    const lang: Language = body.lang === 'en' ? 'en' : 'id';

    if (!text) {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 });
    }

    const apiKey = resolveGeminiKey(req.headers.get('x-gemini-key'));
    if (!apiKey) {
      return NextResponse.json({ fallback: true, reason: 'missing_key' });
    }

    const ai = new GoogleGenAI({ apiKey });

    for (const model of GEMINI_TTS_MODELS) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: text,
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: 'Leda',
                },
              },
            },
          },
        });

        const part = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        const inline = part?.inlineData;
        if (!inline?.data) continue;

        let audioBase64 = inline.data;
        let mimeType = inline.mimeType || 'audio/wav';

        if (mimeType.toLowerCase().includes('l16') || mimeType.toLowerCase().includes('pcm')) {
          const rateMatch = mimeType.match(/rate=(\d+)/i);
          const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
          audioBase64 = wrapPcm16AsWav(audioBase64, sampleRate);
          mimeType = 'audio/wav';
        }

        return NextResponse.json({
          audioBase64,
          mimeType,
          model,
        });
      } catch (err) {
        console.warn(
          `[EchoLecture TTS ${model} fallback]:`,
          err instanceof Error ? err.message : err
        );
      }
    }

    return NextResponse.json({ fallback: true, reason: 'tts_models_unavailable' });
  } catch (err) {
    return NextResponse.json(
      { fallback: true, error: err instanceof Error ? err.message : 'TTS failed' },
      { status: 200 }
    );
  }
}
