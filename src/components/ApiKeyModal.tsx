'use client';

import React, { useEffect, useState } from 'react';
import { KeyRound, CheckCircle2, X, ShieldCheck } from 'lucide-react';
import { getSavedApiKeys, saveApiKeys } from '@/lib/apiKeys';
import { usePreferences } from '@/lib/i18n';

export function ApiKeyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { lang } = usePreferences();
  const [geminiKey, setGeminiKey] = useState('');
  const [deepgramKey, setDeepgramKey] = useState('');
  const [envStatus, setEnvStatus] = useState<{
    geminiEnvConfigured: boolean;
    deepgramEnvConfigured: boolean;
    supabaseConfigured: boolean;
  } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!open) return;
    const saved = getSavedApiKeys();
    setGeminiKey(saved.geminiKey);
    setDeepgramKey(saved.deepgramKey);
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setEnvStatus(d))
      .catch(() => null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveApiKeys({ geminiKey, deepgramKey });
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 650);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="premium-card relative w-full max-w-lg p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 flex items-center gap-3 pr-8">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              {lang === 'id' ? 'Pengaturan API Keys' : 'API Key Configuration'}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'id'
                ? 'Simpan kunci di browser lokal atau atur lewat .env.local di root proyek.'
                : 'Store keys locally in your browser or configure .env.local in project root.'}
            </p>
          </div>
        </div>

        {envStatus && (
          <div className="mb-5 grid grid-cols-3 gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700">
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${
                  envStatus.supabaseConfigured ? 'text-emerald-600' : 'text-amber-500'
                }`}
              />
              <span className="truncate">
                Supabase: {envStatus.supabaseConfigured ? 'OK' : 'Off'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-slate-700">
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  envStatus.geminiEnvConfigured || geminiKey
                    ? 'text-emerald-600'
                    : 'text-amber-500'
                }`}
              />
              <span className="truncate">
                Gemini:{' '}
                {envStatus.geminiEnvConfigured
                  ? '.env'
                  : geminiKey
                    ? 'Key'
                    : 'Fallback'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-slate-700">
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  envStatus.deepgramEnvConfigured || deepgramKey
                    ? 'text-emerald-600'
                    : 'text-amber-500'
                }`}
              />
              <span className="truncate">
                Deepgram:{' '}
                {envStatus.deepgramEnvConfigured
                  ? '.env'
                  : deepgramKey
                    ? 'Key'
                    : 'WebSTT'}
              </span>
            </div>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Gemini API Key (AI Co-Pilot &amp; TTS)
            </label>
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              {lang === 'id'
                ? 'Kosongkan jika GEMINI_API_KEY sudah diisi di .env.local (Smart Fallback tetap berjalan otomatis).'
                : 'Leave blank if GEMINI_API_KEY is already set in .env.local (Smart Fallback works automatically).'}
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Deepgram API Key (Nova-2 Streaming STT)
            </label>
            <input
              type="password"
              value={deepgramKey}
              onChange={(e) => setDeepgramKey(e.target.value)}
              placeholder={
                lang === 'id'
                  ? 'Opsional jika sudah ada di .env.local'
                  : 'Optional if already configured in .env.local'
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="tactile-btn-white px-4 py-2 text-sm font-bold"
            >
              {lang === 'id' ? 'Tutup' : 'Cancel'}
            </button>
            <button
              type="submit"
              className={`${
                savedNotice ? 'tactile-btn-mint' : 'tactile-btn-primary'
              } px-5 py-2 text-sm font-bold`}
            >
              {savedNotice
                ? lang === 'id'
                  ? 'Tersimpan ✓'
                  : 'Saved ✓'
                : lang === 'id'
                  ? 'Simpan Kunci'
                  : 'Save Keys'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
