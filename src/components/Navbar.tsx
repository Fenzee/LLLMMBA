'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BookOpenCheck,
  ChevronRight,
  Eye,
  KeyRound,
  Settings,
  Volume2,
} from 'lucide-react';
import { usePreferences } from '@/lib/i18n';
import { isSupabaseConfigured } from '@/lib/supabase';
import {
  getVoicePreset,
  setVoicePreset,
  type VoicePreset,
} from '@/lib/robloxVoice';
import { ApiKeyModal } from './ApiKeyModal';
import { RobloxMascot } from './RobloxMascot';

export function Navbar() {
  const { lang, setLang, t, calmMode, setCalmMode, bionicMode, setBionicMode } =
    usePreferences();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [voicePreset, setVoicePresetState] = useState<VoicePreset>('normal');
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVoicePresetState(getVoicePreset());
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsOpen]);

  const handleSelectVoice = (preset: VoicePreset) => {
    setVoicePreset(preset);
    setVoicePresetState(preset);
  };

  const voiceOptions: Array<{ id: VoicePreset; label: string }> = [
    { id: 'calm', label: t.voiceChibi },
    { id: 'normal', label: t.voiceNormal },
    { id: 'fast', label: t.voiceEnergetic },
  ];

  const hasAccessibilityActive = calmMode || bionicMode;

  return (
    <>
      <header className="sticky top-0 z-40 h-14 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6">
          {/* Left: Brand + Tiny Status Dot */}
          <Link href="/" className="group flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/90 bg-slate-50 transition-transform duration-150 group-hover:-translate-y-0.5">
              <RobloxMascot size="sm" className="!h-7 !w-7" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[17px] font-extrabold tracking-tight text-slate-900">
                Echo<span className="text-blue-600">Lecture</span>
              </span>
              <span
                className={`h-2 w-2 rounded-full ring-2 ring-white ${
                  isSupabaseConfigured ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
                title={isSupabaseConfigured ? t.supabaseLive : t.supabaseOffline}
                aria-label={isSupabaseConfigured ? t.supabaseLive : t.supabaseOffline}
              />
            </div>
          </Link>

          {/* Right: ONLY TWO clean controls — ID|EN Segmented Toggle + Settings Popover */}
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Language"
              className="inline-flex h-8 items-center rounded-full border border-slate-200 bg-slate-100/90 p-0.5 text-xs font-bold"
            >
              <button
                type="button"
                onClick={() => setLang('id')}
                className={`rounded-full px-2.5 py-1 transition-all ${
                  lang === 'id'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                aria-pressed={lang === 'id'}
              >
                ID
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-full px-2.5 py-1 transition-all ${
                  lang === 'en'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                aria-pressed={lang === 'en'}
              >
                EN
              </button>
            </div>

            <div className="relative" ref={popoverRef}>
              <button
                type="button"
                onClick={() => setSettingsOpen((prev) => !prev)}
                className={`relative inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                  settingsOpen
                    ? 'border-blue-300 bg-blue-50 text-blue-600'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
                }`}
                aria-label={t.settingsTitle}
                aria-expanded={settingsOpen}
                aria-haspopup="dialog"
              >
                <Settings className="h-4 w-4" />
                {hasAccessibilityActive && (
                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white" />
                )}
              </button>

              {settingsOpen && (
                <div
                  role="dialog"
                  aria-label={t.settingsTitle}
                  className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10"
                >
                  {/* Accessibility Section */}
                  <div className="mb-3">
                    <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {t.accessibilitySection}
                    </div>

                    <div className="space-y-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={calmMode}
                        onClick={() => setCalmMode(!calmMode)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-slate-50"
                      >
                        <div className="flex items-start gap-2.5">
                          <Eye className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                          <div>
                            <div className="text-xs font-bold text-slate-800">
                              {t.calmMode}
                            </div>
                            <div className="text-[11px] leading-snug text-slate-500">
                              {t.calmModeDesc}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            calmMode ? 'bg-blue-600' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                              calmMode ? 'translate-x-4' : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={bionicMode}
                        onClick={() => setBionicMode(!bionicMode)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-slate-50"
                      >
                        <div className="flex items-start gap-2.5">
                          <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                          <div>
                            <div className="text-xs font-bold text-slate-800">
                              {t.bionicMode}
                            </div>
                            <div className="text-[11px] leading-snug text-slate-500">
                              {t.bionicModeDesc}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            bionicMode ? 'bg-blue-600' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                              bionicMode ? 'translate-x-4' : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* TTS Voice Style Section */}
                  <div className="border-t border-slate-100 py-3">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <Volume2 className="h-3.5 w-3.5" />
                      {t.voiceSection}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100/80 p-1">
                      {voiceOptions.map((opt) => {
                        const active = voicePreset === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSelectVoice(opt.id)}
                            className={`rounded-lg px-1.5 py-1.5 text-center text-[11px] font-bold transition-all ${
                              active
                                ? 'bg-white text-blue-600 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                            aria-pressed={active}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* API Keys Button */}
                  <div className="border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        setModalOpen(true);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <span className="flex items-center gap-2">
                        <KeyRound className="h-4 w-4 text-blue-600" />
                        {t.apiKeys}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      <ApiKeyModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}
