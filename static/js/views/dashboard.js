import { apiFetch } from '../api.js';
import { getTimeMessage } from '../i18n.js';
import { getNotificationPermissionStatus, requestNotificationPermission, scheduleTodayPrayerNotifications } from '../notifications.js';
import { computeNextPrayer, fetchTodayPrayerData, PRAYER_ORDER } from '../prayer_engine.js';
import { calculateKhatmahProgress } from '../quran_engine.js';
import { store } from '../state.js';
import { copyText, escapeHtml, openShareCardModal, showToast } from '../ui.js';

export async function renderDashboard(container, navigate) {
  const settings = store.get('settings');
  const lang = settings.language || 'ar';
  const todayStr = new Date().toISOString().slice(0, 10);
  const progress = store.get('progress');
  const khatmah = calculateKhatmahProgress(store.get('khatmah'));
  const tasbeeh = store.get('tasbeeh');
  const favorites = store.get('favorites');
  const bookmarks = store.get('bookmarks');

  const morningDone = (progress.morning_done_dates || []).includes(todayStr);
  const eveningDone = (progress.evening_done_dates || []).includes(todayStr);
  const sunnahDoneCount = ((progress.sunnah_done || {})[todayStr] || []).length;
  const deedsDoneCount = ((progress.deeds_done || {})[todayStr] || []).length;

  const worshipItems = [
    khatmah.pagesRead > 0,
    morningDone,
    eveningDone,
    sunnahDoneCount > 0,
    deedsDoneCount > 0,
  ];
  const worshipPercent = Math.round((worshipItems.filter(Boolean).length / worshipItems.length) * 100);

  container.innerHTML = `<div class="card">جاري تحميل لوحة سكينة...</div>`;

  let daily = null;
  let prayerData = null;
  try {
    [daily, prayerData] = await Promise.all([
      apiFetch(`/api/content/daily?hijri_adj=${settings.hijri_adj || 0}`),
      fetchTodayPrayerData(),
    ]);
  } catch (e) {
    container.innerHTML = `<div class="card">تعذّر تحميل بيانات اليوم: ${escapeHtml(e.message)}</div>`;
    return;
  }

  const gDateFormatted = new Date().toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-EG', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const prayerLabels = {
    fajr: 'الفجر',
    sunrise: 'الشروق',
    dhuhr: 'الظهر',
    asr: 'العصر',
    maghrib: 'المغرب',
    isha: 'العشاء',
  };

  const nextInfo = computeNextPrayer(prayerData.times);
  const favTotal =
    (favorites.verses || []).length +
    (favorites.duas || []).length +
    (favorites.adhkar || []).length +
    (favorites.hadiths || []).length;

  container.innerHTML = `
    <!-- Hero Greeting & Prayer Countdown -->
    <section class="hero-islamic" style="margin-bottom:20px;">
      <div class="hero-content">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:18px;">
          <div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
              <span class="badge" style="background:rgba(255,255,255,0.14);color:#FAF7F0;">${escapeHtml(daily.hijri.formatted_ar)}</span>
              <span class="badge" style="background:rgba(255,255,255,0.12);color:#EDE4D0;">${escapeHtml(gDateFormatted)}</span>
              <span class="badge" style="background:rgba(208,175,108,0.22);color:#F6DFA8;">${escapeHtml(prayerData.location.name_ar)}</span>
            </div>
            <h1 class="heading-lg" style="color:#FAF7F0;margin-bottom:6px;">
              ${lang === 'en' ? 'As-salamu alaykum, welcome to SAKINA' : 'السلام عليكم، أهلاً بك في سكينة'}
            </h1>
            <p style="margin:0;opacity:0.9;font-size:0.98rem;">${escapeHtml(getTimeMessage(lang))}</p>
          </div>
          <div style="background:rgba(8,32,24,0.55);border:1px solid rgba(208,175,108,0.45);border-radius:16px;padding:14px 20px;min-width:210px;text-align:center;">
            <div style="font-size:0.82rem;opacity:0.85;">الصلاة القادمة: <strong id="dash-next-name">${prayerLabels[nextInfo.key]}</strong> (${nextInfo.time})</div>
            <div id="dash-countdown" style="font-size:1.85rem;font-weight:700;color:#E6C77E;font-variant-numeric:tabular-nums;line-height:1.25;">${nextInfo.countdown}</div>
            <button class="btn btn-sm" style="margin-top:6px;background:rgba(255,255,255,0.12);color:#FAF7F0;" data-nav="prayer">إعدادات المواقيت والتنبيه</button>
          </div>
        </div>

        <div class="prayer-strip" id="dash-prayer-strip">
          ${PRAYER_ORDER.map((k) => `
            <div class="prayer-cell ${nextInfo.key === k ? 'next-up' : ''}">
              <div class="p-name">${prayerLabels[k]}</div>
              <div class="p-time">${prayerData.times[k]}</div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- Contextual Auto-Notification Prompt (if permission not yet granted) -->
    ${getNotificationPermissionStatus() === 'default' ? `
      <div class="card-soft" id="dash-notif-banner" style="margin-bottom:18px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;border:1px solid var(--border-gold);">
        <div>
          <strong>تفعيل الإشعارات التلقائية والمؤذن</strong>
          <p class="text-muted" style="margin:2px 0 0;font-size:0.86rem;">اسمح بالإشعارات لتصلك تنبيهات قبل كل صلاة بـ 10 دقائق، وصوت المؤذن، وأذكار الصباح والمساء وورد القرآن تلقائياً.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="dash-enable-all-notifs">تفعيل الإشعارات والمؤذن</button>
      </div>
    ` : ''}

    <!-- Contextual Friday / Ramadan Banners -->
    ${daily.is_friday ? `
      <div class="card-gold" style="margin-bottom:18px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
        <div>
          <span class="badge badge-gold">جمعة مباركة</span>
          <h3 class="heading-sm" style="margin-top:6px;">تذكير يوم الجمعة: سورة الكهف، الصلاة على النبي ﷺ، وساعة الإجابة</h3>
        </div>
        <button class="btn btn-primary" data-nav="friday">فتح تجربة الجمعة</button>
      </div>
    ` : ''}

    ${daily.is_ramadan ? `
      <div class="card-gold" style="margin-bottom:18px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
        <div>
          <span class="badge badge-gold">تجربة رمضان المبارك</span>
          <h3 class="heading-sm" style="margin-top:6px;">متابعة الصيام والختمة والقيام والعشر الأواخر ومواقيت السحور والإفطار</h3>
        </div>
        <button class="btn btn-gold" data-nav="ramadan">لوحة رمضان</button>
      </div>
    ` : ''}

    <!-- Quick Access & Daily Worship Progress -->
    <section class="grid grid-4" style="margin-bottom:20px;">
      <div class="card card-hover" style="cursor:pointer;" data-nav="quran">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="badge">القرآن الكريم</span>
          <span class="text-muted">${khatmah.percent}%</span>
        </div>
        <h3 class="heading-sm" style="margin-top:10px;">متابعة الورد اليومي</h3>
        <p class="text-muted" style="margin:4px 0 10px;">آخر موضع: سورة ${bookmarks.last_position?.surah || 1} — آية ${bookmarks.last_position?.ayah || 1}</p>
        <div class="progress-track"><div class="progress-fill" style="width:${khatmah.percent}%"></div></div>
      </div>

      <div class="card card-hover" style="cursor:pointer;" data-nav="adhkar">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="badge">الأذكار اليومية</span>
          <span class="text-muted">${(morningDone ? 1 : 0) + (eveningDone ? 1 : 0)}/2</span>
        </div>
        <h3 class="heading-sm" style="margin-top:10px;">الصباح والمساء</h3>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
          <span class="badge ${morningDone ? 'badge-gold' : ''}">${morningDone ? '✓ الصباح مكتمل' : 'الصباح: قيد الانتظار'}</span>
          <span class="badge ${eveningDone ? 'badge-gold' : ''}">${eveningDone ? '✓ المساء مكتمل' : 'المساء: قيد الانتظار'}</span>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="badge">التسبيح السريع</span>
          <button class="btn btn-sm btn-outline" data-nav="tasbeeh">المسبحة</button>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:10px;gap:8px;">
          <div>
            <div style="font-weight:700;font-size:0.95rem;">${escapeHtml(tasbeeh.active_dhikr || 'سبحان الله')}</div>
            <div class="text-muted">العدد: <strong id="dash-tasbeeh-num">${tasbeeh.count || 0}</strong></div>
          </div>
          <button class="btn btn-primary" id="dash-tasbeeh-tap">+1 سبّح</button>
        </div>
      </div>

      <div class="card card-hover" style="cursor:pointer;" data-nav="library">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="badge">تقدم العبادة اليومي</span>
          <span class="badge badge-gold">${worshipPercent}%</span>
        </div>
        <h3 class="heading-sm" style="margin-top:10px;">المحفوظات والمفضلة (${favTotal})</h3>
        <div class="progress-track" style="margin-top:10px;"><div class="progress-fill" style="width:${worshipPercent}%"></div></div>
      </div>
    </section>

    <!-- Daily Spiritual Cards -->
    <section class="grid grid-2" style="margin-bottom:20px;">
      ${daily.daily_dua ? `
        <article class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span class="badge badge-gold">دعاء اليوم</span>
            <span class="text-muted">${escapeHtml(daily.daily_dua.source_ar)}</span>
          </div>
          <p style="font-family:var(--font-serif);font-size:1.3rem;line-height:1.9;margin:0 0 10px;">${escapeHtml(daily.daily_dua.text_ar)}</p>
          <p class="text-muted" style="margin:0 0 12px;">${escapeHtml(daily.daily_dua.explanation_ar)}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm btn-outline" id="dash-copy-dua">نسخ</button>
            <button class="btn btn-sm btn-outline" id="dash-share-dua">بطاقة مشاركة</button>
            <button class="btn btn-sm btn-primary" data-nav="duas">مكتبة الأدعية</button>
          </div>
        </article>
      ` : ''}

      ${daily.daily_hadith ? `
        <article class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span class="badge badge-gold">حديث اليوم (${escapeHtml(daily.daily_hadith.grading_ar)})</span>
            <span class="text-muted">${escapeHtml(daily.daily_hadith.source_ar)}</span>
          </div>
          <p style="font-family:var(--font-serif);font-size:1.25rem;line-height:1.85;margin:0 0 8px;">«${escapeHtml(daily.daily_hadith.text_ar)}»</p>
          <p class="text-muted" style="margin:0 0 12px;"><strong>الفائدة:</strong> ${escapeHtml(daily.daily_hadith.lesson_ar)}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm btn-outline" id="dash-share-hadith">بطاقة مشاركة</button>
            <button class="btn btn-sm btn-primary" data-nav="hadith">جميع الأحاديث</button>
          </div>
        </article>
      ` : ''}
    </section>

    <section class="grid grid-3">
      ${daily.daily_sunnah ? `
        <article class="card">
          <span class="badge">سنة اليوم</span>
          <h3 class="heading-md" style="margin-top:8px;">${escapeHtml(daily.daily_sunnah.title_ar)}</h3>
          <p class="text-secondary">${escapeHtml(daily.daily_sunnah.practical_ar)}</p>
          <p class="text-muted" style="font-size:0.82rem;">المصدر: ${escapeHtml(daily.daily_sunnah.reference_ar)}</p>
          <button class="btn btn-sm btn-primary" data-nav="sunnah">عرض وتطبيق السنة</button>
        </article>
      ` : ''}

      <article class="card">
        <span class="badge">توصية روحانية يومية</span>
        <h3 class="heading-md" style="margin-top:8px;">${escapeHtml(daily.spiritual_recommendation.label_ar)}</h3>
        <p class="text-secondary">${escapeHtml(daily.spiritual_recommendation.text_ar)}</p>
        ${daily.daily_deed ? `<div class="card-soft" style="padding:10px;margin-bottom:10px;"><strong>باب خير اليوم:</strong> ${escapeHtml(daily.daily_deed.title_ar)}</div>` : ''}
        <button class="btn btn-sm btn-primary" data-nav="deeds">أبواب الخير</button>
      </article>

      <article class="card-gold">
        <span class="badge badge-gold">صدقة جارية</span>
        <h3 class="heading-md" style="margin-top:8px;">صفحات الذكر والوفاء لأحبتنا</h3>
        <p class="text-secondary">أنشئ صفحة دعاء وقرآن وذكر متجدد لفقيدك مع رابط خاص ورمز QR ومشاركة الدعاء من الأهل والأصدقاء.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-gold" data-nav="sadaqah">تصفح الصفحات</button>
          <button class="btn btn-outline" data-nav="sadaqah-create">إنشاء صفحة جديدة</button>
        </div>
      </article>
    </section>
  `;

  // Wire interactive elements
  const enableNotifBtn = document.getElementById('dash-enable-all-notifs');
  if (enableNotifBtn) {
    enableNotifBtn.onclick = async () => {
      const res = await requestNotificationPermission();
      scheduleTodayPrayerNotifications(prayerData.times);
      if (res === 'granted') {
        showToast('تم تفعيل الإشعارات والمؤذن التلقائي بنجاح');
        const b = document.getElementById('dash-notif-banner');
        if (b) b.remove();
      } else {
        showToast('لم يتم منح إذن الإشعارات من المتصفح');
      }
    };
  }

  container.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      navigate(el.dataset.nav);
    });
  });

  const tapBtn = document.getElementById('dash-tasbeeh-tap');
  if (tapBtn) {
    tapBtn.onclick = () => {
      const updated = store.update('tasbeeh', (t) => {
        t.count = (t.count || 0) + 1;
        t.total_lifetime = (t.total_lifetime || 0) + 1;
        return t;
      });
      document.getElementById('dash-tasbeeh-num').textContent = updated.count;
      if (navigator.vibrate) navigator.vibrate(20);
    };
  }

  if (daily.daily_dua) {
    document.getElementById('dash-copy-dua').onclick = () => copyText(`${daily.daily_dua.text_ar}\n— ${daily.daily_dua.source_ar}`);
    document.getElementById('dash-share-dua').onclick = () =>
      openShareCardModal({ text: daily.daily_dua.text_ar, source: daily.daily_dua.source_ar, categoryLabel: 'دعاء اليوم' });
  }
  if (daily.daily_hadith) {
    document.getElementById('dash-share-hadith').onclick = () =>
      openShareCardModal({ text: daily.daily_hadith.text_ar, source: daily.daily_hadith.source_ar, categoryLabel: 'حديث نبوي شريف' });
  }

  // Live countdown ticker
  const tickId = setInterval(() => {
    const el = document.getElementById('dash-countdown');
    if (!el) {
      clearInterval(tickId);
      return;
    }
    const nxt = computeNextPrayer(prayerData.times);
    if (nxt) el.textContent = nxt.countdown;
  }, 1000);
}
