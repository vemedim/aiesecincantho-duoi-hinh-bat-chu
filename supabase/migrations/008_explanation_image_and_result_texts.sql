-- ============================================================================
-- Migration 008: Explanation image URL & customizable result messages
-- ============================================================================

ALTER TABLE public.question_solutions
  ADD COLUMN IF NOT EXISTS explanation_image_url text NOT NULL DEFAULT '';

ALTER TABLE public.quiz_settings
  ADD COLUMN IF NOT EXISTS result_win_title text NOT NULL DEFAULT 'Đỉnh nóc kịch trần! Em đã bắt trọn Cê rồi!',
  ADD COLUMN IF NOT EXISTS result_win_message text NOT NULL DEFAULT 'Cê phục sát đất luôn đó! Phản xạ quá nhanh và tinh mắt hết nấc — mau kiểm tra vị trí của mình trên bảng vàng nhé!',
  ADD COLUMN IF NOT EXISTS result_mid_title text NOT NULL DEFAULT 'Quá xịn luôn! Suýt nữa là bắt trọn Cê rồi!',
  ADD COLUMN IF NOT EXISTS result_mid_message text NOT NULL DEFAULT 'Một màn thể hiện cực kỳ ấn tượng ở Kick Off Chặng 2! Cê gửi ngàn trái tim cổ vũ tinh thần chiến hết mình của bạn nha!',
  ADD COLUMN IF NOT EXISTS result_lose_title text NOT NULL DEFAULT 'Haha, lần này Cê chạy hơi nhanh rồi!',
  ADD COLUMN IF NOT EXISTS result_lose_message text NOT NULL DEFAULT 'Đừng buồn nhé, quan trọng là vui hết mình cùng Kick Off Chặng 2! Xem ngay đáp án và lời giải thích của Cê bên dưới nha!';

-- (Applied directly to Supabase project ohqnmqgtufnukfitkjyf via migration add_explanation_image_and_result_texts)
