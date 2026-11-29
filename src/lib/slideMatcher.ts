import type { Language, SlideRecord } from '@/types/echo';

const STOP_WORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'dengan', 'adalah', 'ini', 'itu',
  'pada', 'atau', 'juga', 'karena', 'sebagai', 'akan', 'bisa', 'dapat', 'dalam',
  'jadi', 'nah', 'oke', 'kita', 'saya', 'kalian', 'mereka', 'kalau', 'misalnya',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'into', 'about', 'then', 'when', 'where', 'what', 'which',
  'how', 'can', 'will', 'just', 'like', 'very', 'more', 'most', 'some', 'such',
]);

export function tokenizeKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

/**
 * Keyword-weighted slide matching with hysteresis bonus so background noise
 * does not cause erratic page jumps during live classroom lectures.
 */
export function matchTranscriptToSlide(
  transcriptChunk: string,
  slides: SlideRecord[],
  currentSlideNumber: number
): number {
  if (!slides.length) return currentSlideNumber;
  const queryTokens = tokenizeKeywords(transcriptChunk);
  if (queryTokens.length < 2) return currentSlideNumber;

  const querySet = new Set(queryTokens);
  let bestSlide = currentSlideNumber;
  let bestScore = -1;
  let currentSlideScore = 0;

  for (const slide of slides) {
    const slideContent = `${slide.raw_text} ${slide.smart_title} ${(slide.summary_bullets || []).join(' ')}`;
    const slideTokens = tokenizeKeywords(slideContent);
    if (!slideTokens.length) continue;

    const freq = new Map<string, number>();
    for (const tok of slideTokens) {
      freq.set(tok, (freq.get(tok) || 0) + 1);
    }

    let score = 0;
    for (const q of querySet) {
      const count = freq.get(q) || 0;
      if (count > 0) {
        score += 1 + Math.min(count, 3) * 0.25;
      }
    }

    // Small continuity bias toward current slide and immediate next slide
    if (slide.slide_number === currentSlideNumber) {
      score += 0.65;
      currentSlideScore = score;
    } else if (slide.slide_number === currentSlideNumber + 1) {
      score += 0.25;
    }

    if (score > bestScore) {
      bestScore = score;
      bestSlide = slide.slide_number;
    }
  }

  // Only jump away from current slide if another slide clearly wins over noise
  if (bestSlide !== currentSlideNumber && bestScore - currentSlideScore < 1.1) {
    return currentSlideNumber;
  }

  return bestSlide;
}

const ID_EXAM_CUES = [
  'keluar di ujian',
  'masuk ujian',
  'masuk uts',
  'masuk uas',
  'penting banget',
  'sangat penting',
  'catat ini',
  'perhatikan baik-baik',
  'sering ditanyakan',
  'wajib hafal',
  'poin kunci',
];

const EN_EXAM_CUES = [
  'on the exam',
  'on the test',
  'for the midterm',
  'for the final',
  'very important',
  'pay close attention',
  'remember this',
  'key takeaway',
  'guaranteed question',
  'write this down',
];

export function detectExamEmphasis(text: string, lang?: Language): boolean {
  const lower = text.toLowerCase();
  const cues =
    lang === 'id'
      ? [...ID_EXAM_CUES, ...EN_EXAM_CUES]
      : [...EN_EXAM_CUES, ...ID_EXAM_CUES];
  return cues.some((cue) => lower.includes(cue));
}

export function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
