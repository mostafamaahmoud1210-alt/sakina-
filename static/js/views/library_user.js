import { apiFetch } from '../api.js';
import { CARD_STYLES, renderCardToCanvas } from '../card_generator.js';
import { getNotificationPermissionStatus, requestNotificationPermission, triggerLocalNotification } from '../notifications.js';
import { isAppInstalled, promptPwaInstall } from '../pwa_install.js';
import { store } from '../state.js';
import { copyText, escapeHtml, showToast } from '../ui.js';

export function renderCardsStudioView(container) {
  let activeStyle = 'emerald';
  let text = 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ';
  let source = 'سورة الرعد: 28';
  let categoryLabel = 'القرآن الكريم';

  container.innerHTML = `
    <div style="margin-bottom:16px;">
      <h1 class="heading-lg">استوديو بطاقات المشاركة الإسلامية</h1>
      <p class="text-muted" style="margin:0;">حوّل الآيات والأدعية والأذكار والأحاديث إلى بطاقات أنيقة جاهزة للتحميل والمشاركة</p>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <div class="form-group">
          <label class="form-label">التصنيف الظاهر أعلى البطاقة</label>
          <select class="select" id="cs-cat">
            <option value="القرآن الكريم">القرآن الكريم</option>
            <option value="دعاء مأثور">دعاء مأثور</option>
            <option value="أذكار المسلم">أذكار المسلم</option>
            <option value="حديث نبوي شريف">حديث نبوي شريف</option>
            <option value="سنة اليوم">سنة اليوم</option>
            <option value="جمعة مباركة">جمعة مباركة</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">النص</label>
          <textarea class="textarea" id="cs-text">${escapeHtml(text)}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label">المصدر / المرجع</label>
          <input type="text" class="input" id="cs-source" value="${escapeHtml(source)}" />
        </div>
        <label class="form-label">نمط التصميم</label>
        <div class="chips-row" id="cs-styles">
          ${CARD_STYLES.map((s) => `<button class="chip ${s.id === activeStyle ? 'active' : ''}" data-s="${s.id}">${s.name_ar}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <button class="btn btn-primary" id="cs-dl">تحميل صورة PNG</button>
          <button class="btn btn-gold" id="cs-wa">مشاركة واتساب</button>
          <button class="btn btn-outline" id="cs-copy">نسخ النص</button>
        </div>
      </div>

      <div class="card" style="text-align:center;">
        <canvas id="cs-canvas" style="width:100%;max-width:450px;border-radius:16px;border:1px solid var(--border-gold);"></canvas>
      </div>
    </div>
  `;

  const canvas = document.getElementById('cs-canvas');
  const redraw = () => renderCardToCanvas(canvas, {
    text: document.getElementById('cs-text').value,
    source: document.getElementById('cs-source').value,
    categoryLabel: document.getElementById('cs-cat').value,
    styleId: activeStyle,
  });
  redraw();

  ['cs-text', 'cs-source', 'cs-cat'].forEach((id) => {
    document.getElementById(id).oninput = redraw;
    document.getElementById(id).onchange = redraw;
  });
  document.querySelectorAll('#cs-styles .chip').forEach((b) => {
    b.onclick = () => {
      activeStyle = b.dataset.s;
      document.querySelectorAll('#cs-styles .chip').forEach((x) => x.classList.toggle('active', x === b));
      redraw();
    };
  });
  document.getElementById('cs-dl').onclick = () => {
    const a = document.createElement('a');
    a.download = `sakina-card-${Date.now()}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    showToast('تم تحميل البطاقة');
  };
  document.getElementById('cs-wa').onclick = () => {
    const msg = `${document.getElementById('cs-text').value}\n— ${document.getElementById('cs-source').value}\nعبر سكينة`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };
  document.getElementById('cs-copy').onclick = () => {
    copyText(`${document.getElementById('cs-text').value}\n— ${document.getElementById('cs-source').value}`);
  };
}

export function renderLibraryView(container, navigate) {
  const fav = store.get('favorites');
  const bm = store.get('bookmarks');
  const notes = store.get('notes').verses || {};
  const hist = store.get('history');

  container.innerHTML = `
    <div style="margin-bottom:18px;">
      <h1 class="heading-lg">المفضلة والمكتبة الشخصية</h1>
      <p class="text-muted" style="margin:0;">آياتك، أدعيتك، أذكارك، أحاديثك المفضلة، إشاراتك المرجعية وملاحظاتك</p>
    </div>

    <div class="grid grid-2">
      <section class="card">
        <h3 class="heading-md">الآيات المفضلة (${(fav.verses || []).length})</h3>
        ${(fav.verses || []).map((v) => `
          <div class="card-soft" style="margin-bottom:8px;cursor:pointer;" data-open-s="${v.surah}" data-open-a="${v.ayah}">
            <div style="font-family:var(--font-quran);font-size:1.25rem;">${escapeHtml(v.text)}</div>
            <div class="text-muted">سورة ${escapeHtml(v.surah_name_ar)} · آية ${v.ayah}</div>
          </div>
        `).join('') || `<p class="text-muted">لم تحفظ آيات في المفضلة بعد.</p>`}
      </section>

      <section class="card">
        <h3 class="heading-md">الإشارات المرجعية (${(bm.items || []).length})</h3>
        ${(bm.items || []).map((b) => `
          <div class="card-soft" style="margin-bottom:8px;cursor:pointer;" data-open-s="${b.surah}" data-open-a="${b.ayah}">
            <div><strong>سورة ${escapeHtml(b.surah_name_ar)} — آية ${b.ayah}</strong></div>
            <div class="text-muted">${escapeHtml((b.text || '').slice(0, 75))}...</div>
          </div>
        `).join('') || `<p class="text-muted">لا توجد إشارات مرجعية.</p>`}
      </section>

      <section class="card">
        <h3 class="heading-md">الأدعية والأذكار المفضلة (${(fav.duas || []).length + (fav.adhkar || []).length})</h3>
        ${[...(fav.duas || []), ...(fav.adhkar || [])].map((d) => `
          <div class="card-soft" style="margin-bottom:8px;">
            <p style="font-family:var(--font-serif);font-size:1.15rem;margin:0 0 4px;">${escapeHtml(d.text_ar)}</p>
            <span class="text-muted">${escapeHtml(d.source_ar)}</span>
          </div>
        `).join('') || `<p class="text-muted">لا توجد أدعية أو أذكار محفوظة بعد.</p>`}
      </section>

      <section class="card">
        <h3 class="heading-md">الأحاديث والملاحظات الشخصية</h3>
        ${(fav.hadiths || []).map((h) => `
          <div class="card-soft" style="margin-bottom:8px;">
            <p style="margin:0 0 4px;">«${escapeHtml(h.text_ar)}»</p>
            <span class="text-muted">${escapeHtml(h.source_ar)}</span>
          </div>
        `).join('')}
        ${Object.entries(notes).map(([k, txt]) => `
          <div class="card-soft" style="margin-bottom:8px;">
            <strong>ملاحظة آية ${escapeHtml(k)}:</strong>
            <div>${escapeHtml(txt)}</div>
          </div>
        `).join('')}
        ${(fav.hadiths || []).length === 0 && Object.keys(notes).length === 0 ? `<p class="text-muted">لا توجد أحاديث مفضلة أو ملاحظات بعد.</p>` : ''}
      </section>
    </div>

    <section class="card" style="margin-top:18px;">
      <h3 class="heading-sm">سجل القراءة والاستماع</h3>
      <div class="grid grid-2">
        <div>
          <strong>آخر السور المقروءة:</strong>
          ${(hist.reading || []).slice(0, 6).map((r) => `<div class="text-muted" style="cursor:pointer;" data-open-s="${r.surah}" data-open-a="${r.ayah}">• سورة ${escapeHtml(r.surah_name_ar)} (آية ${r.ayah})</div>`).join('') || '<div class="text-muted">لا يوجد سجل بعد</div>'}
        </div>
        <div>
          <strong>آخر التلاوات المسموعة:</strong>
          ${(hist.audio || []).slice(0, 6).map((a) => `<div class="text-muted">• سورة ${escapeHtml(a.surah_name_ar)} — ${escapeHtml(a.reciter_name)}</div>`).join('') || '<div class="text-muted">لا يوجد سجل بعد</div>'}
        </div>
      </div>
    </section>
  `;

  container.querySelectorAll('[data-open-s]').forEach((el) => {
    el.onclick = () => navigate('quran', { surah: el.dataset.openS, ayah: el.dataset.openA });
  });
}

export async function renderNotificationsView(container, navigate) {
  const notif = store.get('notifications');
  const perm = getNotificationPermissionStatus();
  const [pubRes, meta] = await Promise.all([apiFetch('/api/content/notifications'), apiFetch('/api/prayer/meta')]);

  container.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
      <div>
        <h1 class="heading-lg">مركز الإشعارات والتذكيرات</h1>
        <p class="text-muted" style="margin:0;">تخصيص هادئ ومنضبط للتنبيهات دون إزعاج أو إشعارات مفرطة</p>
      </div>
      <div style="display:flex;gap:8px;">
        ${perm !== 'granted' && perm !== 'unsupported' ? `<button class="btn btn-primary" id="nc-req-perm">تفعيل إشعارات المتصفح</button>` : ''}
        ${perm === 'granted' ? `<button class="btn btn-outline" id="nc-test">إرسال تنبيه تجريبي</button>` : ''}
      </div>
    </div>

    <div class="card-soft" style="margin-bottom:16px;">
      <strong>حالة الإذن والقدرات التقنية:</strong> ${escapeHtml(meta.push_capabilities.honest_note_ar)}
    </div>

    <div class="grid grid-2">
      <section class="card">
        <h3 class="heading-md">تفضيلات التذكيرات</h3>
        <div style="display:flex;flex-direction:column;gap:12px;">
          <label><input type="checkbox" id="n-enabled" ${notif.enabled ? 'checked' : ''} /> تفعيل جميع تنبيهات سكينة</label>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label><input type="checkbox" id="n-morn" ${notif.morning_adhkar ? 'checked' : ''} /> تذكير أذكار الصباح</label>
            <input type="time" class="input" id="n-morn-t" value="${notif.morning_time || '06:30'}" style="width:130px;" />
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label><input type="checkbox" id="n-eve" ${notif.evening_adhkar ? 'checked' : ''} /> تذكير أذكار المساء</label>
            <input type="time" class="input" id="n-eve-t" value="${notif.evening_time || '17:00'}" style="width:130px;" />
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label><input type="checkbox" id="n-qur" ${notif.quran_reminder ? 'checked' : ''} /> تذكير ورد القرآن اليومي</label>
            <input type="time" class="input" id="n-qur-t" value="${notif.quran_time || '20:30'}" style="width:130px;" />
          </div>
          <label><input type="checkbox" id="n-fri" ${notif.friday_reminder ? 'checked' : ''} /> تذكير سورة الكهف ويوم الجمعة</label>
          <label><input type="checkbox" id="n-occ" ${notif.occasion_reminders ? 'checked' : ''} /> تذكير المناسبات الهجرية والصيام المستحب</label>
          <div style="display:flex;gap:8px;margin-top:6px;">
            <button class="btn btn-primary" id="n-save">حفظ الإعدادات</button>
            <button class="btn btn-outline" data-nav="prayer">تنبيهات الصلوات الخمس</button>
          </div>
        </div>
      </section>

      <section class="card">
        <h3 class="heading-md">أحدث التنبيهات والرسائل</h3>
        ${(pubRes.items || []).map((n) => `
          <div class="card-soft" style="margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;">
              <strong>${escapeHtml(n.title_ar)}</strong>
              <span class="text-muted" style="font-size:0.78rem;">${new Date(n.created_at).toLocaleDateString('ar-EG')}</span>
            </div>
            <p class="text-secondary" style="margin:4px 0 0;">${escapeHtml(n.body_ar)}</p>
          </div>
        `).join('')}
      </section>
    </div>
  `;

  document.querySelector('[data-nav="prayer"]').onclick = () => navigate('prayer');
  const reqBtn = document.getElementById('nc-req-perm');
  if (reqBtn) reqBtn.onclick = async () => { await requestNotificationPermission(); renderNotificationsView(container, navigate); };
  const testBtn = document.getElementById('nc-test');
  if (testBtn) testBtn.onclick = () => triggerLocalNotification('سكينة', 'ألا بذكر الله تطمئن القلوب.');

  document.getElementById('n-save').onclick = () => {
    store.update('notifications', {
      enabled: document.getElementById('n-enabled').checked,
      morning_adhkar: document.getElementById('n-morn').checked,
      morning_time: document.getElementById('n-morn-t').value,
      evening_adhkar: document.getElementById('n-eve').checked,
      evening_time: document.getElementById('n-eve-t').value,
      quran_reminder: document.getElementById('n-qur').checked,
      quran_time: document.getElementById('n-qur-t').value,
      friday_reminder: document.getElementById('n-fri').checked,
      occasion_reminders: document.getElementById('n-occ').checked,
    });
    showToast('تم حفظ تفضيلات الإشعارات');
  };
}

export function renderSettingsView(container, navigate) {
  const s = store.get('settings');
  container.innerHTML = `
    <div style="margin-bottom:16px;">
      <h1 class="heading-lg">إعدادات التطبيق</h1>
      <p class="text-muted" style="margin:0;">تخصيص المظهر، اللغة، حجم خط القرآن، وتفضيلات الخصوصية</p>
    </div>

    <div class="card" style="max-width:660px;">
      <div class="form-group">
        <label class="form-label">المظهر (Theme)</label>
        <select class="select" id="set-theme">
          <option value="light" ${s.theme === 'light' ? 'selected' : ''}>الوضع النهاري (عاجي وزمردي)</option>
          <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>الوضع الداكن (أخضر ليلي)</option>
          <option value="bedtime" ${s.theme === 'bedtime' ? 'selected' : ''}>وضع النوم الهادئ</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">اللغة واتجاه الواجهة</label>
        <select class="select" id="set-lang">
          <option value="ar" ${s.language === 'ar' ? 'selected' : ''}>العربية (RTL — الافتراضية)</option>
          <option value="en" ${s.language === 'en' ? 'selected' : ''}>English (Secondary LTR)</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">حجم خط القرآن الكريم (${s.quran_font_size || 28}px)</label>
        <input type="range" min="18" max="44" value="${s.quran_font_size || 28}" id="set-font" />
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn btn-primary" id="set-save">حفظ وتطبيق</button>
        <button class="btn btn-outline" id="set-sync-now">مزامنة بياناتي مع الخادم</button>
        <button class="btn btn-outline" data-nav="prayer">إعدادات الصلاة والموقع</button>
        ${!isAppInstalled() ? `<button class="btn btn-gold" id="set-install-app">تثبيت تطبيق سكينة على الجهاز</button>` : ''}
      </div>
    </div>
  `;

  document.querySelector('[data-nav="prayer"]').onclick = () => navigate('prayer');
  const setInstallBtn = document.getElementById('set-install-app');
  if (setInstallBtn) setInstallBtn.onclick = () => promptPwaInstall();
  document.getElementById('set-save').onclick = () => {
    store.update('settings', {
      theme: document.getElementById('set-theme').value,
      language: document.getElementById('set-lang').value,
      quran_font_size: Number(document.getElementById('set-font').value),
    });
    store.applyThemeAndLanguage();
    showToast('تم حفظ الإعدادات وتطبيقها');
  };
  document.getElementById('set-sync-now').onclick = async () => {
    try {
      await store.pushAllToServer();
      showToast('تمت المزامنة بنجاح');
    } catch {
      showToast('تعذرت المزامنة حالياً');
    }
  };
}

export async function renderAuthAndProfileView(container, navigate, mode = 'profile') {
  if (store.user && mode !== 'login') {
    const u = store.user;
    container.innerHTML = `
      <div style="margin-bottom:16px;">
        <h1 class="heading-lg">الملف الشخصي</h1>
        <p class="text-muted" style="margin:0;">إدارة حسابك ومزامنة مفضلاتك وتقدمك عبر الأجهزة</p>
      </div>
      <div class="card" style="max-width:600px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <div>
            <h2 class="heading-md" style="margin:0;">${escapeHtml(u.name)}</h2>
            <div class="text-muted">${escapeHtml(u.email)}</div>
          </div>
          <span class="badge badge-gold">${escapeHtml(u.role)}</span>
        </div>
        <div class="form-group">
          <label class="form-label">الاسم الكامل</label>
          <input type="text" class="input" id="prof-name" value="${escapeHtml(u.name)}" />
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary" id="prof-save">حفظ الاسم</button>
          <button class="btn btn-outline" id="prof-sync">مزامنة بيانات الضيف إلى حسابي</button>
          ${['super_admin', 'content_editor', 'moderator'].includes(u.role) ? `<button class="btn btn-gold" id="go-admin-btn">فتح لوحة الإدارة</button>` : ''}
          <button class="btn btn-danger" id="prof-logout">تسجيل الخروج</button>
        </div>
      </div>
    `;
    document.getElementById('prof-save').onclick = async () => {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ name: document.getElementById('prof-name').value.trim() }),
      });
      store.setUser(res.user);
      showToast('تم تحديث الملف الشخصي');
    };
    document.getElementById('prof-sync').onclick = async () => {
      await store.pushAllToServer();
      showToast('تم حفظ ومزامنة جميع بياناتك مع حسابك');
    };
    const admBtn = document.getElementById('go-admin-btn');
    if (admBtn) admBtn.onclick = () => navigate('admin');
    document.getElementById('prof-logout').onclick = () => {
      store.logout();
      showToast('تم تسجيل الخروج');
      navigate('home');
    };
    return;
  }

  const providers = await apiFetch('/api/auth/providers').catch(() => ({ google_oauth: { enabled: false }, email_recovery_smtp: { enabled: false } }));
  let tab = mode === 'register' ? 'register' : 'login';

  const renderAuthForm = () => {
    container.innerHTML = `
      <div style="max-width:500px;margin:0 auto;">
        <div class="card">
          <div style="text-align:center;margin-bottom:14px;">
            <h1 class="heading-lg" style="margin-bottom:4px;">حسابك في سكينة</h1>
            <p class="text-muted" style="margin:0;">يمكنك استخدام المزايا الأساسية كضيف، أو تسجيل الدخول لمزامنة بياناتك عبر الأجهزة.</p>
          </div>

          <div class="chips-row" style="justify-content:center;">
            <button class="chip ${tab === 'login' ? 'active' : ''}" id="tab-login">تسجيل الدخول</button>
            <button class="chip ${tab === 'register' ? 'active' : ''}" id="tab-reg">إنشاء حساب</button>
            <button class="chip ${tab === 'forgot' ? 'active' : ''}" id="tab-forgot">استعادة كلمة المرور</button>
          </div>

          ${tab === 'login' ? `
            <form id="login-form">
              <div class="form-group"><label class="form-label">البريد الإلكتروني</label><input type="email" class="input" id="l-email" required /></div>
              <div class="form-group"><label class="form-label">كلمة المرور</label><input type="password" class="input" id="l-pass" required /></div>
              <button type="submit" class="btn btn-primary" style="width:100%;">دخول</button>
            </form>
            <div class="card-soft" style="margin-top:14px;font-size:0.82rem;">
              <strong>حساب الإدارة التجريبي (للمعاينة والاختبار):</strong><br/>
              البريد: <code>admin@sakina.app</code> · كلمة المرور: <code>SakinaAdmin@2026</code>
            </div>
          ` : tab === 'register' ? `
            <form id="reg-form">
              <div class="form-group"><label class="form-label">الاسم الكامل</label><input type="text" class="input" id="r-name" required /></div>
              <div class="form-group"><label class="form-label">البريد الإلكتروني</label><input type="email" class="input" id="r-email" required /></div>
              <div class="form-group"><label class="form-label">كلمة المرور (6 أحرف على الأقل)</label><input type="password" class="input" id="r-pass" required minlength="6" /></div>
              <button type="submit" class="btn btn-primary" style="width:100%;">إنشاء حساب جديد</button>
            </form>
          ` : `
            <form id="forgot-form">
              <div class="form-group"><label class="form-label">البريد الإلكتروني المسجل</label><input type="email" class="input" id="f-email" required /></div>
              <button type="submit" class="btn btn-primary" style="width:100%;">طلب رمز الاستعادة</button>
            </form>
            <div id="reset-box" style="margin-top:12px;"></div>
          `}

          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-subtle);text-align:center;">
            ${providers.google_oauth?.enabled
              ? `<button class="btn btn-outline" style="width:100%;">المتابعة عبر Google</button>`
              : `<p class="text-muted" style="font-size:0.8rem;margin:0;">${escapeHtml(providers.google_oauth?.reason || 'تسجيل الدخول عبر جوجل غير مضبوط بعد')}</p>`}
          </div>
        </div>
      </div>
    `;

    document.getElementById('tab-login').onclick = () => { tab = 'login'; renderAuthForm(); };
    document.getElementById('tab-reg').onclick = () => { tab = 'register'; renderAuthForm(); };
    document.getElementById('tab-forgot').onclick = () => { tab = 'forgot'; renderAuthForm(); };

    const lf = document.getElementById('login-form');
    if (lf) lf.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: document.getElementById('l-email').value, password: document.getElementById('l-pass').value }),
        });
        store.setUser(res.user, res.access_token);
        await store.initAuthAndSync();
        showToast(`أهلاً بك يا ${res.user.name}`);
        navigate('home');
      } catch (err) {
        showToast(err.message);
      }
    };

    const rf = document.getElementById('reg-form');
    if (rf) rf.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name: document.getElementById('r-name').value,
            email: document.getElementById('r-email').value,
            password: document.getElementById('r-pass').value,
          }),
        });
        store.setUser(res.user, res.access_token);
        await store.pushAllToServer();
        showToast('تم إنشاء الحساب ومزامنة بياناتك');
        navigate('home');
      } catch (err) {
        showToast(err.message);
      }
    };

    const ff = document.getElementById('forgot-form');
    if (ff) ff.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email: document.getElementById('f-email').value }),
        });
        const box = document.getElementById('reset-box');
        box.innerHTML = `
          <div class="card-soft" style="margin-bottom:10px;">
            <div>${escapeHtml(res.message)}</div>
            ${res.dev_reset_token ? `<div style="margin-top:4px;font-size:0.82rem;">رمز الاستعادة المؤقت: <code>${escapeHtml(res.dev_reset_token)}</code></div>` : ''}
          </div>
          <div class="form-group"><input type="text" class="input" id="rst-token" value="${escapeHtml(res.dev_reset_token || '')}" placeholder="أدخل رمز الاستعادة" /></div>
          <div class="form-group"><input type="password" class="input" id="rst-pass" placeholder="كلمة المرور الجديدة" /></div>
          <button class="btn btn-gold" id="rst-submit">تحديث كلمة المرور</button>
        `;
        document.getElementById('rst-submit').onclick = async () => {
          try {
            const r = await apiFetch('/api/auth/reset-password', {
              method: 'POST',
              body: JSON.stringify({ token: document.getElementById('rst-token').value, new_password: document.getElementById('rst-pass').value }),
            });
            showToast(r.message);
            tab = 'login';
            renderAuthForm();
          } catch (err) {
            showToast(err.message);
          }
        };
      } catch (err) {
        showToast(err.message);
      }
    };
  };
  renderAuthForm();
}
