export type Language = 'id' | 'en';
export type RoomMode = 'auto_slide' | 'pdf';
export type RoomStatus = 'live' | 'ended';

export type VisualScene =
  | 'concept_intro'
  | 'compare_vs'
  | 'process_steps'
  | 'database_tables'
  | 'warning_trap'
  | 'network_graph'
  | 'analogy_story'
  | 'summary_trophy';

export type PptSlideType =
  | 'cover'
  | 'concept'
  | 'comparison'
  | 'process'
  | 'warning'
  | 'summary';

export interface SlideVisualMeta {
  slideType?: PptSlideType;
  visualScene?: VisualScene;
  visualLabels?: string[];
  mascotTip?: string;
  isCoreMaterial?: boolean;
  sourceLang?: Language;
  analogy?: string;
  isCompiledPpt?: boolean;
}

export interface KeyTerm {
  term: string;
  definition: string;
}

export interface SlideRecommendations {
  prerequisite: string;
  askLecturerQuestion: string;
  nextStudyTopic: string;
}

export interface SlideRecord {
  id: string;
  room_id: string;
  slide_number: number;
  raw_text: string;
  smart_title: string;
  summary_bullets: string[];
  key_term: KeyTerm | null;
  recommendations: SlideRecommendations | null;
  visual_meta?: SlideVisualMeta | null;
  mermaid_code: string | null;
  is_exam_important: boolean;
  confused_count: number;
  start_timestamp_sec: number;
  updated_at: string;
}

export interface RoomRecord {
  id: string;
  code: string;
  title: string;
  mode: RoomMode;
  language: Language;
  pdf_url: string | null;
  audio_url: string | null;
  active_slide: number;
  status: RoomStatus;
  created_at: string;
}

export interface TranscriptSegment {
  id: string;
  room_id: string;
  slide_number: number;
  text: string;
  start_sec: number;
  end_sec: number;
  is_important: boolean;
  created_at: string;
}

export interface HighlightExplanation {
  id: string;
  room_id: string;
  slide_number: number;
  highlighted_text: string;
  simplified_explanation: string;
  analogy: string;
  mermaid_code: string;
  created_at: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  slideNumber: number;
  audioTimestampSec: number;
  transcriptExcerpt: string;
}

export interface QuizRecord {
  id: string;
  room_id: string;
  questions: QuizQuestion[];
  created_at: string;
}

export interface ApiKeysConfig {
  geminiKey: string;
  deepgramKey: string;
}
