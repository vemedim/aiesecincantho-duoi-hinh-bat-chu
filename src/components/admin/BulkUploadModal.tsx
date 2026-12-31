import React, { useState, useRef } from 'react';
import { X, Images, Trash2, Loader2, AlertCircle, Upload } from 'lucide-react';
import { adminUploadQuestionImage, adminUpsertQuestion } from '../../services/quizService';
import { AnswerLetterBoxes } from '../AnswerLetterBoxes';
import { computeWordLengths } from '../../utils/format';

interface BulkItem {
  localId: string;
  file: File;
  previewUrl: string;
  correctAnswer: string;
  acceptedText: string;
  explanation: string;
  promptHint: string;
}

interface BulkUploadModalProps {
  startOrderIndex: number;
  onClose: () => void;
  onSaved: (count: number) => Promise<void>;
}

export const BulkUploadModal: React.FC<BulkUploadModalProps> = ({
  startOrderIndex,
  onClose,
  onSaved,
}) => {
  const [items, setItems] = useState<BulkItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setErrorMsg(null);
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
    const validItems: BulkItem[] = [];
    const skipped: string[] = [];

    files.forEach((file) => {
      if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) {
        skipped.push(file.name);
        return;
      }
      validItems.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        correctAnswer: '',
        acceptedText: '',
        explanation: '',
        promptHint: '',
      });
    });

    if (skipped.length > 0) {
      setErrorMsg(
        `Đã bỏ qua ${skipped.length} file không hợp lệ hoặc lớn hơn 5MB: ${skipped.join(', ')}`
      );
    }

    setItems((prev) => [...prev, ...validItems]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const updateItem = (localId: string, patch: Partial<BulkItem>) => {
    setItems((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item))
    );
  };

  const removeItem = (localId: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.localId !== localId);
    });
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (items.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 hình ảnh câu đố.');
      return;
    }

    const missingIdx = items.findIndex((i) => !i.correctAnswer.trim());
    if (missingIdx !== -1) {
      setErrorMsg(`Vui lòng nhập đáp án đúng cho ảnh số #${missingIdx + 1}.`);
      return;
    }

    setSaving(true);
    setProgress({ current: 0, total: items.length });

    try {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        setProgress({ current: i + 1, total: items.length });
        const uploadedUrl = await adminUploadQuestionImage(item.file);
        const acceptedAnswers = item.acceptedText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        await adminUpsertQuestion({
          id: null,
          image_url: uploadedUrl,
          prompt_hint: item.promptHint.trim(),
          order_index: startOrderIndex + i,
          is_active: true,
          correct_answer: item.correctAnswer.trim(),
          accepted_answers: acceptedAnswers,
          explanation: item.explanation.trim(),
        });
      }

      items.forEach((i) => URL.revokeObjectURL(i.previewUrl));
      await onSaved(items.length);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Có lỗi xảy ra khi tải ảnh lên. Vui lòng thử lại.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl overflow-hidden my-6 animate-ce-pop">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#037EF3] flex items-center justify-center">
              <Images className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                Thêm nhiều hình câu đố cùng lúc
              </h3>
              <p className="text-xs text-slate-500">
                Chọn nhiều ảnh từ máy tính, điền đáp án cho từng hình rồi bấm Lưu tất cả.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSaveAll} className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium flex items-start gap-2">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Multi-file dropzone / picker */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              onChange={handleSelectFiles}
              className="hidden"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-6 px-4 rounded-2xl border-2 border-dashed border-blue-200 hover:border-[#037EF3] bg-blue-50/40 hover:bg-blue-50/80 transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-7 h-7 text-[#037EF3]" />
              <div className="text-sm font-bold text-[#037EF3]">
                Nhấn để chọn nhiều hình ảnh từ máy tính
              </div>
              <div className="text-xs text-slate-500">
                PNG, JPG, WebP, GIF, SVG • tối đa 5MB / ảnh
              </div>
            </button>
          </div>

          {/* Selected images list */}
          {items.length > 0 && (
            <div className="space-y-4">
              {items.map((item, idx) => (
                <div
                  key={item.localId}
                  className="rounded-2xl border border-blue-100 bg-slate-50/60 p-4 grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-4 items-start"
                >
                  <div className="space-y-2">
                    <div className="relative h-28 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden p-1.5">
                      <img
                        src={item.previewUrl}
                        alt={`Ảnh ${idx + 1}`}
                        className="max-h-full max-w-full object-contain rounded-lg"
                      />
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-[#037EF3] text-white text-[11px] font-bold">
                        #{startOrderIndex + idx}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => removeItem(item.localId)}
                      className="w-full py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Bỏ ảnh này
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Đáp án đúng <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={item.correctAnswer}
                        onChange={(e) => updateItem(item.localId, { correctAnswer: e.target.value })}
                        placeholder="Ví dụ: pool hoặc Hoa hướng dương"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-[#037EF3] outline-none text-sm font-semibold"
                      />
                    </div>

                    {item.correctAnswer.trim() && (
                      <AnswerLetterBoxes
                        wordLengths={computeWordLengths(item.correctAnswer)}
                        value=""
                        compact
                      />
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={item.acceptedText}
                        onChange={(e) =>
                          updateItem(item.localId, { acceptedText: e.target.value })
                        }
                        placeholder="Đáp án khác (cách nhau dấu phẩy)"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:border-[#037EF3] outline-none text-xs"
                      />
                      <input
                        type="text"
                        value={item.promptHint}
                        onChange={(e) => updateItem(item.localId, { promptHint: e.target.value })}
                        placeholder="Gợi ý ngắn (không bắt buộc)"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:border-[#037EF3] outline-none text-xs"
                      />
                    </div>

                    <input
                      type="text"
                      maxLength={1000}
                      value={item.explanation}
                      onChange={(e) => updateItem(item.localId, { explanation: e.target.value })}
                      placeholder="Giải thích đáp án sau khi nộp bài (không bắt buộc)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:border-[#037EF3] outline-none text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || items.length === 0}
              className="px-6 py-2.5 rounded-xl bg-[#037EF3] hover:bg-[#0263C7] disabled:opacity-50 text-white font-bold text-sm shadow-sm inline-flex items-center gap-2 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    Đang tải {progress.current}/{progress.total}...
                  </span>
                </>
              ) : (
                <span>Lưu tất cả ({items.length} câu)</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
