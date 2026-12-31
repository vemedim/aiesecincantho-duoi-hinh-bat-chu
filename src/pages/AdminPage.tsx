import React, { useEffect, useState, useCallback } from 'react';
import {
  Shield,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Users,
  Trophy,
  Settings,
  Image as ImageIcon,
  Images,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Search,
  Power,
  Loader2,
  AlertCircle,
  Save,
  Timer,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { QuestionModal } from '../components/admin/QuestionModal';
import { BulkUploadModal } from '../components/admin/BulkUploadModal';
import { AttemptDetailModal } from '../components/admin/AttemptDetailModal';
import {
  adminDeleteAllQuestions,
  adminDeleteAttempt,
  adminDeleteQuestion,
  adminGetParticipants,
  adminGetQuestions,
  adminGetSettings,
  adminReorderQuestions,
  adminUpdateSettings,
  getAdminSession,
  signInAdmin,
  signOutAdmin,
} from '../services/quizService';
import type { AdminParticipant, AdminQuestion, QuizSettings } from '../types/quiz';
import {
  exportParticipantsToCsv,
  exportParticipantsToExcel,
  formatDateTimeVN,
  formatDurationCompact,
} from '../utils/format';
import { isSupabaseConfigured } from '../lib/supabase';

type AdminTab = 'questions' | 'participants' | 'leaderboard' | 'settings';

export const AdminPage: React.FC = () => {
  const [adminUser, setAdminUser] = useState<{ email: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('questions');
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [participants, setParticipants] = useState<AdminParticipant[]>([]);
  const [settings, setSettings] = useState<QuizSettings | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Modals & filters
  const [editingQuestion, setEditingQuestion] = useState<AdminQuestion | null | undefined>(
    undefined
  );
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [inspectParticipant, setInspectParticipant] = useState<AdminParticipant | null>(null);
  const [searchParticipant, setSearchParticipant] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'in_progress'>('all');
  const [savingSettings, setSavingSettings] = useState(false);

  const showToast = (type: 'success' | 'error', text: string) => {
    setBannerMsg({ type, text });
    window.setTimeout(() => {
      setBannerMsg((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const loadAllAdminData = useCallback(async () => {
    setDataLoading(true);
    try {
      const [qList, pList, sData] = await Promise.all([
        adminGetQuestions(),
        adminGetParticipants(),
        adminGetSettings(),
      ]);
      setQuestions(qList);
      setParticipants(pList);
      setSettings(sData);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Không thể tải dữ liệu quản trị.'
      );
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    getAdminSession()
      .then((user) => {
        setAdminUser(user);
        if (user) {
          void loadAllAdminData();
        }
      })
      .finally(() => setAuthLoading(false));
  }, [loadAllAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const user = await signInAdmin(email, password);
      setAdminUser(user);
      await loadAllAdminData();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOutAdmin();
    setAdminUser(null);
    setEmail('');
    setPassword('');
  };

  const handleMoveQuestion = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= questions.length) return;
    const reordered = [...questions];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    const updatedWithIndex = reordered.map((q, idx) => ({ ...q, order_index: idx + 1 }));
    setQuestions(updatedWithIndex);
    try {
      await adminReorderQuestions(updatedWithIndex.map((q) => q.id));
      showToast('success', 'Đã cập nhật thứ tự câu hỏi.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Lỗi khi sắp xếp câu hỏi.');
      await loadAllAdminData();
    }
  };

  const handleDeleteQuestion = async (q: AdminQuestion) => {
    if (!window.confirm(`Xóa Câu #${q.order_index} (Đáp án: "${q.correct_answer}")?`)) return;
    try {
      await adminDeleteQuestion(q.id);
      await loadAllAdminData();
      showToast('success', 'Đã xóa câu hỏi.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Không thể xóa câu hỏi.');
    }
  };

  const handleDeleteAllQuestions = async () => {
    if (
      !window.confirm(
        `Xóa toàn bộ ${questions.length} câu hỏi hiện tại? Bạn có thể tải bộ ảnh câu đố mới ngay sau đó.`
      )
    ) {
      return;
    }
    try {
      await adminDeleteAllQuestions();
      await loadAllAdminData();
      showToast('success', 'Đã xóa toàn bộ câu hỏi.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Không thể xóa câu hỏi.');
    }
  };

  const handleDeleteParticipant = async (p: AdminParticipant) => {
    if (
      !window.confirm(
        `Xóa lượt chơi của "${p.player_name}"? Hành động này không thể hoàn tác.`
      )
    ) {
      return;
    }
    try {
      await adminDeleteAttempt(p.id);
      await loadAllAdminData();
      showToast('success', `Đã xóa lượt chơi của ${p.player_name}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Không thể xóa lượt chơi.');
    }
  };

  const handleQuickToggleQuiz = async () => {
    if (!settings) return;
    try {
      const next = await adminUpdateSettings({
        ...settings,
        is_quiz_open: !settings.is_quiz_open,
      });
      setSettings(next);
      showToast(
        'success',
        next.is_quiz_open ? 'Đã MỞ cổng bài quiz!' : 'Đã TẠM ĐÓNG cổng bài quiz.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const updated = await adminUpdateSettings(settings);
      setSettings(updated);
      showToast('success', 'Đã lưu cài đặt bài quiz thành công!');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Không thể lưu cài đặt.');
    } finally {
      setSavingSettings(false);
    }
  };

  // Derived stats
  const submittedParticipants = participants.filter((p) => p.status === 'submitted');
  const avgScore =
    submittedParticipants.length > 0
      ? (
          submittedParticipants.reduce((sum, p) => sum + p.score, 0) /
          submittedParticipants.length
        ).toFixed(1)
      : '0';
  const fastestDuration =
    submittedParticipants.length > 0
      ? Math.min(
          ...submittedParticipants
            .map((p) => p.duration_ms)
            .filter((d): d is number => d != null)
        )
      : null;

  const filteredParticipants = participants.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    const kw = searchParticipant.trim().toLowerCase();
    if (!kw) return true;
    return (
      p.player_name.toLowerCase().includes(kw) ||
      (p.member_code ?? '').toLowerCase().includes(kw)
    );
  });

  // Loading auth
  if (authLoading) {
    return (
      <Layout>
        <div className="min-h-[50vh] flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-[#037EF3]" />
          <span>Đang kiểm tra quyền quản trị...</span>
        </div>
      </Layout>
    );
  }

  // Login screen
  if (!adminUser) {
    return (
      <Layout>
        <div className="max-w-md mx-auto bg-white rounded-3xl border border-blue-100 shadow-lg p-6 sm:p-8 space-y-6 animate-ce-fade-up">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-900 text-[#FFC845] flex items-center justify-center shadow-sm">
              <Shield className="w-7 h-7" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Đăng nhập Quản trị
            </h1>
            <p className="text-sm text-slate-500">
              Chỉ tài khoản quản trị viên được phân quyền mới có thể quản lý câu hỏi và kết quả.
            </p>
          </div>

          {loginError && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium flex items-start gap-2">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="admin_email" className="block text-sm font-bold text-slate-700 mb-1.5">
                Email quản trị viên
              </label>
              <input
                id="admin_email"
                type="email"
                required={isSupabaseConfigured}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@aiesec.net"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-[#037EF3] focus:ring-4 focus:ring-blue-100 outline-none text-sm font-medium"
              />
            </div>

            <div>
              <label htmlFor="admin_password" className="block text-sm font-bold text-slate-700 mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="admin_password"
                  type={showPassword ? 'text' : 'password'}
                  required={isSupabaseConfigured}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-4 pr-11 py-3 rounded-xl border border-slate-200 focus:border-[#037EF3] focus:ring-4 focus:ring-blue-100 outline-none text-sm font-medium"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3.5 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {loginLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isSupabaseConfigured ? 'Đăng nhập' : 'Vào Quản trị (Chế độ Demo)'}</span>
            </button>
          </form>

          {!isSupabaseConfigured && (
            <p className="text-xs text-center text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
              Chế độ Demo cục bộ: bạn có thể nhấn thẳng nút trên để dùng thử đầy đủ trang quản trị
              mà chưa cần cấu hình Supabase.
            </p>
          )}
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 animate-ce-fade-up">
        {/* Top Admin Header */}
        <div className="bg-white rounded-3xl border border-blue-100 shadow-sm p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 text-[#FFC845] flex items-center justify-center shrink-0">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                Bảng điều khiển Quản trị
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                Đăng nhập: <strong>{adminUser.email}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {settings && (
              <button
                type="button"
                onClick={() => void handleQuickToggleQuiz()}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-colors cursor-pointer ${
                  settings.is_quiz_open
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                    : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                }`}
              >
                <Power className="w-4 h-4" />
                <span>{settings.is_quiz_open ? 'Quiz đang MỞ' : 'Quiz đang ĐÓNG'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              disabled={dataLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#037EF3] font-bold text-xs sm:text-sm cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin' : ''}`} />
              <span>Tải lại</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold text-xs sm:text-sm cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>

        {/* Toast Banner */}
        {bannerMsg && (
          <div
            className={`p-3.5 rounded-2xl text-sm font-semibold flex items-center gap-2 border ${
              bannerMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {bannerMsg.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0" />
            )}
            <span>{bannerMsg.text}</span>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              {
                id: 'questions',
                label: `Câu hỏi (${questions.length})`,
                icon: ImageIcon,
              },
              {
                id: 'participants',
                label: `Người tham gia (${participants.length})`,
                icon: Users,
              },
              {
                id: 'leaderboard',
                label: `Bảng xếp hạng (${submittedParticipants.length})`,
                icon: Trophy,
              },
              {
                id: 'settings',
                label: 'Cài đặt Quiz',
                icon: Settings,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#037EF3] text-white shadow-sm'
                    : 'bg-white border border-blue-100 text-slate-600 hover:bg-blue-50 hover:text-[#037EF3]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: QUESTIONS */}
        {activeTab === 'questions' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Danh sách câu hỏi ({questions.filter((q) => q.is_active).length} đang bật)
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Thêm, thay ảnh, chỉnh đáp án đúng & biến thể chấp nhận, hoặc sắp xếp thứ tự ngay
                  tại đây.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {questions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteAllQuestions()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs sm:text-sm cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Xóa tất cả</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowBulkModal(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-blue-50 hover:bg-blue-100 text-[#037EF3] font-bold text-xs sm:text-sm cursor-pointer"
                >
                  <Images className="w-4 h-4" />
                  <span>Thêm nhiều ảnh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingQuestion(null)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#FFC845] hover:bg-[#F5BA2E] text-[#024A94] font-extrabold text-xs sm:text-sm shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm 1 câu</span>
                </button>
              </div>
            </div>

            {questions.length === 0 ? (
              <div className="bg-white rounded-3xl border-2 border-dashed border-blue-200 p-8 sm:p-10 text-center space-y-4">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 text-[#037EF3] flex items-center justify-center">
                  <Images className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Chưa có hình câu đố nào
                  </h3>
                  <p className="text-sm text-slate-500 max-w-md mx-auto">
                    Tải bộ hình câu đố của bạn lên ngay (có thể chọn nhiều ảnh cùng lúc để thêm siêu
                    nhanh!).
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowBulkModal(true)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#037EF3] hover:bg-[#0263C7] text-white font-bold text-sm shadow-sm cursor-pointer"
                  >
                    <Images className="w-4 h-4" />
                    <span>Chọn nhiều ảnh cùng lúc</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingQuestion(null)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#FFC845] hover:bg-[#F5BA2E] text-[#024A94] font-extrabold text-sm shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Thêm từng câu</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className={`bg-white rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center gap-4 shadow-xs transition-opacity ${
                      q.is_active ? 'border-blue-100' : 'border-slate-200 opacity-65'
                    }`}
                  >
                    {/* Reorder controls */}
                    <div className="flex sm:flex-col items-center gap-1.5 shrink-0">
                      <span className="w-8 h-8 rounded-xl bg-blue-50 text-[#037EF3] font-extrabold text-sm flex items-center justify-center">
                        #{idx + 1}
                      </span>
                      <div className="flex sm:flex-col gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveQuestion(idx, -1)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 hover:text-[#037EF3] disabled:opacity-30 text-slate-600 cursor-pointer"
                          title="Đưa lên trên"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === questions.length - 1}
                          onClick={() => void handleMoveQuestion(idx, 1)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 hover:text-[#037EF3] disabled:opacity-30 text-slate-600 cursor-pointer"
                          title="Đưa xuống dưới"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Thumbnail */}
                    <img
                      src={q.image_url}
                      alt={`Câu ${idx + 1}`}
                      className="w-full sm:w-36 h-24 object-contain rounded-xl bg-slate-50 border border-slate-100 shrink-0"
                    />

                    {/* Details */}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">
                          Đáp án: <span className="text-[#037EF3]">{q.correct_answer}</span>
                        </span>
                        {!q.is_active && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-xs font-bold">
                            Đang ẩn
                          </span>
                        )}
                      </div>

                      {q.accepted_answers.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="text-slate-400 font-medium">Chấp nhận thêm:</span>
                          {q.accepted_answers.map((ans) => (
                            <span
                              key={ans}
                              className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 font-medium"
                            >
                              {ans}
                            </span>
                          ))}
                        </div>
                      )}

                      {q.prompt_hint && (
                        <p className="text-xs text-slate-500">Gợi ý: {q.prompt_hint}</p>
                      )}

                      {(q.explanation ||
                        (q.explanation_images && q.explanation_images.length > 0) ||
                        q.explanation_image_url) && (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800 bg-amber-50/70 border border-amber-100 rounded-lg px-2.5 py-1.5">
                          {q.explanation && (
                            <span className="line-clamp-2">💡 Giải thích: {q.explanation}</span>
                          )}
                          {(() => {
                            const imgCount =
                              q.explanation_images && q.explanation_images.length > 0
                                ? q.explanation_images.length
                                : q.explanation_image_url
                                ? 1
                                : 0;
                            return imgCount > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-200/70 text-amber-900 font-bold whitespace-nowrap">
                                🖼️ {imgCount} ảnh giải thích
                              </span>
                            ) : null;
                          })()}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingQuestion(q)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#037EF3] font-bold text-xs cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteQuestion(q)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs cursor-pointer"
                        title="Xóa câu hỏi"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PARTICIPANTS */}
        {activeTab === 'participants' && (
          <div className="space-y-5">
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white rounded-2xl border border-blue-100 p-4">
                <div className="text-xs font-bold text-slate-400 uppercase">Tổng lượt tham gia</div>
                <div className="font-display text-2xl font-bold text-slate-900 mt-1">
                  {participants.length}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-blue-100 p-4">
                <div className="text-xs font-bold text-slate-400 uppercase">Đã nộp bài</div>
                <div className="font-display text-2xl font-bold text-emerald-600 mt-1">
                  {submittedParticipants.length}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-blue-100 p-4">
                <div className="text-xs font-bold text-slate-400 uppercase">Điểm trung bình</div>
                <div className="font-display text-2xl font-bold text-[#037EF3] mt-1">
                  {avgScore}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-blue-100 p-4">
                <div className="text-xs font-bold text-slate-400 uppercase">Nhanh nhất</div>
                <div className="font-display text-2xl font-bold text-amber-600 mt-1 tabular-nums">
                  {fastestDuration != null && Number.isFinite(fastestDuration)
                    ? formatDurationCompact(fastestDuration)
                    : '--:--'}
                </div>
              </div>
            </div>

            {/* Filter + Export Bar */}
            <div className="bg-white rounded-3xl border border-blue-100 shadow-sm overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchParticipant}
                      onChange={(e) => setSearchParticipant(e.target.value)}
                      placeholder="Tìm tên hoặc mã thành viên..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-[#037EF3] outline-none"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as 'all' | 'submitted' | 'in_progress')
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 bg-white outline-none"
                  >
                    <option value="all">Tất cả trạng thái</option>
                    <option value="submitted">Đã nộp bài</option>
                    <option value="in_progress">Đang làm bài</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={participants.length === 0}
                    onClick={() => exportParticipantsToCsv(filteredParticipants)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 disabled:opacity-40 text-[#037EF3] font-bold text-xs sm:text-sm cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Xuất CSV (UTF-8)
                  </button>
                  <button
                    type="button"
                    disabled={participants.length === 0}
                    onClick={() => exportParticipantsToExcel(filteredParticipants)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-700 font-bold text-xs sm:text-sm cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Xuất Excel (.xls)
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                      <th className="py-3 px-4">Hạng</th>
                      <th className="py-3 px-4">Người chơi</th>
                      <th className="py-3 px-4">Mã TV</th>
                      <th className="py-3 px-4">Trạng thái</th>
                      <th className="py-3 px-4 text-right">Điểm</th>
                      <th className="py-3 px-4 text-right">Thời gian</th>
                      <th className="py-3 px-4">Nộp lúc</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredParticipants.map((p) => (
                      <tr key={p.id} className="hover:bg-blue-50/35">
                        <td className="py-3 px-4 font-bold text-slate-700">
                          {p.rank ? `#${p.rank}` : '—'}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{p.player_name}</td>
                        <td className="py-3 px-4 text-slate-500 font-mono text-xs">
                          {p.member_code || '—'}
                        </td>
                        <td className="py-3 px-4">
                          {p.status === 'submitted' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Đã nộp
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-xs font-bold">
                              <XCircle className="w-3.5 h-3.5" />
                              Đang làm
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-[#037EF3] tabular-nums">
                          {p.score}/{p.total_questions}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-600 tabular-nums">
                          {formatDurationCompact(p.duration_ms)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">
                          {formatDateTimeVN(p.submitted_at)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectParticipant(p)}
                              className="p-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#037EF3] cursor-pointer"
                              title="Xem chi tiết câu trả lời"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteParticipant(p)}
                              className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                              title="Xóa lượt chơi"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredParticipants.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400">
                          Chưa có dữ liệu người tham gia phù hợp.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ADMIN LEADERBOARD */}
        {activeTab === 'leaderboard' && (
          <div className="bg-white rounded-3xl border border-blue-100 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Bảng Xếp Hạng Chính Thức (Chỉ người đã nộp bài)
                </h2>
                <p className="text-xs text-slate-500">
                  Xếp hạng theo Tổng điểm giảm dần → Thời gian làm bài ngắn hơn xếp trên.
                </p>
              </div>
              <button
                type="button"
                disabled={submittedParticipants.length === 0}
                onClick={() => exportParticipantsToExcel(submittedParticipants)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-700 font-bold text-xs sm:text-sm cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Xuất Bảng Xếp Hạng (.xls)
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                    <th className="py-3.5 px-5 w-20">Hạng</th>
                    <th className="py-3.5 px-4">Người chơi</th>
                    <th className="py-3.5 px-4">Mã thành viên</th>
                    <th className="py-3.5 px-4 text-right">Điểm số</th>
                    <th className="py-3.5 px-5 text-right">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submittedParticipants.map((p) => (
                    <tr key={p.id} className="hover:bg-blue-50/40">
                      <td className="py-3.5 px-5 font-extrabold text-amber-600">#{p.rank}</td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">{p.player_name}</td>
                      <td className="py-3.5 px-4 text-xs font-mono text-slate-500">
                        {p.member_code || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-extrabold text-[#037EF3]">
                        {p.score}/{p.total_questions}
                      </td>
                      <td className="py-3.5 px-5 text-right font-semibold text-slate-600 tabular-nums">
                        {formatDurationCompact(p.duration_ms)}
                      </td>
                    </tr>
                  ))}
                  {submittedParticipants.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        Chưa có người chơi nào hoàn thành bài quiz.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {activeTab === 'settings' && settings && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-white rounded-3xl border border-blue-100 shadow-sm p-6 sm:p-8 space-y-6"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Cấu hình bài Quiz & Quy định chấm điểm
              </h2>
              <p className="text-sm text-slate-500">
                Thay đổi có hiệu lực ngay lập tức mà không cần chỉnh sửa code.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex items-start justify-between gap-4 p-4 rounded-2xl border border-slate-200 hover:border-blue-200 cursor-pointer">
                <div>
                  <div className="font-bold text-slate-900 text-sm">Mở bài Quiz cho người chơi</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Tắt khi chưa đến giờ Kick Off hoặc khi đã kết thúc nhận bài.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.is_quiz_open}
                  onChange={(e) => setSettings({ ...settings, is_quiz_open: e.target.checked })}
                  className="w-5 h-5 accent-[#037EF3] mt-0.5 cursor-pointer"
                />
              </label>

              <label className="flex items-start justify-between gap-4 p-4 rounded-2xl border border-slate-200 hover:border-blue-200 cursor-pointer">
                <div>
                  <div className="font-bold text-slate-900 text-sm">Công khai Bảng xếp hạng</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Chỉ hiển thị tên, điểm và thời gian — ẩn hoàn toàn mã thành viên.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.show_public_leaderboard}
                  onChange={(e) =>
                    setSettings({ ...settings, show_public_leaderboard: e.target.checked })
                  }
                  className="w-5 h-5 accent-[#037EF3] mt-0.5 cursor-pointer"
                />
              </label>

              <label className="flex items-start justify-between gap-4 p-4 rounded-2xl border border-slate-200 hover:border-blue-200 cursor-pointer">
                <div>
                  <div className="font-bold text-slate-900 text-sm">Bật ô nhập Mã thành viên</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Hiển thị thêm trường Mã thành viên ở bước đăng ký trước khi chơi.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.enable_member_code}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      enable_member_code: e.target.checked,
                      require_member_code: e.target.checked ? settings.require_member_code : false,
                    })
                  }
                  className="w-5 h-5 accent-[#037EF3] mt-0.5 cursor-pointer"
                />
              </label>

              <label
                className={`flex items-start justify-between gap-4 p-4 rounded-2xl border border-slate-200 ${
                  settings.enable_member_code
                    ? 'hover:border-blue-200 cursor-pointer'
                    : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <div>
                  <div className="font-bold text-slate-900 text-sm">Bắt buộc nhập Mã thành viên</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Chỉ áp dụng khi đã bật ô nhập Mã thành viên.
                  </div>
                </div>
                <input
                  type="checkbox"
                  disabled={!settings.enable_member_code}
                  checked={settings.require_member_code}
                  onChange={(e) =>
                    setSettings({ ...settings, require_member_code: e.target.checked })
                  }
                  className="w-5 h-5 accent-[#037EF3] mt-0.5 cursor-pointer"
                />
              </label>

              <label className="md:col-span-2 flex items-start justify-between gap-4 p-4 rounded-2xl border border-slate-200 hover:border-blue-200 cursor-pointer">
                <div>
                  <div className="font-bold text-slate-900 text-sm">
                    Chấp nhận đáp án không phân biệt dấu tiếng Việt
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Khi bật: “Hoa hướng dương” và “hoa huong duong” đều được tính đúng. Khi tắt:
                    phải khớp chính xác dấu tiếng Việt (vẫn bỏ qua viết hoa/thường & khoảng trắng
                    thừa).
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.ignore_diacritics}
                  onChange={(e) =>
                    setSettings({ ...settings, ignore_diacritics: e.target.checked })
                  }
                  className="w-5 h-5 accent-[#037EF3] mt-0.5 cursor-pointer"
                />
              </label>

              <label className="md:col-span-2 flex items-start justify-between gap-4 p-4 rounded-2xl border border-slate-200 hover:border-blue-200 cursor-pointer">
                <div>
                  <div className="font-bold text-slate-900 text-sm">
                    Hiển thị đáp án & giải thích cho người chơi sau khi nộp bài
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Khi bật: người chơi chỉ thấy đáp án đúng và lời giải thích ở trang Kết quả sau
                    khi đã nộp bài (tuyệt đối không lộ trong lúc chơi).
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.show_answers_after_submit ?? true}
                  onChange={(e) =>
                    setSettings({ ...settings, show_answers_after_submit: e.target.checked })
                  }
                  className="w-5 h-5 accent-[#037EF3] mt-0.5 cursor-pointer"
                />
              </label>

              {/* Per-question time limit (0 = unlimited, max 600s = 10 minutes) */}
              <div className="md:col-span-2 p-4 sm:p-5 rounded-2xl border border-blue-100 bg-blue-50/40 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#037EF3] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Timer className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">
                        Giới hạn thời gian mỗi câu (tối đa 10 phút)
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Đặt <strong>0 phút 0 giây</strong> để không giới hạn. Hết giờ mỗi câu sẽ tự
                        khóa đáp án câu đó và chuyển sang câu tiếp theo.
                      </div>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-white border border-blue-100 text-xs font-extrabold text-[#037EF3] whitespace-nowrap">
                    {(settings.question_time_limit_seconds ?? 0) > 0
                      ? `${Math.floor((settings.question_time_limit_seconds ?? 0) / 60)} phút ${
                          (settings.question_time_limit_seconds ?? 0) % 60
                        } giây / câu`
                      : 'Không giới hạn'}
                  </span>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'Không giới hạn', sec: 0 },
                    { label: '30 giây', sec: 30 },
                    { label: '45 giây', sec: 45 },
                    { label: '1 phút', sec: 60 },
                    { label: '2 phút', sec: 120 },
                    { label: '5 phút', sec: 300 },
                    { label: '10 phút', sec: 600 },
                  ].map((preset) => {
                    const active = (settings.question_time_limit_seconds ?? 0) === preset.sec;
                    return (
                      <button
                        key={preset.sec}
                        type="button"
                        onClick={() =>
                          setSettings({ ...settings, question_time_limit_seconds: preset.sec })
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#037EF3] text-white shadow-xs'
                            : 'bg-white border border-blue-100 text-slate-600 hover:bg-blue-50 hover:text-[#037EF3]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Minutes & Seconds inputs */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <label htmlFor="q_limit_min" className="text-xs font-bold text-slate-600">
                      Phút (0–10):
                    </label>
                    <input
                      id="q_limit_min"
                      type="number"
                      min={0}
                      max={10}
                      value={Math.floor((settings.question_time_limit_seconds ?? 0) / 60)}
                      onChange={(e) => {
                        const mins = Math.max(0, Math.min(10, parseInt(e.target.value, 10) || 0));
                        const currSec = (settings.question_time_limit_seconds ?? 0) % 60;
                        const total = mins === 10 ? 600 : mins * 60 + currSec;
                        setSettings({ ...settings, question_time_limit_seconds: total });
                      }}
                      className="w-20 px-3 py-2 rounded-xl border border-slate-200 bg-white focus:border-[#037EF3] outline-none text-sm font-bold text-center tabular-nums"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="q_limit_sec" className="text-xs font-bold text-slate-600">
                      Giây (0–59):
                    </label>
                    <input
                      id="q_limit_sec"
                      type="number"
                      min={0}
                      max={59}
                      disabled={Math.floor((settings.question_time_limit_seconds ?? 0) / 60) >= 10}
                      value={(settings.question_time_limit_seconds ?? 0) % 60}
                      onChange={(e) => {
                        const secs = Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0));
                        const currMin = Math.floor((settings.question_time_limit_seconds ?? 0) / 60);
                        const total = Math.min(600, currMin * 60 + secs);
                        setSettings({ ...settings, question_time_limit_seconds: total });
                      }}
                      className="w-20 px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400 focus:border-[#037EF3] outline-none text-sm font-bold text-center tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  Tiêu đề trang chủ
                </label>
                <input
                  type="text"
                  value={settings.title}
                  onChange={(e) => setSettings({ ...settings, title: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#037EF3] outline-none text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  Lời chào của Cê
                </label>
                <textarea
                  rows={2}
                  value={settings.greeting}
                  onChange={(e) => setSettings({ ...settings, greeting: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#037EF3] outline-none text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  Thông báo khi tạm đóng bài Quiz
                </label>
                <input
                  type="text"
                  value={settings.closed_message}
                  onChange={(e) => setSettings({ ...settings, closed_message: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#037EF3] outline-none text-sm"
                />
              </div>
            </div>

            {/* Customizable Result Messages (Win / Mid / Lose or Incomplete) */}
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Lời nhắn kết quả từ Cê sau khi nộp bài
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tùy chỉnh tiêu đề và nội dung hiển thị khi người chơi thắng, làm khá, hoặc thua /
                  không hoàn thành hết câu hỏi.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {/* Win / High Score */}
                <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 space-y-2.5">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-emerald-700">
                    🏆 Khi thắng / Điểm cao (từ 80% câu đúng trở lên)
                  </div>
                  <input
                    type="text"
                    value={settings.result_win_title ?? ''}
                    onChange={(e) => setSettings({ ...settings, result_win_title: e.target.value })}
                    placeholder="Tiêu đề khi thắng..."
                    className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white focus:border-[#037EF3] outline-none text-sm font-bold"
                  />
                  <textarea
                    rows={2}
                    value={settings.result_win_message ?? ''}
                    onChange={(e) =>
                      setSettings({ ...settings, result_win_message: e.target.value })
                    }
                    placeholder="Lời chúc từ Cê khi thắng..."
                    className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white focus:border-[#037EF3] outline-none text-sm"
                  />
                </div>

                {/* Mid Score */}
                <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-200/80 space-y-2.5">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-[#037EF3]">
                    ⭐ Khi làm khá tốt (từ 50% đến 79% câu đúng)
                  </div>
                  <input
                    type="text"
                    value={settings.result_mid_title ?? ''}
                    onChange={(e) => setSettings({ ...settings, result_mid_title: e.target.value })}
                    placeholder="Tiêu đề khi làm khá..."
                    className="w-full px-3.5 py-2 rounded-xl border border-blue-200 bg-white focus:border-[#037EF3] outline-none text-sm font-bold"
                  />
                  <textarea
                    rows={2}
                    value={settings.result_mid_message ?? ''}
                    onChange={(e) =>
                      setSettings({ ...settings, result_mid_message: e.target.value })
                    }
                    placeholder="Lời nhắn từ Cê khi làm khá..."
                    className="w-full px-3.5 py-2 rounded-xl border border-blue-200 bg-white focus:border-[#037EF3] outline-none text-sm"
                  />
                </div>

                {/* Lose / Incomplete */}
                <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-2.5">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-amber-800">
                    😅 Khi thua / điểm thấp (dưới 50%) hoặc không hoàn thành hết
                  </div>
                  <input
                    type="text"
                    value={settings.result_lose_title ?? ''}
                    onChange={(e) =>
                      setSettings({ ...settings, result_lose_title: e.target.value })
                    }
                    placeholder="Tiêu đề khi thua / chưa hoàn thành hết..."
                    className="w-full px-3.5 py-2 rounded-xl border border-amber-200 bg-white focus:border-[#037EF3] outline-none text-sm font-bold"
                  />
                  <textarea
                    rows={2}
                    value={settings.result_lose_message ?? ''}
                    onChange={(e) =>
                      setSettings({ ...settings, result_lose_message: e.target.value })
                    }
                    placeholder="Lời động viên từ Cê khi thua / chưa hoàn thành hết..."
                    className="w-full px-3.5 py-2 rounded-xl border border-amber-200 bg-white focus:border-[#037EF3] outline-none text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#037EF3] hover:bg-[#0263C7] disabled:opacity-60 text-white font-bold text-sm shadow-sm cursor-pointer"
              >
                {savingSettings ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Lưu cài đặt</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Add / Edit Question Modal */}
      {editingQuestion !== undefined && (
        <QuestionModal
          question={editingQuestion}
          nextOrderIndex={questions.length + 1}
          onClose={() => setEditingQuestion(undefined)}
          onSaved={async () => {
            await loadAllAdminData();
            showToast(
              'success',
              editingQuestion ? 'Đã cập nhật câu hỏi!' : 'Đã thêm câu hỏi mới!'
            );
          }}
        />
      )}

      {/* Bulk Multi-Image Upload Modal */}
      {showBulkModal && (
        <BulkUploadModal
          startOrderIndex={questions.length + 1}
          onClose={() => setShowBulkModal(false)}
          onSaved={async (count) => {
            await loadAllAdminData();
            showToast('success', `Đã thêm thành công ${count} câu hỏi mới!`);
          }}
        />
      )}

      {/* Inspect Participant Answers Modal */}
      {inspectParticipant && (
        <AttemptDetailModal
          participant={inspectParticipant}
          onClose={() => setInspectParticipant(null)}
        />
      )}
    </Layout>
  );
};
