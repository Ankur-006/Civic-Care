import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Camera,
  MapPin,
  Mic,
  MicOff,
  Brain,
  AlertTriangle,
  CheckCircle2,
  Save,
  Send,
  ThumbsUp,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useNotifications } from '../context/NotificationContext';
import { useGeolocation } from '../hooks/useGeolocation';
import { useSpeech } from '../hooks/useSpeech';
import { useTheme } from '../context/ThemeContext';
import { saveOfflineComplaint } from '../services/offlineDb';
import { compressImageFile } from '../services/imageProcessor';
import { LiveCameraModal } from '../components/camera/LiveCameraModal';
import { CivicMap } from '../components/map/CivicMap';

export function ReportIssuePage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const { pushToast } = useNotifications();
  const { lowBandwidth } = useTheme();
  const { coords, setCoords, address, setAddress, locating, geoError, detectLocation, reverseGeocode } = useGeolocation();
  const { listening, speechError, startListening, stopListening } = useSpeech(language);

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [step, setStep] = useState(1);
  const [cameraOpen, setCameraOpen] = useState(() => searchParams.get('camera') === '1');
  const [meta, setMeta] = useState({ categories: [], wards: [] });

  const [photos, setPhotos] = useState([]);
  const [videoFile, setVideoFile] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [duplicates, setDuplicates] = useState([]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('cat-pothole');
  const [severity, setSeverity] = useState('medium');
  const [landmark, setLandmark] = useState('');
  const [wardId, setWardId] = useState('');
  const [affectedCitizensEstimate, setAffectedCitizensEstimate] = useState(5);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [blurSensitive, setBlurSensitive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/public/metadata').then((res) => setMeta(res)).catch(() => {});
    detectLocation();
  }, []);

  const runAiImageAnalysis = async (photoItem, hint = '') => {
    if (!user || !navigator.onLine) return;
    setAiLoading(true);
    try {
      const form = new FormData();
      form.append('image', photoItem.file);
      form.append('hintText', hint || title || photoItem.file.name);
      const res = await api.post('/ai/analyze-image', form);
      if (res.analysis) {
        setAiResult(res.analysis);
        if (!title) setTitle(res.analysis.suggestedTitle);
        if (!description) setDescription(res.analysis.suggestedDescription);
        if (res.analysis.suggestedCategoryId) setCategoryId(res.analysis.suggestedCategoryId);
        if (res.analysis.estimatedSeverity) setSeverity(res.analysis.estimatedSeverity);
      }
    } catch {
      // Never block reporting if AI service is unavailable
    } finally {
      setAiLoading(false);
    }
  };

  const handleConfirmCaptures = async ({ photos: captured, videoFile: vid }) => {
    if (captured?.length) {
      setPhotos((prev) => [...prev, ...captured]);
      await runAiImageAnalysis(captured[0]);
    }
    if (vid) setVideoFile(vid);
    if (step === 1) setStep(2);
  };

  const handleFileInput = async (e) => {
    const files = Array.from(e.target.files || []);
    for (const f of files.slice(0, 4)) {
      if (f.type.startsWith('image/')) {
        const comp = await compressImageFile(f, { lowBandwidth });
        const item = { ...comp, captureSource: 'gallery', capturedAt: new Date().toISOString() };
        setPhotos((prev) => [...prev, item]);
        await runAiImageAnalysis(item, f.name);
      }
    }
  };

  const checkDuplicatesBeforeSubmit = async () => {
    if (!user || !navigator.onLine) {
      setStep(3);
      return;
    }
    try {
      const res = await api.post('/ai/check-duplicates', {
        title,
        description,
        categoryId,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        imageHash: aiResult?.perceptualHash || null,
      });
      setDuplicates(res.candidates || []);
    } catch {
      setDuplicates([]);
    }
    setStep(3);
  };

  const handleEndorseDuplicate = async (dupId) => {
    try {
      await api.post(`/complaints/${dupId}/endorse`, {});
      pushToast({ title: 'Endorsed Existing Issue', message: 'Thank you for confirming this civic issue!', type: 'success' });
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    }
  };

  const submitComplaint = async ({ asDraft = false } = {}) => {
    setError('');
    if (!user) {
      navigate('/auth');
      return;
    }
    if (title.trim().length < 5) {
      setError('Issue title must be at least 5 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Detailed description must be at least 10 characters.');
      return;
    }

    setSubmitting(true);
    const idempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const payload = {
      idempotencyKey,
      title,
      description,
      categoryId,
      severity,
      isDraft: asDraft,
      isAnonymous,
      deviceLat: coords?.lat ?? null,
      deviceLng: coords?.lng ?? null,
      deviceAccuracyM: coords?.accuracy ?? null,
      address: address || null,
      landmark: landmark || null,
      wardId: wardId || null,
      affectedCitizensEstimate: Number(affectedCitizensEstimate) || 1,
      reportedAt: photos[0]?.capturedAt || new Date().toISOString(),
    };

    // Offline IndexedDB fallback
    if (!navigator.onLine) {
      const encodedImages = await Promise.all(
        photos.map(
          (p) =>
            new Promise((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve({ name: p.file.name, dataUrl: reader.result });
              reader.readAsDataURL(p.file);
            })
        )
      );
      await saveOfflineComplaint({
        payload,
        images: encodedImages,
        captureSource: photos[0]?.captureSource || 'camera',
      });
      setSubmitting(false);
      pushToast({
        title: 'Saved Offline',
        message: 'Stored safely in IndexedDB. It will sync automatically once online.',
        type: 'info',
      });
      navigate('/dashboard');
      return;
    }

    try {
      const res = await api.post('/complaints', payload);
      const cmpId = res.complaint.id;

      if (photos.length > 0 || videoFile) {
        const form = new FormData();
        form.append('stage', 'initial');
        form.append('captureSource', photos[0]?.captureSource || 'camera');
        form.append('blurSensitive', String(blurSensitive));
        photos.forEach((p) => form.append('files', p.file));
        if (videoFile) form.append('files', videoFile);
        await api.post(`/complaints/${cmpId}/media`, form);
      }

      pushToast({
        title: asDraft ? 'Draft Saved' : `Submitted: ${res.complaint.tracking_id}`,
        message: asDraft ? 'You can resume this draft from your dashboard.' : 'Routed to municipal department.',
        type: 'success',
      });
      navigate(`/track/${res.complaint.tracking_id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Smart Civic Issue Reporting</h1>
          <p className="text-sm text-slate-500">Live Camera • Auto Geo-Tagging • AI Triage • Offline-Ready</p>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold">
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setStep(n)}
              className={`px-3 py-1.5 rounded-full ${
                step === n ? 'bg-civic-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Step {n}
            </button>
          ))}
        </div>
      </div>

      {!user && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 text-sm flex items-center justify-between">
          <span>Sign in to submit complaints, upload evidence, and earn Civic Coins.</span>
          <button
            type="button"
            onClick={() => navigate('/auth')}
            className="bg-civic-600 text-white px-4 py-1.5 rounded-lg font-semibold text-xs"
          >
            Sign In
          </button>
        </div>
      )}

      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-sm font-medium">{error}</div>}

      {/* Step 1: Evidence Capture & Location */}
      {step === 1 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex items-center gap-2 bg-gradient-to-r from-civic-600 to-tealcare-600 text-white font-semibold px-5 py-3 rounded-xl shadow"
            >
              <Camera className="w-5 h-5" />
              <span>Open Live Camera</span>
            </button>

            <label className="inline-flex items-center gap-2 border border-slate-300 dark:border-slate-700 px-4 py-3 rounded-xl font-semibold text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-4 h-4" />
              <span>Upload from Gallery</span>
              <input type="file" accept="image/*" multiple onChange={handleFileInput} className="hidden" />
            </label>
          </div>

          {photos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {photos.map((p, idx) => (
                <div key={idx} className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                  <img src={p.previewUrl} alt={`Captured evidence ${idx + 1}`} className="w-full h-28 object-cover" />
                  <div className="px-2 py-1 text-[11px] bg-slate-50 dark:bg-slate-800 flex justify-between">
                    <span>{p.captureSource}</span>
                    <span>{p.qualityWarning ? '⚠ Dark' : '✓ Clear'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {aiLoading && (
            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 text-xs flex items-center gap-2">
              <Brain className="w-4 h-4 animate-pulse" /> Analyzing captured image with CivicCare AI...
            </div>
          )}

          {aiResult && (
            <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-xs space-y-1">
              <div className="font-bold text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                <Brain className="w-4 h-4" />
                AI Suggestion ({Math.round((aiResult.confidenceScore || 0.7) * 100)}% confidence • {aiResult.provider})
              </div>
              <div>
                Category: <strong>{aiResult.suggestedCategory}</strong> • Severity: <strong className="uppercase">{aiResult.estimatedSeverity}</strong> • Dept: <strong>{aiResult.recommendedDepartment}</strong>
              </div>
              <div className="text-slate-600 dark:text-slate-300">You can review and edit all suggested details in Step 2.</div>
            </div>
          )}

          {/* Location Picker */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-sm flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-civic-600" /> Issue Location (Click map to adjust pin)
              </h3>
              <button
                type="button"
                onClick={detectLocation}
                disabled={locating}
                className="text-xs font-semibold text-civic-600 hover:underline"
              >
                {locating ? 'Detecting GPS...' : 'Refresh GPS Location'}
              </button>
            </div>
            {geoError && <p className="text-xs text-amber-600">{geoError}</p>}

            <CivicMap
              height="260px"
              selectable
              selectedPos={coords}
              onSelectPosition={async (lat, lng) => {
                setCoords({ lat, lng, accuracy: 10 });
                await reverseGeocode(lat, lng);
              }}
              wards={meta.wards}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Address / Street</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  placeholder="Enter street or area name"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Nearby Landmark</label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  placeholder="e.g., Opposite City Hospital Gate"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="bg-civic-600 hover:bg-civic-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm"
            >
              Continue to Details →
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Details, Category, Voice Input */}
      {step === 2 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div>
            <label className="block text-xs font-semibold mb-1">Complaint Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              placeholder="Concise summary of the civic issue"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold">Detailed Description *</label>
              <button
                type="button"
                onClick={() =>
                  listening
                    ? stopListening()
                    : startListening((spoken) => setDescription((prev) => `${prev ? prev + ' ' : ''}${spoken}`))
                }
                className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg ${
                  listening ? 'bg-red-100 text-red-700 animate-pulse' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{listening ? 'Stop Voice' : 'Voice-to-Text'}</span>
              </button>
            </div>
            {speechError && <p className="text-xs text-amber-600 mb-1">{speechError}</p>}
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              placeholder="Describe safety impact, duration, and exact spot..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {meta.categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Severity Level</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical (Safety Hazard)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Municipal Ward (Optional)</label>
              <select
                value={wardId}
                onChange={(e) => setWardId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="">Auto-detect by GPS</option>
                {meta.wards.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-semibold mb-1">Estimated Affected Citizens</label>
              <input
                type="number"
                min={1}
                max={50000}
                value={affectedCitizensEstimate}
                onChange={(e) => setAffectedCitizensEstimate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} />
                <span>Report anonymously on public maps (masks name & exact pin)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={blurSensitive} onChange={(e) => setBlurSensitive(e.target.checked)} />
                <span>Privacy mode for public display</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-3 pt-2">
            <button type="button" onClick={() => setStep(1)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm">
              ← Back
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitComplaint({ asDraft: true })}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
              >
                <Save className="w-4 h-4" /> Save Draft
              </button>
              <button
                type="button"
                onClick={checkDuplicatesBeforeSubmit}
                className="bg-civic-600 hover:bg-civic-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm"
              >
                Check Duplicates & Review →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Duplicate Suggestions & Confirm Submit */}
      {step === 3 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          {duplicates.length > 0 ? (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 space-y-3">
              <div className="flex items-center gap-2 font-bold text-sm text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4" />
                Similar Existing Complaints Found Nearby
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                You can endorse an existing report instead of creating a duplicate, or proceed if your issue is distinct.
              </p>
              <div className="space-y-2">
                {duplicates.map((d) => (
                  <div key={d.id} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-xs">{d.trackingId} — {d.title}</div>
                      <div className="text-[11px] text-slate-500">
                        Match {Math.round(d.similarityScore * 100)}% ({d.reasons.join(', ')})
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleEndorseDuplicate(d.id)}
                      className="inline-flex items-center gap-1 bg-tealcare-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" /> Endorse ({d.endorsementCount})
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> No duplicate complaints detected nearby. Ready to submit!
            </div>
          )}

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1 text-sm">
            <div><strong>Title:</strong> {title}</div>
            <div><strong>Severity:</strong> <span className="uppercase">{severity}</span></div>
            <div><strong>Address:</strong> {address || 'GPS coordinates attached'} {landmark ? `(${landmark})` : ''}</div>
            <div><strong>Evidence:</strong> {photos.length} photo(s){videoFile ? ' + 1 video' : ''}</div>
          </div>

          <div className="flex justify-between">
            <button type="button" onClick={() => setStep(2)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm">
              ← Back
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitComplaint({ asDraft: false })}
              className="inline-flex items-center gap-2 bg-gradient-to-r from-civic-600 to-tealcare-600 text-white font-semibold px-6 py-3 rounded-xl shadow disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : 'Confirm & Submit Complaint'}</span>
            </button>
          </div>
        </div>
      )}

      <LiveCameraModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onConfirmCaptures={handleConfirmCaptures}
        gpsStatus={coords}
        onRequestGps={detectLocation}
      />
    </div>
  );
}

