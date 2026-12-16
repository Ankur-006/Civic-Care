import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldCheck,
  Camera,
  Bell,
  Sun,
  Moon,
  Globe,
  Menu,
  X,
  Accessibility,
  WifiOff,
  RefreshCw,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useNotifications } from '../../context/NotificationContext';
import { useOfflineSync } from '../../hooks/useOfflineSync';

export function Navbar() {
  const { user, logout } = useAuth();
  const { dark, toggleDark, highContrast, toggleHighContrast, textScale, setTextScale, lowBandwidth, toggleLowBandwidth } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { notifications, unreadCount, markRead, markAllRead, toasts } = useNotifications();
  const { online, pendingDrafts, syncing, syncNow } = useOfflineSync();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accOpen, setAccOpen] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  const dashboardPath =
    user?.role === 'super_admin' || user?.role === 'department_admin'
      ? '/admin'
      : user?.role === 'municipal_officer'
      ? '/officer'
      : '/dashboard';

  const navLinks = [
    { to: '/map', label: t('liveMap') },
    { to: '/track', label: t('trackComplaint') },
    { to: '/community', label: t('community') },
    { to: '/leaderboard', label: t('leaderboard') },
  ];

  return (
    <>
      {!online && (
        <div role="status" className="bg-amber-600 text-white text-xs sm:text-sm py-2 px-4 flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t('offlineBanner')}</span>
        </div>
      )}

      {online && pendingDrafts.length > 0 && (
        <div className="bg-sky-700 text-white text-xs sm:text-sm py-1.5 px-4 flex items-center justify-center gap-3">
          <span>{pendingDrafts.length} offline report(s) waiting to sync.</span>
          <button
            type="button"
            onClick={syncNow}
            disabled={syncing}
            className="inline-flex items-center gap-1 bg-white/20 hover:bg-white/30 px-2.5 py-0.5 rounded font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Now'}
          </button>
        </div>
      )}

      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 font-extrabold text-xl tracking-tight text-civic-700 dark:text-civic-400">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-civic-600 to-tealcare-600 text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <span>CivicCare</span>
          </Link>

          <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  location.pathname === link.to
                    ? 'bg-civic-50 text-civic-700 dark:bg-civic-900/40 dark:text-civic-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {link.label}
              </Link>
            ))}
            {user && (
              <Link
                to={dashboardPath}
                className={`px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  location.pathname === dashboardPath
                    ? 'bg-civic-50 text-civic-700 dark:bg-civic-900/40 dark:text-civic-300'
                    : 'text-civic-700 hover:bg-civic-50 dark:text-civic-300 dark:hover:bg-slate-800'
                }`}
              >
                {t('dashboard')}
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/report?camera=1"
              className="inline-flex items-center gap-1.5 bg-gradient-to-r from-civic-600 to-tealcare-600 hover:from-civic-700 hover:to-tealcare-700 text-white text-sm font-semibold px-3.5 py-2 rounded-xl shadow-sm transition-all"
            >
              <Camera className="w-4 h-4" />
              <span className="hidden sm:inline">{t('captureAndReport')}</span>
            </Link>

            {/* Language Selector */}
            <div className="hidden sm:flex items-center border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs">
              <Globe className="w-3.5 h-3.5 text-slate-500 mr-1" />
              <select
                aria-label="Select Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-transparent focus:outline-none text-slate-700 dark:text-slate-200 font-medium"
              >
                <option value="en" className="dark:bg-slate-900">EN</option>
                <option value="hi" className="dark:bg-slate-900">हिन्दी</option>
                <option value="bn" className="dark:bg-slate-900">বাংলা</option>
              </select>
            </div>

            {/* Accessibility Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label="Accessibility options"
                onClick={() => setAccOpen((o) => !o)}
                className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Accessibility className="w-4 h-4" />
              </button>
              {accOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-3 space-y-3 z-50 text-sm">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">Accessibility & Data</div>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>High Contrast</span>
                    <input type="checkbox" checked={highContrast} onChange={toggleHighContrast} />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Low-Bandwidth Mode</span>
                    <input type="checkbox" checked={lowBandwidth} onChange={toggleLowBandwidth} />
                  </label>
                  <div>
                    <div className="text-xs text-slate-500 mb-1">Text Size</div>
                    <div className="flex gap-1">
                      {['sm', 'md', 'lg', 'xl'].map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setTextScale(sz)}
                          className={`flex-1 py-1 rounded text-xs font-semibold border ${
                            textScale === sz
                              ? 'bg-civic-600 text-white border-civic-600'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {sz.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Dark/Light Toggle */}
            <button
              type="button"
              aria-label="Toggle dark mode"
              onClick={toggleDark}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications Bell */}
            {user && (
              <div className="relative">
                <button
                  type="button"
                  aria-label="Notifications"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[10px] font-bold px-1.5 rounded-full">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-3 z-50">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-sm">Notifications</span>
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs text-civic-600 hover:underline"
                      >
                        Mark all read
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">No notifications yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {notifications.slice(0, 12).map((n) => (
                          <div
                            key={n.id}
                            onClick={() => markRead(n.id)}
                            className={`p-2.5 rounded-lg text-xs cursor-pointer border ${
                              n.is_read
                                ? 'border-slate-100 dark:border-slate-800 opacity-75'
                                : 'border-civic-200 bg-civic-50/70 dark:border-civic-800 dark:bg-civic-900/20'
                            }`}
                          >
                            <div className="font-semibold">{n.title}</div>
                            <div className="text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Auth Button */}
            {user ? (
              <div className="hidden sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate(dashboardPath)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span className="max-w-[100px] truncate">{user.fullName.split(' ')[0]}</span>
                </button>
                <button
                  type="button"
                  aria-label="Sign out"
                  onClick={async () => {
                    await logout();
                    navigate('/');
                  }}
                  className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/auth"
                className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t('signIn')}
              </Link>
            )}

            <button
              type="button"
              aria-label="Toggle Menu"
              onClick={() => setMobileOpen((o) => !o)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 space-y-2">
            {navLinks.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {l.label}
              </Link>
            ))}
            {user ? (
              <>
                <Link
                  to={dashboardPath}
                  onClick={() => setMobileOpen(false)}
                  className="block py-2 text-sm font-semibold text-civic-600"
                >
                  {t('dashboard')}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                    navigate('/');
                  }}
                  className="block py-2 text-sm font-medium text-red-600"
                >
                  {t('signOut')}
                </button>
              </>
            ) : (
              <Link to="/auth" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-semibold text-civic-600">
                {t('signIn')}
              </Link>
            )}
          </div>
        )}
      </header>

      {/* Live Toast Notifications */}
      <div className="fixed bottom-20 right-4 z-50 space-y-2 max-w-sm">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="bg-slate-900 text-white dark:bg-slate-800 border border-slate-700 rounded-xl p-3 shadow-lg text-xs"
          >
            <div className="font-bold text-civic-400">{toast.title}</div>
            <div className="mt-0.5 text-slate-200">{toast.message}</div>
          </div>
        ))}
      </div>
    </>
  );
}

