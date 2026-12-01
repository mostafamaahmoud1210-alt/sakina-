import { apiFetch } from './api.js';
import { openModal, showToast } from './ui.js';

let deferredPrompt = null;
const listeners = new Set();

export function detectDeviceType() {
  if (isAppInstalled()) return 'standalone';
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || window.innerWidth <= 980) return 'mobile';
  return 'desktop';
}

export function trackEvent(eventType, routeName = 'home') {
  apiFetch('/api/user/track', {
    method: 'POST',
    body: JSON.stringify({
      event_type: eventType,
      route_name: routeName,
      device_type: detectDeviceType(),
    }),
  }).catch(() => {});
}

function recordAppInstalledOnce() {
  if (localStorage.getItem('sakina_installed_tracked')) return;
  localStorage.setItem('sakina_installed_tracked', '1');
  trackEvent('app_installed', 'install');
}

function notify() {
  for (const fn of listeners) fn();
}

export function initPwaInstallListener() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    recordAppInstalledOnce();
    showToast('تم تثبيت تطبيق سكينة على جهازك بنجاح!');
    notify();
  });
}

export function subscribePwaInstall(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isAppInstalled() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export function canNativePrompt() {
  return !!deferredPrompt;
}

export async function promptPwaInstall() {
  trackEvent('install_click', 'install');
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    notify();
    if (choice && choice.outcome === 'accepted') {
      recordAppInstalledOnce();
      showToast('جاري تثبيت تطبيق سكينة...');
    }
    return;
  }

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  openModal('تثبيت تطبيق سكينة على هاتفك', `
    <div style="display:flex;flex-direction:column;gap:12px;">
      <p class="text-secondary" style="margin:0;">
        يمكنك تثبيت <strong>سكينة</strong> على شاشة هاتفك الرئيسية ليفتح كالتطبيقات الأصلية بملء الشاشة وبدون شريط المتصفح:
      </p>
      ${isIOS ? `
        <div class="card-soft">
          <strong>لمستخدمي الآيفون والآيباد (Safari):</strong>
          <ol style="margin:8px 0 0;padding-inline-start:20px;">
            <li>اضغط على زر <strong>المشاركة (Share)</strong> أسفل المتصفح.</li>
            <li>مرّر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</li>
            <li>اضغط <strong>إضافة (Add)</strong>.</li>
          </ol>
        </div>
      ` : `
        <div class="card-soft">
          <strong>لمستخدمي الأندرويد والكمبيوتر (Chrome / Edge):</strong>
          <ol style="margin:8px 0 0;padding-inline-start:20px;">
            <li>اضغط على قائمة <strong>الثلاث نقاط (⋮)</strong> أعلى المتصفح.</li>
            <li>اختر <strong>تثبيت التطبيق (Install app)</strong> أو <strong>الإضافة إلى الشاشة الرئيسية</strong>.</li>
            <li>اضغط <strong>تثبيت (Install)</strong>.</li>
          </ol>
        </div>
      `}
      <p class="text-muted" style="font-size:0.84rem;margin:0;">
        ملاحظة: إذا ظهر لديك زر التثبيت التلقائي في المتصفح يمكنك القبول مباشرة ليعمل التطبيق بملء الشاشة وأوفلاين.
      </p>
    </div>
  `);
}
