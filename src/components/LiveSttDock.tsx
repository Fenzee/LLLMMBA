'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Flag,
  Keyboard,
  Loader2,
  Mic,
  Play,
  Presentation,
  Send,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import { usePreferences } from '@/lib/i18n';
import { DEMO_LECTURE_CONTENT } from '@/lib/demoData';
import { formatSeconds } from '@/lib/slideMatcher';
import { getSavedApiKeys } from '@/lib/apiKeys';
import { autoCorrectTranscript, type TranscriptFix } from '@/lib/transcriptCorrector';
import { RobloxMascot } from './RobloxMascot';
import type { RoomMode, TranscriptSegment } from '@/types/echo';

export interface LiveSttDockProps {
  isHost: boolean;
  roomMode: RoomMode;
  slideCount?: number;
  transcripts: TranscriptSegment[];
  recentFixes?: TranscriptFix[];
  slideKeywords?: string[];
  autoPlayInitial?: boolean;
  onElapsedChange?: (sec: number) => void;
  onProcessSpeech: (
    text: string,
    startSec: number,
    endSec: number,
    forceSlideNum?: number
  ) => Promise<void>;
  onCompilePptDeck?: (audioBlob: Blob | null) => Promise<void>;
  compilingDeck?: boolean;
  hasCompiledDeck?: boolean;
  onEndLectureAndQuiz: (audioBlob: Blob | null, questionCount: number) => Promise<void>;
  generatingQuiz: boolean;
}

interface PendingUtterance {
  text: string;
  startSec: number;
  endSec: number;
}

const DEFAULT_BOOST_KEYWORDS = [
  'flowchart',
  'slide',
  'Dijkstra',
  'algorithm',
  'database',
  'binary',
  'queue',
  'array',
  'recursion',
  'graph',
];

export function LiveSttDock({
  isHost,
  roomMode,
  slideCount = 1,
  transcripts,
  recentFixes = [],
  slideKeywords = [],
  autoPlayInitial = false,
  onElapsedChange,
  onProcessSpeech,
  onCompilePptDeck,
  compilingDeck = false,
  hasCompiledDeck = false,
  onEndLectureAndQuiz,
  generatingQuiz,
}: LiveSttDockProps) {
  const { lang, t } = usePreferences();
  const [micActive, setMicActive] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [liveCaption, setLiveCaption] = useState('');
  const [liveFixes, setLiveFixes] = useState<TranscriptFix[]>([]);
  const [showManualInput, setShowManualInput] = useState(false);
  const [showQuizConfig, setShowQuizConfig] = useState(false);
  const [quizCount, setQuizCount] = useState(5);
  const [manualText, setManualText] = useState('');
  const [sendingManual, setSendingManual] = useState(false);
  const [processingSpeech, setProcessingSpeech] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [demoStepIdx, setDemoStepIdx] = useState(0);
  const [autoPlayingDemo, setAutoPlayingDemo] = useState(false);
  const [runningDemoStep, setRunningDemoStep] = useState(false);
  const [micNotice, setMicNotice] = useState('');
  const [audioLevels, setAudioLevels] = useState<[number, number, number, number]>([
    0.2, 0.25, 0.2, 0.25,
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const deepgramWsRef = useRef<WebSocket | null>(null);
  const keepAliveRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dgReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dgReconnectAttemptsRef = useRef(0);
  const dgRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const sessionStartRef = useRef<number>(Date.now());
  const micActiveRef = useRef(false);
  const slideKeywordsRef = useRef<string[]>(slideKeywords);
  const onProcessSpeechRef = useRef(onProcessSpeech);
  const onCompilePptDeckRef = useRef(onCompilePptDeck);
  const autoCompiledDemoRef = useRef(false);
  const pendingUtteranceRef = useRef<PendingUtterance | null>(null);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechQueueRef = useRef<Promise<void>>(Promise.resolve());
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    slideKeywordsRef.current = slideKeywords;
  }, [slideKeywords]);

  useEffect(() => {
    onProcessSpeechRef.current = onProcessSpeech;
  }, [onProcessSpeech]);

  useEffect(() => {
    onCompilePptDeckRef.current = onCompilePptDeck;
  }, [onCompilePptDeck]);

  useEffect(() => {
    micActiveRef.current = micActive;
  }, [micActive]);

  useEffect(() => {
    onElapsedChange?.(elapsedSec);
  }, [elapsedSec, onElapsedChange]);

  useEffect(() => {
    if (showManualInput) {
      manualInputRef.current?.focus();
    }
  }, [showManualInput]);

  useEffect(() => {
    if (!micActive) return;
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - sessionStartRef.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [micActive]);

  const dispatchSequentially = useCallback(
    (text: string, startSec: number, endSec: number, forceSlideNum?: number): Promise<void> => {
      const clean = text.trim();
      if (!clean) return Promise.resolve();
      const nextTask = speechQueueRef.current
        .catch(() => null)
        .then(async () => {
          setProcessingSpeech(true);
          try {
            await onProcessSpeechRef.current(clean, startSec, endSec, forceSlideNum);
          } finally {
            setProcessingSpeech(false);
          }
        });
      speechQueueRef.current = nextTask;
      return nextTask;
    },
    []
  );

  const flushUtteranceBuffer = useCallback(
    (force = false) => {
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      const pending = pendingUtteranceRef.current;
      if (!pending || !pending.text.trim()) {
        pendingUtteranceRef.current = null;
        return;
      }
      if (!force && pending.text.length < 35) return;
      pendingUtteranceRef.current = null;
      void dispatchSequentially(pending.text, pending.startSec, pending.endSec);
    },
    [dispatchSequentially]
  );

  const enqueueFinalFragment = useCallback(
    (fragment: string) => {
      const clean = fragment.trim();
      if (!clean) return;
      const nowSec = Math.floor((Date.now() - sessionStartRef.current) / 1000);

      if (pendingUtteranceRef.current) {
        pendingUtteranceRef.current = {
          text: `${pendingUtteranceRef.current.text} ${clean}`.replace(/\s+/g, ' ').trim(),
          startSec: pendingUtteranceRef.current.startSec,
          endSec: nowSec,
        };
      } else {
        pendingUtteranceRef.current = {
          text: clean,
          startSec: Math.max(0, nowSec - 3),
          endSec: nowSec,
        };
      }

      // Immediately show live caption text without waiting for batch flush
      setLiveCaption(pendingUtteranceRef.current.text);

      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }

      if (pendingUtteranceRef.current.text.length >= 35) {
        flushUtteranceBuffer(true);
      } else {
        flushTimerRef.current = setTimeout(() => {
          flushUtteranceBuffer(true);
        }, 1800);
      }
    },
    [flushUtteranceBuffer]
  );

  const stopAudioMeter = useCallback(() => {
    if (analyserRafRef.current !== null) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (analyserCtxRef.current) {
      analyserCtxRef.current.close().catch(() => null);
      analyserCtxRef.current = null;
    }
    setAudioLevels([0.2, 0.25, 0.2, 0.25]);
  }, []);

  const startAudioMeter = useCallback(
    (stream: MediaStream) => {
      stopAudioMeter();
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        analyserCtxRef.current = ctx;

        const data = new Uint8Array(analyser.frequencyBinCount);
        let lastFrameTime = 0;

        const tick = (now: number) => {
          if (!micActiveRef.current) return;
          if (now - lastFrameTime >= 65) {
            lastFrameTime = now;
            analyser.getByteFrequencyData(data);
            const norm = (idx: number) => Math.max(0.18, Math.min(1, (data[idx] || 0) / 165));
            setAudioLevels([norm(1), norm(3), norm(6), norm(9)]);
          }
          analyserRafRef.current = requestAnimationFrame(tick);
        };

        analyserRafRef.current = requestAnimationFrame(tick);
      } catch {
        // AudioContext meter is progressive enhancement; ignore errors
      }
    },
    [stopAudioMeter]
  );

  const stopLiveRecording = useCallback(() => {
    setMicActive(false);
    micActiveRef.current = false;
    setInterimText('');
    stopAudioMeter();
    flushUtteranceBuffer(true);

    if (dgReconnectTimerRef.current) {
      clearTimeout(dgReconnectTimerRef.current);
      dgReconnectTimerRef.current = null;
    }
    dgReconnectAttemptsRef.current = 0;

    if (keepAliveRef.current) {
      clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (dgRecorderRef.current && dgRecorderRef.current.state !== 'inactive') {
      try {
        dgRecorderRef.current.stop();
      } catch {
        // ignore
      }
      dgRecorderRef.current = null;
    }
    if (deepgramWsRef.current) {
      try {
        deepgramWsRef.current.close();
      } catch {
        // ignore
      }
      deepgramWsRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  }, [flushUtteranceBuffer, stopAudioMeter]);

  useEffect(() => {
    return () => {
      stopLiveRecording();
    };
  }, [stopLiveRecording]);

  const demoSteps = DEMO_LECTURE_CONTENT[lang].steps;

  // Support 1-click Live Demo autoplay when arriving with ?autoplay=1
  useEffect(() => {
    if (autoPlayInitial && isHost && transcripts.length === 0) {
      setAutoPlayingDemo(true);
    }
  }, [autoPlayInitial, isHost, transcripts.length]);

  useEffect(() => {
    if (!autoPlayingDemo) return;
    if (demoStepIdx >= demoSteps.length) {
      setAutoPlayingDemo(false);
      // In Auto-Listen -> PPT mode, auto-compile the visual PPT deck once the demo finishes
      if (roomMode === 'auto_slide' && !autoCompiledDemoRef.current && onCompilePptDeckRef.current) {
        autoCompiledDemoRef.current = true;
        void speechQueueRef.current
          .catch(() => null)
          .then(() => onCompilePptDeckRef.current?.(null));
      }
      return;
    }

    const step = demoSteps[demoStepIdx];
    const stepDelay =
      demoStepIdx === 0 ? 600 : roomMode === 'auto_slide' ? 1400 : 2800;
    const timer = setTimeout(async () => {
      setElapsedSec(step.endSec);
      setLiveCaption(step.spokenText);
      await dispatchSequentially(step.spokenText, step.startSec, step.endSec, step.slideNumber);
      setDemoStepIdx((prev) => prev + 1);
    }, stepDelay);

    return () => clearTimeout(timer);
  }, [autoPlayingDemo, demoStepIdx, demoSteps, dispatchSequentially, roomMode]);

  const startBrowserSpeechFallback = useCallback(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicNotice(t.micUnsupported);
      setMicActive(true);
      micActiveRef.current = true;
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = lang === 'id' ? 'id-ID' : 'en-US';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const raw = result[0]?.transcript || '';
        if (result.isFinal) {
          const cleanRaw = raw.trim();
          if (cleanRaw) {
            const fixed = autoCorrectTranscript(cleanRaw, lang, slideKeywordsRef.current);
            if (fixed.fixes.length > 0) setLiveFixes(fixed.fixes);
            enqueueFinalFragment(fixed.correctedText);
          }
        } else {
          interim += raw;
        }
      }
      setInterimText(
        interim ? autoCorrectTranscript(interim, lang, slideKeywordsRef.current).correctedText : ''
      );
    };

    recognition.onend = () => {
      if (micActiveRef.current) {
        try {
          recognition.start();
        } catch {
          // ignore restart error
        }
      }
    };

    recognition.start();
    recognitionRef.current = recognition;
    setMicActive(true);
    micActiveRef.current = true;
  }, [enqueueFinalFragment, lang, t.micUnsupported]);

  const startLiveRecording = async () => {
    setMicNotice('');
    sessionStartRef.current = Date.now() - elapsedSec * 1000;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.start(1000);
      mediaRecorderRef.current = recorder;

      setMicActive(true);
      micActiveRef.current = true;
      startAudioMeter(stream);

      const { deepgramKey } = getSavedApiKeys();
      const effectiveDeepgram = deepgramKey || process.env.NEXT_PUBLIC_DEEPGRAM_API_KEY || '';

      if (effectiveDeepgram) {
        const connectDeepgram = (mediaStream: MediaStream) => {
          const dgLang = lang === 'id' ? 'id' : 'en';
          const mergedKeywords = Array.from(
            new Set(
              [...slideKeywordsRef.current, ...DEFAULT_BOOST_KEYWORDS]
                .map((k) => k.trim())
                .filter((k) => k.length >= 2)
            )
          ).slice(0, 20);

          const kwParams = mergedKeywords
            .map((term) => `keywords=${encodeURIComponent(`${term}:3`)}`)
            .join('&');

          const wsUrl =
            `wss://api.deepgram.com/v1/listen?model=nova-2&language=${dgLang}` +
            `&smart_format=true&punctuate=true&interim_results=true` +
            `&endpointing=350&utterance_end_ms=1000` +
            (kwParams ? `&${kwParams}` : '');

          const ws = new WebSocket(wsUrl, ['token', effectiveDeepgram]);
          let fellBack = false;
          let opened = false;

          ws.onopen = () => {
            opened = true;
            dgReconnectAttemptsRef.current = 0;
            const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
              ? 'audio/webm;codecs=opus'
              : MediaRecorder.isTypeSupported('audio/webm')
                ? 'audio/webm'
                : undefined;

            const dgRecorder = mimeType
              ? new MediaRecorder(mediaStream, { mimeType })
              : new MediaRecorder(mediaStream);

            dgRecorder.ondataavailable = (e) => {
              if (e.data.size > 0 && ws.readyState === WebSocket.OPEN) {
                ws.send(e.data);
              }
            };
            dgRecorder.start(250);
            dgRecorderRef.current = dgRecorder;

            if (keepAliveRef.current) clearInterval(keepAliveRef.current);
            keepAliveRef.current = setInterval(() => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'KeepAlive' }));
              }
            }, 8000);
          };

          ws.onmessage = (event) => {
            try {
              const parsed = JSON.parse(event.data);
              if (parsed?.type === 'UtteranceEnd') {
                flushUtteranceBuffer(true);
                return;
              }
              const raw = parsed?.channel?.alternatives?.[0]?.transcript || '';
              if (!raw.trim()) return;

              const fixed = autoCorrectTranscript(raw, lang, slideKeywordsRef.current);
              if (fixed.fixes.length > 0) setLiveFixes(fixed.fixes);

              if (parsed.is_final) {
                setInterimText('');
                enqueueFinalFragment(fixed.correctedText);
              } else {
                setInterimText(fixed.correctedText);
              }
            } catch {
              // ignore malformed frames
            }
          };

          ws.onerror = () => {
            if (keepAliveRef.current) {
              clearInterval(keepAliveRef.current);
              keepAliveRef.current = null;
            }
            if (!opened && !fellBack && micActiveRef.current) {
              fellBack = true;
              startBrowserSpeechFallback();
            }
          };

          ws.onclose = () => {
            if (keepAliveRef.current) {
              clearInterval(keepAliveRef.current);
              keepAliveRef.current = null;
            }
            if (dgRecorderRef.current && dgRecorderRef.current.state !== 'inactive') {
              try {
                dgRecorderRef.current.stop();
              } catch {
                // ignore
              }
              dgRecorderRef.current = null;
            }
            if (!micActiveRef.current || fellBack) return;

            // Long-session resilience (2–3 hr lectures): auto-reconnect socket cleanly on drops
            if (opened && streamRef.current && dgReconnectAttemptsRef.current < 5) {
              dgReconnectAttemptsRef.current += 1;
              const delayMs = 1500 * dgReconnectAttemptsRef.current;
              dgReconnectTimerRef.current = setTimeout(() => {
                if (micActiveRef.current && streamRef.current) {
                  connectDeepgram(streamRef.current);
                }
              }, delayMs);
              return;
            }

            fellBack = true;
            startBrowserSpeechFallback();
          };

          deepgramWsRef.current = ws;
        };

        connectDeepgram(stream);
        return;
      }

      startBrowserSpeechFallback();
    } catch {
      setMicActive(false);
      micActiveRef.current = false;
      stopAudioMeter();
      setMicNotice(t.micUnsupported);
    }
  };

  const handleSingleDemoStep = async () => {
    if (runningDemoStep) return;
    setRunningDemoStep(true);
    try {
      const step = demoSteps[demoStepIdx % demoSteps.length];
      setElapsedSec(step.endSec);
      setLiveCaption(step.spokenText);
      await dispatchSequentially(step.spokenText, step.startSec, step.endSec, step.slideNumber);
      setDemoStepIdx((prev) => prev + 1);
    } finally {
      setRunningDemoStep(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim() || sendingManual) return;
    setSendingManual(true);
    try {
      const startSec = elapsedSec;
      const endSec = elapsedSec + 8;
      setElapsedSec(endSec);
      const fixed = autoCorrectTranscript(manualText.trim(), lang, slideKeywordsRef.current);
      if (fixed.fixes.length > 0) setLiveFixes(fixed.fixes);
      setLiveCaption(fixed.correctedText);
      setManualText('');
      setShowManualInput(false);
      await dispatchSequentially(fixed.correctedText, startSec, endSec);
    } finally {
      setSendingManual(false);
    }
  };

  const handleStopAndBuildPpt = async () => {
    if (!onCompilePptDeck || compilingDeck) return;
    stopLiveRecording();
    await speechQueueRef.current.catch(() => null);
    const audioBlob =
      audioChunksRef.current.length > 0
        ? new Blob(audioChunksRef.current, { type: 'audio/webm' })
        : null;
    await onCompilePptDeck(audioBlob);
  };

  const handleEndAndQuiz = async (requestedCount?: number) => {
    const safeCount = Math.max(3, Math.min(20, Math.round(requestedCount ?? quizCount)));
    setShowQuizConfig(false);
    stopLiveRecording();
    await speechQueueRef.current.catch(() => null);
    const audioBlob =
      audioChunksRef.current.length > 0
        ? new Blob(audioChunksRef.current, { type: 'audio/webm' })
        : null;
    await onEndLectureAndQuiz(audioBlob, safeCount);
  };

  const latestSegment = transcripts[transcripts.length - 1];
  const captionDisplay = interimText || liveCaption || latestSegment?.text || '';
  const displayedFixes = recentFixes.length > 0 ? recentFixes : liveFixes;
  const topFix = displayedFixes[0];

  return (
    <div className="fixed bottom-4 left-1/2 z-30 w-[94%] max-w-3xl -translate-x-1/2">
      {/* Compact Unified Quiz Question-Count Picker Popover (Default: 5 soal) */}
      {isHost && showQuizConfig && (
        <div className="glass-dock mb-2 rounded-2xl p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-slate-900">
                {lang === 'id'
                  ? 'Buat Kuis Gabungan Semua Materi'
                  : 'Generate Unified Material Quiz'}
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                {lang === 'id'
                  ? `Menggabungkan ${slideCount} slide materi inti & ${transcripts.length} segmen transkrip.`
                  : `Combines all ${slideCount} core slides & ${transcripts.length} transcript segments.`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowQuizConfig(false)}
              aria-label="Close quiz picker"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 text-[11px] font-bold text-slate-500">
                {lang === 'id' ? 'Jumlah soal:' : 'Questions:'}
              </span>
              {[5, 8, 10, 15].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQuizCount(preset)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${
                    quizCount === preset
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {preset}
                  {preset === 5 && (
                    <span className="ml-1 text-[10px] font-semibold opacity-75">
                      {lang === 'id' ? '(default)' : '(default)'}
                    </span>
                  )}
                </button>
              ))}
              <input
                type="number"
                min={3}
                max={20}
                value={quizCount}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val)) setQuizCount(Math.max(1, Math.min(20, val)));
                }}
                aria-label={lang === 'id' ? 'Jumlah soal kuis' : 'Quiz question count'}
                className="w-14 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-center font-mono text-xs font-bold text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => handleEndAndQuiz(quizCount)}
              disabled={generatingQuiz}
              className="tactile-btn-primary inline-flex items-center gap-1.5 !rounded-full px-4 py-1.5 text-xs font-bold"
            >
              {generatingQuiz ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Flag className="h-3.5 w-3.5" />
              )}
              <span>
                {lang === 'id'
                  ? `Buat Kuis (${Math.max(3, Math.min(20, quizCount))} Soal)`
                  : `Build Quiz (${Math.max(3, Math.min(20, quizCount))} Qs)`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Optional Floating Manual Speech Input Popover (ONLY shown when ⌨️ toggled) */}
      {isHost && showManualInput && (
        <form
          onSubmit={handleManualSubmit}
          className="glass-dock mb-2 flex items-center gap-2 rounded-2xl p-2"
        >
          <input
            ref={manualInputRef}
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setShowManualInput(false);
            }}
            placeholder={t.manualSpeechPlaceholder}
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 sm:text-sm"
          />
          <button
            type="submit"
            disabled={sendingManual || !manualText.trim()}
            className="tactile-btn-primary inline-flex shrink-0 items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
          >
            {sendingManual ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{t.sendSpeech}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowManualInput(false)}
            aria-label="Close input"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </form>
      )}

      {/* Subtle Mic Notice */}
      {micNotice && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/95 px-3 py-1.5 text-xs font-medium text-amber-900 shadow-sm backdrop-blur-sm">
          <span className="truncate">{micNotice}</span>
          <button
            type="button"
            onClick={() => setMicNotice('')}
            className="shrink-0 text-amber-700 hover:text-amber-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Floating Glass Studio Pill */}
      <div className="glass-dock rounded-2xl px-3.5 py-2.5">
        {/* Compact 1-line Live Caption Strip + Tiny Auto-Fix Chip */}
        <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                micActive
                  ? 'animate-pulse bg-rose-500'
                  : processingSpeech
                    ? 'animate-pulse bg-blue-500'
                    : 'bg-slate-300'
              }`}
            />
            <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
              {formatSeconds(elapsedSec)}
            </span>
            <p
              className={`min-w-0 flex-1 truncate text-xs sm:text-[13px] ${
                interimText
                  ? 'italic text-slate-500'
                  : captionDisplay
                    ? 'font-medium text-slate-800'
                    : 'text-slate-400'
              }`}
            >
              {captionDisplay ||
                (lang === 'id'
                  ? 'Siap mendengarkan kuliah atau klik Demo...'
                  : 'Ready for live lecture audio or click Demo...')}
            </p>
          </div>

          {topFix && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              <Wand2 className="h-3 w-3" />
              <span className="max-w-[160px] truncate">
                {topFix.from} → <strong>{topFix.to}</strong>
              </span>
            </span>
          )}
        </div>

        {/* Essential Studio Controls Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <RobloxMascot size="sm" listening={micActive} className="!h-9 !w-9" />

            {isHost ? (
              <div className="flex items-center gap-2">
                {!micActive ? (
                  <button
                    type="button"
                    onClick={startLiveRecording}
                    className="tactile-btn-mint inline-flex items-center gap-1.5 !rounded-full px-4 py-1.5 text-xs font-bold sm:text-sm"
                  >
                    <Mic className="h-4 w-4" />
                    <span>{lang === 'id' ? 'Mulai' : 'Start'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopLiveRecording}
                    className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-4 py-1.5 text-xs font-bold text-white shadow-[0_4px_0_#BE123C] transition-all hover:bg-rose-700 active:translate-y-0.5 active:shadow-[0_1px_0_#BE123C] sm:text-sm"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>{lang === 'id' ? 'Stop' : 'Stop'}</span>
                    {/* Live AnalyserNode Audio Level Bars */}
                    <span className="ml-0.5 flex h-4 items-end gap-[2px]" aria-hidden="true">
                      {audioLevels.map((lvl, idx) => (
                        <span
                          key={idx}
                          className="w-[3px] rounded-full bg-white/95 transition-[height] duration-75"
                          style={{ height: `${Math.round(lvl * 14) + 2}px` }}
                        />
                      ))}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <span className="text-xs font-semibold text-slate-600">
                {t.liveCaptionTitle}
              </span>
            )}
          </div>

          {isHost && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSingleDemoStep}
                disabled={runningDemoStep}
                title={t.simulateStep}
                className="tactile-btn-white inline-flex items-center gap-1.5 !rounded-full px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                {runningDemoStep ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-blue-600 text-blue-600" />
                )}
                <span>Demo</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowQuizConfig(false);
                  setShowManualInput((prev) => !prev);
                }}
                aria-label={t.sendSpeech}
                aria-expanded={showManualInput}
                title={t.manualSpeechPlaceholder}
                className={`tactile-btn-white inline-flex h-8 w-8 items-center justify-center !rounded-full transition-colors ${
                  showManualInput ? '!border-blue-400 !bg-blue-50 text-blue-600' : 'text-slate-600'
                }`}
              >
                <Keyboard className="h-4 w-4" />
              </button>

              {roomMode === 'auto_slide' && onCompilePptDeck && (
                <button
                  type="button"
                  onClick={handleStopAndBuildPpt}
                  disabled={compilingDeck || (!micActive && transcripts.length === 0)}
                  className="tactile-btn-primary inline-flex items-center gap-1.5 !rounded-full px-3.5 py-1.5 text-xs font-bold disabled:opacity-45 sm:text-sm"
                >
                  {compilingDeck ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Presentation className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {compilingDeck
                      ? lang === 'id'
                        ? 'Menyusun PPT...'
                        : 'Building PPT...'
                      : micActive
                        ? lang === 'id'
                          ? 'Stop & Buat PPT'
                          : 'Stop & Build PPT'
                        : hasCompiledDeck
                          ? lang === 'id'
                            ? 'Update PPT'
                            : 'Rebuild PPT'
                          : lang === 'id'
                            ? 'Buat Slide PPT'
                            : 'Build PPT'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowManualInput(false);
                  setShowQuizConfig((prev) => !prev);
                }}
                disabled={generatingQuiz || compilingDeck}
                aria-expanded={showQuizConfig}
                className={`${
                  roomMode === 'auto_slide' ? 'tactile-btn-white text-slate-700' : 'tactile-btn-primary'
                } inline-flex items-center gap-1.5 !rounded-full px-3.5 py-1.5 text-xs font-bold sm:text-sm`}
              >
                {generatingQuiz ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Flag className="h-3.5 w-3.5" />
                )}
                <span>{generatingQuiz ? (lang === 'id' ? 'Membuat...' : 'Building...') : 'Quiz'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
