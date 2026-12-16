import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Award, FileText, Download, RefreshCw, MapPin, User } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useOfflineSync } from '../hooks/useOfflineSync';
import { useNotifications } from '../context/NotificationContext';
import { ComplaintCard } from '../components/complaints/ComplaintCard';
import { downloadComplaintReceipt } from '../utils/receiptPdf';

export function CitizenDashboard() {
  const { user, refreshUser } = useAuth();
  const { pendingDrafts, syncNow, syncing } = useOfflineSync();
  const { pushToast, lastComplaintEvent } = useNotifications();

  const [myComplaints, setMyComplaints] = useState([]);
  const [nearby, setNearby] = useState([]);
  const [rewards, setRewards] = useState(null);
  const [tab, setTab] = useState('mine'); // mine | nearby | profile
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    preferredLanguage: user?.preferredLanguage || 'en',
  });

  const loadData = async () => {
    try {
      const [mineRes, pubRes, rewRes] = await Promise.all([
        api.get('/complaints?mine=true'),
        api.get('/complaints?limit=9'),
        api.get('/gamification/leaderboard'),
      ]);
      setMyComplaints(mineRes.complaints || []);
      setNearby(pubRes.complaints || []);
      setRewards(rewRes.myRewards || null);
    } catch {}
  };

  useEffect(() => {
    if (user) {
      loadData();
      setProfileForm({
        fullName: user.fullName || '',
        phone: user.phone || '',
        preferredLanguage: user.preferredLanguage || 'en',
      });
    }
  }, [user, lastComplaintEvent]);

  useEffect(() => {
    const onFocus = () => {
      if (user) loadData();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user]);

  const handleEndorse = async (id) => {
    try {
      await api.post(`/complaints/${id}/endorse`, {});
      loadData();
      pushToast({ title: 'Endorsed', message: 'Your support boosts complaint priority!', type: 'success' });
    } catch (err) {
      pushToast({ title: 'Notice', message: err.message, type: 'info' });
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.patch('/auth/me', profileForm);
      await refreshUser();
      pushToast({ title: 'Profile Saved', message: 'Your preferences were updated.', type: 'success' });
    } catch (err) {
      pushToast({ title: 'Error', message: err.message, type: 'error' });
    }
  };

  if (!user) return null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Welcome, {user.fullName}</h1>
          <p className="text-sm text-slate-500">
            Level: <strong className="text-tealcare-600">{user.contributionLevel}</strong> •{' '}
            <strong>{rewards?.coins ?? user.rewardCoins}</strong> Civic Coins
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/report?camera=1"
            className="inline-flex items-center gap-2 bg-gradient-to-r from-civic-600 to-tealcare-600 text-white font-semibold px-4 py-2.5 rounded-xl text-sm shadow"
          >
            <Camera className="w-4 h-4" /> Capture & Report
          </Link>
          <Link
            to="/report"
            className="inline-flex items-center gap-2 border border-slate-300 dark:border-slate-700 px-4 py-2.5 rounded-xl text-sm font-semibold"
          >
            Manual Form
          </Link>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">My Complaints</div>
          <div className="text-2xl font-extrabold mt-1">{myComplaints.length}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Resolved / Verified</div>
          <div className="text-2xl font-extrabold mt-1 text-emerald-600">
            {myComplaints.filter((c) => ['resolved', 'citizen_verified', 'closed'].includes(c.status)).length}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1"><Award className="w-3.5 h-3.5 text-amber-500" /> Civic Coins</div>
          <div className="text-2xl font-extrabold mt-1 text-civic-600">{rewards?.coins ?? user.rewardCoins}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Earned Badges</div>
          <div className="text-2xl font-extrabold mt-1">{rewards?.earnedAchievements?.length || 0}</div>
        </div>
      </div>

      {/* Offline Drafts Queue */}
      {pendingDrafts.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/20 p-4 flex items-center justify-between gap-3">
          <div className="text-sm">
            <strong>{pendingDrafts.length} Offline Report(s)</strong> stored locally on this device.
          </div>
          <button
            type="button"
            onClick={syncNow}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 bg-amber-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} /> Sync Now
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-sm font-semibold">
        {[
          { id: 'mine', label: 'My Complaints', icon: FileText },
          { id: 'nearby', label: 'Nearby Issues', icon: MapPin },
          { id: 'profile', label: 'Profile & Badges', icon: User },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl ${
              tab === t.id ? 'bg-civic-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <t.icon className="w-4 h-4" />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {tab === 'mine' && (
        <div className="space-y-4">
          {myComplaints.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
              You have not reported any complaints yet. Click <strong>Capture & Report</strong> to submit your first civic issue!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {myComplaints.map((c) => (
                <div key={c.id} className="space-y-2">
                  <ComplaintCard complaint={c} />
                  <button
                    type="button"
                    onClick={() => downloadComplaintReceipt(c)}
                    className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Receipt (PDF)
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'nearby' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {nearby.map((c) => (
            <ComplaintCard key={c.id} complaint={c} onEndorse={handleEndorse} />
          ))}
        </div>
      )}

      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveProfile} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-bold text-lg">Personal Profile & Preferences</h2>
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name</label>
              <input
                type="text"
                value={profileForm.fullName}
                onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone</label>
              <input
                type="text"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Preferred Language</label>
              <select
                value={profileForm.preferredLanguage}
                onChange={(e) => setProfileForm({ ...profileForm, preferredLanguage: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="en">English</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="bn">Bengali (বাংলা)</option>
              </select>
            </div>
            <button type="submit" className="bg-civic-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold">
              Save Preferences
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-bold text-lg">Achievements & Civic Coin History</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(rewards?.allAchievements || []).map((a) => {
                const earned = rewards?.earnedAchievements?.some((ea) => ea.id === a.id);
                return (
                  <div
                    key={a.id}
                    className={`p-3 rounded-xl border ${
                      earned ? 'border-tealcare-500 bg-teal-50/40 dark:bg-teal-950/20' : 'border-slate-200 dark:border-slate-800 opacity-60'
                    }`}
                  >
                    <div className="font-semibold text-sm">{a.title}</div>
                    <div className="text-xs text-slate-500">{a.description}</div>
                    <div className="text-[11px] font-bold mt-1 text-civic-600">{earned ? '✓ Unlocked' : `${a.points_threshold} Coins needed`}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

