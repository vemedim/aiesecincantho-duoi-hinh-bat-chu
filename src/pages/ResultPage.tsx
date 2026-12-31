import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Trophy,
  Clock,
  Award,
  Home,
  Sparkles,
  CheckCircle2,
  XCircle,
  BookOpen,
  Lightbulb,
  Loader2,
  ZoomIn,
  X,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { CeMascot } from '../components/CeMascot';
import { useQuizSession } from '../context/QuizSessionContext';
import {
  getAttemptReview,
  getClientAttemptStatus,
  getQuizPublicState,
} from '../services/quizService';
import type { AttemptReviewItem, QuizPublicState } from '../types/quiz';
import { formatDurationCompact, formatDurationVietnamese } from '../utils/format';

function getCeResultMessage(
  score: number,
  total: number,
  hasUnanswered: boolean,
  publicState: QuizPublicState | null
): { headline: string; message: string } {
  const ratio = total > 0 ? score / total : 0;

  if (ratio >= 0.8 && !hasUnanswered) {
    return {
      headline:
        publicState?.result_win_title?.trim() ||
        'Đỉnh nóc kịch trần! Em đã bắt trọn Cê rồi!',
      message:
        publicState?.result_win_message?.trim() ||
        'Cê phục sát đất luôn đó! Phản xạ quá nhanh và tinh mắt hết nấc — mau kiểm tra vị trí của mình trên bảng vàng nhé!',
    };
  }
  if (ratio >= 0.5) {
    return {
      headline:
        publicState?.result_mid_title?.trim() ||
        'Quá xịn luôn! Suýt nữa là bắt trọn Cê rồi!',
      message:
        publicState?.result_mid_message?.trim() ||
        'Một màn thể hiện cực kỳ ấn tượng ở Kick Off Chặng 2! Cê gửi ngàn trái tim cổ vũ tinh thần chiến hết mình của bạn nha!',
    };
  }
  return {
    headline:
      publicState?.result_lose_title?.trim() || 'Haha, lần này Cê chạy hơi nhanh rồi!',
    message:
      publicState?.result_lose_message?.trim() ||
      'Đừng buồn nhé, quan trọng là vui hết mình cùng Kick Off Chặng 2! Xem ngay đáp án và lời giải thích của Cê bên dưới nha!',
  };
}

export const ResultPage: React.FC = () => {
  const navigate = useNavigate();
  const { lastResult, setLastResult, clearActiveSession } = useQuizSession();

  const [publicState, setPublicState] = useState<QuizPublicState | null>(null);
  const [reviewItems, setReviewItems] = useState<AttemptReviewItem[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const lastAttemptId = lastResult?.attempt_id ?? null;
  const lastAttemptSecret = lastResult?.attempt_secret ?? null;

  useEffect(() => {
    if (!lastAttemptId) {
      navigate('/', { replace: true });
      return;
    }

    let mounted = true;
    const syncResultPage = () => {
      Promise.all([getClientAttemptStatus(), getQuizPublicState()])
        .then(([res, pub]) => {
          if (!mounted) return;
          setPublicState(pub);
          if (res.status === 'none') {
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

    syncResultPage();
    window.addEventListener('focus', syncResultPage);
    return () => {
      mounted = false;
      window.removeEventListener('focus', syncResultPage);
    };
  }, [lastAttemptId, navigate, setLastResult, clearActiveSession]);

  // Load official answers & explanations once submitted (server-verified via attempt_secret)
  useEffect(() => {
    if (!lastAttemptId || !lastAttemptSecret) return;
    let mounted = true;
    setReviewLoading(true);
    getAttemptReview(lastAttemptId, lastAttemptSecret)
      .then((items) => {
        if (mounted) setReviewItems(items);
      })
      .catch(() => {
        if (mounted) setReviewItems([]);
      })
      .finally(() => {
        if (mounted) setReviewLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [lastAttemptId, lastAttemptSecret]);

  if (!lastResult) return null;

  const hasUnanswered =
    reviewItems.length > 0 && reviewItems.some((item) => !item.player_answer.trim());

  const { headline, message } = getCeResultMessage(
    lastResult.score,
    lastResult.total_questions,
    hasUnanswered,
    publicState
  );

  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6 animate-ce-fade-up">
        <div className="bg-white rounded-3xl border border-blue-100 shadow-xl shadow-blue-900/5 overflow-hidden">
          {/* Celebratory Top Banner */}
          <div className="relative bg-gradient-to-br from-[#037EF3] via-[#0A84FF] to-[#025BB5] text-white px-6 py-8 sm:p-10 text-center">
            <div className="pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full bg-[#FFC845]/25 blur-2xl" />
            <div className="relative flex flex-col items-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold text-[#FFE066] whitespace-nowrap">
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
                className="w-full sm:flex-1 py-3.5 px-5 rounded-2xl bg-[#FFC845] hover:bg-[#F5BA2E] text-[#024A94] font-extrabold text-sm sm:text-base shadow-md shadow-amber-400/20 transition-all flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Trophy className="w-5 h-5 shrink-0" />
                <span>Xem Bảng Xếp Hạng</span>
              </Link>
              <Link
                to="/"
                className="w-full sm:w-auto py-3.5 px-5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm sm:text-base transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>Trang chủ</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Post-Submit Answers & Explanations Section */}
        {reviewLoading ? (
          <div className="bg-white rounded-3xl border border-blue-100 p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-[#037EF3]" />
            <span>Đang tải đáp án & giải thích...</span>
          </div>
        ) : (
          reviewItems.length > 0 && (
            <section className="bg-white rounded-3xl border border-blue-100 shadow-sm p-5 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#037EF3] flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                      Đáp án & Giải thích từ Cê
                    </h2>
                    <p className="text-xs text-slate-500">
                      Xem lại từng câu hỏi, đáp án đúng và hình ảnh/lời giải chi tiết
                    </p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-blue-50 text-[#037EF3] text-xs font-extrabold whitespace-nowrap">
                  {reviewItems.filter((i) => i.is_correct).length}/{reviewItems.length} câu đúng
                </span>
              </div>

              <div className="space-y-4">
                {reviewItems.map((item, idx) => (
                  <div
                    key={item.question_id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                      item.is_correct
                        ? 'bg-emerald-50/40 border-emerald-200/80'
                        : 'bg-slate-50/80 border-slate-200/80'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                      {/* Puzzle Thumbnail */}
                      <button
                        type="button"
                        onClick={() => setZoomedImage(item.image_url)}
                        className="w-full sm:w-36 h-28 rounded-xl bg-white border border-slate-200/80 overflow-hidden flex items-center justify-center p-1.5 shrink-0 cursor-zoom-in"
                        title="Nhấn để xem ảnh lớn"
                      >
                        <img
                          src={item.image_url}
                          alt={`Câu ${idx + 1}`}
                          className="max-h-full max-w-full object-contain rounded-lg"
                        />
                      </button>

                      {/* Answer Comparison & Explanation */}
                      <div className="flex-1 min-w-0 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-display font-bold text-slate-900">
                            Câu {idx + 1}
                          </span>
                          {item.is_correct ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Chính xác (+1 điểm)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-bold whitespace-nowrap">
                              <XCircle className="w-3.5 h-3.5" />
                              Chưa đúng (0 điểm)
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                          <div className="rounded-xl bg-white border border-slate-200/80 px-3 py-2">
                            <div className="text-[11px] font-bold uppercase text-slate-400">
                              Bạn đã trả lời
                            </div>
                            <div
                              className={`font-semibold mt-0.5 ${
                                item.player_answer
                                  ? item.is_correct
                                    ? 'text-emerald-700'
                                    : 'text-red-600'
                                  : 'text-slate-400 italic'
                              }`}
                            >
                              {item.player_answer || '(Bỏ trống)'}
                            </div>
                          </div>

                          <div className="rounded-xl bg-blue-50/70 border border-blue-100 px-3 py-2">
                            <div className="text-[11px] font-bold uppercase text-[#037EF3]">
                              Đáp án đúng
                            </div>
                            <div className="font-extrabold text-[#025BB5] mt-0.5">
                              {item.correct_answer}
                            </div>
                          </div>
                        </div>

                        {(() => {
                          const explImages =
                            item.explanation_images && item.explanation_images.length > 0
                              ? item.explanation_images
                              : item.explanation_image_url
                              ? [{ url: item.explanation_image_url, caption: '' }]
                              : [];
                          if (!item.explanation && explImages.length === 0) return null;

                          const gridCols =
                            explImages.length === 1
                              ? 'grid-cols-1'
                              : explImages.length === 2
                              ? 'grid-cols-1 sm:grid-cols-2'
                              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

                          return (
                            <div className="rounded-xl bg-amber-50/90 border border-amber-200/80 p-3.5 space-y-3 text-xs sm:text-sm text-amber-900 leading-relaxed">
                              <div className="flex items-start gap-2">
                                <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                <div>
                                  <strong className="font-bold">Giải thích:</strong>{' '}
                                  {item.explanation || 'Xem hình minh họa từng cụm bên dưới:'}
                                </div>
                              </div>

                              {explImages.length > 0 && (
                                <div className={`grid ${gridCols} gap-2.5`}>
                                  {explImages.map((explImg, imgIdx) => (
                                    <div
                                      key={`${explImg.url}-${imgIdx}`}
                                      className="rounded-xl bg-white border border-amber-200/80 overflow-hidden flex flex-col"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => setZoomedImage(explImg.url)}
                                        className="group relative w-full h-40 sm:h-44 flex items-center justify-center p-2 cursor-zoom-in"
                                        title="Nhấn để phóng to ảnh giải thích"
                                      >
                                        <img
                                          src={explImg.url}
                                          alt={
                                            explImg.caption ||
                                            `Giải thích câu ${idx + 1} - Cụm ${imgIdx + 1}`
                                          }
                                          className="max-h-full max-w-full object-contain rounded-lg"
                                        />
                                        {explImages.length > 1 && (
                                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[11px] font-extrabold shadow-xs whitespace-nowrap">
                                            Cụm {imgIdx + 1}
                                          </span>
                                        )}
                                        <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900/65 text-white text-[11px] font-medium opacity-85 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                          <ZoomIn className="w-3 h-3" />
                                          Phóng to
                                        </span>
                                      </button>
                                      {explImg.caption && (
                                        <div className="px-3 py-2 border-t border-amber-100 bg-amber-50/40 text-xs font-semibold text-amber-900 text-center">
                                          {explImg.caption}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )
        )}
      </div>

      {/* Image Lightbox Modal */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomedImage(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImage(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Đóng ảnh phóng to"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomedImage}
            alt="Phóng to hình ảnh"
            className="max-h-[90vh] max-w-[95vw] object-contain rounded-2xl shadow-2xl bg-white"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </Layout>
  );
};
