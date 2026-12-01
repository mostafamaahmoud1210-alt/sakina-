import { apiFetch } from '../api.js';
import { store } from '../state.js';
import { escapeHtml, showToast } from '../ui.js';

export async function renderCalendarView(container) {
  const now = new Date();
  let curYear = now.getFullYear();
  let curMonth = now.getMonth() + 1;

  const render = async () => {
    const settings = store.get('settings');
    const adj = Number(settings.hijri_adj || 0);
    const notif = store.get('notifications');
    const data = await apiFetch(`/api/prayer/calendar?year=${curYear}&month=${curMonth}&hijri_adj=${adj}`);
    const todayIso = now.toISOString().slice(0, 10);
    const todayCell = data.days.find((d) => d.gregorian === todayIso) || data.days[0];
    const gMonthTitle = new Date(curYear, curMonth - 1, 1).toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
    const hMonthSet = [...new Set(data.days.map((d) => `${d.hijri.month_name_ar} ${d.hijri.year} هـ`))];

    // Sunday-first or Monday-first? In Python weekday(): 0=Mon..6=Sun. Let's make Saturday-first (Arabic week: السبت..الجمعة)
    // Convert Python weekday (0=Mon..6=Sun) to Sat=0, Sun=1, Mon=2, Tue=3, Wed=4, Thu=5, Fri=6
    const firstSatIdx = (data.first_weekday_index + 2) % 7;

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <div>
          <h1 class="heading-lg">التقويم الهجري والمناسبات الإسلامية</h1>
          <p class="text-muted" style="margin:0;">${escapeHtml(gMonthTitle)} · الموافق ${escapeHtml(hMonthSet.join(' / '))}</p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <select class="select" id="cal-hijri-adj" style="width:auto;">
            ${[-2, -1, 0, 1, 2].map((v) => `<option value="${v}" ${adj === v ? 'selected' : ''}>تعديل الهجري: ${v > 0 ? '+' + v : v}</option>`).join('')}
          </select>
          <button class="btn btn-outline btn-sm" id="cal-prev">الشهر السابق</button>
          <button class="btn btn-outline btn-sm" id="cal-today">اليوم</button>
          <button class="btn btn-outline btn-sm" id="cal-next">الشهر التالي</button>
        </div>
      </div>

      <!-- Calculated vs Sighting Notice -->
      <div class="card-gold" style="margin-bottom:18px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
        <div>
          <span class="badge badge-gold">تنبيه شرعي وفلكي مهم</span>
          <p style="margin:6px 0 0;" class="text-secondary">
            التواريخ المعروضة هنا <strong>تواريخ فلكية محسوبة</strong> (${escapeHtml(todayCell.hijri.sighting_notice_ar)}).
            أما دخول الأشهر القمرية كرمضان وشوال وذي الحجة فيُعتمد فيه <strong>الإعلان الرسمي للرؤية الشرعية المحلية</strong> في بلدك، ويمكنك ضبط الفارق أعلاه (-2 إلى +2).
          </p>
        </div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:600;">
          <input type="checkbox" id="cal-occasion-rem" ${notif.occasion_reminders ? 'checked' : ''} />
          تذكير قبل المناسبات والصيام المستحب
        </label>
      </div>

      <!-- Calendar Grid -->
      <section class="card" style="margin-bottom:20px;">
        <div class="calendar-grid" style="margin-bottom:8px;">
          ${['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'].map((w) => `<div class="cal-head">${w}</div>`).join('')}
        </div>
        <div class="calendar-grid">
          ${Array.from({ length: firstSatIdx }, () => `<div class="cal-cell empty"></div>`).join('')}
          ${data.days.map((d) => {
            const isToday = d.gregorian === todayIso;
            const hasFasting = d.tags.some((t) => t.type === 'fasting' || t.type === 'white_days');
            const ev = d.events[0];
            return `
              <div class="cal-cell ${isToday ? 'today' : ''} ${hasFasting ? 'fasting' : ''}" data-cal-day="${d.gregorian}">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <strong style="font-size:0.98rem;">${d.g_day}</strong>
                  <span style="font-size:0.8rem;color:var(--gold-600);font-weight:700;">${d.hijri.day} ${escapeHtml(d.hijri.month_name_ar)}</span>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:3px;margin-top:4px;">
                  ${ev ? `<span class="badge badge-gold" style="font-size:0.65rem;padding:2px 5px;">${escapeHtml(ev.title_ar)}</span>` : ''}
                  ${d.tags.some((t) => t.type === 'white_days') ? `<span class="badge" style="font-size:0.65rem;padding:2px 5px;">الأيام البيض</span>` : ''}
                  ${d.tags.some((t) => t.type === 'fasting') ? `<span class="badge" style="font-size:0.65rem;padding:2px 5px;">صيام</span>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Selected Day / Occasions Legend -->
      <section class="grid grid-2">
        <div class="card" id="cal-day-detail">
          <h3 class="heading-sm">تفاصيل اليوم المختار</h3>
          <p class="text-secondary">اضغط على أي يوم في التقويم لعرض التاريخ الهجري والميلادي والمناسبات وأيام الصيام المستحبة.</p>
        </div>

        <div class="card">
          <h3 class="heading-sm">أبرز المناسبات وأيام الصيام المستحب</h3>
          <ul style="margin:8px 0 0;padding-inline-start:18px;" class="text-secondary">
            <li>الإثنين والخميس من كل أسبوع (صيام نافلة مستحب).</li>
            <li>الأيام البيض: 13 و14 و15 من كل شهر هجري (عدا 13 ذي الحجة).</li>
            <li>عاشوراء (10 محرم) وتاسوعاء (9 محرم).</li>
            <li>شهر رمضان المبارك والعشر الأواخر، ويوم عرفة (9 ذي الحجة) لغير الحاج.</li>
            <li>عيد الفطر (1 شوال) وعيد الأضحى (10 ذي الحجة).</li>
          </ul>
        </div>
      </section>
    `;

    document.getElementById('cal-prev').onclick = () => {
      curMonth--;
      if (curMonth < 1) { curMonth = 12; curYear--; }
      render();
    };
    document.getElementById('cal-next').onclick = () => {
      curMonth++;
      if (curMonth > 12) { curMonth = 1; curYear++; }
      render();
    };
    document.getElementById('cal-today').onclick = () => {
      curYear = now.getFullYear();
      curMonth = now.getMonth() + 1;
      render();
    };
    document.getElementById('cal-hijri-adj').onchange = (e) => {
      store.update('settings', { hijri_adj: Number(e.target.value) });
      render();
    };
    document.getElementById('cal-occasion-rem').onchange = (e) => {
      store.update('notifications', { occasion_reminders: e.target.checked });
      showToast('تم حفظ تفضيل تذكير المناسبات');
    };

    container.querySelectorAll('[data-cal-day]').forEach((el) => {
      el.onclick = () => {
        const d = data.days.find((x) => x.gregorian === el.dataset.calDay);
        if (!d) return;
        document.getElementById('cal-day-detail').innerHTML = `
          <span class="badge badge-gold">محسوب فلكياً</span>
          <h3 class="heading-md" style="margin-top:8px;">${escapeHtml(d.weekday_ar)} — ${escapeHtml(d.hijri.formatted_ar)}</h3>
          <p class="text-muted">الميلادي: ${d.gregorian}</p>
          ${d.tags.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">${d.tags.map((t) => `<span class="badge">${escapeHtml(t.label_ar)}</span>`).join('')}</div>` : ''}
          ${d.events.length ? d.events.map((ev) => `<div class="card-soft"><strong>${escapeHtml(ev.title_ar)}</strong><p class="text-secondary" style="margin:4px 0 0;">${escapeHtml(ev.description_ar)}</p></div>`).join('') : '<p class="text-muted">لا توجد مناسبة سنوية مسجلة في هذا اليوم.</p>'}
        `;
      };
    });
  };

  await render();
}
