import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Camera,
  Search,
  MapPin,
  Brain,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Building2,
  ChevronDown,
  ArrowRight,
  Star,
} from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { CivicMap } from '../components/map/CivicMap';
import { DemoBadge } from '../components/ui/Badges';

const FAQS = [
  {
    q: 'How does CivicCare Capture & Report work?',
    a: 'Click "Capture & Report" to open the inbuilt camera, snap a geo-tagged photo of a civic issue, review AI-suggested category and severity, verify the map pin, and receive an instant unique tracking ID.',
  },
  {
    q: 'Can I report an issue without internet or AI?',
    a: 'Yes! CivicCare works as an offline-capable PWA. Complaints and compressed photos captured offline are stored in IndexedDB with an idempotency key and sync automatically once connectivity returns.',
  },
  {
    q: 'How do I know the issue was genuinely fixed?',
    a: 'Municipal officers must upload geo-tagged after-repair photographs. Citizens can inspect the Before & After comparison slider and either verify closure or reopen the complaint.',
  },
  {
    q: 'Is my identity or home location exposed publicly?',
    a: 'Never. EXIF metadata is stripped on upload, original files are stored privately via signed URLs, and anonymous reports mask exact coordinates on public maps.',
  },
];

export function LandingPage() {
  const { t } = useLanguage();
  const [overview, setOverview] = useState(null);
  const [markers, setMarkers] = useState([]);
  const [meta, setMeta] = useState({ categories: [], departments: [], wards: [] });
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    Promise.all([
      api.get('/public/overview').catch(() => null),
      api.get('/map/complaints').catch(() => ({ markers: [] })),
      api.get('/public/metadata').catch(() => ({ categories: [], departments: [], wards: [] })),
    ]).then(([ov, mapRes, metaRes]) => {
      if (ov) setOverview(ov);
      if (mapRes?.markers) setMarkers(mapRes.markers);
      if (metaRes) setMeta(metaRes);
    });
  }, []);

  const stats = overview?.stats || {
    totalComplaints: 0,
    resolvedComplaints: 0,
    avgResolutionHours: 28.5,
    citizenSatisfactionScore: 4.6,
  };

  return (
    <div className="space-y-20 pb-12">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-sky-50 via-white to-teal-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="space-y-6"
          >
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-civic-100 text-civic-800 dark:bg-civic-900/50 dark:text-civic-300">
              <Brain className="w-3.5 h-3.5" />
              AI-Powered Municipal Grievance Redressal
            </span>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
              {t('heroTitle')}
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl">
              {t('heroSubtitle')}
            </p>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/report?camera=1"
                className="inline-flex items-center gap-2 bg-gradient-to-r from-civic-600 to-tealcare-600 hover:from-civic-700 hover:to-tealcare-700 text-white font-semibold px-6 py-3.5 rounded-xl shadow-lg shadow-civic-600/20 transition-all"
              >
                <Camera className="w-5 h-5" />
                <span>{t('captureAndReport')}</span>
              </Link>
              <Link
                to="/report"
                className="inline-flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold px-5 py-3.5 rounded-xl"
              >
                <span>{t('reportIssue')}</span>
              </Link>
              <Link
                to="/track"
                className="inline-flex items-center gap-2 text-civic-700 dark:text-civic-400 hover:bg-civic-50 dark:hover:bg-slate-800 font-semibold px-4 py-3.5 rounded-xl"
              >
                <Search className="w-4 h-4" />
                <span>{t('trackComplaint')}</span>
              </Link>
            </div>
          </motion.div>

          {/* Clean Civic Infrastructure SVG Illustration */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45 }}
            className="bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl"
          >
            <svg viewBox="0 0 480 300" className="w-full h-auto" role="img" aria-label="Smart Civic Infrastructure Illustration">
              <defs>
                <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#e0f2fe" />
                  <stop offset="100%" stopColor="#ccfbf1" />
                </linearGradient>
              </defs>
              <rect width="480" height="300" rx="20" fill="url(#sky)" />
              <rect x="36" y="110" width="76" height="140" rx="8" fill="#0284c7" opacity="0.85" />
              <rect x="128" y="75" width="90" height="175" rx="8" fill="#0369a1" />
              <rect x="234" y="95" width="84" height="155" rx="8" fill="#0d9488" />
              <rect x="334" y="130" width="108" height="120" rx="8" fill="#0f766e" opacity="0.9" />
              <rect x="20" y="248" width="440" height="20" rx="6" fill="#334155" />
              <line x1="40" y1="258" x2="440" y2="258" stroke="#f8fafc" strokeDasharray="16 12" strokeWidth="3" />
              {/* Geo Pin + Verified Badge */}
              <circle cx="388" cy="82" r="34" fill="#ffffff" />
              <path d="M388 60c-9 0-16 7-16 16 0 12 16 28 16 28s16-16 16-28c0-9-7-16-16-16z" fill="#0284c7" />
              <circle cx="388" cy="76" r="5" fill="#ffffff" />
              <rect x="56" y="34" width="190" height="38" rx="10" fill="#ffffff" />
              <circle cx="78" cy="53" r="9" fill="#10b981" />
              <text x="96" y="57" fontSize="12" fontWeight="700" fill="#0f172a">AI Triage • SLA Tracked</text>
            </svg>
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                <div className="text-lg font-bold text-civic-700 dark:text-civic-400">6h–7d</div>
                <div className="text-[11px] text-slate-500">Configurable SLA</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                <div className="text-lg font-bold text-tealcare-600">3 Langs</div>
                <div className="text-[11px] text-slate-500">EN • HI • BN</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                <div className="text-lg font-bold text-emerald-600">Offline</div>
                <div className="text-[11px] text-slate-500">PWA Auto-Sync</div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Platform Statistics */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Civic Reports', value: stats.totalComplaints, icon: ShieldAlert, color: 'text-civic-600' },
            { label: 'Issues Resolved', value: stats.resolvedComplaints, icon: CheckCircle2, color: 'text-emerald-600' },
            { label: 'Avg Resolution Time', value: `${stats.avgResolutionHours}h`, icon: Clock, color: 'text-amber-600' },
            { label: 'Citizen Satisfaction', value: `${stats.citizenSatisfactionScore}/5`, icon: Star, color: 'text-tealcare-600' },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</span>
                <item.icon className={`w-5 h-5 ${item.color}`} />
              </div>
              <div className="mt-2 text-2xl sm:text-3xl font-extrabold">{item.value}</div>
              <div className="mt-1 text-[11px] text-slate-400">Includes clearly tagged demo dataset</div>
            </div>
          ))}
        </div>
      </section>

      {/* Live Civic Issue Map */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">{t('liveMap')}</h2>
            <p className="text-sm text-slate-500">Live severity-coded municipal issues across wards (personal details masked).</p>
          </div>
          <Link to="/map" className="inline-flex items-center gap-1 text-sm font-semibold text-civic-600 hover:underline">
            Open Full Map Explorer <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <CivicMap markers={markers} wards={meta.wards} height="380px" />
      </section>

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-bold">{t('howItWorks')}</h2>
          <p className="text-sm text-slate-500 mt-2">End-to-end accountability from live camera capture to citizen-verified closure.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {[
            { step: '01', title: 'Capture & Geo-Tag', desc: 'Snap a live photo with automatic GPS coordinates & ward matching.' },
            { step: '02', title: 'AI Triage & Dedupe', desc: 'AI suggests category, priority & warns if a nearby report already exists.' },
            { step: '03', title: 'Auto-Route & SLA', desc: 'Dispatched to the right municipal officer with countdown escalation.' },
            { step: '04', title: 'Before/After Verify', desc: 'Inspect repair photo proof, verify resolution & earn Civic Coins.' },
          ].map((s) => (
            <div key={s.step} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="text-xs font-extrabold text-tealcare-600 mb-2">STEP {s.step}</div>
              <h3 className="font-bold text-base mb-1">{s.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Complaint Categories & Departments */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
        <div className="space-y-4">
          <h2 className="text-2xl font-bold">{t('categoriesTitle')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {meta.categories.map((cat) => (
              <div key={cat.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                <div className="font-semibold text-sm">{cat.name}</div>
                <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">{cat.description}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-2xl font-bold">Municipal Departments</h2>
          <div className="space-y-3">
            {meta.departments.map((d) => (
              <div key={d.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-start gap-3">
                <Building2 className="w-5 h-5 text-civic-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-sm">{d.name} ({d.code})</div>
                  <div className="text-xs text-slate-500 mt-0.5">{d.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recently Resolved Issues & Citizen Feedback */}
      {overview?.recentResolved?.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h2 className="text-2xl font-bold">{t('resolvedTitle')}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {overview.recentResolved.map((item) => (
              <div key={item.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-emerald-600">{item.tracking_id}</span>
                  <DemoBadge isDemo={item.is_demo} />
                </div>
                <h3 className="font-semibold text-sm">{item.title}</h3>
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {item.address || item.department_name}
                </div>
                {item.citizen_feedback && (
                  <blockquote className="text-xs italic bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 p-2.5 rounded-lg">
                    “{item.citizen_feedback}” — {item.rating}/5 ★
                  </blockquote>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* FAQ Section */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
        <h2 className="text-2xl font-bold text-center">{t('faqTitle')}</h2>
        <div className="space-y-2.5">
          {FAQS.map((f, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                className="w-full px-5 py-4 text-left font-semibold text-sm flex items-center justify-between"
              >
                <span>{f.q}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
              </button>
              {openFaq === idx && (
                <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-400">{f.a}</div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

