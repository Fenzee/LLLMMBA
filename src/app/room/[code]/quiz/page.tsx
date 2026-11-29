'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
  Square,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import { usePreferences } from '@/lib/i18n';
import { broadcastRoomSync, getSupabaseClient } from '@/lib/supabase';
import { getAiHeaders } from '@/lib/apiKeys';
import { formatSeconds } from '@/lib/slideMatcher';
import { playRobloxVoice, stopRobloxVoice } from '@/lib/robloxVoice';
import { RobloxMascot } from '@/components/RobloxMascot';
import type {
  HighlightExplanation,
  QuizQuestion,
  QuizRecord,
  RoomRecord,
  SlideRecord,
  TranscriptSegment,
} from '@/types/echo';

const PRESET_COUNTS = [5, 8, 10, 15];

export default function QuizPage() {
  const params = useParams<{ code: string }>();
  const roomCode = (params?.code || '').toUpperCase();
  const { lang, t } = usePreferences();

  const [room, setRoom] = useState<RoomRecord | null>(null);
  const [slides, setSlides] = useState<SlideRecord[]>([]);
  const [transcripts, setTranscripts] = useState<TranscriptSegment[]>([]);
  const [highlights, setHighlights] = useState<HighlightExplanation[]>([]);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    async function loadQuiz() {
      const supabase = getSupabaseClient();
      if (!supabase || !roomCode) {
        setLoading(false);
        return;
      }

      const { data: roomRow } = await supabase
        .from('rooms')
        .select('*')
        .eq('code', roomCode)
        .maybeSingle();

      if (!roomRow) {
        setLoading(false);
        return;
      }

      const typedRoom = roomRow as RoomRecord;
      setRoom(typedRoom);

      const [quizRes, slidesRes, segRes, hlRes] = await Promise.all([
        supabase.from('quizzes').select('*').eq('room_id', typedRoom.id).maybeSingle(),
        supabase
          .from('slides')
          .select('*')
          .eq('room_id', typedRoom.id)
          .order('slide_number', { ascending: true }),
        supabase
          .from('transcript_segments')
          .select('*')
          .eq('room_id', typedRoom.id)
          .order('start_sec', { ascending: true }),
        supabase
          .from('highlight_explanations')
          .select('*')
          .eq('room_id', typedRoom.id)
          .order('created_at', { ascending: false }),
      ]);

      if (slidesRes.data) setSlides(slidesRes.data as SlideRecord[]);
      if (segRes.data) setTranscripts(segRes.data as TranscriptSegment[]);
      if (hlRes.data) setHighlights(hlRes.data as HighlightExplanation[]);

      if (quizRes.data) {
        const typedQuiz = quizRes.data as QuizRecord;
        const loadedQs = Array.isArray(typedQuiz.questions) ? typedQuiz.questions : [];
        setQuestions(loadedQs);
        if (loadedQs.length >= 3 && loadedQs.length <= 20) {
          setQuestionCount(loadedQs.length);
        }
      }
      setLoading(false);
    }

    loadQuiz();

    return () => {
      stopRobloxVoice();
    };
  }, [roomCode]);

  useEffect(() => {
    const onTtsState = (ev: Event) => {
      const detail = (ev as CustomEvent<{ speaking?: boolean; loading?: boolean }>).detail;
      if (!detail?.speaking && !detail?.loading && !room?.audio_url) {
        setSpeakingId(null);
      }
    };
    window.addEventListener('echo-tts-state', onTtsState);
    return () => window.removeEventListener('echo-tts-state', onTtsState);
  }, [room?.audio_url]);

  const handleGenerateCombinedQuiz = useCallback(async () => {
    if (!room || generating) return;
    const safeCount = Math.max(3, Math.min(20, Math.round(questionCount || 5)));
    setQuestionCount(safeCount);
    setGenerating(true);
    setGenError('');
    stopRobloxVoice();
    setSpeakingId(null);

    try {
      const res = await fetch('/api/ai/generate-quiz', {
        method: 'POST',
        headers: getAiHeaders(),
        body: JSON.stringify({
          slides,
          transcriptSegments: transcripts,
          highlights,
          questionCount: safeCount,
          lang,
        }),
      });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(data.error || 'Failed to generate quiz');
      }

      const freshQuestions = data.questions as QuizQuestion[];
      const supabase = getSupabaseClient();
      if (supabase) {
        await supabase.from('quizzes').upsert(
          {
            room_id: room.id,
            questions: freshQuestions,
          },
          { onConflict: 'room_id' }
        );
        broadcastRoomSync({ roomCode, type: 'quiz_ready' });
      }

      setQuestions(freshQuestions);
      setAnswers({});
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : lang === 'id'
            ? 'Gagal menyusun kuis, silakan coba lagi.'
            : 'Failed to generate quiz, please retry.'
      );
    } finally {
      setGenerating(false);
    }
  }, [room, generating, questionCount, slides, transcripts, highlights, lang, roomCode]);

  const handleSeekAudio = async (q: QuizQuestion) => {
    if (room?.audio_url && audioRef.current) {
      if (speakingId === q.id && !audioRef.current.paused) {
        audioRef.current.pause();
        setSpeakingId(null);
        return;
      }
      audioRef.current.currentTime = Math.max(0, q.audioTimestampSec);
      audioRef.current.play().catch(() => null);
      setSpeakingId(q.id);
      return;
    }

    if (speakingId === q.id) {
      stopRobloxVoice();
      setSpeakingId(null);
      return;
    }

    setSpeakingId(q.id);
    await playRobloxVoice(q.transcriptExcerpt || q.explanation, lang);
  };

  if (loading) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center justify-center gap-3 px-4 py-20 text-center">
        <RobloxMascot size="md" />
        <p className="text-sm font-bold text-slate-600">
          {lang === 'id' ? 'Memuat kuis kuliah...' : 'Loading lecture quiz...'}
        </p>
      </div>
    );
  }

  const coreSlideCount =
    slides.filter((s) => s.visual_meta?.isCoreMaterial !== false).length || slides.length;
  const answeredCount = Object.keys(answers).length;
  const correctCount = questions.filter((q) => answers[q.id] === q.correctIndex).length;
  const progressPct =
    questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Top Bar: Back + Live Score Pill */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/room/${roomCode}?role=student`}
          className="tactile-btn-white inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t.backToRoom}</span>
        </Link>

        {questions.length > 0 && (
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-xs font-extrabold text-emerald-700">
            <Trophy className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              {t.scoreLabel}: {correctCount} / {questions.length}
            </span>
          </div>
        )}
      </div>

      {/* Quiz Header, Unified Material Generator (Default 5) & Audio Bar */}
      <div className="premium-card mb-6 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <RobloxMascot size="md" speaking={Boolean(speakingId)} />
          <div className="min-w-0 flex-1">
            {room?.title && (
              <div className="mb-1 flex items-center gap-2 text-xs font-bold text-blue-600">
                <span className="truncate">{room.title}</span>
                <span className="rounded-md bg-blue-50 px-1.5 py-0.5 font-mono text-[11px]">
                  {roomCode}
                </span>
              </div>
            )}
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              {t.quizTitle}
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{t.quizSubtitle}</p>
          </div>
        </div>

        {/* Combined All-Materials Question Count Picker (Default 5) */}
        <div className="mt-5 rounded-2xl border border-blue-200/70 bg-blue-50/40 p-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
              <Layers className="h-3.5 w-3.5 text-blue-600" />
              <span>
                {lang === 'id'
                  ? 'Gabungkan Semua Materi Kuliah'
                  : 'Combine All Lecture Materials'}
              </span>
            </div>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
              {coreSlideCount} {lang === 'id' ? 'slide inti' : 'core slides'} · {transcripts.length}{' '}
              {lang === 'id' ? 'transkrip' : 'transcripts'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-slate-600">
                {lang === 'id' ? 'Jumlah soal:' : 'Questions:'}
              </span>
              {PRESET_COUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQuestionCount(preset)}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                    questionCount === preset
                      ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                  }`}
                >
                  {preset}
                  {preset === 5 ? (lang === 'id' ? ' · Default' : ' · Default') : ''}
                </button>
              ))}
              <input
                type="number"
                min={3}
                max={20}
                value={questionCount}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val)) setQuestionCount(Math.max(1, Math.min(20, val)));
                }}
                aria-label={lang === 'id' ? 'Jumlah soal custom' : 'Custom question count'}
                className="w-16 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-center font-mono text-xs font-bold text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleGenerateCombinedQuiz}
              disabled={generating || !room}
              className="tactile-btn-primary inline-flex items-center gap-1.5 !rounded-full px-4 py-1.5 text-xs font-bold disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : questions.length > 0 ? (
                <RefreshCw className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>
                {generating
                  ? lang === 'id'
                    ? 'Menyusun Soal...'
                    : 'Generating...'
                  : questions.length > 0
                    ? lang === 'id'
                      ? `Buat Ulang (${Math.max(3, Math.min(20, questionCount))} Soal)`
                      : `Regenerate (${Math.max(3, Math.min(20, questionCount))} Qs)`
                    : lang === 'id'
                      ? `Buat Kuis (${Math.max(3, Math.min(20, questionCount))} Soal)`
                      : `Generate Quiz (${Math.max(3, Math.min(20, questionCount))} Qs)`}
              </span>
            </button>
          </div>

          {genError && (
            <p className="mt-2 text-xs font-semibold text-rose-600">{genError}</p>
          )}
        </div>

        {/* Subtle Progress Track */}
        {questions.length > 0 && (
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>
                {answeredCount} / {questions.length}{' '}
                {lang === 'id' ? 'terjawab' : 'answered'}
              </span>
              <span className="font-mono">{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Audio Recording Bar */}
        <div className="mt-5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Volume2 className="h-4 w-4 text-blue-600" />
            <span>{t.audioPlayerTitle}</span>
          </div>
          {room?.audio_url ? (
            <audio
              ref={audioRef}
              controls
              src={room.audio_url}
              onEnded={() => setSpeakingId(null)}
              onPause={() => setSpeakingId(null)}
              className="h-10 w-full"
            />
          ) : (
            <p className="text-xs font-medium leading-relaxed text-slate-600">
              {t.noAudioRecording}
            </p>
          )}
        </div>
      </div>

      {/* Empty State or Questions */}
      {questions.length === 0 ? (
        <div className="premium-card p-10 text-center">
          <p className="mx-auto max-w-md text-sm font-medium leading-relaxed text-slate-600">
            {t.quizEmptyHint}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleGenerateCombinedQuiz}
              disabled={generating || !room}
              className="tactile-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>
                {generating
                  ? lang === 'id'
                    ? 'Menyusun Kuis...'
                    : 'Generating Quiz...'
                  : lang === 'id'
                    ? `Buat Kuis Gabungan (${Math.max(3, Math.min(20, questionCount))} Soal)`
                    : `Generate Unified Quiz (${Math.max(3, Math.min(20, questionCount))} Qs)`}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {questions.map((q, qIdx) => {
            const picked = answers[q.id];
            const hasAnswered = typeof picked === 'number';
            const isCorrect = picked === q.correctIndex;
            const isPlayingThis = speakingId === q.id;
            const formattedTs = formatSeconds(q.audioTimestampSec);

            return (
              <div key={q.id} className="premium-card p-5 sm:p-6">
                {/* Question Metadata */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    {t.questionWord} {qIdx + 1} / {questions.length}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600">
                    <Clock className="h-3 w-3 text-slate-400" />
                    Slide #{q.slideNumber} · {formattedTs}
                  </span>
                </div>

                {/* Question Prompt */}
                <h2 className="mb-4 text-base font-bold leading-snug text-slate-900 sm:text-lg">
                  {q.question}
                </h2>

                {/* Answer Options */}
                <div className="space-y-2.5">
                  {q.options.map((opt, oIdx) => {
                    const isPicked = picked === oIdx;
                    const isRightOpt = q.correctIndex === oIdx;

                    let cardStyle =
                      'border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/30';
                    let badgeStyle = 'bg-slate-100 text-slate-600';

                    if (hasAnswered) {
                      if (isRightOpt) {
                        cardStyle = 'border-emerald-500 bg-emerald-50/70 text-emerald-950';
                        badgeStyle = 'bg-emerald-600 text-white';
                      } else if (isPicked) {
                        cardStyle = 'border-rose-400 bg-rose-50/70 text-rose-950';
                        badgeStyle = 'bg-rose-500 text-white';
                      } else {
                        cardStyle = 'border-slate-200/70 bg-slate-50/40 text-slate-500';
                        badgeStyle = 'bg-slate-100 text-slate-400';
                      }
                    }

                    return (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border-[1.5px] px-4 py-3 text-left text-sm font-semibold transition-all ${cardStyle}`}
                      >
                        <span className="flex items-center gap-3">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold transition-colors ${badgeStyle}`}
                          >
                            {String.fromCharCode(65 + oIdx)}
                          </span>
                          <span className="leading-snug">{opt}</span>
                        </span>

                        {hasAnswered && isRightOpt && (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                        )}
                        {hasAnswered && isPicked && !isRightOpt && (
                          <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Emerald / Rose Feedback + Prominent Tactile Timestamp Seek Button */}
                {hasAnswered && (
                  <div
                    className={`mt-4 rounded-xl border p-4 ${
                      isCorrect
                        ? 'border-emerald-200 bg-emerald-50/60'
                        : 'border-rose-200 bg-rose-50/60'
                    }`}
                  >
                    <p
                      className={`mb-1 text-xs font-extrabold uppercase tracking-wide ${
                        isCorrect ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {isCorrect ? t.correctLabel : t.incorrectLabel}
                    </p>
                    <p className="mb-3 text-sm leading-relaxed text-slate-700">
                      {q.explanation}
                    </p>

                    {q.transcriptExcerpt && (
                      <div className="mb-3.5 rounded-lg border-l-2 border-slate-300 bg-white/90 px-3.5 py-2 text-xs italic leading-relaxed text-slate-600">
                        &ldquo;{q.transcriptExcerpt}&rdquo;
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleSeekAudio(q)}
                      className={`${
                        isPlayingThis ? 'tactile-btn-primary' : 'tactile-btn-amber'
                      } inline-flex items-center gap-2 px-4 py-2 text-xs font-bold sm:text-sm`}
                    >
                      {isPlayingThis ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" />
                          <span>{t.stopVoiceBtn.replace(/^⏹️\s*/, '')}</span>
                        </>
                      ) : (
                        <span>
                          {t.seekAudioBtn} [{formattedTs}]
                        </span>
                      )}
                      <span className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[11px]">
                        Slide #{q.slideNumber}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Completion Card */}
          {answeredCount === questions.length && (
            <div className="premium-card flex flex-wrap items-center justify-between gap-4 border-blue-200 bg-blue-50/40 p-5 sm:p-6">
              <div className="flex items-center gap-3.5">
                <RobloxMascot size="sm" />
                <div>
                  <div className="text-lg font-extrabold text-slate-900">
                    {t.scoreLabel}: {correctCount} / {questions.length}
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-slate-600">
                    {t.quizDoneSummary}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopRobloxVoice();
                  setSpeakingId(null);
                  setAnswers({});
                }}
                className="tactile-btn-white px-4 py-2 text-xs font-bold text-slate-800"
              >
                {t.retryQuiz}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
