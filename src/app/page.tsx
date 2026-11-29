'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  FileText,
  FileUp,
  GitBranch,
  Headphones,
  Layers,
  Mic,
  Users,
  Zap,
} from 'lucide-react';
import { usePreferences } from '@/lib/i18n';
import { extractPdfSlides, type ExtractedPdfPage } from '@/lib/pdfClient';
import { generateRoomCode, getSupabaseClient } from '@/lib/supabase';
import { DEMO_LECTURE_CONTENT } from '@/lib/demoData';
import { RobloxMascot } from '@/components/RobloxMascot';
import type { RoomMode, RoomRecord } from '@/types/echo';

export default function LobbyPage() {
  const router = useRouter();
  const { lang, t } = usePreferences();

  const [roomTitle, setRoomTitle] = useState('');
  // Abstract Step 1 default: PDF Sync Co-Pilot with 1-click switch to Voice Auto-Slide
  const [mode, setMode] = useState<RoomMode>('pdf');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfPages, setPdfPages] = useState<ExtractedPdfPage[]>([]);
  const [parsingPdf, setParsingPdf] = useState(false);
  const [creating, setCreating] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [recentRooms, setRecentRooms] = useState<RoomRecord[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    supabase
      .from('rooms')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(5)
      .then(({ data }) => {
        if (data) setRecentRooms(data as RoomRecord[]);
      });
  }, []);

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setPdfFile(file);
    setParsingPdf(true);
    try {
      const pages = await extractPdfSlides(file);
      setPdfPages(pages);
      if (!roomTitle.trim()) {
        setRoomTitle(file.name.replace(/\.pdf$/i, ''));
      }
    } catch (err) {
      setErrorMsg(
        lang === 'id'
          ? `Gagal membaca PDF: ${err instanceof Error ? err.message : 'Format tidak didukung'}`
          : `Failed to parse PDF: ${err instanceof Error ? err.message : 'Invalid format'}`
      );
    } finally {
      setParsingPdf(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (mode === 'pdf' && !pdfFile) {
      setErrorMsg(
        lang === 'id'
          ? 'Unggah slide PDF terlebih dahulu, atau alihkan ke mode Voice Auto-Slide.'
          : 'Please upload a lecture PDF first, or switch to Voice Auto-Slide mode.'
      );
      return;
    }

    setCreating(true);
    try {
      const supabase = getSupabaseClient();
      const code = generateRoomCode();
      const title =
        roomTitle.trim() ||
        (lang === 'id' ? 'Kuliah Live EchoLecture' : 'EchoLecture Live Session');

      let pdfUrl: string | null = null;
      if (supabase && mode === 'pdf' && pdfFile) {
        const path = `${code}/slides-${Date.now()}.pdf`;
        const { error: uploadErr } = await supabase.storage
          .from('lecture-media')
          .upload(path, pdfFile, { contentType: 'application/pdf', upsert: true });
        if (!uploadErr) {
          const { data: pub } = supabase.storage.from('lecture-media').getPublicUrl(path);
          pdfUrl = pub.publicUrl;
        }
      }

      if (supabase) {
        const { data: roomRow, error: roomErr } = await supabase
          .from('rooms')
          .insert({
            code,
            title,
            mode,
            language: lang,
            pdf_url: pdfUrl,
            active_slide: 1,
            status: 'live',
          })
          .select()
          .single();

        if (roomErr || !roomRow) {
          throw new Error(roomErr?.message || 'Failed to create room in Supabase');
        }

        if (mode === 'pdf' && pdfPages.length > 0) {
          const slideRows = pdfPages.map((p) => ({
            room_id: roomRow.id,
            slide_number: p.slideNumber,
            raw_text: p.rawText,
            smart_title: p.firstLineTitle,
            summary_bullets: [],
            start_timestamp_sec: 0,
            visual_meta: { isCoreMaterial: p.isCoreMaterial },
          }));
          await supabase.from('slides').insert(slideRows);
        } else {
          await supabase.from('slides').insert({
            room_id: roomRow.id,
            slide_number: 1,
            raw_text: '',
            smart_title: title,
            summary_bullets: [],
            start_timestamp_sec: 0,
            visual_meta: { isCoreMaterial: true, isCompiledPpt: false, sourceLang: lang },
          });
        }
      }

      router.push(`/room/${code}?role=host`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create room');
      setCreating(false);
    }
  };

  const handleLaunchDemo = async () => {
    setCreating(true);
    setErrorMsg('');
    try {
      const supabase = getSupabaseClient();
      const code = generateRoomCode();
      const demo = DEMO_LECTURE_CONTENT[lang];

      if (supabase) {
        const { data: roomRow, error: roomErr } = await supabase
          .from('rooms')
          .insert({
            code,
            title: demo.roomTitle,
            mode: 'auto_slide',
            language: lang,
            active_slide: 1,
            status: 'live',
          })
          .select()
          .single();

        if (roomErr || !roomRow) throw new Error(roomErr?.message || 'Demo room creation failed');

        await supabase.from('slides').insert({
          room_id: roomRow.id,
          slide_number: 1,
          raw_text: demo.sampleHighlightText,
          smart_title: demo.roomTitle,
          summary_bullets: [],
          start_timestamp_sec: 0,
        });
      }

      router.push(`/room/${code}?role=host&autoplay=1`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Demo start failed');
      setCreating(false);
    }
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/room/${cleaned}?role=student`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Clean Editorial Hero */}
      <section className="mx-auto mb-10 flex max-w-3xl flex-col items-center text-center">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/90 py-1 pl-1.5 pr-3.5 text-xs font-bold tracking-wide text-slate-600 shadow-sm">
          <RobloxMascot size="sm" className="!h-6 !w-6" />
          <span>{t.heroBadge}</span>
        </div>

        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.1]">
          {t.heroTitle}
        </h1>

        <p className="mt-4 max-w-2xl text-sm font-medium leading-relaxed text-slate-600 sm:text-base">
          {t.heroSubtitle}
        </p>

        <div className="mt-6">
          <button
            type="button"
            onClick={handleLaunchDemo}
            disabled={creating}
            className="tactile-btn-white inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-slate-800"
          >
            <Zap className="h-4 w-4 text-blue-600" />
            <span>{t.demoJudgeBtn.replace(/^⚡\s*/, '')}</span>
          </button>
        </div>
      </section>

      {errorMsg && (
        <div className="mx-auto mb-6 max-w-3xl rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-center text-sm font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Balanced 2-Column Lobby Grid: Host Lecture + Join Classroom */}
      <section className="grid items-stretch gap-6 lg:grid-cols-12">
        {/* Host Lecture Card */}
        <div className="premium-card flex flex-col justify-between p-6 sm:p-7 lg:col-span-7">
          <div>
            <div className="mb-6 flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                  {t.hostCardTitle}
                </h2>
                <p className="text-xs font-medium text-slate-500">{t.hostCardDesc}</p>
              </div>
            </div>

            <form id="host-room-form" onSubmit={handleCreateRoom} className="space-y-5">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t.roomTitleLabel}
                </label>
                <input
                  type="text"
                  value={roomTitle}
                  onChange={(e) => setRoomTitle(e.target.value)}
                  placeholder={t.roomTitlePlaceholder}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                />
              </div>

              {/* Clean 1-Click Mode Selector: Default PDF Sync Co-Pilot | Voice Auto-Slide */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('pdf');
                    setErrorMsg('');
                  }}
                  className={`relative rounded-2xl border-[1.5px] p-4 text-left transition-all ${
                    mode === 'pdf'
                      ? 'border-blue-500 bg-blue-50/50 ring-4 ring-blue-500/10'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <FileUp
                        className={`h-4 w-4 ${
                          mode === 'pdf' ? 'text-blue-600' : 'text-slate-400'
                        }`}
                      />
                      {t.modePdfSync}
                    </span>
                    {mode === 'pdf' ? (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                        {t.defaultBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">{t.modePdfSyncDesc}</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('auto_slide');
                    setErrorMsg('');
                  }}
                  className={`relative rounded-2xl border-[1.5px] p-4 text-left transition-all ${
                    mode === 'auto_slide'
                      ? 'border-blue-500 bg-blue-50/50 ring-4 ring-blue-500/10'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Mic
                        className={`h-4 w-4 ${
                          mode === 'auto_slide' ? 'text-blue-600' : 'text-slate-400'
                        }`}
                      />
                      {t.modeAutoSlide}
                    </span>
                    {mode === 'auto_slide' && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">{t.modeAutoSlideDesc}</p>
                </button>
              </div>

              {mode === 'pdf' && (
                <div className="rounded-2xl border-[1.5px] border-dashed border-slate-300 bg-slate-50/60 p-4 transition-colors hover:border-blue-400 hover:bg-blue-50/30">
                  <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 text-center">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm ring-1 ring-slate-200/80">
                      <FileUp className="h-5 w-5" />
                    </div>
                    <span className="text-sm font-bold text-slate-800">{t.uploadPdfLabel}</span>
                    <span className="text-xs text-slate-500">{t.pdfDropHint}</span>
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={handlePdfUpload}
                      className="hidden"
                    />
                    {parsingPdf && (
                      <span className="mt-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                        Parsing PDF...
                      </span>
                    )}
                    {pdfFile && !parsingPdf && (() => {
                      const coreCount = pdfPages.filter((p) => p.isCoreMaterial).length;
                      const skippedCount = pdfPages.length - coreCount;
                      return (
                        <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                          <Check className="h-3.5 w-3.5" />
                          {pdfFile.name} ·{' '}
                          {skippedCount > 0
                            ? lang === 'id'
                              ? `${coreCount} materi inti (dari ${pdfPages.length} hal)`
                              : `${coreCount} core slides (of ${pdfPages.length} pages)`
                            : `${pdfPages.length} ${t.pdfLoadedPages}`}
                        </span>
                      );
                    })()}
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={creating || parsingPdf}
                className="tactile-btn-primary flex w-full items-center justify-center gap-2 py-3 text-sm font-bold sm:text-[15px]"
              >
                <span>{creating ? t.creatingRoom : t.createRoomBtn}</span>
                {!creating && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          </div>
        </div>

        {/* Student Join Classroom Card */}
        <div className="premium-card flex flex-col justify-between p-6 sm:p-7 lg:col-span-5">
          <div>
            <div className="mb-6 flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                  {t.joinCardTitle}
                </h2>
                <p className="text-xs font-medium text-slate-500">{t.joinCardDesc}</p>
              </div>
            </div>

            <form onSubmit={handleJoin} className="space-y-3">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={t.roomCodePlaceholder}
                maxLength={10}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 font-mono text-base font-bold uppercase tracking-[0.2em] text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:font-medium placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 transition-colors focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
              />
              <button
                type="submit"
                disabled={!joinCode.trim()}
                className="tactile-btn-mint flex w-full items-center justify-center gap-2 py-3 text-sm font-bold sm:text-[15px]"
              >
                <span>{t.joinRoomBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-5">
            <h3 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t.recentRoomsTitle}
            </h3>
            {recentRooms.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs font-medium text-slate-500">
                {t.noRecentRooms}
              </p>
            ) : (
              <div className="space-y-2">
                {recentRooms.map((rm) => (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => router.push(`/room/${rm.code}?role=student`)}
                    className="group flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-left transition-all hover:border-blue-300 hover:bg-blue-50/40"
                  >
                    <div className="min-w-0 pr-3">
                      <div className="truncate text-xs font-bold text-slate-800 group-hover:text-blue-700">
                        {rm.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            rm.status === 'live' ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                        <span>{rm.mode === 'pdf' ? 'PDF Sync' : 'Auto-PPT'}</span>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-700 shadow-sm">
                      {rm.code}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Sleek Single-Line 4-Pill Value Strip */}
      <section className="mt-10 flex flex-wrap items-center justify-center gap-2.5">
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/80 px-3.5 py-1.5 text-xs font-semibold text-slate-600">
          <Layers className="h-3.5 w-3.5 text-blue-600" />
          {t.feat1Title}
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/80 px-3.5 py-1.5 text-xs font-semibold text-slate-600">
          <GitBranch className="h-3.5 w-3.5 text-emerald-600" />
          {t.feat2Title}
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/80 px-3.5 py-1.5 text-xs font-semibold text-slate-600">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
          {t.feat3Title}
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/80 px-3.5 py-1.5 text-xs font-semibold text-slate-600">
          <Headphones className="h-3.5 w-3.5 text-indigo-600" />
          {t.feat4Title}
        </span>
      </section>
    </div>
  );
}
