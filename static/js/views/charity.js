import { apiFetch } from '../api.js';
import { generateQrSvg } from '../qr.js';
import { copyText, escapeHtml, openModal, openReportModal, showToast } from '../ui.js';

export async function renderCharityView(container, navigate, params = {}) {
  if (params.mode === 'create') {
    return renderCreateCharityPage(container, navigate);
  }
  if (params.slug) {
    return renderCharityDetail(container, navigate, params.slug);
  }

  container.innerHTML = `<div class="card">جاري تحميل صفحات الصدقة الجارية...</div>`;
  const [allRes, mineRes] = await Promise.all([
    apiFetch('/api/charity/pages'),
    apiFetch('/api/charity/pages?mine_only=true'),
  ]);
  const publicPages = allRes.pages || [];
  const myPages = mineRes.pages || [];

  container.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
      <div>
        <h1 class="heading-lg">صدقة جارية — صفحات الذكر والدعاء للأحبة</h1>
        <p class="text-muted" style="margin:0;">أنشئ صفحة دعاء وذكر متجدد لمتوفاك يزورها الأهل والأصدقاء للدعاء له في كل وقت</p>
      </div>
      <button class="btn btn-gold" id="btn-new-charity">+ إنشاء صفحة صدقة جارية</button>
    </div>

    <div class="card-soft" style="margin-bottom:18px;">
      <strong>تنويه مهم للشفافية الشرعية والقانونية:</strong> الدعاء والتسبيح ومشاركة الآيات عبر هذه الصفحات صدقة معنوية ودعاء بالرحمة للمتوفى، ولا يُعد بأي حال تبرعاً مالياً.
      للتبرعات المالية الموثوقة، يرجى التوجه مباشرة إلى الجمعيات الخيرية الرسمية المرخصة في بلدك ذات التصاريح المعتمدة.
    </div>

    ${myPages.length > 0 ? `
      <section style="margin-bottom:22px;">
        <h2 class="heading-md">صفحاتي (${myPages.length})</h2>
        <div class="grid grid-3">
          ${myPages.map((p) => renderPageCard(p)).join('')}
        </div>
      </section>
    ` : ''}

    <section>
      <h2 class="heading-md">صفحات عامة للذكر والدعاء</h2>
      <div class="grid grid-3">
        ${publicPages.map((p) => renderPageCard(p)).join('') || `<div class="card">لا توجد صفحات منشورة حالياً.</div>`}
      </div>
    </section>
  `;

  document.getElementById('btn-new-charity').onclick = () => navigate('sadaqah-create');
  container.querySelectorAll('[data-open-slug]').forEach((el) => {
    el.onclick = () => navigate('sadaqah-detail', { slug: el.dataset.openSlug });
  });
}

function renderPageCard(p) {
  return `
    <article class="card card-hover card-gold" style="cursor:pointer;" data-open-slug="${escapeHtml(p.slug)}">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
        ${p.photo_url ? `<img src="${escapeHtml(p.photo_url)}" alt="" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:2px solid var(--gold-400);" />` : `<div style="width:52px;height:52px;border-radius:50%;background:var(--bg-sage);display:flex;align-items:center;justify-content:center;font-family:var(--font-serif);font-size:1.3rem;color:var(--emerald-900);">رحمه</div>`}
        <div>
          <h3 class="heading-sm" style="margin:0;">${escapeHtml(p.deceased_name)}</h3>
          <div class="text-muted" style="font-size:0.8rem;">${escapeHtml(p.relation_ar || 'صفحة صدقة جارية')} ${p.death_date ? `· ${escapeHtml(p.death_date)}` : ''}</div>
        </div>
      </div>
      <p class="text-secondary" style="font-family:var(--font-serif);font-size:1.05rem;margin:0 0 10px;">${escapeHtml(p.personal_dua)}</p>
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span class="badge">${p.visit_count} زيارة</span>
        <span class="text-muted" style="font-size:0.8rem;">فتح الصفحة ←</span>
      </div>
    </article>
  `;
}

async function renderCreateCharityPage(container, navigate) {
  let uploadedUrl = '';
  container.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;">
      <button class="btn btn-outline btn-sm" id="back-charity">← العودة</button>
      <h1 class="heading-lg" style="margin:0;">إنشاء صفحة صدقة جارية</h1>
    </div>

    <form class="card" id="create-charity-form" style="max-width:680px;">
      <div class="form-group">
        <label class="form-label">اسم المتوفى رحمه الله *</label>
        <input type="text" class="input" id="ch-name" required placeholder="مثال: الحاج محمد عبد الله" />
      </div>
      <div class="grid grid-2">
        <div class="form-group">
          <label class="form-label">الصفة أو نبذة قصيرة (اختياري)</label>
          <input type="text" class="input" id="ch-relation" placeholder="مثال: والدي الحبيب / أختي الغالية" />
        </div>
        <div class="form-group">
          <label class="form-label">تاريخ الوفاة (اختياري)</label>
          <input type="text" class="input" id="ch-date" placeholder="مثال: 1446/05/12 هـ أو 2024" />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">صورة تذكارية (اختياري)</label>
        <input type="file" class="input" id="ch-photo-file" accept="image/*" />
        <span class="text-muted" id="ch-photo-status" style="font-size:0.8rem;"></span>
      </div>
      <div class="form-group">
        <label class="form-label">الدعاء الخاص للصفحة *</label>
        <textarea class="textarea" id="ch-dua" required>اللهم ارحم فقيدنا واغفر له، وأكرم نزله ووسع مدخله، واجعل هذا العمل نوراً له إلى يوم يبعثون.</textarea>
      </div>
      <div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:16px;">
        <label style="display:flex;align-items:center;gap:8px;"><input type="checkbox" id="ch-allow-duas" checked /> السماح للزوار بكتابة دعاء للمتوفى</label>
        <label style="display:flex;align-items:center;gap:8px;"><input type="checkbox" id="ch-is-public" checked /> إظهار الصفحة في الدليل العام</label>
      </div>
      <button type="submit" class="btn btn-gold">إنشاء الصفحة وتوليد الرابط و QR</button>
    </form>
  `;

  document.getElementById('back-charity').onclick = () => navigate('sadaqah');
  document.getElementById('ch-photo-file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const fd = new FormData();
    fd.append('file', f);
    document.getElementById('ch-photo-status').textContent = 'جاري رفع الصورة...';
    try {
      const res = await apiFetch('/api/charity/upload-photo', { method: 'POST', body: fd });
      uploadedUrl = res.photo_url;
      document.getElementById('ch-photo-status').textContent = '✓ تم رفع الصورة بنجاح';
    } catch (err) {
      document.getElementById('ch-photo-status').textContent = err.message;
    }
  };

  document.getElementById('create-charity-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/charity/pages', {
        method: 'POST',
        body: JSON.stringify({
          deceased_name: document.getElementById('ch-name').value.trim(),
          relation_ar: document.getElementById('ch-relation').value.trim(),
          death_date: document.getElementById('ch-date').value.trim(),
          photo_url: uploadedUrl,
          personal_dua: document.getElementById('ch-dua').value.trim(),
          allow_visitor_duas: document.getElementById('ch-allow-duas').checked,
          is_public: document.getElementById('ch-is-public').checked,
        }),
      });
      showToast('تم إنشاء صفحة الصدقة الجارية بنجاح');
      navigate('sadaqah-detail', { slug: res.page.slug });
    } catch (err) {
      showToast(err.message);
    }
  };
}

async function renderCharityDetail(container, navigate, slug) {
  container.innerHTML = `<div class="card">جاري فتح صفحة الصدقة الجارية...</div>`;
  let data;
  try {
    data = await apiFetch(`/api/charity/pages/${encodeURIComponent(slug)}`);
  } catch (err) {
    container.innerHTML = `<div class="card"><h3>${escapeHtml(err.message)}</h3><button class="btn btn-outline" id="back-ch-list">العودة</button></div>`;
    document.getElementById('back-ch-list').onclick = () => navigate('sadaqah');
    return;
  }

  const p = data.page;
  const rot = data.rotating_content || {};
  const shareUrl = `${window.location.origin}/#sadaqah-detail?slug=${encodeURIComponent(p.slug)}`;
  const qrSvg = generateQrSvg(shareUrl, 160);

  container.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:16px;">
      <button class="btn btn-outline btn-sm" id="back-ch-list">← كل الصفحات</button>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${p.can_edit ? `<button class="btn btn-sm btn-outline" id="edit-ch-btn">تعديل الصفحة</button><button class="btn btn-sm btn-danger" id="del-ch-btn">حذف الصفحة</button>` : ''}
        <button class="btn btn-sm btn-outline" id="rep-ch-btn">إبلاغ</button>
      </div>
    </div>

    <!-- Memorial Hero -->
    <section class="hero-islamic" style="margin-bottom:20px;">
      <div class="hero-content" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:20px;">
        <div style="flex:1;min-width:250px;">
          <div style="display:flex;align-items:center;gap:14px;margin-bottom:12px;">
            ${p.photo_url ? `<img src="${escapeHtml(p.photo_url)}" alt="" style="width:74px;height:74px;border-radius:50%;object-fit:cover;border:3px solid #D0AF6C;" />` : ''}
            <div>
              <span class="badge" style="background:rgba(208,175,108,0.24);color:#F7E3AC;">صدقة جارية وذكر متجدد</span>
              <h1 class="heading-lg" style="color:#FAF7F0;margin:6px 0 2px;">${escapeHtml(p.deceased_name)}</h1>
              <div style="opacity:0.85;font-size:0.9rem;">${escapeHtml(p.relation_ar)} ${p.death_date ? `· ${escapeHtml(p.death_date)}` : ''} · ${p.visit_count} زيارة</div>
            </div>
          </div>
          <p style="font-family:var(--font-serif);font-size:1.45rem;line-height:1.85;background:rgba(8,32,24,0.45);padding:14px 18px;border-radius:14px;border:1px solid rgba(208,175,108,0.35);">
            ${escapeHtml(p.personal_dua)}
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-gold" id="ch-wa-share">مشاركة عبر واتساب</button>
            <button class="btn" style="background:rgba(255,255,255,0.14);color:#FAF7F0;" id="ch-copy-link">نسخ رابط الصفحة</button>
          </div>
        </div>

        <div style="background:#FAF7F0;padding:12px;border-radius:16px;text-align:center;color:#0F3D2E;">
          ${qrSvg}
          <div style="font-size:0.76rem;font-weight:700;margin-top:4px;">امسح الرمز للدعاء والمشاركة</div>
        </div>
      </div>
    </section>

    <!-- Rotating Daily Beneficial Content -->
    <section class="grid grid-2" style="margin-bottom:20px;">
      ${rot.verse ? `
        <div class="card">
          <span class="badge badge-gold">آية متجددة مهداة ثواباً وتدبراً</span>
          <p class="quran-text" style="font-size:1.45rem;margin:10px 0;">${escapeHtml(rot.verse.text_uthmani)}</p>
          <span class="text-muted">سورة ${escapeHtml(rot.verse.surah_name_ar)} — آية ${rot.verse.ayah_number}</span>
        </div>
      ` : ''}
      ${rot.dua ? `
        <div class="card">
          <span class="badge badge-gold">دعاء متجدد في هذه الزيارة</span>
          <p style="font-family:var(--font-serif);font-size:1.3rem;margin:10px 0;">${escapeHtml(rot.dua.text_ar)}</p>
          <span class="text-muted">${escapeHtml(rot.dua.source_ar)}</span>
        </div>
      ` : ''}
      ${rot.hadith ? `
        <div class="card">
          <span class="badge">حديث شريف (${escapeHtml(rot.hadith.grading_ar)})</span>
          <p style="font-family:var(--font-serif);font-size:1.22rem;margin:10px 0;">«${escapeHtml(rot.hadith.text_ar)}»</p>
          <span class="text-muted">${escapeHtml(rot.hadith.source_ar)}</span>
        </div>
      ` : ''}
      ${rot.good_deed ? `
        <div class="card">
          <span class="badge">باب خير نفعاً للمتوفى</span>
          <h3 class="heading-sm" style="margin-top:8px;">${escapeHtml(rot.good_deed.title_ar)}</h3>
          <p class="text-secondary" style="margin:0;">${escapeHtml(rot.good_deed.description_ar)}</p>
        </div>
      ` : ''}
    </section>

    <!-- Visitor Duas -->
    <section class="card" style="margin-bottom:16px;">
      <h2 class="heading-md">أدعية الزوار لـ ${escapeHtml(p.deceased_name)} (${data.visitor_duas.length})</h2>
      ${p.allow_visitor_duas ? `
        <form id="visitor-dua-form" style="margin:12px 0 18px;padding-bottom:16px;border-bottom:1px solid var(--border-subtle);">
          <div class="grid grid-2" style="gap:10px;">
            <input type="text" class="input" id="vd-name" placeholder="اسمك (أو محب للدعاء)" />
            <input type="text" class="input" id="vd-text" required placeholder="اكتب دعاءً صادقاً للمتوفى..." />
          </div>
          <button type="submit" class="btn btn-primary" style="margin-top:10px;">إرسال الدعاء</button>
        </form>
      ` : `<p class="text-muted">إضافة أدعية الزوار مغلقة من قِبل منشئ الصفحة.</p>`}

      <div class="grid" style="gap:10px;">
        ${data.visitor_duas.map((d) => `
          <div class="card-soft" style="padding:12px;">
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;color:var(--text-muted);margin-bottom:4px;">
              <strong>${escapeHtml(d.visitor_name)}</strong>
              <span>${new Date(d.created_at).toLocaleDateString('ar-EG')}</span>
            </div>
            <p style="margin:0;font-family:var(--font-serif);font-size:1.15rem;">${escapeHtml(d.dua_text)}</p>
          </div>
        `).join('') || `<p class="text-muted">كن أول من يكتب دعاءً مباركاً في هذه الصفحة.</p>`}
      </div>
    </section>

    <div class="text-muted" style="font-size:0.84rem;">${escapeHtml(data.disclaimer_ar)}</div>
  `;

  document.getElementById('back-ch-list').onclick = () => navigate('sadaqah');
  document.getElementById('ch-copy-link').onclick = () => copyText(shareUrl, 'تم نسخ رابط صفحة الصدقة الجارية');
  document.getElementById('ch-wa-share').onclick = () => {
    const txt = `صدقة جارية ودعاء للمرحوم بإذن الله: ${p.deceased_name}\n${p.personal_dua}\n\nزُر الصفحة وشاركه الدعاء:\n${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank');
  };
  document.getElementById('rep-ch-btn').onclick = () => openReportModal('charity_page', p.slug);

  const vdForm = document.getElementById('visitor-dua-form');
  if (vdForm) {
    vdForm.onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiFetch(`/api/charity/pages/${encodeURIComponent(p.slug)}/duas`, {
          method: 'POST',
          body: JSON.stringify({
            visitor_name: document.getElementById('vd-name').value.trim() || 'محب للدعاء',
            dua_text: document.getElementById('vd-text').value.trim(),
          }),
        });
        showToast('تقبل الله دعاءك وأجزل لك المثوبة');
        renderCharityDetail(container, navigate, slug);
      } catch (err) {
        showToast(err.message);
      }
    };
  }

  const editBtn = document.getElementById('edit-ch-btn');
  if (editBtn) {
    editBtn.onclick = () => {
      openModal('تعديل صفحة الصدقة الجارية', `
        <div class="form-group">
          <label class="form-label">الاسم</label>
          <input type="text" class="input" id="ed-ch-name" value="${escapeHtml(p.deceased_name)}" />
        </div>
        <div class="form-group">
          <label class="form-label">الدعاء الخاص</label>
          <textarea class="textarea" id="ed-ch-dua">${escapeHtml(p.personal_dua)}</textarea>
        </div>
        <div style="display:flex;gap:16px;margin-bottom:14px;">
          <label><input type="checkbox" id="ed-ch-allow" ${p.allow_visitor_duas ? 'checked' : ''} /> السماح بأدعية الزوار</label>
          <label><input type="checkbox" id="ed-ch-pub" ${p.is_public ? 'checked' : ''} /> صفحة عامة</label>
        </div>
        <button class="btn btn-primary" id="ed-ch-save">حفظ التعديلات</button>
      `, (close) => {
        document.getElementById('ed-ch-save').onclick = async () => {
          try {
            await apiFetch(`/api/charity/pages/${encodeURIComponent(p.slug)}`, {
              method: 'PUT',
              body: JSON.stringify({
                deceased_name: document.getElementById('ed-ch-name').value.trim(),
                personal_dua: document.getElementById('ed-ch-dua').value.trim(),
                allow_visitor_duas: document.getElementById('ed-ch-allow').checked,
                is_public: document.getElementById('ed-ch-pub').checked,
              }),
            });
            showToast('تم تحديث الصفحة');
            close();
            renderCharityDetail(container, navigate, slug);
          } catch (err) {
            showToast(err.message);
          }
        };
      });
    };
  }

  const delBtn = document.getElementById('del-ch-btn');
  if (delBtn) {
    delBtn.onclick = () => {
      openModal('تأكيد حذف الصفحة', `
        <p>هل أنت متأكد من حذف صفحة الصدقة الجارية لـ <strong>${escapeHtml(p.deceased_name)}</strong>؟</p>
        <button class="btn btn-danger" id="confirm-del-ch">نعم، احذف الصفحة</button>
      `, (close) => {
        document.getElementById('confirm-del-ch').onclick = async () => {
          await apiFetch(`/api/charity/pages/${encodeURIComponent(p.slug)}`, { method: 'DELETE' });
          showToast('تم حذف الصفحة');
          close();
          navigate('sadaqah');
        };
      });
    };
  }
}
