import { apiFetch } from '../api.js';
import { player } from '../audio_player.js';
import { generateQrSvg } from '../qr.js';
import { store } from '../state.js';
import { copyText, escapeHtml, openModal, openReportModal, openShareCardModal, showToast } from '../ui.js';

const PRESET_DECEASED_DUAS = [
  {
    label: 'دعاء شامل للمتوفى',
    text: 'اللهم اغفر له وارحمه، وعافه واعف عنه، وأكرم نزله ووسع مدخله، واغسله بالماء والثلج والبرد، ونقّه من الخطايا كما ينقى الثوب الأبيض من الدنس، واجعل هذا العمل نوراً له.',
  },
  {
    label: 'دعاء للوالد / الوالدة',
    text: 'ربِّ ارحمهما كما ربياني صغيراً، اللهم آنس وحشتهما ونوّر قبريهما واجعل ما قدّماه في ميزان حسناتهما، واجمعنا بهما في الفردوس الأعلى من الجنة.',
  },
  {
    label: 'دعاء قصير مؤثر',
    text: 'اللهم ارحم عبدك واغفر له، واجعل قبره روضة من رياض الجنة، واجعل هذا العمل صدقة جارية ونوراً له إلى يوم يبعثون.',
  },
];

const VISITOR_QUICK_DUAS = [
  'اللهم اغفر له وارحمه وأسكنه فسيح جناتك.',
  'اللهم اجعل قبره روضة من رياض الجنة ولا تجعله حفرة من حفر النار.',
  'اللهم أنزل على قبره الضياء والنور والفسحة والسرور.',
  'اللهم اجمعنا به في الفردوس الأعلى بغير حساب ولا سابقة عذاب.',
];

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
  let query = '';

  const renderHub = () => {
    const filterFn = (p) => {
      if (!query.trim()) return true;
      const q = query.trim();
      return (p.deceased_name || '').includes(q) || (p.relation_ar || '').includes(q);
    };
    const filteredMine = myPages.filter(filterFn);
    const filteredPublic = publicPages.filter(filterFn);

    container.innerHTML = `
      <section class="hero-islamic" style="margin-bottom:20px;">
        <div class="hero-content" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;">
          <div style="max-width:660px;">
            <span class="badge" style="background:rgba(208,175,108,0.24);color:#F7E3AC;">صدقة جارية وذكرٌ لا ينقطع</span>
            <h1 class="heading-lg" style="color:#FAF7F0;margin:8px 0 6px;">صفحات الدعاء والذكر لأحبتنا الراحلين</h1>
            <p style="margin:0;opacity:0.92;font-size:0.96rem;">
              «إذا مات ابن آدم انقطع عمله إلا من ثلاث: صدقة جارية، أو علم ينتفع به، أو ولد صالح يدعو له» — صحيح مسلم.
              أنشئ صفحة مخصصة لفقيدك تحتوي على دعاء خاص، آيات قرآنية وتلاوة صوتية، وبطاقة دعاء ومشاركة برمز QR.
            </p>
          </div>
          <button class="btn btn-gold" id="btn-new-charity" style="padding:12px 22px;font-size:1rem;">+ إنشاء صفحة صدقة جارية</button>
        </div>
      </section>

      <div class="card" style="margin-bottom:18px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
        <input type="text" class="input" id="ch-hub-search" value="${escapeHtml(query)}" placeholder="ابحث باسم المتوفى..." style="max-width:340px;" />
        <span class="text-muted" style="font-size:0.86rem;">إجمالي الصفحات المنشورة: ${publicPages.length}</span>
      </div>

      ${filteredMine.length > 0 ? `
        <section style="margin-bottom:24px;">
          <h2 class="heading-md">صفحاتي (${filteredMine.length})</h2>
          <div class="grid grid-3">
            ${filteredMine.map((p) => renderPageCard(p)).join('')}
          </div>
        </section>
      ` : ''}

      <section style="margin-bottom:20px;">
        <h2 class="heading-md">صفحات عامة للذكر والدعاء</h2>
        <div class="grid grid-3">
          ${filteredPublic.map((p) => renderPageCard(p)).join('') || `<div class="card">لا توجد صفحات مطابقة لبحثك.</div>`}
        </div>
      </section>

      <div class="card-soft" style="font-size:0.85rem;">
        <strong>تنويه للشفافية الشرعية والقانونية:</strong> الدعاء والذكر ومشاركة الآيات عبر هذه الصفحات صدقة معنوية ودعاء بالرحمة للمتوفى، ولا يُعد بأي حال تبرعاً مالياً.
        للتبرعات المالية الموثوقة، يرجى التوجه مباشرة إلى الجمعيات الخيرية الرسمية المرخصة في بلدك.
      </div>
    `;

    document.getElementById('btn-new-charity').onclick = () => navigate('sadaqah-create');
    const searchEl = document.getElementById('ch-hub-search');
    searchEl.oninput = (e) => {
      query = e.target.value;
      renderHub();
      const inp = document.getElementById('ch-hub-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };
    container.querySelectorAll('[data-open-slug]').forEach((el) => {
      el.onclick = () => navigate('sadaqah-detail', { slug: el.dataset.openSlug });
    });
  };

  renderHub();
}

function renderPageCard(p) {
  return `
    <article class="card card-hover card-gold" style="cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;" data-open-slug="${escapeHtml(p.slug)}">
      <div>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          ${p.photo_url
            ? `<img src="${escapeHtml(p.photo_url)}" alt="" style="width:58px;height:58px;border-radius:50%;object-fit:cover;border:2px solid var(--gold-500);flex-shrink:0;" />`
            : `<div style="width:58px;height:58px;border-radius:50%;background:linear-gradient(135deg,#0F3D2E,#1D5E48);color:#F6DFA8;display:flex;align-items:center;justify-content:center;font-family:var(--font-serif);font-size:1.35rem;font-weight:700;border:2px solid var(--gold-400);flex-shrink:0;">رحمه</div>`}
          <div style="min-width:0;">
            <h3 class="heading-sm" style="margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.deceased_name)}</h3>
            <div class="text-muted" style="font-size:0.8rem;">${escapeHtml(p.relation_ar || 'صفحة صدقة جارية')} ${p.death_date ? `· ${escapeHtml(p.death_date)}` : ''}</div>
          </div>
        </div>
        <p class="text-secondary" style="font-family:var(--font-serif);font-size:1.08rem;line-height:1.75;margin:0 0 12px;">${escapeHtml(p.personal_dua)}</p>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;padding-top:10px;border-top:1px solid var(--border-subtle);">
        <span class="badge">${p.visit_count} زيارة ودعاء</span>
        <span style="color:var(--gold-600);font-weight:700;font-size:0.84rem;">افتح وادعُ له ←</span>
      </div>
    </article>
  `;
}

async function renderCreateCharityPage(container, navigate) {
  let uploadedUrl = '';
  container.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;">
      <button class="btn btn-outline btn-sm" id="back-charity">← العودة</button>
      <h1 class="heading-lg" style="margin:0;">إنشاء صفحة صدقة جارية للمتوفى</h1>
    </div>

    <div class="grid grid-2" style="align-items:start;">
      <form class="card" id="create-charity-form">
        <div class="form-group">
          <label class="form-label">اسم المتوفى رحمه الله *</label>
          <input type="text" class="input" id="ch-name" required placeholder="مثال: الحاج محمد عبد الله" />
        </div>
        <div class="grid grid-2">
          <div class="form-group">
            <label class="form-label">صلة القرابة أو نبذة (اختياري)</label>
            <input type="text" class="input" id="ch-relation" placeholder="مثال: والدي الحبيب / أختي الغالية" />
          </div>
          <div class="form-group">
            <label class="form-label">تاريخ الوفاة (اختياري)</label>
            <input type="text" class="input" id="ch-date" placeholder="مثال: 1446/05/12 هـ" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">صورة تذكارية (اختياري)</label>
          <input type="file" class="input" id="ch-photo-file" accept="image/*" />
          <span class="text-muted" id="ch-photo-status" style="font-size:0.8rem;"></span>
        </div>

        <div class="form-group">
          <label class="form-label">اختر صيغة دعاء جاهزة أو اكتب دعاءك الخاص *</label>
          <div class="chips-row" style="margin-bottom:8px;">
            ${PRESET_DECEASED_DUAS.map((d, idx) => `<button type="button" class="chip" data-preset-dua="${idx}">${escapeHtml(d.label)}</button>`).join('')}
          </div>
          <textarea class="textarea" id="ch-dua" required>${PRESET_DECEASED_DUAS[0].text}</textarea>
        </div>

        <div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:16px;">
          <label style="display:flex;align-items:center;gap:8px;"><input type="checkbox" id="ch-allow-duas" checked /> السماح للزوار بكتابة دعاء للمتوفى</label>
          <label style="display:flex;align-items:center;gap:8px;"><input type="checkbox" id="ch-is-public" checked /> إظهار الصفحة في الدليل العام</label>
        </div>
        <button type="submit" class="btn btn-gold" style="width:100%;padding:12px;">إنشاء الصفحة وتوليد الرابط و QR</button>
      </form>

      <!-- Live Preview Card -->
      <aside class="hero-islamic">
        <div class="hero-content">
          <span class="badge" style="background:rgba(208,175,108,0.24);color:#F7E3AC;">معاينة الصفحة</span>
          <h2 class="heading-lg" style="color:#FAF7F0;margin:10px 0 4px;" id="prev-ch-name">اسم المتوفى رحمه الله</h2>
          <div style="opacity:0.85;font-size:0.9rem;margin-bottom:12px;" id="prev-ch-meta">صلة القرابة</div>
          <p id="prev-ch-dua" style="font-family:var(--font-serif);font-size:1.32rem;line-height:1.85;background:rgba(8,32,24,0.45);padding:14px 16px;border-radius:14px;border:1px solid rgba(208,175,108,0.35);">
            ${escapeHtml(PRESET_DECEASED_DUAS[0].text)}
          </p>
        </div>
      </aside>
    </div>
  `;

  const syncPreview = () => {
    const nm = document.getElementById('ch-name').value.trim() || 'اسم المتوفى رحمه الله';
    const rel = document.getElementById('ch-relation').value.trim() || 'صفحة صدقة جارية';
    const dt = document.getElementById('ch-date').value.trim();
    document.getElementById('prev-ch-name').textContent = nm;
    document.getElementById('prev-ch-meta').textContent = dt ? `${rel} · ${dt}` : rel;
    document.getElementById('prev-ch-dua').textContent = document.getElementById('ch-dua').value;
  };
  ['ch-name', 'ch-relation', 'ch-date', 'ch-dua'].forEach((id) => {
    document.getElementById(id).oninput = syncPreview;
  });

  document.querySelectorAll('[data-preset-dua]').forEach((b) => {
    b.onclick = () => {
      document.getElementById('ch-dua').value = PRESET_DECEASED_DUAS[Number(b.dataset.presetDua)].text;
      syncPreview();
    };
  });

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
  let reciters = [];
  try {
    const [detailRes, recRes] = await Promise.all([
      apiFetch(`/api/charity/pages/${encodeURIComponent(slug)}`),
      apiFetch('/api/quran/reciters').catch(() => ({ reciters: [] })),
    ]);
    data = detailRes;
    reciters = recRes.reciters || [];
  } catch (err) {
    container.innerHTML = `<div class="card"><h3>${escapeHtml(err.message)}</h3><button class="btn btn-outline" id="back-ch-list">العودة</button></div>`;
    document.getElementById('back-ch-list').onclick = () => navigate('sadaqah');
    return;
  }

  const p = data.page;
  const rot = data.rotating_content || {};
  const shareUrl = `${window.location.origin}/#sadaqah-detail?slug=${encodeURIComponent(p.slug)}`;
  const qrSvg = generateQrSvg(shareUrl, 156);
  const settings = store.get('settings');
  const activeReciter = reciters.find((r) => r.slug === settings.default_reciter_slug) || reciters[3] || reciters[0];
  let dhikrCount = Number(localStorage.getItem(`sakina_ch_dhikr_${p.slug}`) || 0);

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
      <div class="hero-content" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:22px;">
        <div style="flex:1;min-width:260px;">
          <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;">
            ${p.photo_url ? `<img src="${escapeHtml(p.photo_url)}" alt="" style="width:78px;height:78px;border-radius:50%;object-fit:cover;border:3px solid #D0AF6C;" />` : ''}
            <div>
              <span class="badge" style="background:rgba(208,175,108,0.24);color:#F7E3AC;">صدقة جارية وذكر متجدد</span>
              <h1 class="heading-lg" style="color:#FAF7F0;margin:6px 0 2px;">${escapeHtml(p.deceased_name)}</h1>
              <div style="opacity:0.88;font-size:0.9rem;">${escapeHtml(p.relation_ar || 'نسألكم الدعاء له بالرحمة والمغفرة')} ${p.death_date ? `· ${escapeHtml(p.death_date)}` : ''} · ${p.visit_count} زيارة</div>
            </div>
          </div>
          <p style="font-family:var(--font-serif);font-size:1.45rem;line-height:1.9;background:rgba(8,32,24,0.48);padding:16px 20px;border-radius:16px;border:1px solid rgba(208,175,108,0.38);margin-bottom:14px;">
            «اللهم ارحم ${escapeHtml(p.deceased_name)} واغفر له، واجعل هذا العمل نوراً له.»<br/>
            ${escapeHtml(p.personal_dua)}
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-gold" id="ch-wa-share">مشاركة عبر واتساب</button>
            <button class="btn" style="background:rgba(255,255,255,0.16);color:#FAF7F0;" id="ch-card-btn">بطاقة دعاء للمشاركة</button>
            <button class="btn" style="background:rgba(255,255,255,0.12);color:#FAF7F0;" id="ch-copy-link">نسخ الرابط</button>
            ${navigator.share ? `<button class="btn" style="background:rgba(255,255,255,0.12);color:#FAF7F0;" id="ch-native-share">مشاركة</button>` : ''}
          </div>
        </div>

        <div style="background:#FAF7F0;padding:12px;border-radius:16px;text-align:center;color:#0F3D2E;flex-shrink:0;">
          <div id="ch-qr-wrap">${qrSvg}</div>
          <div style="font-size:0.76rem;font-weight:700;margin-top:4px;">امسح الرمز للدعاء والمشاركة</div>
          <button class="btn btn-sm btn-outline" id="ch-dl-qr" style="margin-top:6px;width:100%;">تحميل QR</button>
        </div>
      </div>
    </section>

    <!-- Interactive Remembrance & Quran Audio Bar for the Deceased -->
    <section class="grid grid-2" style="margin-bottom:20px;">
      <div class="card card-gold">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span class="badge badge-gold">اذكر الله وادعُ له الآن</span>
          <span class="badge">تسبيحاتك على هذه الصفحة: <strong id="ch-dhikr-num">${dhikrCount}</strong></span>
        </div>
        <p class="text-secondary" style="margin:0 0 10px;font-size:0.9rem;">انقر على أي ذكر لتسبيح الله وطلب الرحمة والمغفرة:</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button class="btn btn-sm btn-primary" data-ch-dhikr="سبحان الله وبحمده">سبحان الله وبحمده</button>
          <button class="btn btn-sm btn-primary" data-ch-dhikr="أستغفر الله العظيم">أستغفر الله العظيم</button>
          <button class="btn btn-sm btn-primary" data-ch-dhikr="لا إله إلا الله">لا إله إلا الله</button>
          <button class="btn btn-sm btn-gold" data-ch-dhikr="اللهم اغفر له وارحمه">اللهم اغفر له وارحمه</button>
        </div>
      </div>

      <div class="card">
        <span class="badge">تلاوة هادئة للسكينة والدعاء</span>
        <h3 class="heading-sm" style="margin-top:8px;">استمع لآيات من القرآن الكريم${activeReciter ? ` بصوت ${escapeHtml(activeReciter.name_ar)}` : ''}</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">
          <button class="btn btn-sm btn-outline" data-ch-surah="1" data-ch-sname="الفاتحة" data-ch-ay="7">سورة الفاتحة</button>
          <button class="btn btn-sm btn-outline" data-ch-surah="36" data-ch-sname="يس" data-ch-ay="83">سورة يس</button>
          <button class="btn btn-sm btn-outline" data-ch-surah="67" data-ch-sname="الملك" data-ch-ay="30">سورة الملك</button>
          <button class="btn btn-sm btn-outline" data-ch-surah="18" data-ch-sname="الكهف" data-ch-ay="110">سورة الكهف</button>
        </div>
      </div>
    </section>

    <!-- Rotating Daily Beneficial Content -->
    <section class="grid grid-2" style="margin-bottom:20px;">
      ${rot.verse ? `
        <div class="card">
          <span class="badge badge-gold">آية متجددة للتدبر والذكر</span>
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
      <h2 class="heading-md">دفتر أدعية الزوار لـ ${escapeHtml(p.deceased_name)} (${data.visitor_duas.length})</h2>
      ${p.allow_visitor_duas ? `
        <form id="visitor-dua-form" style="margin:12px 0 18px;padding-bottom:16px;border-bottom:1px solid var(--border-subtle);">
          <div class="chips-row" style="margin-bottom:10px;">
            ${VISITOR_QUICK_DUAS.map((qd, i) => `<button type="button" class="chip" data-qd="${i}">${escapeHtml(qd.slice(0, 34))}...</button>`).join('')}
          </div>
          <div class="grid grid-2" style="gap:10px;">
            <input type="text" class="input" id="vd-name" placeholder="اسمك (أو محب للدعاء)" />
            <input type="text" class="input" id="vd-text" required placeholder="اكتب دعاءً صادقاً للمتوفى أو اختر من الأعلى..." />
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
            <p style="margin:0;font-family:var(--font-serif);font-size:1.18rem;">${escapeHtml(d.dua_text)}</p>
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
  document.getElementById('ch-card-btn').onclick = () => {
    openShareCardModal({
      text: `اللهم ارحم ${p.deceased_name} واغفر له،\n${p.personal_dua}`,
      source: 'صدقة جارية — نسألكم الدعاء بالرحمة والمغفرة',
      categoryLabel: 'صدقة جارية',
    });
  };
  const nativeBtn = document.getElementById('ch-native-share');
  if (nativeBtn) {
    nativeBtn.onclick = () => {
      navigator.share({ title: `صدقة جارية — ${p.deceased_name}`, text: p.personal_dua, url: shareUrl }).catch(() => {});
    };
  }
  document.getElementById('ch-dl-qr').onclick = () => {
    const svg = document.querySelector('#ch-qr-wrap svg');
    if (!svg) return;
    const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sadaqah-qr-${p.slug}.svg`;
    a.click();
    showToast('تم تحميل رمز QR للمشاركة والطباعة');
  };
  document.getElementById('rep-ch-btn').onclick = () => openReportModal('charity_page', p.slug);

  container.querySelectorAll('[data-ch-dhikr]').forEach((b) => {
    b.onclick = () => {
      dhikrCount++;
      localStorage.setItem(`sakina_ch_dhikr_${p.slug}`, String(dhikrCount));
      document.getElementById('ch-dhikr-num').textContent = dhikrCount;
      if (navigator.vibrate) navigator.vibrate(15);
    };
  });

  container.querySelectorAll('[data-ch-surah]').forEach((b) => {
    b.onclick = () => {
      if (!activeReciter) return showToast('تعذر تحميل قائمة القراء حالياً');
      player.playSurah(activeReciter, {
        number: Number(b.dataset.chSurah),
        name_ar: b.dataset.chSname,
        ayah_count: Number(b.dataset.chAy),
      });
    };
  });

  container.querySelectorAll('[data-qd]').forEach((b) => {
    b.onclick = () => {
      document.getElementById('vd-text').value = VISITOR_QUICK_DUAS[Number(b.dataset.qd)];
    };
  });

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
          <label class="form-label">صلة القرابة / النبذة</label>
          <input type="text" class="input" id="ed-ch-rel" value="${escapeHtml(p.relation_ar || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label">تاريخ الوفاة</label>
          <input type="text" class="input" id="ed-ch-date" value="${escapeHtml(p.death_date || '')}" />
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
                relation_ar: document.getElementById('ed-ch-rel').value.trim(),
                death_date: document.getElementById('ed-ch-date').value.trim(),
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
