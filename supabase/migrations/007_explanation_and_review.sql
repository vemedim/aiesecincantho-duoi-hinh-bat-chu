-- ============================================================================
-- Migration 007: Question explanation & secure post-submit review RPC
-- ============================================================================

ALTER TABLE public.question_solutions
  ADD COLUMN IF NOT EXISTS explanation text NOT NULL DEFAULT ''
  CHECK (char_length(explanation) <= 1000);

ALTER TABLE public.quiz_settings
  ADD COLUMN IF NOT EXISTS show_answers_after_submit boolean NOT NULL DEFAULT true;

-- (Applied directly to Supabase project ohqnmqgtufnukfitkjyf via migration add_explanation_and_attempt_review)
