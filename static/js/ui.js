import { apiFetch } from './api.js';
import { CARD_STYLES, renderCardToCanvas } from './card_generator.js';

export const ICONS = {
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1z"/></svg>`,
  quran: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9 7h7M9 11h7"/></svg>`,
  adhkar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 4v2M12 18v2M4 12h2M18 12h2"/><circle cx="12" cy="12" r="3"/></svg>`,
  prayer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  audio: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  share: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  menu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
  play: `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`,
  flag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`,
};

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function showToast(msg) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

export function copyText(text, label = 'تم النسخ إلى الحافظة') {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(label)).catch(() => showToast('تعذر النسخ'));
  } else {
    showToast(label);
  }
}

export function speakArabic(text) {
  if (!('speechSynthesis' in window)) {
    showToast('متصفحك لا يدعم النطق الصوتي المباشر');
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ar-SA';
  u.rate = 0.9;
  window.speechSynthesis.speak(u);
}

export function openModal(title, bodyHtml, onMount) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" id="sakina-modal-backdrop">
      <div class="modal-card" role="dialog" aria-modal="true">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;border-bottom:1px solid var(--border-subtle);padding-bottom:10px;">
          <h3 class="heading-md" style="margin:0">${escapeHtml(title)}</h3>
          <button class="btn btn-sm btn-outline" id="sakina-modal-close">إغلاق</button>
        </div>
        <div id="sakina-modal-body">${bodyHtml}</div>
      </div>
    </div>
  `;
  const close = () => { root.innerHTML = ''; };
  document.getElementById('sakina-modal-close').onclick = close;
  document.getElementById('sakina-modal-backdrop').onclick = (e) => {
    if (e.target.id === 'sakina-modal-backdrop') close();
  };
  if (onMount) onMount(close);
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

export function openShareCardModal({ text, source = '', categoryLabel = 'سكينة' }) {
  let activeStyle = 'emerald';
  const html = `
    <div class="chips-row" id="card-style-chips">
      ${CARD_STYLES.map((s) => `<button class="chip ${s.id === activeStyle ? 'active' : ''}" data-style="${s.id}">${s.name_ar}</button>`).join('')}
    </div>
    <div style="text-align:center;margin-bottom:14px;">
      <canvas id="sakina-card-canvas" style="width:100%;max-width:420px;border-radius:14px;border:1px solid var(--border-gold);"></canvas>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;">
      <button class="btn btn-primary" id="card-download-btn">تحميل البطاقة (PNG)</button>
      <button class="btn btn-gold" id="card-whatsapp-btn">مشاركة عبر واتساب</button>
      <button class="btn btn-outline" id="card-copy-btn">نسخ النص</button>
    </div>
  `;
  openModal('إنشاء بطاقة مشاركة إسلامية', html, () => {
    const canvas = document.getElementById('sakina-card-canvas');
    const draw = () => renderCardToCanvas(canvas, { text, source, categoryLabel, styleId: activeStyle });
    draw();
    document.querySelectorAll('#card-style-chips .chip').forEach((btn) => {
      btn.onclick = () => {
        activeStyle = btn.dataset.style;
        document.querySelectorAll('#card-style-chips .chip').forEach((b) => b.classList.toggle('active', b === btn));
        draw();
      };
    });
    document.getElementById('card-download-btn').onclick = () => {
      const link = document.createElement('a');
      link.download = `sakina-card-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToast('تم تنزيل البطاقة بنجاح');
    };
    document.getElementById('card-whatsapp-btn').onclick = () => {
      const msg = `${text}\n\n— ${source}\nعبر تطبيق سكينة`;
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
    };
    document.getElementById('card-copy-btn').onclick = () => {
      copyText(`${text}\n— ${source}`, 'تم نسخ النص مع المصدر');
    };
  });
}

export function openReportModal(contentType, contentId) {
  const html = `
    <p class="text-secondary">ساهم في حفظ دقة المحتوى الشرعي وموثوقيته. سيتم إرسال البلاغ للإدارة والمراجعة العلمية.</p>
    <div class="form-group">
      <label class="form-label">سبب البلاغ</label>
      <select class="select" id="rep-reason">
        <option value="خطأ في النص أو التشكيل">خطأ في النص أو التشكيل</option>
        <option value="توثيق أو تخريج غير دقيق">توثيق أو تخريج غير دقيق</option>
        <option value="محتوى غير مناسب">محتوى غير مناسب</option>
        <option value="مشكلة تقنية أو رابط صوتي لا يعمل">مشكلة تقنية أو رابط صوتي لا يعمل</option>
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">التفاصيل</label>
      <textarea class="textarea" id="rep-details" placeholder="اكتب الملاحظة أو التصحيح المقترح..."></textarea>
    </div>
    <button class="btn btn-primary" id="rep-submit">إرسال البلاغ</button>
  `;
  openModal('الإبلاغ عن خطأ أو مراجعة محتوى', html, (close) => {
    document.getElementById('rep-submit').onclick = async () => {
      const reason = document.getElementById('rep-reason').value;
      const details = document.getElementById('rep-details').value;
      try {
        const res = await apiFetch('/api/content/report', {
          method: 'POST',
          body: JSON.stringify({ content_type: contentType, content_id: String(contentId), reason, details }),
        });
        showToast(res.message);
        close();
      } catch (e) {
        showToast(e.message);
      }
    };
  });
}
