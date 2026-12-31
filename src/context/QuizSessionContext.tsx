import React, { createContext, useContext, useState, useCallback } from 'react';
import type { PublicQuestion, QuizAttemptSession, QuizResult } from '../types/quiz';

interface StoredActiveSession {
  attempt: QuizAttemptSession;
  questions: PublicQuestion[];
  answers: Record<string, string>;
  currentIndex: number;
  questionTimeLimitSec?: number;
  questionRemainingSec?: Record<string, number>;
}

interface QuizSessionContextValue {
  activeSession: StoredActiveSession | null;
  lastResult: QuizResult | null;
  setActiveSession: (session: StoredActiveSession | null) => void;
  updateDraftAnswerLocal: (questionId: string, value: string) => void;
  setCurrentIndexLocal: (indexOrUpdater: number | ((prevIndex: number) => number)) => void;
  updateQuestionsLocal: (questions: PublicQuestion[]) => void;
  setQuestionTimeLimitLocal: (limitSec: number) => void;
  updateQuestionRemainingLocal: (questionId: string, remainingSec: number) => void;
  setLastResult: (result: QuizResult | null) => void;
  clearActiveSession: () => void;
}

const ACTIVE_SESSION_KEY = 'ce_quiz_active_session_v1';
const LAST_RESULT_KEY = 'ce_quiz_last_result_v1';

function loadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    if (value == null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota errors
  }
}

const QuizSessionContext = createContext<QuizSessionContextValue | null>(null);

export const QuizSessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeSession, setActiveSessionState] = useState<StoredActiveSession | null>(() =>
    loadJson<StoredActiveSession>(ACTIVE_SESSION_KEY)
  );
  const [lastResult, setLastResultState] = useState<QuizResult | null>(() =>
    loadJson<QuizResult>(LAST_RESULT_KEY)
  );

  const setActiveSession = useCallback((session: StoredActiveSession | null) => {
    setActiveSessionState(session);
    saveJson(ACTIVE_SESSION_KEY, session);
  }, []);

  const updateDraftAnswerLocal = useCallback((questionId: string, value: string) => {
    setActiveSessionState((prev) => {
      if (!prev) return prev;
      const updated: StoredActiveSession = {
        ...prev,
        answers: {
          ...prev.answers,
          [questionId]: value,
        },
      };
      saveJson(ACTIVE_SESSION_KEY, updated);
      return updated;
    });
  }, []);

  const setCurrentIndexLocal = useCallback(
    (indexOrUpdater: number | ((prevIndex: number) => number)) => {
      setActiveSessionState((prev) => {
        if (!prev) return prev;
        const maxIdx = Math.max(0, prev.questions.length - 1);
        const rawNext =
          typeof indexOrUpdater === 'function'
            ? indexOrUpdater(prev.currentIndex)
            : indexOrUpdater;
        const clamped = Math.max(0, Math.min(maxIdx, rawNext));
        if (clamped === prev.currentIndex) return prev;
        const updated: StoredActiveSession = {
          ...prev,
          currentIndex: clamped,
        };
        saveJson(ACTIVE_SESSION_KEY, updated);
        return updated;
      });
    },
    []
  );

  const updateQuestionsLocal = useCallback((questions: PublicQuestion[]) => {
    setActiveSessionState((prev) => {
      if (!prev) return prev;
      const updated: StoredActiveSession = {
        ...prev,
        questions,
        currentIndex: Math.min(prev.currentIndex, Math.max(0, questions.length - 1)),
      };
      saveJson(ACTIVE_SESSION_KEY, updated);
      return updated;
    });
  }, []);

  const setQuestionTimeLimitLocal = useCallback((limitSec: number) => {
    setActiveSessionState((prev) => {
      if (!prev) return prev;
      if (prev.questionTimeLimitSec === limitSec) return prev;
      const updated: StoredActiveSession = {
        ...prev,
        questionTimeLimitSec: limitSec,
      };
      saveJson(ACTIVE_SESSION_KEY, updated);
      return updated;
    });
  }, []);

  const updateQuestionRemainingLocal = useCallback((questionId: string, remainingSec: number) => {
    setActiveSessionState((prev) => {
      if (!prev) return prev;
      const currentMap = prev.questionRemainingSec ?? {};
      const nextVal = Math.max(0, remainingSec);
      if (currentMap[questionId] === nextVal) return prev;
      const updated: StoredActiveSession = {
        ...prev,
        questionRemainingSec: {
          ...currentMap,
          [questionId]: nextVal,
        },
      };
      saveJson(ACTIVE_SESSION_KEY, updated);
      return updated;
    });
  }, []);

  const setLastResult = useCallback((result: QuizResult | null) => {
    setLastResultState(result);
    saveJson(LAST_RESULT_KEY, result);
  }, []);

  const clearActiveSession = useCallback(() => {
    setActiveSessionState(null);
    saveJson(ACTIVE_SESSION_KEY, null);
  }, []);

  return (
    <QuizSessionContext.Provider
      value={{
        activeSession,
        lastResult,
        setActiveSession,
        updateDraftAnswerLocal,
        setCurrentIndexLocal,
        updateQuestionsLocal,
        setQuestionTimeLimitLocal,
        updateQuestionRemainingLocal,
        setLastResult,
        clearActiveSession,
      }}
    >
      {children}
    </QuizSessionContext.Provider>
  );
};

export function useQuizSession(): QuizSessionContextValue {
  const ctx = useContext(QuizSessionContext);
  if (!ctx) {
    throw new Error('useQuizSession must be used inside QuizSessionProvider');
  }
  return ctx;
}
