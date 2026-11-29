'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Download,
  FileText,
  Filter,
  GitBranch,
  GraduationCap,
  Hand,
  Lightbulb,
  Loader2,
  MessageCircleQuestion,
  Plus,
  Presentation,
  Radio,
  Sparkles,
  UserCheck,
  Volume2,
  Wand2,
} from 'lucide-react';
import { usePreferences } from '@/lib/i18n';
import { broadcastRoomSync, getSupabaseClient } from '@/lib/supabase';
import { detectExamEmphasis, formatSeconds, matchTranscriptToSlide } from '@/lib/slideMatcher';
import { getAiHeaders } from '@/lib/apiKeys';
import { buildStudyPackMarkdown } from '@/lib/exportMarkdown';
import {
  autoCorrectTranscript,
  extractSlideKeywords,
  type TranscriptFix,
} from '@/lib/transcriptCorrector';
import { playRobloxVoice } from '@/lib/robloxVoice';
import { PdfSlideViewer } from '@/components/PdfSlideViewer';
import { SmartReadableSlide } from '@/components/SmartReadableSlide';
import { PptDeckView } from '@/components/PptDeckView';
import { RobloxMascot } from '@/components/RobloxMascot';
import { MermaidDiagram } from '@/components/MermaidDiagram';
import { BionicText } from '@/components/BionicText';
import { LiveSttDock } from '@/components/LiveSttDock';
import type {
  HighlightExplanation,
  Language,
  RoomRecord,
  SlideRecord,
  SlideVisualMeta,
  TranscriptSegment,
} from '@/types/echo';

type CopilotTab = 'flowchart' | 'insights' | 'transcript';

interface FloatingAnchor {
  top: number;
  left: number;
}

const ID_HINT_RE =
  /\b(yang|dan|untuk|dengan|dari|pada|adalah|dalam|atau|tidak|tabel|baris|kolom|menjadi|sebagai|dapat|akan|oleh|secara|menggunakan|ketika|harus|berdasarkan|hanya|semua)\b/gi;
const EN_HINT_RE =
  /\b(the|and|for|with|from|that|this|are|is|in|or|not|table|rows|columns|into|when|using|should|based|which|each|between|through|only|all)\b/gi;

function slideNeedsTranslation(
  slide: SlideRecord,
  targetLang: Language,
  roomLang?: Language
): boolean {
  const hasContent =
    (slide.summary_bullets && slide.summary_bullets.length > 0) ||
    Boolean(slide.smart_title && slide.smart_title.trim().length > 4);
  if (!hasContent) return false;

  const declared = slide.visual_meta?.sourceLang;
  if (declared === 'id' || declared === 'en') {
    return declared !== targetLang;
  }

  const sample = `${slide.smart_title || ''} ${(slide.summary_bullets || []).join(' ')}`;
  const idHits = (sample.match(ID_HINT_RE) || []).length;
  const enHits = (sample.match(EN_HINT_RE) || []).length;

  if (targetLang === 'en') {
    if (idHits >= 2 && idHits >= enHits) return true;
    if (roomLang === 'id' && enHits === 0 && sample.trim().length > 12) return true;
    return false;
  }
  if (enHits >= 2 && enHits > idHits) return true;
  if (roomLang === 'en' && idHits === 0 && sample.trim().length > 12) return true;
  return false;
}

function RoomWorkspaceInner() {
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { lang, t } = usePreferences();

  const roomCode = (params?.code || '').toUpperCase();
  const initialRole = searchParams.get('role') === 'host' ? 'host' : 'student';
  const autoPlayInitial = searchParams.get('autoplay') === '1';

  const [role, setRole] = useState<'host' | 'student'>(initialRole);
  const [room, setRoom] = useState<RoomRecord | null>(null);
  const [slides, setSlides] = useState<SlideRecord[]>([]);
  const [transcripts, setTranscripts] = useState<TranscriptSegment[]>([]);
  const [highlights, setHighlights] = useState<HighlightExplanation[]>([]);
  const [recentFixes, setRecentFixes] = useState<TranscriptFix[]>([]);
  const [viewSlideNum, setViewSlideNum] = useState<number>(1);
  const [autoFollow, setAutoFollow] = useState(true);
  const [copilotTab, setCopilotTab] = useState<CopilotTab>('flowchart');
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedQuestion, setCopiedQuestion] = useState(false);
  const [flagToast, setFlagToast] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [liveElapsedSec, setLiveElapsedSec] = useState(0);

  // Smart PDF Core Material filter + auto-digest state
  const [coreOnlyFilter, setCoreOnlyFilter] = useState(true);
  const [digestingSlides, setDigestingSlides] = useState<Record<number, boolean>>({});
  const digestInFlightRef = useRef<Set<string>>(new Set());

  // Full dynamic bilingual slide translation cache (keyed by `${slide.id}:${lang}`)
  const [localizedCache, setLocalizedCache] = useState<Record<string, Partial<SlideRecord>>>({});
  const [translatingKey, setTranslatingKey] = useState<string | null>(null);
  const translateInFlightRef = useRef<Set<string>>(new Set());

  // Auto-Listen (2-3h) -> Stop -> Visual PPT Deck state
  const [compilingDeck, setCompilingDeck] = useState(false);
  const [compileNotice, setCompileNotice] = useState('');
  const [autoStageView, setAutoStageView] = useState<'capture' | 'ppt'>('capture');

  // Floating Explain AI pill for auto_slide spoken excerpt card
  const excerptBoxRef = useRef<HTMLDivElement | null>(null);
  const [selectedAutoText, setSelectedAutoText] = useState('');
  const [autoFloatPos, setAutoFloatPos] = useState<FloatingAnchor | null>(null);

  const slidesRef = useRef<SlideRecord[]>([]);
  const transcriptsRef = useRef<TranscriptSegment[]>([]);
  const highlightsRef = useRef<HighlightExplanation[]>([]);
  const roomRef = useRef<RoomRecord | null>(null);

  useEffect(() => {
    slidesRef.current = slides;
  }, [slides]);

  useEffect(() => {
    transcriptsRef.current = transcripts;
  }, [transcripts]);

  useEffect(() => {
    highlightsRef.current = highlights;
  }, [highlights]);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const slideKeywords = useMemo(() => extractSlideKeywords(slides), [slides]);
  const slideKeywordsRef = useRef<string[]>(slideKeywords);

  useEffect(() => {
    slideKeywordsRef.current = slideKeywords;
  }, [slideKeywords]);

  const loadRoomData = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !roomCode) {
      setLoading(false);
      return;
    }

    const { data: roomData } = await supabase
      .from('rooms')
      .select('*')
      .eq('code', roomCode)
      .maybeSingle();

    if (!roomData) {
      setLoading(false);
      return;
    }

    const typedRoom = roomData as RoomRecord;
    setRoom(typedRoom);

    const [slidesRes, segRes, highRes] = await Promise.all([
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
    if (highRes.data) setHighlights(highRes.data as HighlightExplanation[]);
    if (autoFollow) setViewSlideNum(typedRoom.active_slide || 1);
    setLoading(false);
  }, [roomCode, autoFollow]);

  useEffect(() => {
    loadRoomData();
  }, [loadRoomData]);

  // Supabase Realtime + BroadcastChannel cross-tab sync
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !room?.id) return;

    const channel = supabase
      .channel(`room-sync-${room.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${room.id}` },
        (payload) => {
          const updated = payload.new as RoomRecord;
          if (!updated) return;
          setRoom(updated);
          if (autoFollow) setViewSlideNum(updated.active_slide || 1);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'slides', filter: `room_id=eq.${room.id}` },
        (payload) => {
          const rec = payload.new as SlideRecord;
          if (!rec) return;
          setSlides((prev) => {
            const exists = prev.some((s) => s.id === rec.id || s.slide_number === rec.slide_number);
            const next = exists
              ? prev.map((s) => (s.slide_number === rec.slide_number ? rec : s))
              : [...prev, rec];
            return next.sort((a, b) => a.slide_number - b.slide_number);
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'transcript_segments',
          filter: `room_id=eq.${room.id}`,
        },
        (payload) => {
          const seg = payload.new as TranscriptSegment;
          if (!seg) return;
          setTranscripts((prev) =>
            prev.some((p) => p.id === seg.id)
              ? prev.map((p) => (p.id === seg.id ? seg : p))
              : [...prev, seg]
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'highlight_explanations',
          filter: `room_id=eq.${room.id}`,
        },
        (payload) => {
          const hl = payload.new as HighlightExplanation;
          if (!hl) return;
          setHighlights((prev) => (prev.some((p) => p.id === hl.id) ? prev : [hl, ...prev]));
        }
      )
      .subscribe();

    let bc: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel('echolecture-sync');
      bc.onmessage = (ev) => {
        if (ev.data?.roomCode === roomCode) loadRoomData();
      };
    }

    return () => {
      supabase.removeChannel(channel);
      bc?.close();
    };
  }, [room?.id, roomCode, autoFollow, loadRoomData]);

  // Dismiss floating highlight pill when selection collapses
  useEffect(() => {
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        setSelectedAutoText('');
        setAutoFloatPos(null);
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, []);

  useEffect(() => {
    setSelectedAutoText('');
    setAutoFloatPos(null);
  }, [viewSlideNum]);

  const displaySlides = useMemo(
    () =>
      slides.map((s) => {
        const localized = localizedCache[`${s.id}:${lang}`];
        if (!localized) return s;
        return {
          ...s,
          ...localized,
          visual_meta: localized.visual_meta
            ? { ...(s.visual_meta || {}), ...localized.visual_meta }
            : s.visual_meta,
        };
      }),
    [slides, localizedCache, lang]
  );

  const nonCoreSlidesCount = useMemo(
    () => slides.filter((s) => s.visual_meta?.isCoreMaterial === false).length,
    [slides]
  );

  const hasCoreFilterOption =
    room?.mode === 'pdf' && nonCoreSlidesCount > 0 && slides.length > nonCoreSlidesCount;

  const visibleSlides = useMemo(() => {
    if (hasCoreFilterOption && coreOnlyFilter) {
      return displaySlides.filter((s) => s.visual_meta?.isCoreMaterial !== false);
    }
    return displaySlides;
  }, [displaySlides, hasCoreFilterOption, coreOnlyFilter]);

  const hasCompiledDeck = useMemo(
    () =>
      room?.mode === 'auto_slide' &&
      slides.some((s) =>
        Boolean(
          s.visual_meta?.isCompiledPpt ||
            (s.summary_bullets && s.summary_bullets.length > 0 && s.visual_meta?.visualScene)
        )
      ),
    [room?.mode, slides]
  );

  // Auto-switch Auto-Listen stage into 16:9 PPT Deck once compiled slides arrive (Host + Realtime Students)
  const prevCompiledRef = useRef(false);
  useEffect(() => {
    if (hasCompiledDeck && !prevCompiledRef.current) {
      setAutoStageView('ppt');
    }
    prevCompiledRef.current = hasCompiledDeck;
  }, [hasCompiledDeck]);

  // Auto-skip cover/TOC page in PDF mode when Core Material filter is ON
  useEffect(() => {
    if (
      room?.mode === 'pdf' &&
      hasCoreFilterOption &&
      coreOnlyFilter &&
      visibleSlides.length > 0 &&
      !visibleSlides.some((s) => s.slide_number === viewSlideNum)
    ) {
      setViewSlideNum(visibleSlides[0].slide_number);
    }
  }, [room?.mode, hasCoreFilterOption, coreOnlyFilter, visibleSlides, viewSlideNum]);

  const rawCurrentSlide = useMemo(
    () => slides.find((s) => s.slide_number === viewSlideNum) || slides[0],
    [slides, viewSlideNum]
  );

  const currentSlide = useMemo(
    () => displaySlides.find((s) => s.slide_number === viewSlideNum) || displaySlides[0],
    [displaySlides, viewSlideNum]
  );

  const slideHighlights = useMemo(
    () => highlights.filter((h) => h.slide_number === viewSlideNum),
    [highlights, viewSlideNum]
  );

  const slideTranscripts = useMemo(
    () => transcripts.filter((tr) => tr.slide_number === viewSlideNum),
    [transcripts, viewSlideNum]
  );

  // PDF Mode: Auto-digest active PDF page into core material bullets in the user's selected language
  useEffect(() => {
    if (!room || room.mode !== 'pdf' || !rawCurrentSlide) return;
    if ((rawCurrentSlide.summary_bullets?.length || 0) > 0) return;
    const rawText = rawCurrentSlide.raw_text?.trim() || '';
    if (rawText.length < 25) return;

    const slideId = rawCurrentSlide.id;
    const slideNum = rawCurrentSlide.slide_number;
    if (digestInFlightRef.current.has(slideId)) return;

    digestInFlightRef.current.add(slideId);
    setDigestingSlides((prev) => ({ ...prev, [slideNum]: true }));

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/ai/digest-pdf-slide', {
          method: 'POST',
          headers: getAiHeaders(),
          body: JSON.stringify({
            rawText,
            slideNumber: slideNum,
            roomTitle: room.title,
            lang,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        const mergedMeta: SlideVisualMeta = {
          ...(rawCurrentSlide.visual_meta || {}),
          ...(data.visualMeta || {}),
          sourceLang: lang,
        };

        const patch: Partial<SlideRecord> = {
          smart_title: data.smartTitle || rawCurrentSlide.smart_title,
          summary_bullets: Array.isArray(data.summaryBullets) ? data.summaryBullets : [],
          key_term: data.keyTerm || null,
          mermaid_code: data.mermaidCode || '',
          recommendations: data.recommendations || null,
          is_exam_important: Boolean(rawCurrentSlide.is_exam_important || data.isExamImportant),
          visual_meta: mergedMeta,
        };

        const supabase = getSupabaseClient();
        if (supabase) {
          await supabase
            .from('slides')
            .update({
              ...patch,
              updated_at: new Date().toISOString(),
            })
            .eq('id', slideId);
        }

        if (!cancelled) {
          setSlides((prev) =>
            prev.map((s) => (s.id === slideId ? { ...s, ...patch } : s))
          );
        }
      } catch (err) {
        console.warn('Auto-digest PDF slide warning:', err);
      } finally {
        digestInFlightRef.current.delete(slideId);
        setDigestingSlides((prev) => ({ ...prev, [slideNum]: false }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [room, rawCurrentSlide, lang]);

  // Dynamic Bilingual Sync (ID <-> EN): translate active slide text & visual labels whenever lang differs
  useEffect(() => {
    if (!room || !rawCurrentSlide) return;
    if (digestingSlides[rawCurrentSlide.slide_number]) return;

    const cacheKey = `${rawCurrentSlide.id}:${lang}`;
    if (localizedCache[cacheKey]) return;
    if (!slideNeedsTranslation(rawCurrentSlide, lang, room.language)) return;
    if (translateInFlightRef.current.has(cacheKey)) return;

    translateInFlightRef.current.add(cacheKey);
    setTranslatingKey(cacheKey);

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/ai/translate-slide', {
          method: 'POST',
          headers: getAiHeaders(),
          body: JSON.stringify({
            smartTitle: rawCurrentSlide.smart_title,
            summaryBullets: rawCurrentSlide.summary_bullets || [],
            keyTerm: rawCurrentSlide.key_term || null,
            recommendations: rawCurrentSlide.recommendations || null,
            mermaidCode: rawCurrentSlide.mermaid_code || '',
            visualMeta: rawCurrentSlide.visual_meta || null,
            targetLang: lang,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        const translatedPatch: Partial<SlideRecord> = {
          smart_title: data.smartTitle || rawCurrentSlide.smart_title,
          summary_bullets: Array.isArray(data.summaryBullets)
            ? data.summaryBullets
            : rawCurrentSlide.summary_bullets,
          key_term: data.keyTerm !== undefined ? data.keyTerm : rawCurrentSlide.key_term,
          recommendations:
            data.recommendations !== undefined
              ? data.recommendations
              : rawCurrentSlide.recommendations,
          mermaid_code:
            typeof data.mermaidCode === 'string' && data.mermaidCode.trim()
              ? data.mermaidCode
              : rawCurrentSlide.mermaid_code,
          visual_meta: {
            ...(rawCurrentSlide.visual_meta || {}),
            ...(data.visualMeta || {}),
            sourceLang: lang,
          },
        };

        if (!cancelled) {
          setLocalizedCache((prev) => ({ ...prev, [cacheKey]: translatedPatch }));
        }
      } catch (err) {
        console.warn('Dynamic bilingual translation warning:', err);
      } finally {
        translateInFlightRef.current.delete(cacheKey);
        setTranslatingKey((prev) => (prev === cacheKey ? null : prev));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [room, rawCurrentSlide, lang, localizedCache, digestingSlides]);

  const handleProcessSpeech = useCallback(
    async (rawText: string, startSec: number, endSec: number, forceSlideNum?: number) => {
      const currentRoom = roomRef.current;
      const supabase = getSupabaseClient();
      if (!currentRoom || !supabase) return;

      // Layer 1: immediate phonetic + slide vocabulary auto-correction
      const localFixed = autoCorrectTranscript(rawText, lang, slideKeywordsRef.current);
      if (localFixed.fixes.length > 0) setRecentFixes(localFixed.fixes);
      const text = localFixed.correctedText;

      const currentSlides = slidesRef.current;
      let targetSlideNum = forceSlideNum || currentRoom.active_slide || 1;

      if (!forceSlideNum && currentRoom.mode === 'pdf' && currentSlides.length > 1) {
        targetSlideNum = matchTranscriptToSlide(text, currentSlides, targetSlideNum);
      }

      const isImportant = detectExamEmphasis(text, lang);

      // Save transcript segment immediately
      const { data: insertedSeg } = await supabase
        .from('transcript_segments')
        .insert({
          room_id: currentRoom.id,
          slide_number: targetSlideNum,
          text,
          start_sec: startSec,
          end_sec: endSec,
          is_important: isImportant,
        })
        .select()
        .single();

      if (insertedSeg) {
        setTranscripts((prev) =>
          prev.some((p) => p.id === insertedSeg.id) ? prev : [...prev, insertedSeg as TranscriptSegment]
        );
      }

      // Auto-Listen -> PPT mode: lightweight continuous capture for 2-3 hour lectures!
      // Save full timestamped transcript first; Gemini compiles the full visual PPT deck on Stop.
      if (currentRoom.mode === 'auto_slide') {
        broadcastRoomSync({ roomCode, type: 'transcript_add' });
        return;
      }

      const existingSlide = currentSlides.find((s) => s.slide_number === targetSlideNum);
      const priorTexts = transcriptsRef.current
        .filter((tr) => tr.slide_number === targetSlideNum)
        .map((tr) => tr.text);
      const accumulatedSpeech = [...priorTexts, text].join(' ');

      // Layer 2 (PDF mode): Gemini Flash Lite smart slide synthesis + context proofreading
      const aiRes = await fetch('/api/ai/auto-slide', {
        method: 'POST',
        headers: getAiHeaders(),
        body: JSON.stringify({
          transcriptText: accumulatedSpeech,
          latestSentence: text,
          existingSlideText: existingSlide?.raw_text || '',
          slideVocabulary: slideKeywordsRef.current,
          slideNumber: targetSlideNum,
          mode: currentRoom.mode,
          lang,
        }),
      });

      if (aiRes.ok) {
        const aiJson = await aiRes.json();
        if (Array.isArray(aiJson.fixes) && aiJson.fixes.length > 0) {
          setRecentFixes(aiJson.fixes as TranscriptFix[]);
        }

        const aiFixedSentence =
          typeof aiJson.correctedLatestTranscript === 'string' &&
          aiJson.correctedLatestTranscript.trim().length > 0
            ? aiJson.correctedLatestTranscript.trim()
            : text;

        if (insertedSeg && aiFixedSentence !== text) {
          await supabase
            .from('transcript_segments')
            .update({ text: aiFixedSentence })
            .eq('id', insertedSeg.id);
          setTranscripts((prev) =>
            prev.map((seg) => (seg.id === insertedSeg.id ? { ...seg, text: aiFixedSentence } : seg))
          );
        }

        const combinedRaw =
          currentRoom.mode === 'pdf'
            ? existingSlide?.raw_text || aiFixedSentence
            : [...priorTexts, aiFixedSentence].join(' ');

        const upsertPayload = {
          room_id: currentRoom.id,
          slide_number: targetSlideNum,
          raw_text: combinedRaw,
          smart_title: aiJson.smartTitle,
          summary_bullets: aiJson.summaryBullets,
          key_term: aiJson.keyTerm,
          recommendations: aiJson.recommendations,
          mermaid_code: aiJson.mermaidCode,
          is_exam_important: Boolean(
            existingSlide?.is_exam_important || aiJson.isExamImportant || isImportant
          ),
          start_timestamp_sec: existingSlide?.start_timestamp_sec || startSec,
          visual_meta: {
            ...(existingSlide?.visual_meta || {}),
            isCoreMaterial: existingSlide?.visual_meta?.isCoreMaterial ?? true,
            sourceLang: lang,
          },
          updated_at: new Date().toISOString(),
        };

        const { data: savedSlide } = await supabase
          .from('slides')
          .upsert(upsertPayload, { onConflict: 'room_id,slide_number' })
          .select()
          .single();

        if (savedSlide) {
          const typedSlide = savedSlide as SlideRecord;
          setSlides((prev) => {
            const exists = prev.some((s) => s.slide_number === targetSlideNum);
            const next = exists
              ? prev.map((s) => (s.slide_number === targetSlideNum ? typedSlide : s))
              : [...prev, typedSlide];
            return next.sort((a, b) => a.slide_number - b.slide_number);
          });
        }
      }

      if (targetSlideNum !== currentRoom.active_slide) {
        await supabase
          .from('rooms')
          .update({ active_slide: targetSlideNum })
          .eq('id', currentRoom.id);
        setRoom((prev) => (prev ? { ...prev, active_slide: targetSlideNum } : prev));
        if (autoFollow) setViewSlideNum(targetSlideNum);
      }

      broadcastRoomSync({ roomCode, type: 'slide_update' });
    },
    [lang, autoFollow, roomCode]
  );

  const handleCutNewSlide = useCallback(
    async (elapsedSec: number) => {
      const currentRoom = roomRef.current;
      const supabase = getSupabaseClient();
      if (!currentRoom || !supabase) return;

      const maxNum = slidesRef.current.reduce((acc, s) => Math.max(acc, s.slide_number), 1);
      const nextNum = maxNum + 1;

      const { data: createdSlide } = await supabase
        .from('slides')
        .upsert(
          {
            room_id: currentRoom.id,
            slide_number: nextNum,
            raw_text: '',
            smart_title: lang === 'id' ? `Topik Baru — Slide ${nextNum}` : `New Topic — Slide ${nextNum}`,
            summary_bullets: [],
            start_timestamp_sec: elapsedSec,
          },
          { onConflict: 'room_id,slide_number' }
        )
        .select()
        .single();

      if (createdSlide) {
        setSlides((prev) =>
          [...prev, createdSlide as SlideRecord].sort((a, b) => a.slide_number - b.slide_number)
        );
      }

      await supabase.from('rooms').update({ active_slide: nextNum }).eq('id', currentRoom.id);
      setRoom((prev) => (prev ? { ...prev, active_slide: nextNum } : prev));
      setViewSlideNum(nextNum);
      broadcastRoomSync({ roomCode, type: 'room_update' });
    },
    [lang, roomCode]
  );

  const handleHighlightExplain = async (selectedText: string) => {
    if (!room || !selectedText.trim() || explaining) return;
    setExplaining(true);
    try {
      const res = await fetch('/api/ai/explain-highlight', {
        method: 'POST',
        headers: getAiHeaders(),
        body: JSON.stringify({
          highlightedText: selectedText,
          slideContext: currentSlide?.raw_text || currentSlide?.smart_title || '',
          transcriptContext: slideTranscripts.map((s) => s.text).join(' '),
          lang,
        }),
      });
      const data = await res.json();
      const supabase = getSupabaseClient();
      if (supabase && res.ok) {
        const { data: saved } = await supabase
          .from('highlight_explanations')
          .insert({
            room_id: room.id,
            slide_number: viewSlideNum,
            highlighted_text: selectedText,
            simplified_explanation: data.simplifiedExplanation,
            analogy: data.analogy,
            mermaid_code: data.mermaidCode || '',
          })
          .select()
          .single();

        if (saved) {
          setHighlights((prev) => [saved as HighlightExplanation, ...prev]);
          setCopilotTab('insights');
          broadcastRoomSync({ roomCode, type: 'highlight_add' });
        }
      }
    } finally {
      setExplaining(false);
    }
  };

  const handleFlagConfusion = async () => {
    const supabase = getSupabaseClient();
    if (!room || !supabase) return;
    const { data } = await supabase.rpc('increment_slide_confusion', {
      p_room_id: room.id,
      p_slide_number: viewSlideNum,
    });
    if (data) {
      const updated = data as SlideRecord;
      setSlides((prev) => prev.map((s) => (s.slide_number === updated.slide_number ? updated : s)));
      broadcastRoomSync({ roomCode, type: 'slide_update' });
    }
    setFlagToast(true);
    setTimeout(() => setFlagToast(false), 1800);
  };

  const handleCompilePptDeck = useCallback(
    async (audioBlob: Blob | null) => {
      const currentRoom = roomRef.current;
      const supabase = getSupabaseClient();
      if (!currentRoom || !supabase) return;

      const allSegments = transcriptsRef.current;
      if (allSegments.length === 0) {
        setCompileNotice(
          lang === 'id'
            ? 'Rekam suara dosen atau klik Demo dulu sebelum menyusun slide PPT.'
            : 'Record lecturer speech or click Demo first before compiling the PPT deck.'
        );
        setTimeout(() => setCompileNotice(''), 3500);
        return;
      }

      setCompileNotice('');
      setCompilingDeck(true);
      try {
        let audioUrl = currentRoom.audio_url;
        if (audioBlob && audioBlob.size > 0) {
          const path = `${roomCode}/lecture-${Date.now()}.webm`;
          const { error: upErr } = await supabase.storage
            .from('lecture-media')
            .upload(path, audioBlob, {
              contentType: audioBlob.type || 'audio/webm',
              upsert: true,
            });
          if (!upErr) {
            const { data: pub } = supabase.storage.from('lecture-media').getPublicUrl(path);
            audioUrl = pub.publicUrl;
          }
        }

        const res = await fetch('/api/ai/compile-deck', {
          method: 'POST',
          headers: getAiHeaders(),
          body: JSON.stringify({
            roomTitle: currentRoom.title,
            transcripts: allSegments.map((s) => ({
              text: s.text,
              start_sec: s.start_sec,
              end_sec: s.end_sec,
              is_important: s.is_important,
            })),
            lang,
          }),
        });

        const data = await res.json();
        if (!res.ok || !Array.isArray(data.slides) || data.slides.length === 0) {
          throw new Error(data.error || 'Failed to compile PPT slides');
        }

        interface CompiledSlideDto {
          slideNumber: number;
          smartTitle: string;
          summaryBullets: string[];
          keyTerm: { term: string; definition: string } | null;
          mermaidCode: string;
          recommendations: {
            prerequisite: string;
            askLecturerQuestion: string;
            nextStudyTopic: string;
          } | null;
          isExamImportant: boolean;
          startTimestampSec: number;
          visualMeta: SlideVisualMeta;
        }

        const compiled: CompiledSlideDto[] = data.slides;
        const rowsToUpsert = compiled.map((cs, idx) => {
          const nextStart =
            idx + 1 < compiled.length ? compiled[idx + 1].startTimestampSec : Number.POSITIVE_INFINITY;
          const matchingRaw = allSegments
            .filter(
              (seg) =>
                seg.start_sec >= (cs.startTimestampSec || 0) && seg.start_sec < nextStart
            )
            .map((seg) => seg.text)
            .join(' ');

          return {
            room_id: currentRoom.id,
            slide_number: cs.slideNumber || idx + 1,
            raw_text: matchingRaw || allSegments.map((s) => s.text).join(' ').slice(0, 600),
            smart_title: cs.smartTitle,
            summary_bullets: cs.summaryBullets || [],
            key_term: cs.keyTerm || null,
            mermaid_code: cs.mermaidCode || '',
            recommendations: cs.recommendations || null,
            is_exam_important: Boolean(cs.isExamImportant),
            start_timestamp_sec: cs.startTimestampSec || 0,
            visual_meta: {
              ...(cs.visualMeta || {}),
              isCompiledPpt: true,
              isCoreMaterial: true,
              sourceLang: lang,
            },
            updated_at: new Date().toISOString(),
          };
        });

        const { data: savedRows, error: upsertErr } = await supabase
          .from('slides')
          .upsert(rowsToUpsert, { onConflict: 'room_id,slide_number' })
          .select();

        if (upsertErr) throw new Error(upsertErr.message);

        // Remove any stale extra slides beyond the newly compiled deck count
        await supabase
          .from('slides')
          .delete()
          .eq('room_id', currentRoom.id)
          .gt('slide_number', rowsToUpsert.length);

        await supabase
          .from('rooms')
          .update({ active_slide: 1, audio_url: audioUrl })
          .eq('id', currentRoom.id);

        if (savedRows) {
          const sortedSaved = (savedRows as SlideRecord[]).sort(
            (a, b) => a.slide_number - b.slide_number
          );
          setSlides(sortedSaved);
        }
        setLocalizedCache({});
        setRoom((prev) => (prev ? { ...prev, active_slide: 1, audio_url: audioUrl } : prev));
        setViewSlideNum(1);
        setAutoStageView('ppt');
        broadcastRoomSync({ roomCode, type: 'slide_update' });
      } catch (err) {
        setCompileNotice(
          err instanceof Error
            ? err.message
            : lang === 'id'
              ? 'Gagal menyusun PPT, coba ulangi.'
              : 'Failed to compile PPT deck, please retry.'
        );
      } finally {
        setCompilingDeck(false);
      }
    },
    [lang, roomCode]
  );

  const handleEndLectureAndQuiz = async (audioBlob: Blob | null, questionCount = 5) => {
    const currentRoom = roomRef.current;
    const supabase = getSupabaseClient();
    if (!currentRoom || !supabase) return;

    setGeneratingQuiz(true);
    try {
      let audioUrl = currentRoom.audio_url;
      if (audioBlob && audioBlob.size > 0) {
        const path = `${roomCode}/lecture-${Date.now()}.webm`;
        const { error: upErr } = await supabase.storage
          .from('lecture-media')
          .upload(path, audioBlob, { contentType: audioBlob.type || 'audio/webm', upsert: true });
        if (!upErr) {
          const { data: pub } = supabase.storage.from('lecture-media').getPublicUrl(path);
          audioUrl = pub.publicUrl;
        }
      }

      const quizRes = await fetch('/api/ai/generate-quiz', {
        method: 'POST',
        headers: getAiHeaders(),
        body: JSON.stringify({
          slides: slidesRef.current,
          transcriptSegments: transcriptsRef.current,
          highlights: highlightsRef.current,
          questionCount,
          lang,
        }),
      });
      const quizJson = await quizRes.json();

      if (quizRes.ok && Array.isArray(quizJson.questions)) {
        await supabase.from('quizzes').upsert(
          {
            room_id: currentRoom.id,
            questions: quizJson.questions,
          },
          { onConflict: 'room_id' }
        );
      }

      await supabase
        .from('rooms')
        .update({ status: 'ended', audio_url: audioUrl })
        .eq('id', currentRoom.id);

      broadcastRoomSync({ roomCode, type: 'quiz_ready' });
      router.push(`/room/${roomCode}/quiz`);
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const handleExportNotes = () => {
    if (!room) return;
    const md = buildStudyPackMarkdown(room, visibleSlides, transcripts, highlights, lang);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${room.code}-EchoLecture-Notes.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyQuestion = () => {
    const q = currentSlide?.recommendations?.askLecturerQuestion;
    if (!q) return;
    navigator.clipboard.writeText(q).catch(() => null);
    setCopiedQuestion(true);
    setTimeout(() => setCopiedQuestion(false), 1500);
  };

  const handleAutoExcerptSelect = () => {
    const sel = window.getSelection();
    const text = sel?.toString().trim() || '';
    const box = excerptBoxRef.current;
    if (!sel || text.length < 4 || !box || sel.rangeCount === 0) {
      setSelectedAutoText('');
      setAutoFloatPos(null);
      return;
    }

    const range = sel.getRangeAt(0);
    if (!box.contains(range.commonAncestorContainer)) return;

    const rect = range.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    const rawLeft = rect.left - boxRect.left + rect.width / 2;
    const clampedLeft = Math.max(78, Math.min(boxRect.width - 78, rawLeft));
    const aboveTop = rect.top - boxRect.top - 42;
    const resolvedTop = aboveTop < 4 ? rect.bottom - boxRect.top + 8 : aboveTop;

    setSelectedAutoText(text);
    setAutoFloatPos({
      top: resolvedTop,
      left: clampedLeft,
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[calc(100vh-56px)] items-center justify-center bg-white px-4">
        <div className="premium-card inline-flex items-center gap-3 px-6 py-4 text-sm font-semibold text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          <span>Loading EchoLecture Room {roomCode}...</span>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex min-h-[calc(100vh-56px)] items-center justify-center bg-white px-4">
        <div className="premium-card max-w-md p-8 text-center">
          <h1 className="text-xl font-bold text-slate-900">
            {lang === 'id' ? `Room ${roomCode} Tidak Ditemukan` : `Room ${roomCode} Not Found`}
          </h1>
          <Link
            href="/"
            className="tactile-btn-primary mt-5 inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-bold"
          >
            <ArrowLeft className="h-4 w-4" />
            {t.backLobby}
          </Link>
        </div>
      </div>
    );
  }

  const currentVisibleIdx = Math.max(
    0,
    visibleSlides.findIndex((s) => s.slide_number === viewSlideNum)
  );
  const isCurrentDigesting = Boolean(currentSlide && digestingSlides[currentSlide.slide_number]);
  const isCurrentTranslating = Boolean(
    rawCurrentSlide && translatingKey === `${rawCurrentSlide.id}:${lang}`
  );
  const highlightFlowcharts = slideHighlights.filter((h) => Boolean(h.mermaid_code?.trim()));
  const insightsBadgeCount = slideHighlights.length;

  return (
    <div className="flex min-h-[calc(100vh-56px)] flex-col bg-white lg:h-[calc(100vh-56px)] lg:overflow-hidden">
      {/* Slim Room Sub-bar (h-12) — ONLY essential controls */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/"
            aria-label={t.backLobby}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <h1 className="min-w-0 truncate text-sm font-bold tracking-tight text-slate-900 sm:text-[15px]">
            {room.title}
          </h1>

          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(roomCode).catch(() => null);
              setCopiedCode(true);
              setTimeout(() => setCopiedCode(false), 1400);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100"
            title={t.copyCode}
          >
            <span>ROOM: {roomCode}</span>
            {copiedCode ? (
              <Check className="h-3 w-3 text-emerald-600" />
            ) : (
              <Copy className="h-3 w-3 text-slate-400" />
            )}
          </button>

          {/* Discreet compact role status pill (no loud giant Switch Role button) */}
          <button
            type="button"
            onClick={() => setRole(role === 'host' ? 'student' : 'host')}
            title={t.switchRole}
            className="hidden shrink-0 items-center gap-1 rounded-full bg-slate-100/80 px-2 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 md:inline-flex"
          >
            {role === 'host' ? (
              <UserCheck className="h-3 w-3 text-blue-600" />
            ) : (
              <GraduationCap className="h-3 w-3 text-emerald-600" />
            )}
            <span>{role === 'host' ? 'Host' : 'Student'}</span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleExportNotes}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
            title={t.exportNotes}
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden sm:inline">Export .md</span>
          </button>

          <Link
            href={`/room/${roomCode}/quiz`}
            className="tactile-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold"
          >
            <span>Quiz</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>

      {/* 3-Pane Full-Height Classroom Co-Pilot Shell */}
      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[240px_minmax(0,1fr)_360px]">
        {/* LEFT RAIL: Numbered Slide List + Core Material Filter + Live Confusion Heatmap Pills */}
        <aside className="flex min-h-0 flex-col overflow-hidden border-b border-slate-200 bg-slate-50/80 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between px-3.5 pb-2 pt-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t.slidesTab}s ({visibleSlides.length})
            </span>
            <button
              type="button"
              onClick={() => setAutoFollow(!autoFollow)}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                autoFollow
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                  : 'bg-slate-200/70 text-slate-500 hover:text-slate-700'
              }`}
              title={t.followHost}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  autoFollow ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {autoFollow ? 'Sync' : 'Manual'}
            </button>
          </div>

          {/* Core Material Toggle Pill for PDF Mode when non-core pages (cover/TOC/thanks) are detected */}
          {hasCoreFilterOption && (
            <div className="px-3 pb-2">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setCoreOnlyFilter(true)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1 transition-all ${
                    coreOnlyFilter
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Filter className="h-3 w-3" />
                  <span>{lang === 'id' ? 'Materi Inti' : 'Core Only'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCoreOnlyFilter(false)}
                  className={`rounded-lg px-2 py-1 transition-all ${
                    !coreOnlyFilter
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {lang === 'id' ? `Semua (${slides.length})` : `All (${slides.length})`}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-1 gap-1.5 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto">
            {visibleSlides.map((s) => {
              const isViewing = s.slide_number === viewSlideNum;
              const isLiveActive = s.slide_number === room.active_slide;
              const confused = s.confused_count > 0;
              return (
                <button
                  key={s.slide_number}
                  type="button"
                  onClick={() => {
                    setAutoFollow(false);
                    setViewSlideNum(s.slide_number);
                  }}
                  className={`group relative flex min-w-[168px] shrink-0 items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all lg:min-w-0 ${
                    isViewing
                      ? 'border-blue-200 bg-white shadow-[0_2px_10px_rgba(37,99,235,0.08)] ring-1 ring-blue-500/15'
                      : 'border-transparent bg-transparent hover:border-slate-200/80 hover:bg-white/75'
                  }`}
                >
                  {/* Active blue rail indicator */}
                  <span
                    className={`mt-0.5 h-8 w-1 shrink-0 rounded-full transition-colors ${
                      isViewing ? 'bg-blue-600' : 'bg-transparent group-hover:bg-slate-200'
                    }`}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="mb-0.5 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-mono text-[11px] font-bold ${
                            isViewing ? 'text-blue-600' : 'text-slate-400'
                          }`}
                        >
                          {String(s.slide_number).padStart(2, '0')}
                        </span>
                        {isLiveActive && (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                            title="Active host slide"
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {s.is_exam_important && (
                          <span className="text-xs leading-none" title={t.examAlertBadge}>
                            🚨
                          </span>
                        )}
                        {confused && (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                            ✋ {s.confused_count}
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      className={`truncate text-xs leading-snug ${
                        isViewing ? 'font-bold text-slate-900' : 'font-medium text-slate-600'
                      }`}
                    >
                      {s.smart_title || `Slide ${s.slide_number}`}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {role === 'host' && (
            <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/90 p-3">
              <button
                type="button"
                onClick={() => handleCutNewSlide(liveElapsedSec)}
                className="tactile-btn-white flex w-full items-center justify-center gap-1.5 py-2 text-xs font-semibold text-slate-700"
              >
                <Plus className="h-3.5 w-3.5 text-blue-600" />
                <span>{lang === 'id' ? 'Slide Baru' : 'New Slide'}</span>
              </button>
            </div>
          )}
        </aside>

        {/* CENTER READING CANVAS */}
        <main className="relative min-w-0 flex-1 overflow-y-auto bg-white px-5 py-4 pb-36 sm:px-8">
          <div className={`mx-auto space-y-5 ${room.mode === 'auto_slide' && hasCompiledDeck && autoStageView === 'ppt' ? 'max-w-4xl' : 'max-w-3xl'}`}>
            {compileNotice && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                {compileNotice}
              </div>
            )}

            {/* Minimal slide step header for PDF mode when multiple core slides exist */}
            {room.mode === 'pdf' && visibleSlides.length > 1 && (
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-medium">
                  {lang === 'id' ? 'Mode Slide PDF · Materi Inti' : 'PDF Co-Pilot · Core Material'}
                </span>
                <div className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50/80 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoFollow(false);
                      if (currentVisibleIdx > 0) {
                        setViewSlideNum(visibleSlides[currentVisibleIdx - 1].slide_number);
                      }
                    }}
                    disabled={currentVisibleIdx <= 0}
                    aria-label={t.prevSlide}
                    className="rounded-full p-1 text-slate-600 transition-colors hover:bg-white disabled:opacity-35"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-2 font-mono text-[11px] font-semibold text-slate-600">
                    {currentVisibleIdx + 1} / {visibleSlides.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoFollow(false);
                      if (currentVisibleIdx < visibleSlides.length - 1) {
                        setViewSlideNum(visibleSlides[currentVisibleIdx + 1].slide_number);
                      }
                    }}
                    disabled={currentVisibleIdx >= visibleSlides.length - 1}
                    aria-label={t.nextSlide}
                    className="rounded-full p-1 text-slate-600 transition-colors hover:bg-white disabled:opacity-35"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {room.mode === 'pdf' ? (
              <>
                <PdfSlideViewer
                  pdfUrl={room.pdf_url}
                  slideNumber={viewSlideNum}
                  rawText={currentSlide?.raw_text || ''}
                  onHighlightExplain={handleHighlightExplain}
                  explaining={explaining}
                />

                {/* Concise Core-Material AI Smart Summary (Auto-digested & Bilingual ID/EN) */}
                <SmartReadableSlide
                  slide={currentSlide}
                  digesting={isCurrentDigesting}
                  translating={isCurrentTranslating}
                  showSideTabs={false}
                  compact
                />
              </>
            ) : compilingDeck ? (
              /* Compiling 16:9 Visual PPT Deck from Full-Lecture Transcript */
              <div className="premium-card flex min-h-[420px] flex-col items-center justify-center p-8 text-center">
                <div className="mb-4 rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
                  <RobloxMascot size="md" listening />
                </div>
                <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {lang === 'id'
                      ? 'Menyusun Slide PPT Bergambar...'
                      : 'Compiling Visual PPT Deck...'}
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-extrabold tracking-tight text-slate-900">
                  {lang === 'id'
                    ? 'Mengubah Transkrip Kuliah Menjadi Slide PPT Interaktif'
                    : 'Turning Full Lecture Transcript into Visual PPT Slides'}
                </h2>
                <p className="mt-2 max-w-md text-sm text-slate-500">
                  {lang === 'id'
                    ? `AI sedang merangkum ${transcripts.length} segmen penjelasan dosen, membuang basa-basi, dan menyiapkan ilustrasi lucu untuk setiap konsep inti.`
                    : `AI is distilling ${transcripts.length} captured lecture segments, stripping filler, and generating cute concept illustrations for each core slide.`}
                </p>
              </div>
            ) : hasCompiledDeck && autoStageView === 'ppt' ? (
              <>
                {/* Slim Stage Switcher: 16:9 PPT Deck | Live Transcript Capture */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setAutoStageView('ppt')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-blue-700 shadow-sm"
                    >
                      <Presentation className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'id'
                          ? `Slide PPT (${displaySlides.length})`
                          : `PPT Deck (${displaySlides.length})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoStageView('capture')}
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-slate-500 transition-colors hover:text-slate-800"
                    >
                      <Radio className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'id'
                          ? `Transkrip (${transcripts.length})`
                          : `Transcript (${transcripts.length})`}
                      </span>
                    </button>
                  </div>

                  <span className="text-[11px] font-medium text-slate-400">
                    {lang === 'id'
                      ? 'Gunakan ← → di keyboard atau klik titik slide'
                      : 'Use ← → keys or click slide dots'}
                  </span>
                </div>

                <PptDeckView
                  slides={displaySlides}
                  activeSlideNumber={viewSlideNum}
                  onSelectSlide={(num) => {
                    setAutoFollow(false);
                    setViewSlideNum(num);
                  }}
                  translating={isCurrentTranslating}
                />
              </>
            ) : (
              /* Auto-Listen Full-Lecture Capture Stage (Ready for 2–3 Hours before Stop & Build PPT) */
              <section
                ref={excerptBoxRef}
                className="premium-card relative overflow-hidden p-6 sm:p-7"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                      <Radio className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                          {lang === 'id'
                            ? 'Auto-Listen Kuliah Penuh → Slide PPT'
                            : 'Full-Lecture Auto-Listen → PPT Deck'}
                        </h2>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          {lang === 'id' ? 'Siap 2–3 Jam' : '2–3 Hr Ready'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {lang === 'id'
                          ? 'Rekam penjelasan dosen dari awal sampai selesai, lalu klik "Buat Slide PPT" untuk menyusun deck visual bergambar.'
                          : 'Capture the full lecture continuously, then hit "Build PPT" to compile a clean illustrated slide deck.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {hasCompiledDeck && (
                      <button
                        type="button"
                        onClick={() => setAutoStageView('ppt')}
                        className="tactile-btn-white inline-flex items-center gap-1.5 !rounded-full px-3 py-1.5 text-xs font-bold text-blue-700"
                      >
                        <Presentation className="h-3.5 w-3.5" />
                        <span>{lang === 'id' ? 'Lihat PPT' : 'View PPT'}</span>
                      </button>
                    )}

                    {role === 'host' && transcripts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleCompilePptDeck(null)}
                        disabled={compilingDeck}
                        className="tactile-btn-primary inline-flex items-center gap-1.5 !rounded-full px-4 py-1.5 text-xs font-bold"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'id' ? 'Buat Slide PPT Bergambar' : 'Compile Visual PPT'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Capture Telemetry Pills */}
                <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 font-mono font-semibold text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-blue-600" />
                    {formatSeconds(liveElapsedSec)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-700">
                    {transcripts.length}{' '}
                    {lang === 'id' ? 'segmen transkrip terekam' : 'transcript segments captured'}
                  </span>
                  {transcripts.some((seg) => seg.is_important) && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 font-bold text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {transcripts.filter((seg) => seg.is_important).length}{' '}
                      {lang === 'id' ? 'Poin Ujian' : 'Exam Hints'}
                    </span>
                  )}
                  {explaining && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      {t.explaining}
                    </span>
                  )}
                </div>

                {/* Floating Explain AI Pill on Highlighted Transcript Text */}
                {selectedAutoText && autoFloatPos && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const target = selectedAutoText;
                      setSelectedAutoText('');
                      setAutoFloatPos(null);
                      window.getSelection()?.removeAllRanges();
                      handleHighlightExplain(target);
                    }}
                    disabled={explaining}
                    style={{
                      top: `${autoFloatPos.top}px`,
                      left: `${autoFloatPos.left}px`,
                    }}
                    className="tactile-btn-primary absolute z-20 inline-flex -translate-x-1/2 items-center gap-1.5 !rounded-full px-3.5 py-1.5 text-xs font-bold shadow-lg"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {lang === 'id' ? 'Jelaskan AI' : 'Explain AI'}
                  </button>
                )}

                {transcripts.length > 0 ? (
                  <div
                    onMouseUp={handleAutoExcerptSelect}
                    onTouchEnd={handleAutoExcerptSelect}
                    onKeyUp={handleAutoExcerptSelect}
                    className="max-h-[380px] cursor-text select-text space-y-2.5 overflow-y-auto rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-700 selection:bg-blue-100 selection:text-blue-950"
                  >
                    {transcripts.map((seg) => (
                      <div
                        key={seg.id}
                        className={`rounded-xl border px-3.5 py-2.5 ${
                          seg.is_important
                            ? 'border-rose-200 bg-rose-50/70 text-rose-950'
                            : 'border-slate-200/70 bg-white text-slate-800'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-500">
                            {formatSeconds(seg.start_sec)}
                          </span>
                          {seg.is_important && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600">
                              <AlertTriangle className="h-3 w-3" />
                              {t.examAlertBadge}
                            </span>
                          )}
                        </div>
                        <p>{seg.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center">
                    <RobloxMascot size="md" className="mb-3" />
                    <h3 className="text-sm font-bold text-slate-800">
                      {lang === 'id'
                        ? 'Siap Merekam Penjelasan Dosen'
                        : 'Ready to Listen to the Full Lecture'}
                    </h3>
                    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                      {lang === 'id'
                        ? 'Klik tombol "Mulai" di bawah untuk merekam kuliah 2–3 jam tanpa jeda (atau klik "Demo" untuk simulasi cepat), lalu tekan "Stop & Buat PPT" agar AI menyusun slide bergambar.'
                        : 'Click "Start" below to transcribe a full 2–3 hour lecture (or click "Demo" for an instant simulation), then hit "Stop & Build PPT" to compile an illustrated deck.'}
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* Subtle Bottom-Right Flag Confusing Slide Pill */}
            <div className="flex items-center justify-end gap-3 pt-1">
              {flagToast && (
                <span className="text-xs font-semibold text-emerald-600">{t.flaggedToast}</span>
              )}
              <button
                type="button"
                onClick={handleFlagConfusion}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              >
                <Hand className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Tandai Slide Sulit' : 'Flag Confusing Slide'}</span>
                {(currentSlide?.confused_count || 0) > 0 && (
                  <span className="rounded-full bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-700">
                    {currentSlide?.confused_count}
                  </span>
                )}
              </button>
            </div>
          </div>
        </main>

        {/* RIGHT AI CO-PILOT SIDEBAR: Flowchart | Insights & Recs | Transcript */}
        <aside className="flex min-h-0 flex-col overflow-hidden border-t border-slate-200 bg-slate-50/70 lg:border-l lg:border-t-0">
          {/* 3 Crisp Pill Tabs */}
          <div className="shrink-0 border-b border-slate-200/80 bg-white/80 p-3 backdrop-blur-sm">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100/90 p-1">
              <button
                type="button"
                onClick={() => setCopilotTab('flowchart')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-all ${
                  copilotTab === 'flowchart'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <GitBranch className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                <span className="truncate">{t.tabFlowchart}</span>
              </button>

              <button
                type="button"
                onClick={() => setCopilotTab('insights')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-all ${
                  copilotTab === 'insights'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span className="truncate">{t.tabRecs}</span>
                {insightsBadgeCount > 0 && (
                  <span className="rounded-full bg-blue-100 px-1.5 text-[10px] font-bold text-blue-700">
                    {insightsBadgeCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setCopilotTab('transcript')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-all ${
                  copilotTab === 'transcript'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="truncate">{t.tabTranscript}</span>
              </button>
            </div>
          </div>

          {/* Scrollable Co-Pilot Panel Body */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-28">
            {/* TAB 1: FLOWCHART */}
            {copilotTab === 'flowchart' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {t.flowchartLabel}
                  </span>
                  {currentSlide?.raw_text && (
                    <button
                      type="button"
                      onClick={() =>
                        handleHighlightExplain(
                          currentSlide.smart_title || currentSlide.raw_text.slice(0, 140)
                        )
                      }
                      disabled={explaining}
                      className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50"
                    >
                      {explaining ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      <span>{lang === 'id' ? 'Perjelas AI' : 'Deepen AI'}</span>
                    </button>
                  )}
                </div>

                {currentSlide?.mermaid_code ? (
                  <MermaidDiagram code={currentSlide.mermaid_code} />
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs leading-relaxed text-slate-500">
                    {t.noFlowchartYet}
                  </div>
                )}

                {highlightFlowcharts.length > 0 && (
                  <div className="space-y-3 border-t border-slate-200/80 pt-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {lang === 'id' ? 'Diagram dari Highlight' : 'Highlight Diagrams'}
                    </span>
                    {highlightFlowcharts.map((item) => (
                      <div key={item.id} className="space-y-1.5">
                        <p className="truncate text-xs font-semibold text-slate-600">
                          &ldquo;{item.highlighted_text}&rdquo;
                        </p>
                        <MermaidDiagram code={item.mermaid_code} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: INSIGHTS & RECS (AI Recommendations + Student Highlight Analogies) */}
            {copilotTab === 'insights' && (
              <div className="space-y-4">
                {currentSlide?.recommendations ? (
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {t.recommendationsTitle}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.02)]">
                      <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                        <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                        {t.recPrereq}
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600">
                        {currentSlide.recommendations.prerequisite}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-blue-200/80 bg-blue-50/60 p-3.5">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-blue-800">
                          <MessageCircleQuestion className="h-3.5 w-3.5 text-blue-600" />
                          {t.recAsk}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyQuestion}
                          className="rounded-lg border border-blue-200 bg-white p-1 text-slate-600 transition-colors hover:bg-blue-50"
                          title="Copy question"
                        >
                          {copiedQuestion ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                      <p className="text-xs font-medium leading-relaxed text-slate-800">
                        &ldquo;{currentSlide.recommendations.askLecturerQuestion}&rdquo;
                      </p>
                    </div>

                    <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5">
                      <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                        <Compass className="h-3.5 w-3.5 text-emerald-600" />
                        {t.recNext}
                      </div>
                      <p className="text-xs leading-relaxed text-slate-700">
                        {currentSlide.recommendations.nextStudyTopic}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-center text-xs leading-relaxed text-slate-500">
                    {t.noRecsYet}
                  </div>
                )}

                {/* Student Highlight Analogies */}
                <div className="space-y-3 border-t border-slate-200/80 pt-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {t.highlightResultsTitle}
                  </div>

                  {slideHighlights.length > 0 ? (
                    slideHighlights.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"
                      >
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                            &ldquo;{item.highlighted_text.slice(0, 68)}
                            {item.highlighted_text.length > 68 ? '...' : ''}&rdquo;
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              playRobloxVoice(
                                `${item.simplified_explanation} ${item.analogy}`,
                                lang
                              )
                            }
                            aria-label={t.listenAnalogyBtn}
                            title={t.listenAnalogyBtn}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-blue-600 transition-colors hover:bg-blue-50"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <p className="text-xs leading-relaxed text-slate-800">
                          <BionicText text={item.simplified_explanation} />
                        </p>

                        <div className="mt-2.5 rounded-xl border-l-4 border-blue-500 bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-700">
                          <strong className="font-semibold text-blue-700">
                            {t.analogyLabel}:{' '}
                          </strong>
                          {item.analogy}
                        </div>

                        {item.mermaid_code && (
                          <div className="mt-2.5">
                            <MermaidDiagram code={item.mermaid_code} />
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-4 text-center text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Highlight teks di slide tengah lalu klik "Explain AI" untuk memunculkan analogi.'
                        : 'Highlight any text in the center slide and click "Explain AI" to see analogies here.'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: TRANSCRIPT (Timestamped segments + ✨ Auto-Fix indicator) */}
            {copilotTab === 'transcript' && (
              <div className="space-y-3">
                {recentFixes.length > 0 && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
                      <Wand2 className="h-3.5 w-3.5" />
                      <span>{t.autoFixBadge}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {recentFixes.slice(0, 6).map((fx, i) => (
                        <span
                          key={`${fx.from}-${i}`}
                          className="rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                        >
                          {fx.from} → <strong className="font-bold">{fx.to}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {transcripts.length > 0 ? (
                  <div className="space-y-2">
                    {transcripts.map((seg) => {
                      const onCurrentSlide = seg.slide_number === viewSlideNum;
                      return (
                        <div
                          key={seg.id}
                          className={`rounded-xl border p-3 text-xs leading-relaxed transition-colors ${
                            seg.is_important
                              ? 'border-rose-200 bg-rose-50/60 text-rose-950'
                              : onCurrentSlide
                                ? 'border-blue-200/80 bg-white text-slate-800 shadow-[0_1px_6px_rgba(15,23,42,0.03)]'
                                : 'border-slate-200/70 bg-white/60 text-slate-600'
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                                {formatSeconds(seg.start_sec)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setAutoFollow(false);
                                  setViewSlideNum(seg.slide_number);
                                }}
                                className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-100"
                              >
                                Slide #{seg.slide_number}
                              </button>
                            </div>
                            {seg.is_important && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600">
                                <AlertTriangle className="h-3 w-3" />
                                Exam
                              </span>
                            )}
                          </div>
                          <p>{seg.text}</p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
                    {lang === 'id'
                      ? 'Belum ada transkrip suara. Mulai mikrofon atau klik Demo di bawah.'
                      : 'No transcript segments yet. Start the mic or click Demo below.'}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Floating Glass Studio Pill (Bottom Center) */}
      <LiveSttDock
        isHost={role === 'host'}
        roomMode={room.mode}
        slideCount={visibleSlides.length}
        transcripts={transcripts}
        recentFixes={recentFixes}
        slideKeywords={slideKeywords}
        autoPlayInitial={autoPlayInitial}
        onElapsedChange={setLiveElapsedSec}
        onProcessSpeech={handleProcessSpeech}
        onCompilePptDeck={handleCompilePptDeck}
        compilingDeck={compilingDeck}
        hasCompiledDeck={hasCompiledDeck}
        onEndLectureAndQuiz={handleEndLectureAndQuiz}
        generatingQuiz={generatingQuiz}
      />
    </div>
  );
}

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-56px)] items-center justify-center bg-white text-sm font-semibold text-slate-500">
          Loading Room...
        </div>
      }
    >
      <RoomWorkspaceInner />
    </Suspense>
  );
}
