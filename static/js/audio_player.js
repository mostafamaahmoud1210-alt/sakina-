import { store } from './state.js';

function pad3(n) {
  return String(n).padStart(3, '0');
}

class GlobalAudioPlayer {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.reciter = null;
    this.surah = null;
    this.ayahIndex = null; // when playing verse-by-verse
    this.ayahList = [];
    this.mode = 'surah'; // 'surah' | 'verse'
    this.repeatMode = 'none'; // 'none' | 'verse' | 'surah' | 'continuous'
    this.speed = 1.0;
    this.sleepEndAt = null;
    this.sleepTimerId = null;
    this.isPlaying = false;
    this.errorMsg = '';
    this.listeners = new Set();

    this.audio.addEventListener('play', () => { this.isPlaying = true; this.errorMsg = ''; this.emit(); });
    this.audio.addEventListener('pause', () => { this.isPlaying = false; this.emit(); });
    this.audio.addEventListener('timeupdate', () => this.emit());
    this.audio.addEventListener('ended', () => this._handleEnded());
    this.audio.addEventListener('error', () => {
      this.isPlaying = false;
      this.errorMsg = 'تعذّر تشغيل الملف الصوتي من المصدر (قد يكون الجهاز غير متصل بالإنترنت أو المصدر محجوباً).';
      this.emit();
    });
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this);
  }

  _recordHistory() {
    if (!this.reciter || !this.surah) return;
    store.update('history', (h) => {
      const entry = {
        reciter_slug: this.reciter.slug,
        reciter_name: this.reciter.name_ar,
        surah: this.surah.number,
        surah_name_ar: this.surah.name_ar,
        at: new Date().toISOString(),
      };
      h.audio = [entry, ...(h.audio || []).filter((x) => !(x.surah === entry.surah && x.reciter_slug === entry.reciter_slug))].slice(0, 30);
      return h;
    });
  }

  playSurah(reciter, surah) {
    this.reciter = reciter;
    this.surah = surah;
    this.mode = 'surah';
    this.ayahIndex = null;
    this.errorMsg = '';
    const base = reciter.server_url.endsWith('/') ? reciter.server_url : reciter.server_url + '/';
    this.audio.src = `${base}${pad3(surah.number)}.mp3`;
    this.audio.playbackRate = this.speed;
    this.audio.play().catch(() => {});
    this._recordHistory();
    this.emit();
  }

  playVerse(reciter, surah, ayahNumber, ayahList = []) {
    if (!reciter.verse_audio_base) {
      // Fallback to full surah if reciter doesn't have per-verse CDN
      return this.playSurah(reciter, surah);
    }
    this.reciter = reciter;
    this.surah = surah;
    this.mode = 'verse';
    this.ayahList = ayahList;
    this.ayahIndex = ayahNumber;
    this.errorMsg = '';
    const base = reciter.verse_audio_base.endsWith('/') ? reciter.verse_audio_base : reciter.verse_audio_base + '/';
    this.audio.src = `${base}${pad3(surah.number)}${pad3(ayahNumber)}.mp3`;
    this.audio.playbackRate = this.speed;
    this.audio.play().catch(() => {});
    this._recordHistory();
    this.emit();
  }

  _handleEnded() {
    if (this.mode === 'verse') {
      if (this.repeatMode === 'verse') {
        this.audio.currentTime = 0;
        this.audio.play().catch(() => {});
        return;
      }
      if (this.ayahIndex && this.surah && this.ayahIndex < this.surah.ayah_count) {
        this.playVerse(this.reciter, this.surah, this.ayahIndex + 1, this.ayahList);
        return;
      }
    }
    if (this.repeatMode === 'surah' && this.reciter && this.surah) {
      this.audio.currentTime = 0;
      this.audio.play().catch(() => {});
      return;
    }
    if (this.repeatMode === 'continuous' && this.reciter && this.surah && this.surah.number < 114) {
      const nextNum = this.surah.number + 1;
      this.playSurah(this.reciter, { number: nextNum, name_ar: `سورة رقم ${nextNum}`, ayah_count: 1 });
      return;
    }
    this.isPlaying = false;
    this.emit();
  }

  toggle() {
    if (!this.audio.src) return;
    if (this.audio.paused) this.audio.play().catch(() => {});
    else this.audio.pause();
  }

  stop() {
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.surah = null;
    this.isPlaying = false;
    this.emit();
  }

  setSpeed(rate) {
    this.speed = rate;
    this.audio.playbackRate = rate;
    this.emit();
  }

  cycleRepeat() {
    const order = ['none', 'verse', 'surah', 'continuous'];
    const next = order[(order.indexOf(this.repeatMode) + 1) % order.length];
    this.repeatMode = next;
    this.emit();
  }

  setSleepTimer(minutes) {
    clearTimeout(this.sleepTimerId);
    if (!minutes) {
      this.sleepEndAt = null;
      this.emit();
      return;
    }
    this.sleepEndAt = Date.now() + minutes * 60000;
    this.sleepTimerId = setTimeout(() => {
      this.audio.pause();
      this.sleepEndAt = null;
      this.emit();
    }, minutes * 60000);
    this.emit();
  }
}

export const player = new GlobalAudioPlayer();
