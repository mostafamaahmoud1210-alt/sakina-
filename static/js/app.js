import { player } from './audio_player.js';
import { t } from './i18n.js';
import { scheduleTodayPrayerNotifications, bindAutoAudioUnlock } from './notifications.js';
import { fetchTodayPrayerData } from './prayer_engine.js';
import { initPwaInstallListener, isAppInstalled, promptPwaInstall, subscribePwaInstall, trackEvent } from './pwa_install.js';
import { store } from './state.js';
import { escapeHtml, ICONS, openModal } from './ui.js';
import { renderAdhkarView } from './views/adhkar.js';
import { renderAdminView } from './views/admin.js';
import { renderAudioView } from './views/audio.js';
import { renderCalendarView } from './views/calendar.js';
import { renderCharityView } from './views/charity.js';
import { renderDashboard } from './views/dashboard.js';
import { renderBedtimeView, renderDeedsView, renderFridayView, renderRamadanView } from './views/deeds_ramadan.js';
import { renderDuasView, renderHadithView, renderNamesView, renderStoriesView, renderSunnahView } from './views/knowledge.js';
import { renderAuthAndProfileView, renderCardsStudioView, renderLibraryView, renderNotificationsView, renderSettingsView } from './views/library_user.js';
import { renderPrayerView } from './views/prayer.js';
import { renderQuranView } from './views/quran.js';
import { renderTasbeehView } from './views/tasbeeh.js';

let currentRoute = { name: 'home', params: {} };

function parseHash() {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw) return { name: 'home', params: {} };
  const [name, qs] = raw.split('?');
  const params = {};
  if (qs) {
    new URLSearchParams(qs).forEach((v, k) => { params[k] = v; });
  }
  return { name: name || 'home', params };
}

export function navigate(name, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const nextHash = `#${name}${qs ? '?' + qs : ''}`;
  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash;
  } else {
    renderCurrentRoute();
  }
}

function renderShell() {
  const root = document.getElementById('sakina-app');
  const lang = store.get('settings').language || 'ar';
  const theme = store.get('settings').theme || 'light';
  const isAdmin = store.user && ['super_admin', 'content_editor', 'moderator'].includes(store.user.role);

  const navBtn = (id, label, icon) => `
    <button class="nav-item ${currentRoute.name.startsWith(id) ? 'active' : ''}" data-route="${id}">
      ${icon}<span>${escapeHtml(label)}</span>
    </button>
  `;

  root.innerHTML = `
    <div class="layout-wrapper">
      <aside class="sidebar" aria-label="القائمة الرئيسية">
        <div class="brand-box" style="cursor:pointer;" data-route="home">
          <img src="/static/icons/sakina-icon.svg" alt="سكينة" />
          <div>
            <div class="brand-title">${t(lang, 'brand')}</div>
            <div class="brand-tag">${t(lang, 'tagline')}</div>
          </div>
        </div>

        <div class="nav-group-label">الأساسية</div>
        ${navBtn('home', t(lang, 'nav.home'), ICONS.home)}
        ${navBtn('quran', t(lang, 'nav.quran'), ICONS.quran)}
        ${navBtn('audio', t(lang, 'nav.audio'), ICONS.audio)}
        ${navBtn('adhkar', t(lang, 'nav.adhkar'), ICONS.adhkar)}
        ${navBtn('tasbeeh', t(lang, 'nav.tasbeeh'), ICONS.star)}
        ${navBtn('prayer', t(lang, 'nav.prayer'), ICONS.prayer)}

        <div class="nav-group-label">العلم والعبادة</div>
        ${navBtn('duas', t(lang, 'nav.duas'), ICONS.heart)}
        ${navBtn('hadith', t(lang, 'nav.hadith'), ICONS.quran)}
        ${navBtn('sunnah', t(lang, 'nav.sunnah'), ICONS.sun)}
        ${navBtn('names', t(lang, 'nav.names'), ICONS.star)}
        ${navBtn('stories', t(lang, 'nav.stories'), ICONS.quran)}
        ${navBtn('calendar', t(lang, 'nav.calendar'), ICONS.calendar)}

        <div class="nav-group-label">الخير والمواسم</div>
        ${navBtn('deeds', t(lang, 'nav.charity_hub'), ICONS.heart)}
        ${navBtn('sadaqah', t(lang, 'nav.sadaqah'), ICONS.heart)}
        ${navBtn('ramadan', t(lang, 'nav.ramadan'), ICONS.moon)}
        ${navBtn('friday', t(lang, 'nav.friday'), ICONS.sun)}
        ${navBtn('bedtime', t(lang, 'nav.bedtime'), ICONS.moon)}
        ${navBtn('cards', t(lang, 'nav.cards'), ICONS.share)}

        <div class="nav-group-label">شخصي</div>
        ${navBtn('library', t(lang, 'nav.library'), ICONS.star)}
        ${navBtn('notifications', t(lang, 'nav.notifications'), ICONS.bell)}
        ${navBtn('settings', t(lang, 'nav.settings'), ICONS.settings)}
        ${navBtn('profile', store.user ? store.user.name : t(lang, 'nav.auth'), ICONS.user)}
        ${isAdmin ? navBtn('admin', t(lang, 'nav.admin'), ICONS.shield) : ''}
      </aside>

      <div class="main-column">
        <header class="topbar">
          <div class="topbar-left">
            <strong style="font-family:var(--font-serif);font-size:1.25rem;color:var(--emerald-900);cursor:pointer;" data-route="home">
              ${t(lang, 'brand')} · <span style="font-size:0.85rem;font-weight:500;color:var(--text-muted);">${t(lang, 'tagline')}</span>
            </strong>
          </div>
          <div class="topbar-right">
            ${!isAppInstalled() ? `<button class="btn btn-sm btn-gold" id="top-install-btn">${lang === 'en' ? 'Install App' : 'تثبيت التطبيق'}</button>` : ''}
            <button class="btn btn-sm btn-outline" id="top-lang-btn">${lang === 'ar' ? 'EN' : 'عربي'}</button>
            <button class="btn btn-icon btn-outline" id="top-theme-btn" title="تبديل المظهر">${theme === 'dark' ? ICONS.sun : ICONS.moon}</button>
            <button class="btn btn-icon btn-outline" data-route="notifications" title="الإشعارات">${ICONS.bell}</button>
            <button class="btn btn-sm btn-primary" data-route="profile">${store.user ? escapeHtml(store.user.name) : 'حسابي'}</button>
          </div>
        </header>

        <main id="view-root" class="page-container"></main>
      </div>
    </div>

    <!-- Persistent Audio Player -->
    <div id="global-audio-bar" class="audio-bar hidden">
      <div style="display:flex;align-items:center;gap:10px;min-width:0;">
        <button class="btn btn-icon btn-primary" id="ap-toggle">${ICONS.play}</button>
        <div style="min-width:0;">
          <div id="ap-title" style="font-weight:700;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">—</div>
          <div id="ap-sub" class="text-muted" style="font-size:0.78rem;">—</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-sm btn-outline" id="ap-repeat">التكرار: إيقاف</button>
        <button class="btn btn-sm btn-outline" id="ap-speed">1.0x</button>
        <button class="btn btn-sm btn-outline" id="ap-close">✕</button>
      </div>
    </div>

    <!-- Mobile Bottom Navigation (5 Primary Items) -->
    <nav class="mobile-bottom-nav" aria-label="التنقل السفلي">
      <button class="mobile-nav-btn ${currentRoute.name === 'home' ? 'active' : ''}" data-route="home">${ICONS.home}<span>الرئيسية</span></button>
      <button class="mobile-nav-btn ${currentRoute.name === 'quran' ? 'active' : ''}" data-route="quran">${ICONS.quran}<span>القرآن</span></button>
      <button class="mobile-nav-btn ${currentRoute.name === 'adhkar' ? 'active' : ''}" data-route="adhkar">${ICONS.adhkar}<span>الأذكار</span></button>
      <button class="mobile-nav-btn ${currentRoute.name === 'prayer' ? 'active' : ''}" data-route="prayer">${ICONS.prayer}<span>الصلاة</span></button>
      <button class="mobile-nav-btn" id="mobile-more-btn">${ICONS.menu}<span>الخير والمزيد</span></button>
    </nav>
  `;

  root.querySelectorAll('[data-route]').forEach((el) => {
    el.onclick = () => navigate(el.dataset.route);
  });

  const installBtn = document.getElementById('top-install-btn');
  if (installBtn) {
    installBtn.onclick = () => promptPwaInstall();
  }

  document.getElementById('top-theme-btn').onclick = () => {
    const cur = store.get('settings').theme || 'light';
    store.update('settings', { theme: cur === 'dark' ? 'light' : 'dark' });
    store.applyThemeAndLanguage();
    renderShell();
    renderCurrentRoute();
  };

  document.getElementById('top-lang-btn').onclick = () => {
    const cur = store.get('settings').language || 'ar';
    store.update('settings', { language: cur === 'ar' ? 'en' : 'ar' });
    store.applyThemeAndLanguage();
    renderShell();
    renderCurrentRoute();
  };

  document.getElementById('mobile-more-btn').onclick = () => {
    const moreItems = [
      ['deeds', 'أبواب الخير'],
      ['sadaqah', 'الصدقة الجارية'],
      ['audio', 'صوتيات القرآن'],
      ['tasbeeh', 'المسبحة'],
      ['duas', 'الأدعية'],
      ['hadith', 'الأحاديث'],
      ['sunnah', 'سنة اليوم'],
      ['names', 'أسماء الله الحسنى'],
      ['stories', 'قصص الأنبياء'],
      ['calendar', 'التقويم الهجري'],
      ['ramadan', 'رمضان'],
      ['friday', 'الجمعة'],
      ['bedtime', 'وضع النوم'],
      ['cards', 'بطاقات المشاركة'],
      ['library', 'المفضلة والمكتبة'],
      ['notifications', 'الإشعارات'],
      ['settings', 'الإعدادات'],
      ['profile', 'الحساب'],
    ];
    if (isAdmin) moreItems.push(['admin', 'لوحة الإدارة']);
    openModal('أقسام سكينة', `
      <div class="grid grid-2" style="gap:8px;">
        ${moreItems.map(([id, label]) => `<button class="btn btn-outline" data-more-go="${id}">${label}</button>`).join('')}
      </div>
    `, (close) => {
      document.querySelectorAll('[data-more-go]').forEach((b) => {
        b.onclick = () => { close(); navigate(b.dataset.moreGo); };
      });
    });
  };

  wireAudioBar();
}

function wireAudioBar() {
  const bar = document.getElementById('global-audio-bar');
  const toggleBtn = document.getElementById('ap-toggle');
  const titleEl = document.getElementById('ap-title');
  const subEl = document.getElementById('ap-sub');
  const repBtn = document.getElementById('ap-repeat');
  const spdBtn = document.getElementById('ap-speed');
  const clsBtn = document.getElementById('ap-close');

  const updateBar = () => {
    if (!bar) return;
    if (!player.surah || !player.reciter) {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    toggleBtn.innerHTML = player.isPlaying ? ICONS.pause : ICONS.play;
    titleEl.textContent = `سورة ${player.surah.name_ar}${player.ayahIndex ? ` — آية ${player.ayahIndex}` : ''}`;
    if (player.errorMsg) {
      subEl.textContent = player.errorMsg;
    } else {
      const curT = Math.floor(player.audio.currentTime || 0);
      const dur = Math.floor(player.audio.duration || 0);
      const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      subEl.textContent = `${player.reciter.name_ar} · ${fmt(curT)}${dur ? ' / ' + fmt(dur) : ''}`;
    }
    const repLabels = { none: 'التكرار: إيقاف', verse: 'تكرار الآية', surah: 'تكرار السورة', continuous: 'تشغيل متواصل' };
    repBtn.textContent = repLabels[player.repeatMode] || 'التكرار';
    spdBtn.textContent = `${player.speed}x`;
  };

  toggleBtn.onclick = () => player.toggle();
  repBtn.onclick = () => player.cycleRepeat();
  spdBtn.onclick = () => {
    const speeds = [0.75, 1, 1.25, 1.5];
    const next = speeds[(speeds.indexOf(player.speed) + 1) % speeds.length];
    player.setSpeed(next);
  };
  clsBtn.onclick = () => player.stop();
  player.subscribe(updateBar);
  updateBar();
}

async function renderCurrentRoute() {
  currentRoute = parseHash();
  // Highlight active nav item
  document.querySelectorAll('.nav-item, .mobile-nav-btn').forEach((el) => {
    if (!el.dataset.route) return;
    el.classList.toggle('active', currentRoute.name.startsWith(el.dataset.route));
  });

  const viewRoot = document.getElementById('view-root');
  if (!viewRoot) return;
  window.scrollTo({ top: 0, behavior: 'smooth' });

  const r = currentRoute.name;
  const p = currentRoute.params;
  if (r !== 'admin') {
    trackEvent('pageview', r);
  }

  switch (r) {
    case 'home': return renderDashboard(viewRoot, navigate);
    case 'quran': return renderQuranView(viewRoot, navigate, p);
    case 'audio': return renderAudioView(viewRoot, navigate);
    case 'adhkar': return renderAdhkarView(viewRoot, navigate);
    case 'tasbeeh': return renderTasbeehView(viewRoot, navigate);
    case 'prayer': return renderPrayerView(viewRoot, navigate);
    case 'calendar': return renderCalendarView(viewRoot, navigate);
    case 'duas': return renderDuasView(viewRoot, navigate);
    case 'hadith': return renderHadithView(viewRoot, navigate);
    case 'sunnah': return renderSunnahView(viewRoot, navigate);
    case 'names': return renderNamesView(viewRoot, navigate);
    case 'stories': return renderStoriesView(viewRoot, navigate);
    case 'deeds': return renderDeedsView(viewRoot, navigate);
    case 'ramadan': return renderRamadanView(viewRoot, navigate);
    case 'friday': return renderFridayView(viewRoot, navigate);
    case 'bedtime': return renderBedtimeView(viewRoot, navigate);
    case 'sadaqah': return renderCharityView(viewRoot, navigate, {});
    case 'sadaqah-create': return renderCharityView(viewRoot, navigate, { mode: 'create' });
    case 'sadaqah-detail': return renderCharityView(viewRoot, navigate, { slug: p.slug });
    case 'cards': return renderCardsStudioView(viewRoot, navigate);
    case 'library': return renderLibraryView(viewRoot, navigate);
    case 'notifications': return renderNotificationsView(viewRoot, navigate);
    case 'settings': return renderSettingsView(viewRoot, navigate);
    case 'profile': return renderAuthAndProfileView(viewRoot, navigate, 'profile');
    case 'login': return renderAuthAndProfileView(viewRoot, navigate, 'login');
    case 'register': return renderAuthAndProfileView(viewRoot, navigate, 'register');
    case 'admin': return renderAdminView(viewRoot, navigate);
    default: return renderDashboard(viewRoot, navigate);
  }
}

async function bootstrap() {
  initPwaInstallListener();
  bindAutoAudioUnlock();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  await store.initAuthAndSync();
  currentRoute = parseHash();
  if (!sessionStorage.getItem('sakina_visit_logged')) {
    sessionStorage.setItem('sakina_visit_logged', '1');
    trackEvent('visit', currentRoute.name);
  }
  renderShell();
  await renderCurrentRoute();
  subscribePwaInstall(() => {
    const btn = document.getElementById('top-install-btn');
    if (btn && isAppInstalled()) btn.remove();
  });

  // Schedule today's local notifications if permission already granted
  fetchTodayPrayerData()
    .then((d) => scheduleTodayPrayerNotifications(d.times))
    .catch(() => {});

  window.addEventListener('hashchange', () => {
    renderCurrentRoute();
  });
}

bootstrap();
