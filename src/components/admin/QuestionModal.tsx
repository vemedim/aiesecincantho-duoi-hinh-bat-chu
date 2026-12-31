import React, { useState, useRef } from 'react';
import { X, Upload, Plus, Trash2, Loader2, Image as ImageIcon, AlertCircle } from 'lucide-react';
import type { AdminQuestion } from '../../types/quiz';
import { adminUploadQuestionImage, adminUpsertQuestion } from '../../services/quizService';
import { AnswerLetterBoxes } from '../AnswerLetterBoxes';
import { computeWordLengths } from '../../utils/format';

interface QuestionModalProps {
  question: AdminQuestion | null;
  nextOrderIndex: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export const QuestionModal: React.FC<QuestionModalProps> = ({
  question,
  nextOrderIndex,
  onClose,
  onSaved,
}) => {
  const [imageUrl, setImageUrl] = useState(question?.image_url ?? '');
  const [promptHint, setPromptHint] = useState(question?.prompt_hint ?? '');
  const [correctAnswer, setCorrectAnswer] = useState(question?.correct_answer ?? '');
  const [acceptedAnswers, setAcceptedAnswers] = useState<string[]>(
    question?.accepted_answers ?? []
  );
  const [explanation, setExplanation] = useState(question?.explanation ?? '');
  const [explanationImageUrl, setExplanationImageUrl] = useState(
    question?.explanation_image_url ?? ''
  );
  const [variantDraft, setVariantDraft] = useState('');
  const [isActive, setIsActive] = useState(question?.is_active ?? true);

  const [uploading, setUploading] = useState(false);
  const [uploadingExpl, setUploadingExpl] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const explFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      const publicUrl = await adminUploadQuestionImage(file, 'puzzles');
      setImageUrl(publicUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải ảnh lên.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExplFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploadingExpl(true);
    try {
      const publicUrl = await adminUploadQuestionImage(file, 'explanations');
      setExplanationImageUrl(publicUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải ảnh giải thích lên.');
    } finally {
      setUploadingExpl(false);
      if (explFileInputRef.current) explFileInputRef.current.value = '';
    }
  };

  const addVariant = () => {
    const pieces = variantDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (pieces.length === 0) return;
    setAcceptedAnswers((prev) => Array.from(new Set([...prev, ...pieces])));
    setVariantDraft('');
  };

  const removeVariant = (target: string) => {
    setAcceptedAnswers((prev) => prev.filter((item) => item !== target));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!imageUrl.trim()) {
      setErrorMsg('Vui lòng tải lên hình ảnh hoặc nhập đường dẫn ảnh câu đố.');
      return;
    }
    if (!correctAnswer.trim()) {
      setErrorMsg('Vui lòng nhập đáp án đúng.');
      return;
    }

    // Include any uncommitted text typed in variantDraft
    const finalVariants = variantDraft.trim()
      ? Array.from(
          new Set([
            ...acceptedAnswers,
            ...variantDraft
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          ])
        )
      : acceptedAnswers;

    setSaving(true);
    try {
      await adminUpsertQuestion({
        id: question?.id ?? null,
        image_url: imageUrl.trim(),
        prompt_hint: promptHint.trim(),
        order_index: question?.order_index ?? nextOrderIndex,
        is_active: isActive,
        correct_answer: correctAnswer.trim(),
        accepted_answers: finalVariants,
        explanation: explanation.trim(),
        explanation_image_url: explanationImageUrl.trim(),
      });
      await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu câu hỏi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden my-8 animate-ce-pop">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 className="font-display text-xl font-bold text-slate-900">
            {question ? `Chỉnh sửa Câu #${question.order_index}` : 'Thêm câu hỏi mới'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium flex items-start gap-2">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Image Upload & Preview */}
          <div className="space-y-2.5">
            <label className="block text-sm font-bold text-slate-700">
              Hình ảnh câu đố <span className="text-red-500">*</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-44 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/40 flex items-center justify-center overflow-hidden p-2">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="Xem trước câu đố"
                    className="max-h-full max-w-full object-contain rounded-xl"
                  />
                ) : (
                  <div className="text-center text-slate-400 text-xs space-y-1.5">
                    <ImageIcon className="w-8 h-8 mx-auto text-blue-300" />
                    <p>Chưa có ảnh xem trước</p>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 px-4 rounded-xl bg-[#037EF3] hover:bg-[#0263C7] disabled:opacity-60 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tải ảnh lên...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>Tải ảnh từ máy tính</span>
                    </>
                  )}
                </button>
                <p className="text-xs text-slate-400">
                  Hỗ trợ PNG, JPG, WebP, GIF, SVG (tối đa 5MB). Ảnh sẽ tự lưu vào Supabase Storage.
                </p>
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Hoặc dán URL hình ảnh..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:border-[#037EF3] outline-none"
                />
              </div>
            </div>
          </div>

          {/* Primary Correct Answer */}
          <div>
            <label
              htmlFor="q_correct_answer"
              className="block text-sm font-bold text-slate-700 mb-1.5"
            >
              Đáp án đúng chính thức <span className="text-red-500">*</span>
            </label>
            <input
              id="q_correct_answer"
              type="text"
              required
              maxLength={200}
              value={correctAnswer}
              onChange={(e) => setCorrectAnswer(e.target.value)}
              placeholder="Ví dụ: Hoa hướng dương"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-[#037EF3] focus:ring-4 focus:ring-blue-100 outline-none font-semibold text-slate-900"
            />
            <p className="text-xs text-slate-400 mt-1">
              Hệ thống tự động bỏ qua chữ hoa/thường, khoảng trắng thừa và tự sinh ô chữ gợi ý cho người chơi.
            </p>
            {correctAnswer.trim() && (
              <div className="mt-2.5">
                <AnswerLetterBoxes
                  wordLengths={computeWordLengths(correctAnswer)}
                  value=""
                  compact
                />
              </div>
            )}
          </div>

          {/* Accepted Variants */}
          <div>
            <label
              htmlFor="q_variant_input"
              className="block text-sm font-bold text-slate-700 mb-1.5"
            >
              Các cách viết đáp án khác được chấp nhận{' '}
              <span className="text-slate-400 font-normal">(không bắt buộc)</span>
            </label>
            <div className="flex gap-2">
              <input
                id="q_variant_input"
                type="text"
                value={variantDraft}
                onChange={(e) => setVariantDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addVariant();
                  }
                }}
                placeholder="Nhập biến thể đáp án rồi nhấn Enter hoặc dấu phẩy..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#037EF3] outline-none text-sm"
              />
              <button
                type="button"
                onClick={addVariant}
                className="px-4 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#037EF3] font-bold text-sm inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Thêm
              </button>
            </div>
            {acceptedAnswers.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2.5">
                {acceptedAnswers.map((ans) => (
                  <span
                    key={ans}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold"
                  >
                    {ans}
                    <button
                      type="button"
                      onClick={() => removeVariant(ans)}
                      className="text-emerald-600 hover:text-red-600 cursor-pointer"
                      aria-label={`Xóa ${ans}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Explanation shown after submit */}
          <div className="space-y-3 p-4 rounded-2xl bg-amber-50/50 border border-amber-200/70">
            <div>
              <label
                htmlFor="q_explanation"
                className="block text-sm font-bold text-slate-800 mb-1.5"
              >
                Giải thích đáp án{' '}
                <span className="text-slate-400 font-normal">
                  (hiển thị cho người chơi sau khi nộp bài)
                </span>
              </label>
              <textarea
                id="q_explanation"
                rows={2}
                maxLength={1000}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Ví dụ: Hình bông hoa hướng về mặt trời → Hoa hướng dương!"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-[#037EF3] outline-none text-sm"
              />
            </div>

            {/* Optional Explanation Image Upload */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                Ảnh minh họa giải thích từng cụm{' '}
                <span className="text-slate-400 font-normal">(không bắt buộc)</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-3 items-center">
                <div className="h-28 rounded-xl border-2 border-dashed border-amber-200 bg-white flex items-center justify-center overflow-hidden p-1.5">
                  {explanationImageUrl ? (
                    <img
                      src={explanationImageUrl}
                      alt="Xem trước ảnh giải thích"
                      className="max-h-full max-w-full object-contain rounded-lg"
                    />
                  ) : (
                    <div className="text-center text-slate-400 text-[11px] space-y-1">
                      <ImageIcon className="w-6 h-6 mx-auto text-amber-300" />
                      <p>Chưa có ảnh giải thích</p>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <input
                    ref={explFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                    onChange={handleExplFileChange}
                    className="hidden"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={uploadingExpl}
                      onClick={() => explFileInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {uploadingExpl ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang tải...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Tải ảnh giải thích</span>
                        </>
                      )}
                    </button>
                    {explanationImageUrl && (
                      <button
                        type="button"
                        onClick={() => setExplanationImageUrl('')}
                        className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa ảnh</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={explanationImageUrl}
                    onChange={(e) => setExplanationImageUrl(e.target.value)}
                    placeholder="Hoặc dán URL ảnh giải thích..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:border-[#037EF3] outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Prompt Hint */}
          <div>
            <label htmlFor="q_hint" className="block text-sm font-bold text-slate-700 mb-1.5">
              Gợi ý ngắn hiển thị cho người chơi{' '}
              <span className="text-slate-400 font-normal">(không bắt buộc)</span>
            </label>
            <input
              id="q_hint"
              type="text"
              maxLength={200}
              value={promptHint}
              onChange={(e) => setPromptHint(e.target.value)}
              placeholder="Ví dụ: 3 tiếng, hoặc để trống nếu không cần gợi ý"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#037EF3] outline-none text-sm"
            />
          </div>

          {/* Active Toggle */}
          <label className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-100 cursor-pointer">
            <div>
              <div className="text-sm font-bold text-slate-800">Hiển thị câu hỏi trong bài quiz</div>
              <div className="text-xs text-slate-500">
                Tắt nếu bạn muốn tạm ẩn câu hỏi này mà chưa cần xóa.
              </div>
            </div>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-5 h-5 accent-[#037EF3] rounded cursor-pointer"
            />
          </label>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || uploading || uploadingExpl}
              className="px-6 py-2.5 rounded-xl bg-[#037EF3] hover:bg-[#0263C7] disabled:opacity-60 text-white font-bold text-sm shadow-sm flex items-center gap-2 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{question ? 'Lưu thay đổi' : 'Thêm câu hỏi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
