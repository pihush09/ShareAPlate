import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Database,
  CheckCheck,
} from 'lucide-react';
import { Logo } from './Logo';
import { StatusBadge } from './StatusBadge';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';

export interface NavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface DashboardShellProps {
  title: string;
  subtitle?: string;
  navItems: NavItem[];
  children: React.ReactNode;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  title,
  subtitle,
  navItems,
  children,
}) => {
  const {
    isLiveSupabase,
    currentUser,
    currentOrg,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    logout,
  } = useAppData();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleLogout = async () => {
    await logout();
    showToast('Signed out', 'info');
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-brand-bg text-brand-ink flex flex-col">
      {/* Environment Banner */}
      {!isLiveSupabase && (
        <div className="bg-amber-950 text-amber-50 px-4 py-2 text-xs flex items-center gap-2">
          <Database className="h-3.5 w-3.5 text-brand-orange shrink-0" />
          <span>
            Supabase credentials are not configured. Set <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> in <code>.env.local</code>.
          </span>
        </div>
      )}

      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-emerald-100 lg:bg-white">
          <div className="p-5 border-b border-emerald-100">
            <Link to="/">
              <Logo size="sm" showTagline />
            </Link>
          </div>

          <div className="p-4 border-b border-emerald-50 bg-emerald-50/40">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
              {currentUser?.role || 'Account'}
            </p>
            <p className="mt-0.5 text-sm font-bold text-brand-ink truncate">
              {currentOrg?.name || currentUser?.full_name || 'Organization'}
            </p>
            <div className="mt-1.5 flex items-center gap-1.5">
              {currentOrg && <StatusBadge status={currentOrg.verification_status} />}
              {currentUser?.role === 'ADMIN' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-brand-forest">
                  <ShieldCheck className="h-3 w-3" /> Platform Admin
                </span>
              )}
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-brand-forest text-white shadow-sm'
                      : 'text-brand-muted hover:bg-emerald-50 hover:text-brand-forest'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.badge != null && item.badge > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-brand-orange/20 text-brand-orangeDark'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="p-3 border-t border-emerald-100 space-y-1">
            <Link
              to="/impact"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-brand-forest hover:bg-emerald-50"
            >
              View Public Impact & Analytics
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 transition"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/40"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative z-10 w-72 max-w-full bg-white h-full flex flex-col shadow-xl">
              <div className="p-4 flex items-center justify-between border-b border-emerald-100">
                <Logo size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = location.pathname === item.path;
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium ${
                        active
                          ? 'bg-brand-forest text-white'
                          : 'text-brand-muted hover:bg-emerald-50'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      {item.badge != null && item.badge > 0 && (
                        <span className="rounded-full bg-brand-orange/20 px-2 py-0.5 text-xs font-bold text-brand-orangeDark">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
              <div className="p-3 border-t border-emerald-100">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-emerald-100 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-lg p-2 text-brand-ink hover:bg-emerald-50"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-brand-ink truncate">{title}</h1>
                {subtitle && (
                  <p className="text-xs sm:text-sm text-brand-muted truncate">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-brand-ink hover:bg-emerald-50 transition"
                aria-label="Toggle notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-orange px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-12 w-80 sm:w-96 rounded-2xl border border-emerald-100 bg-white shadow-xl z-50 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-emerald-50 bg-emerald-50/40">
                    <span className="text-sm font-bold text-brand-ink">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-forest hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-brand-muted">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            void markNotificationRead(n.id);
                            setNotifOpen(false);
                            if (n.link_path) navigate(n.link_path);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-emerald-50/50 transition ${
                            !n.is_read ? 'bg-emerald-50/30' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-brand-ink">{n.title}</p>
                            {!n.is_read && (
                              <span className="h-2 w-2 rounded-full bg-brand-fresh shrink-0 mt-1" />
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-brand-muted leading-relaxed">
                            {n.message}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {new Date(n.created_at).toLocaleString()}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
};
