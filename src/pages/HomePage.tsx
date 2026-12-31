import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Image as ImageIcon,
  Sparkles,
  Trophy,
  User,
  Hash,
  AlertCircle,
  CheckCircle2,
  Lock,
  RotateCcw,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { CeMascot } from '../components/CeMascot';
import {
  getClientAttemptStatus,
  getQuizPublicState,
  startQuizAttempt,
} from '../services/quizService';
import { useQuizSession } from '../context/QuizSessionContext';
import type { QuizPublicState } from '../types/quiz';
import { isSupabaseConfigured } from '../lib/supabase';
import { formatDurationVietnamese, resetDemoClientToken } from '../utils/format';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { activeSession, lastResult, setActiveSession, setLastResult, clearActiveSession } =
    useQuizSession();

  const [publicState, setPublicState] = useState<QuizPublicState | null>(null);
  const [loading, setLoading] = useState(true);
  const [playerName, setPlayerName] = useState('');
  const [memberCode, setMemberCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const syncState = async () => {
      try {
        const [state, attemptStatus] = await Promise.all([
          getQuizPublicState(),
          getClientAttemptStatus(),
        ]);
        if (!mounted) return;
        setPublicState(state);

        if (attemptStatus.status === 'none') {
          // Admin deleted this player's attempt (or player hasn't played yet) -> reset to start fresh
          clearActiveSession();
          setLastResult(null);
        } else if (attemptStatus.status === 'submitted') {
          clearActiveSession();
          setLastResult(attemptStatus.result);
        }
      } catch (err) {
        if (mounted) setErrorMsg(err instanceof Error ? err.message : 'Không thể tải dữ liệu.');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void syncState();

    const handleFocus = () => {
      void syncState();
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      mounted = false;
      window.removeEventListener('focus', handleFocus);
    };
  }, [clearActiveSession, setLastResult]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = playerName.trim();
    if (!activeSession && trimmedName.length < 2) {
      setErrorMsg('Vui lòng nhập họ tên hoặc nickname (tối thiểu 2 ký tự).');
      return;
    }

    if (
      !activeSession &&
      publicState?.enable_member_code &&
      publicState?.require_member_code &&
      !memberCode.trim()
    ) {
      setErrorMsg('Vui lòng nhập mã thành viên để tiếp tục.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await startQuizAttempt(
        trimmedName || activeSession?.attempt.player_name || '',
        memberCode.trim()
      );

      if (response.state === 'already_submitted') {
        clearActiveSession();
        setLastResult({
          attempt_id: response.attempt.attempt_id ?? response.attempt.id ?? '',
          attempt_secret: response.attempt.attempt_secret,
          player_name: response.attempt.player_name,
          score: response.attempt.score,
          total_questions: response.attempt.total_questions,
          started_at: response.attempt.started_at,
          submitted_at: response.attempt.submitted_at,
          duration_ms: response.attempt.duration_ms,
          rank: response.attempt.rank,
          already_submitted: true,
        });
        navigate('/result');
        return;
      }

      // Merge any local drafts with server drafts when resuming
      const mergedAnswers = {
        ...(activeSession?.attempt.id === response.attempt.id ? activeSession.answers : {}),
        ...(response.draft_answers || {}),
      };

      setActiveSession({
        attempt: response.attempt,
        questions: response.questions,
        answers: mergedAnswers,
        currentIndex:
          activeSession?.attempt.id === response.attempt.id ? activeSession.currentIndex : 0,
        questionTimeLimitSec: publicState?.question_time_limit_seconds ?? 0,
        questionRemainingSec:
          activeSession?.attempt.id === response.attempt.id
            ? activeSession.questionRemainingSec
            : {},
      });
      navigate('/play');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể bắt đầu thử thách.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoResetPlayer = () => {
    resetDemoClientToken();
    clearActiveSession();
    setLastResult(null);
    setPlayerName('');
    setMemberCode('');
    setErrorMsg(null);
  };

  return (
    <Layout>
      {loading ? (
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
          <CeMascot mood="cheer" size="md" />
          <p className="text-sm font-medium text-slate-500">Cê đang chuẩn bị câu đố...</p>
        </div>
      ) : (
        <div className="space-y-8 animate-ce-fade-up">
          {/* Hero Section */}
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#037EF3] via-[#0A84FF] to-[#0263C7] text-white p-6 sm:p-10 shadow-xl shadow-blue-500/15">
            {/* Decorative soft blobs */}
            <div className="pointer-events-none absolute -top-16 -right-16 w-64 h-64 rounded-full bg-[#FFC845]/20 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-16 w-60 h-60 rounded-full bg-white/10 blur-2xl" />

            <div className="relative grid grid-cols-1 md:grid-cols-[1fr_auto] items-center gap-6 sm:gap-8">
              <div className="space-y-4 text-center md:text-left">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 text-xs sm:text-sm font-bold tracking-wide text-[#FFE066] whitespace-nowrap">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{publicState?.subtitle || 'KICK OFF CHẶNG 2 • AIESEC'}</span>
                </div>

                <h1 className="font-display text-2xl sm:text-4xl lg:text-[40px] font-extrabold leading-snug tracking-tight text-balance">
                  {publicState?.title || 'ĐUỔI HÌNH BẮT CHỮ – ĐỐ EM BẮT ĐƯỢC CÊ?'}
                </h1>

                {/* Cê's greeting speech bubble */}
                <div className="relative bg-white/95 text-slate-800 rounded-2xl p-4 sm:p-5 shadow-md max-w-xl mx-auto md:mx-0">
                  <div className="flex items-start gap-3 text-left">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#FFC845] text-[#025BB5] font-bold text-xs shrink-0 mt-0.5">
                      Cê
                    </span>
                    <p className="text-sm sm:text-base leading-relaxed font-medium text-slate-700">
                      “{publicState?.greeting ||
                        'Xin chào, mình là Cê! Cùng thử tài tinh mắt đoán chữ qua các bức hình bí ẩn và ghi tên mình lên bảng vàng nhé!'}”
                    </p>
                  </div>
                </div>

                {publicState && publicState.question_count > 0 && (
                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-1 text-xs sm:text-sm font-semibold text-blue-50">
                    <span className="inline-flex items-center gap-1.5 bg-white/15 px-3 py-1 rounded-full whitespace-nowrap">
                      <ImageIcon className="w-4 h-4 text-[#FFE066] shrink-0" />
                      {publicState.question_count} câu đố hình ảnh
                    </span>
                    <span className="inline-flex items-center gap-1.5 bg-white/15 px-3 py-1 rounded-full whitespace-nowrap">
                      <Clock className="w-4 h-4 text-[#FFE066] shrink-0" />
                      {publicState.question_time_limit_seconds > 0
                        ? `Tối đa ${formatDurationVietnamese(
                            publicState.question_time_limit_seconds * 1000
                          )} / câu`
                        : 'Tính giờ tự động'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 bg-white/15 px-3 py-1 rounded-full whitespace-nowrap">
                      <Trophy className="w-4 h-4 text-[#FFE066] shrink-0" />
                      1 điểm / câu đúng
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col items-center justify-center shrink-0">
                <CeMascot
                  mood={publicState?.is_quiz_open ? 'wave' : 'sleepy'}
                  size="lg"
                />
                <span className="mt-2 px-3 py-1 rounded-full bg-[#FFC845] text-[#025BB5] text-xs font-extrabold shadow-sm whitespace-nowrap">
                  Mascot Sư Tử Cê 🦁
                </span>
              </div>
            </div>
          </section>

          {/* Main Grid: Registration Card + How To Play */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left / Primary: Start Quiz Form */}
            <div className="lg:col-span-7 bg-white rounded-3xl border border-blue-100 shadow-lg shadow-blue-900/5 p-6 sm:p-8">
              {!publicState?.is_quiz_open ? (
                <div className="text-center py-6 space-y-4">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center">
                    <Lock className="w-7 h-7" />
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                    Thử thách tạm thời đang đóng
                  </h2>
                  <p className="text-slate-600 max-w-md mx-auto leading-relaxed">
                    {publicState?.closed_message ||
                      'Cổng thử thách hiện đang tạm đóng. Hẹn gặp bạn khi Ban Tổ Chức mở lại nhé!'}
                  </p>
                  {publicState?.show_public_leaderboard && (
                    <Link
                      to="/leaderboard"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#037EF3] hover:bg-[#0263C7] text-white font-bold text-sm transition-colors shadow-sm"
                    >
                      <Trophy className="w-4 h-4" />
                      Xem bảng xếp hạng
                    </Link>
                  )}
                </div>
              ) : lastResult && !activeSession ? (
                <div className="space-y-5 text-center py-4">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                      Bạn đã hoàn thành thử thách!
                    </h2>
                    <p className="text-slate-600 text-sm sm:text-base">
                      <strong>{lastResult.player_name}</strong> đạt{' '}
                      <span className="text-[#037EF3] font-bold">
                        {lastResult.score}/{lastResult.total_questions} điểm
                      </span>
                      . Mỗi người chơi chỉ được nộp bài 1 lần để đảm bảo công bằng nhé!
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <Link
                      to="/result"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#037EF3] hover:bg-[#0263C7] text-white font-bold text-sm transition-colors shadow-sm"
                    >
                      Xem lại kết quả
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    {publicState.show_public_leaderboard && (
                      <Link
                        to="/leaderboard"
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#FFF6D6] hover:bg-[#FFE999] text-[#8A5A00] font-bold text-sm transition-colors"
                      >
                        <Trophy className="w-4 h-4" />
                        Bảng xếp hạng
                      </Link>
                    )}
                  </div>
                  {!isSupabaseConfigured && (
                    <div className="pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={handleDemoResetPlayer}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#037EF3] transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Chơi thử với người chơi mới (chỉ có trong chế độ Demo)
                      </button>
                    </div>
                  )}
                </div>
              ) : activeSession ? (
                <div className="space-y-5">
                  <div className="flex items-center gap-3 p-4 rounded-2xl bg-blue-50 border border-blue-100">
                    <Clock className="w-6 h-6 text-[#037EF3] shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">
                        Bạn đang có bài làm chưa nộp
                      </div>
                      <p className="text-sm text-slate-600">
                        Người chơi: <strong>{activeSession.attempt.player_name}</strong> • Đáp án
                        tạm thời của bạn đã được lưu tự động.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/play')}
                    className="w-full py-4 px-6 rounded-2xl bg-[#FFC845] hover:bg-[#F5BA2E] text-[#024A94] font-extrabold text-base sm:text-lg shadow-md shadow-amber-400/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    TIẾP TỤC LÀM BÀI
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                <form onSubmit={handleStart} className="space-y-5">
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                      Sẵn sàng bắt chữ chưa?
                    </h2>
                    <p className="text-sm text-slate-500 mt-1">
                      Nhập thông tin của bạn để Cê ghi nhận kết quả và xếp hạng nhé.
                    </p>
                  </div>

                  {errorMsg && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
                      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor="player_name"
                        className="block text-sm font-bold text-slate-700 mb-1.5"
                      >
                        Họ tên hoặc Nickname <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="player_name"
                          type="text"
                          required
                          maxLength={80}
                          value={playerName}
                          onChange={(e) => setPlayerName(e.target.value)}
                          placeholder="Ví dụ: Minh Anh - OGX"
                          className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#037EF3] focus:ring-4 focus:ring-blue-100 outline-none text-slate-900 font-medium transition-all"
                        />
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5">
                        Tên này sẽ hiển thị trên bảng xếp hạng. Nên thêm biệt danh hoặc team nếu sợ
                        trùng tên!
                      </p>
                    </div>

                    {publicState.enable_member_code && (
                      <div>
                        <label
                          htmlFor="member_code"
                          className="block text-sm font-bold text-slate-700 mb-1.5"
                        >
                          Mã thành viên{' '}
                          {publicState.require_member_code ? (
                            <span className="text-red-500">*</span>
                          ) : (
                            <span className="text-slate-400 font-normal">(Không bắt buộc)</span>
                          )}
                        </label>
                        <div className="relative">
                          <Hash className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="member_code"
                            type="text"
                            required={publicState.require_member_code}
                            maxLength={40}
                            value={memberCode}
                            onChange={(e) => setMemberCode(e.target.value)}
                            placeholder="Ví dụ: AIESEC2026-01"
                            className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#037EF3] focus:ring-4 focus:ring-blue-100 outline-none text-slate-900 font-medium transition-all uppercase"
                          />
                        </div>
                        <p className="text-xs text-slate-400 mt-1.5">
                          Mã thành viên chỉ dùng để Ban Tổ Chức đối chiếu, không công khai trên bảng
                          xếp hạng.
                        </p>
                      </div>
                    )}
                  </div>

                  {publicState.question_count === 0 && (
                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm font-medium">
                      Hiện chưa có câu hỏi nào được thêm. Nếu bạn là Ban Tổ Chức, hãy vào mục{' '}
                      <Link to="/admin" className="underline font-bold text-[#037EF3]">
                        Quản trị (/admin)
                      </Link>{' '}
                      để tải hình câu đố của bạn lên nhé!
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || publicState.question_count === 0}
                    className="w-full py-4 px-6 rounded-2xl bg-[#FFC845] hover:bg-[#F5BA2E] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-[#024A94] font-extrabold text-base sm:text-lg shadow-lg shadow-amber-400/25 transition-all flex items-center justify-center gap-2 touch-manipulation cursor-pointer"
                  >
                    {submitting ? (
                      <span>Đang khởi tạo thử thách...</span>
                    ) : (
                      <>
                        <span>BẮT ĐẦU THỬ THÁCH</span>
                        <ArrowRight className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>

            {/* Right: How To Play Guide */}
            <div className="lg:col-span-5 bg-white rounded-3xl border border-blue-100 shadow-sm p-6 sm:p-7 space-y-5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-blue-50 text-[#037EF3] font-bold">
                  💡
                </span>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Hướng dẫn cách chơi
                </h3>
              </div>

              <ol className="space-y-4 text-sm text-slate-600">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#037EF3] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Quan sát kỹ <strong>hình ảnh câu đố</strong> ở từng câu và gõ đáp án (tiếng
                    Việt hoặc tiếng Anh) vào ô trả lời.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#037EF3] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Bạn có thể <strong>quay lại câu trước</strong> để sửa đáp án bất cứ lúc nào. Câu
                    trả lời được <strong>tự động lưu</strong> khi chuyển câu.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#037EF3] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Mỗi câu đúng được <strong>1 điểm</strong>. Khi bằng điểm, người có{' '}
                    <strong>thời gian hoàn thành ngắn hơn</strong> sẽ xếp trên!
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#FFC845] text-[#024A94] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                    !
                  </span>
                  <span>
                    Mỗi người chơi chỉ được <strong>nộp bài 1 lần duy nhất</strong>, nhớ kiểm tra kỹ
                    trước khi bấm “NỘP BÀI” nha!
                  </span>
                </li>
              </ol>

              {publicState?.show_public_leaderboard && (
                <div className="pt-2 border-t border-slate-100">
                  <Link
                    to="/leaderboard"
                    className="w-full py-2.5 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#037EF3] font-bold text-sm transition-colors flex items-center justify-center gap-2"
                  >
                    <Trophy className="w-4 h-4" />
                    Xem Bảng Xếp Hạng hiện tại
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};
