export interface QuizPublicState {
  title: string;
  subtitle: string;
  greeting: string;
  closed_message: string;
  is_quiz_open: boolean;
  enable_member_code: boolean;
  require_member_code: boolean;
  show_public_leaderboard: boolean;
  show_answers_after_submit: boolean;
  question_time_limit_seconds: number;
  result_win_title?: string;
  result_win_message?: string;
  result_mid_title?: string;
  result_mid_message?: string;
  result_lose_title?: string;
  result_lose_message?: string;
  question_count: number;
}

export interface QuizSettings extends QuizPublicState {
  ignore_diacritics: boolean;
  updated_at?: string;
}

// Public question shape: strictly NO correct_answer or accepted_answers
export interface PublicQuestion {
  id: string;
  order_index: number;
  image_url: string;
  prompt_hint: string;
  word_lengths?: number[];
}

export interface QuizAttemptSession {
  id: string;
  attempt_secret: string;
  player_name: string;
  member_code?: string | null;
  started_at: string;
  total_questions: number;
}

export interface QuizResult {
  attempt_id: string;
  attempt_secret?: string;
  player_name: string;
  score: number;
  total_questions: number;
  started_at: string;
  submitted_at: string;
  duration_ms: number;
  rank: number | null;
  already_submitted?: boolean;
}

export interface ExplanationImageItem {
  url: string;
  caption?: string;
}

export interface AttemptReviewItem {
  question_id: string;
  order_index: number;
  image_url: string;
  player_answer: string;
  correct_answer: string;
  explanation: string;
  explanation_image_url?: string;
  explanation_images?: ExplanationImageItem[];
  is_correct: boolean;
}

export type StartAttemptResponse =
  | {
      state: 'started' | 'resumed';
      attempt: QuizAttemptSession;
      questions: PublicQuestion[];
      draft_answers: Record<string, string>;
    }
  | {
      state: 'already_submitted';
      attempt: QuizResult & { id?: string; attempt_secret?: string };
    };

export interface LeaderboardEntry {
  rank: number;
  player_name: string;
  score: number;
  total_questions: number;
  duration_ms: number | null;
  submitted_at: string;
}

export interface AdminQuestion {
  id: string;
  order_index: number;
  image_url: string;
  prompt_hint: string;
  is_active: boolean;
  correct_answer: string;
  accepted_answers: string[];
  explanation?: string;
  explanation_image_url?: string;
  explanation_images?: ExplanationImageItem[];
  created_at?: string;
  updated_at?: string;
}

export interface AdminParticipant {
  id: string;
  rank: number | null;
  player_name: string;
  member_code: string | null;
  status: 'in_progress' | 'submitted';
  score: number;
  total_questions: number;
  started_at: string;
  submitted_at: string | null;
  duration_ms: number | null;
}

export interface AdminAttemptDetail {
  question_id: string;
  order_index: number;
  image_url: string;
  correct_answer: string;
  player_answer: string;
  is_correct: boolean;
}
