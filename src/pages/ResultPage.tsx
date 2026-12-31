import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trophy, Clock, Award, Home, Sparkles } from 'lucide-react';
import { Layout } from '../components/Layout';
import { CeMascot } from '../components/CeMascot';
import { useQuizSession } from '../context/QuizSessionContext';
import { getClientAttemptStatus } from '../services/quizService';
import { formatDurationCompact, formatDurationVietnamese } from '../utils/format';

function getCeCongratsMessage(score: number, total: number): { headline: string; message: string } {
  const ratio = total > 0 ? score / total : 0;
  if (ratio >= 0.9) {
    return {
      headline: 'Đỉnh nóc kịch trần! Em đã bắt trọn Cê rồi!',
      message:
        'Cê phục sát đất luôn đó! Phản xạ quá nhanh và tinh mắt hết nấc — mau kiểm tra vị trí của mình trên bảng vàng nhé!',
    };
  }
  if (ratio >= 0.6) {
    return {
      headline: 'Quá xịn luôn! Suýt nữa là bắt trọn Cê rồi!',
      message:
        'Một màn thể hiện cực kỳ ấn tượng ở Kick Off Chặng 2! Cê gửi ngàn trái tim cổ vũ tinh thần chiến hết mình của bạn nha!',
    };
  }
  if (ratio >= 0.3) {
    return {
      headline: 'Cố gắng đáng khen lắm nè!',
      message:
        'Cê hơi lém lỉnh một chút nên vài hình hơi hack não đúng không? Cảm ơn bạn đã tham gia nhiệt tình cùng đại gia đình AIESEC!',
    };
  }
  return {
    headline: 'Haha, lần này Cê chạy hơi nhanh rồi!',
    message:
      'Đừng buồn nhé, quan trọng là vui hết mình cùng Kick Off Chặng 2! Cê cảm ơn bạn đã hoàn thành trọn vẹn thử thách hôm nay!',
  };
}

export const ResultPage: React.FC = () => {
  const navigate = useNavigate();
  const { lastResult, setLastResult, clearActiveSession } = useQuizSession();

  const lastAttemptId = lastResult?.attempt_id ?? null;

  useEffect(() => {
    if (!lastAttemptId) {
      navigate('/', { replace: true });
      return;
    }

    let mounted = true;
    const verifyNotDeleted = () => {
      getClientAttemptStatus()
        .then((res) => {
          if (!mounted) return;
          if (res.status === 'none') {
            // Admin deleted this player -> reset cleanly to home so they can play from scratch
            clearActiveSession();
            setLastResult(null);
            navigate('/', { replace: true });
          } else if (res.status === 'submitted') {
            setLastResult(res.result);
          }
        })
        .catch(() => {
          // Ignore transient network errors
        });
    };

    verifyNotDeleted();
    window.addEventListener('focus', verifyNotDeleted);
    return () => {
      mounted = false;
      window.removeEventListener('focus', verifyNotDeleted);
    };
  }, [lastAttemptId, navigate, setLastResult, clearActiveSession]);

  if (!lastResult) return null;

  const { headline, message } = getCeCongratsMessage(
    lastResult.score,
    lastResult.total_questions
  );

  return (
    <Layout>
      <div className="max-w-2xl mx-auto animate-ce-fade-up">
        <div className="bg-white rounded-3xl border border-blue-100 shadow-xl shadow-blue-900/5 overflow-hidden">
          {/* Celebratory Top Banner */}
          <div className="relative bg-gradient-to-br from-[#037EF3] via-[#0A84FF] to-[#025BB5] text-white px-6 py-8 sm:p-10 text-center">
            <div className="pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full bg-[#FFC845]/25 blur-2xl" />
            <div className="relative flex flex-col items-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold text-[#FFE066]">
                <Sparkles className="w-3.5 h-3.5" />
                HOÀN THÀNH THỬ THÁCH
              </span>
              <CeMascot mood="celebrate" size="lg" />
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1 text-balance leading-snug">
                {headline}
              </h1>
              <p className="text-blue-100 text-sm sm:text-base max-w-md">
                Chúc mừng <strong className="text-white">{lastResult.player_name}</strong> đã hoàn
                thành bài chơi!
              </p>
            </div>
          </div>

          {/* Score & Metrics */}
          <div className="p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="rounded-2xl bg-blue-50/80 border border-blue-100 p-4 text-center">
                <div className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#037EF3] text-white mb-2">
                  <Award className="w-5 h-5" />
                </div>
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Tổng điểm
                </div>
                <div className="font-display text-3xl font-bold text-[#037EF3] mt-0.5">
                  {lastResult.score}
                  <span className="text-lg text-slate-400 font-semibold">
                    /{lastResult.total_questions}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-amber-50/80 border border-amber-100 p-4 text-center">
                <div className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#FFC845] text-[#024A94] mb-2">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Thời gian (đã chốt)
                </div>
                <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {formatDurationCompact(lastResult.duration_ms)}
                </div>
                <div className="text-[11px] font-medium text-slate-500 mt-0.5">
                  {formatDurationVietnamese(lastResult.duration_ms)}
                </div>
              </div>

              <div className="rounded-2xl bg-emerald-50/80 border border-emerald-100 p-4 text-center">
                <div className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-500 text-white mb-2">
                  <Trophy className="w-5 h-5" />
                </div>
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Hạng hiện tại
                </div>
                <div className="font-display text-3xl font-bold text-emerald-600 mt-0.5">
                  {lastResult.rank ? `#${lastResult.rank}` : '—'}
                </div>
              </div>
            </div>

            {/* Cê's Note */}
            <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 sm:p-5 text-sm sm:text-base text-slate-700 leading-relaxed flex items-start gap-3">
              <span className="text-2xl shrink-0">🦁</span>
              <p>
                <strong>Lời nhắn từ Cê:</strong> “{message}”
              </p>
            </div>

            {lastResult.already_submitted && (
              <p className="text-xs text-center text-slate-400">
                Hệ thống ghi nhận bạn đã nộp bài trước đó nên đang hiển thị kết quả chính thức của
                bạn.
              </p>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
              <Link
                to="/leaderboard"
                className="w-full sm:flex-1 py-3.5 px-5 rounded-2xl bg-[#FFC845] hover:bg-[#F5BA2E] text-[#024A94] font-extrabold text-sm sm:text-base shadow-md shadow-amber-400/20 transition-all flex items-center justify-center gap-2"
              >
                <Trophy className="w-5 h-5" />
                <span>Xem Bảng Xếp Hạng</span>
              </Link>
              <Link
                to="/"
                className="w-full sm:w-auto py-3.5 px-5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm sm:text-base transition-colors flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4" />
                <span>Trang chủ</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};
