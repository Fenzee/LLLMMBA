'use client';

import type { ApiKeysConfig } from '@/types/echo';

const GEMINI_STORAGE = 'echo_gemini_key';
const DEEPGRAM_STORAGE = 'echo_deepgram_key';

export function getSavedApiKeys(): ApiKeysConfig {
  if (typeof window === 'undefined') {
    return { geminiKey: '', deepgramKey: '' };
  }
  return {
    geminiKey: localStorage.getItem(GEMINI_STORAGE) || '',
    deepgramKey: localStorage.getItem(DEEPGRAM_STORAGE) || '',
  };
}

export function saveApiKeys(config: ApiKeysConfig) {
  if (typeof window === 'undefined') return;
  if (config.geminiKey.trim()) {
    localStorage.setItem(GEMINI_STORAGE, config.geminiKey.trim());
  } else {
    localStorage.removeItem(GEMINI_STORAGE);
  }
  if (config.deepgramKey.trim()) {
    localStorage.setItem(DEEPGRAM_STORAGE, config.deepgramKey.trim());
  } else {
    localStorage.removeItem(DEEPGRAM_STORAGE);
  }
}

export function getAiHeaders(): Record<string, string> {
  const { geminiKey } = getSavedApiKeys();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (geminiKey) headers['x-gemini-key'] = geminiKey;
  return headers;
}
