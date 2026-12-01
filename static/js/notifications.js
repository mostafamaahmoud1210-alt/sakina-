import { store } from './state.js';

let scheduledTimeouts = [];

export function getNotificationPermissionStatus() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission; // 'granted' | 'denied' | 'default'
}

export async function requestNotificationPermission() {
  if (!('Notification' in window)) return 'unsupported';
  return await Notification.requestPermission();
}

export async function triggerLocalNotification(title, body, silent = false) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/static/icons/sakina-icon.svg',
          silent,
          dir: 'rtl',
          lang: 'ar',
        });
        return true;
      }
    }
    new Notification(title, { body, icon: '/static/icons/sakina-icon.svg', silent });
    return true;
  } catch {
    return false;
  }
}

export function scheduleTodayPrayerNotifications(times) {
  scheduledTimeouts.forEach((id) => clearTimeout(id));
  scheduledTimeouts = [];
  if (!times || getNotificationPermissionStatus() !== 'granted') return 0;

  const cfg = store.get('notifications');
  if (!cfg.enabled) return 0;

  const labels = {
    fajr: 'صلاة الفجر',
    sunrise: 'الشروق',
    dhuhr: 'صلاة الظهر',
    asr: 'صلاة العصر',
    maghrib: 'صلاة المغرب',
    isha: 'صلاة العشاء',
  };

  const now = new Date();
  let count = 0;
  for (const [key, timeStr] of Object.entries(times)) {
    const pCfg = cfg.prayers && cfg.prayers[key];
    if (!pCfg || !pCfg.enabled) continue;
    const [hh, mm] = timeStr.split(':').map(Number);
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0);

    if (pCfg.before_min > 0) {
      const beforeMs = target.getTime() - pCfg.before_min * 60000 - now.getTime();
      if (beforeMs > 0) {
        scheduledTimeouts.push(setTimeout(() => {
          triggerLocalNotification(`اقترب موعد ${labels[key]}`, `متبقي ${pCfg.before_min} دقيقة على ${labels[key]} (${timeStr})`, pCfg.silent);
        }, beforeMs));
        count++;
      }
    }
    if (pCfg.at_time) {
      const atMs = target.getTime() - now.getTime();
      if (atMs > 0) {
        scheduledTimeouts.push(setTimeout(() => {
          triggerLocalNotification(`حان الآن موعد ${labels[key]}`, `حيَّ على الصلاة — ${labels[key]} (${timeStr})`, pCfg.silent);
        }, atMs));
        count++;
      }
    }
    if (pCfg.after_min > 0) {
      const afterMs = target.getTime() + pCfg.after_min * 60000 - now.getTime();
      if (afterMs > 0) {
        scheduledTimeouts.push(setTimeout(() => {
          triggerLocalNotification(`تذكير بعد ${labels[key]}`, `هل أدّيت ${labels[key]}؟ حافظ على صلاتك في وقتها.`, pCfg.silent);
        }, afterMs));
        count++;
      }
    }
  }
  return count;
}
