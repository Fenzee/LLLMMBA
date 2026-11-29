'use client';

import { getAiHeaders } from '@/lib/apiKeys';
import type { Language } from '@/types/echo';

export type VoicePreset = 'normal' | 'fast' | 'calm';

export interface TtsStateDetail {
  speaking: boolean;
  loading: boolean;
  text: string;
}

const VOICE_PRESET_KEY = 'echo_voice_style';
const MAX_CACHE_ENTRIES = 60;
const FADE_SECONDS = 0.015; // 15ms smooth fade-in / fade-out
const MAX_TOTAL_SPEECH_CHARS = 900;

const audioCache = new Map<string, ArrayBuffer>();

let activeAudioCtx: AudioContext | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let activeGain: GainNode | null = null;
let activeAbortController: AbortController | null = null;
let resolveActivePlayback: (() => void) | null = null;
let currentPlayToken = 0;

function getPlaybackRate(preset: VoicePreset): number {
  if (preset === 'fast') return 1.08;
  if (preset === 'calm') return 0.94;
  return 1.0;
}

export function getVoicePreset(): VoicePreset {
  if (typeof window === 'undefined') return 'normal';
  const saved = localStorage.getItem(VOICE_PRESET_KEY);
  if (saved === 'normal' || saved === 'fast' || saved === 'calm') return saved;
  return 'normal';
}

export function setVoicePreset(preset: VoicePreset): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(VOICE_PRESET_KEY, preset);
}

function dispatchTtsState(speaking: boolean, loading: boolean, text = ''): void {
  if (typeof window === 'undefined') return;
  const detail: TtsStateDetail = { speaking, loading, text };
  window.dispatchEvent(new CustomEvent<TtsStateDetail>('echo-tts-state', { detail }));
}

export function sanitizeSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/[^\s<>()]+/gi, ' ')
    .replace(/\bwww\.[^\s<>()]+/gi, ' ')
    .replace(/^\s*[-=_]{3,}\s*$/gm, ' ')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+•▪▸◦‣⁃]\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/\s*(?:-->|<--|==>|<==|->|<-|=>|[→←↔⇒⇐⇔➜➔➤▶►|•▪▸◦‣⁃])\s*/g, ', ')
    .replace(/[*#~`"]+/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\r?\n+/g, '. ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])\s*[,;]+/g, '$1')
    .replace(/([.!?])\s*\./g, '$1')
    .replace(/\.{2,}/g, '.')
    .replace(/^[,;:\s.]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitByBoundary(text: string, delimiters: string): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (delimiters.includes(text[i])) {
      const next = text[i + 1];
      // Only split when punctuation is followed by whitespace or end-of-string (preserves Next.js, 3.14, 1,000, 10:30)
      if (next === undefined || /\s/.test(next)) {
        while (i + 1 < text.length && delimiters.includes(text[i + 1])) {
          i++;
        }
        const seg = text.slice(start, i + 1).trim();
        if (seg) parts.push(seg);
        start = i + 1;
      }
    }
  }
  const tail = text.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function splitLongSegment(segment: string, maxLen: number): string[] {
  const trimmed = segment.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxLen) return [trimmed];

  // Try clause boundaries first (commas, semicolons, colons followed by whitespace)
  const clauses = splitByBoundary(trimmed, ',;:');
  const out: string[] = [];
  let buffer = '';

  const flushWords = (text: string) => {
    const words = text.trim().split(/\s+/);
    let line = '';
    for (const word of words) {
      if (!word) continue;
      const next = line ? `${line} ${word}` : word;
      if (next.length > maxLen && line) {
        out.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) out.push(line);
  };

  for (const rawClause of clauses) {
    const clause = rawClause.trim();
    if (!clause) continue;

    if (clause.length > maxLen) {
      if (buffer) {
        out.push(buffer);
        buffer = '';
      }
      flushWords(clause);
      continue;
    }

    const combined = buffer ? `${buffer} ${clause}` : clause;
    if (combined.length <= maxLen) {
      buffer = combined;
    } else {
      if (buffer) out.push(buffer);
      buffer = clause;
    }
  }

  if (buffer) out.push(buffer);
  return out;
}

/**
 * Splits speech text into short sentence chunks so the first chunk (~110-140 chars)
 * starts audio playback fast (~1.2s), while subsequent chunks prefetch seamlessly.
 */
export function splitIntoSpeechChunks(
  text: string,
  firstChunkMax = 130,
  subsequentChunkMax = 210
): string[] {
  const cleaned = sanitizeSpeechText(text);
  if (!cleaned) return [];
  if (cleaned.length <= firstChunkMax) return [cleaned];

  const sentences = splitByBoundary(cleaned, '.!?');

  const chunks: string[] = [];
  let current = '';

  const getCurrentLimit = () => (chunks.length === 0 ? firstChunkMax : subsequentChunkMax);

  for (const sentence of sentences) {
    const limit = getCurrentLimit();

    if (sentence.length > limit) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      const pieces = splitLongSegment(sentence, getCurrentLimit());
      for (const piece of pieces) {
        const pieceLimit = getCurrentLimit();
        if (!current) {
          current = piece;
        } else if (current.length + 1 + piece.length <= pieceLimit) {
          current = `${current} ${piece}`;
        } else {
          chunks.push(current);
          current = piece;
        }
      }
      continue;
    }

    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= limit) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }

  if (current) chunks.push(current);

  // Avoid tiny orphan trailing chunks on subsequent chunks without inflating chunk 0
  if (chunks.length >= 3) {
    const last = chunks[chunks.length - 1];
    const prev = chunks[chunks.length - 2];
    if (last.length < 28 && prev.length + 1 + last.length <= subsequentChunkMax + 35) {
      chunks[chunks.length - 2] = `${prev} ${last}`;
      chunks.pop();
    }
  }

  return chunks;
}

function trimToSpeechLimit(text: string, maxChars = MAX_TOTAL_SPEECH_CHARS): string {
  if (text.length <= maxChars) return text;
  const sliced = text.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > maxChars * 0.7 ? sliced.slice(0, lastSpace) : sliced).trim();
}

function putInAudioCache(key: string, buffer: ArrayBuffer): void {
  if (audioCache.size >= MAX_CACHE_ENTRIES && !audioCache.has(key)) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey !== undefined) {
      audioCache.delete(oldestKey);
    }
  }
  audioCache.set(key, buffer);
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!activeAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    activeAudioCtx = new AudioCtx();
  }
  if (activeAudioCtx.state === 'suspended') {
    activeAudioCtx.resume().catch(() => null);
  }
  return activeAudioCtx;
}

/** Plays a tiny cute two-tone Roblox-style pop/bloop before speaking */
export function playCuteRobloxBloop(): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.065);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  } catch {
    // ignore audio chime failures
  }
}

function stopPlaybackInternal(emitIdleEvent: boolean): void {
  currentPlayToken++;

  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }

  const sourceToStop = activeSource;
  const gainToFade = activeGain;
  activeSource = null;
  activeGain = null;

  if (sourceToStop) {
    try {
      sourceToStop.onended = null;
      if (gainToFade && activeAudioCtx && activeAudioCtx.state === 'running') {
        const now = activeAudioCtx.currentTime;
        gainToFade.gain.cancelScheduledValues(now);
        gainToFade.gain.setValueAtTime(Math.max(gainToFade.gain.value, 0.0001), now);
        gainToFade.gain.linearRampToValueAtTime(0.0001, now + FADE_SECONDS);
        sourceToStop.stop(now + FADE_SECONDS + 0.002);
      } else {
        sourceToStop.stop();
      }
    } catch {
      // ignore stop errors
    }
  }

  if (resolveActivePlayback) {
    const resolve = resolveActivePlayback;
    resolveActivePlayback = null;
    resolve();
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }

  if (emitIdleEvent) {
    dispatchTtsState(false, false, '');
  }
}

export function stopRobloxVoice(): void {
  stopPlaybackInternal(true);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function fetchChunkAudio(
  chunk: string,
  lang: Language,
  signal: AbortSignal
): Promise<ArrayBuffer | null> {
  const cacheKey = `${lang}:${chunk}`;
  const cached = audioCache.get(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: getAiHeaders(),
      body: JSON.stringify({ text: chunk, lang }),
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { audioBase64?: string; fallback?: boolean };
    if (!data.audioBase64 || data.fallback) return null;

    const rawBuffer = base64ToArrayBuffer(data.audioBase64);
    putInAudioCache(cacheKey, rawBuffer);
    return rawBuffer;
  } catch {
    return null;
  }
}

function fallbackBrowserSpeech(
  text: string,
  lang: Language,
  preset: VoicePreset,
  token: number
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (currentPlayToken === token) dispatchTtsState(false, false, '');
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang === 'id' ? 'id-ID' : 'en-US';
  utter.pitch = 1.0;
  utter.rate = getPlaybackRate(preset);

  const voices = window.speechSynthesis.getVoices();
  const langPrefix = lang === 'id' ? 'id' : 'en';
  const preferredVoice = voices.find(
    (v) =>
      v.lang.toLowerCase().startsWith(langPrefix) &&
      /google|natural|neural|aria|samantha|gadis|damayanti/i.test(v.name)
  );
  if (preferredVoice) utter.voice = preferredVoice;

  if (currentPlayToken === token) {
    dispatchTtsState(true, false, text);
  }

  utter.onstart = () => {
    if (currentPlayToken === token) dispatchTtsState(true, false, text);
  };
  utter.onend = () => {
    if (currentPlayToken === token) dispatchTtsState(false, false, '');
  };
  utter.onerror = () => {
    if (currentPlayToken === token) dispatchTtsState(false, false, '');
  };
  window.speechSynthesis.speak(utter);
}

function playDecodedChunkWithFade(
  ctx: AudioContext,
  decoded: AudioBuffer,
  preset: VoicePreset,
  token: number
): Promise<void> {
  return new Promise<void>((resolve) => {
    if (currentPlayToken !== token) {
      resolve();
      return;
    }

    const rate = getPlaybackRate(preset);
    const playbackDuration = decoded.duration / rate;
    const fadeSec = Math.min(FADE_SECONDS, Math.max(0.002, playbackDuration / 4));

    const source = ctx.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = rate;

    const gainNode = ctx.createGain();
    const now = ctx.currentTime;
    const fadeOutStart = Math.max(now + fadeSec, now + playbackDuration - fadeSec);

    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(1.0, now + fadeSec);
    gainNode.gain.setValueAtTime(1.0, fadeOutStart);
    gainNode.gain.linearRampToValueAtTime(0.0001, now + playbackDuration);

    source.connect(gainNode);
    gainNode.connect(ctx.destination);

    const finish = () => {
      if (resolveActivePlayback === finish) resolveActivePlayback = null;
      if (activeSource === source) activeSource = null;
      if (activeGain === gainNode) activeGain = null;
      try {
        source.disconnect();
        gainNode.disconnect();
      } catch {
        // ignore disconnect errors
      }
      resolve();
    };

    activeSource = source;
    activeGain = gainNode;
    resolveActivePlayback = finish;
    source.onended = finish;
    source.start(now);
  });
}

export async function playRobloxVoice(
  text: string,
  lang: Language,
  overridePreset?: VoicePreset
): Promise<void> {
  const cleanText = trimToSpeechLimit(sanitizeSpeechText(text));
  if (!cleanText) return;

  const chunks = splitIntoSpeechChunks(cleanText);
  if (chunks.length === 0) return;

  stopPlaybackInternal(false);
  const token = ++currentPlayToken;
  const preset = overridePreset || getVoicePreset();
  const abortController = new AbortController();
  activeAbortController = abortController;

  const firstCacheKey = `${lang}:${chunks[0]}`;
  if (!audioCache.has(firstCacheKey)) {
    dispatchTtsState(false, true, cleanText);
  }

  let currentChunkIndex = 0;

  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) {
      fallbackBrowserSpeech(cleanText, lang, preset, token);
      return;
    }

    let currentChunkPromise: Promise<ArrayBuffer | null> | null = fetchChunkAudio(
      chunks[0],
      lang,
      abortController.signal
    );

    for (let i = 0; i < chunks.length; i++) {
      currentChunkIndex = i;
      if (currentPlayToken !== token || !currentChunkPromise) return;

      const chunkCacheKey = `${lang}:${chunks[i]}`;
      if (!audioCache.has(chunkCacheKey)) {
        dispatchTtsState(false, true, cleanText);
      }

      const rawBuffer = await currentChunkPromise;
      if (currentPlayToken !== token) return;

      if (!rawBuffer) {
        const remainingText = chunks.slice(i).join(' ');
        fallbackBrowserSpeech(remainingText, lang, preset, token);
        return;
      }

      // Prefetch chunk N+1 in parallel while chunk N decodes and plays
      const nextChunkPromise =
        i + 1 < chunks.length
          ? fetchChunkAudio(chunks[i + 1], lang, abortController.signal)
          : null;

      // Clone buffer because decodeAudioData detaches the passed ArrayBuffer
      const decoded = await ctx.decodeAudioData(rawBuffer.slice(0));
      if (currentPlayToken !== token) return;

      dispatchTtsState(true, false, cleanText);
      await playDecodedChunkWithFade(ctx, decoded, preset, token);

      currentChunkPromise = nextChunkPromise;
    }

    if (currentPlayToken === token) {
      if (activeAbortController === abortController) {
        activeAbortController = null;
      }
      dispatchTtsState(false, false, '');
    }
  } catch {
    if (currentPlayToken === token) {
      const remainingText = chunks.slice(currentChunkIndex).join(' ') || cleanText;
      fallbackBrowserSpeech(remainingText, lang, preset, token);
    }
  }
}
