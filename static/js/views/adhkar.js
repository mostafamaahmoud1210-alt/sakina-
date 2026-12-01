import { apiFetch } from '../api.js';
import { store } from '../state.js';
import { copyText, escapeHtml, openReportModal, openShareCardModal, showToast, speakArabic } from '../ui.js';

const ADHKAR_CATEGORIES = [
  { id: 'all', label: 'الكل' },
  { id: 'morning', label: 'أذكار الصباح' },
  { id: 'evening', label: 'أذكار المساء' },
  { id: 'after_prayer', label: 'أذكار بعد الصلاة' },
  { id: 'sleep', label: 'أذكار النوم' },
  { id: 'wakeup', label: 'أذكار الاستيقاظ' },
  { id: 'home', label: 'دخول وخروج المنزل' },
  { id: 'mosque', label: 'دخول وخروج المسجد' },
  { id: 'food', label: 'الطعام والشراب' },
  { id: 'travel', label: 'السفر' },
  { id: 'wudu', label: 'الوضوء' },
  { id: 'distress', label: 'الكرب والهم' },
  { id: 'ruqyah', label: 'الرقية الشرعية' },
  { id: 'prophetic', label: 'الأدعية النبوية' },
  { id: 'quranic', label: 'الأدعية القرآنية' },
];

export async function renderAdhkarView(container) {
  container.innerHTML = `<div class="card">جاري تحميل الأذكار اليومية...</div>`;
  const res = await apiFetch('/api/content/adhkar');
  const allItems = res.items || [];
  let activeCat = 'morning';
  let query = '';
  const todayStr = new Date().toISOString().slice(0, 10);

  const renderList = () => {
    const progress = store.get('progress');
    const favorites = store.get('favorites');
    const counts = progress.adhkar_counts || {};

    const items = allItems.filter((item) => {
      if (activeCat !== 'all' && item.category !== activeCat) return false;
      if (query) {
        const q = query.trim();
        return item.title_ar.includes(q) || item.text_ar.includes(q) || item.source_ar.includes(q);
      }
      return true;
    });

    // Calculate Morning/Evening completion
    const morningItems = allItems.filter((i) => i.category === 'morning');
    const eveningItems = allItems.filter((i) => i.category === 'evening');
    const morningDoneCount = morningItems.filter((i) => (counts[`${todayStr}_${i.id}`] || 0) >= i.repeat_count).length;
    const eveningDoneCount = eveningItems.filter((i) => (counts[`${todayStr}_${i.id}`] || 0) >= i.repeat_count).length;

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <div>
          <h1 class="heading-lg">حصن المسلم والأذكار اليومية</h1>
          <p class="text-muted" style="margin:0;">أذكار موثقة بالمصادر الصحيحة مع عدّاد تكرار وتتبع يومي</p>
        </div>
        <input type="text" class="input" id="adhkar-search" value="${escapeHtml(query)}" placeholder="ابحث في الأذكار..." style="max-width:250px;" />
      </div>

      <!-- Morning & Evening Tracker -->
      <section class="grid grid-2" style="margin-bottom:18px;">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong>متابعة أذكار الصباح</strong>
            <span class="badge badge-gold">${morningDoneCount} / ${morningItems.length}</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${morningItems.length ? Math.round((morningDoneCount / morningItems.length) * 100) : 0}%"></div></div>
        </div>
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong>متابعة أذكار المساء</strong>
            <span class="badge badge-gold">${eveningDoneCount} / ${eveningItems.length}</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${eveningItems.length ? Math.round((eveningDoneCount / eveningItems.length) * 100) : 0}%"></div></div>
        </div>
      </section>

      <div class="chips-row">
        ${ADHKAR_CATEGORIES.map((c) => `
          <button class="chip ${activeCat === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>
        `).join('')}
      </div>

      <div class="grid" style="gap:14px;">
        ${items.map((item) => {
          const cKey = `${todayStr}_${item.id}`;
          const cur = counts[cKey] || 0;
          const completed = cur >= item.repeat_count;
          const isFav = (favorites.adhkar || []).some((x) => x.id === item.id);
          return `
            <article class="card ${completed ? 'card-gold' : ''}" style="transition:all 0.2s;">
              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <span class="badge">${escapeHtml(item.category_ar)}</span>
                  ${item.title_ar ? `<strong>${escapeHtml(item.title_ar)}</strong>` : ''}
                  ${completed ? `<span class="badge badge-gold">✓ مكتمل</span>` : ''}
                </div>
                <span class="text-muted" style="font-size:0.82rem;">المصدر: ${escapeHtml(item.source_ar)}</span>
              </div>

              <p style="font-family:var(--font-serif);font-size:1.45rem;line-height:2;margin:8px 0 10px;">${escapeHtml(item.text_ar)}</p>

              ${item.virtue_ar ? `<p class="text-secondary" style="background:var(--bg-soft);padding:8px 12px;border-radius:10px;font-size:0.88rem;margin:0 0 12px;"><strong>الفضل المروي:</strong> ${escapeHtml(item.virtue_ar)}</p>` : ''}

              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <button class="btn ${completed ? 'btn-gold' : 'btn-primary'}" data-tap-dhikr="${item.id}" data-target="${item.repeat_count}" data-cat-id="${item.category}">
                    ${completed ? `اكتمل (${cur}/${item.repeat_count})` : `تسبيح (${cur} / ${item.repeat_count})`}
                  </button>
                  <button class="btn btn-sm btn-outline" data-reset-dhikr="${item.id}">إعادة</button>
                </div>

                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-sm btn-outline" data-speak-dhikr="${item.id}">استماع</button>
                  <button class="btn btn-sm btn-outline" data-fav-dhikr="${item.id}">${isFav ? '★ مفضل' : '☆ مفضلة'}</button>
                  <button class="btn btn-sm btn-outline" data-copy-dhikr="${item.id}">نسخ</button>
                  <button class="btn btn-sm btn-outline" data-share-dhikr="${item.id}">بطاقة</button>
                  <button class="btn btn-sm btn-outline" data-report-dhikr="${item.id}">إبلاغ</button>
                </div>
              </div>
            </article>
          `;
        }).join('') || `<div class="card">لا توجد أذكار مطابقة لبحثك.</div>`}
      </div>
    `;

    document.getElementById('adhkar-search').oninput = (e) => {
      query = e.target.value;
      renderList();
      const inp = document.getElementById('adhkar-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };

    container.querySelectorAll('[data-cat]').forEach((b) => {
      b.onclick = () => { activeCat = b.dataset.cat; renderList(); };
    });

    container.querySelectorAll('[data-tap-dhikr]').forEach((b) => {
      b.onclick = () => {
        const id = Number(b.dataset.tapDhikr);
        const target = Number(b.dataset.target);
        if (navigator.vibrate) navigator.vibrate(15);
        store.update('progress', (p) => {
          p.adhkar_counts = p.adhkar_counts || {};
          const key = `${todayStr}_${id}`;
          p.adhkar_counts[key] = Math.min(target, (p.adhkar_counts[key] || 0) + 1);

          // Check morning / evening full completion
          const mDone = morningItems.length > 0 && morningItems.every((i) => (p.adhkar_counts[`${todayStr}_${i.id}`] || 0) >= i.repeat_count);
          const eDone = eveningItems.length > 0 && eveningItems.every((i) => (p.adhkar_counts[`${todayStr}_${i.id}`] || 0) >= i.repeat_count);
          if (mDone && !(p.morning_done_dates || []).includes(todayStr)) {
            p.morning_done_dates = [todayStr, ...(p.morning_done_dates || [])];
            showToast('تقبل الله — أتممت أذكار الصباح اليوم!');
          }
          if (eDone && !(p.evening_done_dates || []).includes(todayStr)) {
            p.evening_done_dates = [todayStr, ...(p.evening_done_dates || [])];
            showToast('تقبل الله — أتممت أذكار المساء اليوم!');
          }
          return p;
        });
        renderList();
      };
    });

    container.querySelectorAll('[data-reset-dhikr]').forEach((b) => {
      b.onclick = () => {
        const id = Number(b.dataset.resetDhikr);
        store.update('progress', (p) => {
          if (p.adhkar_counts) p.adhkar_counts[`${todayStr}_${id}`] = 0;
          return p;
        });
        renderList();
      };
    });

    items.forEach((item) => {
      const spk = container.querySelector(`[data-speak-dhikr="${item.id}"]`);
      if (spk) spk.onclick = () => speakArabic(item.text_ar);

      const fav = container.querySelector(`[data-fav-dhikr="${item.id}"]`);
      if (fav) fav.onclick = () => {
        store.update('favorites', (f) => {
          const list = f.adhkar || [];
          const exists = list.some((x) => x.id === item.id);
          f.adhkar = exists ? list.filter((x) => x.id !== item.id) : [item, ...list];
          return f;
        });
        renderList();
      };

      const cpy = container.querySelector(`[data-copy-dhikr="${item.id}"]`);
      if (cpy) cpy.onclick = () => copyText(`${item.text_ar}\n— ${item.source_ar}`);

      const shr = container.querySelector(`[data-share-dhikr="${item.id}"]`);
      if (shr) shr.onclick = () => openShareCardModal({ text: item.text_ar, source: item.source_ar, categoryLabel: item.category_ar });

      const rep = container.querySelector(`[data-report-dhikr="${item.id}"]`);
      if (rep) rep.onclick = () => openReportModal('adhkar', item.id);
    });
  };

  renderList();
}
