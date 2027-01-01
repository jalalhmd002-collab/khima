// Core utilities, PWA, theme, pagination, lazy script loading, and print helpers
window.__tamkeenCore = window.__tamkeenCore || {};
window.__tamkeenCore.utils = (function () {
  'use strict';

  const externalScriptPromises = new Map();

  function loadExternalScript(src, isLoaded) {
    if (typeof isLoaded === 'function' && isLoaded()) return Promise.resolve(true);
    if (externalScriptPromises.has(src)) return externalScriptPromises.get(src);
    const promise = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(true), { once: true });
        existing.addEventListener('error', () => {
          externalScriptPromises.delete(src);
          reject(new Error('تعذر تحميل المكتبة المطلوبة'));
        }, { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => {
        externalScriptPromises.delete(src);
        script.remove();
        reject(new Error('تعذر تحميل المكتبة المطلوبة'));
      };
      document.head.appendChild(script);
    });
    externalScriptPromises.set(src, promise);
    return promise;
  }

  function ensureXlsxLoaded() {
    return loadExternalScript(
      'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
      () => typeof window.XLSX !== 'undefined'
    );
  }

  function ensureQrCodeLoaded() {
    return loadExternalScript(
      'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
      () => typeof window.QRCode !== 'undefined'
    );
  }

  function initTamkeenPWA() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js').catch(error => {
      console.warn('Unable to register the Tamkeen service worker:', error);
    });
  }

  function initTamkeenTheme() {
    const THEME_KEY = 'tamkeen_manager_color_theme_v1';
    function applyTheme(mode) {
      const isDark = mode === 'dark' || (mode !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', isDark);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', isDark ? '#282d37' : '#8a1538');
    }
    const saved = localStorage.getItem(THEME_KEY);
    applyTheme(saved || 'system');
    window.__tamkeenSetTheme = function (mode) {
      localStorage.setItem(THEME_KEY, mode);
      applyTheme(mode);
    };
    window.__tamkeenToggleTheme = function () {
      const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
      localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
      return next;
    };
    if (window.matchMedia) {
      try {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
          if (!localStorage.getItem(THEME_KEY) || localStorage.getItem(THEME_KEY) === 'system') applyTheme('system');
        });
      } catch (e) {}
    }
  }

  function toEnDigits(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
      .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);
  }

  function cleanDigits(str) {
    return toEnDigits(str).replace(/\D/g, '');
  }

  /**
   * 9-digit Palestinian National ID check-digit validation (Luhn mod-10).
   */
  function isValidNationalID(id) {
    const clean = cleanDigits(id);
    if (clean.length !== 9) return false;
    if (new Set(clean.split('')).size <= 1) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      let product = Number(clean[i]) * (i % 2 === 0 ? 1 : 2);
      if (product > 9) product -= 9;
      sum += product;
    }
    return sum % 10 === 0;
  }

  /**
   * Strict 10-digit local phone starting with 0 (e.g., 059xxxxxxx / 056xxxxxxx).
   */
  function isValidPhone(phone) {
    const clean = cleanDigits(phone);
    return /^0\d{9}$/.test(clean);
  }

  function normalizePersonHealth(obj = {}) {
    const rawStatus = String(obj.healthStatus ?? obj.health_status ?? '').trim();
    const rawDetails = String(obj.illnessName ?? obj.illness_name ?? obj.healthDetails ?? obj.health_details ?? '').trim();
    let isSick;
    if (typeof obj.isSick === 'boolean') isSick = obj.isSick;
    else if (typeof obj.is_sick === 'boolean') isSick = obj.is_sick;
    else if (rawDetails) isSick = true;
    else if (!rawStatus || rawStatus === '-' || rawStatus === 'سليم' || rawStatus === 'سليم والحمد لله') isSick = false;
    else isSick = true;
    const illnessName = isSick ? (rawDetails || (rawStatus && !['مريض', 'مريض / ذو إعاقة'].includes(rawStatus) ? rawStatus : '')) : '';
    return {
      isSick,
      illnessName,
      healthStatus: isSick ? (illnessName ? `مريض - ${illnessName}` : 'مريض') : 'سليم'
    };
  }

  function memberDemographics(person) {
    return {
      gender: String(person.gender ?? '').trim(),
      educationStatus: String(person.educationStatus ?? person.education_status ?? '').trim(),
      educationLevel: String(person.educationLevel ?? person.education_level ?? '').trim()
    };
  }

  function normalizeSpouses(raw, legacy = {}) {
    let arr = raw;
    if (typeof arr === 'string') {
      try { arr = JSON.parse(arr); } catch { arr = []; }
    }
    if (!Array.isArray(arr) || !arr.length) {
      const legacyName = String(legacy?.spouseName ?? legacy?.spouse_name ?? '').trim();
      const legacyId = cleanDigits(legacy?.spouseNationalId ?? legacy?.spouse_national_id ?? legacy?.spouse_id ?? '');
      const legacyDob = formatIsoDate(legacy?.spouseDob ?? legacy?.spouse_dob ?? '');
      if (legacyName || legacyId || legacyDob) {
        arr = [{
          full_name: legacyName,
          national_id: legacyId,
          dob: legacyDob,
          is_sick: Boolean(legacy?.isSick ?? legacy?.is_sick),
          illness_name: String(legacy?.illnessName ?? legacy?.illness_name ?? '').trim(),
          is_pregnant: Boolean(legacy?.isPregnant ?? legacy?.is_pregnant),
          is_breastfeeding: Boolean(legacy?.isBreastfeeding ?? legacy?.is_breastfeeding)
        }];
      } else {
        return [];
      }
    }
    return arr.map(s => {
      if (!s || typeof s !== 'object') return null;
      const health = normalizePersonHealth(s);
      return {
        full_name: String(s.full_name ?? s.fullName ?? s.name ?? '').trim(),
        national_id: cleanDigits(s.national_id ?? s.nationalId ?? s.id ?? ''),
        dob: formatIsoDate(s.dob ?? s.birth_date ?? ''),
        ...memberDemographics(s),
        is_sick: health.isSick,
        illness_name: health.illnessName,
        is_pregnant: Boolean(s.is_pregnant ?? s.isPregnant),
        is_breastfeeding: Boolean(s.is_breastfeeding ?? s.isBreastfeeding)
      };
    }).filter(s => s && (s.full_name || s.national_id || s.dob));
  }

  function normalizeFamilyMembers(raw) {
    let arr = raw;
    if (typeof arr === 'string') {
      try { arr = JSON.parse(arr); } catch { arr = []; }
    }
    if (!Array.isArray(arr)) return [];
    return arr.map(m => {
      if (!m || typeof m !== 'object' || Object.hasOwn(m, '_citizen_household_v1')) return null;
      const health = normalizePersonHealth(m);
      return {
        full_name: String(m.full_name ?? m.fullName ?? m.name ?? '').trim(),
        national_id: cleanDigits(m.national_id ?? m.nationalId ?? m.id ?? ''),
        dob: formatIsoDate(m.dob ?? m.birth_date ?? ''),
        relation: String(m.relation ?? m.relationship ?? m.kinship ?? 'ابن/تابع').trim() || 'ابن/تابع',
        ...memberDemographics(m),
        is_sick: health.isSick,
        illness_name: health.illnessName,
        health_status: health.healthStatus
      };
    }).filter(m => m && (m.full_name || m.national_id || m.dob));
  }

  function computeFamilyCount({ maritalStatus = '', spouses = [], familyMembers = [] } = {}) {
    const isMarried = String(maritalStatus || '').includes('متزوج');
    const validSpouses = isMarried ? (Array.isArray(spouses) ? spouses.filter(s => s && (s.full_name || s.national_id || s.dob)).length : 0) : 0;
    const validMembers = Array.isArray(familyMembers) ? familyMembers.filter(m => m && (m.full_name || m.national_id || m.dob)).length : 0;
    return 1 + validSpouses + validMembers;
  }

  function extractAllRecordNationalIds(record) {
    if (!record || typeof record !== 'object') return [];
    const ids = [];
    const headId = cleanDigits(record.nationalId ?? record.national_id ?? '');
    if (headId) ids.push({ id: headId, role: 'رب الأسرة', name: record.fullName || record.full_name || '' });
    const cf = (record.citizenFamily && typeof record.citizenFamily === 'object') ? record.citizenFamily : {};
    const spouses = normalizeSpouses(record.spouses ?? cf.spouses, {
      spouseName: record.spouseName ?? cf.spouseName,
      spouseNationalId: record.spouseNationalId ?? cf.spouseNationalId,
      spouseDob: record.spouseDob ?? cf.spouseDob
    });
    spouses.forEach((sp, idx) => {
      if (sp.national_id) ids.push({ id: sp.national_id, role: spouses.length > 1 ? `الزوجة (${idx + 1})` : 'الزوج/الزوجة', name: sp.full_name || '' });
    });
    const members = normalizeFamilyMembers(record.familyMembers ?? cf.familyMembers ?? record.family_members);
    members.forEach((m, idx) => {
      if (m.national_id) ids.push({ id: m.national_id, role: `فرد أسرة (${idx + 1})`, name: m.full_name || '' });
    });
    return ids;
  }

  function normAr(str) {
    if (str === null || str === undefined) return '';
    return toEnDigits(str)
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ؤ/g, 'و')
      .replace(/[ئى]/g, 'ي')
      .replace(/ة/g, 'ه')
      .trim()
      .toLowerCase();
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return toEnDigits(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function todayISO() {
    return new Date().toISOString().split('T')[0];
  }

  function formatIsoDate(value) {
    const parts = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?=$|[T\s])/.exec(toEnDigits(value).trim());
    return parts ? `${parts[1]}-${parts[2].padStart(2, '0')}-${parts[3].padStart(2, '0')}` : '';
  }

  function nowDateTimeEn(d = new Date()) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function calculateAge(dobString) {
    if (!dobString) return '-';
    const birth = new Date(dobString);
    if (isNaN(birth.getTime())) return '-';
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
    return age >= 0 ? `${age} سنة` : '-';
  }

  async function hashPassword(plain) {
    const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(plain));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function normalizeCampaigns(val) {
    if (!val) return [];
    let arr = [];
    if (Array.isArray(val)) arr = val;
    else if (typeof val === 'string') {
      const s = val.trim();
      if (!s) return [];
      if (s.startsWith('[')) {
        try {
          const p = JSON.parse(s);
          arr = Array.isArray(p) ? p : [s];
        } catch {
          arr = [s];
        }
      } else {
        arr = [s];
      }
    }
    const seen = new Set();
    const out = [];
    arr.forEach(item => {
      const c = String(item || '').trim();
      if (c && !seen.has(c)) {
        seen.add(c);
        out.push(c);
      }
    });
    return out;
  }

  function normalizeChildrenArr(val) {
    if (!val) return [];
    let arr = val;
    if (typeof val === 'string') {
      try { arr = JSON.parse(val); } catch { arr = []; }
    }
    return Array.isArray(arr) ? arr : [];
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildPrintDocumentHtml(title, metaHtml, bodyHtml, {
    landscape = true,
    heading = `منصة التمكين المجتمعي - ${title}`,
    fontSize = '11px',
    extraCss = ''
  } = {}) {
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>${escapeHtml(title)}</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 ${landscape ? 'landscape' : 'portrait'};margin:${landscape ? '10mm' : '12mm'};}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:${landscape ? '10px' : '12px'};color:#1e293b;direction:rtl;background:#fff;font-size:${fontSize};}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:${fontSize};}thead{display:table-header-group;}tr{page-break-inside:avoid;break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;color:#0f172a;}th.text-center,td.text-center{text-align:center!important;}button{border:none;background:transparent;padding:0;color:inherit;font-weight:400;}.hidden{display:none!important;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}${extraCss}</style></head><body><h1>${escapeHtml(heading)}</h1><p class="meta">${metaHtml}</p>${bodyHtml}<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
  }

  function openPrintWindow(printHtml, fallbackFilename, showToast, {
    width = 1050,
    height = 720,
    openMsg = 'تم فتح نافذة الطباعة',
    downloadMsg = 'تم تحميل ملف الطباعة لفتحه وطباعته'
  } = {}) {
    const win = window.open('', '_blank', `width=${width},height=${height}`);
    if (win) {
      win.document.open();
      win.document.write(printHtml);
      win.document.close();
      win.focus();
      if (openMsg && showToast) showToast(openMsg);
    } else {
      triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), fallbackFilename);
      if (downloadMsg && showToast) showToast(downloadMsg);
    }
  }

  function createPaginationManager({ pageSize = 20, listFilters, getAuthGeneration }) {
    let listPages = new WeakMap();
    let pageSizes = new WeakMap();

    function initPageBar(bar) {
      bar.innerHTML = `
        <span data-page-summary aria-live="polite" aria-atomic="true"></span>
        <select data-page-size data-native-select aria-label="عدد السجلات في الصفحة" class="pagination-select">
          <option value="${pageSize}">${pageSize} سجلاً</option><option value="50">50 سجلاً</option>
        </select>
        <select data-page-select data-native-select aria-label="اختر الصفحة" class="pagination-select"></select>`;
      bar.querySelector('[data-page-size]').addEventListener('change', event => {
        event.stopPropagation();
        const view = listPages.get(bar);
        if (!view) return;
        pageSizes.set(bar, event.target.value === '50' ? 50 : pageSize);
        view.page = 1;
        view.redraw();
      });
      const select = bar.querySelector('[data-page-select]');
      select.addEventListener('change', event => {
        event.stopPropagation();
        const view = listPages.get(bar);
        const page = Number(select.value);
        if (!view || !Number.isInteger(page) || page < 1 || page > view.last || page === view.page) return;
        view.page = page;
        view.redraw();
      });
    }

    function getListPage(id, records, redraw, scope = '') {
      const bar = document.getElementById(id);
      if (!bar) return { rows: records.slice(0, pageSize), startIndex: 0 };
      let view = listPages.get(bar);
      if (!view) {
        view = { page: 1 };
        listPages.set(bar, view);
      }
      const filterValues = (listFilters[id] || []).map(key => document.getElementById(key)?.value);
      const signature = JSON.stringify([scope, ...filterValues]);
      const size = pageSizes.get(bar) || pageSize;
      const last = Math.max(1, Math.ceil(records.length / size));
      const showBar = records.length > pageSize || size !== pageSize;
      if (showBar && !bar.firstElementChild) initPageBar(bar);
      if (signature !== view.signature) {
        view.signature = signature;
        view.page = 1;
      }
      view.redraw = redraw;
      view.last = last;
      view.page = Math.min(view.page, last);
      bar.hidden = !showBar;
      if (showBar) {
        bar.querySelector('[data-page-size]').value = String(size);
        const summary = `صفحة ${view.page} من ${last} (الإجمالي: ${records.length})`;
        if (summary !== view.summary) {
          view.summary = summary;
          bar.querySelector('[data-page-summary]').textContent = summary;
        }
        const select = bar.querySelector('[data-page-select]');
        if (last !== view.lastOptions) {
          view.lastOptions = last;
          select.innerHTML = Array.from({ length: last }, (_, idx) => {
            const page = idx + 1;
            return `<option value="${page}">صفحة ${page}</option>`;
          }).join('');
        }
        select.value = String(view.page);
      }
      const startIndex = (view.page - 1) * size;
      return { rows: records.slice(startIndex, startIndex + size), startIndex };
    }

    function bindLiveListSearch(ids, render) {
      let timer;
      ids.forEach(id => document.getElementById(id)?.addEventListener('input', () => {
        clearTimeout(timer);
        const generation = getAuthGeneration();
        timer = setTimeout(() => {
          if (generation === getAuthGeneration()) render();
        }, 140);
      }));
    }

    function renderPagedMarkup(id, target, records, markup, scope = '') {
      const draw = () => {
        const { rows, startIndex } = getListPage(id, records, draw, scope);
        target.innerHTML = markup(rows, startIndex);
      };
      draw();
      const bar = document.getElementById(id);
      const view = bar ? listPages.get(bar) : null;
      if (view) {
        view.expandForPrint = clone => {
          const copy = clone.id === target.id ? clone : clone.querySelector('#' + target.id);
          if (copy) copy.innerHTML = markup(records, 0);
        };
      }
    }

    function resetAllPages() {
      pageSizes = new WeakMap();
      listPages = new WeakMap();
    }

    return {
      get listPages() { return listPages; },
      getListPage,
      bindLiveListSearch,
      renderPagedMarkup,
      resetAllPages,
    };
  }

  function createPwaInstallManager({ showToast }) {
    const pwaInstallState = {
      deferredPrompt: null,
      isIos: /iphone|ipad|ipod/i.test(navigator.userAgent || ''),
      isSafari: /^((?!chrome|android).)*safari/i.test(navigator.userAgent || ''),
      isStandalone: (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true
    };

    function updatePwaInstallVisibility() {
      const banner = document.getElementById('pwaInstallBanner');
      const headerBtn = document.getElementById('headerPwaInstallBtn');
      const menuBtn = document.getElementById('mobileMenuInstallBtn');
      const menuDiv = document.getElementById('mobileMenuInstallDivider');
      const iosBox = document.getElementById('pwaIosInstructions');
      const actionBtn = document.getElementById('pwaBannerInstallActionBtn');

      const standaloneNow = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
      if (standaloneNow) {
        pwaInstallState.isStandalone = true;
        if (banner) banner.classList.add('hidden');
        if (headerBtn) headerBtn.classList.add('hidden');
        if (menuBtn) menuBtn.classList.add('hidden');
        if (menuDiv) menuDiv.classList.add('hidden');
        return;
      }

      const dismissed = sessionStorage.getItem('tamkeen_manager_pwa_banner_dismissed') === '1';
      const canNativePrompt = !!pwaInstallState.deferredPrompt;
      const isIosSafari = pwaInstallState.isIos;

      if (canNativePrompt) {
        if (headerBtn) headerBtn.classList.remove('hidden');
        if (menuBtn) menuBtn.classList.remove('hidden');
        if (menuDiv) menuDiv.classList.remove('hidden');
        if (iosBox) iosBox.classList.add('hidden');
        if (actionBtn) actionBtn.classList.remove('hidden');
        if (banner) banner.classList.toggle('hidden', dismissed);
      } else if (isIosSafari) {
        if (headerBtn) headerBtn.classList.remove('hidden');
        if (menuBtn) menuBtn.classList.remove('hidden');
        if (menuDiv) menuDiv.classList.remove('hidden');
        if (iosBox) iosBox.classList.remove('hidden');
        if (actionBtn) actionBtn.classList.add('hidden');
        if (banner) banner.classList.toggle('hidden', dismissed);
      } else {
        if (headerBtn) headerBtn.classList.add('hidden');
        if (menuBtn) menuBtn.classList.add('hidden');
        if (menuDiv) menuDiv.classList.add('hidden');
        if (banner) banner.classList.add('hidden');
      }
    }

    async function triggerPwaInstallFlow() {
      if (pwaInstallState.deferredPrompt) {
        try {
          pwaInstallState.deferredPrompt.prompt();
          const choice = await pwaInstallState.deferredPrompt.userChoice;
          if (choice && choice.outcome === 'accepted') {
            pwaInstallState.deferredPrompt = null;
            updatePwaInstallVisibility();
            showToast('جارٍ تثبيت التطبيق على جهازك...');
          }
        } catch (e) {
          console.warn('PWA prompt error:', e);
        }
      } else if (pwaInstallState.isIos) {
        sessionStorage.removeItem('tamkeen_manager_pwa_banner_dismissed');
        updatePwaInstallVisibility();
        const banner = document.getElementById('pwaInstallBanner');
        if (banner) banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    function initPwaInstallListeners() {
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        pwaInstallState.deferredPrompt = e;
        updatePwaInstallVisibility();
      });

      window.addEventListener('appinstalled', () => {
        pwaInstallState.deferredPrompt = null;
        pwaInstallState.isStandalone = true;
        updatePwaInstallVisibility();
        showToast('تم تثبيت تطبيق التمكين المجتمعي بنجاح على جهازك');
      });

      if (window.matchMedia) {
        try {
          window.matchMedia('(display-mode: standalone)').addEventListener('change', updatePwaInstallVisibility);
        } catch (e) {}
      }
    }

    return { updatePwaInstallVisibility, triggerPwaInstallFlow, initPwaInstallListeners };
  }

  function renderThreeDotsBtn(actions) {
    const payload = encodeURIComponent(JSON.stringify(actions));
    return `<button type="button" data-menu-actions="${payload}" title="خيارات" class="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition">
      <svg class="w-4 h-4 pointer-events-none" fill="currentColor" viewBox="0 0 20 20"><path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z"/></svg>
    </button>`;
  }

  function closeGlobalActionMenu() {
    const menu = document.getElementById('globalActionMenu');
    if (menu) menu.classList.add('hidden');
  }

  function openGlobalActionMenu(btnEl, actions) {
    const menu = document.getElementById('globalActionMenu');
    const icons = {
      view: '<svg class="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>',
      edit: '<svg class="w-3.5 h-3.5 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>',
      delete: '<svg class="w-3.5 h-3.5 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>'
    };
    menu.innerHTML = actions.map(a => `
      <button type="button" data-action="${escapeHtml(a.action)}" data-id="${escapeHtml(a.id)}" class="w-full px-3.5 py-2 flex items-center gap-2 font-semibold transition ${a.type === 'delete' ? 'text-rose-700 hover:bg-rose-50' : 'text-slate-700 hover:bg-slate-50'}">
        ${icons[a.type] || ''}
        <span>${escapeHtml(a.label)}</span>
      </button>`).join('');
    menu.classList.remove('hidden');

    const rect = btnEl.getBoundingClientRect();
    const menuW = 176, menuH = menu.offsetHeight || 110;
    let left = rect.left;
    if (left + menuW > window.innerWidth - 8) left = window.innerWidth - menuW - 8;
    if (left < 8) left = 8;
    let top = rect.bottom + 4;
    if (top + menuH > window.innerHeight - 8) top = Math.max(8, rect.top - menuH - 4);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  function initSplitDateDropdowns(root = document) {
    const valDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    const curYear = new Date().getFullYear();
    const pad2 = (n) => String(n).padStart(2, '0');

    root.querySelectorAll('input.split-date-input').forEach(input => {
      if (input.dataset.splitDateInit === '1') return;
      input.dataset.splitDateInit = '1';
      const isRequired = input.hasAttribute('required') || input.dataset.required === 'true' ||
        input.matches('#benDob,#selfRegEditDob,.family-s-dob,.family-m-dob');
      if (isRequired) input.removeAttribute('required');
      const yearMin = parseInt(input.dataset.yearMin || '1920', 10);
      const yearMax = parseInt(input.dataset.yearMax || String(curYear + 2), 10);

      const wrap = document.createElement('div');
      wrap.className = 'split-date-group grid grid-cols-3 gap-1.5';

      const makeSelect = (title, placeholder, optionsHtml) => {
        const sel = document.createElement('select');
        sel.className = 'app-input text-xs num-en px-1.5';
        sel.dataset.selectTitle = title;
        sel.setAttribute('aria-label', title);
        if (isRequired) sel.required = true;
        sel.innerHTML = `<option value="" disabled hidden>${placeholder}</option>${optionsHtml}`;
        return sel;
      };

      const daysHtml = Array.from({ length: 31 }, (_, i) => {
        const v = pad2(i + 1);
        return `<option value="${v}">${v}</option>`;
      }).join('');
      const monthsHtml = Array.from({ length: 12 }, (_, i) => {
        const v = pad2(i + 1);
        return `<option value="${v}">${v}</option>`;
      }).join('');
      const yearsArr = [];
      for (let y = yearMax; y >= yearMin; y--) yearsArr.push(`<option value="${y}">${y}</option>`);

      const daySel = makeSelect('يوم', 'يوم', daysHtml);
      const monthSel = makeSelect('شهر', 'شهر', monthsHtml);
      const yearSel = makeSelect('سنة', 'سنة', yearsArr.join(''));

      wrap.appendChild(daySel);
      wrap.appendChild(monthSel);
      wrap.appendChild(yearSel);
      input.insertAdjacentElement('afterend', wrap);

      const parts = [daySel, monthSel, yearSel];
      const warning = document.createElement('small');
      warning.className = 'date-warning';
      warning.setAttribute('role','status');
      warning.hidden = true;
      wrap.after(warning);
      function validate(showEmpty = false) {
        const partial = parts.some(s => s.value) && parts.some(s => !s.value);
        const invalid = partial || (isRequired && parts.some(s => !s.value));
        const message = 'أكمل اليوم والشهر والسنة';
        warning.hidden = !invalid || (!partial && !showEmpty);
        warning.textContent = warning.hidden ? '' : message;
        wrap.classList.toggle('date-incomplete', !warning.hidden);
        for (const part of parts) {
          part.setCustomValidity(invalid && !part.value ? message : '');
          part.setAttribute('aria-invalid', String(!warning.hidden && !part.value));
        }
      }
      wrap.addEventListener('invalid', () => validate(true), true);
      const syncDropdownsFromIso = (iso) => {
        const raw = toEnDigits(String(iso || '')).trim();
        const m = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (m) {
          const y = m[1], mo = pad2(parseInt(m[2], 10)), d = pad2(parseInt(m[3], 10));
          if (!yearSel.querySelector(`option[value="${y}"]`)) {
            const opt = document.createElement('option');
            opt.value = y; opt.textContent = y;
            yearSel.appendChild(opt);
          }
          yearSel.value = y;
          monthSel.value = mo;
          daySel.value = d;
        } else {
          yearSel.value = '';
          monthSel.value = '';
          daySel.value = '';
        }
        validate();
      };

      const syncIsoFromDropdowns = () => {
        const y = yearSel.value, m = monthSel.value;
        let d = daySel.value;
        if (y && m && d) {
          const maxD = new Date(parseInt(y, 10), parseInt(m, 10), 0).getDate();
          if (parseInt(d, 10) > maxD) {
            d = pad2(maxD);
            daySel.value = d;
          }
          valDesc.set.call(input, `${y}-${m}-${d}`);
        } else {
          valDesc.set.call(input, '');
        }
        validate(true);
        input.dispatchEvent(new Event('change', { bubbles: true }));
      };

      parts.forEach(sel => sel.addEventListener('change', syncIsoFromDropdowns));

      Object.defineProperty(input, 'value', {
        configurable: true,
        get() { return valDesc.get.call(this); },
        set(v) {
          const next = v == null ? '' : String(v);
          valDesc.set.call(this, next);
          syncDropdownsFromIso(next);
        }
      });

      syncDropdownsFromIso(valDesc.get.call(input));
    });
  }

  function getResponsiveViewMode() {
    return window.innerWidth < 768 ? 'cards' : 'table';
  }

  function setToolDrawerExpanded(button, drawer, expanded) {
    drawer.classList.toggle('hidden', !expanded);
    button.setAttribute('aria-controls', drawer.id);
    button.setAttribute('aria-expanded', String(expanded));
    button.querySelector('.drawer-chevron')?.classList.toggle('rotate-180', expanded);
  }

  function resetToolDrawers(root, isMobile) {
    root.querySelectorAll('[data-toggle-drawer]').forEach(button => {
      const desktopDrawer = document.getElementById(button.dataset.toggleDrawer);
      const mobileDrawer = button.dataset.mobileFilterTarget && document.getElementById(button.dataset.mobileFilterTarget);
      if (mobileDrawer) {
        (isMobile ? desktopDrawer : mobileDrawer).classList.remove('hidden');
      }
      const drawer = isMobile && mobileDrawer ? mobileDrawer : desktopDrawer;
      if (drawer) setToolDrawerExpanded(button, drawer, !isMobile);
    });
  }

  return {
    initTamkeenPWA,
    initTamkeenTheme,
    ensureXlsxLoaded,
    ensureQrCodeLoaded,
    toEnDigits,
    cleanDigits,
    isValidNationalID,
    isValidPhone,
    normalizePersonHealth,
    normalizeSpouses,
    normalizeFamilyMembers,
    computeFamilyCount,
    extractAllRecordNationalIds,
    normAr,
    escapeHtml,
    todayISO,
    formatIsoDate,
    nowDateTimeEn,
    calculateAge,
    hashPassword,
    normalizeCampaigns,
    normalizeChildrenArr,
    triggerDownload,
    buildPrintDocumentHtml,
    openPrintWindow,
    createPaginationManager,
    createPwaInstallManager,
    renderThreeDotsBtn,
    closeGlobalActionMenu,
    openGlobalActionMenu,
    initSplitDateDropdowns,
    getResponsiveViewMode,
    setToolDrawerExpanded,
    resetToolDrawers,
  };
})();
