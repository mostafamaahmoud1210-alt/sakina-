import { apiFetch } from '../api.js';
import { store } from '../state.js';
import { escapeHtml, openModal, showToast } from '../ui.js';

const CONTENT_TABLES = [
  { id: 'adhkar', label: 'الأذكار' },
  { id: 'duas', label: 'الأدعية' },
  { id: 'hadiths', label: 'الأحاديث' },
  { id: 'sunnahs', label: 'السنن' },
  { id: 'allah_names', label: 'أسماء الله الحسنى' },
  { id: 'stories', label: 'القصص والمعرفة' },
  { id: 'good_deeds', label: 'أبواب الخير' },
  { id: 'reciters', label: 'القراء ومصادر الصوت' },
  { id: 'ramadan_days', label: 'محتوى رمضان (30 يوماً)' },
  { id: 'calendar_events', label: 'مناسبات التقويم' },
];

export async function renderAdminView(container, navigate) {
  if (!store.user || !['super_admin', 'content_editor', 'moderator'].includes(store.user.role)) {
    container.innerHTML = `
      <div class="card" style="max-width:520px;margin:20px auto;text-align:center;">
        <h2 class="heading-md">لوحة الإدارة محمية</h2>
        <p class="text-secondary">يرجى تسجيل الدخول بحساب إداري (المدير العام / محرر المحتوى / المشرف) للوصول إلى لوحة التحكم.</p>
        <button class="btn btn-primary" id="admin-go-login">تسجيل الدخول</button>
      </div>
    `;
    document.getElementById('admin-go-login').onclick = () => navigate('login');
    return;
  }

  let activeTab = 'overview';
  let activeTable = 'adhkar';
  let searchQ = '';
  let statusFilter = 'all';

  const render = async () => {
    const role = store.user.role;
    const overview = await apiFetch('/api/admin/overview');
    const st = overview.stats;

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <div>
          <h1 class="heading-lg">لوحة إدارة سكينة</h1>
          <p class="text-muted" style="margin:0;">إدارة المحتوى الشرعي والمراجعة والصدقة الجارية والإشعارات · دورك: <span class="badge badge-gold">${escapeHtml(role)}</span></p>
        </div>
        <button class="btn btn-outline btn-sm" id="adm-upload-asset">رفع ملف صوتي / أصل</button>
      </div>

      <div class="chips-row">
        <button class="chip ${activeTab === 'overview' ? 'active' : ''}" data-atab="overview">نظرة عامة</button>
        ${['super_admin', 'content_editor'].includes(role) ? `<button class="chip ${activeTab === 'content' ? 'active' : ''}" data-atab="content">إدارة المحتوى (CMS)</button>` : ''}
        ${['super_admin', 'moderator'].includes(role) ? `<button class="chip ${activeTab === 'reports' ? 'active' : ''}" data-atab="reports">البلاغات (${st.pending_reports})</button>` : ''}
        ${['super_admin', 'moderator'].includes(role) ? `<button class="chip ${activeTab === 'charity' ? 'active' : ''}" data-atab="charity">صفحات الصدقة الجارية</button>` : ''}
        ${['super_admin', 'content_editor'].includes(role) ? `<button class="chip ${activeTab === 'broadcasts' ? 'active' : ''}" data-atab="broadcasts">الإشعارات العامة</button>` : ''}
        ${role === 'super_admin' ? `<button class="chip ${activeTab === 'users' ? 'active' : ''}" data-atab="users">المستخدمون والصلاحيات</button>` : ''}
        ${role === 'super_admin' ? `<button class="chip ${activeTab === 'settings' ? 'active' : ''}" data-atab="settings">إعدادات الموقع</button>` : ''}
      </div>

      <div id="admin-tab-body"></div>
    `;

    container.querySelectorAll('[data-atab]').forEach((b) => {
      b.onclick = () => { activeTab = b.dataset.atab; render(); };
    });

    document.getElementById('adm-upload-asset').onclick = () => {
      openModal('رفع ملف أصل مصرّح به (MP3 / JSON / صورة)', `
        <input type="file" class="input" id="adm-file-in" />
        <div id="adm-file-res" style="margin-top:10px;"></div>
      `, () => {
        document.getElementById('adm-file-in').onchange = async (e) => {
          const f = e.target.files[0];
          if (!f) return;
          const fd = new FormData();
          fd.append('file', f);
          try {
            const res = await apiFetch('/api/admin/upload-asset', { method: 'POST', body: fd });
            document.getElementById('adm-file-res').innerHTML = `<div class="card-soft">تم الرفع بنجاح. الرابط: <code>${escapeHtml(res.url)}</code></div>`;
          } catch (err) {
            showToast(err.message);
          }
        };
      });
    };

    const body = document.getElementById('admin-tab-body');

    if (activeTab === 'overview') {
      const an = overview.analytics || {};
      const routeLabels = {
        home: 'الرئيسية',
        quran: 'القرآن الكريم',
        audio: 'الصوتيات',
        adhkar: 'الأذكار',
        tasbeeh: 'المسبحة',
        prayer: 'مواقيت الصلاة',
        calendar: 'التقويم الهجري',
        duas: 'الأدعية',
        hadith: 'الأحاديث',
        sunnah: 'سنة اليوم',
        names: 'أسماء الله الحسنى',
        stories: 'قصص الأنبياء',
        deeds: 'أبواب الخير',
        ramadan: 'رمضان',
        friday: 'الجمعة',
        bedtime: 'وضع النوم',
        sadaqah: 'الصدقة الجارية',
        'sadaqah-create': 'إنشاء صدقة جارية',
        'sadaqah-detail': 'تفاصيل صفحة صدقة جارية',
        cards: 'بطاقات المشاركة',
        library: 'المفضلة والمكتبة',
        notifications: 'الإشعارات',
        settings: 'الإعدادات',
        profile: 'الملف الشخصي',
      };
      body.innerHTML = `
        <section style="margin-bottom:20px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
            <h2 class="heading-md" style="margin:0;">إحصائيات الزوار والتثبيت المباشرة</h2>
            <button class="btn btn-sm btn-outline" id="adm-refresh-stats">تحديث الأرقام</button>
          </div>
          <div class="grid grid-4" style="margin-bottom:16px;">
            <div class="card card-gold">
              <div class="text-muted">إجمالي الزوار الفريدين</div>
              <div class="heading-lg">${an.unique_visitors ?? 0}</div>
              <div class="text-muted" style="font-size:0.78rem;">اليوم: ${an.today_visitors ?? 0} زائر</div>
            </div>
            <div class="card">
              <div class="text-muted">إجمالي فتحات التطبيق (Visits)</div>
              <div class="heading-lg">${an.total_visits ?? 0}</div>
              <div class="text-muted" style="font-size:0.78rem;">اليوم: ${an.today_visits ?? 0} · الصفحات: ${an.total_pageviews ?? 0}</div>
            </div>
            <div class="card card-gold">
              <div class="text-muted">تثبيتات التطبيق (Installs)</div>
              <div class="heading-lg">${an.app_installs ?? 0}</div>
              <div class="text-muted" style="font-size:0.78rem;">ضغطات زر التثبيت: ${an.install_clicks ?? 0}</div>
            </div>
            <div class="card">
              <div class="text-muted">الأجهزة المستخدمة</div>
              <div class="heading-lg">${an.mobile_visitors ?? 0} <span style="font-size:0.9rem;font-weight:500;">موبايل</span></div>
              <div class="text-muted" style="font-size:0.78rem;">تطبيق مثبّت: ${an.standalone_users ?? 0} · كمبيوتر: ${an.desktop_visitors ?? 0}</div>
            </div>
          </div>

          <div class="grid grid-2" style="margin-bottom:20px;">
            <div class="card">
              <h3 class="heading-sm">أكثر الأقسام زيارةً</h3>
              ${(an.top_routes || []).length === 0 ? `<p class="text-muted">ستظهر إحصائيات الأقسام مع دخول الزوار.</p>` : `
                <div class="table-wrap">
                  <table class="sakina-table">
                    <thead><tr><th>القسم</th><th>المشاهدات</th><th>زوار فريدون</th></tr></thead>
                    <tbody>
                      ${(an.top_routes || []).map((r) => `
                        <tr>
                          <td>${escapeHtml(routeLabels[r.route_name] || r.route_name)}</td>
                          <td>${r.views}</td>
                          <td>${r.unique_users}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              `}
            </div>
            <div class="card">
              <h3 class="heading-sm">النشاط اليومي (آخر 7 أيام)</h3>
              ${(an.daily_trend || []).length === 0 ? `<p class="text-muted">لا توجد بيانات يومية مسجلة بعد.</p>` : `
                <div class="table-wrap">
                  <table class="sakina-table">
                    <thead><tr><th>التاريخ</th><th>زوار فريدون</th><th>مرات الدخول</th></tr></thead>
                    <tbody>
                      ${(an.daily_trend || []).map((d) => `
                        <tr>
                          <td>${escapeHtml(d.created_date)}</td>
                          <td>${d.unique_visitors}</td>
                          <td>${d.visits}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              `}
            </div>
          </div>
        </section>

        <h2 class="heading-md" style="margin-bottom:10px;">إحصائيات المحتوى والمنصة</h2>
        <div class="grid grid-4">
          <div class="card"><div class="text-muted">المستخدمون المسجلون</div><div class="heading-lg">${st.users}</div></div>
          <div class="card"><div class="text-muted">الأذكار والأدعية</div><div class="heading-lg">${st.adhkar + st.duas}</div></div>
          <div class="card"><div class="text-muted">الأحاديث والسنن</div><div class="heading-lg">${st.hadiths + st.sunnahs}</div></div>
          <div class="card"><div class="text-muted">القراء المعتمدون</div><div class="heading-lg">${st.reciters}</div></div>
          <div class="card"><div class="text-muted">القصص والمعرفة</div><div class="heading-lg">${st.stories}</div></div>
          <div class="card"><div class="text-muted">صفحات الصدقة الجارية</div><div class="heading-lg">${st.charity_pages}</div></div>
          <div class="card"><div class="text-muted">آيات محفوظة محلياً</div><div class="heading-lg">${st.cached_ayahs}</div></div>
          <div class="card card-gold"><div class="text-muted">بلاغات قيد المراجعة</div><div class="heading-lg">${st.pending_reports}</div></div>
        </div>
      `;
      const refBtn = document.getElementById('adm-refresh-stats');
      if (refBtn) refBtn.onclick = () => render();
    } else if (activeTab === 'content') {
      const data = await apiFetch(`/api/admin/content/${activeTable}?q=${encodeURIComponent(searchQ)}&status=${statusFilter}`);
      const items = data.items || [];
      const pk = data.pk || 'id';
      const cols = data.columns || [];

      body.innerHTML = `
        <section class="card">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <select class="select" id="cms-table-sel" style="width:auto;">
                ${CONTENT_TABLES.map((t) => `<option value="${t.id}" ${activeTable === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
              </select>
              <select class="select" id="cms-status-sel" style="width:auto;">
                <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>كل الحالات</option>
                <option value="published" ${statusFilter === 'published' ? 'selected' : ''}>منشور</option>
                <option value="draft" ${statusFilter === 'draft' ? 'selected' : ''}>مسودة</option>
              </select>
              <input type="text" class="input" id="cms-q-in" value="${escapeHtml(searchQ)}" placeholder="بحث..." style="width:200px;" />
            </div>
            <button class="btn btn-primary" id="cms-add-btn">+ إضافة عنصر جديد</button>
          </div>

          <div class="table-wrap" style="max-height:500px;overflow-y:auto;">
            <table class="sakina-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>العنوان / النص</th>
                  <th>الحالة</th>
                  <th>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                ${items.map((item) => {
                  const idVal = item[pk];
                  const titlePreview = item.title_ar || item.name_ar || item.text_ar || item.verse_ar || '';
                  return `
                    <tr>
                      <td>${idVal}</td>
                      <td style="max-width:440px;">${escapeHtml(String(titlePreview).slice(0, 110))}</td>
                      <td><span class="badge ${item.status === 'published' ? 'badge-gold' : ''}">${item.status === 'published' ? 'منشور' : 'مسودة'}</span></td>
                      <td style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button class="btn btn-sm btn-outline" data-cms-edit="${idVal}">تعديل / معاينة</button>
                        <button class="btn btn-sm btn-outline" data-cms-toggle="${idVal}" data-cur-st="${item.status}">${item.status === 'published' ? 'إلغاء النشر' : 'نشر'}</button>
                        <button class="btn btn-sm btn-danger" data-cms-del="${idVal}">حذف</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;

      document.getElementById('cms-table-sel').onchange = (e) => { activeTable = e.target.value; render(); };
      document.getElementById('cms-status-sel').onchange = (e) => { statusFilter = e.target.value; render(); };
      document.getElementById('cms-q-in').oninput = (e) => { searchQ = e.target.value; render(); };

      const openEditorModal = (existing = null) => {
        const formHtml = cols.map((c) => {
          const val = existing ? (existing[c] ?? '') : (c === 'status' ? 'draft' : c === 'repeat_count' ? 1 : '');
          const isLong = c.includes('text') || c.includes('explanation') || c.includes('content') || c.includes('dua') || c.includes('bio') || c.includes('verse') || c.includes('hadith');
          return `
            <div class="form-group">
              <label class="form-label">${escapeHtml(c)}</label>
              ${c === 'status' ? `
                <select class="select" data-field="${c}">
                  <option value="published" ${val === 'published' ? 'selected' : ''}>published (منشور)</option>
                  <option value="draft" ${val === 'draft' ? 'selected' : ''}>draft (مسودة للمراجعة)</option>
                </select>
              ` : isLong ? `
                <textarea class="textarea" data-field="${c}">${escapeHtml(val)}</textarea>
              ` : `
                <input type="text" class="input" data-field="${c}" value="${escapeHtml(val)}" />
              `}
            </div>
          `;
        }).join('');

        openModal(existing ? `تعديل العنصر #${existing[pk]}` : 'إضافة عنصر جديد', `
          <div style="max-height:60vh;overflow-y:auto;padding-inline-end:6px;">${formHtml}</div>
          <div style="display:flex;gap:8px;margin-top:12px;">
            <button class="btn btn-primary" id="cms-save-item">حفظ</button>
          </div>
        `, (close) => {
          document.getElementById('cms-save-item').onclick = async () => {
            const fields = {};
            document.querySelectorAll('[data-field]').forEach((el) => {
              const k = el.dataset.field;
              let v = el.value;
              if (['repeat_count', 'sort_order', 'hijri_month', 'hijri_day', 'day_number', 'reading_minutes', 'download_permitted', 'is_quranic', 'is_prophetic'].includes(k)) {
                v = Number(v || 0);
              }
              fields[k] = v;
            });
            try {
              if (existing) {
                await apiFetch(`/api/admin/content/${activeTable}/${existing[pk]}`, { method: 'PUT', body: JSON.stringify({ fields }) });
              } else {
                await apiFetch(`/api/admin/content/${activeTable}`, { method: 'POST', body: JSON.stringify({ fields }) });
              }
              showToast('تم الحفظ بنجاح');
              close();
              render();
            } catch (err) {
              showToast(err.message);
            }
          };
        });
      };

      document.getElementById('cms-add-btn').onclick = () => openEditorModal(null);
      body.querySelectorAll('[data-cms-edit]').forEach((b) => {
        b.onclick = () => {
          const item = items.find((x) => String(x[pk]) === b.dataset.cmsEdit);
          if (item) openEditorModal(item);
        };
      });
      body.querySelectorAll('[data-cms-toggle]').forEach((b) => {
        b.onclick = async () => {
          const nextSt = b.dataset.curSt === 'published' ? 'draft' : 'published';
          await apiFetch(`/api/admin/content/${activeTable}/${b.dataset.cmsToggle}`, { method: 'PUT', body: JSON.stringify({ fields: { status: nextSt } }) });
          showToast('تم تغيير حالة النشر');
          render();
        };
      });
      body.querySelectorAll('[data-cms-del]').forEach((b) => {
        b.onclick = async () => {
          await apiFetch(`/api/admin/content/${activeTable}/${b.dataset.cmsDel}`, { method: 'DELETE' });
          showToast('تم الحذف');
          render();
        };
      });
    } else if (activeTab === 'reports') {
      const res = await apiFetch('/api/admin/reports');
      body.innerHTML = `
        <section class="card">
          <h3 class="heading-md">بلاغات دقة المحتوى والمستخدمين</h3>
          ${(res.reports || []).map((r) => `
            <div class="card-soft" style="margin-bottom:10px;">
              <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
                <strong>[${escapeHtml(r.content_type)} #${escapeHtml(r.content_id)}] — ${escapeHtml(r.reason)}</strong>
                <span class="badge ${r.status === 'resolved' ? 'badge-gold' : ''}">${escapeHtml(r.status)}</span>
              </div>
              <p class="text-secondary" style="margin:6px 0;">${escapeHtml(r.details)}</p>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-sm btn-primary" data-rep-act="${r.id}" data-st="resolved">تمت المعالجة</button>
                <button class="btn btn-sm btn-outline" data-rep-act="${r.id}" data-st="dismissed">تجاهل</button>
              </div>
            </div>
          `).join('') || '<p class="text-muted">لا توجد بلاغات حالياً.</p>'}
        </section>
      `;
      body.querySelectorAll('[data-rep-act]').forEach((b) => {
        b.onclick = async () => {
          await apiFetch(`/api/admin/reports/${b.dataset.repAct}`, { method: 'PUT', body: JSON.stringify({ status: b.dataset.st, reviewer_note: 'تمت المراجعة' }) });
          showToast('تم تحديث حالة البلاغ');
          render();
        };
      });
    } else if (activeTab === 'charity') {
      const res = await apiFetch('/api/admin/charity-pages');
      body.innerHTML = `
        <section class="card">
          <h3 class="heading-md">إشراف صفحات الصدقة الجارية</h3>
          <div class="table-wrap">
            <table class="sakina-table">
              <thead><tr><th>الاسم</th><th>الرابط</th><th>الزيارات</th><th>الحالة</th><th>إجراء</th></tr></thead>
              <tbody>
                ${(res.pages || []).map((p) => `
                  <tr>
                    <td>${escapeHtml(p.deceased_name)}</td>
                    <td><code>${escapeHtml(p.slug)}</code></td>
                    <td>${p.visit_count}</td>
                    <td>${escapeHtml(p.status)}</td>
                    <td style="display:flex;gap:6px;">
                      <button class="btn btn-sm btn-outline" data-ch-st="${p.id}" data-v="${p.status === 'published' ? 'hidden' : 'published'}">${p.status === 'published' ? 'إخفاء' : 'إظهار'}</button>
                      <button class="btn btn-sm btn-danger" data-ch-st="${p.id}" data-v="deleted">حذف</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
      body.querySelectorAll('[data-ch-st]').forEach((b) => {
        b.onclick = async () => {
          await apiFetch(`/api/admin/charity-pages/${b.dataset.chSt}/status?status=${b.dataset.v}`, { method: 'PUT' });
          showToast('تم التحديث');
          render();
        };
      });
    } else if (activeTab === 'broadcasts') {
      const pub = await apiFetch('/api/content/notifications');
      body.innerHTML = `
        <div class="grid grid-2">
          <section class="card">
            <h3 class="heading-md">إرسال إشعار / تذكير عام</h3>
            <div class="form-group"><label class="form-label">العنوان</label><input class="input" id="bc-title" /></div>
            <div class="form-group"><label class="form-label">النص</label><textarea class="textarea" id="bc-body"></textarea></div>
            <button class="btn btn-primary" id="bc-send">نشر في مركز الإشعارات</button>
          </section>
          <section class="card">
            <h3 class="heading-md">السجل</h3>
            ${(pub.items || []).map((n) => `<div class="card-soft" style="margin-bottom:8px;"><strong>${escapeHtml(n.title_ar)}</strong><p style="margin:4px 0 0;">${escapeHtml(n.body_ar)}</p></div>`).join('')}
          </section>
        </div>
      `;
      document.getElementById('bc-send').onclick = async () => {
        await apiFetch('/api/admin/notifications', {
          method: 'POST',
          body: JSON.stringify({ title_ar: document.getElementById('bc-title').value, body_ar: document.getElementById('bc-body').value }),
        });
        showToast('تم نشر الإشعار');
        render();
      };
    } else if (activeTab === 'users') {
      const res = await apiFetch('/api/admin/users');
      body.innerHTML = `
        <section class="card">
          <h3 class="heading-md">إدارة المستخدمين والأدوار</h3>
          <div class="table-wrap">
            <table class="sakina-table">
              <thead><tr><th>الاسم</th><th>البريد</th><th>الدور</th><th>الحالة</th><th>تحديث</th></tr></thead>
              <tbody>
                ${(res.users || []).map((u) => `
                  <tr>
                    <td>${escapeHtml(u.name)}</td>
                    <td>${escapeHtml(u.email)}</td>
                    <td>
                      <select class="select" data-u-role="${u.id}" style="width:auto;padding:4px 8px;">
                        <option value="user" ${u.role === 'user' ? 'selected' : ''}>user</option>
                        <option value="moderator" ${u.role === 'moderator' ? 'selected' : ''}>moderator</option>
                        <option value="content_editor" ${u.role === 'content_editor' ? 'selected' : ''}>content_editor</option>
                        <option value="super_admin" ${u.role === 'super_admin' ? 'selected' : ''}>super_admin</option>
                      </select>
                    </td>
                    <td>${u.is_active ? 'نشط' : 'معطّل'}</td>
                    <td><button class="btn btn-sm btn-outline" data-u-toggle="${u.id}" data-act="${u.is_active ? 0 : 1}">${u.is_active ? 'تعطيل' : 'تفعيل'}</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
      body.querySelectorAll('[data-u-role]').forEach((sel) => {
        sel.onchange = async () => {
          try {
            await apiFetch(`/api/admin/users/${sel.dataset.uRole}`, { method: 'PUT', body: JSON.stringify({ role: sel.value }) });
            showToast('تم تحديث الصلاحية');
          } catch (e) { showToast(e.message); render(); }
        };
      });
      body.querySelectorAll('[data-u-toggle]').forEach((btn) => {
        btn.onclick = async () => {
          try {
            await apiFetch(`/api/admin/users/${btn.dataset.uToggle}`, { method: 'PUT', body: JSON.stringify({ is_active: Number(btn.dataset.act) }) });
            showToast('تم تحديث حالة الحساب');
            render();
          } catch (e) { showToast(e.message); }
        };
      });
    } else if (activeTab === 'settings') {
      const res = await apiFetch('/api/admin/settings');
      const cfg = res.settings || {};
      body.innerHTML = `
        <section class="card" style="max-width:640px;">
          <h3 class="heading-md">إعدادات الموقع العامة</h3>
          <div class="form-group"><label class="form-label">اسم المنصة</label><input class="input" id="st-name" value="${escapeHtml(cfg.site_name_ar || 'سكينة')}" /></div>
          <div class="form-group"><label class="form-label">الشعار اللفظي</label><input class="input" id="st-tag" value="${escapeHtml(cfg.tagline_ar || 'رفيقك إلى الطمأنينة')}" /></div>
          <label style="display:flex;align-items:center;gap:8px;margin-bottom:10px;"><input type="checkbox" id="st-ram" ${cfg.ramadan_preview_enabled ? 'checked' : ''} /> تفعيل إظهار تجربة رمضان على الصفحة الرئيسية (للمعاينة أو عند ثبوت الهلال)</label>
          <label style="display:flex;align-items:center;gap:8px;margin-bottom:14px;"><input type="checkbox" id="st-reg" ${cfg.allow_registration !== false ? 'checked' : ''} /> السماح بتسجيل مستخدمين جدد</label>
          <button class="btn btn-primary" id="st-save">حفظ الإعدادات</button>
        </section>
      `;
      document.getElementById('st-save').onclick = async () => {
        await apiFetch('/api/admin/settings', {
          method: 'PUT',
          body: JSON.stringify({
            settings: {
              site_name_ar: document.getElementById('st-name').value,
              tagline_ar: document.getElementById('st-tag').value,
              ramadan_preview_enabled: document.getElementById('st-ram').checked,
              allow_registration: document.getElementById('st-reg').checked,
            },
          }),
        });
        showToast('تم حفظ إعدادات الموقع');
      };
    }
  };

  await render();
}
