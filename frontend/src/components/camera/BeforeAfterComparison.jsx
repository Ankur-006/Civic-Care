import React, { useState } from 'react';
import { resolveMediaUrl } from '../../services/api';

const STAGE_LABELS = {
  initial: 'Original Report',
  before_work: 'Before Repair',
  ongoing_work: 'Ongoing Work',
  after_work: 'After Resolution',
  reopen: 'Reopen Evidence',
};

function EvidenceImage({ src, alt, className }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-slate-200 dark:bg-slate-800 text-slate-500 text-xs p-4 ${className || ''}`}>
        Evidence image unavailable
      </div>
    );
  }
  return <img src={src} alt={alt} onError={() => setFailed(true)} className={className} />;
}

export function BeforeAfterComparison({ images }) {
  const [sliderPos, setSliderPos] = useState(50);
  const safeImages = Array.isArray(images) ? images.filter(Boolean) : [];

  if (safeImages.length === 0) return null;

  const beforeImg = safeImages.find((i) => i.stage === 'initial' || i.stage === 'before_work');
  const afterImg = safeImages.find((i) => i.stage === 'after_work') || safeImages.find((i) => i.stage === 'ongoing_work');

  const hasBothBeforeAndAfter = Boolean(beforeImg?.signedUrl && afterImg?.signedUrl);

  return (
    <div className="space-y-5">
      {hasBothBeforeAndAfter && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold">Before & After Resolution Verification</h4>
            <span className="text-xs text-slate-500">Slide to compare</span>
          </div>

          <div className="relative w-full h-72 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 select-none bg-slate-900">
            <EvidenceImage
              src={resolveMediaUrl(afterImg.signedUrl)}
              alt="After municipal repair"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <img
              src={resolveMediaUrl(beforeImg.signedUrl)}
              alt="Before repair"
              className="absolute inset-0 w-full h-full object-cover"
              style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
            />

            <span className="absolute top-3 left-3 bg-black/70 text-white text-xs font-bold px-2.5 py-1 rounded-md">
              BEFORE
            </span>
            <span className="absolute top-3 right-3 bg-emerald-600 text-white text-xs font-bold px-2.5 py-1 rounded-md">
              AFTER
            </span>

            <div
              className="absolute inset-y-0 w-0.5 bg-white shadow"
              style={{ left: `${sliderPos}%` }}
            />
          </div>

          <input
            type="range"
            aria-label="Before and after comparison slider"
            min={0}
            max={100}
            value={sliderPos}
            onChange={(e) => setSliderPos(Number(e.target.value))}
            className="w-full accent-civic-600"
          />
        </div>
      )}

      {/* Always show all uploaded evidence photographs (original, ongoing, after-work, reopen) */}
      <div className="space-y-2">
        <h4 className="text-sm font-semibold">
          {hasBothBeforeAndAfter
            ? 'All Photographic Evidence'
            : afterImg
            ? 'Resolution Evidence Photographs'
            : 'Original Submitted Photographs'}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {safeImages.map((img, idx) => {
            const stage = img.stage || 'initial';
            const mediaUrl = resolveMediaUrl(img.thumbnailUrl || img.signedUrl);
            const fullUrl = resolveMediaUrl(img.signedUrl || img.thumbnailUrl);
            return (
              <div
                key={img.id || idx}
                className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {img.mimeType?.startsWith('video/') ? (
                  <video src={fullUrl} controls className="w-full h-40 object-cover bg-black" />
                ) : (
                  <a href={fullUrl} target="_blank" rel="noreferrer" title="Open full-resolution evidence">
                    <EvidenceImage
                      src={mediaUrl}
                      alt={`Evidence (${STAGE_LABELS[stage] || stage})`}
                      className="w-full h-40 object-cover hover:opacity-95 transition-opacity"
                    />
                  </a>
                )}
                <div className="px-3 py-1.5 text-[11px] bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    {STAGE_LABELS[stage] || stage.replace(/_/g, ' ')}
                  </span>
                  <span className="text-slate-500 capitalize">
                    {img.captureSource || 'upload'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
