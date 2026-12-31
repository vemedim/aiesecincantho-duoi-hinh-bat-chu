-- ============================================================================
-- Migration 001: Initial Schema, RLS Policies & Backend Grading RPCs
-- Project: Kick Off Chặng 2 – Đuổi Hình Bắt Chữ: Đố Em Bắt Được Cê?
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Helper Functions
-- ----------------------------------------------------------------------------

-- Normalize Vietnamese text for robust answer comparison & duplicate detection.
-- Uses built-in PostgreSQL NFC normalization + translate() so it works reliably
-- across all Supabase instances without depending on external extension schemas.
CREATE OR REPLACE FUNCTION public.normalize_text(
  p_input text,
  p_strip_diacritics boolean DEFAULT true
)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_text text;
BEGIN
  IF p_input IS NULL THEN
    RETURN '';
  END IF;

  -- Unicode NFC normalization handles macOS NFD vs Windows NFC Vietnamese input
  v_text := lower(trim(normalize(p_input, NFC)));

  -- Remove punctuation and symbols, keep letters, digits and spaces
  v_text := regexp_replace(v_text, '[.,!?;:''"()\[\]{}\-_~`/\\|@#$%^&*+=<>“”‘’–—]+', ' ', 'g');

  IF p_strip_diacritics THEN
    v_text := translate(
      v_text,
      'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ',
      'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'
    );
  END IF;

  -- Collapse repeated whitespace
  v_text := trim(regexp_replace(v_text, '\s+', ' ', 'g'));
  RETURN v_text;
END;
$$;

-- Compute letter-count array per word (e.g. 'pool' -> [4], 'Hoa hướng dương' -> [3, 5, 5])
-- Returns only integer lengths so answer characters are never exposed to players.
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

-- Trigger helper to maintain updated_at columns
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Tables
-- ----------------------------------------------------------------------------

-- Authorized admin users (linked to Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Single-row global quiz configuration
CREATE TABLE IF NOT EXISTS public.quiz_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  title text NOT NULL DEFAULT 'ĐUỔI HÌNH BẮT CHỮ – ĐỐ EM BẮT ĐƯỢC CÊ?',
  subtitle text NOT NULL DEFAULT 'KICK OFF CHẶNG 2 • AIESEC',
  greeting text NOT NULL DEFAULT 'Xin chào, mình là Cê! Cùng thử tài tinh mắt đoán chữ qua các bức hình bí ẩn và ghi tên mình lên bảng vàng nhé!',
  closed_message text NOT NULL DEFAULT 'Cổng thử thách hiện đang tạm đóng. Hẹn gặp bạn khi Ban Tổ Chức mở lại nhé!',
  is_quiz_open boolean NOT NULL DEFAULT true,
  enable_member_code boolean NOT NULL DEFAULT false,
  require_member_code boolean NOT NULL DEFAULT false,
  ignore_diacritics boolean NOT NULL DEFAULT true,
  show_public_leaderboard boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.quiz_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Public-safe question metadata (NO correct answer columns in this table)
CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_index integer NOT NULL DEFAULT 1 CHECK (order_index >= 0),
  image_url text NOT NULL CHECK (char_length(trim(image_url)) > 0),
  prompt_hint text NOT NULL DEFAULT '' CHECK (char_length(prompt_hint) <= 200),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_questions_order
  ON public.questions (is_active, order_index, created_at);

-- Private solutions table: strictly admin-only via RLS
CREATE TABLE IF NOT EXISTS public.question_solutions (
  question_id uuid PRIMARY KEY REFERENCES public.questions(id) ON DELETE CASCADE,
  correct_answer text NOT NULL CHECK (char_length(trim(correct_answer)) BETWEEN 1 AND 200),
  accepted_answers text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Player quiz attempts (created/updated exclusively via SECURITY DEFINER RPCs)
CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_secret uuid NOT NULL DEFAULT gen_random_uuid(),
  client_token uuid NOT NULL,
  player_name text NOT NULL CHECK (char_length(trim(player_name)) BETWEEN 1 AND 80),
  player_name_normalized text NOT NULL,
  member_code text,
  member_code_normalized text,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted')),
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  total_questions integer NOT NULL DEFAULT 0 CHECK (total_questions >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  duration_ms integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Anti-duplicate indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_attempts_client_token
  ON public.quiz_attempts (client_token);

CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_attempts_member_code
  ON public.quiz_attempts (member_code_normalized)
  WHERE member_code_normalized IS NOT NULL AND member_code_normalized <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_attempts_submitted_identity
  ON public.quiz_attempts (player_name_normalized, COALESCE(member_code_normalized, ''))
  WHERE status = 'submitted';

-- Leaderboard sorting index
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_ranking
  ON public.quiz_attempts (status, score DESC, duration_ms ASC, submitted_at ASC);

-- Individual answers per attempt
CREATE TABLE IF NOT EXISTS public.attempt_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.quiz_attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  answer_text text NOT NULL DEFAULT '' CHECK (char_length(answer_text) <= 200),
  is_correct boolean,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_attempt_answers_attempt_id
  ON public.attempt_answers (attempt_id);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS trg_quiz_settings_updated_at ON public.quiz_settings;
CREATE TRIGGER trg_quiz_settings_updated_at
  BEFORE UPDATE ON public.quiz_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_questions_updated_at ON public.questions;
CREATE TRIGGER trg_questions_updated_at
  BEFORE UPDATE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_question_solutions_updated_at ON public.question_solutions;
CREATE TRIGGER trg_question_solutions_updated_at
  BEFORE UPDATE ON public.question_solutions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attempt_answers_updated_at ON public.attempt_answers;
CREATE TRIGGER trg_attempt_answers_updated_at
  BEFORE UPDATE ON public.attempt_answers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Authorization Helper & Row Level Security (RLS)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE user_id = auth.uid()
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_solutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_answers ENABLE ROW LEVEL SECURITY;

-- admin_users: authenticated users can only check their own admin membership
DROP POLICY IF EXISTS "Admins can read own record" ON public.admin_users;
CREATE POLICY "Admins can read own record"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- quiz_settings: admins manage directly; public reads via RPC only
DROP POLICY IF EXISTS "Admins manage quiz settings" ON public.quiz_settings;
CREATE POLICY "Admins manage quiz settings"
  ON public.quiz_settings
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- questions: admins manage directly; public reads via RPC only
DROP POLICY IF EXISTS "Admins manage questions" ON public.questions;
CREATE POLICY "Admins manage questions"
  ON public.questions
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- question_solutions: strictly admins only (ZERO anon access)
DROP POLICY IF EXISTS "Admins manage question solutions" ON public.question_solutions;
CREATE POLICY "Admins manage question solutions"
  ON public.question_solutions
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- quiz_attempts: admins can view and delete (e.g. cleanup test runs); players NEVER write directly
DROP POLICY IF EXISTS "Admins read quiz attempts" ON public.quiz_attempts;
CREATE POLICY "Admins read quiz attempts"
  ON public.quiz_attempts
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins delete quiz attempts" ON public.quiz_attempts;
CREATE POLICY "Admins delete quiz attempts"
  ON public.quiz_attempts
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- attempt_answers: admins can read/delete; players NEVER access directly
DROP POLICY IF EXISTS "Admins read attempt answers" ON public.attempt_answers;
CREATE POLICY "Admins read attempt answers"
  ON public.attempt_answers
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins delete attempt answers" ON public.attempt_answers;
CREATE POLICY "Admins delete attempt answers"
  ON public.attempt_answers
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Defense-in-depth: explicitly revoke direct table privileges from anon
REVOKE ALL ON public.admin_users FROM anon;
REVOKE ALL ON public.quiz_settings FROM anon;
REVOKE ALL ON public.questions FROM anon;
REVOKE ALL ON public.question_solutions FROM anon;
REVOKE ALL ON public.quiz_attempts FROM anon;
REVOKE ALL ON public.attempt_answers FROM anon;

-- Ensure authenticated role has table privileges governed strictly by RLS policies
GRANT SELECT ON public.admin_users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.questions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.question_solutions TO authenticated;
GRANT SELECT, DELETE ON public.quiz_attempts TO authenticated;
GRANT SELECT, DELETE ON public.attempt_answers TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Public Player RPCs (SECURITY DEFINER, Input Validated)
-- ----------------------------------------------------------------------------

-- 4.1 Fetch public quiz settings and active question count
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
    'question_count', v_question_count
  );
END;
$$;

-- 4.2 Start or resume a quiz attempt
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

  -- Check if this browser/device already has an attempt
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
      -- Resume existing in-progress attempt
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

  -- Starting a brand-new attempt requires quiz to be open
  IF NOT v_settings.is_quiz_open THEN
    RAISE EXCEPTION '%', v_settings.closed_message USING ERRCODE = 'P0001';
  END IF;

  -- Validate player name
  v_clean_name := trim(regexp_replace(COALESCE(p_player_name, ''), '\s+', ' ', 'g'));
  IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 80 THEN
    RAISE EXCEPTION 'Vui lòng nhập họ tên hoặc nickname (từ 2 đến 80 ký tự).' USING ERRCODE = '22023';
  END IF;
  v_norm_name := public.normalize_text(v_clean_name, true);

  -- Validate member code if feature enabled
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

  -- Check duplicate member code across all attempts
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

  -- Check duplicate submitted identity (same normalized name + member code)
  SELECT * INTO v_existing
  FROM public.quiz_attempts
  WHERE status = 'submitted'
    AND player_name_normalized = v_norm_name
    AND COALESCE(member_code_normalized, '') = COALESCE(v_norm_code, '')
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'Tên "%" đã hoàn thành bài chơi. Mỗi người chỉ được nộp 1 lần (nếu bạn trùng tên với người khác, hãy thêm biệt danh hoặc tên phòng ban nhé!).', v_clean_name USING ERRCODE = '23505';
  END IF;

  -- Load active questions (without solutions; only safe letter-count array!)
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

-- 4.3 Auto-save draft answer while navigating questions
CREATE OR REPLACE FUNCTION public.save_draft_answer(
  p_attempt_id uuid,
  p_attempt_secret uuid,
  p_question_id uuid,
  p_answer_text text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.quiz_attempts%ROWTYPE;
  v_clean_answer text;
BEGIN
  SELECT * INTO v_attempt
  FROM public.quiz_attempts
  WHERE id = p_attempt_id
    AND attempt_secret = p_attempt_secret
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Phiên làm bài không hợp lệ.' USING ERRCODE = '42501';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Bài làm đã được nộp, không thể chỉnh sửa đáp án.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.questions WHERE id = p_question_id AND is_active = true) THEN
    RAISE EXCEPTION 'Câu hỏi không hợp lệ.' USING ERRCODE = '22023';
  END IF;

  v_clean_answer := left(trim(COALESCE(p_answer_text, '')), 200);

  INSERT INTO public.attempt_answers (attempt_id, question_id, answer_text)
  VALUES (p_attempt_id, p_question_id, v_clean_answer)
  ON CONFLICT (attempt_id, question_id)
  DO UPDATE SET
    answer_text = EXCLUDED.answer_text,
    updated_at = now();

  RETURN jsonb_build_object('saved', true);
END;
$$;

-- 4.4 Submit quiz attempt & grade securely on the backend
CREATE OR REPLACE FUNCTION public.submit_quiz_attempt(
  p_attempt_id uuid,
  p_attempt_secret uuid,
  p_answers jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.quiz_attempts%ROWTYPE;
  v_settings public.quiz_settings%ROWTYPE;
  v_submitted_at timestamptz := now();
  v_duration_ms integer;
  v_q record;
  v_raw_answer text;
  v_norm_player text;
  v_is_match boolean;
  v_accepted text;
  v_score integer := 0;
  v_total integer := 0;
  v_rank integer;
BEGIN
  -- Lock the attempt row to prevent race-condition double submissions
  SELECT * INTO v_attempt
  FROM public.quiz_attempts
  WHERE id = p_attempt_id
    AND attempt_secret = p_attempt_secret
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Phiên làm bài không tồn tại hoặc không hợp lệ.' USING ERRCODE = '42501';
  END IF;

  -- If already submitted, return the immutable original result (never re-grade)
  IF v_attempt.status = 'submitted' THEN
    SELECT r.rank_num INTO v_rank
    FROM (
      SELECT
        id,
        row_number() OVER (ORDER BY score DESC, duration_ms ASC NULLS LAST, submitted_at ASC)::integer AS rank_num
      FROM public.quiz_attempts
      WHERE status = 'submitted'
    ) r
    WHERE r.id = v_attempt.id;

    RETURN jsonb_build_object(
      'already_submitted', true,
      'attempt_id', v_attempt.id,
      'player_name', v_attempt.player_name,
      'score', v_attempt.score,
      'total_questions', v_attempt.total_questions,
      'started_at', v_attempt.started_at,
      'submitted_at', v_attempt.submitted_at,
      'duration_ms', v_attempt.duration_ms,
      'rank', v_rank
    );
  END IF;

  SELECT * INTO v_settings FROM public.quiz_settings WHERE id = 1;

  -- Grade each active question strictly on the backend
  FOR v_q IN
    SELECT
      q.id,
      s.correct_answer,
      s.accepted_answers
    FROM public.questions q
    JOIN public.question_solutions s ON s.question_id = q.id
    WHERE q.is_active = true
    ORDER BY q.order_index ASC, q.created_at ASC
  LOOP
    v_total := v_total + 1;

    -- Prefer payload answer; fall back to previously auto-saved draft
    IF p_answers IS NOT NULL AND p_answers ? v_q.id::text THEN
      v_raw_answer := left(trim(COALESCE(p_answers ->> v_q.id::text, '')), 200);
    ELSE
      SELECT COALESCE(answer_text, '') INTO v_raw_answer
      FROM public.attempt_answers
      WHERE attempt_id = v_attempt.id AND question_id = v_q.id;
      v_raw_answer := COALESCE(v_raw_answer, '');
    END IF;

    v_norm_player := public.normalize_text(v_raw_answer, v_settings.ignore_diacritics);
    v_is_match := false;

    IF v_norm_player <> '' THEN
      IF v_norm_player = public.normalize_text(v_q.correct_answer, v_settings.ignore_diacritics) THEN
        v_is_match := true;
      ELSIF v_q.accepted_answers IS NOT NULL THEN
        FOREACH v_accepted IN ARRAY v_q.accepted_answers
        LOOP
          IF v_accepted IS NOT NULL
             AND public.normalize_text(v_accepted, v_settings.ignore_diacritics) <> ''
             AND v_norm_player = public.normalize_text(v_accepted, v_settings.ignore_diacritics) THEN
            v_is_match := true;
            EXIT;
          END IF;
        END LOOP;
      END IF;
    END IF;

    IF v_is_match THEN
      v_score := v_score + 1;
    END IF;

    INSERT INTO public.attempt_answers (attempt_id, question_id, answer_text, is_correct)
    VALUES (v_attempt.id, v_q.id, v_raw_answer, v_is_match)
    ON CONFLICT (attempt_id, question_id)
    DO UPDATE SET
      answer_text = EXCLUDED.answer_text,
      is_correct = EXCLUDED.is_correct,
      updated_at = now();
  END LOOP;

  v_duration_ms := GREATEST(
    0,
    (EXTRACT(EPOCH FROM (v_submitted_at - v_attempt.started_at)) * 1000)::integer
  );

  UPDATE public.quiz_attempts
  SET
    status = 'submitted',
    score = v_score,
    total_questions = v_total,
    submitted_at = v_submitted_at,
    duration_ms = v_duration_ms
  WHERE id = v_attempt.id;

  SELECT r.rank_num INTO v_rank
  FROM (
    SELECT
      id,
      row_number() OVER (ORDER BY score DESC, duration_ms ASC NULLS LAST, submitted_at ASC)::integer AS rank_num
    FROM public.quiz_attempts
    WHERE status = 'submitted'
  ) r
  WHERE r.id = v_attempt.id;

  RETURN jsonb_build_object(
    'already_submitted', false,
    'attempt_id', v_attempt.id,
    'player_name', v_attempt.player_name,
    'score', v_score,
    'total_questions', v_total,
    'started_at', v_attempt.started_at,
    'submitted_at', v_submitted_at,
    'duration_ms', v_duration_ms,
    'rank', v_rank
  );
END;
$$;

-- 4.5 Public Leaderboard (ONLY non-sensitive fields exposed)
CREATE OR REPLACE FUNCTION public.get_public_leaderboard(p_limit integer DEFAULT 100)
RETURNS TABLE (
  rank integer,
  player_name text,
  score integer,
  total_questions integer,
  duration_ms integer,
  submitted_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_show boolean;
  v_safe_limit integer;
BEGIN
  SELECT show_public_leaderboard INTO v_show FROM public.quiz_settings WHERE id = 1;
  IF NOT COALESCE(v_show, true) AND NOT public.is_admin() THEN
    RETURN;
  END IF;

  v_safe_limit := LEAST(GREATEST(COALESCE(p_limit, 100), 1), 500);

  RETURN QUERY
  SELECT
    row_number() OVER (ORDER BY a.score DESC, a.duration_ms ASC NULLS LAST, a.submitted_at ASC)::integer AS rank,
    a.player_name,
    a.score,
    a.total_questions,
    a.duration_ms,
    a.submitted_at
  FROM public.quiz_attempts a
  WHERE a.status = 'submitted'
  ORDER BY a.score DESC, a.duration_ms ASC NULLS LAST, a.submitted_at ASC
  LIMIT v_safe_limit;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Admin-Only RPCs (Enforced with public.is_admin())
-- ----------------------------------------------------------------------------

-- 5.1 Fetch all questions together with solutions for admin management
CREATE OR REPLACE FUNCTION public.admin_get_questions()
RETURNS TABLE (
  id uuid,
  order_index integer,
  image_url text,
  prompt_hint text,
  is_active boolean,
  correct_answer text,
  accepted_answers text[],
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Bạn không có quyền quản trị.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    q.id,
    q.order_index,
    q.image_url,
    q.prompt_hint,
    q.is_active,
    COALESCE(s.correct_answer, '') AS correct_answer,
    COALESCE(s.accepted_answers, '{}'::text[]) AS accepted_answers,
    q.created_at,
    q.updated_at
  FROM public.questions q
  LEFT JOIN public.question_solutions s ON s.question_id = q.id
  ORDER BY q.order_index ASC, q.created_at ASC;
END;
$$;

-- 5.2 Atomic upsert of a question and its solution
CREATE OR REPLACE FUNCTION public.admin_upsert_question(
  p_id uuid DEFAULT NULL,
  p_image_url text DEFAULT '',
  p_prompt_hint text DEFAULT '',
  p_order_index integer DEFAULT 1,
  p_is_active boolean DEFAULT true,
  p_correct_answer text DEFAULT '',
  p_accepted_answers text[] DEFAULT '{}'::text[]
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qid uuid;
  v_clean_url text;
  v_clean_answer text;
  v_clean_accepted text[];
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Bạn không có quyền quản trị.' USING ERRCODE = '42501';
  END IF;

  v_clean_url := trim(COALESCE(p_image_url, ''));
  v_clean_answer := trim(COALESCE(p_correct_answer, ''));

  IF v_clean_url = '' THEN
    RAISE EXCEPTION 'Vui lòng tải lên hình ảnh cho câu hỏi.' USING ERRCODE = '22023';
  END IF;

  IF v_clean_answer = '' THEN
    RAISE EXCEPTION 'Vui lòng nhập đáp án đúng.' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT trim(val)), '{}'::text[])
  INTO v_clean_accepted
  FROM unnest(COALESCE(p_accepted_answers, '{}'::text[])) AS val
  WHERE trim(val) <> '';

  IF p_id IS NULL THEN
    INSERT INTO public.questions (order_index, image_url, prompt_hint, is_active)
    VALUES (GREATEST(1, COALESCE(p_order_index, 1)), v_clean_url, left(trim(COALESCE(p_prompt_hint, '')), 200), COALESCE(p_is_active, true))
    RETURNING id INTO v_qid;
  ELSE
    UPDATE public.questions
    SET
      order_index = GREATEST(1, COALESCE(p_order_index, 1)),
      image_url = v_clean_url,
      prompt_hint = left(trim(COALESCE(p_prompt_hint, '')), 200),
      is_active = COALESCE(p_is_active, true)
    WHERE id = p_id
    RETURNING id INTO v_qid;

    IF v_qid IS NULL THEN
      RAISE EXCEPTION 'Không tìm thấy câu hỏi cần cập nhật.' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  INSERT INTO public.question_solutions (question_id, correct_answer, accepted_answers)
  VALUES (v_qid, left(v_clean_answer, 200), v_clean_accepted)
  ON CONFLICT (question_id)
  DO UPDATE SET
    correct_answer = EXCLUDED.correct_answer,
    accepted_answers = EXCLUDED.accepted_answers,
    updated_at = now();

  RETURN v_qid;
END;
$$;

-- 5.3 Reorder questions in one transaction
CREATE OR REPLACE FUNCTION public.admin_reorder_questions(p_ordered_ids uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_idx integer := 1;
  v_qid uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Bạn không có quyền quản trị.' USING ERRCODE = '42501';
  END IF;

  FOREACH v_qid IN ARRAY p_ordered_ids
  LOOP
    UPDATE public.questions
    SET order_index = v_idx
    WHERE id = v_qid;
    v_idx := v_idx + 1;
  END LOOP;
END;
$$;

-- 5.4 View full participant list (including member_code & rank) for admin dashboard & export
CREATE OR REPLACE FUNCTION public.admin_get_participants()
RETURNS TABLE (
  id uuid,
  rank integer,
  player_name text,
  member_code text,
  status text,
  score integer,
  total_questions integer,
  started_at timestamptz,
  submitted_at timestamptz,
  duration_ms integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Bạn không có quyền quản trị.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH ranked AS (
    SELECT
      a.id,
      CASE
        WHEN a.status = 'submitted' THEN
          row_number() OVER (
            PARTITION BY a.status
            ORDER BY a.score DESC, a.duration_ms ASC NULLS LAST, a.submitted_at ASC
          )::integer
        ELSE NULL
      END AS rank_num,
      a.player_name,
      a.member_code,
      a.status,
      a.score,
      a.total_questions,
      a.started_at,
      a.submitted_at,
      a.duration_ms
    FROM public.quiz_attempts a
  )
  SELECT
    r.id,
    r.rank_num AS rank,
    r.player_name,
    r.member_code,
    r.status,
    r.score,
    r.total_questions,
    r.started_at,
    r.submitted_at,
    r.duration_ms
  FROM ranked r
  ORDER BY
    CASE WHEN r.status = 'submitted' THEN 0 ELSE 1 END,
    r.rank_num ASC NULLS LAST,
    r.started_at DESC;
END;
$$;

-- 5.5 View detailed answers of a specific attempt (admin audit)
CREATE OR REPLACE FUNCTION public.admin_get_attempt_details(p_attempt_id uuid)
RETURNS TABLE (
  question_id uuid,
  order_index integer,
  image_url text,
  correct_answer text,
  player_answer text,
  is_correct boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Bạn không có quyền quản trị.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    q.id AS question_id,
    q.order_index,
    q.image_url,
    COALESCE(s.correct_answer, '') AS correct_answer,
    COALESCE(aa.answer_text, '') AS player_answer,
    COALESCE(aa.is_correct, false) AS is_correct
  FROM public.questions q
  LEFT JOIN public.question_solutions s ON s.question_id = q.id
  LEFT JOIN public.attempt_answers aa
    ON aa.question_id = q.id AND aa.attempt_id = p_attempt_id
  ORDER BY q.order_index ASC, q.created_at ASC;
END;
$$;

-- Revoke default PUBLIC execute on SECURITY DEFINER functions, then grant explicitly
REVOKE ALL ON FUNCTION public.get_quiz_public_state() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.start_quiz_attempt(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_draft_answer(uuid, uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_quiz_attempt(uuid, uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_leaderboard(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_get_questions() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_upsert_question(uuid, text, text, integer, boolean, text, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_reorder_questions(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_get_participants() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_get_attempt_details(uuid) FROM PUBLIC;

-- Grant execute on public RPCs
GRANT EXECUTE ON FUNCTION public.get_quiz_public_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_quiz_attempt(text, text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_draft_answer(uuid, uuid, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_quiz_attempt(uuid, uuid, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_leaderboard(integer) TO anon, authenticated;

-- Grant execute on admin RPCs to authenticated only (still guarded by is_admin() inside)
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_questions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_upsert_question(uuid, text, text, integer, boolean, text, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reorder_questions(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_participants() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_attempt_details(uuid) TO authenticated;
-- ============================================================================
-- Migration 002: Supabase Storage Bucket & Policies for Puzzle Images
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'question-images',
  'question-images',
  true,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read access so players can view puzzle images without authentication
DROP POLICY IF EXISTS "Public read question images" ON storage.objects;
CREATE POLICY "Public read question images"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'question-images');

-- Only authorized admins can upload, replace, or delete puzzle images
DROP POLICY IF EXISTS "Admins upload question images" ON storage.objects;
CREATE POLICY "Admins upload question images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'question-images' AND public.is_admin());

DROP POLICY IF EXISTS "Admins update question images" ON storage.objects;
CREATE POLICY "Admins update question images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'question-images' AND public.is_admin())
  WITH CHECK (bucket_id = 'question-images' AND public.is_admin());

DROP POLICY IF EXISTS "Admins delete question images" ON storage.objects;
CREATE POLICY "Admins delete question images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'question-images' AND public.is_admin());
