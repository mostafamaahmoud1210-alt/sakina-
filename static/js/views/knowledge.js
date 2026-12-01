import { apiFetch } from '../api.js';
import { store } from '../state.js';
import { copyText, escapeHtml, openReportModal, openShareCardModal, showToast, speakArabic } from '../ui.js';

const DUA_CATS = [
  ['all', 'الكل'],
  ['provision', 'الرزق'],
  ['success', 'التوفيق'],
  ['marriage', 'الزواج'],
  ['children', 'الذرية'],
  ['healing', 'الشفاء'],
  ['travel', 'السفر'],
  ['debt', 'قضاء الدين'],
  ['anxiety', 'الهم والكرب'],
  ['forgiveness', 'المغفرة'],
  ['parents', 'الوالدين'],
  ['deceased', 'المتوفين'],
  ['night_prayer', 'قيام الليل'],
  ['quranic', 'قرآنية'],
  ['prophetic', 'نبوية'],
];

const HADITH_CATS = [
  ['all', 'الكل'],
  ['character', 'الأخلاق'],
  ['prayer', 'الصلاة'],
  ['fasting', 'الصيام'],
  ['charity', 'الصدقة'],
  ['mercy', 'الرحمة'],
  ['parents', 'بر الوالدين'],
  ['forgiveness', 'المغفرة'],
  ['quran', 'القرآن'],
  ['manners', 'حسن الخلق'],
];

const STORY_CATS = [
  ['all', 'الكل'],
  ['prophets', 'قصص الأنبياء'],
  ['companions', 'قصص الصحابة'],
  ['seerah', 'السيرة النبوية'],
  ['history', 'أعلام التاريخ'],
  ['quran_lessons', 'دروس من القرآن'],
  ['manners', 'مكارم الأخلاق'],
  ['knowledge', 'المعرفة الإسلامية'],
];

export async function renderDuasView(container) {
  container.innerHTML = `<div class="card">جاري تحميل مكتبة الأدعية...</div>`;
  const [duasRes, dailyRes] = await Promise.all([apiFetch('/api/content/duas'), apiFetch('/api/content/daily')]);
  const all = duasRes.items || [];
  let activeCat = 'all';
  let q = '';

  const render = () => {
    const favs = store.get('favorites').duas || [];
    const list = all.filter((d) => {
      if (activeCat !== 'all' && d.category !== activeCat) return false;
      if (q && !(d.title_ar.includes(q) || d.text_ar.includes(q) || d.source_ar.includes(q))) return false;
      return true;
    });

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <div>
          <h1 class="heading-lg">مكتبة الأدعية الموثقة</h1>
          <p class="text-muted" style="margin:0;">أدعية قرآنية ونبوية مأثورة مصنفة حسب الحاجة والمقام</p>
        </div>
        <input type="text" class="input" id="dua-search" value="${escapeHtml(q)}" placeholder="ابحث في الأدعية..." style="max-width:250px;" />
      </div>

      ${dailyRes.daily_dua ? `
        <section class="card-gold" style="margin-bottom:18px;">
          <span class="badge badge-gold">دعاء اليوم المختار</span>
          <p style="font-family:var(--font-serif);font-size:1.45rem;margin:8px 0;">${escapeHtml(dailyRes.daily_dua.text_ar)}</p>
          <span class="text-muted">المصدر: ${escapeHtml(dailyRes.daily_dua.source_ar)}</span>
        </section>
      ` : ''}

      <div class="chips-row">
        ${DUA_CATS.map(([id, label]) => `<button class="chip ${activeCat === id ? 'active' : ''}" data-cat="${id}">${label}</button>`).join('')}
      </div>

      <div class="grid grid-2">
        ${list.map((d) => {
          const isFav = favs.some((x) => x.id === d.id);
          return `
            <article class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span class="badge">${escapeHtml(d.category_ar)}</span>
                <span class="text-muted" style="font-size:0.8rem;">${escapeHtml(d.source_ar)}</span>
              </div>
              <h3 class="heading-sm">${escapeHtml(d.title_ar)}</h3>
              <p style="font-family:var(--font-serif);font-size:1.32rem;line-height:1.95;margin:8px 0;">${escapeHtml(d.text_ar)}</p>
              ${d.explanation_ar ? `<p class="text-muted">${escapeHtml(d.explanation_ar)}</p>` : ''}
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
                <button class="btn btn-sm btn-outline" data-fav="${d.id}">${isFav ? '★ مفضل' : '☆ مفضلة'}</button>
                <button class="btn btn-sm btn-outline" data-copy="${d.id}">نسخ</button>
                <button class="btn btn-sm btn-outline" data-share="${d.id}">بطاقة</button>
                <button class="btn btn-sm btn-outline" data-rep="${d.id}">إبلاغ</button>
              </div>
            </article>
          `;
        }).join('') || `<div class="card">لا توجد أدعية مطابقة.</div>`}
      </div>
    `;

    document.getElementById('dua-search').oninput = (e) => {
      q = e.target.value;
      render();
      const inp = document.getElementById('dua-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };
    container.querySelectorAll('[data-cat]').forEach((b) => { b.onclick = () => { activeCat = b.dataset.cat; render(); }; });
    list.forEach((d) => {
      const f = container.querySelector(`[data-fav="${d.id}"]`);
      if (f) f.onclick = () => {
        store.update('favorites', (x) => {
          const cur = x.duas || [];
          x.duas = cur.some((i) => i.id === d.id) ? cur.filter((i) => i.id !== d.id) : [d, ...cur];
          return x;
        });
        render();
      };
      const c = container.querySelector(`[data-copy="${d.id}"]`);
      if (c) c.onclick = () => copyText(`${d.text_ar}\n— ${d.source_ar}`);
      const s = container.querySelector(`[data-share="${d.id}"]`);
      if (s) s.onclick = () => openShareCardModal({ text: d.text_ar, source: d.source_ar, categoryLabel: d.category_ar });
      const r = container.querySelector(`[data-rep="${d.id}"]`);
      if (r) r.onclick = () => openReportModal('dua', d.id);
    });
  };
  render();
}

export async function renderHadithView(container) {
  container.innerHTML = `<div class="card">جاري تحميل الأحاديث النبوية...</div>`;
  const [res, daily] = await Promise.all([apiFetch('/api/content/hadiths'), apiFetch('/api/content/daily')]);
  const all = res.items || [];
  let activeCat = 'all';
  let q = '';

  const render = () => {
    const favs = store.get('favorites').hadiths || [];
    const list = all.filter((h) => {
      if (activeCat !== 'all' && h.category !== activeCat) return false;
      if (q && !(h.text_ar.includes(q) || h.explanation_ar.includes(q) || h.narrator_ar.includes(q))) return false;
      return true;
    });

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <div>
          <h1 class="heading-lg">الأحاديث النبوية الصحيحة</h1>
          <p class="text-muted" style="margin:0;">أحاديث موثقة بدرجة الصحة والراوي والمصدر والشرح الميسر</p>
        </div>
        <input type="text" class="input" id="hadith-search" value="${escapeHtml(q)}" placeholder="ابحث في الأحاديث..." style="max-width:250px;" />
      </div>

      ${daily.daily_hadith ? `
        <section class="card-gold" style="margin-bottom:18px;">
          <span class="badge badge-gold">حديث اليوم (${escapeHtml(daily.daily_hadith.grading_ar)})</span>
          <p style="font-family:var(--font-serif);font-size:1.4rem;margin:8px 0;">«${escapeHtml(daily.daily_hadith.text_ar)}»</p>
          <p class="text-secondary" style="margin:0;">الراوي: ${escapeHtml(daily.daily_hadith.narrator_ar)} · ${escapeHtml(daily.daily_hadith.source_ar)}</p>
        </section>
      ` : ''}

      <div class="chips-row">
        ${HADITH_CATS.map(([id, label]) => `<button class="chip ${activeCat === id ? 'active' : ''}" data-cat="${id}">${label}</button>`).join('')}
      </div>

      <div class="grid" style="gap:14px;">
        ${list.map((h) => {
          const isFav = favs.some((x) => x.id === h.id);
          return `
            <article class="card">
              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin-bottom:8px;">
                <div style="display:flex;gap:6px;">
                  <span class="badge">${escapeHtml(h.category_ar)}</span>
                  <span class="badge badge-gold">${escapeHtml(h.grading_ar)}</span>
                </div>
                <span class="text-muted" style="font-size:0.82rem;">${escapeHtml(h.source_ar)} ${h.hadith_number ? `(${escapeHtml(h.hadith_number)})` : ''}</span>
              </div>
              <p style="font-family:var(--font-serif);font-size:1.38rem;line-height:1.95;margin:8px 0;">«${escapeHtml(h.text_ar)}»</p>
              <p class="text-muted" style="margin:0 0 8px;"><strong>الراوي:</strong> ${escapeHtml(h.narrator_ar)}</p>
              <div class="card-soft" style="padding:12px;margin-bottom:10px;">
                <div><strong>الشرح:</strong> ${escapeHtml(h.explanation_ar)}</div>
                <div style="margin-top:4px;"><strong>الدرس العملي:</strong> ${escapeHtml(h.lesson_ar)}</div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-sm btn-outline" data-fav="${h.id}">${isFav ? '★ مفضل' : '☆ مفضلة'}</button>
                <button class="btn btn-sm btn-outline" data-copy="${h.id}">نسخ</button>
                <button class="btn btn-sm btn-outline" data-share="${h.id}">بطاقة</button>
                <button class="btn btn-sm btn-outline" data-rep="${h.id}">إبلاغ</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;

    document.getElementById('hadith-search').oninput = (e) => {
      q = e.target.value;
      render();
      const inp = document.getElementById('hadith-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };
    container.querySelectorAll('[data-cat]').forEach((b) => { b.onclick = () => { activeCat = b.dataset.cat; render(); }; });
    list.forEach((h) => {
      container.querySelector(`[data-fav="${h.id}"]`).onclick = () => {
        store.update('favorites', (x) => {
          const cur = x.hadiths || [];
          x.hadiths = cur.some((i) => i.id === h.id) ? cur.filter((i) => i.id !== h.id) : [h, ...cur];
          return x;
        });
        render();
      };
      container.querySelector(`[data-copy="${h.id}"]`).onclick = () => copyText(`«${h.text_ar}»\n— ${h.source_ar}`);
      container.querySelector(`[data-share="${h.id}"]`).onclick = () => openShareCardModal({ text: `«${h.text_ar}»`, source: h.source_ar, categoryLabel: 'حديث نبوي شريف' });
      container.querySelector(`[data-rep="${h.id}"]`).onclick = () => openReportModal('hadith', h.id);
    });
  };
  render();
}

export async function renderSunnahView(container) {
  container.innerHTML = `<div class="card">جاري تحميل سنة اليوم...</div>`;
  const [res, daily] = await Promise.all([apiFetch('/api/content/sunnahs'), apiFetch('/api/content/daily')]);
  const all = res.items || [];
  let q = '';
  const todayStr = new Date().toISOString().slice(0, 10);

  const render = () => {
    const prog = store.get('progress');
    const doneToday = (prog.sunnah_done && prog.sunnah_done[todayStr]) || [];
    const list = all.filter((s) => !q || s.title_ar.includes(q) || s.explanation_ar.includes(q) || s.practical_ar.includes(q));
    const totalHistoryCount = Object.values(prog.sunnah_done || {}).reduce((acc, arr) => acc + arr.length, 0);

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <div>
          <h1 class="heading-lg">سنة اليوم ومكتبة السنن النبوية</h1>
          <p class="text-muted" style="margin:0;">إحياء السنن الثابتة بالأدلة الصحيحة وتطبيقها في حياتنا اليومية · إجمالي تطبيقاتك: ${totalHistoryCount}</p>
        </div>
        <input type="text" class="input" id="sunnah-search" value="${escapeHtml(q)}" placeholder="ابحث في السنن..." style="max-width:250px;" />
      </div>

      ${daily.daily_sunnah ? `
        <section class="card-gold" style="margin-bottom:18px;">
          <span class="badge badge-gold">سنة اليوم</span>
          <h2 class="heading-md" style="margin-top:8px;">${escapeHtml(daily.daily_sunnah.title_ar)}</h2>
          <p>${escapeHtml(daily.daily_sunnah.explanation_ar)}</p>
          <p class="text-secondary"><strong>التطبيق العملي:</strong> ${escapeHtml(daily.daily_sunnah.practical_ar)}</p>
          <p class="text-muted"><strong>الدليل:</strong> «${escapeHtml(daily.daily_sunnah.evidence_ar)}» — ${escapeHtml(daily.daily_sunnah.reference_ar)}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn ${doneToday.includes(daily.daily_sunnah.id) ? 'btn-gold' : 'btn-primary'}" data-toggle-sunnah="${daily.daily_sunnah.id}">
              ${doneToday.includes(daily.daily_sunnah.id) ? '✓ تم تطبيقها اليوم' : 'تمييز كمطبّقة اليوم'}
            </button>
            <button class="btn btn-outline" id="share-daily-sunnah">بطاقة مشاركة</button>
          </div>
        </section>
      ` : ''}

      <div class="grid grid-2">
        ${list.map((s) => {
          const isDone = doneToday.includes(s.id);
          return `
            <article class="card ${isDone ? 'card-gold' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span class="badge">${escapeHtml(s.category_ar)}</span>
                <span class="text-muted" style="font-size:0.8rem;">${escapeHtml(s.reference_ar)}</span>
              </div>
              <h3 class="heading-sm">${escapeHtml(s.title_ar)}</h3>
              <p class="text-secondary">${escapeHtml(s.explanation_ar)}</p>
              <div class="card-soft" style="padding:10px;margin-bottom:10px;font-size:0.88rem;">
                <div><strong>التطبيق:</strong> ${escapeHtml(s.practical_ar)}</div>
                <div style="margin-top:4px;"><strong>الدليل:</strong> ${escapeHtml(s.evidence_ar)}</div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-sm ${isDone ? 'btn-gold' : 'btn-primary'}" data-toggle-sunnah="${s.id}">
                  ${isDone ? '✓ مطبّقة اليوم' : 'طبّقتها اليوم'}
                </button>
                <button class="btn btn-sm btn-outline" data-share-sunnah="${s.id}">بطاقة</button>
                <button class="btn btn-sm btn-outline" data-rep-sunnah="${s.id}">إبلاغ</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;

    document.getElementById('sunnah-search').oninput = (e) => {
      q = e.target.value;
      render();
      const inp = document.getElementById('sunnah-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };

    const sBtn = document.getElementById('share-daily-sunnah');
    if (sBtn && daily.daily_sunnah) {
      sBtn.onclick = () => openShareCardModal({ text: `${daily.daily_sunnah.title_ar}: ${daily.daily_sunnah.practical_ar}`, source: daily.daily_sunnah.reference_ar, categoryLabel: 'سنة اليوم' });
    }

    container.querySelectorAll('[data-toggle-sunnah]').forEach((b) => {
      b.onclick = () => {
        const sid = Number(b.dataset.toggleSunnah);
        store.update('progress', (p) => {
          p.sunnah_done = p.sunnah_done || {};
          const cur = p.sunnah_done[todayStr] || [];
          p.sunnah_done[todayStr] = cur.includes(sid) ? cur.filter((x) => x !== sid) : [...cur, sid];
          return p;
        });
        render();
      };
    });

    list.forEach((s) => {
      const sh = container.querySelector(`[data-share-sunnah="${s.id}"]`);
      if (sh) sh.onclick = () => openShareCardModal({ text: `${s.title_ar}: ${s.practical_ar}`, source: s.reference_ar, categoryLabel: 'سنة نبوية' });
      const rp = container.querySelector(`[data-rep-sunnah="${s.id}"]`);
      if (rp) rp.onclick = () => openReportModal('sunnah', s.id);
    });
  };
  render();
}

export async function renderNamesView(container) {
  container.innerHTML = `<div class="card">جاري تحميل أسماء الله الحسنى...</div>`;
  const [res, daily] = await Promise.all([apiFetch('/api/content/allah-names'), apiFetch('/api/content/daily')]);
  const all = res.items || [];
  let q = '';

  const render = () => {
    const list = all.filter((n) => !q || n.name_ar.includes(q) || n.meaning_ar.includes(q) || n.explanation_ar.includes(q));
    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <div>
          <h1 class="heading-lg">أسماء الله الحسنى (99 اسماً)</h1>
          <p class="text-muted" style="margin:0;">تأمّل معاني الأسماء الحسنى وآثارها الإيمانية وأدعيتها</p>
        </div>
        <input type="text" class="input" id="names-search" value="${escapeHtml(q)}" placeholder="ابحث عن اسم أو معنى..." style="max-width:250px;" />
      </div>

      ${daily.daily_name ? `
        <section class="hero-islamic" style="margin-bottom:20px;">
          <div class="hero-content">
            <span class="badge" style="background:rgba(208,175,108,0.24);color:#F7E3AC;">اسم الله اليوم</span>
            <h2 style="font-family:var(--font-serif);font-size:2.4rem;margin:8px 0 4px;color:#FAF7F0;">${escapeHtml(daily.daily_name.name_ar)}</h2>
            <p style="margin:0 0 8px;opacity:0.95;font-size:1.05rem;"><strong>المعنى:</strong> ${escapeHtml(daily.daily_name.meaning_ar)} — ${escapeHtml(daily.daily_name.explanation_ar)}</p>
            <p style="margin:0;color:#E6C77E;"><strong>تأمل:</strong> ${escapeHtml(daily.daily_name.reflection_ar)}</p>
          </div>
        </section>
      ` : ''}

      <div class="grid grid-3">
        ${list.map((n) => `
          <article class="card card-hover">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="badge badge-gold">${n.id}</span>
              <span class="text-muted" style="font-size:0.78rem;">${escapeHtml(n.reference_ar)}</span>
            </div>
            <h3 style="font-family:var(--font-serif);font-size:1.85rem;margin:8px 0 4px;color:var(--emerald-900);">${escapeHtml(n.name_ar)}</h3>
            <div style="font-weight:700;margin-bottom:6px;">${escapeHtml(n.meaning_ar)}</div>
            <p class="text-secondary" style="font-size:0.88rem;margin:0 0 8px;">${escapeHtml(n.explanation_ar)}</p>
            ${n.dua_ar ? `<div class="card-soft" style="padding:8px 10px;font-size:0.84rem;margin-bottom:6px;"><strong>دعاء:</strong> ${escapeHtml(n.dua_ar)}</div>` : ''}
            ${n.reflection_ar ? `<div class="text-muted" style="font-size:0.82rem;"><strong>تأمل:</strong> ${escapeHtml(n.reflection_ar)}</div>` : ''}
          </article>
        `).join('')}
      </div>
    `;
    document.getElementById('names-search').oninput = (e) => {
      q = e.target.value;
      render();
      const inp = document.getElementById('names-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };
  };
  render();
}

export async function renderStoriesView(container) {
  container.innerHTML = `<div class="card">جاري تحميل القصص والمعرفة الإسلامية...</div>`;
  const res = await apiFetch('/api/content/stories');
  const all = res.items || [];
  let activeCat = 'all';
  let q = '';

  const render = () => {
    const list = all.filter((s) => {
      if (activeCat !== 'all' && s.category !== activeCat) return false;
      if (q && !(s.title_ar.includes(q) || s.content_ar.includes(q) || s.summary_ar.includes(q))) return false;
      return true;
    });

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <div>
          <h1 class="heading-lg">قصص الأنبياء والمعرفة الإسلامية</h1>
          <p class="text-muted" style="margin:0;">محتوى تربوي موثق المصادر من القرآن الكريم والسنة الصحيحة والتاريخ المعتبر</p>
        </div>
        <input type="text" class="input" id="stories-search" value="${escapeHtml(q)}" placeholder="ابحث في القصص..." style="max-width:250px;" />
      </div>

      <div class="chips-row">
        ${STORY_CATS.map(([id, label]) => `<button class="chip ${activeCat === id ? 'active' : ''}" data-cat="${id}">${label}</button>`).join('')}
      </div>

      <div class="grid" style="gap:16px;">
        ${list.map((s) => `
          <article class="card">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin-bottom:8px;">
              <div style="display:flex;gap:6px;">
                <span class="badge">${escapeHtml(s.category_ar)}</span>
                <span class="badge badge-gold">وقت القراءة: ${s.reading_minutes} دقائق</span>
              </div>
              <span class="text-muted" style="font-size:0.82rem;">المصدر: ${escapeHtml(s.reference_ar)}</span>
            </div>
            <h2 class="heading-md">${escapeHtml(s.title_ar)}</h2>
            <p class="text-muted" style="margin-bottom:10px;">${escapeHtml(s.summary_ar)}</p>
            <p style="line-height:1.95;font-size:1.02rem;">${escapeHtml(s.content_ar)}</p>
            ${s.related_verses_ar ? `<div class="card-soft" style="padding:10px 14px;margin-bottom:10px;font-family:var(--font-serif);font-size:1.15rem;">${escapeHtml(s.related_verses_ar)}</div>` : ''}
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-top:8px;">
              <span class="text-secondary"><strong>العبرة المستفادة:</strong> ${escapeHtml(s.lesson_ar)}</span>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-sm btn-outline" data-speak-story="${s.id}">استماع صوتي</button>
                <button class="btn btn-sm btn-outline" data-rep-story="${s.id}">إبلاغ</button>
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    `;

    document.getElementById('stories-search').oninput = (e) => {
      q = e.target.value;
      render();
      const inp = document.getElementById('stories-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };
    container.querySelectorAll('[data-cat]').forEach((b) => { b.onclick = () => { activeCat = b.dataset.cat; render(); }; });
    list.forEach((s) => {
      container.querySelector(`[data-speak-story="${s.id}"]`).onclick = () => speakArabic(`${s.title_ar}. ${s.content_ar}`);
      container.querySelector(`[data-rep-story="${s.id}"]`).onclick = () => openReportModal('story', s.id);
    });
  };
  render();
}
