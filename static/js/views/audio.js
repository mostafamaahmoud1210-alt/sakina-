import { apiFetch } from '../api.js';
import { player } from '../audio_player.js';
import { store } from '../state.js';
import { escapeHtml, showToast } from '../ui.js';

function pad3(n) {
  return String(n).padStart(3, '0');
}

export async function renderAudioView(container) {
  container.innerHTML = `<div class="card">جاري تحميل مكتبة الصوتيات القرآنية...</div>`;
  const [recRes, surahRes] = await Promise.all([
    apiFetch('/api/quran/reciters'),
    apiFetch('/api/quran/surahs'),
  ]);

  const reciters = recRes.reciters || [];
  const surahs = surahRes.surahs || [];
  const settings = store.get('settings');
  let selectedReciter = reciters.find((r) => r.slug === settings.default_reciter_slug) || reciters[0];
  let reciterQuery = '';
  let surahQuery = '';

  const renderAll = () => {
    const favorites = store.get('favorites');
    const favReciters = favorites.reciters || [];
    const playlists = favorites.playlists || [];
    const history = store.get('history').audio || [];

    const filteredReciters = reciters.filter((r) => {
      if (!reciterQuery) return true;
      const q = reciterQuery.toLowerCase();
      return r.name_ar.includes(q) || r.name_en.toLowerCase().includes(q) || r.style_ar.includes(q);
    });

    const filteredSurahs = surahs.filter((s) => {
      if (!surahQuery) return true;
      const q = surahQuery.toLowerCase();
      return s.name_ar.includes(q) || s.name_en.toLowerCase().includes(q) || String(s.number) === q;
    });

    container.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px;">
        <div>
          <h1 class="heading-lg">المكتبة الصوتية للقرآن الكريم</h1>
          <p class="text-muted" style="margin:0;">كبار القراء · تشغيل السور والآيات · مؤقت نوم · قوائم تشغيل وتحميل من المصادر المصرّح بها</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <select class="select" id="audio-sleep-select" style="width:auto;">
            <option value="0">مؤقت النوم: إيقاف</option>
            <option value="15">إيقاف بعد 15 دقيقة</option>
            <option value="30">إيقاف بعد 30 دقيقة</option>
            <option value="45">إيقاف بعد 45 دقيقة</option>
            <option value="60">إيقاف بعد 60 دقيقة</option>
          </select>
          <select class="select" id="audio-speed-select" style="width:auto;">
            <option value="0.75" ${player.speed === 0.75 ? 'selected' : ''}>السرعة 0.75x</option>
            <option value="1" ${player.speed === 1 ? 'selected' : ''}>السرعة 1.0x</option>
            <option value="1.25" ${player.speed === 1.25 ? 'selected' : ''}>السرعة 1.25x</option>
            <option value="1.5" ${player.speed === 1.5 ? 'selected' : ''}>السرعة 1.5x</option>
          </select>
        </div>
      </div>

      <!-- Reciters Section -->
      <section class="card" style="margin-bottom:18px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
          <h2 class="heading-md" style="margin:0;">اختر القارئ (${reciters.length} قارئاً)</h2>
          <input type="text" class="input" id="search-reciters-in" value="${escapeHtml(reciterQuery)}" placeholder="ابحث عن قارئ..." style="max-width:260px;" />
        </div>
        <div class="grid grid-auto">
          ${filteredReciters.map((r) => {
            const isSel = selectedReciter && selectedReciter.slug === r.slug;
            const isFav = favReciters.includes(r.slug);
            return `
              <div class="card ${isSel ? 'card-gold' : 'card-soft'}" style="padding:14px;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <div style="font-weight:700;font-size:1.05rem;">${escapeHtml(r.name_ar)}</div>
                    <div class="text-muted" style="font-size:0.8rem;">${escapeHtml(r.style_ar)} · ${escapeHtml(r.country_ar)}</div>
                  </div>
                  <button class="btn btn-sm btn-outline" data-fav-rec="${r.slug}">${isFav ? '★' : '☆'}</button>
                </div>
                <p class="text-muted" style="font-size:0.82rem;margin:8px 0;">${escapeHtml(r.bio_ar)}</p>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <button class="btn btn-sm ${isSel ? 'btn-gold' : 'btn-primary'}" data-pick-rec="${r.slug}">${isSel ? 'القارئ المختار ✓' : 'اختيار القارئ'}</button>
                  <span class="badge" style="font-size:0.7rem;">${r.verse_audio_base ? 'آية بآية + سورة' : 'سورة كاملة'}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Selected Reciter & Surahs -->
      ${selectedReciter ? `
        <section class="card" style="margin-bottom:18px;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;">
            <div>
              <h2 class="heading-md" style="margin:0;">تلاوات القارئ: ${escapeHtml(selectedReciter.name_ar)}</h2>
              <p class="text-muted" style="margin:2px 0 0;font-size:0.8rem;">${escapeHtml(selectedReciter.source_license_note)}</p>
            </div>
            <input type="text" class="input" id="search-audio-surah" value="${escapeHtml(surahQuery)}" placeholder="ابحث عن سورة للتلاوة..." style="max-width:250px;" />
          </div>

          <div class="grid grid-3" style="max-height:480px;overflow-y:auto;">
            ${filteredSurahs.map((s) => {
              const base = selectedReciter.server_url.endsWith('/') ? selectedReciter.server_url : selectedReciter.server_url + '/';
              const mp3Url = `${base}${pad3(s.number)}.mp3`;
              const inPlaylist = playlists.some((p) => p.surah === s.number && p.reciter_slug === selectedReciter.slug);
              return `
                <div class="card-soft" style="padding:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <div>
                    <div style="font-weight:700;">${s.number}. سورة ${escapeHtml(s.name_ar)}</div>
                    <div class="text-muted" style="font-size:0.78rem;">${s.ayah_count} آية</div>
                  </div>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    <button class="btn btn-sm btn-primary" data-play-surah="${s.number}">تشغيل</button>
                    <button class="btn btn-sm btn-outline" data-pl-surah="${s.number}">${inPlaylist ? '✓ قائمة' : '+ قائمة'}</button>
                    ${selectedReciter.download_permitted ? `<a class="btn btn-sm btn-outline" href="${mp3Url}" target="_blank" download>تحميل</a>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      ` : ''}

      <!-- Playlists & Resume History -->
      <section class="grid grid-2">
        <div class="card">
          <h3 class="heading-sm">قائمة التشغيل الخاصة بي (${playlists.length})</h3>
          ${playlists.length === 0 ? `<p class="text-muted">أضف سوراً إلى قائمة التشغيل بالضغط على (+ قائمة).</p>` : playlists.map((p, idx) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border-subtle);">
              <div><strong>سورة ${escapeHtml(p.surah_name_ar)}</strong> — <span class="text-muted">${escapeHtml(p.reciter_name)}</span></div>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-sm btn-primary" data-pl-play="${idx}">تشغيل</button>
                <button class="btn btn-sm btn-outline" data-pl-del="${idx}">حذف</button>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="card">
          <h3 class="heading-sm">متابعة آخر الاستماع</h3>
          ${history.length === 0 ? `<p class="text-muted">سيظهر هنا سجل التلاوات التي استمعت إليها مؤخراً.</p>` : history.slice(0, 8).map((h, idx) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border-subtle);">
              <div><strong>سورة ${escapeHtml(h.surah_name_ar)}</strong> — <span class="text-muted">${escapeHtml(h.reciter_name)}</span></div>
              <button class="btn btn-sm btn-outline" data-hist-play="${idx}">استئناف</button>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    // Listeners
    document.getElementById('search-reciters-in').oninput = (e) => {
      reciterQuery = e.target.value;
      renderAll();
      const inp = document.getElementById('search-reciters-in');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };
    const sSurahEl = document.getElementById('search-audio-surah');
    if (sSurahEl) {
      sSurahEl.oninput = (e) => {
        surahQuery = e.target.value;
        renderAll();
        const inp = document.getElementById('search-audio-surah');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      };
    }

    document.getElementById('audio-sleep-select').onchange = (e) => {
      const m = Number(e.target.value);
      player.setSleepTimer(m);
      showToast(m ? `سيتم إيقاف التلاوة بعد ${m} دقيقة` : 'تم إلغاء مؤقت النوم');
    };
    document.getElementById('audio-speed-select').onchange = (e) => {
      player.setSpeed(Number(e.target.value));
    };

    container.querySelectorAll('[data-pick-rec]').forEach((b) => {
      b.onclick = () => {
        selectedReciter = reciters.find((r) => r.slug === b.dataset.pickRec);
        store.update('settings', { default_reciter_slug: selectedReciter.slug });
        renderAll();
      };
    });

    container.querySelectorAll('[data-fav-rec]').forEach((b) => {
      b.onclick = () => {
        const slug = b.dataset.favRec;
        store.update('favorites', (f) => {
          const list = f.reciters || [];
          f.reciters = list.includes(slug) ? list.filter((x) => x !== slug) : [slug, ...list];
          return f;
        });
        renderAll();
      };
    });

    container.querySelectorAll('[data-play-surah]').forEach((b) => {
      b.onclick = () => {
        const s = surahs.find((x) => x.number === Number(b.dataset.playSurah));
        if (s && selectedReciter) player.playSurah(selectedReciter, s);
      };
    });

    container.querySelectorAll('[data-pl-surah]').forEach((b) => {
      b.onclick = () => {
        const s = surahs.find((x) => x.number === Number(b.dataset.plSurah));
        if (!s || !selectedReciter) return;
        store.update('favorites', (f) => {
          const list = f.playlists || [];
          const exists = list.some((p) => p.surah === s.number && p.reciter_slug === selectedReciter.slug);
          f.playlists = exists
            ? list.filter((p) => !(p.surah === s.number && p.reciter_slug === selectedReciter.slug))
            : [{ surah: s.number, surah_name_ar: s.name_ar, reciter_slug: selectedReciter.slug, reciter_name: selectedReciter.name_ar }, ...list];
          return f;
        });
        renderAll();
      };
    });

    container.querySelectorAll('[data-pl-play]').forEach((b) => {
      b.onclick = () => {
        const item = playlists[Number(b.dataset.plPlay)];
        const rec = reciters.find((r) => r.slug === item.reciter_slug) || selectedReciter;
        const sur = surahs.find((s) => s.number === item.surah);
        if (rec && sur) player.playSurah(rec, sur);
      };
    });

    container.querySelectorAll('[data-pl-del]').forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.plDel);
        store.update('favorites', (f) => {
          f.playlists = (f.playlists || []).filter((_, i) => i !== idx);
          return f;
        });
        renderAll();
      };
    });

    container.querySelectorAll('[data-hist-play]').forEach((b) => {
      b.onclick = () => {
        const item = history[Number(b.dataset.histPlay)];
        const rec = reciters.find((r) => r.slug === item.reciter_slug) || selectedReciter;
        const sur = surahs.find((s) => s.number === item.surah);
        if (rec && sur) player.playSurah(rec, sur);
      };
    });
  };

  renderAll();
}
