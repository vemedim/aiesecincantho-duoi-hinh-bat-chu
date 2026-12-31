-- ============================================================================
-- Migration 009: Support multiple explanation images with optional captions
-- ============================================================================

ALTER TABLE public.question_solutions
  ADD COLUMN IF NOT EXISTS explanation_images jsonb NOT NULL DEFAULT '[]'::jsonb;

-- (Applied directly to Supabase project ohqnmqgtufnukfitkjyf via migration add_multiple_explanation_images)
