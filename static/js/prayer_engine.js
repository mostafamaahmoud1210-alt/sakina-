import { apiFetch } from './api.js';
import { store } from './state.js';

export const PRAYER_ORDER = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export function computeNextPrayer(times) {
  if (!times) return null;
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  const entries = PRAYER_ORDER.map((key) => {
    const [hh, mm] = (times[key] || '00:00').split(':').map(Number);
    return { key, time: times[key], minutes: hh * 60 + mm, seconds: hh * 3600 + mm * 60 };
  });

  let next = entries.find((e) => e.seconds > nowSeconds);
  let diffSec = 0;
  if (next) {
    diffSec = next.seconds - nowSeconds;
  } else {
    next = entries[0]; // Fajr tomorrow
    diffSec = 24 * 3600 - nowSeconds + next.seconds;
  }

  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return {
    key: next.key,
    time: next.time,
    countdown: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
    diffSeconds: diffSec,
    nowMinutes,
  };
}

export async function fetchTodayPrayerData() {
  const s = store.get('settings');
  const params = new URLSearchParams({
    city_id: s.city_id || 'cairo',
    method: s.prayer_method || 'Egypt',
    asr_juristic: s.asr_juristic || 'Standard',
    hijri_adj: String(s.hijri_adj || 0),
  });
  if (s.city_id === 'custom' && s.custom_lat != null && s.custom_lng != null) {
    params.set('lat', String(s.custom_lat));
    params.set('lng', String(s.custom_lng));
    if (s.custom_tz != null) params.set('tz', String(s.custom_tz));
  }
  return await apiFetch(`/api/prayer/times?${params.toString()}`);
}
