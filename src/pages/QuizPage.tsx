import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Timer,
  Lock,
  Check,
  Send,
  AlertTriangle,
  ZoomIn,
  X,
  CheckCircle2,
  Loader2,
  ImageOff,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { CeMascot } from '../components/CeMascot';
import { AnswerLetterBoxes } from '../components/AnswerLetterBoxes';
import { useQuizSession } from '../context/QuizSessionContext';
import {
  getClientAttemptStatus,
  getQuizPublicState,
  saveDraftAnswer,
  startQuizAttempt,
  submitQuizAttempt,
} from '../services/quizService';
import {
  clampAnswerToWordLengths,
  formatDurationCompact,
  splitGraphemes,
} from '../utils/format';

export const QuizPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    activeSession,
    updateDraftAnswerLocal,
    setCurrentIndexLocal,
    updateQuestionsLocal,
    setQuestionTimeLimitLocal,
    updateQuestionRemainingLocal,
    setLastResult,
    clearActiveSession,
  } = useQuizSession();

  const [elapsedMs, setElapsedMs] = useState(0);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [slideDir, setSlideDir] = useState<'next' | 'prev'>('next');
  const [imageError, setImageError] = useState(false);
  const [timeoutNotice, setTimeoutNotice] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastSavedRef = useRef<Record<string, string>>({});
  const hasSubmittedRef = useRef(false);
  const navLockUntilRef = useRef<number>(0);
  const didSyncQuestionsRef = useRef(false);
  const autoSubmitTriggeredRef = useRef(false);

  const attemptId = activeSession?.attempt.id ?? null;
  const startedAtIso = activeSession?.attempt.started_at ?? null;
  const isTimerStopped = showConfirmModal || submitting || isSubmitted;
  const questionTimeLimitSec = activeSession?.questionTimeLimitSec ?? 0;

  // Redirect to home if no active attempt (skip when transitioning to /result after submit)
  useEffect(() => {
    if (!hasSubmittedRef.current && (!activeSession || activeSession.questions.length === 0)) {
      navigate('/', { replace: true });
    }
  }, [activeSession, navigate]);

  // Verify attempt still exists (wasn't deleted by admin) & sync latest questions + time limit once on mount
  useEffect(() => {
    if (didSyncQuestionsRef.current || !activeSession || hasSubmittedRef.current) return;
    didSyncQuestionsRef.current = true;

    Promise.all([getClientAttemptStatus(), getQuizPublicState()])
      .then(([statusRes, pubState]) => {
        if (hasSubmittedRef.current) return null;
        if (typeof pubState.question_time_limit_seconds === 'number') {
          setQuestionTimeLimitLocal(pubState.question_time_limit_seconds);
        }
        if (statusRes.status === 'none') {
          clearActiveSession();
          setLastResult(null);
          navigate('/', { replace: true });
          return null;
        }
        if (statusRes.status === 'submitted') {
          hasSubmittedRef.current = true;
          setIsSubmitted(true);
          setLastResult(statusRes.result);
          clearActiveSession();
          navigate('/result', { replace: true });
          return null;
        }
        return startQuizAttempt(
          activeSession.attempt.player_name,
          activeSession.attempt.member_code ?? ''
        );
      })
      .then((res) => {
        if (!res || hasSubmittedRef.current) return;
        if (res.state === 'resumed' && res.questions.length > 0) {
          updateQuestionsLocal(res.questions);
        }
      })
      .catch(() => {
        // Keep existing local questions if silent sync fails
      });
  }, [
    activeSession,
    updateQuestionsLocal,
    setQuestionTimeLimitLocal,
    setLastResult,
    clearActiveSession,
    navigate,
  ]);

  // Live elapsed timer — stops immediately when confirm modal opens, submitting, or finished
  useEffect(() => {
    if (!attemptId || !startedAtIso || isTimerStopped) return;

    const startTime = new Date(startedAtIso).getTime();
    const tick = () => {
      setElapsedMs(Math.max(0, Date.now() - startTime));
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [attemptId, startedAtIso, isTimerStopped]);

  const totalQuestions = activeSession?.questions.length ?? 0;
  const currentIndex = activeSession
    ? Math.max(0, Math.min(activeSession.currentIndex, Math.max(0, totalQuestions - 1)))
    : 0;
  const currentQuestion = activeSession?.questions[currentIndex];
  const currentAnswer = currentQuestion ? activeSession?.answers[currentQuestion.id] ?? '' : '';

  const getQuestionRemaining = useCallback(
    (qId: string): number => {
      if (questionTimeLimitSec <= 0) return 0;
      const saved = activeSession?.questionRemainingSec?.[qId];
      if (typeof saved === 'number') {
        return Math.max(0, Math.min(questionTimeLimitSec, saved));
      }
      return questionTimeLimitSec;
    },
    [activeSession?.questionRemainingSec, questionTimeLimitSec]
  );

  const currentRemainingSec = currentQuestion ? getQuestionRemaining(currentQuestion.id) : 0;
  const isCurrentQuestionExpired = questionTimeLimitSec > 0 && currentRemainingSec <= 0;

  // Auto-save answer to backend
  const persistAnswer = useCallback(
    async (questionId: string, answerText: string) => {
      if (!activeSession || hasSubmittedRef.current) return;
      const trimmed = answerText.trim();
      if (lastSavedRef.current[questionId] === trimmed) return;

      setSaveState('saving');
      try {
        await saveDraftAnswer(
          activeSession.attempt.id,
          activeSession.attempt.attempt_secret,
          questionId,
          trimmed
        );
        lastSavedRef.current[questionId] = trimmed;
        setSaveState('saved');
      } catch {
        setSaveState('idle');
      }
    },
    [activeSession]
  );

  const handleFinalSubmit = useCallback(async () => {
    if (!activeSession || submitting || hasSubmittedRef.current) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await submitQuizAttempt(
        activeSession.attempt.id,
        activeSession.attempt.attempt_secret,
        activeSession.answers
      );
      hasSubmittedRef.current = true;
      setIsSubmitted(true);
      setElapsedMs(result.duration_ms);
      setLastResult(result);
      clearActiveSession();
      navigate('/result', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể nộp bài. Vui lòng thử lại.';
      if (msg.includes('không tồn tại') || msg.includes('không hợp lệ')) {
        clearActiveSession();
        setLastResult(null);
        navigate('/', { replace: true });
        return;
      }
      setErrorMsg(msg);
      setShowConfirmModal(false);
    } finally {
      setSubmitting(false);
    }
  }, [activeSession, submitting, setLastResult, clearActiveSession, navigate]);

  // Per-question countdown timer (when question_time_limit_seconds > 0)
  useEffect(() => {
    if (
      !activeSession ||
      !currentQuestion ||
      questionTimeLimitSec <= 0 ||
      isTimerStopped ||
      currentRemainingSec <= 0
    ) {
      return;
    }

    const qId = currentQuestion.id;
    const timer = window.setTimeout(() => {
      const nextRemaining = Math.max(0, currentRemainingSec - 1);
      updateQuestionRemainingLocal(qId, nextRemaining);

      if (nextRemaining === 0) {
        void persistAnswer(qId, currentAnswer);

        // Find next non-expired question (prefer forward, then wrap around)
        const qs = activeSession.questions;
        let nextIdx = -1;
        for (let offset = 1; offset < qs.length; offset++) {
          const candidateIdx = (currentIndex + offset) % qs.length;
          const candidateId = qs[candidateIdx].id;
          const candidateRem =
            candidateId === qId ? 0 : getQuestionRemaining(candidateId);
          if (candidateRem > 0) {
            nextIdx = candidateIdx;
            break;
          }
        }

        if (nextIdx !== -1) {
          setTimeoutNotice(
            `Hết thời gian Câu ${currentIndex + 1} — tự chuyển sang Câu ${nextIdx + 1}!`
          );
          window.setTimeout(() => setTimeoutNotice(null), 3500);
          setSlideDir(nextIdx > currentIndex ? 'next' : 'prev');
          setCurrentIndexLocal(nextIdx);
        } else if (!autoSubmitTriggeredRef.current) {
          // All questions expired -> auto-submit immediately
          autoSubmitTriggeredRef.current = true;
          setTimeoutNotice('Đã hết thời gian làm bài — hệ thống đang tự động nộp bài...');
          void handleFinalSubmit();
        }
      }
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [
    activeSession,
    currentQuestion,
    currentIndex,
    currentAnswer,
    currentRemainingSec,
    questionTimeLimitSec,
    isTimerStopped,
    updateQuestionRemainingLocal,
    persistAnswer,
    getQuestionRemaining,
    setCurrentIndexLocal,
    handleFinalSubmit,
  ]);

  // Preload adjacent puzzle images so transitions feel instant
  useEffect(() => {
    if (!activeSession) return;
    const toPreload = [
      activeSession.questions[currentIndex + 1]?.image_url,
      activeSession.questions[currentIndex - 1]?.image_url,
    ].filter(Boolean) as string[];

    toPreload.forEach((url) => {
      const img = new Image();
      img.src = url;
    });
  }, [activeSession, currentIndex]);

  // Reset image error state when switching questions
  useEffect(() => {
    setImageError(false);
  }, [currentQuestion?.id, currentQuestion?.image_url]);

  // Smoothly keep active question pill centered on mobile horizontal strip
  useEffect(() => {
    const el = pillRefs.current[currentIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [currentIndex]);

  // Debounced auto-save while typing
  useEffect(() => {
    if (!currentQuestion || isSubmitted) return;
    const qId = currentQuestion.id;
    const answerSnapshot = currentAnswer;
    const timer = window.setTimeout(() => {
      void persistAnswer(qId, answerSnapshot);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [currentQuestion, currentAnswer, persistAnswer, isSubmitted]);

  // Focus input gently on desktop without scrolling page past sticky header
  useEffect(() => {
    if (window.innerWidth >= 768 && !isCurrentQuestionExpired) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [currentIndex, isCurrentQuestionExpired]);

  if (!activeSession || !currentQuestion) {
    return null;
  }

  const answeredCount = activeSession.questions.filter(
    (q) => (activeSession.answers[q.id] ?? '').trim().length > 0
  ).length;
  const unansweredCount = totalQuestions - answeredCount;
  const progressPercent = Math.round(((currentIndex + 1) / totalQuestions) * 100);
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === totalQuestions - 1;

  // Deterministic, lock-protected step navigation (prevents accidental double-tap skipping Câu 1 -> Câu 3)
  const stepQuestion = (delta: -1 | 1) => {
    const now = performance.now();
    if (now < navLockUntilRef.current) return;
    const target = currentIndex + delta;
    if (target < 0 || target >= totalQuestions) return;

    navLockUntilRef.current = now + 220;
    void persistAnswer(currentQuestion.id, currentAnswer);
    setSlideDir(delta > 0 ? 'next' : 'prev');
    setCurrentIndexLocal((prev) => Math.max(0, Math.min(totalQuestions - 1, prev + delta)));
  };

  // Direct jump from question pill bar
  const jumpToQuestion = (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= totalQuestions || targetIdx === currentIndex) return;
    navLockUntilRef.current = performance.now() + 180;
    void persistAnswer(currentQuestion.id, currentAnswer);
    setSlideDir(targetIdx > currentIndex ? 'next' : 'prev');
    setCurrentIndexLocal(targetIdx);
  };

  const totalLetters =
    currentQuestion.word_lengths?.reduce((sum, len) => sum + len, 0) ?? null;
  const typedLetterCount = splitGraphemes(currentAnswer.replace(/\s+/g, '')).length;
  const hasMultipleWords = (currentQuestion.word_lengths?.length ?? 0) > 1;
  const isAtCharLimit = totalLetters !== null && typedLetterCount >= totalLetters;

  const handleAnswerChange = (rawValue: string, inputEl?: HTMLInputElement | null) => {
    if (isCurrentQuestionExpired) return;
    const clamped = clampAnswerToWordLengths(rawValue, currentQuestion.word_lengths);
    if (inputEl && inputEl.value !== clamped) {
      inputEl.value = clamped;
    }
    updateDraftAnswerLocal(currentQuestion.id, clamped);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Ignore Vietnamese IME composition Enter and held-key repeats
    if (e.nativeEvent.isComposing || e.repeat || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!isLast) {
        stepQuestion(1);
      } else {
        void persistAnswer(currentQuestion.id, currentAnswer);
        setShowConfirmModal(true);
      }
    }
  };

  const questionTimerPercent =
    questionTimeLimitSec > 0
      ? Math.round((currentRemainingSec / questionTimeLimitSec) * 100)
      : 100;
  const isUrgent = questionTimeLimitSec > 0 && currentRemainingSec <= 5;
  const isWarning =
    questionTimeLimitSec > 0 && currentRemainingSec > 5 && currentRemainingSec <= 15;

  return (
    <Layout hideNavLinks>
      <div className="max-w-3xl mx-auto space-y-4 sm:space-y-5 animate-ce-fade-up">
        {/* Top Progress & Status Bar */}
        <div className="bg-white rounded-2xl border border-blue-100 shadow-sm p-3.5 sm:p-5 space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <CeMascot
                mood="cheer"
                size="sm"
                animate={false}
                className="!w-9 !h-9 sm:!w-10 sm:!h-10 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs font-bold text-[#037EF3] uppercase tracking-wide truncate">
                  {activeSession.attempt.player_name}
                </div>
                <div className="font-display text-base sm:text-lg font-bold text-slate-900 whitespace-nowrap">
                  Câu {currentIndex + 1}/{totalQuestions}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {/* Auto-save indicator */}
              <div className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-100 whitespace-nowrap">
                {saveState === 'saving' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#037EF3]" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Đã lưu tạm</span>
                  </>
                )}
              </div>

              {/* Elapsed Timer */}
              <div
                title="Tổng thời gian làm bài"
                className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold text-xs sm:text-sm tabular-nums whitespace-nowrap ${
                  isTimerStopped
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-blue-50 text-[#037EF3]'
                }`}
              >
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>{formatDurationCompact(elapsedMs)}</span>
              </div>

              {/* Quick Submit button */}
              <button
                type="button"
                onClick={() => {
                  void persistAnswer(currentQuestion.id, currentAnswer);
                  setShowConfirmModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl bg-[#FFC845] hover:bg-[#F5BA2E] text-[#024A94] font-extrabold text-xs sm:text-sm transition-colors shadow-xs whitespace-nowrap touch-manipulation cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>NỘP BÀI</span>
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1">
            <div className="h-2 w-full rounded-full bg-blue-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#037EF3] to-[#38BDF8] transition-[width] duration-300 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-500 font-medium">
              <span>
                Đã trả lời <strong className="text-slate-700">{answeredCount}</strong>/
                {totalQuestions} câu
              </span>
              <span>{progressPercent}%</span>
            </div>
          </div>

          {/* Question Navigator Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {activeSession.questions.map((q, idx) => {
              const hasAnswer = (activeSession.answers[q.id] ?? '').trim().length > 0;
              const isCurrent = idx === currentIndex;
              const isExpired = questionTimeLimitSec > 0 && getQuestionRemaining(q.id) <= 0;
              return (
                <button
                  key={q.id}
                  ref={(el) => {
                    pillRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => jumpToQuestion(idx)}
                  aria-label={`Đến câu ${idx + 1}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`shrink-0 w-8 h-8 rounded-xl text-xs font-bold flex items-center justify-center transition-all touch-manipulation cursor-pointer ${
                    isCurrent
                      ? 'bg-[#037EF3] text-white ring-2 ring-[#FFC845] ring-offset-1 shadow-xs'
                      : isExpired
                      ? 'bg-slate-200 text-slate-400 border border-slate-300/70'
                      : hasAnswer
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                >
                  {isExpired && !isCurrent ? (
                    <Lock className="w-3 h-3" />
                  ) : hasAnswer && !isCurrent ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    idx + 1
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Timeout notification toast */}
        {timeoutNotice && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-bold flex items-center gap-2 animate-ce-pop">
            <Timer className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{timeoutNotice}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Stable Main Puzzle Card Shell */}
        <div className="bg-white rounded-3xl border border-blue-100 shadow-lg shadow-blue-900/5 overflow-hidden">
          {/* Per-Question Countdown Bar (only shown when Admin sets a time limit per question) */}
          {questionTimeLimitSec > 0 && (
            <div className="px-4 sm:px-5 pt-3 pb-2 bg-white border-b border-blue-50 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="text-slate-500 whitespace-nowrap">
                  Thời gian còn lại của Câu {currentIndex + 1}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full tabular-nums whitespace-nowrap ${
                    isCurrentQuestionExpired
                      ? 'bg-slate-100 text-slate-500'
                      : isUrgent
                      ? 'bg-red-100 text-red-700 animate-pulse'
                      : isWarning
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-blue-50 text-[#037EF3]'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5 shrink-0" />
                  {isCurrentQuestionExpired
                    ? 'Hết giờ'
                    : formatDurationCompact(currentRemainingSec * 1000)}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-700 ease-linear ${
                    isCurrentQuestionExpired || isUrgent
                      ? 'bg-red-500'
                      : isWarning
                      ? 'bg-amber-500'
                      : 'bg-[#037EF3]'
                  }`}
                  style={{ width: `${questionTimerPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Fixed-height responsive Image Stage */}
          <div className="relative bg-gradient-to-b from-blue-50/60 to-slate-50 p-3 sm:p-5 border-b border-blue-50 overflow-hidden">
            <div
              key={currentQuestion.id}
              className={`h-[220px] sm:h-[320px] md:h-[360px] w-full flex items-center justify-center ${
                slideDir === 'next' ? 'animate-ce-slide-next' : 'animate-ce-slide-prev'
              }`}
            >
              {imageError ? (
                <div className="flex flex-col items-center justify-center gap-2 text-slate-400 text-sm p-4 text-center">
                  <ImageOff className="w-10 h-10 text-slate-300" />
                  <p className="font-semibold text-slate-500">Không tải được hình ảnh câu này.</p>
                  <p className="text-xs text-slate-400">
                    Kiểm tra lại kết nối mạng hoặc liên hệ Ban Tổ Chức.
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setZoomedImage(currentQuestion.image_url)}
                  className="group relative h-full w-full flex items-center justify-center rounded-2xl overflow-hidden cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-[#037EF3]"
                  title="Nhấn để phóng to hình ảnh"
                >
                  <img
                    src={currentQuestion.image_url}
                    alt={`Câu đố số ${currentIndex + 1}`}
                    onError={() => setImageError(true)}
                    className="max-h-full max-w-full object-contain rounded-2xl bg-white shadow-xs"
                  />
                  <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/65 text-white text-xs font-medium opacity-85 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                    <ZoomIn className="w-3.5 h-3.5 shrink-0" />
                    Phóng to
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Stable Answer & Navigation Section */}
          <div className="p-4 sm:p-7 space-y-4 sm:space-y-5">
            {currentQuestion.prompt_hint && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-xs sm:text-sm font-semibold">
                <span>💡 Gợi ý:</span>
                <span>{currentQuestion.prompt_hint}</span>
              </div>
            )}

            {currentQuestion.word_lengths && currentQuestion.word_lengths.length > 0 && (
              <AnswerLetterBoxes
                wordLengths={currentQuestion.word_lengths}
                value={currentAnswer}
                onBoxClick={() => {
                  if (!isCurrentQuestionExpired) {
                    inputRef.current?.focus({ preventScroll: true });
                  }
                }}
              />
            )}

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="quiz-answer-input"
                  className="block text-sm font-bold text-slate-700"
                >
                  Đáp án của bạn cho Câu {currentIndex + 1}
                </label>
                {totalLetters !== null && (
                  <span
                    className={`text-xs font-bold tabular-nums whitespace-nowrap ${
                      isAtCharLimit ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  >
                    {typedLetterCount}/{totalLetters} ký tự
                    {hasMultipleWords ? ` • ${currentQuestion.word_lengths!.length} từ` : ''}
                  </span>
                )}
              </div>

              {isCurrentQuestionExpired ? (
                <div className="w-full px-4 py-3.5 sm:py-4 rounded-2xl border-2 border-slate-200 bg-slate-100 text-slate-500 text-sm sm:text-base font-semibold flex items-center justify-between gap-2">
                  <span className="truncate">
                    {currentAnswer || '(Chưa nhập đáp án trước khi hết giờ)'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 shrink-0 whitespace-nowrap">
                    <Lock className="w-3.5 h-3.5" />
                    Đã hết giờ
                  </span>
                </div>
              ) : (
                <input
                  ref={inputRef}
                  id="quiz-answer-input"
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  enterKeyHint={isLast ? 'done' : 'next'}
                  value={currentAnswer}
                  onChange={(e) => handleAnswerChange(e.target.value, e.currentTarget)}
                  onCompositionEnd={(e) =>
                    handleAnswerChange(e.currentTarget.value, e.currentTarget)
                  }
                  onBlur={() => void persistAnswer(currentQuestion.id, currentAnswer)}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Nhập đáp án (tiếng Việt hoặc tiếng Anh)..."
                  className="w-full px-4 py-3.5 sm:py-4 rounded-2xl border-2 border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#037EF3] focus:ring-4 focus:ring-blue-100 outline-none text-slate-900 text-base sm:text-lg font-semibold transition-all"
                />
              )}

              {!isCurrentQuestionExpired && (
                <p className="hidden sm:block text-xs text-slate-400 mt-1.5">
                  Mẹo: Nhấn{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                    Enter
                  </kbd>{' '}
                  để chuyển nhanh sang câu tiếp theo.
                </p>
              )}
            </div>

            {/* Stable Bottom Navigation Buttons */}
            <div className="flex items-center justify-between gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                disabled={isFirst}
                onClick={() => stepQuestion(-1)}
                className="min-h-[48px] inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold text-sm sm:text-base transition-all touch-manipulation whitespace-nowrap cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5 shrink-0" />
                <span>Câu trước</span>
              </button>

              {!isLast ? (
                <button
                  type="button"
                  onClick={() => stepQuestion(1)}
                  className="min-h-[48px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 sm:px-8 py-3 rounded-2xl bg-[#037EF3] hover:bg-[#0263C7] active:scale-[0.98] text-white font-bold text-sm sm:text-base shadow-md shadow-blue-500/20 transition-all touch-manipulation whitespace-nowrap cursor-pointer"
                >
                  <span>Câu tiếp theo</span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void persistAnswer(currentQuestion.id, currentAnswer);
                    setShowConfirmModal(true);
                  }}
                  className="min-h-[48px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 sm:px-8 py-3 rounded-2xl bg-[#FFC845] hover:bg-[#F5BA2E] active:scale-[0.98] text-[#024A94] font-extrabold text-sm sm:text-base shadow-md shadow-amber-400/25 transition-all touch-manipulation whitespace-nowrap cursor-pointer"
                >
                  <Send className="w-5 h-5 shrink-0" />
                  <span>NỘP BÀI</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal Before Submitting */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-5 animate-ce-pop">
            <div className="flex items-center gap-3">
              <CeMascot mood="wave" size="sm" animate={false} />
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Xác nhận nộp bài?
                </h3>
                <p className="text-xs font-semibold text-slate-500">
                  Sau khi nộp, thời gian sẽ dừng và bạn không thể chỉnh sửa.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-blue-50/70 border border-blue-100 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Số câu đã điền đáp án:</span>
                <span className="font-bold text-[#037EF3]">
                  {answeredCount} / {totalQuestions} câu
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Thời gian làm bài:</span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  {formatDurationCompact(elapsedMs)}
                </span>
              </div>
            </div>

            {unansweredCount > 0 && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm font-medium">
                <AlertTriangle className="w-5 h-5 shrink-0 text-amber-500 mt-0.5" />
                <span>
                  Bạn vẫn còn <strong>{unansweredCount} câu bỏ trống</strong>. Câu bỏ trống sẽ tính
                  0 điểm. Bạn có chắc muốn nộp ngay không?
                </span>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 py-3 px-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm transition-colors cursor-pointer"
              >
                Kiểm tra lại
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalSubmit()}
                className="flex-1 py-3 px-4 rounded-2xl bg-[#037EF3] hover:bg-[#0263C7] disabled:opacity-60 text-white font-extrabold text-sm shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang chấm...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Xác nhận nộp</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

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
            alt="Phóng to câu đố"
            className="max-h-[90vh] max-w-[95vw] object-contain rounded-2xl shadow-2xl bg-white"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </Layout>
  );
};
