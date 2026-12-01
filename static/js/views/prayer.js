import { apiFetch } from '../api.js';
import { ADHAN_SOURCES, getNotificationPermissionStatus, playAdhan, requestNotificationPermission, scheduleTodayPrayerNotifications, stopAdhan, triggerLocalNotification } from '../notifications.js';
import { computeNextPrayer, fetchTodayPrayerData, PRAYER_ORDER } from '../prayer_engine.js';
import { store } from '../state.js';
import { escapeHtml, showToast } from '../ui.js';

const PRAYER_NAMES = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export async function renderPrayerView(container) {
  container.innerHTML = `<div class="card">جاري حساب مواقيت الصلاة...</div>`;

  const render = async () => {
    const settings = store.get('settings');
    const notifCfg = store.get('notifications');
    const now = new Date();

    const [meta, todayData, monthlyData] = await Promise.all([
      apiFetch('/api/prayer/meta'),
      fetchTodayPrayerData(),
      apiFetch(`/api/prayer/monthly?year=${now.getFullYear()}&month=${now.getMonth() + 1}&city_id=${settings.city_id || 'cairo'}&method=${settings.prayer_method || 'Egypt'}&asr_juristic=${settings.asr_juristic || 'Standard'}&hijri_adj=${settings.hijri_adj || 0}${settings.city_id === 'custom' && settings.custom_lat != null ? `&lat=${settings.custom_lat}&lng=${settings.custom_lng}&tz=${settings.custom_tz || 2}` : ''}`),
    ]);

    const nextInfo = computeNextPrayer(todayData.times);
    const perm = getNotificationPermissionStatus();

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px;">
        <div>
          <h1 class="heading-lg">مواقيت الصلاة والتنبيهات</h1>
          <p class="text-muted" style="margin:0;">حساب فلكي دقيق حسب الموقع والمدينة وطريقة الحساب المعتمدة</p>
        </div>
        <button class="btn btn-primary" id="btn-gps-locate">تحديد موقعي تلقائياً (GPS)</button>
      </div>

      <!-- Next Prayer & Timetable -->
      <section class="hero-islamic" style="margin-bottom:20px;">
        <div class="hero-content">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;margin-bottom:16px;">
            <div>
              <span class="badge" style="background:rgba(255,255,255,0.14);color:#FAF7F0;">${escapeHtml(todayData.location.name_ar)} · ${escapeHtml(todayData.hijri.formatted_ar)}</span>
              <h2 class="heading-md" style="color:#FAF7F0;margin-top:8px;">الصلاة القادمة: ${PRAYER_NAMES[nextInfo.key]} (${nextInfo.time})</h2>
            </div>
            <div style="font-size:2.1rem;font-weight:700;color:#E6C77E;font-variant-numeric:tabular-nums;" id="prayer-page-countdown">${nextInfo.countdown}</div>
          </div>

          <div class="prayer-strip">
            ${PRAYER_ORDER.map((k) => `
              <div class="prayer-cell ${nextInfo.key === k ? 'next-up' : ''}">
                <div class="p-name">${PRAYER_NAMES[k]}</div>
                <div class="p-time">${todayData.times[k]}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <!-- Muezzin / Adhan Settings -->
      <section class="card card-gold" style="margin-bottom:20px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;">
          <div>
            <span class="badge badge-gold">المؤذن التلقائي</span>
            <h3 class="heading-md" style="margin:6px 0 2px;">تشغيل صوت الأذان عند دخول وقت الصلاة</h3>
            <p class="text-muted" style="margin:0;font-size:0.84rem;">يعمل تلقائياً مع إشعار قبل كل صلاة بـ 10 دقائق طالما التطبيق مفتوح أو يعمل في المتصفح (بعض الهواتف توقف صوت المتصفح عند إغلاق التطبيق كلياً).</p>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-weight:700;cursor:pointer;">
            <input type="checkbox" id="adhan-global-enabled" ${notifCfg.adhan_enabled !== false ? 'checked' : ''} />
            تفعيل المؤذن
          </label>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <select class="select" id="adhan-source-sel" style="max-width:300px;">
            ${Object.entries(ADHAN_SOURCES).map(([k, v]) => `<option value="${k}" ${(notifCfg.adhan_source || 'alafasy') === k ? 'selected' : ''}>${escapeHtml(v.label)}</option>`).join('')}
          </select>
          ${(notifCfg.adhan_source || 'alafasy') === 'custom' ? `<input type="url" class="input" id="adhan-custom-url" value="${escapeHtml(notifCfg.adhan_custom_url || '')}" placeholder="رابط ملف MP3 للأذان..." style="max-width:260px;" />` : ''}
          <button class="btn btn-sm btn-primary" id="btn-test-adhan">تجربة صوت المؤذن</button>
          <button class="btn btn-sm btn-outline" id="btn-stop-adhan">إيقاف الصوت</button>
          <button class="btn btn-sm btn-gold" id="btn-preset-10min">ضبط الكل: 10 دقائق + الأذان</button>
        </div>
      </section>

      <!-- Per-Prayer Notifications Settings (Honest Permissions & Limitations) -->
      <section class="card" style="margin-bottom:20px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
          <div>
            <h3 class="heading-md" style="margin:0;">إعدادات تنبيهات كل صلاة</h3>
            <p class="text-muted" style="margin:4px 0 0;font-size:0.84rem;">${escapeHtml(meta.push_capabilities.honest_note_ar)}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <span class="badge ${perm === 'granted' ? 'badge-gold' : ''}">حالة إذن المتصفح: ${perm === 'granted' ? 'مسموح ✓' : perm === 'denied' ? 'مرفوض من المتصفح' : perm === 'unsupported' ? 'غير مدعوم' : 'بانتظار الإذن'}</span>
            ${perm !== 'granted' && perm !== 'unsupported' ? `<button class="btn btn-sm btn-primary" id="req-notif-perm">تفعيل إذن الإشعارات</button>` : ''}
            ${perm === 'granted' ? `<button class="btn btn-sm btn-outline" id="test-notif-btn">تجربة إشعار</button>` : ''}
          </div>
        </div>

        <div class="table-wrap">
          <table class="sakina-table">
            <thead>
              <tr>
                <th>الصلاة</th>
                <th>تفعيل</th>
                <th>تنبيه قبل الصلاة (دقيقة)</th>
                <th>عند دخول الوقت</th>
                <th>تشغيل المؤذن</th>
                <th>تذكير بعد الصلاة (دقيقة)</th>
                <th>تنبيه صامت</th>
              </tr>
            </thead>
            <tbody>
              ${PRAYER_ORDER.map((k) => {
                const p = (notifCfg.prayers && notifCfg.prayers[k]) || { enabled: k !== 'sunrise', before_min: k !== 'sunrise' ? 10 : 0, at_time: k !== 'sunrise', adhan: k !== 'sunrise', after_min: 0, silent: false };
                return `
                  <tr>
                    <td><strong>${PRAYER_NAMES[k]}</strong> (${todayData.times[k]})</td>
                    <td><input type="checkbox" data-pn-enabled="${k}" ${p.enabled ? 'checked' : ''} /></td>
                    <td><input type="number" class="input" style="width:84px;padding:5px 8px;" min="0" max="60" value="${p.before_min ?? 10}" data-pn-before="${k}" /></td>
                    <td><input type="checkbox" data-pn-at="${k}" ${p.at_time ? 'checked' : ''} /></td>
                    <td><input type="checkbox" data-pn-adhan="${k}" ${p.adhan !== false && k !== 'sunrise' ? 'checked' : ''} ${k === 'sunrise' ? 'disabled' : ''} /></td>
                    <td><input type="number" class="input" style="width:84px;padding:5px 8px;" min="0" max="60" value="${p.after_min || 0}" data-pn-after="${k}" /></td>
                    <td><input type="checkbox" data-pn-silent="${k}" ${p.silent ? 'checked' : ''} /></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <!-- Monthly Prayer Timetable -->
      <section class="card">
        <h3 class="heading-md" style="margin-bottom:12px;">جدول مواقيت الصلاة الشهري (${now.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' })})</h3>
        <div class="table-wrap" style="max-height:420px;overflow-y:auto;">
          <table class="sakina-table">
            <thead>
              <tr>
                <th>التاريخ</th>
                <th>الهجري</th>
                <th>الفجر</th>
                <th>الشروق</th>
                <th>الظهر</th>
                <th>العصر</th>
                <th>المغرب</th>
                <th>العشاء</th>
              </tr>
            </thead>
            <tbody>
              ${monthlyData.days.map((d) => `
                <tr style="${d.date === todayData.date ? 'background:var(--gold-soft);font-weight:700;' : ''}">
                  <td>${d.weekday_ar} ${d.day}</td>
                  <td>${escapeHtml(d.hijri_formatted)}</td>
                  <td>${d.times.fajr}</td>
                  <td>${d.times.sunrise}</td>
                  <td>${d.times.dhuhr}</td>
                  <td>${d.times.asr}</td>
                  <td>${d.times.maghrib}</td>
                  <td>${d.times.isha}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;

    document.getElementById('btn-gps-locate').onclick = () => {
      if (!navigator.geolocation) return showToast('متصفحك لا يدعم تحديد الموقع الجغرافي');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const tz = -new Date().getTimezoneOffset() / 60;
          store.update('settings', {
            city_id: 'custom',
            custom_lat: pos.coords.latitude,
            custom_lng: pos.coords.longitude,
            custom_tz: tz,
          });
          showToast('تم تحديث الموقع بناءً على إحداثيات جهازك');
          render();
        },
        () => showToast('تعذر الحصول على إذن الموقع من المتصفح، يمكنك اختيار مدينتك يدوياً.')
      );
    };

    const reqBtn = document.getElementById('req-notif-perm');
    if (reqBtn) {
      reqBtn.onclick = async () => {
        const res = await requestNotificationPermission();
        if (res === 'granted') {
          scheduleTodayPrayerNotifications(todayData.times);
          showToast('تم تفعيل إذن الإشعارات وجدولة صلوات اليوم');
        } else {
          showToast('لم يتم منح إذن الإشعارات من المتصفح');
        }
        render();
      };
    }

    const testBtn = document.getElementById('test-notif-btn');
    if (testBtn) {
      testBtn.onclick = async () => {
        await triggerLocalNotification('سكينة — تنبيه تجريبي', 'حيَّ على الصلاة، جعل الله أوقاتكم عامرة بالسكينة.');
      };
    }

    document.getElementById('adhan-global-enabled').onchange = (e) => {
      store.update('notifications', { adhan_enabled: e.target.checked });
      scheduleTodayPrayerNotifications(todayData.times);
      showToast(e.target.checked ? 'تم تفعيل المؤذن التلقائي' : 'تم إيقاف المؤذن التلقائي');
    };
    document.getElementById('adhan-source-sel').onchange = (e) => {
      store.update('notifications', { adhan_source: e.target.value });
      render();
    };
    const customUrlEl = document.getElementById('adhan-custom-url');
    if (customUrlEl) {
      customUrlEl.onchange = (e) => {
        store.update('notifications', { adhan_custom_url: e.target.value.trim() });
        showToast('تم حفظ رابط الأذان المخصص');
      };
    }
    document.getElementById('btn-test-adhan').onclick = () => {
      playAdhan('الصلاة (تجربة)');
      showToast('جاري تشغيل صوت المؤذن التجريبي');
    };
    document.getElementById('btn-stop-adhan').onclick = () => {
      stopAdhan();
      showToast('تم إيقاف صوت المؤذن');
    };
    document.getElementById('btn-preset-10min').onclick = () => {
      store.update('notifications', (n) => {
        n.enabled = true;
        n.adhan_enabled = true;
        n.morning_adhkar = true;
        n.evening_adhkar = true;
        n.quran_reminder = true;
        n.friday_reminder = true;
        n.occasion_reminders = true;
        n.prayers = n.prayers || {};
        ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].forEach((k) => {
          n.prayers[k] = { enabled: true, before_min: 10, at_time: true, adhan: true, after_min: 0, silent: false };
        });
        return n;
      });
      scheduleTodayPrayerNotifications(todayData.times);
      showToast('تم ضبط جميع الصلوات على تنبيه قبل 10 دقائق + الأذان التلقائي');
      render();
    };

    // Wire per-prayer notification checkboxes/inputs
    PRAYER_ORDER.forEach((k) => {
      const saveRow = () => {
        store.update('notifications', (n) => {
          n.prayers = n.prayers || {};
          n.prayers[k] = {
            enabled: container.querySelector(`[data-pn-enabled="${k}"]`).checked,
            before_min: Number(container.querySelector(`[data-pn-before="${k}"]`).value || 0),
            at_time: container.querySelector(`[data-pn-at="${k}"]`).checked,
            adhan: container.querySelector(`[data-pn-adhan="${k}"]`).checked,
            after_min: Number(container.querySelector(`[data-pn-after="${k}"]`).value || 0),
            silent: container.querySelector(`[data-pn-silent="${k}"]`).checked,
          };
          return n;
        });
        scheduleTodayPrayerNotifications(todayData.times);
        showToast(`تم حفظ تنبيه ${PRAYER_NAMES[k]}`);
      };
      container.querySelector(`[data-pn-enabled="${k}"]`).onchange = saveRow;
      container.querySelector(`[data-pn-before="${k}"]`).onchange = saveRow;
      container.querySelector(`[data-pn-at="${k}"]`).onchange = saveRow;
      container.querySelector(`[data-pn-adhan="${k}"]`).onchange = saveRow;
      container.querySelector(`[data-pn-after="${k}"]`).onchange = saveRow;
      container.querySelector(`[data-pn-silent="${k}"]`).onchange = saveRow;
    });

    const tick = setInterval(() => {
      const el = document.getElementById('prayer-page-countdown');
      if (!el) { clearInterval(tick); return; }
      const n = computeNextPrayer(todayData.times);
      if (n) el.textContent = n.countdown;
    }, 1000);
  };

  await render();
}
