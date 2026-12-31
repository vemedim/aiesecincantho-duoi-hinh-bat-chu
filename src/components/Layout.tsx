import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Shield, Trophy, Gamepad2, FlaskConical } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

interface LayoutProps {
  children: React.ReactNode;
  hideNavLinks?: boolean;
}

export const Layout: React.FC<LayoutProps> = ({ children, hideNavLinks = false }) => {
  const location = useLocation();
  const isHome = location.pathname === '/';
  const isLeaderboard = location.pathname === '/leaderboard';
  const isAdmin = location.pathname.startsWith('/admin');

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EAF4FF] via-[#F7FBFF] to-[#FFFFFF]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-blue-100/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 group min-w-0">
            <img
              src="/ce-favicon.svg"
              alt="Cê"
              className="w-9 h-9 rounded-xl shadow-sm shrink-0 transition-transform duration-200 group-hover:scale-105"
            />
            <div className="leading-tight min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#037EF3] whitespace-nowrap">
                Kick Off Chặng 2
              </div>
              <div className="font-display text-sm sm:text-base font-bold text-slate-900 whitespace-nowrap truncate">
                Đố Em Bắt Được Cê?
              </div>
            </div>
          </Link>

          {!hideNavLinks && (
            <nav className="flex items-center gap-1.5 sm:gap-2">
              <Link
                to="/"
                aria-label="Thử thách"
                title="Thử thách"
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                  isHome
                    ? 'bg-[#037EF3] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-blue-50 hover:text-[#037EF3]'
                }`}
              >
                <Gamepad2 className="w-4 h-4" />
                <span className="hidden sm:inline">Thử thách</span>
              </Link>

              <Link
                to="/leaderboard"
                aria-label="Bảng xếp hạng"
                title="Bảng xếp hạng"
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                  isLeaderboard
                    ? 'bg-[#037EF3] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-blue-50 hover:text-[#037EF3]'
                }`}
              >
                <Trophy className="w-4 h-4" />
                <span className="hidden sm:inline">Bảng xếp hạng</span>
              </Link>

              <Link
                to="/admin"
                aria-label="Trang quản trị"
                title="Trang quản trị"
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                  isAdmin
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span className="hidden sm:inline">Quản trị</span>
              </Link>
            </nav>
          )}
        </div>

        {/* Subtle Demo Mode notice only when Supabase env is not yet configured */}
        {!isSupabaseConfigured && (
          <div className="bg-amber-50 border-t border-amber-200/80 px-4 py-1.5 text-center text-xs font-medium text-amber-800 flex items-center justify-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5 shrink-0 text-amber-600" />
            <span>
              Đang chạy chế độ <strong>Demo cục bộ</strong> (chưa cấu hình Supabase). Thêm{' '}
              <code className="bg-amber-100 px-1 rounded">.env</code> để kết nối cơ sở dữ liệu
              thực tế.
            </span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {children}
      </main>

      {/* Compact Footer */}
      <footer className="border-t border-blue-100/70 bg-white/60 py-5 text-center text-xs text-slate-500">
        <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            🦁 <strong>KICK OFF CHẶNG 2</strong> – Đuổi Hình Bắt Chữ: Đố Em Bắt Được Cê?
          </span>
          <span className="text-slate-400">Mini Game dành cho hoạt động AIESEC</span>
        </div>
      </footer>
    </div>
  );
};
