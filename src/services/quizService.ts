import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  AdminAttemptDetail,
  AdminParticipant,
  AdminQuestion,
  AttemptReviewItem,
  ExplanationImageItem,
  LeaderboardEntry,
  PublicQuestion,
  QuizPublicState,
  QuizResult,
  QuizSettings,
  StartAttemptResponse,
} from '../types/quiz';
import {
  computeWordLengths,
  getOrCreateClientToken,
  normalizeVietnameseText,
} from '../utils/format';

// ----------------------------------------------------------------------------
// Local Demo Fallback Store (ONLY used when VITE_SUPABASE_URL is not configured)
// When Supabase IS configured, zero answers exist in browser code — all grading
// and anti-cheat logic executes strictly in PostgreSQL SECURITY DEFINER RPCs.
// ----------------------------------------------------------------------------

interface DemoAttemptRecord {
  id: string;
  attempt_secret: string;
  client_token: string;
  player_name: string;
  player_name_normalized: string;
  member_code: string | null;
  member_code_normalized: string | null;
  status: 'in_progress' | 'submitted';
  score: number;
  total_questions: number;
  started_at: string;
  submitted_at: string | null;
  duration_ms: number | null;
  answers: Record<string, { answer_text: string; is_correct: boolean | null }>;
}

interface DemoDb {
  settings: QuizSettings;
  questions: AdminQuestion[];
  attempts: DemoAttemptRecord[];
}

const DEMO_DB_KEY = 'ce_quiz_demo_db_v1';
const DEMO_ADMIN_SESSION_KEY = 'ce_quiz_demo_admin_v1';

function createInitialDemoDb(): DemoDb {
  const now = new Date().toISOString();
  return {
    settings: {
      title: 'ĐUỔI HÌNH BẮT CHỮ – ĐỐ EM BẮT ĐƯỢC CÊ?',
      subtitle: 'KICK OFF CHẶNG 2 • AIESEC',
      greeting:
        'Xin chào, mình là Cê! Cùng thử tài tinh mắt đoán chữ qua các bức hình bí ẩn và ghi tên mình lên bảng vàng nhé!',
      closed_message:
        'Cổng thử thách hiện đang tạm đóng. Hẹn gặp bạn khi Ban Tổ Chức mở lại nhé!',
      is_quiz_open: true,
      enable_member_code: false,
      require_member_code: false,
      ignore_diacritics: true,
      show_public_leaderboard: true,
      show_answers_after_submit: true,
      question_time_limit_seconds: 0,
      result_win_title: 'Đỉnh nóc kịch trần! Em đã bắt trọn Cê rồi!',
      result_win_message:
        'Cê phục sát đất luôn đó! Phản xạ quá nhanh và tinh mắt hết nấc — mau kiểm tra vị trí của mình trên bảng vàng nhé!',
      result_mid_title: 'Quá xịn luôn! Suýt nữa là bắt trọn Cê rồi!',
      result_mid_message:
        'Một màn thể hiện cực kỳ ấn tượng ở Kick Off Chặng 2! Cê gửi ngàn trái tim cổ vũ tinh thần chiến hết mình của bạn nha!',
      result_lose_title: 'Haha, lần này Cê chạy hơi nhanh rồi!',
      result_lose_message:
        'Đừng buồn nhé, quan trọng là vui hết mình cùng Kick Off Chặng 2! Xem ngay đáp án và lời giải thích của Cê bên dưới nha!',
      question_count: 0,
      updated_at: now,
    },
    questions: [],
    attempts: [],
  };
}

function readDemoDb(): DemoDb {
  try {
    const raw = localStorage.getItem(DEMO_DB_KEY);
    if (!raw) {
      const initial = createInitialDemoDb();
      localStorage.setItem(DEMO_DB_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as DemoDb;
  } catch {
    return createInitialDemoDb();
  }
}

function writeDemoDb(db: DemoDb): void {
  try {
    localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db));
  } catch {
    throw new Error(
      'Bộ nhớ tạm trình duyệt (chế độ Demo) đã đầy do quá nhiều ảnh lớn. Hãy kết nối Supabase Storage để lưu ảnh không giới hạn!'
    );
  }
}

async function compressImageForDemo(file: File): Promise<string> {
  // Keep SVG files directly as Data URL
  if (file.type === 'image/svg+xml') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh.'));
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1100;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Không thể xử lý hình ảnh.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.8);
        URL.revokeObjectURL(objectUrl);
        resolve(compressed);
      } catch {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Không thể nén hình ảnh cho chế độ Demo.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Tệp hình ảnh bị lỗi hoặc không đọc được.'));
    };
    img.src = objectUrl;
  });
}

function randomUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function sortSubmittedAttempts(attempts: DemoAttemptRecord[]): DemoAttemptRecord[] {
  return attempts
    .filter((a) => a.status === 'submitted')
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const durA = a.duration_ms ?? Number.MAX_SAFE_INTEGER;
      const durB = b.duration_ms ?? Number.MAX_SAFE_INTEGER;
      if (durA !== durB) return durA - durB;
      return (a.submitted_at ?? '').localeCompare(b.submitted_at ?? '');
    });
}

function formatRpcError(err: unknown): Error {
  if (err && typeof err === 'object' && 'message' in err) {
    return new Error(String((err as { message: unknown }).message));
  }
  return new Error('Đã có lỗi xảy ra. Vui lòng thử lại.');
}

// ----------------------------------------------------------------------------
// Public Player API
// ----------------------------------------------------------------------------

export type ClientAttemptStatus =
  | { status: 'none' }
  | { status: 'in_progress'; attempt_id: string }
  | { status: 'submitted'; result: QuizResult };

export async function getClientAttemptStatus(): Promise<ClientAttemptStatus> {
  const clientToken = getOrCreateClientToken();

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('get_client_attempt_status', {
      p_client_token: clientToken,
    });
    if (error) throw formatRpcError(error);
    return data as ClientAttemptStatus;
  }

  const db = readDemoDb();
  const existing = db.attempts.find((a) => a.client_token === clientToken);
  if (!existing) {
    return { status: 'none' };
  }
  if (existing.status === 'submitted') {
    const ranked = sortSubmittedAttempts(db.attempts);
    const rank = ranked.findIndex((r) => r.id === existing.id) + 1;
    return {
      status: 'submitted',
      result: {
        attempt_id: existing.id,
        attempt_secret: existing.attempt_secret,
        player_name: existing.player_name,
        score: existing.score,
        total_questions: existing.total_questions,
        started_at: existing.started_at,
        submitted_at: existing.submitted_at ?? existing.started_at,
        duration_ms: existing.duration_ms ?? 0,
        rank: rank > 0 ? rank : null,
        already_submitted: true,
      },
    };
  }
  return { status: 'in_progress', attempt_id: existing.id };
}

export async function getQuizPublicState(): Promise<QuizPublicState> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('get_quiz_public_state');
    if (error) throw formatRpcError(error);
    return data as QuizPublicState;
  }

  const db = readDemoDb();
  const activeCount = db.questions.filter((q) => q.is_active).length;
  return {
    title: db.settings.title,
    subtitle: db.settings.subtitle,
    greeting: db.settings.greeting,
    closed_message: db.settings.closed_message,
    is_quiz_open: db.settings.is_quiz_open,
    enable_member_code: db.settings.enable_member_code,
    require_member_code: db.settings.require_member_code,
    show_public_leaderboard: db.settings.show_public_leaderboard,
    show_answers_after_submit: db.settings.show_answers_after_submit ?? true,
    question_time_limit_seconds: db.settings.question_time_limit_seconds ?? 0,
    result_win_title: db.settings.result_win_title,
    result_win_message: db.settings.result_win_message,
    result_mid_title: db.settings.result_mid_title,
    result_mid_message: db.settings.result_mid_message,
    result_lose_title: db.settings.result_lose_title,
    result_lose_message: db.settings.result_lose_message,
    question_count: activeCount,
  };
}

export async function startQuizAttempt(
  playerName: string,
  memberCode?: string
): Promise<StartAttemptResponse> {
  const clientToken = getOrCreateClientToken();

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('start_quiz_attempt', {
      p_player_name: playerName,
      p_member_code: memberCode?.trim() || null,
      p_client_token: clientToken,
    });
    if (error) throw formatRpcError(error);
    return data as StartAttemptResponse;
  }

  // Demo mode simulation
  const db = readDemoDb();
  const activeQuestions: PublicQuestion[] = db.questions
    .filter((q) => q.is_active)
    .sort((a, b) => a.order_index - b.order_index)
    .map((q) => ({
      id: q.id,
      order_index: q.order_index,
      image_url: q.image_url,
      prompt_hint: q.prompt_hint,
      word_lengths: computeWordLengths(q.correct_answer),
    }));

  const existingByToken = db.attempts.find((a) => a.client_token === clientToken);
  if (existingByToken) {
    if (existingByToken.status === 'submitted') {
      const ranked = sortSubmittedAttempts(db.attempts);
      const rank = ranked.findIndex((r) => r.id === existingByToken.id) + 1;
      return {
        state: 'already_submitted',
        attempt: {
          attempt_id: existingByToken.id,
          id: existingByToken.id,
          attempt_secret: existingByToken.attempt_secret,
          player_name: existingByToken.player_name,
          score: existingByToken.score,
          total_questions: existingByToken.total_questions,
          started_at: existingByToken.started_at,
          submitted_at: existingByToken.submitted_at ?? existingByToken.started_at,
          duration_ms: existingByToken.duration_ms ?? 0,
          rank: rank > 0 ? rank : null,
        },
      };
    }

    if (!db.settings.is_quiz_open) {
      throw new Error(db.settings.closed_message);
    }

    const drafts: Record<string, string> = {};
    Object.entries(existingByToken.answers).forEach(([qId, val]) => {
      drafts[qId] = val.answer_text;
    });

    return {
      state: 'resumed',
      attempt: {
        id: existingByToken.id,
        attempt_secret: existingByToken.attempt_secret,
        player_name: existingByToken.player_name,
        member_code: existingByToken.member_code,
        started_at: existingByToken.started_at,
        total_questions: activeQuestions.length,
      },
      questions: activeQuestions,
      draft_answers: drafts,
    };
  }

  if (!db.settings.is_quiz_open) {
    throw new Error(db.settings.closed_message);
  }

  const cleanName = playerName.replace(/\s+/g, ' ').trim();
  if (cleanName.length < 2 || cleanName.length > 80) {
    throw new Error('Vui lòng nhập họ tên hoặc nickname (từ 2 đến 80 ký tự).');
  }
  const normName = normalizeVietnameseText(cleanName, true);

  let cleanCode: string | null = null;
  let normCode: string | null = null;
  if (db.settings.enable_member_code) {
    cleanCode = memberCode?.replace(/\s+/g, '').trim() || null;
    if (db.settings.require_member_code && !cleanCode) {
      throw new Error('Vui lòng nhập mã thành viên trước khi bắt đầu.');
    }
    normCode = cleanCode ? cleanCode.toUpperCase() : null;
  }

  if (normCode) {
    const dupCode = db.attempts.find((a) => a.member_code_normalized === normCode);
    if (dupCode) {
      throw new Error('Mã thành viên này đã tham gia thử thách. Mỗi người chỉ được nộp 1 lần.');
    }
  }

  const dupName = db.attempts.find(
    (a) =>
      a.status === 'submitted' &&
      a.player_name_normalized === normName &&
      (a.member_code_normalized ?? '') === (normCode ?? '')
  );
  if (dupName) {
    throw new Error(
      `Tên "${cleanName}" đã hoàn thành bài chơi. Nếu bạn trùng tên, hãy thêm biệt danh nhé!`
    );
  }

  if (activeQuestions.length === 0) {
    throw new Error('Hiện chưa có câu hỏi nào được mở. Vui lòng quay lại sau nhé!');
  }

  const newAttempt: DemoAttemptRecord = {
    id: randomUuid(),
    attempt_secret: randomUuid(),
    client_token: clientToken,
    player_name: cleanName,
    player_name_normalized: normName,
    member_code: cleanCode,
    member_code_normalized: normCode,
    status: 'in_progress',
    score: 0,
    total_questions: activeQuestions.length,
    started_at: new Date().toISOString(),
    submitted_at: null,
    duration_ms: null,
    answers: {},
  };

  db.attempts.push(newAttempt);
  writeDemoDb(db);

  return {
    state: 'started',
    attempt: {
      id: newAttempt.id,
      attempt_secret: newAttempt.attempt_secret,
      player_name: newAttempt.player_name,
      member_code: newAttempt.member_code,
      started_at: newAttempt.started_at,
      total_questions: activeQuestions.length,
    },
    questions: activeQuestions,
    draft_answers: {},
  };
}

export async function saveDraftAnswer(
  attemptId: string,
  attemptSecret: string,
  questionId: string,
  answerText: string
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.rpc('save_draft_answer', {
      p_attempt_id: attemptId,
      p_attempt_secret: attemptSecret,
      p_question_id: questionId,
      p_answer_text: answerText,
    });
    if (error) throw formatRpcError(error);
    return;
  }

  const db = readDemoDb();
  const attempt = db.attempts.find(
    (a) => a.id === attemptId && a.attempt_secret === attemptSecret
  );
  if (!attempt || attempt.status !== 'in_progress') return;
  attempt.answers[questionId] = {
    answer_text: answerText.trim().slice(0, 200),
    is_correct: null,
  };
  writeDemoDb(db);
}

export async function submitQuizAttempt(
  attemptId: string,
  attemptSecret: string,
  answers: Record<string, string>
): Promise<QuizResult> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('submit_quiz_attempt', {
      p_attempt_id: attemptId,
      p_attempt_secret: attemptSecret,
      p_answers: answers,
    });
    if (error) throw formatRpcError(error);
    return data as QuizResult;
  }

  const db = readDemoDb();
  const attempt = db.attempts.find(
    (a) => a.id === attemptId && a.attempt_secret === attemptSecret
  );
  if (!attempt) {
    throw new Error('Phiên làm bài không hợp lệ.');
  }

  if (attempt.status === 'submitted') {
    const ranked = sortSubmittedAttempts(db.attempts);
    const rank = ranked.findIndex((r) => r.id === attempt.id) + 1;
    return {
      already_submitted: true,
      attempt_id: attempt.id,
      player_name: attempt.player_name,
      score: attempt.score,
      total_questions: attempt.total_questions,
      started_at: attempt.started_at,
      submitted_at: attempt.submitted_at ?? attempt.started_at,
      duration_ms: attempt.duration_ms ?? 0,
      rank: rank > 0 ? rank : null,
    };
  }

  const activeQuestions = db.questions
    .filter((q) => q.is_active)
    .sort((a, b) => a.order_index - b.order_index);

  let score = 0;
  const strip = db.settings.ignore_diacritics;

  activeQuestions.forEach((q) => {
    const raw = (answers[q.id] ?? attempt.answers[q.id]?.answer_text ?? '').trim().slice(0, 200);
    const normPlayer = normalizeVietnameseText(raw, strip);
    const candidates = [q.correct_answer, ...(q.accepted_answers || [])]
      .map((c) => normalizeVietnameseText(c, strip))
      .filter(Boolean);
    const isCorrect = Boolean(normPlayer && candidates.includes(normPlayer));
    if (isCorrect) score += 1;
    attempt.answers[q.id] = { answer_text: raw, is_correct: isCorrect };
  });

  const submittedAt = new Date().toISOString();
  const durationMs = Math.max(
    0,
    new Date(submittedAt).getTime() - new Date(attempt.started_at).getTime()
  );

  attempt.status = 'submitted';
  attempt.score = score;
  attempt.total_questions = activeQuestions.length;
  attempt.submitted_at = submittedAt;
  attempt.duration_ms = durationMs;

  writeDemoDb(db);

  const ranked = sortSubmittedAttempts(db.attempts);
  const rank = ranked.findIndex((r) => r.id === attempt.id) + 1;

  return {
    already_submitted: false,
    attempt_id: attempt.id,
    attempt_secret: attempt.attempt_secret,
    player_name: attempt.player_name,
    score: attempt.score,
    total_questions: attempt.total_questions,
    started_at: attempt.started_at,
    submitted_at: submittedAt,
    duration_ms: durationMs,
    rank: rank > 0 ? rank : null,
  };
}

export async function getAttemptReview(
  attemptId: string,
  attemptSecret: string
): Promise<AttemptReviewItem[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('get_attempt_review', {
      p_attempt_id: attemptId,
      p_attempt_secret: attemptSecret,
    });
    if (error) throw formatRpcError(error);
    return (data ?? []) as AttemptReviewItem[];
  }

  const db = readDemoDb();
  if (db.settings.show_answers_after_submit === false) {
    return [];
  }
  const attempt = db.attempts.find(
    (a) => a.id === attemptId && a.attempt_secret === attemptSecret && a.status === 'submitted'
  );
  if (!attempt) return [];

  return [...db.questions]
    .filter((q) => q.is_active || Boolean(attempt.answers[q.id]))
    .sort((a, b) => a.order_index - b.order_index)
    .map((q) => {
      const ans = attempt.answers[q.id];
      return {
        question_id: q.id,
        order_index: q.order_index,
        image_url: q.image_url,
        player_answer: ans?.answer_text ?? '',
        correct_answer: q.correct_answer,
        explanation: q.explanation ?? '',
        explanation_image_url: q.explanation_image_url ?? '',
        explanation_images:
          q.explanation_images && q.explanation_images.length > 0
            ? q.explanation_images
            : q.explanation_image_url
            ? [{ url: q.explanation_image_url, caption: '' }]
            : [],
        is_correct: Boolean(ans?.is_correct),
      };
    });
}

export async function getPublicLeaderboard(limit = 100): Promise<LeaderboardEntry[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('get_public_leaderboard', {
      p_limit: limit,
    });
    if (error) throw formatRpcError(error);
    return (data ?? []) as LeaderboardEntry[];
  }

  const db = readDemoDb();
  if (!db.settings.show_public_leaderboard) {
    return [];
  }
  return sortSubmittedAttempts(db.attempts)
    .slice(0, limit)
    .map((a, idx) => ({
      rank: idx + 1,
      player_name: a.player_name,
      score: a.score,
      total_questions: a.total_questions,
      duration_ms: a.duration_ms,
      submitted_at: a.submitted_at ?? a.started_at,
    }));
}

// ----------------------------------------------------------------------------
// Admin Auth & Management API
// ----------------------------------------------------------------------------

export async function getAdminSession(): Promise<{ email: string } | null> {
  if (isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.user) return null;

    const { data: isAdmin, error } = await supabase.rpc('is_admin');
    if (error || !isAdmin) {
      return null;
    }
    return { email: session.user.email ?? 'admin' };
  }

  const demoEmail = localStorage.getItem(DEMO_ADMIN_SESSION_KEY);
  return demoEmail ? { email: demoEmail } : null;
}

export async function signInAdmin(email: string, password: string): Promise<{ email: string }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error('Email hoặc mật khẩu không đúng.');
    }
    const { data: isAdmin, error: roleError } = await supabase.rpc('is_admin');
    if (roleError || !isAdmin) {
      await supabase.auth.signOut();
      throw new Error(
        'Tài khoản này chưa được cấp quyền quản trị (chưa có trong bảng admin_users).'
      );
    }
    return { email: data.user.email ?? email };
  }

  // Demo mode quick sign-in
  const demoEmail = email.trim() || 'admin@demo.local';
  localStorage.setItem(DEMO_ADMIN_SESSION_KEY, demoEmail);
  return { email: demoEmail };
}

export async function signOutAdmin(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut();
    return;
  }
  localStorage.removeItem(DEMO_ADMIN_SESSION_KEY);
}

export async function adminGetSettings(): Promise<QuizSettings> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('quiz_settings')
      .select('*')
      .eq('id', 1)
      .single();
    if (error) throw formatRpcError(error);
    return data as QuizSettings;
  }

  return readDemoDb().settings;
}

export async function adminUpdateSettings(
  updates: Partial<QuizSettings>
): Promise<QuizSettings> {
  const safeQuestionTimeLimit = Math.max(
    0,
    Math.min(600, Math.round(Number(updates.question_time_limit_seconds ?? 0) || 0))
  );

  if (isSupabaseConfigured && supabase) {
    const payload = {
      title: updates.title,
      subtitle: updates.subtitle,
      greeting: updates.greeting,
      closed_message: updates.closed_message,
      is_quiz_open: updates.is_quiz_open,
      enable_member_code: updates.enable_member_code,
      require_member_code: updates.enable_member_code ? updates.require_member_code : false,
      ignore_diacritics: updates.ignore_diacritics,
      show_public_leaderboard: updates.show_public_leaderboard,
      show_answers_after_submit: updates.show_answers_after_submit ?? true,
      question_time_limit_seconds: safeQuestionTimeLimit,
      result_win_title: updates.result_win_title,
      result_win_message: updates.result_win_message,
      result_mid_title: updates.result_mid_title,
      result_mid_message: updates.result_mid_message,
      result_lose_title: updates.result_lose_title,
      result_lose_message: updates.result_lose_message,
    };
    const { data, error } = await supabase
      .from('quiz_settings')
      .update(payload)
      .eq('id', 1)
      .select('*')
      .single();
    if (error) throw formatRpcError(error);
    return data as QuizSettings;
  }

  const db = readDemoDb();
  db.settings = {
    ...db.settings,
    ...updates,
    question_time_limit_seconds: safeQuestionTimeLimit,
    require_member_code: updates.enable_member_code
      ? Boolean(updates.require_member_code ?? db.settings.require_member_code)
      : false,
    updated_at: new Date().toISOString(),
  };
  writeDemoDb(db);
  return db.settings;
}

export async function adminGetQuestions(): Promise<AdminQuestion[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('admin_get_questions');
    if (error) throw formatRpcError(error);
    return (data ?? []) as AdminQuestion[];
  }

  const db = readDemoDb();
  return [...db.questions].sort((a, b) => a.order_index - b.order_index);
}

export async function adminUploadQuestionImage(
  file: File,
  folder: 'puzzles' | 'explanations' = 'puzzles'
): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Chỉ hỗ trợ ảnh định dạng JPG, PNG, WebP, GIF hoặc SVG.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Dung lượng ảnh tối đa là 5MB.');
  }

  if (isSupabaseConfigured && supabase) {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const filePath = `${folder}/${Date.now()}-${randomUuid().slice(0, 8)}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from('question-images')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
      });
    if (uploadError) throw formatRpcError(uploadError);

    const { data } = supabase.storage.from('question-images').getPublicUrl(filePath);
    return data.publicUrl;
  }

  // Demo mode: compress to lightweight Data URL so localStorage can store many puzzle images reliably
  return compressImageForDemo(file);
}

export async function adminUpsertQuestion(input: {
  id?: string | null;
  image_url: string;
  prompt_hint: string;
  order_index: number;
  is_active: boolean;
  correct_answer: string;
  accepted_answers: string[];
  explanation?: string;
  explanation_image_url?: string;
  explanation_images?: ExplanationImageItem[];
}): Promise<string> {
  const cleanExplanationImages: ExplanationImageItem[] = (input.explanation_images ?? [])
    .map((item) => ({
      url: (item.url ?? '').trim(),
      caption: (item.caption ?? '').trim().slice(0, 200),
    }))
    .filter((item) => item.url.length > 0);

  if (cleanExplanationImages.length === 0 && input.explanation_image_url?.trim()) {
    cleanExplanationImages.push({
      url: input.explanation_image_url.trim(),
      caption: '',
    });
  }

  const firstExplUrl = cleanExplanationImages[0]?.url ?? '';

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('admin_upsert_question', {
      p_id: input.id ?? null,
      p_image_url: input.image_url,
      p_prompt_hint: input.prompt_hint,
      p_order_index: input.order_index,
      p_is_active: input.is_active,
      p_correct_answer: input.correct_answer,
      p_accepted_answers: input.accepted_answers,
      p_explanation: input.explanation ?? '',
      p_explanation_image_url: firstExplUrl,
      p_explanation_images: cleanExplanationImages,
    });
    if (error) throw formatRpcError(error);
    return String(data);
  }

  const db = readDemoDb();
  const now = new Date().toISOString();
  const cleanAccepted = Array.from(
    new Set(input.accepted_answers.map((s) => s.trim()).filter(Boolean))
  );
  const cleanExplanation = (input.explanation ?? '').trim().slice(0, 1000);

  if (input.id) {
    const idx = db.questions.findIndex((q) => q.id === input.id);
    if (idx === -1) throw new Error('Không tìm thấy câu hỏi.');
    db.questions[idx] = {
      ...db.questions[idx],
      image_url: input.image_url.trim(),
      prompt_hint: input.prompt_hint.trim(),
      order_index: input.order_index,
      is_active: input.is_active,
      correct_answer: input.correct_answer.trim(),
      accepted_answers: cleanAccepted,
      explanation: cleanExplanation,
      explanation_image_url: firstExplUrl,
      explanation_images: cleanExplanationImages,
      updated_at: now,
    };
    writeDemoDb(db);
    return input.id;
  }

  const newId = randomUuid();
  db.questions.push({
    id: newId,
    image_url: input.image_url.trim(),
    prompt_hint: input.prompt_hint.trim(),
    order_index: input.order_index,
    is_active: input.is_active,
    correct_answer: input.correct_answer.trim(),
    accepted_answers: cleanAccepted,
    explanation: cleanExplanation,
    explanation_image_url: firstExplUrl,
    explanation_images: cleanExplanationImages,
    created_at: now,
    updated_at: now,
  });
  writeDemoDb(db);
  return newId;
}

export async function adminDeleteQuestion(questionId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('questions').delete().eq('id', questionId);
    if (error) throw formatRpcError(error);
    return;
  }

  const db = readDemoDb();
  db.questions = db.questions.filter((q) => q.id !== questionId);
  db.questions.forEach((q, i) => {
    q.order_index = i + 1;
  });
  writeDemoDb(db);
}

export async function adminDeleteAllQuestions(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('questions')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) throw formatRpcError(error);
    return;
  }

  const db = readDemoDb();
  db.questions = [];
  writeDemoDb(db);
}

export async function adminReorderQuestions(orderedIds: string[]): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.rpc('admin_reorder_questions', {
      p_ordered_ids: orderedIds,
    });
    if (error) throw formatRpcError(error);
    return;
  }

  const db = readDemoDb();
  orderedIds.forEach((id, idx) => {
    const q = db.questions.find((item) => item.id === id);
    if (q) q.order_index = idx + 1;
  });
  db.questions.sort((a, b) => a.order_index - b.order_index);
  writeDemoDb(db);
}

export async function adminGetParticipants(): Promise<AdminParticipant[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('admin_get_participants');
    if (error) throw formatRpcError(error);
    return (data ?? []) as AdminParticipant[];
  }

  const db = readDemoDb();
  const submitted = sortSubmittedAttempts(db.attempts);
  const rankMap = new Map<string, number>();
  submitted.forEach((a, i) => rankMap.set(a.id, i + 1));

  return [...db.attempts]
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'submitted' ? -1 : 1;
      const rA = rankMap.get(a.id) ?? 999999;
      const rB = rankMap.get(b.id) ?? 999999;
      if (rA !== rB) return rA - rB;
      return b.started_at.localeCompare(a.started_at);
    })
    .map((a) => ({
      id: a.id,
      rank: rankMap.get(a.id) ?? null,
      player_name: a.player_name,
      member_code: a.member_code,
      status: a.status,
      score: a.score,
      total_questions: a.total_questions,
      started_at: a.started_at,
      submitted_at: a.submitted_at,
      duration_ms: a.duration_ms,
    }));
}

export async function adminGetAttemptDetails(
  attemptId: string
): Promise<AdminAttemptDetail[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('admin_get_attempt_details', {
      p_attempt_id: attemptId,
    });
    if (error) throw formatRpcError(error);
    return (data ?? []) as AdminAttemptDetail[];
  }

  const db = readDemoDb();
  const attempt = db.attempts.find((a) => a.id === attemptId);
  return [...db.questions]
    .sort((a, b) => a.order_index - b.order_index)
    .map((q) => {
      const ans = attempt?.answers[q.id];
      return {
        question_id: q.id,
        order_index: q.order_index,
        image_url: q.image_url,
        correct_answer: q.correct_answer,
        player_answer: ans?.answer_text ?? '',
        is_correct: Boolean(ans?.is_correct),
      };
    });
}

export async function adminDeleteAttempt(attemptId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('quiz_attempts').delete().eq('id', attemptId);
    if (error) throw formatRpcError(error);
    return;
  }

  const db = readDemoDb();
  db.attempts = db.attempts.filter((a) => a.id !== attemptId);
  writeDemoDb(db);
}
