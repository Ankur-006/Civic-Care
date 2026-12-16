import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, Clock, Wrench, MapPin, AlertCircle } from 'lucide-react';
import { api } from '../services/api';
import { useNotifications } from '../context/NotificationContext';
import { StatusBadge, SeverityBadge, DemoBadge } from '../components/ui/Badges';
import { LiveCameraModal } from '../components/camera/LiveCameraModal';
import { useGeolocation } from '../hooks/useGeolocation';

export function OfficerDashboard() {
  const { pushToast, lastComplaintEvent } = useNotifications();
  const { coords, detectLocation } = useGeolocation();
  const [data, setData] = useState({ stats: {}, complaints: [], officer: null });
  const [selected, setSelected] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [nextStatus, setNextStatus] = useState('in_progress');
  const [evidenceStage, setEvidenceStage] = useState('after_work');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadDashboard = async () => {
    try {
      const res = await api.get('/officer/dashboard');
      setData(res);
    } catch (err) {
      pushToast({ title: 'Access Error', message: err.message, type: 'error' });
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [lastComplaintEvent]);

  const handleAccept = async (id) => {
    try {
      await api.post(`/officer/complaints/${id}/accept`, {});
      pushToast({ title: 'Assignment Accepted', message: 'Complaint moved to In Progress.', type: 'success' });
      loadDashboard();
    } catch (err) {
      pushToast({ title: 'Error', message: err.message, type: 'error' });
    }
  };

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    if (!selected) return;
    try {
      await api.patch(`/complaints/${selected.id}/status`, {
        status: nextStatus,
        remarks,
        expectedVersion: selected.version,
      });
      pushToast({ title: 'Status Updated', message: `${selected.tracking_id} → ${nextStatus}`, type: 'success' });
      setRemarks('');
      setSelected(null);
      loadDashboard();
    } catch (err) {
      pushToast({ title: 'Action Required', message: err.message, type: 'error' });
    }
  };

  const handleOfficerCaptures = async ({ photos, videoFile }) => {
    if (!selected || (!photos?.length && !videoFile)) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('stage', evidenceStage);
      form.append('captureSource', photos[0]?.captureSource || 'camera');
      if (coords?.lat) form.append('deviceLat', String(coords.lat));
      if (coords?.lng) form.append('deviceLng', String(coords.lng));
      photos.forEach((p) => form.append('files', p.file));
      if (videoFile) form.append('files', videoFile);
      await api.post(`/complaints/${selected.id}/media`, form);
      pushToast({
        title: 'Resolution Evidence Uploaded',
        message: `${evidenceStage.replace('_', ' ')} evidence attached to ${selected.tracking_id}.`,
        type: 'success',
      });
      loadDashboard();
    } catch (err) {
      pushToast({ title: 'Upload Failed', message: err.message, type: 'error' });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold">Municipal Officer Field Dashboard</h1>
        <p className="text-sm text-slate-500">
          {data.officer ? `${data.officer.designation} (${data.officer.employeeCode})` : 'Field Operations Queue'}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1"><Wrench className="w-4 h-4 text-civic-600" /> Assigned Queue</div>
          <div className="text-2xl font-extrabold mt-1">{data.stats?.totalAssigned || 0}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> Resolved by Me</div>
          <div className="text-2xl font-extrabold mt-1 text-emerald-600">{data.stats?.resolvedByMe || 0}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 flex items-center gap-1"><Clock className="w-4 h-4 text-red-600" /> SLA Overdue</div>
          <div className="text-2xl font-extrabold mt-1 text-red-600">{data.stats?.overdueCount || 0}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Complaint Queue */}
        <div className="lg:col-span-2 space-y-3">
          <h2 className="font-bold text-lg">Jurisdiction Work Queue</h2>
          {data.complaints.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-sm text-slate-500">
              No active complaints assigned to your jurisdiction right now.
            </div>
          ) : (
            data.complaints.map((c) => (
              <div
                key={c.id}
                className={`rounded-2xl border p-4 bg-white dark:bg-slate-900 transition-colors ${
                  selected?.id === c.id ? 'border-civic-600 ring-2 ring-civic-500/20' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-civic-700 dark:text-civic-400">{c.tracking_id}</span>
                    <DemoBadge isDemo={c.is_demo} />
                    <SeverityBadge severity={c.severity} />
                    <StatusBadge status={c.status} />
                  </div>
                  <span className="text-xs text-slate-500">
                    SLA: {c.sla_due_at ? new Date(c.sla_due_at).toLocaleString() : 'N/A'}
                  </span>
                </div>

                <h3 className="font-semibold text-base mt-2">{c.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{c.description}</p>
                <div className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" /> {c.address || c.ward_name || 'Location attached'}
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                  {!c.assigned_officer_id && (
                    <button
                      type="button"
                      onClick={() => handleAccept(c.id)}
                      className="px-3 py-1.5 rounded-lg bg-tealcare-600 text-white text-xs font-semibold"
                    >
                      Accept Assignment
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(c);
                      setNextStatus(c.status === 'assigned' ? 'in_progress' : 'resolved');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-civic-600 text-white text-xs font-semibold"
                  >
                    Manage & Upload Evidence
                  </button>
                  <Link
                    to={`/track/${c.tracking_id}`}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    Timeline
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Action & Resolution Evidence Drawer */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 h-fit sticky top-20 space-y-4">
          <h2 className="font-bold text-lg">Field Action Panel</h2>
          {!selected ? (
            <p className="text-xs text-slate-500">Select any complaint from your queue to capture resolution evidence or update its status.</p>
          ) : (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
                <div className="font-bold text-civic-600">{selected.tracking_id}</div>
                <div className="font-semibold mt-0.5">{selected.title}</div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold">Evidence Stage</label>
                <select
                  value={evidenceStage}
                  onChange={(e) => setEvidenceStage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="before_work">Before Repair Work</option>
                  <option value="ongoing_work">Ongoing Work</option>
                  <option value="after_work">After Repair Completed (Required to Resolve)</option>
                </select>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setCameraOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-2 bg-slate-900 dark:bg-slate-700 text-white py-2.5 rounded-xl text-xs font-semibold"
                >
                  <Camera className="w-4 h-4" />
                  <span>{uploading ? 'Uploading...' : 'Capture / Upload Geo-Tagged Photo'}</span>
                </button>
              </div>

              <form onSubmit={handleStatusUpdate} className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold mb-1">Update Status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="acknowledged">Acknowledged</option>
                    <option value="in_progress">In Progress</option>
                    <option value="awaiting_info">Request Additional Info</option>
                    <option value="resolved">Mark Resolved (Requires After Photo)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Official Officer Remarks</label>
                  <textarea
                    rows={3}
                    required
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Enter inspection findings or work completion summary..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                  />
                </div>

                {nextStatus === 'resolved' && (
                  <div className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 rounded-lg">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>Upload an "After Repair Completed" photo before submitting Resolved status.</span>
                  </div>
                )}

                <button type="submit" className="w-full bg-civic-600 hover:bg-civic-700 text-white py-2.5 rounded-xl text-sm font-semibold">
                  Save Status Update
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      <LiveCameraModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onConfirmCaptures={handleOfficerCaptures}
        gpsStatus={coords}
        onRequestGps={detectLocation}
        title={`Officer Evidence (${evidenceStage.replace('_', ' ')})`}
      />
    </div>
  );
}

