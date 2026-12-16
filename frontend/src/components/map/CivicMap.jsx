import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { SEVERITY_META } from '../../utils/constants';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function CivicMap({
  markers = [],
  wards = [],
  center = [28.6315, 77.2167],
  zoom = 12,
  height = '420px',
  selectable = false,
  selectedPos = null,
  onSelectPosition = null,
  showHeatmap = false,
  showWards = true,
  onMarkerClick = null,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const selectionMarkerRef = useRef(null);
  const [provider] = useState(() =>
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY ? 'leaflet-osm-with-gmaps-ready' : 'openstreetmap-leaflet'
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (selectable && onSelectPosition) {
      map.on('click', (e) => {
        onSelectPosition(e.latlng.lat, e.latlng.lng);
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update markers, heatmap circles & ward boundaries
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (showWards && Array.isArray(wards)) {
      wards.forEach((w) => {
        try {
          const geo = typeof w.boundary_geojson === 'string' ? JSON.parse(w.boundary_geojson) : w.boundary_geojson;
          if (geo) {
            L.geoJSON(geo, {
              style: {
                color: '#0284c7',
                weight: 1.5,
                fillColor: '#0ea5e9',
                fillOpacity: 0.05,
                dashArray: '4 4',
              },
            })
              .bindTooltip(`${w.ward_number}: ${w.name}`)
              .addTo(group);
          }
        } catch {}
      });
    }

    markers.forEach((m) => {
      if (m.lat == null || m.lng == null) return;
      const meta = SEVERITY_META[m.severity] || SEVERITY_META.medium;

      if (showHeatmap) {
        L.circle([m.lat, m.lng], {
          radius: m.severity === 'critical' ? 650 : m.severity === 'high' ? 450 : 300,
          color: meta.pinColor,
          fillColor: meta.pinColor,
          fillOpacity: 0.25,
          weight: 0,
        }).addTo(group);
      }

      const circleMarker = L.circleMarker([m.lat, m.lng], {
        radius: m.severity === 'critical' ? 10 : 8,
        color: '#ffffff',
        weight: 2,
        fillColor: meta.pinColor,
        fillOpacity: 0.92,
      });

      const popupHtml = `
        <div style="min-width:190px;font-family:system-ui,sans-serif;">
          <div style="font-size:11px;font-weight:700;color:#0284c7;">${escapeHtml(m.trackingId)} ${m.isDemo ? '(Demo)' : ''}</div>
          <div style="font-weight:700;font-size:13px;margin:2px 0;">${escapeHtml(m.title)}</div>
          <div style="font-size:11px;color:#475569;">${escapeHtml(m.categoryName)} • ${escapeHtml(meta.label)}</div>
          <div style="font-size:11px;margin-top:4px;">Status: <strong>${escapeHtml((m.status || '').replace(/_/g, ' ').toUpperCase())}</strong></div>
          <a href="/track/${encodeURIComponent(m.trackingId || '')}" style="display:inline-block;margin-top:6px;font-size:11px;font-weight:700;color:#0284c7;">Track Details →</a>
        </div>
      `;
      circleMarker.bindPopup(popupHtml);
      if (onMarkerClick) {
        circleMarker.on('click', () => onMarkerClick(m));
      }
      circleMarker.addTo(group);
    });
  }, [markers, wards, showHeatmap, showWards, onMarkerClick]);

  // Update manual selection pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectionMarkerRef.current) {
      selectionMarkerRef.current.remove();
      selectionMarkerRef.current = null;
    }

    if (selectedPos?.lat != null && selectedPos?.lng != null) {
      selectionMarkerRef.current = L.circleMarker([selectedPos.lat, selectedPos.lng], {
        radius: 10,
        color: '#0f172a',
        weight: 3,
        fillColor: '#14b8a6',
        fillOpacity: 0.95,
      })
        .bindPopup('Selected Issue Location')
        .addTo(map);
      map.setView([selectedPos.lat, selectedPos.lng], Math.max(map.getZoom(), 14));
    }
  }, [selectedPos]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm">
      <div ref={containerRef} style={{ height, width: '100%' }} aria-label="Interactive Civic Issue Map" />
      <div className="absolute bottom-2 left-2 z-[400] bg-white/90 dark:bg-slate-900/90 backdrop-blur px-2.5 py-1 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 flex items-center gap-3">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Critical</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> High</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Medium</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Low</span>
        <span className="hidden sm:inline text-slate-400">| {provider === 'openstreetmap-leaflet' ? 'OSM Map' : 'Maps Ready'}</span>
      </div>
    </div>
  );
}

