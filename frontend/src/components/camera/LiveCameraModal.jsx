import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  X,
  RefreshCw,
  Flashlight,
  Upload,
  Check,
  Trash2,
  MapPin,
  Video,
  Square,
  AlertTriangle,
} from 'lucide-react';
import { compressImageFile } from '../../services/imageProcessor';
import { useTheme } from '../../context/ThemeContext';

export function LiveCameraModal({
  isOpen,
  onClose,
  onConfirmCaptures,
  gpsStatus,
  onRequestGps,
  title = 'Capture Civic Issue Evidence',
}) {
  const { lowBandwidth } = useTheme();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const [facingMode, setFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState(null);
  const [zoomValue, setZoomValue] = useState(1);
  const [captures, setCaptures] = useState([]);
  const [recordingVideo, setRecordingVideo] = useState(false);
  const [videoFile, setVideoFile] = useState(null);
  const [processing, setProcessing] = useState(false);

  const stopCamera = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera API is unavailable in this browser or requires HTTPS. Use Gallery Upload below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      if (!isOpenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      const [track] = stream.getVideoTracks();
      if (track && typeof track.getCapabilities === 'function') {
        const caps = track.getCapabilities();
        setTorchSupported(Boolean(caps.torch));
        if (caps.zoom) {
          setZoomRange({ min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step || 0.1 });
          setZoomValue(caps.zoom.min || 1);
        } else {
          setZoomRange(null);
        }
      }
    } catch (err) {
      setCameraError(
        err.name === 'NotAllowedError'
          ? 'Camera permission was denied. You can enable camera access or use Gallery Upload below.'
          : 'No active camera device detected. You can upload photos from your gallery instead.'
      );
    }
  }, [facingMode, stopCamera]);

  useEffect(() => {
    if (isOpen) {
      startCamera();
      if (onRequestGps) onRequestGps();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [isOpen, startCamera, stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {}
  };

  const handleZoomChange = async (val) => {
    setZoomValue(val);
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ zoom: Number(val) }] });
    } catch {}
  };

  const capturePhoto = async () => {
    if (!videoRef.current || !videoRef.current.videoWidth) return;
    setProcessing(true);
    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) return;
      const compressed = await compressImageFile(blob, { lowBandwidth });
      setCaptures((prev) => [
        ...prev,
        {
          ...compressed,
          captureSource: 'camera',
          capturedAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setProcessing(false);
    }
  };

  const handleGalleryUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setProcessing(true);
    try {
      for (const f of files.slice(0, 4)) {
        if (f.type.startsWith('image/')) {
          const compressed = await compressImageFile(f, { lowBandwidth });
          setCaptures((prev) => [
            ...prev,
            {
              ...compressed,
              captureSource: 'gallery',
              capturedAt: new Date().toISOString(),
            },
          ]);
        } else if (f.type.startsWith('video/')) {
          setVideoFile(f);
        }
      }
    } finally {
      setProcessing(false);
    }
  };

  const toggleVideoRecording = () => {
    if (recordingVideo) {
      recorderRef.current?.stop();
      setRecordingVideo(false);
      return;
    }
    if (!streamRef.current || typeof MediaRecorder === 'undefined') return;
    chunksRef.current = [];
    const rec = new MediaRecorder(streamRef.current);
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      setVideoFile(new File([blob], `civiccare-video-${Date.now()}.webm`, { type: 'video/webm' }));
    };
    recorderRef.current = rec;
    rec.start();
    setRecordingVideo(true);
  };

  const handleConfirm = () => {
    stopCamera();
    onConfirmCaptures({ photos: captures, videoFile });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" aria-hidden="true" />
          <span className="font-semibold text-sm">{title}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-slate-800 text-teal-400">
            <MapPin className="w-3.5 h-3.5" />
            {gpsStatus?.lat
              ? `GPS Locked (±${gpsStatus.accuracy}m)`
              : 'Acquiring GPS...'}
          </span>
          <button
            type="button"
            aria-label="Close camera"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Live Preview */}
      <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
        {cameraError ? (
          <div className="max-w-md mx-auto p-6 text-center space-y-4">
            <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
            <p className="text-sm text-slate-300">{cameraError}</p>
            <label className="inline-flex items-center gap-2 bg-civic-600 hover:bg-civic-700 px-4 py-2.5 rounded-xl font-semibold text-sm cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>Upload Photo from Device Gallery</span>
              <input type="file" accept="image/*,video/*" multiple onChange={handleGalleryUpload} className="hidden" />
            </label>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-contain"
          />
        )}

        {/* Zoom Slider */}
        {zoomRange && !cameraError && (
          <div className="absolute right-4 top-1/2 -translate-y-1/2 bg-slate-900/75 px-2 py-3 rounded-xl flex flex-col items-center gap-2">
            <span className="text-[10px] font-bold">{Number(zoomValue).toFixed(1)}x</span>
            <input
              type="range"
              aria-label="Camera Zoom"
              min={zoomRange.min}
              max={zoomRange.max}
              step={zoomRange.step}
              value={zoomValue}
              onChange={(e) => handleZoomChange(e.target.value)}
              className="w-20 accent-civic-500"
            />
          </div>
        )}
      </div>

      {/* Captured Thumbnails Strip */}
      {(captures.length > 0 || videoFile) && (
        <div className="bg-slate-900/95 border-t border-slate-800 px-4 py-2.5 flex items-center gap-3 overflow-x-auto">
          {captures.map((cap, idx) => (
            <div key={idx} className="relative shrink-0 w-20 h-16 rounded-lg overflow-hidden border border-slate-700">
              <img src={cap.previewUrl} alt={`Capture ${idx + 1}`} className="w-full h-full object-cover" />
              {cap.qualityWarning && (
                <span title={cap.qualityWarning} className="absolute bottom-0.5 left-0.5 bg-amber-500 text-black text-[9px] font-bold px-1 rounded">
                  Low Light
                </span>
              )}
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => setCaptures((prev) => prev.filter((_, i) => i !== idx))}
                className="absolute top-0.5 right-0.5 bg-black/70 p-0.5 rounded text-red-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {videoFile && (
            <div className="shrink-0 px-3 py-2 rounded-lg bg-slate-800 text-xs flex items-center gap-2">
              <Video className="w-4 h-4 text-teal-400" />
              <span>Video attached</span>
              <button type="button" onClick={() => setVideoFile(null)} className="text-red-400">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom Controls */}
      <div className="bg-slate-900 border-t border-slate-800 px-4 py-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label className="p-3 rounded-xl bg-slate-800 hover:bg-slate-700 cursor-pointer" title="Upload from gallery">
            <Upload className="w-5 h-5" />
            <input type="file" accept="image/*,video/*" multiple onChange={handleGalleryUpload} className="hidden" />
          </label>
          <button
            type="button"
            aria-label="Switch front/rear camera"
            onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
            className="p-3 rounded-xl bg-slate-800 hover:bg-slate-700"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
          {torchSupported && (
            <button
              type="button"
              aria-label="Toggle flashlight"
              onClick={toggleTorch}
              className={`p-3 rounded-xl ${torchOn ? 'bg-amber-500 text-black' : 'bg-slate-800 hover:bg-slate-700'}`}
            >
              <Flashlight className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {!cameraError && (
            <>
              <button
                type="button"
                aria-label="Capture photo"
                disabled={processing}
                onClick={capturePhoto}
                className="w-16 h-16 rounded-full bg-white text-slate-900 flex items-center justify-center ring-4 ring-civic-500/50 hover:scale-105 transition-transform"
              >
                <Camera className="w-7 h-7" />
              </button>
              <button
                type="button"
                aria-label={recordingVideo ? 'Stop video recording' : 'Record short video'}
                onClick={toggleVideoRecording}
                className={`p-3 rounded-full ${
                  recordingVideo ? 'bg-red-600 animate-pulse' : 'bg-slate-800 hover:bg-slate-700'
                }`}
              >
                {recordingVideo ? <Square className="w-5 h-5" /> : <Video className="w-5 h-5" />}
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          disabled={captures.length === 0 && !videoFile}
          onClick={handleConfirm}
          className="inline-flex items-center gap-1.5 bg-tealcare-600 hover:bg-tealcare-700 disabled:opacity-40 px-4 py-2.5 rounded-xl font-semibold text-sm"
        >
          <Check className="w-4 h-4" />
          <span>Use ({captures.length})</span>
        </button>
      </div>
    </div>
  );
}

