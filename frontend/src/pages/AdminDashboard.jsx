import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts';
import {
  Download,
  AlertTriangle,
  ShieldAlert,
  Brain,
  Sliders,
  Play,
  FileText,
} from 'lucide-react';
import { api, getAuthToken } from '../services/api';
import { useNotifications } from '../context/NotificationContext';
import { StatusBadge, SeverityBadge } from '../components/ui/Badges';

export function AdminDashboard() {
  const { pushToast, lastComplaintEvent } = useNotifications();
  const [overview, setOverview] = useState(null);
  const [predictions, setPredictions] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [meta, setMeta] = useState({ categories: [], departments: [], wards: [] });
  const [tab, setTab] = useState('analytics'); // analytics | assign | sla | audit
  const [assignForm, setAssignForm] = useState({ complaintId: '', departmentId: '', officerId: '', notes: '' });
  const [statusForm, setStatusForm] = useState({ complaintId: '', status: 'resolved', remarks: '' });
  const [slaForm, setSlaForm] = useState({ categoryId: 'cat-pothole', severity: 'high', targetHours: 24 });

  const loadAll = async () => {
    try {
      const [ov, pred, cmpRes, metaRes] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/ai/predictive-analytics'),
        api.get('/complaints?limit=30'),
        api.get('/public/metadata'),
      ]);
      setOverview(ov);
      setPredictions(pred);
      setComplaints(cmpRes.complaints || []);
      setMeta(metaRes);
    } catch (err) {
      pushToast({ title: 'Admin Load Error', message: err.message, type: 'error' });
    }
  };

  useEffect(() => {
    loadAll();
  }, [lastComplaintEvent]);

  const handleAdminStatusUpdate = async (e) => {
    e.preventDefault();
    if (!statusForm.complaintId) return;
    try {
      await api.patch(`/complaints/${statusForm.complaintId}/status`, {
        status: statusForm.status,
        remarks: statusForm.remarks,
      });
      pushToast({ title: 'Status Updated', message: `Complaint marked ${statusForm.status}.`, type: 'success' });
      setStatusForm({ complaintId: '', status: 'resolved', remarks: '' });
      loadAll();
    } catch (err) {
      pushToast({ title: 'Error', message: err.message, type: 'error' });
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!assignForm.complaintId || !assignForm.departmentId) return;
    try {
      await api.post(`/admin/complaints/${assignForm.complaintId}/assign`, {
        departmentId: assignForm.departmentId,
        officerId: assignForm.officerId || null,
        notes: assignForm.notes,
      });
      pushToast({ title: 'Assigned', message: 'Complaint routed successfully.', type: 'success' });
      loadAll();
    } catch (err) {
      pushToast({ title: 'Error', message: err.message, type: 'error' });
    }
  };

  const handleSlaUpdate = async (e) => {
    e.preventDefault();
    try {
      await api.put('/admin/sla-rules', slaForm);
      pushToast({ title: 'SLA Updated', message: 'Service level target saved.', type: 'success' });
      loadAll();
    } catch (err) {
      pushToast({ title: 'Error', message: err.message, type: 'error' });
    }
  };

  const handleEscalationSweep = async () => {
    const res = await api.post('/admin/escalations/sweep', {});
    pushToast({
      title: 'SLA Sweep Completed',
      message: `Checked ${res.checked} overdue item(s), escalated ${res.escalatedCount}.`,
      type: 'info',
    });
    loadAll();
  };

  const handleDownloadCsv = async () => {
    const res = await fetch(api.downloadUrl('/admin/export/csv'), {
      headers: { Authorization: `Bearer ${getAuthToken()}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'civiccare-complaints-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const m = overview?.verifiedMetrics || {};

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Municipal Administration & Command Center</h1>
          <p className="text-sm text-slate-500">Real-time SLA monitoring, department governance, predictive analytics & audit trails.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleEscalationSweep}
            className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-2 rounded-xl text-xs font-semibold"
          >
            <Play className="w-3.5 h-3.5" /> Run SLA Escalation Sweep
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 bg-civic-600 hover:bg-civic-700 text-white px-3.5 py-2 rounded-xl text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 border border-slate-300 dark:border-slate-700 px-3.5 py-2 rounded-xl text-xs font-semibold"
          >
            <FileText className="w-3.5 h-3.5" /> Print Monthly Report (PDF)
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total', val: m.totalComplaints ?? 0 },
          { label: 'Pending', val: m.pendingComplaints ?? 0, cls: 'text-amber-600' },
          { label: 'Resolved', val: m.resolvedComplaints ?? 0, cls: 'text-emerald-600' },
          { label: 'Critical', val: m.criticalComplaints ?? 0, cls: 'text-red-600' },
          { label: 'Overdue SLA', val: m.overdueComplaints ?? 0, cls: 'text-rose-600' },
          { label: 'CSAT Rating', val: `${m.citizenSatisfactionScore ?? 4.6}/5`, cls: 'text-civic-600' },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-[11px] uppercase font-semibold text-slate-500">{k.label}</div>
            <div className={`text-2xl font-extrabold mt-1 ${k.cls || ''}`}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs sm:text-sm font-semibold">
        {[
          { id: 'analytics', label: 'Analytics & AI Predictions' },
          { id: 'assign', label: 'Assign & Escalations' },
          { id: 'sla', label: 'SLA Rules & Fraud Queue' },
          { id: 'audit', label: 'Audit Logs' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl ${
              tab === t.id ? 'bg-civic-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'analytics' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="font-bold text-base mb-4">Department Performance (Verified Counts)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.departmentPerformance}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="total" name="Total" fill="#0284c7" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="resolved" name="Resolved" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="font-bold text-base mb-4">Monthly Complaint Trends</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={overview.monthlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="reported" stroke="#0284c7" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="resolved" stroke="#10b981" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Ward-wise Complaint Statistics */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="font-bold text-base mb-3">Ward-wise Complaint Statistics</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {(overview.wardStats || []).map((w) => (
                <div key={w.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                  <div className="font-bold text-civic-700 dark:text-civic-400">{w.ward_number}</div>
                  <div className="font-semibold truncate">{w.name}</div>
                  <div className="mt-2 flex justify-between text-slate-500">
                    <span>Total: <strong>{w.total_complaints}</strong></span>
                    <span>Fixed: <strong className="text-emerald-600">{w.resolved_complaints}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* AI Predictive Analytics (Explicitly distinguished from verified data) */}
          {predictions && (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-indigo-900 dark:text-indigo-200">
                  <Brain className="w-5 h-5" />
                  <span>AI Predictive Analytics & Hotspot Forecast</span>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200">
                  PREDICTION (NOT VERIFIED FACT)
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{predictions.disclaimer}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {predictions.hotspots.slice(0, 3).map((h, i) => (
                  <div key={i} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                    <div className="font-bold text-indigo-600">{h.riskLevel}</div>
                    <div className="font-semibold">{h.wardName} — {h.primaryCategory}</div>
                    <div className="text-slate-500">{h.incidentCount} clustered issue(s)</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'assign' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAssign} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-bold text-base">Assign / Reassign Complaint</h2>
            <div>
              <label className="block text-xs font-semibold mb-1">Complaint</label>
              <select
                required
                value={assignForm.complaintId}
                onChange={(e) => setAssignForm({ ...assignForm, complaintId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="">Select complaint...</option>
                {complaints.map((c) => (
                  <option key={c.id} value={c.id}>{c.tracking_id} — {c.title.slice(0, 42)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Department</label>
              <select
                required
                value={assignForm.departmentId}
                onChange={(e) => setAssignForm({ ...assignForm, departmentId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="">Select department...</option>
                {meta.departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Field Officer (Optional)</label>
              <select
                value={assignForm.officerId}
                onChange={(e) => setAssignForm({ ...assignForm, officerId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="">Department Triage</option>
                {(overview?.officers || []).map((o) => (
                  <option key={o.id} value={o.id}>{o.full_name} ({o.department_name})</option>
                ))}
              </select>
            </div>
            <button type="submit" className="w-full bg-civic-600 text-white py-2.5 rounded-xl text-sm font-semibold">
              Assign Complaint
            </button>
          </form>

          <form onSubmit={handleAdminStatusUpdate} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-bold text-base">Admin Status & Resolution Update</h2>
            <select
              required
              value={statusForm.complaintId}
              onChange={(e) => setStatusForm({ ...statusForm, complaintId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="">Select complaint...</option>
              {complaints.map((c) => (
                <option key={c.id} value={c.id}>{c.tracking_id} ({c.status}) — {c.title.slice(0, 32)}</option>
              ))}
            </select>
            <select
              value={statusForm.status}
              onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="acknowledged">Acknowledged</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="rejected">Rejected</option>
            </select>
            <input
              type="text"
              required
              value={statusForm.remarks}
              onChange={(e) => setStatusForm({ ...statusForm, remarks: e.target.value })}
              placeholder="Official resolution / status remarks..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
            />
            <button type="submit" className="w-full bg-tealcare-600 text-white py-2.5 rounded-xl text-sm font-semibold">
              Update Complaint Status
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="font-bold text-base flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600" /> Active Escalations
            </h2>
            {(overview?.escalations || []).length === 0 ? (
              <p className="text-xs text-slate-500">No escalations pending.</p>
            ) : (
              overview.escalations.map((e) => (
                <div key={e.id} className="p-3 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <Link to={`/track/${e.tracking_id}`} className="font-bold text-civic-600 hover:underline">{e.tracking_id}</Link>
                    <span className="ml-2 font-semibold">{e.title}</span>
                    <div className="text-slate-500 mt-0.5">{e.reason}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <SeverityBadge severity={e.severity} />
                    <StatusBadge status={e.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'sla' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSlaUpdate} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Sliders className="w-4 h-4 text-civic-600" /> Configure SLA Target Hours (Demo Policy)
            </h2>
            <select
              value={slaForm.categoryId}
              onChange={(e) => setSlaForm({ ...slaForm, categoryId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {meta.categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={slaForm.severity}
                onChange={(e) => setSlaForm({ ...slaForm, severity: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <input
                type="number"
                min={1}
                max={720}
                value={slaForm.targetHours}
                onChange={(e) => setSlaForm({ ...slaForm, targetHours: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <button type="submit" className="bg-civic-600 text-white px-5 py-2 rounded-xl text-sm font-semibold">
              Update SLA Rule
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="font-bold text-base flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" /> Human Review / Suspicious Evidence Queue
            </h2>
            {(overview?.suspiciousQueue || []).map((s) => (
              <div key={s.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs flex justify-between items-center">
                <div>
                  <Link to={`/track/${s.tracking_id}`} className="font-bold text-civic-600">{s.tracking_id}</Link> — {s.title}
                  {s.suspicious_reason && <div className="text-amber-600 mt-0.5">Signals: {s.suspicious_reason}</div>}
                </div>
                <StatusBadge status={s.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 overflow-x-auto">
          <h2 className="font-bold text-base mb-3">Immutable System Audit Logs</h2>
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Time</th>
                <th className="py-2 pr-4">Actor</th>
                <th className="py-2 pr-4">Action</th>
                <th className="py-2 pr-4">Resource</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(overview?.auditLogs || []).map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-4 text-slate-500">{new Date(log.created_at).toLocaleString()}</td>
                  <td className="py-2 pr-4">{log.actor_name || 'System'} ({log.actor_role || '-'})</td>
                  <td className="py-2 pr-4 font-mono font-semibold">{log.action}</td>
                  <td className="py-2 pr-4">{log.resource_type}: {log.resource_id?.slice(0, 12)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

