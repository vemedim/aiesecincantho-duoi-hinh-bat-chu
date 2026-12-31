import React from 'react';
import { splitGraphemes } from '../utils/format';

interface AnswerLetterBoxesProps {
  wordLengths: number[];
  value: string;
  onBoxClick?: () => void;
  compact?: boolean;
}

export const AnswerLetterBoxes: React.FC<AnswerLetterBoxesProps> = ({
  wordLengths,
  value,
  onBoxClick,
  compact = false,
}) => {
  if (!wordLengths || wordLengths.length === 0) return null;

  const totalLetters = wordLengths.reduce((sum, len) => sum + len, 0);
  const normalized = (value || '').normalize('NFC');
  const trimmedLeading = normalized.replace(/^\s+/, '');
  const hasSpaces = /\s/.test(trimmedLeading);

  // Map typed characters into each word group's slots without ever dropping characters
  const filledGrid: string[][] = wordLengths.map((len) => Array(len).fill(''));
  let activePos: { wordIdx: number; charIdx: number } | null = null;

  const typedWords = trimmedLeading ? trimmedLeading.split(/\s+/) : [];
  const typedWordGraphemes = typedWords.map((w) => splitGraphemes(w));

  // Align word-by-word ONLY when there are multiple word groups and the user's spaced words fit them;
  // otherwise flow all non-space graphemes continuously so no letter is ever dropped (e.g. typing "hé lô" into an 8-box word).
  const canWordAlign =
    wordLengths.length > 1 &&
    hasSpaces &&
    typedWords.length <= wordLengths.length &&
    typedWordGraphemes.every((chars, idx) => chars.length <= wordLengths[idx]);

  if (canWordAlign) {
    wordLengths.forEach((len, wIdx) => {
      const chars = typedWordGraphemes[wIdx] ?? [];
      for (let cIdx = 0; cIdx < len; cIdx++) {
        filledGrid[wIdx][cIdx] = chars[cIdx] ?? '';
      }
    });

    const lastWordIdx = Math.min(typedWords.length - 1, wordLengths.length - 1);
    const lastWordChars = typedWordGraphemes[lastWordIdx] ?? [];
    if (lastWordChars.length < wordLengths[lastWordIdx]) {
      activePos = { wordIdx: lastWordIdx, charIdx: lastWordChars.length };
    } else if (lastWordIdx + 1 < wordLengths.length) {
      activePos = { wordIdx: lastWordIdx + 1, charIdx: 0 };
    }
  } else {
    const allChars = splitGraphemes(trimmedLeading.replace(/\s+/g, ''));
    let cursor = 0;
    for (let wIdx = 0; wIdx < wordLengths.length; wIdx++) {
      for (let cIdx = 0; cIdx < wordLengths[wIdx]; cIdx++) {
        if (cursor < allChars.length) {
          filledGrid[wIdx][cIdx] = allChars[cursor];
        } else if (!activePos) {
          activePos = { wordIdx: wIdx, charIdx: cIdx };
        }
        cursor += 1;
      }
    }
  }

  const isLongAnswer = totalLetters >= 14;
  const boxSizeClass = compact
    ? 'w-7 h-8 text-xs rounded-lg'
    : isLongAnswer
    ? 'w-8 h-9 sm:w-10 sm:h-11 text-sm sm:text-base rounded-xl'
    : 'w-9 h-10 sm:w-11 sm:h-12 text-base sm:text-lg rounded-xl';

  return (
    <div
      onClick={onBoxClick}
      className={
        compact
          ? 'p-3 rounded-xl bg-blue-50/50 border border-blue-100 space-y-2 select-none'
          : 'py-1 cursor-text select-none'
      }
    >
      {compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-500">
          <span className="text-[#037EF3]">Xem trước ô chữ:</span>
          <span className="px-2 py-0.5 rounded-full bg-white border border-blue-100 text-slate-600">
            {totalLetters} ký tự
            {wordLengths.length > 1 ? ` • ${wordLengths.length} từ` : ''}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-2.5">
        {wordLengths.map((len, wIdx) => (
          <React.Fragment key={`word-${wIdx}`}>
            <div className="inline-flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
              {Array.from({ length: len }).map((_, cIdx) => {
                const char = filledGrid[wIdx][cIdx];
                const isFilled = Boolean(char);
                const isActive =
                  !compact && activePos?.wordIdx === wIdx && activePos?.charIdx === cIdx;

                return (
                  <div
                    key={`box-${wIdx}-${cIdx}`}
                    className={`${boxSizeClass} flex items-center justify-center font-extrabold uppercase transition-all duration-150 border-2 ${
                      isFilled
                        ? 'border-[#037EF3] bg-white text-[#025BB5] shadow-xs scale-[1.02]'
                        : isActive
                        ? 'border-[#037EF3] bg-white ring-2 ring-[#FFC845]/75'
                        : 'border-blue-200/90 bg-white/80 text-slate-300'
                    }`}
                  >
                    {isFilled ? char : ''}
                  </div>
                );
              })}
            </div>
            {wIdx < wordLengths.length - 1 && (
              <span
                aria-hidden="true"
                title="Dấu cách giữa các từ"
                className="inline-flex items-center justify-center px-1 text-blue-300 font-bold text-sm select-none"
              >
                ␣
              </span>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
