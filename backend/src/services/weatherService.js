import { env } from '../config/env.js';

/**
 * Fetches contextual weather for a complaint coordinate using Open-Meteo (free, no key)
 * or OpenWeatherMap if configured. Times out cleanly after 2.5s and returns null on failure.
 */
export async function getContextualWeather(lat, lng) {
  if (lat == null || lng == null || env.nodeEnv === 'test') {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);

  try {
    if (env.openWeatherApiKey) {
      const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lng}&units=metric&appid=${env.openWeatherApiKey}`;
      const res = await fetch(url, { signal: controller.signal });
      if (res.ok) {
        const data = await res.json();
        return {
          provider: 'openweathermap',
          temperatureC: data.main?.temp ?? null,
          condition: data.weather?.[0]?.main ?? 'Unknown',
          rainMm1h: data.rain?.['1h'] ?? 0,
          isSevereWeather: Boolean((data.rain?.['1h'] || 0) > 5 || /storm|rain|thunder/i.test(data.weather?.[0]?.main || '')),
        };
      }
    }

    const omUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,rain,weather_code`;
    const res = await fetch(omUrl, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    const cur = data.current || {};
    const rain = cur.rain ?? cur.precipitation ?? 0;
    return {
      provider: 'open-meteo',
      temperatureC: cur.temperature_2m ?? null,
      rainMm: rain,
      weatherCode: cur.weather_code ?? null,
      isSevereWeather: rain > 2 || (cur.weather_code ?? 0) >= 61,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

