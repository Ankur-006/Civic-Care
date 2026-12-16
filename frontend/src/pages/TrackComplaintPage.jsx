import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Search,
  Download,
  ThumbsUp,
  RotateCcw,
  CheckCircle,
  Flag,
  MessageCircle,
  MapPin,
  FileSearch,
  AlertCircle,
  RefreshCw,
  Clock,
  ShieldCheck,
  Star,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { StatusBadge, SeverityBadge, DemoBadge } from '../components/ui/Badges';
import { ComplaintTimeline } from '../components/complaints/ComplaintTimeline';
import { BeforeAfterComparison } from '../components/camera/BeforeAfterComparison';
import { CivicMap } from '../components/map/CivicMap';
import { downloadComplaintReceipt } from '../utils/receiptPdf';

function safeDateStr(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString();
}

export function TrackComplaintPage() {
  const { idOrTracking } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { pushToast, lastComplaintEvent } = useNotifications();

  const [queryId, setQueryId] = useState(idOrTracking || 'CC-2026-DEMO01');
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');

  const [rating, setRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [commentText, setCommentText] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [reopenFiles, setReopenFiles] = useState([]);
  const [submittingAction, setSubmittingAction] = useState(false);

  const fetchComplaint = useCallback(async (targetId) => {
    const cleaned = String(targetId || '').trim();
    if (!cleaned) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    setNotFound(false);
    try {
      const res = await api.get(`/complaints/${encodeURIComponent(cleaned)}`);
      if (!res?.complaint) {
        setComplaint(null);
        setNotFound(true);
      } else {
        setComplaint(res.complaint);
        if (res.complaint.feedback?.rating) {
          setRating(res.complaint.feedback.rating);
        }
      }
    } catch (err) {
      setComplaint(null);
      if (err.status === 404) {
        setNotFound(true);
      } else {
        setError(err.message || 'Unable to load complaint details.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const target = idOrTracking ? decodeURIComponent(idOrTracking) : 'CC-2026-DEMO01';
    setQueryId(target);
    fetchComplaint(target);
  }, [idOrTracking, fetchComplaint]);

  // Real-time synchronization when authority or citizen updates this complaint
  useEffect(() => {
    if (!lastComplaintEvent || !complaint) return;
    if (
      lastComplaintEvent.id === complaint.id ||
      (lastComplaintEvent.trackingId &&
        complaint.tracking_id &&
        lastComplaintEvent.trackingId.toUpperCase() === complaint.tracking_id.toUpperCase())
    ) {
      fetchComplaint(complaint.tracking_id || complaint.id);
    }
  }, [lastComplaintEvent, complaint?.id, complaint?.tracking_id, fetchComplaint]);

  const handleSearch = (e) => {
    e.preventDefault();
    const trimmed = queryId.trim();
    if (!trimmed) return;
    navigate(`/track/${encodeURIComponent(trimmed)}`);
  };

  const handleVerifyResolution = async (verifiedResolved) => {
    if (!complaint || submittingAction) return;
    setSubmittingAction(true);
    try {
      if (!verifiedResolved && reopenFiles.length > 0) {
        const form = new FormData();
        form.append('stage', 'reopen');
        form.append('captureSource', 'gallery');
        reopenFiles.forEach((f) => form.append('files', f));
        await api.post(`/complaints/${complaint.id}/media`, form);
      }

      if (!verifiedResolved && complaint.status === 'rejected') {
        await api.patch(`/complaints/${complaint.id}/status`, {
          status: 'reopened',
          remarks: reopenReason || 'Citizen requested re-evaluation of rejected complaint.',
          expectedVersion: complaint.version,
        });
      } else {
        await api.post(`/complaints/${complaint.id}/feedback`, {
          rating,
          comment: verifiedResolved
            ? feedbackComment || 'Verified resolved by citizen.'
            : reopenReason || 'Issue still persists after resolution.',
          verifiedResolved,
        });
      }

      pushToast({
        title: verifiedResolved ? 'Resolution Verified (+50 Civic Coins)' : 'Complaint Reopened',
        message: verifiedResolved ? 'Thank you for confirming!' : 'Re-routed to the municipal team.',
        type: 'success',
      });
      setReopenReason('');
      setReopenFiles([]);
      setFeedbackComment('');
      await fetchComplaint(complaint.tracking_id || complaint.id);
    } catch (err) {
      pushToast({ title: 'Error', message: err.message, type: 'error' });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !complaint) return;
    try {
      await api.post(`/complaints/${complaint.id}/comments`, { body: commentText });
      setCommentText('');
      fetchComplaint(complaint.tracking_id || complaint.id);
    } catch (err) {
      pushToast({ title: 'Sign in required', message: err.message, type: 'info' });
    }
  };

  const handleFlagComment = async (commentId) => {
    try {
      await api.post(`/complaints/comments/${commentId}/flag`, { reason: 'Abusive or spam content' });
      pushToast({ title: 'Comment Flagged', message: 'Sent to moderators for review.', type: 'info' });
    } catch {}
  };

  const isOwner = Boolean(user && complaint && user.id === complaint.citizen_id);
  const safeHistory = Array.isArray(complaint?.history) ? complaint.history : [];
  const safeImages = Array.isArray(complaint?.images) ? complaint.images : [];
  const safeComments = Array.isArray(complaint?.comments) ? complaint.comments : [];

  const latestAuthorityRemark = [...safeHistory]
    .reverse()
    .find(
      (h) =>
        h.remarks &&
        (h.to_status === 'resolved' ||
          ['municipal_officer', 'department_admin', 'super_admin'].includes(h.changed_by_role))
    );

  const mapLat = complaint?.verified_lat ?? complaint?.device_lat;
  const mapLng = complaint?.verified_lng ?? complaint?.device_lng;
  const hasMapCoords = mapLat != null && mapLng != null && !Number.isNaN(Number(mapLat)) && !Number.isNaN(Number(mapLng));

  const mapMarker = hasMapCoords
    ? [
        {
          id: complaint.id,
          trackingId: complaint.tracking_id,
          title: complaint.title,
          status: complaint.status,
          severity: complaint.severity || 'medium',
          categoryName: complaint.category_name,
          lat: Number(mapLat),
          lng: Number(mapLng),
          isDemo: complaint.isDemo,
        },
      ]
    : [];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            aria-label="Complaint Tracking ID"
            value={queryId}
            onChange={(e) => setQueryId(e.target.value)}
            placeholder="Enter Tracking ID (e.g. CC-2026-DEMO01)"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <button type="submit" className="bg-civic-600 hover:bg-civic-700 text-white font-semibold px-5 py-2.5 rounded-xl text-sm">
          Track Status
        </button>
      </form>

      {loading && (
        <div role="status" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <RefreshCw className="w-7 h-7 text-civic-600 animate-spin mx-auto" />
          <p className="text-sm text-slate-500">Loading persisted complaint details...</p>
        </div>
      )}

      {!loading && notFound && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-4">
          <FileSearch className="w-12 h-12 text-slate-400 mx-auto" />
          <h2 className="text-xl font-bold">Complaint Not Found</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            No complaint record matched <span className="font-mono font-semibold">{queryId}</span>. Check the tracking ID or return to your dashboard.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/dashboard" className="bg-civic-600 text-white px-4 py-2 rounded-xl text-sm font-semibold">
              Go to Dashboard
            </Link>
            <Link to="/map" className="border border-slate-300 dark:border-slate-700 px-4 py-2 rounded-xl text-sm font-semibold">
              Explore Live Map
            </Link>
          </div>
        </div>
      )}

      {!loading && error && (
        <div role="alert" className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-red-700 dark:text-red-300 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchComplaint(queryId)}
            className="inline-flex items-center gap-1.5 bg-red-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}

      {!loading && !notFound && !error && complaint && (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-extrabold text-civic-700 dark:text-civic-400">
                  {complaint.tracking_id || complaint.id}
                </span>
                <DemoBadge isDemo={complaint.isDemo || complaint.is_demo} />
                <SeverityBadge severity={complaint.severity || 'medium'} />
                <StatusBadge status={complaint.status || 'submitted'} />
              </div>

              <div className="flex flex-wrap gap-2">
                {user && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.post(`/complaints/${complaint.id}/endorse`, {});
                      fetchComplaint(complaint.tracking_id || complaint.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" /> Endorse ({complaint.endorsement_count ?? 0})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => downloadComplaintReceipt(complaint)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" /> Download Receipt
                </button>
              </div>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold">{complaint.title}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">{complaint.description}</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl">
              <div><span className="text-slate-500">Category:</span> <strong>{complaint.category_name || 'Civic Issue'}</strong></div>
              <div><span className="text-slate-500">Department:</span> <strong>{complaint.department_name || 'Triage Queue'}</strong></div>
              <div>
                <span className="text-slate-500">Assigned Officer:</span>{' '}
                <strong>{complaint.officer_name || 'Pending Assignment'}</strong>
                {complaint.officer_designation ? ` (${complaint.officer_designation})` : ''}
              </div>
              <div><span className="text-slate-500">Priority & Severity:</span> <strong>{complaint.priority_score ?? 50}/100 ({(complaint.severity || 'medium').toUpperCase()})</strong></div>
              <div><span className="text-slate-500">Reported On:</span> <strong>{safeDateStr(complaint.reported_at || complaint.created_at) || 'N/A'}</strong></div>
              <div><span className="text-slate-500">Target SLA:</span> <strong>{safeDateStr(complaint.sla_due_at) || 'N/A'}</strong></div>
              <div><span className="text-slate-500">Ward:</span> <strong>{complaint.ward_name || 'Auto-detected'}</strong></div>
              <div><span className="text-slate-500">Location:</span> <strong>{complaint.address || 'Coordinates recorded'}{complaint.landmark ? ` (${complaint.landmark})` : ''}</strong></div>
              <div>
                <span className="text-slate-500">Resolved On:</span>{' '}
                <strong className={complaint.resolved_at ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                  {safeDateStr(complaint.resolved_at) || 'Not yet resolved'}
                </strong>
              </div>
            </div>

            {/* Authority Remarks / Resolution Summary */}
            {(latestAuthorityRemark || complaint.rejection_reason) && (
              <div className="p-4 rounded-xl border border-civic-200 dark:border-civic-900 bg-civic-50/60 dark:bg-civic-950/30 space-y-1">
                <div className="text-xs font-bold text-civic-800 dark:text-civic-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  {complaint.status === 'rejected' ? 'Rejection Reason' : 'Latest Authority Remarks & Resolution Summary'}
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {complaint.rejection_reason || latestAuthorityRemark?.remarks}
                </p>
                {latestAuthorityRemark?.created_at && (
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {safeDateStr(latestAuthorityRemark.created_at)}
                    {latestAuthorityRemark.changed_by_name ? ` • ${latestAuthorityRemark.changed_by_name}` : ''}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interactive Location Map */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-base flex items-center gap-2">
                <MapPin className="w-4 h-4 text-civic-600" /> Issue Location & Geo-Tag
              </h2>
              {hasMapCoords && (
                <span className="text-xs font-mono text-slate-500">
                  {Number(mapLat).toFixed(5)}, {Number(mapLng).toFixed(5)}
                </span>
              )}
            </div>
            {hasMapCoords ? (
              <CivicMap
                markers={mapMarker}
                center={[Number(mapLat), Number(mapLng)]}
                zoom={15}
                height="280px"
                showWards={false}
              />
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500">
                No GPS coordinates were attached to this report. Address: <strong>{complaint.address || 'Not specified'}</strong>
              </div>
            )}
          </div>

          {/* Original & Before/After Photographic Evidence */}
          {safeImages.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <BeforeAfterComparison images={safeImages} />
            </div>
          )}

          {/* Existing Submitted Citizen Feedback */}
          {complaint.feedback && (
            <div className="rounded-2xl border border-teal-200 dark:border-teal-900 bg-teal-50/40 dark:bg-teal-950/20 p-5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-teal-800 dark:text-teal-300">
                  Citizen Resolution Feedback
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  {complaint.feedback.rating}/5
                </span>
              </div>
              {complaint.feedback.comment && (
                <p className="text-sm text-slate-700 dark:text-slate-200">“{complaint.feedback.comment}”</p>
              )}
            </div>
          )}

          {/* Citizen Verification & Reopen Panel */}
          {isOwner && ['resolved', 'citizen_verified', 'closed', 'rejected'].includes(complaint.status) && (
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 p-6 space-y-4">
              <h3 className="font-bold text-base">
                {complaint.status === 'rejected' ? 'Dispute & Reopen Complaint' : 'Verify Municipal Resolution or Reopen'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {complaint.status !== 'rejected' && (
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold">Service Rating (1–5)</label>
                    <select
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>{n} Star{n > 1 ? 's' : ''}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                      placeholder="Feedback on repair quality..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                    <button
                      type="button"
                      disabled={submittingAction}
                      onClick={() => handleVerifyResolution(true)}
                      className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs font-semibold"
                    >
                      <CheckCircle className="w-4 h-4" /> Accept & Verify Resolution (+50 Coins)
                    </button>
                  </div>
                )}

                <div className="space-y-2">
                  <label className="block text-xs font-semibold">Issue Not Properly Resolved? Reopen Complaint</label>
                  <input
                    type="text"
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Explain what remains unresolved..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-civic-700 dark:text-civic-400 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{reopenFiles.length ? `${reopenFiles.length} reopen photo(s) attached` : 'Attach reopen photo (optional)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => setReopenFiles(Array.from(e.target.files || []))}
                      className="hidden"
                    />
                  </label>
                  <div>
                    <button
                      type="button"
                      disabled={submittingAction}
                      onClick={() => handleVerifyResolution(false)}
                      className="inline-flex items-center gap-1.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs font-semibold"
                    >
                      <RotateCcw className="w-4 h-4" /> Reopen Complaint
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Lifecycle Timeline */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <ComplaintTimeline currentStatus={complaint.status || 'submitted'} history={safeHistory} />
          </div>

          {/* Public Discussion */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="font-bold text-base flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-civic-600" /> Community Updates & Comments
            </h3>
            <div className="space-y-2.5">
              {safeComments.length === 0 ? (
                <p className="text-xs text-slate-500">No comments yet.</p>
              ) : (
                safeComments.map((cm) => (
                  <div key={cm.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm flex justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold">
                        {cm.author_name || 'Citizen'} {cm.is_official ? <span className="text-civic-600">(Official)</span> : ''}
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">{cm.body}</p>
                    </div>
                    {user && (
                      <button
                        type="button"
                        title="Report comment"
                        onClick={() => handleFlagComment(cm.id)}
                        className="text-slate-400 hover:text-red-500 self-start"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {user && (
              <form onSubmit={handleAddComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Add a helpful local update or comment..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
                <button type="submit" className="bg-civic-600 text-white px-4 py-2 rounded-xl text-xs font-semibold">
                  Post
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
