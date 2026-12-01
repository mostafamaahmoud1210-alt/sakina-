import { apiFetch, getToken, setToken } from './api.js';

const STORAGE_PREFIX = 'sakina_state_';

const DEFAULT_STATES = {
  settings: {
    language: 'ar',
    theme: 'light', // light | dark | bedtime
    city_id: 'cairo',
    custom_lat: null,
    custom_lng: null,
    custom_tz: null,
    prayer_method: 'Egypt',
    asr_juristic: 'Standard',
    hijri_adj: 0,
    quran_font_size: 28,
    quran_view_mode: 'verses', // verses | mushaf
    show_translation: false,
    show_tafsir: true,
    default_reciter_slug: 'alafasy',
  },
  notifications: {
    enabled: true,
    adhan_enabled: true,
    adhan_source: 'alafasy',
    adhan_custom_url: '',
    morning_adhkar: true,
    morning_time: '06:30',
    evening_adhkar: true,
    evening_time: '17:00',
    quran_reminder: true,
    quran_time: '20:30',
    friday_reminder: true,
    occasion_reminders: true,
    prayers: {
      fajr: { enabled: true, before_min: 10, at_time: true, adhan: true, after_min: 0, silent: false },
      sunrise: { enabled: false, before_min: 0, at_time: false, adhan: false, after_min: 0, silent: true },
      dhuhr: { enabled: true, before_min: 10, at_time: true, adhan: true, after_min: 0, silent: false },
      asr: { enabled: true, before_min: 10, at_time: true, adhan: true, after_min: 0, silent: false },
      maghrib: { enabled: true, before_min: 10, at_time: true, adhan: true, after_min: 0, silent: false },
      isha: { enabled: true, before_min: 10, at_time: true, adhan: true, after_min: 0, silent: false },
    },
  },
  favorites: {
    verses: [],
    duas: [],
    adhkar: [],
    hadiths: [],
    reciters: [],
    playlists: [],
  },
  bookmarks: {
    items: [],
    last_position: { surah: 1, ayah: 1, page: 1 },
  },
  notes: {
    verses: {}, // "1:1": "note text"
  },
  khatmah: {
    plan_days: 30,
    start_date: new Date().toISOString().slice(0, 10),
    pages_read: 0,
    completed_surahs: [],
  },
  progress: {
    adhkar_counts: {}, // keyed by date + '_' + id
    morning_done_dates: [],
    evening_done_dates: [],
    sunnah_done: {}, // date -> [ids]
    deeds_done: {}, // date -> [ids]
  },
  history: {
    reading: [], // [{surah, surah_name_ar, ayah, at}]
    audio: [], // [{reciter_name, surah, surah_name_ar, at}]
  },
  tasbeeh: {
    active_dhikr: 'سبحان الله',
    count: 0,
    goal: 33,
    total_lifetime: 0,
    custom_adhkar: [],
    sessions: [],
  },
  challenges: {
    active_days: 0, // 0, 7, 30
    start_date: '',
    completed_dates: [],
  },
  ramadan_tracker: {
    fasted_days: [],
    prayers_days: {},
    last_ten_nights: [],
    goals: ['ختم القرآن الكريم', 'المحافظة على التراويح', 'صدقة يومية'],
  },
};

class SakinaStore {
  constructor() {
    this.user = null;
    this.states = {};
    this.listeners = new Set();
    this._syncTimers = {};
    this._loadLocal();
  }

  _loadLocal() {
    for (const [k, def] of Object.entries(DEFAULT_STATES)) {
      try {
        const raw = localStorage.getItem(STORAGE_PREFIX + k);
        this.states[k] = raw ? { ...structuredClone(def), ...JSON.parse(raw) } : structuredClone(def);
      } catch {
        this.states[k] = structuredClone(def);
      }
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) fn(this);
  }

  get(key) {
    return this.states[key] || structuredClone(DEFAULT_STATES[key] || {});
  }

  update(key, updater) {
    const cur = this.get(key);
    const next = typeof updater === 'function' ? updater(structuredClone(cur)) : { ...cur, ...updater };
    this.states[key] = next;
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(next));
    this.notify();
    clearTimeout(this._syncTimers[key]);
    this._syncTimers[key] = setTimeout(() => {
      apiFetch(`/api/user/state/${key}`, {
        method: 'PUT',
        body: JSON.stringify({ data: next }),
      }).catch(() => {});
    }, 500);
    return next;
  }

  async initAuthAndSync() {
    if (getToken()) {
      try {
        const res = await apiFetch('/api/auth/me');
        this.user = res.user;
      } catch {
        setToken('');
        this.user = null;
      }
    }
    try {
      const remote = await apiFetch('/api/user/state');
      if (remote && remote.states) {
        for (const [k, v] of Object.entries(remote.states)) {
          if (DEFAULT_STATES[k] && v && Object.keys(v).length > 0) {
            this.states[k] = { ...structuredClone(DEFAULT_STATES[k]), ...v };
            localStorage.setItem(STORAGE_PREFIX + k, JSON.stringify(this.states[k]));
          }
        }
      }
    } catch {
      // Offline fallback uses localStorage seamlessly
    }
    this.applyThemeAndLanguage();
    this.notify();
  }

  async pushAllToServer() {
    await apiFetch('/api/user/sync', {
      method: 'POST',
      body: JSON.stringify({ states: this.states }),
    });
  }

  applyThemeAndLanguage() {
    const s = this.get('settings');
    document.documentElement.setAttribute('data-theme', s.theme || 'light');
    const lang = s.language || 'ar';
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  }

  setUser(user, token) {
    this.user = user;
    if (token !== undefined) setToken(token);
    this.notify();
  }

  logout() {
    this.user = null;
    setToken('');
    this.notify();
  }
}

export const store = new SakinaStore();
