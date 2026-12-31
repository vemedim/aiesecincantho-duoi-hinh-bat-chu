# 🦁 KICK OFF CHẶNG 2 – ĐUỔI HÌNH BẮT CHỮ: ĐỐ EM BẮT ĐƯỢC CÊ?

Website mini game **Đuổi Hình Bắt Chữ** dành cho hoạt động AIESEC, lấy cảm hứng từ mascot sư tử **Cê** với thiết kế trẻ trung, dễ thương (xanh dương – trắng – điểm nhấn vàng), tối ưu cho cả điện thoại và máy tính.

---

## ✨ Tính năng chính

### 1. Luồng người chơi
- **Trang chủ**: Tiêu đề *“ĐUỔI HÌNH BẮT CHỮ – ĐỐ EM BẮT ĐƯỢC CÊ?”*, lời chào từ mascot sư tử Cê, hướng dẫn cách chơi và nút **BẮT ĐẦU THỬ THÁCH**.
- **Đăng ký nhanh**: Nhập họ tên/nickname; tự động hiển thị ô **Mã thành viên** khi quản trị viên bật tính năng này.
- **Làm bài mượt mà**:
  - Hiển thị lần lượt từng câu đố hình ảnh (hỗ trợ nhấn vào ảnh để phóng to trên điện thoại).
  - Thanh tiến độ (`Câu 3/10`), đồng hồ đếm thời gian và thanh chọn nhanh từng câu.
  - Quay lại câu trước để sửa đáp án thoải mái, **tự động lưu đáp án tạm** khi nhập hoặc chuyển câu.
  - Không hiển thị đáp án đúng trong quá trình chơi.
- **Nộp bài & Chấm điểm tự động**:
  - Hộp thoại xác nhận trước khi nộp (báo rõ số câu đã điền / bỏ trống).
  - Ghi nhận thời điểm bắt đầu và hoàn thành trên máy chủ (PostgreSQL `now()`).
  - Chống nộp bài nhiều lần để tăng điểm.
  - Xếp hạng theo **Tổng điểm giảm dần** → nếu bằng điểm, người có **thời gian hoàn thành ngắn hơn** xếp trên.
- **Bảng xếp hạng công khai (`/leaderboard`)**: Chỉ hiển thị hạng, tên người chơi, điểm số và thời gian hoàn thành — không lộ mã thành viên hay dữ liệu nhạy cảm.

### 2. Trang quản trị (`/admin`)
- Bảo vệ bằng **Supabase Auth** kết hợp phân quyền bảng `admin_users` và **Row Level Security (RLS)**.
- **Quản lý câu hỏi**: Thêm, sửa, xóa, tải ảnh lên Supabase Storage, cấu hình đáp án chính và nhiều cách viết đáp án được chấp nhận, bật/tắt câu hỏi, sắp xếp thứ tự lên/xuống.
- **Cài đặt bài quiz**: Bật/tắt cổng bài quiz, bật/tắt ô nhập Mã thành viên (tùy chọn hoặc bắt buộc), bật/tắt chấm điểm không phân biệt dấu tiếng Việt, bật/tắt công khai bảng xếp hạng, sửa tiêu đề và lời chào của Cê.
- **Người tham gia & Xuất kết quả**: Xem danh sách người chơi, xem chi tiết từng câu trả lời (đúng/sai), xóa lượt test, xuất **CSV (UTF-8 BOM mở chuẩn tiếng Việt trong Excel)** và **Excel (`.xls`)**.

---

## 🔒 Kiến trúc bảo mật (Supabase + PostgreSQL)

1. **Không lộ đáp án qua API công khai**:
   - Đáp án đúng và các biến thể được tách riêng vào bảng `public.question_solutions`, bảo vệ bằng RLS chỉ cho phép `public.is_admin()`.
   - Người chơi ẩn danh (`anon`) bị thu hồi hoàn toàn quyền truy vấn trực tiếp các bảng dữ liệu (`REVOKE ALL`).
2. **Chấm điểm hoàn toàn ở backend**:
   - Toàn bộ thao tác `start_quiz_attempt`, `save_draft_answer`, `submit_quiz_attempt` chạy qua hàm PostgreSQL `SECURITY DEFINER` có kiểm tra dữ liệu đầu vào.
   - Điểm số (`score`) và thời gian (`duration_ms`) được PostgreSQL tự tính và ghi trực tiếp bằng `SELECT ... FOR UPDATE`, người chơi không thể tự chỉnh điểm từ trình duyệt.
3. **Chống gửi bài trùng lặp**:
   - Ràng buộc unique trên `client_token`, `member_code_normalized` (khi dùng mã thành viên) và `(player_name_normalized, member_code_normalized)` cho bài đã nộp.
   - Nếu người chơi lỡ tải lại trang giữa chừng, hệ thống tự động khôi phục đúng phiên đang làm (`started_at` không bị reset).

---

## 🚀 1. Cài đặt và chạy thử cục bộ

Yêu cầu: **Node.js 20+** và **npm**.

```bash
# Cài đặt thư viện
npm install

# Chạy môi trường phát triển
npm run dev
```

Mở trình duyệt tại `http://localhost:5173`.

> **Lưu ý về Chế độ Demo cục bộ**: Khi chưa tạo file `.env`, website tự động chạy ở chế độ **Demo cục bộ** (lưu tạm trên `localStorage` kèm sẵn 3 câu hỏi mẫu placeholder) để bạn kiểm tra nhanh toàn bộ giao diện người chơi và trang `/admin`. Để triển khai thực tế cho sự kiện, hãy cấu hình Supabase theo hướng dẫn bên dưới.

---

## 🛠️ 2. Hướng dẫn cấu hình Supabase

### Bước 1: Tạo dự án Supabase
1. Đăng nhập [supabase.com](https://supabase.com) và nhấn **New Project**.
2. Chọn khu vực gần Việt Nam (ví dụ: **Southeast Asia (Singapore)**) để tải nhanh nhất.

### Bước 2: Chạy các file SQL Migration
Vào **SQL Editor** trong Supabase Dashboard, tạo truy vấn mới và chạy lần lượt 3 file trong thư mục `supabase/migrations/`:

1. `supabase/migrations/001_initial_schema.sql` — Tạo bảng, index chống trùng lặp, RLS và các RPC chấm điểm backend.
2. `supabase/migrations/002_storage_policies.sql` — Tạo Storage bucket `question-images` và phân quyền chỉ admin được tải ảnh lên.
3. `supabase/migrations/003_seed_sample_questions.sql` *(tùy chọn)* — Nạp sẵn 3 câu hỏi mẫu minh họa để test nhanh.

### Bước 3: Tạo tài khoản Quản trị viên (Admin)
1. Vào **Authentication → Users → Add user → Create new user**.
2. Nhập Email và Mật khẩu cho Ban Tổ Chức (nhớ tích **Auto Confirm User**).
3. Copy **User UID** vừa tạo, mở **SQL Editor** và chạy lệnh sau để cấp quyền quản trị:

```sql
INSERT INTO public.admin_users (user_id, email, role)
VALUES ('<DÁN_USER_UID_VÀO_ĐÂY>', 'admin@aiesec.net', 'super_admin');
```

> Chỉ những tài khoản có mặt trong bảng `public.admin_users` mới truy cập được trang `/admin`.

### Bước 4: Cấu hình biến môi trường (`.env`)
1. Vào **Project Settings → API** trên Supabase Dashboard.
2. Tạo file `.env` từ file mẫu `.env.example`:

```bash
cp .env.example .env
```

3. Điền giá trị thực tế vào `.env`:

```env
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6...
```

4. Khởi động lại server (`npm run dev`) — thanh thông báo Demo sẽ biến mất và ứng dụng kết nối trực tiếp với Supabase!

---

## 🌐 3. Hướng dẫn Deploy lên Vercel

1. Đẩy mã nguồn dự án lên GitHub (nhớ kiểm tra file `.env` đã nằm trong `.gitignore`).
2. Đăng nhập [vercel.com](https://vercel.com) → **Add New → Project** → chọn repository của bạn.
3. Trong mục **Environment Variables**, thêm 2 biến:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Nhấn **Deploy**.
   - Dự án đã có sẵn file `vercel.json` cấu hình SPA rewrite nên các đường dẫn `/admin`, `/leaderboard`, `/play`, `/result` hoạt động mượt mà khi tải lại trang.

---

## 📘 4. Hướng dẫn dành cho Quản trị viên (Không cần sửa code)

Sau khi website đã chạy, Ban Tổ Chức thực hiện mọi thao tác ngay trên trình duyệt tại đường dẫn **`/admin`**:

### Thay đổi 3 câu hỏi mẫu & thêm câu hỏi chính thức
1. Mở `<link-website>/admin` và đăng nhập bằng tài khoản admin.
2. Tại tab **Câu hỏi**:
   - Bấm **Sửa** ở từng câu mẫu để thay hình ảnh thật và đáp án chính thức, hoặc bấm biểu tượng thùng rác để xóa câu mẫu.
   - Bấm **Thêm câu hỏi mới** để tạo thêm câu đố:
     - Nhấn **Tải ảnh từ máy tính** (PNG, JPG, WebP, GIF, SVG — tối đa 5MB).
     - Nhập **Đáp án đúng chính thức** (ví dụ: `Hoa hướng dương`).
     - Thêm **Các cách viết đáp án khác được chấp nhận** nếu có nhiều cách gọi tương đương (gõ rồi nhấn `Enter`).
     - *(Không bắt buộc)* Nhập **Gợi ý ngắn** (ví dụ: `3 tiếng`).
   - Dùng mũi tên **Lên / Xuống** để sắp xếp thứ tự câu hỏi theo ý muốn.

### Điều khiển bài Quiz trong ngày Kick Off
- **Bật/Tắt cổng chơi**: Nhấn nút **Quiz đang MỞ / ĐÓNG** ngay góc trên cùng của trang Quản trị, hoặc chỉnh chi tiết ở tab **Cài đặt Quiz**.
- **Bật Mã thành viên**: Vào tab **Cài đặt Quiz** → bật **Bật ô nhập Mã thành viên** (và tích thêm **Bắt buộc nhập** nếu cần) → nhấn **Lưu cài đặt**.
- **Chấm không phân biệt dấu tiếng Việt**: Mặc định đang bật để người chơi gõ điện thoại nhanh không bị mất điểm oan; quản trị viên có thể tắt nếu muốn yêu cầu gõ đúng dấu tuyệt đối.
- **Xem kết quả & Xuất Excel**: Vào tab **Người tham gia** → bấm **Xuất CSV (UTF-8)** hoặc **Xuất Excel (`.xls`)** để tải toàn bộ bảng điểm và thời gian hoàn thành.
- **Dọn dữ liệu test trước giờ G**: Trong tab **Người tham gia**, bấm biểu tượng thùng rác cạnh các lượt chơi thử để làm sạch bảng xếp hạng trước khi mở link chính thức.

---

## 📁 Cấu trúc thư mục

```text
├── public/
│   ├── ce-favicon.svg             # Icon mascot sư tử Cê
│   └── placeholders/              # 3 ảnh minh họa placeholder cho câu mẫu
│       ├── sample-1.svg
│       ├── sample-2.svg
│       └── sample-3.svg
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql # Bảng, RLS, chống trùng lặp & RPC chấm điểm
│       ├── 002_storage_policies.sql
│       └── 003_seed_sample_questions.sql
├── src/
│   ├── components/
│   │   ├── CeMascot.tsx           # Mascot sư tử Cê đa biểu cảm
│   │   ├── Layout.tsx             # Header, Footer responsive
│   │   └── admin/                 # Modal thêm/sửa câu hỏi & xem chi tiết bài làm
│   ├── context/
│   │   └── QuizSessionContext.tsx # Lưu trạng thái bài làm & khôi phục khi F5
│   ├── lib/supabase.ts            # Khởi tạo Supabase client
│   ├── pages/
│   │   ├── HomePage.tsx           # Trang chủ & form bắt đầu
│   │   ├── QuizPage.tsx           # Màn hình làm bài & xác nhận nộp bài
│   │   ├── ResultPage.tsx         # Kết quả & lời chúc từ Cê
│   │   ├── LeaderboardPage.tsx    # Bảng xếp hạng công khai
│   │   └── AdminPage.tsx          # Trang quản trị đầy đủ
│   ├── services/quizService.ts    # Tầng giao tiếp Supabase RPC & Demo fallback
│   ├── types/quiz.ts
│   └── utils/format.ts            # Định dạng thời gian, xuất CSV/Excel
├── .env.example
└── vercel.json
```
