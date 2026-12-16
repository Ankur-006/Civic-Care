import { useState, useCallback } from 'react';

export function useGeolocation() {
  const [coords, setCoords] = useState(null);
  const [address, setAddress] = useState('');
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState(null);

  const reverseGeocode = useCallback(async (lat, lng) => {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18`,
        { signal: controller.signal, headers: { 'Accept-Language': 'en' } }
      );
      clearTimeout(t);
      if (res.ok) {
        const data = await res.json();
        if (data?.display_name) {
          setAddress(data.display_name);
          return data.display_name;
        }
      }
    } catch {
      // Fallback gracefully when offline or rate-limited
    }
    const fallback = `Lat ${lat.toFixed(5)}, Lng ${lng.toFixed(5)}`;
    setAddress(fallback);
    return fallback;
  }, []);

  const detectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by this browser. Select location manually on map.');
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 20),
          capturedAt: new Date().toISOString(),
        };
        setCoords(next);
        await reverseGeocode(next.lat, next.lng);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setGeoError(
          err.code === 1
            ? 'Location permission denied. You can pin your location manually on the map.'
            : 'Unable to fetch GPS lock. Please enter address or pick on map.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
    );
  }, [reverseGeocode]);

  return { coords, setCoords, address, setAddress, locating, geoError, detectLocation, reverseGeocode };
}

