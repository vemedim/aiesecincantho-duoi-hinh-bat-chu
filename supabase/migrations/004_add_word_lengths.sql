-- ============================================================================
-- Migration 004: Add word_lengths letter-box hints to start_quiz_attempt RPC
-- Chạy file này trong Supabase SQL Editor nếu bạn đã chạy setup_all.sql trước đó.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.compute_word_lengths(p_answer text)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(char_length(w)), '[]'::jsonb)
  FROM unnest(
    regexp_split_to_array(
      trim(
        regexp_replace(
          normalize(COALESCE(p_answer, ''), NFC),
          '[.,!?;:''"()\[\]{}\-_~`/\\|@#$%^&*+=<>“”‘’–—]+',
          ' ',
          'g'
        )
      ),
      '\s+'
    )
  ) AS w
  WHERE char_length(w) > 0;
$$;

CREATE OR REPLACE FUNCTION public.start_quiz_attempt(
  p_player_name text,
  p_member_code text DEFAULT NULL,
  p_client_token uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.quiz_settings%ROWTYPE;
  v_clean_name text;
  v_norm_name text;
  v_clean_code text;
  v_norm_code text;
  v_existing public.quiz_attempts%ROWTYPE;
  v_attempt public.quiz_attempts%ROWTYPE;
  v_questions jsonb;
  v_drafts jsonb;
  v_rank integer;
  v_total_active integer;
BEGIN
  SELECT * INTO v_settings FROM public.quiz_settings WHERE id = 1;

  IF p_client_token IS NULL THEN
    RAISE EXCEPTION 'Phiên làm bài không hợp lệ. Vui lòng tải lại trang.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing
  FROM public.quiz_attempts
  WHERE client_token = p_client_token
  LIMIT 1;

  IF FOUND THEN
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
        'state', 'already_submitted',
        'attempt', jsonb_build_object(
          'id', v_existing.id,
          'attempt_secret', v_existing.attempt_secret,
          'player_name', v_existing.player_name,
          'score', v_existing.score,
          'total_questions', v_existing.total_questions,
          'started_at', v_existing.started_at,
          'submitted_at', v_existing.submitted_at,
          'duration_ms', v_existing.duration_ms,
          'rank', v_rank
        )
      );
    ELSE
      IF NOT v_settings.is_quiz_open THEN
        RAISE EXCEPTION '%', v_settings.closed_message USING ERRCODE = 'P0001';
      END IF;

      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'id', q.id,
            'order_index', q.order_index,
            'image_url', q.image_url,
            'prompt_hint', q.prompt_hint,
            'word_lengths', public.compute_word_lengths(s.correct_answer)
          )
          ORDER BY q.order_index ASC, q.created_at ASC
        ),
        '[]'::jsonb
      )
      INTO v_questions
      FROM public.questions q
      LEFT JOIN public.question_solutions s ON s.question_id = q.id
      WHERE q.is_active = true;

      SELECT COALESCE(
        jsonb_object_agg(aa.question_id::text, aa.answer_text),
        '{}'::jsonb
      )
      INTO v_drafts
      FROM public.attempt_answers aa
      WHERE aa.attempt_id = v_existing.id;

      RETURN jsonb_build_object(
        'state', 'resumed',
        'attempt', jsonb_build_object(
          'id', v_existing.id,
          'attempt_secret', v_existing.attempt_secret,
          'player_name', v_existing.player_name,
          'member_code', v_existing.member_code,
          'started_at', v_existing.started_at,
          'total_questions', jsonb_array_length(v_questions)
        ),
        'questions', v_questions,
        'draft_answers', v_drafts
      );
    END IF;
  END IF;

  IF NOT v_settings.is_quiz_open THEN
    RAISE EXCEPTION '%', v_settings.closed_message USING ERRCODE = 'P0001';
  END IF;

  v_clean_name := trim(regexp_replace(COALESCE(p_player_name, ''), '\s+', ' ', 'g'));
  IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 80 THEN
    RAISE EXCEPTION 'Vui lòng nhập họ tên hoặc nickname (từ 2 đến 80 ký tự).' USING ERRCODE = '22023';
  END IF;
  v_norm_name := public.normalize_text(v_clean_name, true);

  IF v_settings.enable_member_code THEN
    v_clean_code := NULLIF(trim(regexp_replace(COALESCE(p_member_code, ''), '\s+', '', 'g')), '');
    IF v_settings.require_member_code AND v_clean_code IS NULL THEN
      RAISE EXCEPTION 'Vui lòng nhập mã thành viên trước khi bắt đầu.' USING ERRCODE = '22023';
    END IF;
    IF v_clean_code IS NOT NULL AND char_length(v_clean_code) > 40 THEN
      RAISE EXCEPTION 'Mã thành viên tối đa 40 ký tự.' USING ERRCODE = '22023';
    END IF;
    v_norm_code := CASE WHEN v_clean_code IS NOT NULL THEN upper(v_clean_code) ELSE NULL END;
  ELSE
    v_clean_code := NULL;
    v_norm_code := NULL;
  END IF;

  IF v_norm_code IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.quiz_attempts
    WHERE member_code_normalized = v_norm_code
    LIMIT 1;

    IF FOUND THEN
      IF v_existing.status = 'submitted' THEN
        RAISE EXCEPTION 'Mã thành viên này đã hoàn thành thử thách. Mỗi người chỉ được nộp bài 1 lần.' USING ERRCODE = '23505';
      ELSE
        RAISE EXCEPTION 'Mã thành viên này đang có một phiên làm bài chưa nộp trên thiết bị khác.' USING ERRCODE = '23505';
      END IF;
    END IF;
  END IF;

  SELECT * INTO v_existing
  FROM public.quiz_attempts
  WHERE status = 'submitted'
    AND player_name_normalized = v_norm_name
    AND COALESCE(member_code_normalized, '') = COALESCE(v_norm_code, '')
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'Tên "%" đã hoàn thành bài chơi. Mỗi người chỉ được nộp 1 lần (nếu bạn trùng tên với người khác, hãy thêm biệt danh hoặc tên phòng ban nhé!).', v_clean_name USING ERRCODE = '23505';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', q.id,
        'order_index', q.order_index,
        'image_url', q.image_url,
        'prompt_hint', q.prompt_hint,
        'word_lengths', public.compute_word_lengths(s.correct_answer)
      )
      ORDER BY q.order_index ASC, q.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_questions
  FROM public.questions q
  LEFT JOIN public.question_solutions s ON s.question_id = q.id
  WHERE q.is_active = true;

  v_total_active := jsonb_array_length(v_questions);
  IF v_total_active = 0 THEN
    RAISE EXCEPTION 'Hiện chưa có câu hỏi nào được mở. Vui lòng quay lại sau nhé!' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.quiz_attempts (
    client_token,
    player_name,
    player_name_normalized,
    member_code,
    member_code_normalized,
    total_questions,
    started_at
  )
  VALUES (
    p_client_token,
    v_clean_name,
    v_norm_name,
    v_clean_code,
    v_norm_code,
    v_total_active,
    now()
  )
  RETURNING * INTO v_attempt;

  RETURN jsonb_build_object(
    'state', 'started',
    'attempt', jsonb_build_object(
      'id', v_attempt.id,
      'attempt_secret', v_attempt.attempt_secret,
      'player_name', v_attempt.player_name,
      'member_code', v_attempt.member_code,
      'started_at', v_attempt.started_at,
      'total_questions', v_total_active
    ),
    'questions', v_questions,
    'draft_answers', '{}'::jsonb
  );
END;
$$;
