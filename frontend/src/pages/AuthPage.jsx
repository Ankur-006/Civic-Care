import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, KeyRound, Mail, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

const DEMO_USERS = [
  { label: 'Citizen (Aarav)', email: 'citizen@civiccare.demo', role: 'Citizen' },
  { label: 'PWD Officer', email: 'officer.pwd@civiccare.demo', role: 'Municipal Officer' },
  { label: 'Dept Admin', email: 'deptadmin@civiccare.demo', role: 'Department Admin' },
  { label: 'Super Admin', email: 'superadmin@civiccare.demo', role: 'Super Admin' },
];

export function AuthPage() {
  const { login, register, loginWithGoogleDemo } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // login | register | recover | reset
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const redirectForRole = (role) => {
    if (role === 'super_admin' || role === 'department_admin') navigate('/admin');
    else if (role === 'municipal_officer') navigate('/officer');
    else navigate('/dashboard');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const user = await login(email, password);
        redirectForRole(user.role);
      } else if (mode === 'register') {
        const res = await register({ email, password, fullName, phone });
        if (res.verificationTokenDevPreview) {
          await api.post('/auth/verify-email', { token: res.verificationTokenDevPreview }).catch(() => {});
        }
        redirectForRole(res.user.role);
      } else if (mode === 'recover') {
        const res = await api.post('/auth/recover-password', { email });
        if (res.resetTokenDevPreview) {
          setResetToken(res.resetTokenDevPreview);
          setMode('reset');
        }
        setInfo(
          res.resetTokenDevPreview
            ? `Recovery token generated (dev preview pre-filled). Enter your new password below.`
            : res.message
        );
      } else if (mode === 'reset') {
        await api.post('/auth/reset-password', { token: resetToken, newPassword: password });
        setInfo('Password updated! You can now sign in with your new password.');
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async (demoEmail) => {
    setError('');
    setBusy(true);
    try {
      const user = await login(demoEmail, 'CivicDemo#2026');
      redirectForRole(user.role);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setBusy(true);
    try {
      const user = await loginWithGoogleDemo('google.citizen@civiccare.demo', 'Google Citizen User');
      redirectForRole(user.role);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
      {/* Main Auth Form */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2 text-civic-700 dark:text-civic-400 font-bold text-xl">
          <ShieldCheck className="w-6 h-6" />
          <span>
            {mode === 'login' ? 'Sign In to CivicCare' : mode === 'register' ? 'Create Citizen Account' : 'Recover Password'}
          </span>
        </div>

        <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`px-3 py-1.5 rounded-lg ${mode === 'login' ? 'bg-civic-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`px-3 py-1.5 rounded-lg ${mode === 'register' ? 'bg-civic-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => setMode('recover')}
            className={`px-3 py-1.5 rounded-lg ${mode === 'recover' ? 'bg-civic-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
          >
            Forgot Password
          </button>
        </div>

        {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-medium">{error}</div>}
        {info && <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-medium">{info}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  placeholder="e.g., Rohan Verma"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone (Optional)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  placeholder="+91 98XXXXXXXX"
                />
              </div>
            </>
          )}

          {mode === 'reset' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Password Reset Token</label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                placeholder="Paste reset token"
              />
            </div>
          )}

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  placeholder="you@example.com"
                />
              </div>
            </div>
          )}

          {mode !== 'recover' && (
            <div>
              <label className="block text-xs font-semibold mb-1">{mode === 'reset' ? 'New Password' : 'Password'}</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  placeholder="Minimum 8 characters"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-gradient-to-r from-civic-600 to-tealcare-600 hover:from-civic-700 hover:to-tealcare-700 text-white font-semibold py-2.5 rounded-xl text-sm shadow-sm disabled:opacity-50"
          >
            {busy
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In'
              : mode === 'register'
              ? 'Create Account'
              : mode === 'reset'
              ? 'Update Password'
              : 'Send Recovery Link'}
          </button>
        </form>

        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          <span className="flex-shrink mx-3 text-xs text-slate-400">OR</span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={busy}
          className="w-full border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold py-2.5 rounded-xl text-sm"
        >
          Continue with Google OAuth
        </button>
      </div>

      {/* Clearly Marked Demo Role Switcher */}
      <div className="rounded-2xl border border-amber-300/60 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-6 space-y-4">
        <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold">
          <UserCheck className="w-5 h-5" />
          <span>Demonstration Accounts (Local/Demo Mode)</span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          For Smart India Hackathon & portfolio evaluation, explore all four RBAC dashboards using these clearly labeled demo accounts (auto-disabled in production unless explicitly enabled).
        </p>

        <div className="grid grid-cols-1 gap-2.5">
          {DEMO_USERS.map((d) => (
            <button
              key={d.email}
              type="button"
              disabled={busy}
              onClick={() => handleDemoLogin(d.email)}
              className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-civic-500 text-left transition-colors"
            >
              <div>
                <div className="font-semibold text-sm">{d.label}</div>
                <div className="text-xs text-slate-500">{d.email}</div>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-civic-50 text-civic-700 dark:bg-civic-900/40 dark:text-civic-300">
                {d.role}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

