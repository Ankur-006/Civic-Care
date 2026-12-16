import React, { useEffect, useState } from 'react';
import { Megaphone, Vote, Users, Calendar } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { ComplaintCard } from '../components/complaints/ComplaintCard';
import { DemoBadge } from '../components/ui/Badges';

export function CommunityPage() {
  const { user } = useAuth();
  const { pushToast } = useNotifications();
  const [hub, setHub] = useState({ surveys: [], announcements: [], campaigns: [] });
  const [complaints, setComplaints] = useState([]);

  const loadHub = async () => {
    const [h, c] = await Promise.all([
      api.get('/community').catch(() => ({ surveys: [], announcements: [], campaigns: [] })),
      api.get('/complaints?limit=9').catch(() => ({ complaints: [] })),
    ]);
    setHub(h);
    setComplaints(c.complaints || []);
  };

  useEffect(() => {
    loadHub();
  }, []);

  const handleVote = async (surveyId, option) => {
    if (!user) return pushToast({ title: 'Sign in required', message: 'Please sign in to vote.', type: 'info' });
    await api.post(`/community/surveys/${surveyId}/vote`, { selectedOption: option });
    pushToast({ title: 'Vote Recorded', message: `Voted for "${option}"`, type: 'success' });
    loadHub();
  };

  const handleJoinCampaign = async (campaignId) => {
    if (!user) return pushToast({ title: 'Sign in required', message: 'Please sign in to join.', type: 'info' });
    await api.post(`/community/campaigns/${campaignId}/join`, {});
    pushToast({ title: 'Joined Campaign', message: 'Thank you for volunteering!', type: 'success' });
    loadHub();
  };

  const handleEndorse = async (id) => {
    if (!user) return pushToast({ title: 'Sign in required', message: 'Sign in to endorse.', type: 'info' });
    await api.post(`/complaints/${id}/endorse`, {});
    loadHub();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold">Community Engagement Hub</h1>
        <p className="text-sm text-slate-500">Vote on municipal polls, join cleanliness drives, and endorse neighborhood issues.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Announcements */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-civic-600" /> Public Advisories
          </h2>
          {hub.announcements.map((a) => (
            <div key={a.id} className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900 text-xs space-y-1">
              <div className="flex justify-between items-center">
                <span className="font-bold text-civic-800 dark:text-civic-300">{a.title}</span>
                <DemoBadge isDemo={a.is_demo} />
              </div>
              <p className="text-slate-600 dark:text-slate-300">{a.body}</p>
            </div>
          ))}
        </div>

        {/* Civic Surveys */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Vote className="w-4 h-4 text-tealcare-600" /> Civic Ward Polls
          </h2>
          {hub.surveys.map((s) => (
            <div key={s.id} className="space-y-2 text-xs">
              <div className="font-semibold text-sm flex items-center justify-between">
                <span>{s.title}</span>
                <DemoBadge isDemo={s.isDemo} />
              </div>
              <p className="text-slate-500">{s.description}</p>
              <div className="space-y-1.5">
                {s.options.map((opt) => {
                  const count = s.votes?.find((v) => v.selected_option === opt)?.votes || 0;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleVote(s.id, opt)}
                      className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-civic-500 flex justify-between"
                    >
                      <span>{opt}</span>
                      <span className="font-bold text-civic-600">{count} votes</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Cleanliness Campaigns */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600" /> Cleanliness Campaigns
          </h2>
          {hub.campaigns.map((camp) => (
            <div key={camp.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-2">
              <div className="font-bold text-sm">{camp.title}</div>
              <p className="text-slate-500">{camp.description}</p>
              <div className="flex items-center justify-between text-slate-500">
                <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> {new Date(camp.event_date).toLocaleDateString()}</span>
                <span>{camp.participants_count} joined</span>
              </div>
              <button
                type="button"
                onClick={() => handleJoinCampaign(camp.id)}
                className="w-full bg-tealcare-600 hover:bg-tealcare-700 text-white py-2 rounded-lg font-semibold"
              >
                Join Campaign
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Endorse Active Issues */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold">Endorse Local Complaints</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {complaints.map((c) => (
            <ComplaintCard key={c.id} complaint={c} onEndorse={handleEndorse} />
          ))}
        </div>
      </div>
    </div>
  );
}

