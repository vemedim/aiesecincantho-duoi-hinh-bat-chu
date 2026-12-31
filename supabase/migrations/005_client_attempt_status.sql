-- ============================================================================
-- Migration 005: Read-only RPC to sync client attempt status after admin delete
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_client_attempt_status(p_client_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.quiz_attempts%ROWTYPE;
  v_rank integer;
BEGIN
  IF p_client_token IS NULL THEN
    RETURN jsonb_build_object('status', 'none');
  END IF;

  SELECT * INTO v_existing
  FROM public.quiz_attempts
  WHERE client_token = p_client_token
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'none');
  END IF;

  IF v_existing.status = 'submitted' THEN
    SELECT r.rank_num INTO v_rank
    FROM (
      SELECT
        id,
        row_number() OVER (ORDER BY score DESC, duration_ms ASC NULLS LAST, submitted_at ASC)::integer AS rank_num
      FROM public.quiz_attempts
      WHERE status = 'submitted'
    ) r
    WHERE r.id = v_existing.id;

    RETURN jsonb_build_object(
      'status', 'submitted',
      'result', jsonb_build_object(
        'attempt_id', v_existing.id,
        'player_name', v_existing.player_name,
        'score', v_existing.score,
        'total_questions', v_existing.total_questions,
        'started_at', v_existing.started_at,
        'submitted_at', v_existing.submitted_at,
        'duration_ms', v_existing.duration_ms,
        'rank', v_rank,
        'already_submitted', true
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'in_progress',
    'attempt_id', v_existing.id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_client_attempt_status(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_client_attempt_status(uuid) TO anon, authenticated;
