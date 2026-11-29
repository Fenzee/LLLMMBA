'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Maximize2,
  Minimize2,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { usePreferences } from '@/lib/i18n';
import { formatSeconds } from '@/lib/slideMatcher';
import { playRobloxVoice, stopRobloxVoice, type TtsStateDetail } from '@/lib/robloxVoice';
import type { SlideRecord } from '@/types/echo';
import { BionicText } from './BionicText';
import { CuteSlideIllustration } from './CuteSlideIllustration';

interface PptDeckViewProps {
  slides: SlideRecord[];
  activeSlideNumber: number;
  onSelectSlide: (slideNum: number) => void;
  translating?: boolean;
}

export function PptDeckView({
  slides,
  activeSlideNumber,
  onSelectSlide,
  translating = false,
}: PptDeckViewProps) {
  const { lang, t } = usePreferences();
  const [fullscreen, setFullscreen] = useState(false);
  const [ttsState, setTtsState] = useState<{ speaking: boolean; loading: boolean }>({
    speaking: false,
    loading: false,
  });

  const sorted = [...slides].sort((a, b) => a.slide_number - b.slide_number);
  const currentIdx = Math.max(
    0,
    sorted.findIndex((s) => s.slide_number === activeSlideNumber)
  );
  const slide = sorted[currentIdx] || sorted[0];

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<TtsStateDetail>).detail;
      setTtsState({
        speaking: Boolean(detail?.speaking),
        loading: Boolean(detail?.loading),
      });
    };
    window.addEventListener('echo-tts-state', handler);
    return () => window.removeEventListener('echo-tts-state', handler);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' && currentIdx < sorted.length - 1) {
        onSelectSlide(sorted[currentIdx + 1].slide_number);
      } else if (e.key === 'ArrowLeft' && currentIdx > 0) {
        onSelectSlide(sorted[currentIdx - 1].slide_number);
      } else if (e.key === 'Escape' && fullscreen) {
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentIdx, sorted, onSelectSlide, fullscreen]);

  if (!slide) return null;

  const meta = slide.visual_meta || {};
  const isBusy = ttsState.speaking || ttsState.loading;

  const handleReadSlide = async () => {
    if (isBusy) {
      stopRobloxVoice();
      return;
    }
    const bullets = (slide.summary_bullets || []).join('. ');
    const keyPart = slide.key_term?.term
      ? `${slide.key_term.term}: ${slide.key_term.definition}`
      : '';
    const pureMaterial = `${slide.smart_title}. ${bullets}. ${keyPart}`.trim();
    await playRobloxVoice(pureMaterial, lang);
  };

  const slideTypeBadge =
    meta.slideType === 'cover'
      ? lang === 'en'
        ? 'OVERVIEW'
        : 'PENGANTAR'
      : meta.slideType === 'warning'
        ? lang === 'en'
          ? 'KEY PITFALL'
          : 'JEBAKAN PENTING'
        : meta.slideType === 'comparison'
          ? lang === 'en'
            ? 'COMPARISON'
            : 'PERBANDINGAN'
          : meta.slideType === 'process'
            ? lang === 'en'
              ? 'STEP-BY-STEP'
              : 'ALUR PROSES'
            : meta.slideType === 'summary'
              ? lang === 'en'
                ? 'RECAP'
                : 'RANGKUMAN'
              : lang === 'en'
                ? 'CORE CONCEPT'
                : 'MATERI INTI';

  const cardInner = (
    <div
      className={`premium-card relative flex flex-col justify-between overflow-hidden bg-white ${
        fullscreen
          ? 'mx-auto h-full w-full max-w-6xl p-8 sm:p-10'
          : 'min-h-[380px] w-full p-5 sm:p-6'
      }`}
    >
      {/* Subtle Top Accent Bar */}
      <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#10B981]" />

      {/* Top Slide Header Row */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-700">
            Slide {slide.slide_number} / {sorted.length}
          </span>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold tracking-wide text-slate-600">
            {slideTypeBadge}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600">
            <Clock className="h-3 w-3" />
            {formatSeconds(slide.start_timestamp_sec)}
          </span>
          {slide.is_exam_important && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700">
              <AlertTriangle className="h-3 w-3" />
              {t.examAlertBadge}
            </span>
          )}
          {translating && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
              <Loader2 className="h-3 w-3 animate-spin" />
              {lang === 'en' ? 'Translating to EN...' : 'Menerjemahkan ke ID...'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReadSlide}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
              isBusy
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/60'
            }`}
          >
            {ttsState.loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
            ) : ttsState.speaking ? (
              <Square className="h-3 w-3 fill-current" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-blue-600" />
            )}
            <span>
              {ttsState.loading
                ? lang === 'en'
                  ? 'Loading...'
                  : 'Memuat...'
                : ttsState.speaking
                  ? lang === 'en'
                    ? 'Stop'
                    : 'Stop'
                  : lang === 'en'
                    ? 'Read Slide'
                    : 'Bacakan'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            title={fullscreen ? 'Exit Fullscreen' : 'Fullscreen Present'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main 16:9 Two-Column PPT Stage: Core Material Left + Cute Visual Illustration Right */}
      <div className="grid flex-1 items-center gap-5 md:grid-cols-12">
        <div className="space-y-3 md:col-span-7">
          <h2 className="text-xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-2xl">
            {slide.smart_title}
          </h2>

          {slide.summary_bullets?.length > 0 && (
            <ul className="space-y-2">
              {slide.summary_bullets.map((b, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-[13.5px] leading-snug text-slate-800"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-[11px] font-bold text-white">
                    {i + 1}
                  </span>
                  <div className="flex-1">
                    <BionicText text={b} />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {slide.key_term?.term && (
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-3.5 py-2.5">
              <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
                <BookmarkCheck className="h-3.5 w-3.5" />
                {t.keyTermLabel} • {slide.key_term.term}
              </div>
              <p className="text-xs leading-relaxed text-slate-700">
                <BionicText text={slide.key_term.definition} />
              </p>
            </div>
          )}

          {meta.analogy && (
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2 text-xs leading-relaxed text-emerald-950">
              <span className="mr-1.5 inline-flex items-center gap-1 font-extrabold text-emerald-700">
                <Sparkles className="h-3.5 w-3.5" />
                {t.analogyLabel}:
              </span>
              {meta.analogy}
            </div>
          )}
        </div>

        <div className="md:col-span-5">
          <CuteSlideIllustration
            scene={meta.visualScene || 'concept_intro'}
            labels={meta.visualLabels}
            mascotTip={meta.mascotTip}
          />
        </div>
      </div>

      {/* Clean PPT Deck Pager Footer */}
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5">
        <button
          type="button"
          onClick={() => currentIdx > 0 && onSelectSlide(sorted[currentIdx - 1].slide_number)}
          disabled={currentIdx <= 0}
          className="tactile-btn-white inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
          {lang === 'en' ? 'Previous Slide' : 'Slide Sebelumnya'}
        </button>

        <div className="flex items-center gap-1.5">
          {sorted.map((s) => (
            <button
              key={s.slide_number}
              type="button"
              onClick={() => onSelectSlide(s.slide_number)}
              aria-label={`Slide ${s.slide_number}`}
              className={`h-2 rounded-full transition-all ${
                s.slide_number === slide.slide_number
                  ? 'w-6 bg-[#2563EB]'
                  : 'w-2 bg-slate-300 hover:bg-slate-400'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            currentIdx < sorted.length - 1 && onSelectSlide(sorted[currentIdx + 1].slide_number)
          }
          disabled={currentIdx >= sorted.length - 1}
          className="tactile-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold disabled:opacity-40"
        >
          {lang === 'en' ? 'Next Slide' : 'Slide Berikutnya'}
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-sm sm:p-8">
        {cardInner}
      </div>
    );
  }

  return cardInner;
}
