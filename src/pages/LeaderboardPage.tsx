import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Clock, RefreshCw, Search, ArrowLeft, Medal, EyeOff } from 'lucide-react';
import { Layout } from '../components/Layout';
import { CeMascot } from '../components/CeMascot';
import { getPublicLeaderboard, getQuizPublicState } from '../services/quizService';
import type { LeaderboardEntry } from '../types/quiz';
import { formatDurationCompact } from '../utils/format';

export const LeaderboardPage: React.FC = () => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [isPublic, setIsPublic] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setErrorMsg(null);
    try {
      const state = await getQuizPublicState();
      setIsPublic(state.show_public_leaderboard);
      if (state.show_public_leaderboard) {
        const data = await getPublicLeaderboard(100);
        setEntries(data);
      } else {
        setEntries([]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải bảng xếp hạng.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const filtered = entries.filter((e) =>
    e.player_name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const top3 = entries.slice(0, 3);

  return (
    <Layout>
      <div className="space-y-6 animate-ce-fade-up">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <CeMascot mood="celebrate" size="sm" animate={false} />
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Bảng Xếp Hạng
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                Xếp theo điểm số giảm dần • Bằng điểm ưu tiên thời gian hoàn thành nhanh hơn
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadLeaderboard(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-blue-100 hover:bg-blue-50 text-[#037EF3] font-bold text-sm shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#037EF3] hover:bg-[#0263C7] text-white font-bold text-sm shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Trang chủ</span>
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl border border-blue-100 p-12 text-center text-slate-500">
            Đang tải bảng xếp hạng...
          </div>
        ) : !isPublic ? (
          <div className="bg-white rounded-3xl border border-blue-100 p-10 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
              <EyeOff className="w-7 h-7" />
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Bảng xếp hạng đang tạm ẩn
            </h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Ban Tổ Chức đang giữ bí mật kết quả và sẽ công bố bảng vàng ngay sau khi kết thúc nhé!
            </p>
          </div>
        ) : errorMsg ? (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-red-700 text-sm font-medium">
            {errorMsg}
          </div>
        ) : entries.length === 0 ? (
          <div className="bg-white rounded-3xl border border-blue-100 p-10 text-center space-y-4">
            <CeMascot mood="wave" size="md" />
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Chưa có người chơi nào lên bảng vàng!
              </h2>
              <p className="text-sm text-slate-500">
                Hãy là người đầu tiên chinh phục thử thách của Cê nhé.
              </p>
            </div>
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#FFC845] hover:bg-[#F5BA2E] text-[#024A94] font-extrabold text-sm transition-colors"
            >
              Tham gia ngay
            </Link>
          </div>
        ) : (
          <>
            {/* Top 3 Podium Cards */}
            {top3.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {top3.map((entry) => {
                  const style =
                    entry.rank === 1
                      ? {
                          ring: 'border-[#FFC845] bg-gradient-to-b from-[#FFFBEB] to-white',
                          badge: 'bg-[#FFC845] text-[#024A94]',
                          label: '🥇 Quán quân',
                        }
                      : entry.rank === 2
                      ? {
                          ring: 'border-slate-300 bg-gradient-to-b from-slate-50 to-white',
                          badge: 'bg-slate-200 text-slate-700',
                          label: '🥈 Á quân',
                        }
                      : {
                          ring: 'border-amber-200 bg-gradient-to-b from-orange-50/50 to-white',
                          badge: 'bg-amber-100 text-amber-800',
                          label: '🥉 Hạng 3',
                        };

                  return (
                    <div
                      key={`${entry.rank}-${entry.player_name}`}
                      className={`rounded-3xl border-2 p-5 shadow-sm flex flex-col items-center text-center gap-2 ${style.ring}`}
                    >
                      <span className={`px-3 py-1 rounded-full text-xs font-extrabold ${style.badge}`}>
                        {style.label}
                      </span>
                      <div className="font-display text-lg font-bold text-slate-900 line-clamp-1">
                        {entry.player_name}
                      </div>
                      <div className="flex items-center gap-3 text-sm font-bold">
                        <span className="text-[#037EF3]">
                          {entry.score}/{entry.total_questions} điểm
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="inline-flex items-center gap-1 text-slate-600 tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          {formatDurationCompact(entry.duration_ms)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Full Ranking Table */}
            <div className="bg-white rounded-3xl border border-blue-100 shadow-sm overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                  <Trophy className="w-4 h-4 text-[#037EF3]" />
                  <span>Tổng số người hoàn thành: {entries.length}</span>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm tên người chơi..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#037EF3] outline-none text-sm"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                      <th className="py-3.5 px-4 sm:px-6 w-20">Hạng</th>
                      <th className="py-3.5 px-4">Người chơi</th>
                      <th className="py-3.5 px-4 text-right">Điểm số</th>
                      <th className="py-3.5 px-4 sm:px-6 text-right">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filtered.map((entry) => (
                      <tr
                        key={`${entry.rank}-${entry.player_name}-${entry.submitted_at}`}
                        className="hover:bg-blue-50/40 transition-colors"
                      >
                        <td className="py-3.5 px-4 sm:px-6 font-bold">
                          {entry.rank <= 3 ? (
                            <span className="inline-flex items-center gap-1 text-amber-600">
                              <Medal className="w-4 h-4" />#{entry.rank}
                            </span>
                          ) : (
                            <span className="text-slate-500">#{entry.rank}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-900">
                          {entry.player_name}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-[#037EF3] font-extrabold tabular-nums">
                            {entry.score}/{entry.total_questions}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 sm:px-6 text-right font-semibold text-slate-600 tabular-nums">
                          {formatDurationCompact(entry.duration_ms)}
                        </td>
                      </tr>
                    ))}
                    {filtered.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400">
                          Không tìm thấy người chơi phù hợp với từ khóa “{search}”.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </Layout>
  );
};
