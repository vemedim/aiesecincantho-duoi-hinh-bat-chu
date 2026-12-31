import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import type { AdminAttemptDetail, AdminParticipant } from '../../types/quiz';
import { adminGetAttemptDetails } from '../../services/quizService';
import { formatDurationCompact } from '../../utils/format';

interface AttemptDetailModalProps {
  participant: AdminParticipant;
  onClose: () => void;
}

export const AttemptDetailModal: React.FC<AttemptDetailModalProps> = ({
  participant,
  onClose,
}) => {
  const [details, setDetails] = useState<AdminAttemptDetail[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    adminGetAttemptDetails(participant.id)
      .then((rows) => {
        if (mounted) setDetails(rows);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [participant.id]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden animate-ce-pop">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              Chi tiết bài làm: {participant.player_name}
            </h3>
            <p className="text-xs text-slate-500">
              Điểm: <strong>{participant.score}/{participant.total_questions}</strong> • Thời gian:{' '}
              <strong>{formatDurationCompact(participant.duration_ms)}</strong>
              {participant.member_code ? ` • Mã TV: ${participant.member_code}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-3">
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-slate-500 text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-[#037EF3]" />
              <span>Đang tải chi tiết...</span>
            </div>
          ) : (
            details.map((item, idx) => (
              <div
                key={item.question_id}
                className={`p-3.5 rounded-2xl border flex items-center gap-4 ${
                  item.is_correct
                    ? 'bg-emerald-50/50 border-emerald-200/80'
                    : 'bg-slate-50 border-slate-200/80'
                }`}
              >
                <img
                  src={item.image_url}
                  alt={`Câu ${idx + 1}`}
                  className="w-16 h-12 object-contain rounded-lg bg-white border border-slate-200 shrink-0"
                />
                <div className="flex-1 min-w-0 text-sm">
                  <div className="font-bold text-slate-800">Câu {idx + 1}</div>
                  <div className="text-slate-600 truncate">
                    Trả lời:{' '}
                    <strong className={item.player_answer ? 'text-slate-900' : 'text-slate-400 italic'}>
                      {item.player_answer || '(Bỏ trống)'}
                    </strong>
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    Đáp án đúng: <span className="font-semibold text-[#037EF3]">{item.correct_answer}</span>
                  </div>
                </div>
                <div className="shrink-0">
                  {item.is_correct ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Đúng
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-700 text-xs font-bold">
                      <XCircle className="w-3.5 h-3.5" />
                      Sai
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
