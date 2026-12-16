import React, { useEffect, useState } from 'react';
import { Flame, Layers, Filter } from 'lucide-react';
import { api } from '../services/api';
import { CivicMap } from '../components/map/CivicMap';
import { ComplaintCard } from '../components/complaints/ComplaintCard';

export function MapExplorerPage() {
  const [markers, setMarkers] = useState([]);
  const [meta, setMeta] = useState({ categories: [], wards: [] });
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('');
  const [wardId, setWardId] = useState('');
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showWards, setShowWards] = useState(true);

  const loadMarkers = async () => {
    const params = new URLSearchParams();
    if (categoryId) params.set('categoryId', categoryId);
    if (status) params.set('status', status);
    if (wardId) params.set('wardId', wardId);
    const res = await api.get(`/map/complaints?${params.toString()}`).catch(() => ({ markers: [] }));
    setMarkers(res.markers || []);
  };

  useEffect(() => {
    api.get('/public/metadata').then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    loadMarkers();
  }, [categoryId, status, wardId]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Live Civic Issue Map & Heatmap</h1>
          <p className="text-sm text-slate-500">Filter municipal complaints by category, status, and ward boundaries.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowHeatmap((h) => !h)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border ${
              showHeatmap ? 'bg-orange-600 text-white border-orange-600' : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            <Flame className="w-4 h-4" /> Heatmap
          </button>
          <button
            type="button"
            onClick={() => setShowWards((w) => !w)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border ${
              showWards ? 'bg-civic-600 text-white border-civic-600' : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            <Layers className="w-4 h-4" /> Ward Polygons
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="">All Categories</option>
            {meta.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In Progress</option>
          <option value="escalated">Escalated</option>
          <option value="resolved">Resolved</option>
        </select>

        <select
          value={wardId}
          onChange={(e) => setWardId(e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        >
          <option value="">All Wards</option>
          {meta.wards.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
      </div>

      <CivicMap
        markers={markers}
        wards={meta.wards}
        height="480px"
        showHeatmap={showHeatmap}
        showWards={showWards}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {markers.slice(0, 6).map((m) => (
          <ComplaintCard
            key={m.id}
            complaint={{
              ...m,
              tracking_id: m.trackingId,
              category_name: m.categoryName,
              department_name: m.departmentName,
              priority_score: m.priorityScore,
              endorsement_count: m.endorsementCount,
            }}
          />
        ))}
      </div>
    </div>
  );
}

