import { apiFetch } from '../api.js';
import { player } from '../audio_player.js';
import { fetchTodayPrayerData } from '../prayer_engine.js';
import { calculateKhatmahProgress } from '../quran_engine.js';
import { store } from '../state.js';
import { escapeHtml, openShareCardModal, showToast } from '../ui.js';

export async function renderDeedsView(container, navigate) {
  container.innerHTML = `<div class="card">جاري تحميل أبواب الخير...</div>`;
  const [deedsRes, daily] = await Promise.all([apiFetch('/api/content/good-deeds'), apiFetch('/api/content/daily')]);
  const all = deedsRes.items || [];
  const todayStr = new Date().toISOString().slice(0, 10);

  const render = () => {
    const prog = store.get('progress');
    const doneToday = (prog.deeds_done && prog.deeds_done[todayStr]) || [];
    const ch = store.get('challenges');

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <div>
          <h1 class="heading-lg">أبواب الخير</h1>
          <p class="text-muted" style="margin:0;">أعمال صالحة يسيرة تُسجّل بينك وبين الله (بخصوصية تامة ودون أي منافسة علنية)</p>
        </div>
        <button class="btn btn-gold" data-nav="sadaqah">صفحات الصدقة الجارية</button>
      </div>

      ${daily.daily_deed ? `
        <section class="card-gold" style="margin-bottom:18px;">
          <span class="badge badge-gold">عمل الخير المقترح اليوم</span>
          <h2 class="heading-md" style="margin-top:8px;">${escapeHtml(daily.daily_deed.title_ar)}</h2>
          <p>${escapeHtml(daily.daily_deed.description_ar)}</p>
          <p class="text-muted">${escapeHtml(daily.daily_deed.encouragement_ar)}</p>
          <button class="btn ${doneToday.includes(daily.daily_deed.id) ? 'btn-gold' : 'btn-primary'}" data-toggle-deed="${daily.daily_deed.id}">
            ${doneToday.includes(daily.daily_deed.id) ? '✓ تم إنجازه سراً اليوم' : 'تمييز كمنجز اليوم'}
          </button>
        </section>
      ` : ''}

      <!-- Personal 7 or 30 Day Challenge -->
      <section class="card" style="margin-bottom:18px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <h3 class="heading-sm" style="margin:0;">تحدي الخير الشخصي الخاص بك</h3>
            <p class="text-muted" style="margin:4px 0 0;">
              ${ch.active_days ? `التحدي النشط: ${ch.active_days} يوماً · أنجزت ${(ch.completed_dates || []).length} أيام` : 'اختر تحدياً شخصياً للثبات على عمل صالح يومي لمدة 7 أو 30 يوماً'}
            </p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm btn-outline" id="ch-start-7">تحدي 7 أيام</button>
            <button class="btn btn-sm btn-outline" id="ch-start-30">تحدي 30 يوماً</button>
            ${ch.active_days ? `<button class="btn btn-sm btn-primary" id="ch-mark-today">${(ch.completed_dates || []).includes(todayStr) ? '✓ تم تسجيل اليوم' : 'سجّل إنجاز اليوم'}</button>` : ''}
          </div>
        </div>
      </section>

      <div class="grid grid-2">
        ${all.map((d) => {
          const isDone = doneToday.includes(d.id);
          return `
            <article class="card ${isDone ? 'card-gold' : ''}">
              <span class="badge">${escapeHtml(d.category_ar)}</span>
              <h3 class="heading-sm" style="margin-top:8px;">${escapeHtml(d.title_ar)}</h3>
              <p class="text-secondary">${escapeHtml(d.description_ar)}</p>
              <button class="btn btn-sm ${isDone ? 'btn-gold' : 'btn-primary'}" data-toggle-deed="${d.id}">
                ${isDone ? '✓ منجز اليوم' : 'تمييز كمنجز'}
              </button>
            </article>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('[data-nav]').forEach((b) => { b.onclick = () => navigate(b.dataset.nav); });
    container.querySelectorAll('[data-toggle-deed]').forEach((b) => {
      b.onclick = () => {
        const id = Number(b.dataset.toggleDeed);
        store.update('progress', (p) => {
          p.deeds_done = p.deeds_done || {};
          const cur = p.deeds_done[todayStr] || [];
          p.deeds_done[todayStr] = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
          return p;
        });
        render();
      };
    });
    document.getElementById('ch-start-7').onclick = () => {
      store.update('challenges', { active_days: 7, start_date: todayStr, completed_dates: [] });
      showToast('بدأ تحدي الخير الشخصي لمدة 7 أيام');
      render();
    };
    document.getElementById('ch-start-30').onclick = () => {
      store.update('challenges', { active_days: 30, start_date: todayStr, completed_dates: [] });
      showToast('بدأ تحدي الخير الشخصي لمدة 30 يوماً');
      render();
    };
    const mBtn = document.getElementById('ch-mark-today');
    if (mBtn) {
      mBtn.onclick = () => {
        store.update('challenges', (c) => {
          const dates = c.completed_dates || [];
          if (!dates.includes(todayStr)) c.completed_dates = [...dates, todayStr];
          return c;
        });
        showToast('بارك الله في ثباتك!');
        render();
      };
    }
  };
  render();
}

export async function renderRamadanView(container, navigate) {
  container.innerHTML = `<div class="card">جاري تحميل تجربة رمضان...</div>`;
  let monthLen = 30;
  let selectedDay = 1;

  const render = async () => {
    const [ramRes, prayerData, daily] = await Promise.all([
      apiFetch(`/api/content/ramadan?month_length=${monthLen}`),
      fetchTodayPrayerData(),
      apiFetch('/api/content/daily'),
    ]);
    const days = ramRes.days || [];
    if (daily.hijri.month === 9 && daily.hijri.day <= monthLen) {
      selectedDay = daily.hijri.day;
    }
    const curDay = days.find((d) => d.day_number === selectedDay) || days[0];
    const tracker = store.get('ramadan_tracker');
    const khatmah = calculateKhatmahProgress(store.get('khatmah'));
    const fasted = tracker.fasted_days || [];
    const lastTen = tracker.last_ten_nights || [];

    container.innerHTML = `
      <section class="hero-islamic" style="margin-bottom:20px;">
        <div class="hero-content">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
            <div>
              <span class="badge" style="background:rgba(208,175,108,0.24);color:#F7E3AC;">تجربة رمضان المبارك</span>
              <h1 class="heading-lg" style="color:#FAF7F0;margin-top:8px;">
                ${daily.ramadan_actual_month ? `اليوم ${daily.hijri.day} من شهر رمضان المبارك` : 'لوحة رمضان المبارك (معاينة وإعداد)'}
              </h1>
              <p style="margin:0;opacity:0.9;">توقيت الفجر (نهاية السحور): <strong>${prayerData.times.fajr}</strong> · وقت الإفطار (المغرب): <strong>${prayerData.times.maghrib}</strong></p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <select class="select" id="ram-len-select" style="width:auto;background:#0F3D2E;color:#FAF7F0;border-color:#D0AF6C;">
                <option value="30" ${monthLen === 30 ? 'selected' : ''}>رمضان 30 يوماً</option>
                <option value="29" ${monthLen === 29 ? 'selected' : ''}>رمضان 29 يوماً (حسب الرؤية)</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      <!-- Trackers -->
      <section class="grid grid-3" style="margin-bottom:18px;">
        <div class="card">
          <div style="display:flex;justify-content:space-between;"><strong>متابعة الصيام</strong><span class="badge badge-gold">${fasted.length}/${monthLen}</span></div>
          <div class="progress-track" style="margin:10px 0;"><div class="progress-fill" style="width:${Math.round((fasted.length / monthLen) * 100)}%"></div></div>
          <button class="btn btn-sm btn-primary" id="ram-toggle-fast">${fasted.includes(selectedDay) ? `✓ صمت اليوم ${selectedDay}` : `تسجيل صيام اليوم ${selectedDay}`}</button>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;"><strong>ختمة رمضان</strong><span class="badge badge-gold">${khatmah.percent}%</span></div>
          <div class="progress-track" style="margin:10px 0;"><div class="progress-fill" style="width:${khatmah.percent}%"></div></div>
          <button class="btn btn-sm btn-outline" data-nav="quran">فتح المصحف وخطة الختمة</button>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;"><strong>العشر الأواخر</strong><span class="badge badge-gold">${lastTen.length}/10</span></div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:10px;">
            ${Array.from({ length: 10 }, (_, i) => 21 + i).map((n) => `
              <button class="chip ${lastTen.includes(n) ? 'active' : ''}" style="padding:4px 9px;" data-ltn="${n}">ليلة ${n}</button>
            `).join('')}
          </div>
        </div>
      </section>

      <!-- Day Selector -->
      <section class="card" style="margin-bottom:18px;">
        <h3 class="heading-sm">أيام الشهر (${monthLen} يوماً)</h3>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
          ${days.map((d) => `<button class="chip ${d.day_number === selectedDay ? 'active' : ''}" data-ram-day="${d.day_number}">يوم ${d.day_number}</button>`).join('')}
        </div>
      </section>

      ${curDay ? `
        <section class="card-gold">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
            <h2 class="heading-md" style="margin:0;">${escapeHtml(curDay.title_ar)}</h2>
            <span class="badge">${escapeHtml(curDay.dua_note_ar)}</span>
          </div>
          <div class="grid grid-2" style="gap:14px;">
            <div class="card">
              <span class="badge badge-gold">آية للتدبر</span>
              <p style="font-family:var(--font-quran);font-size:1.4rem;margin:8px 0;">${escapeHtml(curDay.verse_ar)}</p>
              <span class="text-muted">${escapeHtml(curDay.verse_ref_ar)}</span>
            </div>
            <div class="card">
              <span class="badge badge-gold">حديث صحيح</span>
              <p style="font-family:var(--font-serif);font-size:1.25rem;margin:8px 0;">«${escapeHtml(curDay.hadith_ar)}»</p>
              <span class="text-muted">${escapeHtml(curDay.hadith_ref_ar)}</span>
            </div>
            <div class="card">
              <span class="badge">دعاء مقترح عام</span>
              <p style="font-family:var(--font-serif);font-size:1.2rem;margin:8px 0;">${escapeHtml(curDay.dua_ar)}</p>
              <div class="text-muted"><strong>الذكر:</strong> ${escapeHtml(curDay.dhikr_ar)}</div>
            </div>
            <div class="card">
              <span class="badge">عمل الخير والسنة</span>
              <p style="margin:8px 0 4px;"><strong>عمل الخير:</strong> ${escapeHtml(curDay.good_deed_ar)}</p>
              <p style="margin:0;"><strong>السنة:</strong> ${escapeHtml(curDay.sunnah_ar)}</p>
            </div>
          </div>
        </section>
      ` : ''}
    `;

    container.querySelectorAll('[data-nav]').forEach((b) => { b.onclick = () => navigate(b.dataset.nav); });
    document.getElementById('ram-len-select').onchange = (e) => { monthLen = Number(e.target.value); if (selectedDay > monthLen) selectedDay = monthLen; render(); };
    container.querySelectorAll('[data-ram-day]').forEach((b) => { b.onclick = () => { selectedDay = Number(b.dataset.ramDay); render(); }; });
    document.getElementById('ram-toggle-fast').onclick = () => {
      store.update('ramadan_tracker', (t) => {
        const list = t.fasted_days || [];
        t.fasted_days = list.includes(selectedDay) ? list.filter((x) => x !== selectedDay) : [...list, selectedDay];
        return t;
      });
      render();
    };
    container.querySelectorAll('[data-ltn]').forEach((b) => {
      b.onclick = () => {
        const n = Number(b.dataset.ltn);
        store.update('ramadan_tracker', (t) => {
          const list = t.last_ten_nights || [];
          t.last_ten_nights = list.includes(n) ? list.filter((x) => x !== n) : [...list, n];
          return t;
        });
        render();
      };
    });
  };
  await render();
}

export async function renderFridayView(container, navigate) {
  const prayerData = await fetchTodayPrayerData();
  const fridayDua = 'اللهم في يوم الجمعة المبارك، اغفر لنا ذنوبنا، واشرح صدورنا، واقضِ حوائجنا، وصلِّ وسلم وبارك على نبينا محمد ﷺ.';

  container.innerHTML = `
    <section class="hero-islamic" style="margin-bottom:20px;">
      <div class="hero-content">
        <span class="badge" style="background:rgba(208,175,108,0.24);color:#F7E3AC;">يوم الجمعة المبارك</span>
        <h1 class="heading-lg" style="color:#FAF7F0;margin-top:8px;">نورٌ بين الجمعتين وساعة استجابة</h1>
        <p style="margin:0;opacity:0.9;">وقت الظهر / الجمعة اليوم: <strong>${prayerData.times.dhuhr}</strong> · العصر: <strong>${prayerData.times.asr}</strong> · المغرب: <strong>${prayerData.times.maghrib}</strong></p>
      </div>
    </section>

    <div class="grid grid-2">
      <article class="card-gold">
        <span class="badge badge-gold">سنن وآداب الجمعة</span>
        <h3 class="heading-md" style="margin-top:8px;">1. قراءة سورة الكهف</h3>
        <p class="text-secondary">من قرأ سورة الكهف في يوم الجمعة أضاء له من النور ما بين الجمعتين (صححه الألباني في صحيح الجامع).</p>
        <button class="btn btn-primary" id="open-kahf-btn">فتح سورة الكهف الآن</button>
      </article>

      <article class="card">
        <span class="badge badge-gold">الإكثار من الصلاة على النبي ﷺ</span>
        <h3 class="heading-md" style="margin-top:8px;">اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ</h3>
        <p class="text-secondary">«أكثروا من الصلاة عليّ يوم الجمعة وليلة الجمعة» — حديث حسن.</p>
        <button class="btn btn-outline" id="salawat-quick-btn">سبّح وصلِّ على النبي ﷺ (<span id="salawat-cnt">0</span>)</button>
      </article>

      <article class="card">
        <span class="badge">ساعة الإجابة</span>
        <p style="font-family:var(--font-serif);font-size:1.3rem;margin:8px 0;">${fridayDua}</p>
        <p class="text-muted">تُرجى ساعة الإجابة في آخر ساعة بعد العصر قبل غروب الشمس يوم الجمعة.</p>
        <button class="btn btn-sm btn-outline" id="friday-card-btn">إنشاء بطاقة جمعة مباركة</button>
      </article>

      <article class="card">
        <span class="badge">الأعمال المستحبة يوم الجمعة</span>
        <ul class="text-secondary" style="margin:8px 0 0;padding-inline-start:18px;">
          <li>الغسل والتطيب ولبس أحسن الثياب.</li>
          <li>التبكير إلى المسجد والإنصات للخطبة.</li>
          <li>صلة الرحم والدعاء للمسلمين والأموات.</li>
        </ul>
      </article>
    </div>
  `;

  document.getElementById('open-kahf-btn').onclick = () => navigate('quran', { surah: 18 });
  let sCnt = 0;
  document.getElementById('salawat-quick-btn').onclick = () => {
    sCnt++;
    document.getElementById('salawat-cnt').textContent = sCnt;
    if (navigator.vibrate) navigator.vibrate(15);
  };
  document.getElementById('friday-card-btn').onclick = () => openShareCardModal({ text: fridayDua, source: 'نسألكم الدعاء في يوم الجمعة', categoryLabel: 'جمعة مباركة' });
}

export async function renderBedtimeView(container) {
  store.update('settings', { theme: 'bedtime' });
  store.applyThemeAndLanguage();

  const [adhkarRes, quranRes, recRes] = await Promise.all([
    apiFetch('/api/content/adhkar?category=sleep'),
    apiFetch('/api/quran/surahs/2'),
    apiFetch('/api/quran/reciters'),
  ]);
  const kursiAndEnd = (quranRes.ayahs || []).filter((a) => [255, 285, 286].includes(a.ayah_number));
  const reciter = (recRes.reciters || [])[3] || (recRes.reciters || [])[0]; // Alafasy or first

  container.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px;">
      <div>
        <span class="badge badge-gold">وضع النوم الهادئ</span>
        <h1 class="heading-lg" style="margin-top:6px;">طمأنينة ما قبل النوم</h1>
        <p class="text-muted" style="margin:0;">واجهة داكنة مريحة للعين تضم آية الكرسي وخواتيم البقرة والمعوذات وأذكار النوم</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary btn-sm" id="bed-play-mulk">تشغيل سورة الملك (مؤقت 20 د)</button>
        <button class="btn btn-outline btn-sm" id="bed-exit-theme">العودة للوضع المعتاد</button>
      </div>
    </div>

    <div class="grid" style="gap:16px;">
      <article class="card">
        <span class="badge badge-gold">آية الكرسي وخواتيم سورة البقرة</span>
        ${kursiAndEnd.map((a) => `
          <div style="margin-top:12px;padding-bottom:10px;border-bottom:1px solid var(--border-subtle);">
            <div class="quran-text" style="font-size:1.55rem;">${escapeHtml(a.text_uthmani)} <span class="arabic-verse-num">${a.ayah_number}</span></div>
          </div>
        `).join('')}
      </article>

      <article class="card">
        <span class="badge badge-gold">المعوذات الثلاث (ثلاث مرات مع النفث والمسح)</span>
        <p class="quran-text" style="font-size:1.45rem;">قُلْ هُوَ اللَّهُ أَحَدٌ... قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ... قُلْ أَعُوذُ بِرَبِّ النَّاسِ...</p>
      </article>

      ${(adhkarRes.items || []).map((item) => `
        <article class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong>${escapeHtml(item.title_ar)}</strong>
            <span class="text-muted">${escapeHtml(item.source_ar)}</span>
          </div>
          <p style="font-family:var(--font-serif);font-size:1.35rem;line-height:1.95;margin:0;">${escapeHtml(item.text_ar)}</p>
        </article>
      `).join('')}
    </div>
  `;

  document.getElementById('bed-play-mulk').onclick = () => {
    if (reciter) {
      player.playSurah(reciter, { number: 67, name_ar: 'الملك', ayah_count: 30 });
      player.setSleepTimer(20);
      showToast('تم تشغيل سورة الملك مع مؤقت نوم 20 دقيقة');
    }
  };
  document.getElementById('bed-exit-theme').onclick = () => {
    store.update('settings', { theme: 'light' });
    store.applyThemeAndLanguage();
    showToast('تمت العودة إلى المظهر المعتاد');
  };
}
