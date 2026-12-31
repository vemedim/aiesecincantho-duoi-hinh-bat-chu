-- ============================================================================
-- Migration 003: Seed 3 Sample Placeholder Questions (Idempotent)
-- Lưu ý: Đây chỉ là 3 câu hỏi minh họa placeholder để kiểm tra chức năng.
-- Quản trị viên hãy vào trang /admin để thay ảnh và đáp án chính thức.
-- ============================================================================

DO $$
DECLARE
  v_q1 uuid;
  v_q2 uuid;
  v_q3 uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.questions) THEN
    INSERT INTO public.questions (order_index, image_url, prompt_hint, is_active)
    VALUES (1, '/placeholders/sample-1.svg', 'Câu mẫu minh họa • 3 tiếng', true)
    RETURNING id INTO v_q1;

    INSERT INTO public.question_solutions (question_id, correct_answer, accepted_answers)
    VALUES (v_q1, 'Hoa hướng dương', ARRAY['Hoa huong duong', 'Hướng dương']);

    INSERT INTO public.questions (order_index, image_url, prompt_hint, is_active)
    VALUES (2, '/placeholders/sample-2.svg', 'Câu mẫu minh họa • 2 tiếng', true)
    RETURNING id INTO v_q2;

    INSERT INTO public.question_solutions (question_id, correct_answer, accepted_answers)
    VALUES (v_q2, 'Cầu vồng', ARRAY['Cau vong']);

    INSERT INTO public.questions (order_index, image_url, prompt_hint, is_active)
    VALUES (3, '/placeholders/sample-3.svg', 'Câu mẫu minh họa • 2 tiếng', true)
    RETURNING id INTO v_q3;

    INSERT INTO public.question_solutions (question_id, correct_answer, accepted_answers)
    VALUES (v_q3, 'Mặt trời', ARRAY['Mat troi', 'Ông mặt trời']);
  END IF;
END $$;
