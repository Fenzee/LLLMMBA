'use client';

import React, { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Clock,
  Compass,
  Copy,
  Lightbulb,
  Loader2,
  MessageCircleQuestion,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { usePreferences } from '@/lib/i18n';
import { formatSeconds } from '@/lib/slideMatcher';
import { playRobloxVoice, stopRobloxVoice, type TtsStateDetail } from '@/lib/robloxVoice';
import type { HighlightExplanation, SlideRecord } from '@/types/echo';
import { BionicText } from './BionicText';
import { MermaidDiagram } from './MermaidDiagram';

export interface SmartReadableSlideProps {
  slide: SlideRecord | undefined;
  highlights?: HighlightExplanation[];
  onQuickExplain?: (text: string) => void;
  explaining?: boolean;
  /** True while AI is automatically digesting core material from a PDF page */
  digesting?: boolean;
  /** True while AI is dynamically translating this slide into the active UI language */
  translating?: boolean;
  /** When false (default in 3-Pane App Shell), Flowchart & Recs live in the Right Co-Pilot Sidebar */
  showSideTabs?: boolean;
  /** Compact padding & heading scale when paired below PdfSlideViewer */
  compact?: boolean;
}

type SlideTab = 'summary' | 'flowchart' | 'recs';

export function SmartReadableSlide({
  slide,
  highlights = [],
  onQuickExplain,
  explaining = false,
  digesting = false,
  translating = false,
  showSideTabs = false,
  compact = false,
}: SmartReadableSlideProps) {
  const { t, lang } = usePreferences();
  const [activeTab, setActiveTab] = useState<SlideTab>('summary');
  const [copiedQuestion, setCopiedQuestion] = useState(false);
  const [ttsState, setTtsState] = useState<{ speaking: boolean; loading: boolean }>({
    speaking: false,
    loading: false,
  });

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

  if (!slide) {
    return (
      <div className="premium-card p-6">
        <p className="text-sm font-medium text-slate-500">{t.noSmartSlideYet}</p>
      </div>
    );
  }

  const handleCopyQuestion = () => {
    const q = slide.recommendations?.askLecturerQuestion;
    if (!q) return;
    navigator.clipboard.writeText(q).catch(() => null);
    setCopiedQuestion(true);
    setTimeout(() => setCopiedQuestion(false), 1500);
  };

  const isBusyVoice = ttsState.speaking || ttsState.loading;

  const handleReadSlide = async () => {
    if (isBusyVoice) {
      stopRobloxVoice();
      return;
    }
    // Strictly read core slide material only (topic title + core bullets + key term), zero meta filler
    const parts: string[] = [];
    if (slide.smart_title?.trim()) parts.push(slide.smart_title.trim());
    if (slide.summary_bullets?.length > 0) {
      parts.push(...slide.summary_bullets.filter(Boolean));
    }
    if (slide.key_term?.term) {
      parts.push(`${slide.key_term.term}. ${slide.key_term.definition || ''}`.trim());
    }
    const pureMaterial = parts.join('. ').trim();
    await playRobloxVoice(pureMaterial || `Slide ${slide.slide_number}`, lang);
  };

  const extraCount = (slide.recommendations ? 1 : 0) + highlights.length;

  return (
    <article className={`premium-card ${compact ? 'p-5' : 'p-6 sm:p-7'}`}>
      {/* Editorial Top Meta Row + Clean Read Aloud Control */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-blue-200/80 bg-blue-50 px-3 py-0.5 text-xs font-bold text-blue-700">
            {t.slidesTab} #{slide.slide_number}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600">
            <Clock className="h-3 w-3 text-slate-400" />
            {formatSeconds(slide.start_timestamp_sec)}
          </span>
          {slide.is_exam_important && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
              {t.examAlertBadge}
            </span>
          )}
          {translating && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
              <Loader2 className="h-3 w-3 animate-spin" />
              {lang === 'en' ? 'Translating to EN...' : 'Menerjemahkan ke ID...'}
            </span>
          )}
          {digesting && !translating && (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
              <Loader2 className="h-3 w-3 animate-spin" />
              {lang === 'en' ? 'Extracting Core Material...' : 'Menyaring Materi Inti...'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleReadSlide}
          disabled={digesting || translating}
          aria-label={isBusyVoice ? t.stopVoiceBtn : t.readSlideBtn}
          className={`inline-flex items-center gap-1.5 !rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all disabled:opacity-50 ${
            ttsState.speaking
              ? 'tactile-btn-primary'
              : 'tactile-btn-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {ttsState.loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
              <span>{lang === 'id' ? 'Memuat...' : 'Loading...'}</span>
            </>
          ) : ttsState.speaking ? (
            <>
              <span className="flex h-3 items-end gap-0.5" aria-hidden="true">
                <span className="h-2 w-0.5 animate-pulse rounded-full bg-white" />
                <span className="h-3 w-0.5 animate-bounce rounded-full bg-white" />
                <span className="h-1.5 w-0.5 animate-pulse rounded-full bg-white" />
              </span>
              <Square className="h-3 w-3 fill-current" />
              <span>{lang === 'id' ? 'Stop' : 'Stop'}</span>
            </>
          ) : (
            <>
              <Volume2 className="h-3.5 w-3.5 text-blue-600" />
              <span>{lang === 'id' ? 'Bacakan' : 'Read Aloud'}</span>
            </>
          )}
        </button>
      </div>

      {/* Editorial Heading */}
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {t.smartSlideHeader}
      </div>
      <h2
        className={`font-bold tracking-tight text-slate-900 ${
          compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
        }`}
      >
        {slide.smart_title || `Slide ${slide.slide_number}`}
      </h2>

      {/* Optional standalone tabs when used outside the 3-Pane Co-Pilot Shell */}
      {showSideTabs && (
        <div className="mt-4 flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('summary')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'summary'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t.tabSummary}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('flowchart')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'flowchart'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t.tabFlowchart}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recs')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'recs'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <span>{t.tabRecs}</span>
            {extraCount > 0 && (
              <span className="rounded-full bg-white/20 px-1.5 text-[10px] font-bold">
                {extraCount}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Main Summary Bullets & Indigo Key Term Box */}
      {(!showSideTabs || activeTab === 'summary') && (
        <div className="mt-5 space-y-4">
          {digesting && (!slide.summary_bullets || slide.summary_bullets.length === 0) ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>
                  {lang === 'en'
                    ? 'AI is extracting the core takeaways for this slide...'
                    : 'AI sedang menyaring poin materi inti halaman ini...'}
                </span>
              </div>
              <div className="h-11 animate-pulse rounded-2xl bg-slate-100" />
              <div className="h-11 animate-pulse rounded-2xl bg-slate-100" />
              <div className="h-11 w-4/5 animate-pulse rounded-2xl bg-slate-100" />
            </div>
          ) : slide.summary_bullets?.length > 0 ? (
            <ul className="space-y-2.5">
              {slide.summary_bullets.map((bullet, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-[15px] leading-relaxed text-slate-800"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white shadow-sm">
                    {idx + 1}
                  </span>
                  <div className="flex-1">
                    <BionicText text={bullet} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-sm text-slate-500">
              {t.noSmartSlideYet}
            </div>
          )}

          {slide.key_term?.term && (
            <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/60 p-4">
              <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                <BookmarkCheck className="h-4 w-4 text-indigo-600" />
                <span>{t.keyTermLabel}</span>
                <span className="text-indigo-400">•</span>
                <span className="text-slate-900">{slide.key_term.term}</span>
              </div>
              <p className="text-sm leading-relaxed text-slate-700">
                <BionicText text={slide.key_term.definition} />
              </p>
            </div>
          )}
        </div>
      )}

      {/* Standalone Flowchart Tab */}
      {showSideTabs && activeTab === 'flowchart' && (
        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {t.flowchartLabel}
            </span>
            {slide.raw_text && onQuickExplain && (
              <button
                type="button"
                onClick={() => onQuickExplain(slide.smart_title || slide.raw_text.slice(0, 140))}
                disabled={explaining}
                className="tactile-btn-primary inline-flex items-center gap-1.5 !rounded-full px-3 py-1 text-xs font-semibold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {explaining ? t.explaining : lang === 'id' ? 'Diagram Baru' : 'New Diagram'}
              </button>
            )}
          </div>
          {slide.mermaid_code ? (
            <MermaidDiagram code={slide.mermaid_code} />
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
              {t.noFlowchartYet}
            </div>
          )}
        </div>
      )}

      {/* Standalone Recs & Analogies Tab */}
      {showSideTabs && activeTab === 'recs' && (
        <div className="mt-4 space-y-4">
          {slide.recommendations ? (
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  {t.recPrereq}
                </div>
                <p className="text-sm leading-relaxed text-slate-600">
                  {slide.recommendations.prerequisite}
                </p>
              </div>
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-blue-800">
                    <MessageCircleQuestion className="h-4 w-4 text-blue-600" />
                    {t.recAsk}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyQuestion}
                    className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50"
                    title="Copy question"
                  >
                    {copiedQuestion ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-sm font-medium leading-relaxed text-slate-800">
                  &ldquo;{slide.recommendations.askLecturerQuestion}&rdquo;
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <Compass className="h-4 w-4 text-emerald-600" />
                  {t.recNext}
                </div>
                <p className="text-sm leading-relaxed text-slate-700">
                  {slide.recommendations.nextStudyTopic}
                </p>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
              {t.noRecsYet}
            </p>
          )}

          {highlights.length > 0 && (
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {t.highlightResultsTitle}
              </h3>
              {highlights.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                      &ldquo;{item.highlighted_text.slice(0, 70)}
                      {item.highlighted_text.length > 70 ? '...' : ''}&rdquo;
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        playRobloxVoice(`${item.simplified_explanation} ${item.analogy}`, lang)
                      }
                      className="tactile-btn-white inline-flex items-center gap-1 !rounded-full px-2.5 py-1 text-xs font-semibold text-slate-700"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-blue-600" />
                      {t.listenAnalogyBtn}
                    </button>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800">
                    <BionicText text={item.simplified_explanation} />
                  </p>
                  <div className="mt-2.5 rounded-xl border-l-4 border-blue-500 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                    <strong className="font-semibold text-blue-700">{t.analogyLabel}: </strong>
                    {item.analogy}
                  </div>
                  {item.mermaid_code && (
                    <div className="mt-3">
                      <MermaidDiagram code={item.mermaid_code} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
