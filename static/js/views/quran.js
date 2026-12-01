import { apiFetch } from '../api.js';
import { player } from '../audio_player.js';
import { calculateKhatmahProgress, loadSurahWithCache, syncEntireQuranToCache } from '../quran_engine.js';
import { store } from '../state.js';
import { copyText, escapeHtml, openModal, openReportModal, openShareCardModal, showToast } from '../ui.js';

export async function renderQuranView(container, navigate, params = {}) {
  const surahNum = params.surah ? Number(params.surah) : null;
  if (surahNum) {
    return renderSurahReader(container, navigate, surahNum, params.ayah ? Number(params.ayah) : null);
  }

  const khatmah = store.get('khatmah');
  const kStats = calculateKhatmahProgress(khatmah);
  const bookmarks = store.get('bookmarks');
  const history = store.get('history');

  container.innerHTML = `<div class="card">جاري تحميل فهرس القرآن الكريم...</div>`;
  const [surahRes, reciterRes] = await Promise.all([
    apiFetch('/api/quran/surahs'),
    apiFetch('/api/quran/reciters'),
  ]);
  const allSurahs = surahRes.surahs || [];
  let activeJuz = 'all';
  let searchQuery = '';

  const renderList = () => {
    const filtered = allSurahs.filter((s) => {
      if (activeJuz !== 'all' && s.juz_start !== Number(activeJuz)) return false;
      if (searchQuery) {
        const q = searchQuery.trim().toLowerCase();
        return (
          s.name_ar.includes(q) ||
          s.name_en.toLowerCase().includes(q) ||
          String(s.number) === q
        );
      }
      return true;
    });

    const listEl = document.getElementById('surah-grid-box');
    if (!listEl) return;
    listEl.innerHTML = filtered.map((s) => `
      <div class="card card-hover" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px;" data-open-surah="${s.number}">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="width:40px;height:40px;border-radius:12px;background:var(--bg-sage);color:var(--emerald-900);display:flex;align-items:center;justify-content:center;font-weight:700;">${s.number}</div>
          <div>
            <div style="font-family:var(--font-serif);font-size:1.25rem;font-weight:700;">سورة ${escapeHtml(s.name_ar)}</div>
            <div class="text-muted">${escapeHtml(s.revelation_type)} · ${s.ayah_count} آية · جزء ${s.juz_start}</div>
          </div>
        </div>
        <div style="text-align:end;">
          <span class="badge ${s.cached_ayahs >= s.ayah_count ? 'badge-gold' : ''}">${s.cached_ayahs >= s.ayah_count ? 'متاحة محلياً' : `ص ${s.page_start}`}</span>
        </div>
      </div>
    `).join('') || `<div class="card">لا توجد نتائج مطابقة</div>`;

    listEl.querySelectorAll('[data-open-surah]').forEach((el) => {
      el.onclick = () => navigate('quran', { surah: el.dataset.openSurah });
    });
  };

  container.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px;">
      <div>
        <h1 class="heading-lg">القرآن الكريم</h1>
        <p class="text-muted" style="margin:0;">114 سورة · 30 جزءاً · 604 صفحات · قراءة بالرسم العثماني وتفسير وتلاوة</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" id="btn-resume-reading">متابعة القراءة (سورة ${bookmarks.last_position?.surah || 1})</button>
        <button class="btn btn-outline" id="btn-sync-quran">تنزيل وحفظ المصحف</button>
      </div>
    </div>

    <!-- Khatmah Plan Card -->
    <section class="card-gold" style="margin-bottom:20px;">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;">
        <div>
          <span class="badge badge-gold">خطة الختمة اليومية</span>
          <h3 class="heading-md" style="margin-top:6px;">ختمة في ${kStats.planDays} يوماً — المنجز ${kStats.pagesRead} من 604 صفحات (${kStats.percent}%)</h3>
          <p class="text-secondary" style="margin:0;">المتبقي: ${kStats.remainingPages} صفحة · الورد اليومي المطلوب الآن: <strong>${kStats.dailyPagesNeeded} صفحة/يوم</strong></p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button class="btn btn-sm btn-outline" id="btn-khatmah-config">تعديل الخطة</button>
          <button class="btn btn-sm btn-primary" id="btn-add-page">+1 صفحة مقروءة</button>
        </div>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${kStats.percent}%"></div></div>
    </section>

    <!-- Search & Juz Filter -->
    <section class="card" style="margin-bottom:18px;">
      <div class="grid grid-2" style="gap:12px;">
        <div>
          <label class="form-label">ابحث عن سورة أو كلمة في الآيات</label>
          <div style="display:flex;gap:8px;">
            <input type="text" class="input" id="quran-search-input" placeholder="مثال: الكهف، الرحمن، الصبر..." />
            <button class="btn btn-primary" id="quran-search-ayahs-btn">بحث في الآيات</button>
          </div>
        </div>
        <div>
          <label class="form-label">تصفية حسب الجزء (30 جزءاً)</label>
          <select class="select" id="quran-juz-select">
            <option value="all">كل الأجزاء (1 - 30)</option>
            ${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}">الجزء ${i + 1}</option>`).join('')}
          </select>
        </div>
      </div>
      <div id="quran-word-results" style="margin-top:12px;"></div>
    </section>

    <!-- Surahs Grid -->
    <div id="surah-grid-box" class="grid grid-auto"></div>

    ${(history.reading || []).length > 0 ? `
      <section class="card" style="margin-top:22px;">
        <h3 class="heading-sm">سجل القراءة الأخير</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
          ${history.reading.slice(0, 8).map((h) => `
            <button class="chip" data-hist-s="${h.surah}" data-hist-a="${h.ayah}">سورة ${escapeHtml(h.surah_name_ar)} (آية ${h.ayah})</button>
          `).join('')}
        </div>
      </section>
    ` : ''}
  `;

  renderList();

  document.getElementById('btn-resume-reading').onclick = () => {
    const pos = bookmarks.last_position || { surah: 1, ayah: 1 };
    navigate('quran', { surah: pos.surah, ayah: pos.ayah });
  };

  document.getElementById('quran-search-input').oninput = (e) => {
    searchQuery = e.target.value;
    renderList();
  };

  document.getElementById('quran-juz-select').onchange = (e) => {
    activeJuz = e.target.value;
    renderList();
  };

  document.getElementById('quran-search-ayahs-btn').onclick = async () => {
    const term = document.getElementById('quran-search-input').value.trim();
    const box = document.getElementById('quran-word-results');
    if (!term) return;
    box.innerHTML = `<div class="text-muted">جاري البحث في الآيات المحفوظة...</div>`;
    try {
      const res = await apiFetch(`/api/quran/search?q=${encodeURIComponent(term)}`);
      if (!res.ayahs.length) {
        box.innerHTML = `<div class="text-muted">لم يُعثر على آيات مطابقة في النص المفهرس محلياً.</div>`;
        return;
      }
      box.innerHTML = res.ayahs.slice(0, 12).map((a) => `
        <div class="card-soft" style="margin-bottom:8px;cursor:pointer;" data-jump-s="${a.surah_number}" data-jump-a="${a.ayah_number}">
          <div style="font-family:var(--font-quran);font-size:1.35rem;">${escapeHtml(a.text_uthmani)}</div>
          <div class="text-muted">سورة ${escapeHtml(a.surah_name_ar)} · آية ${a.ayah_number}</div>
        </div>
      `).join('');
      box.querySelectorAll('[data-jump-s]').forEach((el) => {
        el.onclick = () => navigate('quran', { surah: el.dataset.jumpS, ayah: el.dataset.jumpA });
      });
    } catch (e) {
      box.innerHTML = `<div class="text-muted">${escapeHtml(e.message)}</div>`;
    }
  };

  document.getElementById('btn-add-page').onclick = () => {
    store.update('khatmah', (k) => {
      k.pages_read = Math.min(604, (k.pages_read || 0) + 1);
      return k;
    });
    showToast('تم تسجيل قراءة صفحة جديدة في خطة الختمة');
    renderQuranView(container, navigate);
  };

  document.getElementById('btn-khatmah-config').onclick = () => {
    openModal('إعداد خطة الختمة اليومية', `
      <div class="form-group">
        <label class="form-label">اختر مدة الختمة</label>
        <div class="chips-row">
          <button class="chip" data-days="30">30 يوماً (جزء يومياً)</button>
          <button class="chip" data-days="60">60 يوماً</button>
          <button class="chip" data-days="90">90 يوماً</button>
        </div>
        <input type="number" class="input" id="khatmah-days-in" min="1" max="365" value="${khatmah.plan_days || 30}" />
      </div>
      <div class="form-group">
        <label class="form-label">عدد الصفحات المقروءة حتى الآن (من 604)</label>
        <input type="number" class="input" id="khatmah-pages-in" min="0" max="604" value="${khatmah.pages_read || 0}" />
      </div>
      <button class="btn btn-primary" id="save-khatmah-btn">حفظ الخطة</button>
    `, (close) => {
      document.querySelectorAll('[data-days]').forEach((b) => {
        b.onclick = () => { document.getElementById('khatmah-days-in').value = b.dataset.days; };
      });
      document.getElementById('save-khatmah-btn').onclick = () => {
        const days = Math.max(1, Number(document.getElementById('khatmah-days-in').value || 30));
        const pages = Math.min(604, Math.max(0, Number(document.getElementById('khatmah-pages-in').value || 0)));
        store.update('khatmah', (k) => ({ ...k, plan_days: days, pages_read: pages }));
        close();
        renderQuranView(container, navigate);
      };
    });
  };

  document.getElementById('btn-sync-quran').onclick = async () => {
    const btn = document.getElementById('btn-sync-quran');
    btn.disabled = true;
    btn.textContent = 'جاري المزامنة (0/114)...';
    try {
      const count = await syncEntireQuranToCache((cur, total) => {
        btn.textContent = `جاري الحفظ (${cur}/${total})...`;
      });
      showToast(`تمت مزامنة ${count} سورة بنجاح للقراءة بدون إنترنت`);
      renderQuranView(container, navigate);
    } catch {
      showToast('تعذّر الاتصال بمصدر api.alquran.cloud — تأكد من اتصال الإنترنت');
      btn.disabled = false;
      btn.textContent = 'تنزيل وحفظ المصحف';
    }
  };

  container.querySelectorAll('[data-hist-s]').forEach((b) => {
    b.onclick = () => navigate('quran', { surah: b.dataset.histS, ayah: b.dataset.histA });
  });
}

async function renderSurahReader(container, navigate, surahNumber, focusAyah = null) {
  container.innerHTML = `<div class="card">جاري فتح السورة...</div>`;
  const [data, recitersRes] = await Promise.all([
    loadSurahWithCache(surahNumber),
    apiFetch('/api/quran/reciters'),
  ]);

  const surah = data.surah;
  const ayahs = data.ayahs || [];
  const reciters = recitersRes.reciters || [];
  const settings = store.get('settings');
  const favorites = store.get('favorites');
  const bookmarks = store.get('bookmarks');
  const notes = store.get('notes');

  const activeReciter = reciters.find((r) => r.slug === settings.default_reciter_slug) || reciters[0];

  // Auto-save last reading position & reading history
  store.update('bookmarks', (b) => ({
    ...b,
    last_position: { surah: surah.number, ayah: focusAyah || 1, page: surah.page_start },
  }));
  store.update('history', (h) => {
    const entry = { surah: surah.number, surah_name_ar: surah.name_ar, ayah: focusAyah || 1, at: new Date().toISOString() };
    h.reading = [entry, ...(h.reading || []).filter((x) => x.surah !== surah.number)].slice(0, 20);
    return h;
  });

  const viewMode = settings.quran_view_mode || 'verses';
  const fontSize = settings.quran_font_size || 28;
  const showTafsir = settings.show_tafsir !== false;
  const showTranslation = !!settings.show_translation;

  container.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:16px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <button class="btn btn-outline btn-sm" id="back-to-surahs">← الفهرس</button>
        <div>
          <h1 class="heading-md" style="margin:0;">سورة ${escapeHtml(surah.name_ar)}</h1>
          <span class="text-muted">${escapeHtml(surah.revelation_type)} · ${surah.ayah_count} آية · جزء ${surah.juz_start} · صفحة ${surah.page_start}</span>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
        <select class="select" id="reader-reciter" style="width:auto;padding:6px 10px;">
          ${reciters.map((r) => `<option value="${r.slug}" ${r.slug === activeReciter?.slug ? 'selected' : ''}>${escapeHtml(r.name_ar)}</option>`).join('')}
        </select>
        <button class="btn btn-sm btn-primary" id="play-full-surah">استماع للسورة</button>
        <button class="btn btn-sm btn-outline" id="toggle-view-mode">${viewMode === 'mushaf' ? 'عرض الآيات' : 'عرض المصحف'}</button>
        <button class="btn btn-sm btn-outline" id="font-dec">أ-</button>
        <button class="btn btn-sm btn-outline" id="font-inc">أ+</button>
        <button class="btn btn-sm btn-outline" id="toggle-tafsir">${showTafsir ? 'إخفاء التفسير' : 'إظهار التفسير'}</button>
        <button class="btn btn-sm btn-outline" id="toggle-trans">${showTranslation ? 'إخفاء الترجمة' : 'الترجمة'}</button>
        <button class="btn btn-sm btn-outline" id="toggle-reading-theme">${settings.theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}</button>
      </div>
    </div>

    ${!data.is_complete ? `
      <div class="card-gold" style="margin-bottom:16px;">
        <strong>ملاحظة المزامنة:</strong> ${ayahs.length > 0 ? `تُعرض حالياً ${ayahs.length} آيات محفوظة محلياً من أصل ${surah.ayah_count}.` : 'لم يتم تنزيل نص هذه السورة محلياً بعد.'}
        تُجلب الآيات الكاملة والتفسير الميسر تلقائياً من <code>api.alquran.cloud</code> عند توفر الاتصال بالإنترنت.
      </div>
    ` : ''}

    <div class="mushaf-frame">
      <div class="mushaf-header-bar">
        <span>سورة ${escapeHtml(surah.name_ar)}</span>
        <span>الجزء ${surah.juz_start}</span>
        <span>${surah.ayah_count} آية</span>
      </div>
      ${surah.number !== 9 && surah.number !== 1 ? `<div class="bismillah-banner">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>` : ''}

      ${ayahs.length === 0 ? `
        <div style="text-align:center;padding:30px;">
          <p class="text-secondary">يمكنك الاستماع لتلاوة السورة كاملة الآن أو الاتصال بالإنترنت لمزامنة النص العثماني والتفسير.</p>
          <button class="btn btn-primary" id="retry-fetch-surah">إعادة محاولة جلب السورة</button>
        </div>
      ` : viewMode === 'mushaf' ? `
        <div class="quran-text" style="font-size:${fontSize}px;text-align:justify;">
          ${ayahs.map((a) => `${escapeHtml(a.text_uthmani)} <span class="arabic-verse-num">${a.ayah_number}</span>`).join(' ')}
        </div>
      ` : `
        <div>
          ${ayahs.map((a) => {
            const vKey = `${a.surah_number}:${a.ayah_number}`;
            const isFav = (favorites.verses || []).some((v) => v.key === vKey);
            const isBm = (bookmarks.items || []).some((b) => b.key === vKey);
            const note = (notes.verses || {})[vKey] || '';
            return `
              <div class="ayah-row" id="ayah-${a.ayah_number}">
                <div class="quran-text" style="font-size:${fontSize}px;">
                  ${escapeHtml(a.text_uthmani)}
                  <span class="arabic-verse-num">${a.ayah_number}</span>
                </div>
                ${showTafsir && a.tafsir_ar ? `<p class="text-secondary" style="margin:6px 0 4px;"><strong>التفسير الميسر:</strong> ${escapeHtml(a.tafsir_ar)}</p>` : ''}
                ${showTranslation && a.translation_en ? `<p class="text-muted" dir="ltr" style="margin:4px 0;">${escapeHtml(a.translation_en)}</p>` : ''}
                ${note ? `<div class="card-soft" style="padding:8px 12px;margin:6px 0;font-size:0.86rem;"><strong>ملاحظتي:</strong> ${escapeHtml(note)}</div>` : ''}
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
                  <button class="btn btn-sm btn-outline" data-play-ayah="${a.ayah_number}">استماع</button>
                  <button class="btn btn-sm btn-outline" data-fav-ayah="${a.ayah_number}">${isFav ? '★ مفضلة' : '☆ تفضيل'}</button>
                  <button class="btn btn-sm btn-outline" data-bm-ayah="${a.ayah_number}">${isBm ? '✓ علامة مرجعية' : 'إشارة مرجعية'}</button>
                  <button class="btn btn-sm btn-outline" data-note-ayah="${a.ayah_number}">ملاحظة</button>
                  <button class="btn btn-sm btn-outline" data-copy-ayah="${a.ayah_number}">نسخ</button>
                  <button class="btn btn-sm btn-outline" data-share-ayah="${a.ayah_number}">بطاقة</button>
                  <button class="btn btn-sm btn-outline" data-report-ayah="${a.ayah_number}">إبلاغ</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>

    <div style="display:flex;justify-content:space-between;margin-top:16px;">
      <button class="btn btn-outline" ${surah.number <= 1 ? 'disabled' : ''} id="prev-surah-btn">← السورة السابقة</button>
      <button class="btn btn-outline" ${surah.number >= 114 ? 'disabled' : ''} id="next-surah-btn">السورة التالية →</button>
    </div>
  `;

  if (focusAyah) {
    const target = document.getElementById(`ayah-${focusAyah}`);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const getSelectedReciter = () => {
    const slug = document.getElementById('reader-reciter').value;
    return reciters.find((r) => r.slug === slug) || activeReciter;
  };

  document.getElementById('back-to-surahs').onclick = () => navigate('quran');
  document.getElementById('prev-surah-btn').onclick = () => navigate('quran', { surah: surah.number - 1 });
  document.getElementById('next-surah-btn').onclick = () => navigate('quran', { surah: surah.number + 1 });

  document.getElementById('play-full-surah').onclick = () => player.playSurah(getSelectedReciter(), surah);
  document.getElementById('reader-reciter').onchange = (e) => {
    store.update('settings', { default_reciter_slug: e.target.value });
  };
  document.getElementById('toggle-view-mode').onclick = () => {
    store.update('settings', { quran_view_mode: viewMode === 'mushaf' ? 'verses' : 'mushaf' });
    renderSurahReader(container, navigate, surahNumber);
  };
  document.getElementById('font-inc').onclick = () => {
    store.update('settings', { quran_font_size: Math.min(46, fontSize + 2) });
    renderSurahReader(container, navigate, surahNumber);
  };
  document.getElementById('font-dec').onclick = () => {
    store.update('settings', { quran_font_size: Math.max(18, fontSize - 2) });
    renderSurahReader(container, navigate, surahNumber);
  };
  document.getElementById('toggle-tafsir').onclick = () => {
    store.update('settings', { show_tafsir: !showTafsir });
    renderSurahReader(container, navigate, surahNumber);
  };
  document.getElementById('toggle-trans').onclick = () => {
    store.update('settings', { show_translation: !showTranslation });
    renderSurahReader(container, navigate, surahNumber);
  };
  document.getElementById('toggle-reading-theme').onclick = () => {
    store.update('settings', { theme: settings.theme === 'dark' ? 'light' : 'dark' });
    store.applyThemeAndLanguage();
    renderSurahReader(container, navigate, surahNumber);
  };

  const retryBtn = document.getElementById('retry-fetch-surah');
  if (retryBtn) retryBtn.onclick = () => renderSurahReader(container, navigate, surahNumber);

  // Per-ayah actions
  ayahs.forEach((a) => {
    const vKey = `${a.surah_number}:${a.ayah_number}`;
    const playBtn = container.querySelector(`[data-play-ayah="${a.ayah_number}"]`);
    if (playBtn) playBtn.onclick = () => player.playVerse(getSelectedReciter(), surah, a.ayah_number, ayahs);

    const favBtn = container.querySelector(`[data-fav-ayah="${a.ayah_number}"]`);
    if (favBtn) favBtn.onclick = () => {
      store.update('favorites', (f) => {
        const list = f.verses || [];
        const exists = list.some((v) => v.key === vKey);
        f.verses = exists
          ? list.filter((v) => v.key !== vKey)
          : [{ key: vKey, surah: a.surah_number, surah_name_ar: surah.name_ar, ayah: a.ayah_number, text: a.text_uthmani }, ...list];
        return f;
      });
      renderSurahReader(container, navigate, surahNumber, a.ayah_number);
    };

    const bmBtn = container.querySelector(`[data-bm-ayah="${a.ayah_number}"]`);
    if (bmBtn) bmBtn.onclick = () => {
      store.update('bookmarks', (b) => {
        const list = b.items || [];
        const exists = list.some((x) => x.key === vKey);
        b.items = exists
          ? list.filter((x) => x.key !== vKey)
          : [{ key: vKey, surah: a.surah_number, surah_name_ar: surah.name_ar, ayah: a.ayah_number, text: a.text_uthmani, at: new Date().toISOString() }, ...list];
        return b;
      });
      showToast('تم تحديث الإشارات المرجعية');
      renderSurahReader(container, navigate, surahNumber, a.ayah_number);
    };

    const noteBtn = container.querySelector(`[data-note-ayah="${a.ayah_number}"]`);
    if (noteBtn) noteBtn.onclick = () => {
      const curNote = (store.get('notes').verses || {})[vKey] || '';
      openModal(`ملاحظة وتدبر — ${surah.name_ar} (${a.ayah_number})`, `
        <textarea class="textarea" id="ayah-note-input" placeholder="اكتب تدبرك أو فائدة حول الآية...">${escapeHtml(curNote)}</textarea>
        <button class="btn btn-primary" style="margin-top:10px;" id="save-ayah-note">حفظ الملاحظة</button>
      `, (close) => {
        document.getElementById('save-ayah-note').onclick = () => {
          const val = document.getElementById('ayah-note-input').value.trim();
          store.update('notes', (n) => {
            n.verses = n.verses || {};
            if (val) n.verses[vKey] = val;
            else delete n.verses[vKey];
            return n;
          });
          close();
          renderSurahReader(container, navigate, surahNumber, a.ayah_number);
        };
      });
    };

    const copyBtn = container.querySelector(`[data-copy-ayah="${a.ayah_number}"]`);
    if (copyBtn) copyBtn.onclick = () => copyText(`${a.text_uthmani} ﴿${a.ayah_number}﴾ — سورة ${surah.name_ar}`);

    const shareBtn = container.querySelector(`[data-share-ayah="${a.ayah_number}"]`);
    if (shareBtn) shareBtn.onclick = () => openShareCardModal({ text: a.text_uthmani, source: `سورة ${surah.name_ar} — آية ${a.ayah_number}`, categoryLabel: 'القرآن الكريم' });

    const repBtn = container.querySelector(`[data-report-ayah="${a.ayah_number}"]`);
    if (repBtn) repBtn.onclick = () => openReportModal('quran_ayah', vKey);
  });
}
