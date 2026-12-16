import React, { useEffect, useState } from 'react';
import { Trophy, Award, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { DemoBadge } from '../components/ui/Badges';

export function LeaderboardPage() {
  const [data, setData] = useState({ leaderboard: [], myRewards: null });

  useEffect(() => {
    api.get('/gamification/leaderboard').then(setData).catch(() => {});
  }, []);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      <div className="text-center space-y-2">
        <Trophy className="w-10 h-10 text-amber-500 mx-auto" />
        <h1 className="text-2xl sm:text-3xl font-bold">CivicCare Citizen Leaderboard</h1>
        <p className="text-sm text-slate-500">
          Coins are awarded strictly for verified civic reports, accurate resolutions, and community endorsements—never spam.
        </p>
      </div>

      {data.myRewards && (
        <div className="rounded-2xl bg-gradient-to-r from-civic-600 to-tealcare-600 text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-lg">
          <div>
            <div className="text-xs uppercase opacity-80">Your Standing</div>
            <div className="text-2xl font-extrabold">{data.myRewards.level}</div>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase opacity-80">Verified Balance</div>
            <div className="text-3xl font-extrabold">{data.myRewards.coins} Coins</div>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.leaderboard.map((entry, idx) => (
            <div key={entry.id} className="px-5 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <span
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-extrabold text-sm ${
                    idx === 0
                      ? 'bg-amber-100 text-amber-700'
                      : idx === 1
                      ? 'bg-slate-200 text-slate-700'
                      : idx === 2
                      ? 'bg-orange-100 text-orange-700'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  #{idx + 1}
                </span>
                <div>
                  <div className="font-semibold text-sm flex items-center gap-2">
                    <span>{entry.full_name}</span>
                    <DemoBadge isDemo={entry.is_demo} />
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-tealcare-600" />
                    {entry.contribution_level} • {entry.ward_name || 'Municipal Zone'}
                  </div>
                </div>
              </div>
              <div className="font-extrabold text-civic-700 dark:text-civic-400 flex items-center gap-1">
                <Award className="w-4 h-4 text-amber-500" />
                {entry.reward_coins}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

