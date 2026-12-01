import { store } from './state.js';
import { showToast } from './ui.js';

export const ADHAN_SOURCES = {
  alafasy: {
    label: 'الشيخ مشاري راشد العفاسي',
    url: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
  },
  makkah: {
    label: 'أذان المسجد الحرام — مكة المكرمة',
    url: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
  },
  madinah: {
    label: 'أذان المسجد النبوي — المدينة المنورة',
    url: 'https://www.islamcan.com/audio/adhan/azan3.mp3',
  },
  chime: {
    label: 'نداء وتنبيه مدمج (يعمل بدون إنترنت)',
    url: '',
  },
  custom: {
    label: 'رابط صوتي مخصص',
    url: '',
  },
};

let heartbeatId = null;
let activeAdhanAudio = null;
let audioUnlocked = false;
let latestTimes = null;
const firedEventKeys = new Set();

export function getNotificationPermissionStatus() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission; // 'granted' | 'denied' | 'default'
}

export async function requestNotificationPermission() {
  unlockAdhanAudio();
  if (!('Notification' in window)) return 'unsupported';
  return await Notification.requestPermission();
}

export function unlockAdhanAudio() {
  if (audioUnlocked) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.02);
    }
    audioUnlocked = true;
  } catch {
    // Ignore audio context unlock failure
  }
}

export function bindAutoAudioUnlock() {
  const once = () => {
    unlockAdhanAudio();
    window.removeEventListener('pointerdown', once);
    window.removeEventListener('keydown', once);
  };
  window.addEventListener('pointerdown', once, { once: true });
  window.addEventListener('keydown', once, { once: true });
}

function playGentleChime(speakText = '') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + i * 0.22;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.75);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.8);
      });
    }
  } catch {
    // Ignore chime error
  }
  if (speakText && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(speakText);
      u.lang = 'ar-SA';
      u.rate = 0.92;
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore speech error
    }
  }
}

export function stopAdhan() {
  if (activeAdhanAudio) {
    activeAdhanAudio.pause();
    activeAdhanAudio.currentTime = 0;
    activeAdhanAudio = null;
  }
  if ('speechSynthesis' in window) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
}

export async function playAdhan(prayerLabel = 'الصلاة') {
  stopAdhan();
  const cfg = store.get('notifications');
  const srcKey = cfg.adhan_source || 'alafasy';
  const url = srcKey === 'custom'
    ? (cfg.adhan_custom_url || '').trim()
    : (ADHAN_SOURCES[srcKey] && ADHAN_SOURCES[srcKey].url) || '';

  if (!url || srcKey === 'chime') {
    playGentleChime(`الله أكبر، حان الآن موعد ${prayerLabel}، حيَّ على الصلاة`);
    return true;
  }

  try {
    const audio = new Audio(url);
    activeAdhanAudio = audio;
    audio.onerror = () => {
      if (activeAdhanAudio === audio) {
        activeAdhanAudio = null;
        playGentleChime(`الله أكبر، حان الآن موعد ${prayerLabel}`);
      }
    };
    await audio.play();
    return true;
  } catch {
    playGentleChime(`الله أكبر، حان الآن موعد ${prayerLabel}`);
    return false;
  }
}

export async function triggerLocalNotification(title, body, silent = false) {
  showToast(`${title}: ${body}`);
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/static/icons/icon-192.png',
          silent,
          dir: 'rtl',
          lang: 'ar',
        });
        return true;
      }
    }
    new Notification(title, { body, icon: '/static/icons/icon-192.png', silent });
    return true;
  } catch {
    return false;
  }
}

function hhmmFromMinutes(totalMin) {
  const m = ((totalMin % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function checkDueNotifications() {
  const cfg = store.get('notifications');
  if (!cfg.enabled) return;

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const curHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const fireOnce = (key, fn) => {
    const fullKey = `${todayStr}_${key}_${curHHMM}`;
    if (firedEventKeys.has(fullKey)) return;
    firedEventKeys.add(fullKey);
    fn();
  };

  // 1. Prayers (10 min before, at time + Adhan, after)
  if (latestTimes) {
    const labels = {
      fajr: 'صلاة الفجر',
      sunrise: 'الشروق',
      dhuhr: 'صلاة الظهر',
      asr: 'صلاة العصر',
      maghrib: 'صلاة المغرب',
      isha: 'صلاة العشاء',
    };
    for (const [key, timeStr] of Object.entries(latestTimes)) {
      const pCfg = cfg.prayers && cfg.prayers[key];
      if (!pCfg || !pCfg.enabled || !timeStr) continue;
      const [hh, mm] = timeStr.split(':').map(Number);
      const prayerMin = hh * 60 + mm;

      const beforeMin = Number(pCfg.before_min ?? 10);
      if (beforeMin > 0 && hhmmFromMinutes(prayerMin - beforeMin) === curHHMM) {
        fireOnce(`before_${key}`, () => {
          triggerLocalNotification(
            `اقترب موعد ${labels[key]}`,
            `متبقي ${beforeMin} دقائق على ${labels[key]} (${timeStr})`,
            pCfg.silent
          );
          if (!pCfg.silent) playGentleChime();
        });
      }

      if (pCfg.at_time && timeStr === curHHMM) {
        fireOnce(`at_${key}`, () => {
          triggerLocalNotification(
            `حان الآن موعد ${labels[key]}`,
            `الله أكبر — حيَّ على الصلاة (${timeStr})`,
            pCfg.silent
          );
          const shouldAdhan = cfg.adhan_enabled !== false && pCfg.adhan !== false && key !== 'sunrise' && !pCfg.silent;
          if (shouldAdhan) {
            playAdhan(labels[key]);
          }
        });
      }

      const afterMin = Number(pCfg.after_min || 0);
      if (afterMin > 0 && hhmmFromMinutes(prayerMin + afterMin) === curHHMM) {
        fireOnce(`after_${key}`, () => {
          triggerLocalNotification(
            `تذكير بعد ${labels[key]}`,
            `هل أدّيت ${labels[key]}؟ حافظ على صلاتك في وقتها.`,
            pCfg.silent
          );
        });
      }
    }
  }

  // 2. Morning Adhkar
  if (cfg.morning_adhkar && (cfg.morning_time || '06:30') === curHHMM) {
    fireOnce('morning_adhkar', () => {
      triggerLocalNotification('أذكار الصباح', 'ابدأ صباحك بحصن المسلم وأذكار الصباح في سكينة.');
    });
  }

  // 3. Evening Adhkar
  if (cfg.evening_adhkar && (cfg.evening_time || '17:00') === curHHMM) {
    fireOnce('evening_adhkar', () => {
      triggerLocalNotification('أذكار المساء', 'حان وقت أذكار المساء — ألا بذكر الله تطمئن القلوب.');
    });
  }

  // 4. Daily Quran Reminder
  if (cfg.quran_reminder && (cfg.quran_time || '20:30') === curHHMM) {
    fireOnce('quran_reminder', () => {
      triggerLocalNotification('ورد القرآن اليومي', 'لا تنسَ وردك اليومي من كتاب الله ولو صفحة واحدة.');
    });
  }

  // 5. Friday Surah Al-Kahf & Salawat (Fridays at 09:30)
  if (cfg.friday_reminder && now.getDay() === 5 && curHHMM === '09:30') {
    fireOnce('friday_kahf', () => {
      triggerLocalNotification('جمعة مباركة — سورة الكهف', 'نذكرك بقراءة سورة الكهف والإكثار من الصلاة على النبي ﷺ.');
    });
  }

  // 6. Sunnah Fasting Reminder (Sun & Wed evening at 20:00 for Mon/Thu)
  if (cfg.occasion_reminders && (now.getDay() === 0 || now.getDay() === 3) && curHHMM === '20:00') {
    fireOnce('fasting_rem', () => {
      triggerLocalNotification('تذكير بصيام النافلة', 'غداً الإثنين/الخميس — يُستحب صيامه تطوعاً لمن استطاع.');
    });
  }
}

export function scheduleTodayPrayerNotifications(times) {
  if (times) latestTimes = times;
  if (heartbeatId) clearInterval(heartbeatId);
  checkDueNotifications();
  heartbeatId = setInterval(checkDueNotifications, 15000);
  return 1;
}
