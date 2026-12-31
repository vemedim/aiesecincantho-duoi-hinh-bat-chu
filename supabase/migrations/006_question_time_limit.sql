-- ============================================================================
-- Migration 006: Per-question time limit (0 = unlimited, max 600s = 10 mins)
-- ============================================================================

ALTER TABLE public.quiz_settings
  ADD COLUMN IF NOT EXISTS question_time_limit_seconds integer NOT NULL DEFAULT 0
  CHECK (question_time_limit_seconds BETWEEN 0 AND 600);

CREATE OR REPLACE FUNCTION public.get_quiz_public_state()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.quiz_settings%ROWTYPE;
  v_question_count integer;
BEGIN
  SELECT * INTO v_settings FROM public.quiz_settings WHERE id = 1;
  SELECT count(*)::integer INTO v_question_count
  FROM public.questions
  WHERE is_active = true;

  RETURN jsonb_build_object(
    'title', v_settings.title,
    'subtitle', v_settings.subtitle,
    'greeting', v_settings.greeting,
    'closed_message', v_settings.closed_message,
    'is_quiz_open', v_settings.is_quiz_open,
    'enable_member_code', v_settings.enable_member_code,
    'require_member_code', v_settings.require_member_code,
    'show_public_leaderboard', v_settings.show_public_leaderboard,
    'question_time_limit_seconds', v_settings.question_time_limit_seconds,
    'question_count', v_question_count
  );
END;
$$;
