import { store } from '../state.js';
import { escapeHtml, openModal, showToast } from '../ui.js';

const DEFAULT_ADHKAR = [
  'سبحان الله',
  'الحمد لله',
  'الله أكبر',
  'لا إله إلا الله',
  'أستغفر الله',
  'اللهم صل وسلم على نبينا محمد',
];

export function renderTasbeehView(container) {
  const render = () => {
    const t = store.get('tasbeeh');
    const allOptions = [...DEFAULT_ADHKAR, ...(t.custom_adhkar || [])];
    const goal = Number(t.goal || 33);
    const pct = goal > 0 ? Math.min(100, Math.round(((t.count || 0) / goal) * 100)) : 0;

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <div>
          <h1 class="heading-lg">المسبحة الإلكترونية</h1>
          <p class="text-muted" style="margin:0;">واجهة هادئة خالية من التشتيت لذكر الله وحفظ جلساتك الخاصة</p>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-outline btn-sm" id="tasbeeh-dark-btn">الوضع الليلي الهادئ</button>
          <button class="btn btn-outline btn-sm" id="tasbeeh-add-custom">+ ذكر مخصص</button>
        </div>
      </div>

      <div class="chips-row">
        ${allOptions.map((d) => `
          <button class="chip ${t.active_dhikr === d ? 'active' : ''}" data-pick-dhikr="${escapeHtml(d)}">${escapeHtml(d)}</button>
        `).join('')}
      </div>

      <section class="card" style="text-align:center;padding:28px 20px;margin-bottom:18px;">
        <div style="font-family:var(--font-serif);font-size:1.7rem;font-weight:700;margin-bottom:8px;">${escapeHtml(t.active_dhikr || 'سبحان الله')}</div>
        <div class="text-muted" style="margin-bottom:10px;">الهدف الحالي: ${goal === 0 ? 'مفتوح' : `${goal} (${pct}%)`}</div>

        <button class="tasbeeh-orb" id="tasbeeh-main-btn" aria-label="اضغط للتسبيح">
          <span class="tasbeeh-count" id="tasbeeh-live-count">${t.count || 0}</span>
          <span style="font-size:0.85rem;opacity:0.85;margin-top:6px;">اضغط أو استخدم مسافة</span>
        </button>

        <div style="max-width:340px;margin:14px auto;">
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>

        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:16px;">
          <select class="select" id="tasbeeh-goal-select" style="width:auto;">
            <option value="33" ${goal === 33 ? 'selected' : ''}>الهدف: 33</option>
            <option value="99" ${goal === 99 ? 'selected' : ''}>الهدف: 99</option>
            <option value="100" ${goal === 100 ? 'selected' : ''}>الهدف: 100</option>
            <option value="0" ${goal === 0 ? 'selected' : ''}>هدف مفتوح</option>
          </select>
          <button class="btn btn-primary" id="tasbeeh-save-session">حفظ الجلسة في السجل</button>
          <button class="btn btn-outline" id="tasbeeh-reset-btn">تصفير العدّاد</button>
        </div>
      </section>

      <section class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 class="heading-sm" style="margin:0;">سجل جلسات الذكر الخاصة بك</h3>
          <span class="badge badge-gold">إجمالي تسبيحاتك: ${t.total_lifetime || 0}</span>
        </div>
        ${(t.sessions || []).length === 0 ? `<p class="text-muted">اضغط «حفظ الجلسة» للاحتفاظ بتاريخ جلساتك.</p>` : (t.sessions || []).slice(0, 12).map((s) => `
          <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-subtle);">
            <div><strong>${escapeHtml(s.dhikr)}</strong></div>
            <div class="text-muted">${s.count} مرة · ${new Date(s.at).toLocaleString('ar-EG')}</div>
          </div>
        `).join('')}
      </section>
    `;

    const doTap = () => {
      if (navigator.vibrate) navigator.vibrate(25);
      const next = store.update('tasbeeh', (cur) => {
        cur.count = (cur.count || 0) + 1;
        cur.total_lifetime = (cur.total_lifetime || 0) + 1;
        return cur;
      });
      const el = document.getElementById('tasbeeh-live-count');
      if (el) el.textContent = next.count;
      if (goal > 0 && next.count === goal) {
        showToast(`ما شاء الله! أتممت ${goal} من «${next.active_dhikr}»`);
        if (navigator.vibrate) navigator.vibrate([40, 40, 80]);
      }
      render();
    };

    document.getElementById('tasbeeh-main-btn').onclick = doTap;

    document.querySelectorAll('[data-pick-dhikr]').forEach((b) => {
      b.onclick = () => {
        store.update('tasbeeh', { active_dhikr: b.dataset.pickDhikr, count: 0 });
        render();
      };
    });

    document.getElementById('tasbeeh-goal-select').onchange = (e) => {
      store.update('tasbeeh', { goal: Number(e.target.value) });
      render();
    };

    document.getElementById('tasbeeh-save-session').onclick = () => {
      const cur = store.get('tasbeeh');
      if (!cur.count) return showToast('ابدأ بالتسبيح أولاً قبل حفظ الجلسة');
      store.update('tasbeeh', (x) => {
        x.sessions = [{ dhikr: x.active_dhikr, count: x.count, at: new Date().toISOString() }, ...(x.sessions || [])].slice(0, 50);
        x.count = 0;
        return x;
      });
      showToast('تم حفظ الجلسة في سجلك الشخصي');
      render();
    };

    document.getElementById('tasbeeh-reset-btn').onclick = () => {
      openModal('تأكيد تصفير العدّاد', `
        <p>هل تريد تصفير العدّاد الحالي والبدء من جديد؟</p>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-danger" id="confirm-reset-tasbeeh">نعم، صفّر العدّاد</button>
          <button class="btn btn-outline" id="cancel-reset-tasbeeh">إلغاء</button>
        </div>
      `, (close) => {
        document.getElementById('confirm-reset-tasbeeh').onclick = () => {
          store.update('tasbeeh', { count: 0 });
          close();
          render();
        };
        document.getElementById('cancel-reset-tasbeeh').onclick = close;
      });
    };

    document.getElementById('tasbeeh-add-custom').onclick = () => {
      openModal('إضافة ذكر مخصص', `
        <div class="form-group">
          <label class="form-label">نص الذكر</label>
          <input type="text" class="input" id="custom-dhikr-input" placeholder="مثال: لا حول ولا قوة إلا بالله" />
        </div>
        <button class="btn btn-primary" id="save-custom-dhikr">إضافة</button>
      `, (close) => {
        document.getElementById('save-custom-dhikr').onclick = () => {
          const val = document.getElementById('custom-dhikr-input').value.trim();
          if (!val) return;
          store.update('tasbeeh', (x) => {
            x.custom_adhkar = [...new Set([...(x.custom_adhkar || []), val])];
            x.active_dhikr = val;
            x.count = 0;
            return x;
          });
          close();
          render();
        };
      });
    };

    document.getElementById('tasbeeh-dark-btn').onclick = () => {
      const s = store.get('settings');
      store.update('settings', { theme: s.theme === 'dark' ? 'light' : 'dark' });
      store.applyThemeAndLanguage();
    };
  };

  render();
}
