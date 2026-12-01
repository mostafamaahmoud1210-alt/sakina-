import { apiFetch } from './api.js';

const IDB_NAME = 'sakina_quran_db';
const IDB_STORE = 'surahs';

function openIDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('IndexedDB unsupported'));
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'number' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetSurah(num) {
  try {
    const db = await openIDB();
    return await new Promise((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const r = tx.objectStore(IDB_STORE).get(num);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => rej(r.error);
    });
  } catch {
    return null;
  }
}

async function idbPutSurah(data) {
  try {
    const db = await openIDB();
    await new Promise((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const r = tx.objectStore(IDB_STORE).put(data);
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
    });
  } catch {
    // Ignore IDB failure
  }
}

function stripTashkeel(str) {
  return (str || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
}

export async function loadSurahWithCache(surahNumber) {
  // 1. Check backend DB first
  const local = await apiFetch(`/api/quran/surahs/${surahNumber}`);
  if (local.is_complete && local.ayahs.length > 0) {
    return { ...local, source: 'local_db' };
  }

  // 2. Check IndexedDB
  const idbCached = await idbGetSurah(surahNumber);
  if (idbCached && idbCached.ayahs && idbCached.ayahs.length >= local.surah.ayah_count) {
    return { surah: local.surah, ayahs: idbCached.ayahs, is_complete: true, source: 'indexeddb' };
  }

  // 3. Fetch live from AlQuran Cloud API (Uthmani + Muyassar Tafsir + Sahih International)
  try {
    const apiRes = await fetch(
      `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,ar.muyassar,en.sahih`
    );
    if (apiRes.ok) {
      const json = await apiRes.json();
      if (json.code === 200 && Array.isArray(json.data) && json.data.length >= 1) {
        const uth = json.data[0].ayahs || [];
        const taf = (json.data[1] && json.data[1].ayahs) || [];
        const eng = (json.data[2] && json.data[2].ayahs) || [];
        const ayahs = uth.map((a, idx) => ({
          surah_number: surahNumber,
          ayah_number: a.numberInSurah,
          text_uthmani: a.text,
          text_simple: stripTashkeel(a.text),
          juz: a.juz || local.surah.juz_start,
          page: a.page || local.surah.page_start,
          tafsir_ar: taf[idx] ? taf[idx].text : '',
          translation_en: eng[idx] ? eng[idx].text : '',
        }));

        await idbPutSurah({ number: surahNumber, ayahs });
        // Persist in backend SQLite silently
        apiFetch('/api/quran/cache', {
          method: 'POST',
          body: JSON.stringify({ ayahs }),
        }).catch(() => {});

        return { surah: local.surah, ayahs, is_complete: true, source: 'alquran_cloud' };
      }
    }
  } catch {
    // Offline or network blocked
  }

  return { ...local, source: 'partial_offline' };
}

export async function syncEntireQuranToCache(onProgress) {
  let synced = 0;
  for (let i = 1; i <= 114; i++) {
    const res = await loadSurahWithCache(i);
    if (res.is_complete) synced++;
    if (onProgress) onProgress(i, 114, synced);
  }
  return synced;
}

export function calculateKhatmahProgress(khatmahState) {
  const totalPages = 604;
  const pagesRead = Math.min(totalPages, Math.max(0, Number(khatmahState.pages_read || 0)));
  const planDays = Math.max(1, Number(khatmahState.plan_days || 30));
  const start = khatmahState.start_date ? new Date(khatmahState.start_date) : new Date();
  const elapsedDays = Math.max(0, Math.floor((Date.now() - start.getTime()) / 86400000));
  const remainingDays = Math.max(1, planDays - elapsedDays);
  const remainingPages = Math.max(0, totalPages - pagesRead);
  const dailyPagesNeeded = remainingPages === 0 ? 0 : Math.ceil(remainingPages / remainingDays);
  const dailyBase = Math.ceil(totalPages / planDays);
  const percent = Math.round((pagesRead / totalPages) * 100);
  return {
    totalPages,
    pagesRead,
    remainingPages,
    planDays,
    elapsedDays,
    remainingDays,
    dailyPagesNeeded,
    dailyBase,
    percent,
  };
}
