  (function () {
    'use strict';

    // PWA setup
    function initTamkeenPWA() {
      if (!('serviceWorker' in navigator)) return;
      navigator.serviceWorker.register('./sw.js').catch(error => {
        console.warn('Unable to register the Tamkeen service worker:', error);
      });
    }

    // Theme setup
    function initTamkeenTheme() {
      const THEME_KEY = 'tamkeen_color_theme_v1';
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

    async function initializeManager({
      admin: createTamkeenAdmin,
      operations: createTamkeenOperations,
      registrants: createTamkeenRegistrants
    }) {
      initTamkeenPWA();
      initTamkeenTheme();

      const STORAGE_KEYS = {
        BENEFICIARIES: 'charity_beneficiaries_v3',
        AID: 'charity_aid_records_v3',
        WORKSHOPS: 'charity_workshops_v3',
        ROLE: 'charity_user_role_v3',
        AID_TEMPLATES: 'charity_aid_templates_v3',
        TRAINERS: 'charity_trainers_v3',
        NEEDY: 'charity_needy_v3',
        LOOKUPS: 'charity_lookups_v3'
      };

      const QATAR_TAB_THEME = {
        headerBorder: 'border-t-rose-900',
        iconBg: 'bg-rose-50 text-rose-900 border-rose-200/80',
        desktopActive: 'border-rose-900 text-rose-900',
        mobileText: 'text-rose-900'
      };
      const TAB_THEMES = {
        dashboard: QATAR_TAB_THEME, beneficiaries: QATAR_TAB_THEME, aid: QATAR_TAB_THEME,
        needy: QATAR_TAB_THEME, donors: QATAR_TAB_THEME, workshops: QATAR_TAB_THEME,
        addons: QATAR_TAB_THEME, sync: QATAR_TAB_THEME, approvals: QATAR_TAB_THEME,
        'self-registrations': QATAR_TAB_THEME,
        records: QATAR_TAB_THEME, 'my-requests': QATAR_TAB_THEME,
        users: QATAR_TAB_THEME, backup: QATAR_TAB_THEME
      };

      const STANDARD_EDUS = ['بكالوريوس', 'دبلوم', 'ثانوي', 'أساسي/إعدادي', 'ابتدائي', 'أمي', 'دراسات عليا'];
      const STANDARD_HEALTHS = ['سليم', 'مرض مزمن', 'إعاقة حركية', 'إعاقة بصرية/سمعية', 'احتياج رعاية خاصة'];

      const DEFAULT_LOOKUPS = {
        health: ['سليم', 'مرض مزمن', 'إعاقة حركية', 'إعاقة بصرية/سمعية', 'احتياج رعاية خاصة'],
        education: ['أمي', 'ابتدائي', 'أساسي/إعدادي', 'ثانوي', 'دبلوم', 'بكالوريوس', 'دراسات عليا'],
        aidType: ['عينية', 'مادية', 'طرد غذائي', 'كفالة يتيم', 'دواء وعلاج', 'كسوة'],
        marital: ['متزوج', 'أرمل', 'مطلق', 'أعزب', 'مهجور'],
        difficulty: ['شديدة الصعوبة', 'متوسطة الصعوبة', 'بسيطة / متابعة'],
        location: ['قاعة الجمعية الرئيسي', 'مختبر الحاسوب - قاعة الجمعية', 'المركز المجتمعي']
      };
      const state = {
        beneficiaries: [],
        aidRecords: [],
        pendingRequests: [],
        bellMessages: new Map(),
        selfRegistrations: [],
        selfRegViewMode: 'table',
        auditLogs: [],
        usersList: [],
        managerWorkspaces: [],
        campaignLinks: [],
        currentUser: null,
        syncQueueCount: 0,
        isSyncing: false,
        workshops: [],
        aidTemplates: [],
        trainers: [],
        needyFamilies: [],
        donors: [],
        donorsViewMode: 'table',
        viewingDonorId: null,
        needyViewMode: 'table',
        needyPendingSendIds: [],
        customLookups: JSON.parse(JSON.stringify(DEFAULT_LOOKUPS)),
        addonsSubTab: 'aid',
        role: null,
        currentTab: 'dashboard',
        recordsSection: 'admin-actions',
        benViewMode: 'table',
        aidViewMode: 'table',
        workshopViewMode: 'table',
        reportViewMode: 'table',
        activeReportCard: 'all',
        selectedBeneficiaryIds: new Set(),
        selectedNeedyIds: new Set(),
        displayedBeneficiaries: [],
        filteredReportResults: [],
        viewingProfileId: null,
        viewingAidId: null,
        viewingWorkshopId: null,
        pendingConfirmAction: null,
        pendingExportAction: null,
        bulkImportMode: 'aid_sheet',
        parsedBulkRows: [],
        excelMappingContext: null,
        wsSelectedIds: new Set(),
        aidSelectedIds: new Set(),
        pickerTarget: 'workshop',
        pickerTempSet: new Set(),
        pickerInitialSelected: new Set(),
        toastTimer: null
      };

      const LIST_PAGE_SIZE = 12;
      let listPages = new WeakMap();
      const listFilters = {
        benPaginationBar: ['beneficiarySearchInput', 'benFilterCampaign', 'benFilterHealth', 'benFilterEdu',
          'benFilterCreatedBy', 'benFilterFamilyMin', 'benFilterFamilyMax', 'beneficiariesUserFilter'],
        selfRegPaginationBar: ['selfRegSearchInput'],
        aidPaginationBar: ['aidSearchInput', 'aidTypeFilter', 'aidSourceFilter', 'aidUserFilter'],
        workshopPaginationBar: ['wsSearchInput', 'workshopsUserFilter'],
        needyPaginationBar: ['needySearchInput', 'needyDifficultyFilter', 'needyUserFilter'],
        donorPaginationBar: ['donorSearchInput', 'donorTypeFilter', 'donorsUserFilter'],
        approvalsPaginationBar: ['approvalsStatusFilter'],
        myRequestsPaginationBar: ['myReqStatusFilter'],
        adminActionsPaginationBar: ['adminActionsTimeFilter', 'adminActionsSearchInput'],
        auditPaginationBar: ['auditSearchInput', 'auditActionFilter'],
        repPaginationBar: ['repDateFrom', 'repDateTo', 'repFilterService', 'repDonorFilter', 'repFamilyMin',
          'repFamilyMax', 'repCustomQuery', 'repFilterPresetTime', 'repFilterPresetEduHealth'],
        selfRegPickerPaginationBar: ['selfRegPickerSearchInput'],
        pickerPaginationBar: ['pickerSearchInput']
      };

      function visiblePageNumbers(page, last) {
        const candidates = new Set([1, page - 1, page, page + 1, last]);
        if (page <= 3) { candidates.add(2); candidates.add(3); }
        if (page >= last - 2) { candidates.add(last - 2); candidates.add(last - 1); }
        const result = [];
        for (const number of [...candidates].filter(n => n >= 1 && n <= last).sort((a, b) => a - b)) {
          const previous = result.at(-1);
          if (number - previous === 2) result.push(previous + 1);
          else if (number - previous > 2) result.push(null);
          result.push(number);
        }
        return result;
      }

      function initPageBar(bar) {
        bar.innerHTML = `
          <span data-page-summary aria-live="polite" aria-atomic="true"></span>
          <div class="pagination-controls">
            <button type="button" data-page-step="-1" aria-label="الصفحة السابقة">السابق</button>
            <div class="pagination-numbers" data-page-numbers></div>
            <button type="button" data-page-step="1" aria-label="الصفحة التالية">التالي</button>
          </div>
          <div class="pagination-jump">
            <input type="number" min="1" step="1" inputmode="numeric" placeholder="رقم الصفحة" aria-label="رقم الصفحة" required>
            <button type="button" data-page-go>انتقال</button>
          </div>`;
        const jump = bar.querySelector('input');
        const go = (page, restorePageFocus = false) => {
          const view = listPages.get(bar);
          if (!view || !Number.isInteger(page) || page < 1 || page > view.last || page === view.page) return;
          view.page = page;
          view.redraw();
          if (restorePageFocus) bar.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
        };
        const jumpToPage = () => {
          if (!jump.reportValidity()) return;
          go(jump.valueAsNumber);
          jump.value = '';
        };
        bar.addEventListener('click', event => {
          const button = event.target.closest('button');
          if (!button || button.disabled) return;
          event.stopPropagation();
          if (button.hasAttribute('data-page-go')) jumpToPage();
          else if (button.dataset.pageNumber) go(Number(button.dataset.pageNumber), true);
          else go(listPages.get(bar).page + Number(button.dataset.pageStep), true);
        });
        jump.addEventListener('keydown', event => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            jumpToPage();
          }
        });
      }

      function getListPage(id, records, redraw, scope = '') {
        const bar = document.getElementById(id);
        if (!bar) return { rows: records.slice(0, LIST_PAGE_SIZE), startIndex: 0 };
        let view = listPages.get(bar);
        if (!view) {
          view = { page: 1 };
          listPages.set(bar, view);
        }
        const filterValues = (listFilters[id] || []).map(key => document.getElementById(key)?.value);
        const signature = JSON.stringify([scope, ...filterValues]);
        const last = Math.max(1, Math.ceil(records.length / LIST_PAGE_SIZE));
        if (last > 1 && !bar.firstElementChild) initPageBar(bar);
        const input = bar.querySelector('input');
        if (signature !== view.signature) {
          view.signature = signature;
          view.page = 1;
          if (input) input.value = '';
        }
        view.redraw = redraw;
        view.last = last;
        view.page = Math.min(view.page, last);
        bar.hidden = last === 1;
        if (last > 1) {
          const summary = `صفحة ${view.page} من ${last} (الإجمالي: ${records.length})`;
          if (summary !== view.summary) {
            view.summary = summary;
            input.max = String(last);
            bar.querySelector('[data-page-summary]').textContent = summary;
            bar.querySelector('[data-page-step="-1"]').disabled = view.page === 1;
            bar.querySelector('[data-page-step="1"]').disabled = view.page === last;
            bar.querySelector('[data-page-numbers]').innerHTML = visiblePageNumbers(view.page, last).map(number =>
              number === null ? '<span aria-hidden="true">…</span>' :
                `<button type="button" data-page-number="${number}" aria-label="صفحة ${number}" ${number === view.page ? 'aria-current="page"' : ''}>${number}</button>`
            ).join('');
          }
        }
        const startIndex = (view.page - 1) * LIST_PAGE_SIZE;
        return { rows: records.slice(startIndex, startIndex + LIST_PAGE_SIZE), startIndex };
      }

      function bindLiveListSearch(ids, render) {
        let timer;
        ids.forEach(id => document.getElementById(id)?.addEventListener('input', () => {
          clearTimeout(timer);
          const generation = authGeneration;
          timer = setTimeout(() => {
            if (generation === authGeneration) render();
          }, 140);
        }));
      }

      function renderPagedMarkup(id, target, records, markup, scope = '') {
        const draw = () => {
          const { rows, startIndex } = getListPage(id, records, draw, scope);
          target.innerHTML = markup(rows, startIndex);
        };
        draw();
        const view = listPages.get(document.getElementById(id));
        view.expandForPrint = clone => {
          const copy = clone.id === target.id ? clone : clone.querySelector('#' + target.id);
          if (copy) copy.innerHTML = markup(records, 0);
        };
      }

      // ---------- Smart PWA Install Prompt Manager ----------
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

        const dismissed = sessionStorage.getItem('tamkeen_pwa_banner_dismissed') === '1';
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
          sessionStorage.removeItem('tamkeen_pwa_banner_dismissed');
          updatePwaInstallVisibility();
          const banner = document.getElementById('pwaInstallBanner');
          if (banner) banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }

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

      // ---------- Utilities (Enforcing English Digits Everywhere) ----------
      function toEnDigits(str) {
        if (str === null || str === undefined) return '';
        return String(str)
          .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
          .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);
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
        return toEnDigits(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
      }

      function todayISO() { return new Date().toISOString().split('T')[0]; }

      function formatIsoDate(value) {
        const parts = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?=$|[T\s])/.exec(toEnDigits(value).trim());
        return parts ? `${parts[1]}-${parts[2].padStart(2, '0')}-${parts[3].padStart(2, '0')}` : '';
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

      function showToast(msg, isSuccess = true) {
        const toast = document.getElementById('toast');
        document.getElementById('toastMsg').textContent = isSuccess ? toEnDigits(msg) : msg;
        document.getElementById('toastIcon').textContent = isSuccess ? '✓' : '✕';
        document.getElementById('toastIcon').className = isSuccess ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold';
        toast.className = `fixed top-4 left-1/2 -translate-x-1/2 z-[10001] bg-white border border-slate-200 border-t-4 text-xs px-4 py-2.5 rounded-2xl shadow-xl transition duration-300 flex items-center gap-2 ${isSuccess ? 'border-t-emerald-600 text-slate-900' : 'border-t-rose-600 text-rose-800'}`;
        if (state.toastTimer) clearTimeout(state.toastTimer);
        state.toastTimer = setTimeout(() => toast.classList.add('hidden'), 3800);
      }

      // ---------- Safe Storage ----------
      const LS_PREFIX = 'tamkeen_offline_v1_';

      function lsSetSafe(key, value) {
        try {
          localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
          return true;
        } catch (e) {
          return false;
        }
      }

      function lsGetSafe(key) {
        try {
          const raw = localStorage.getItem(LS_PREFIX + key);
          return raw ? JSON.parse(raw) : null;
        } catch (e) {
          return null;
        }
      }

      function updateSyncIndicatorUI() {
        const loginNet = document.getElementById('loginNetBadge');
        if (loginNet) loginNet.textContent = navigator.onLine ? 'مزامنة سحابية عند توفر الاتصال' : 'بدون إنترنت - حفظ محلي';
        refreshCloudStatus();
      }

      function nowDateTimeEn(d = new Date()) {
        const p = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
      }

      async function hashPassword(plain) {
        const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(plain));
        return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      }

      const IDB_NAME = 'TamkeenCommunityOfflineDB_v1';
      const IDB_VERSION = 2;
      let idbInstance = null;

      function openOfflineDB() {
        if (idbInstance) return Promise.resolve(idbInstance);
        return new Promise((resolve, reject) => {
          try {
            const req = indexedDB.open(IDB_NAME, IDB_VERSION);
            req.onupgradeneeded = (e) => {
              const db = e.target.result;
              if (!db.objectStoreNames.contains('app_data')) db.createObjectStore('app_data', { keyPath: 'key' });
              if (!db.objectStoreNames.contains('auth_session')) db.createObjectStore('auth_session', { keyPath: 'key' });
              if (!db.objectStoreNames.contains('sync_queue')) db.createObjectStore('sync_queue', { keyPath: 'id' });
            };
            req.onsuccess = (e) => { idbInstance = e.target.result; resolve(idbInstance); };
            req.onerror = (e) => reject(e.target.error);
          } catch (err) {
            reject(err);
          }
        });
      }

      async function idbGet(storeName, key, { mirror = true } = {}) {
        const fallback = () => mirror ? lsGetSafe(storeName + '_' + key) : null;
        try {
          const db = await openOfflineDB();
          return await new Promise((resolve) => {
            const tx = db.transaction(storeName, 'readonly');
            const req = tx.objectStore(storeName).get(key);
            req.onsuccess = () => resolve(req.result ? req.result.value : fallback());
            req.onerror = () => resolve(fallback());
          });
        } catch (e) {
          return fallback();
        }
      }

      async function idbSet(storeName, key, value, { mirror = true } = {}) {
        if (mirror) lsSetSafe(storeName + '_' + key, value);
        try {
          const db = await openOfflineDB();
          return await new Promise((resolve) => {
            const tx = db.transaction(storeName, 'readwrite');
            tx.objectStore(storeName).put({ key, value });
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
            tx.onabort = () => resolve(false);
          });
        } catch (e) {
          return false;
        }
      }

      async function idbQueueAll() {
        const db = await openOfflineDB();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('sync_queue', 'readonly');
          const req = tx.objectStore('sync_queue').getAll();
          req.onsuccess = () => resolve((req.result || []).sort((a, b) => (a.queuedAt || 0) - (b.queuedAt || 0)));
          req.onerror = () => reject(req.error);
        });
      }

      let syncQueueRevision = 0;

      async function idbEnqueue(table, operation, pk, pkValue, record = null, managerId = null) {
        const db = await openOfflineDB();
        const value = String(pkValue ?? '');
        const workspace = table === 'beneficiaries' ? managerId || cloudPick(record, 'managerId', 'manager_id') || getActiveManagerId()
          : table === 'needy_families' && operation === 'delete' ? managerId : null;
        const id = `${table}::${pk}::${workspace ? JSON.stringify([workspace, value]) : value}`;
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('sync_queue', 'readwrite');
          const store = tx.objectStore('sync_queue');
          const get = store.get(id);
          get.onsuccess = () => {
            if (operation === 'seed' && get.result) return;
            const pendingHash = table === 'app_users' && operation === 'upsert' &&
              cloudPick(get.result?.record, 'passwordHash', 'password_hash');
            if (pendingHash && !cloudPick(record, 'passwordHash', 'password_hash')) {
              record = { ...record, passwordHash: pendingHash };
            }
            store.put({ id, table, operation, pk, pkValue, record, managerId: workspace, queuedAt: Date.now(),
              revision: String(performance.timeOrigin) + ':' + (++syncQueueRevision) });
          };
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error || new Error('تعذر حفظ المزامنة المعلقة'));
          tx.onabort = () => reject(tx.error || new Error('أُلغيت إضافة المزامنة'));
        });
      }

      async function idbDequeue(item) {
        const db = await openOfflineDB();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('sync_queue', 'readwrite');
          const store = tx.objectStore('sync_queue');
          const get = store.get(item.id);
          get.onsuccess = () => {
            if (get.result?.queuedAt === item.queuedAt && get.result?.revision === item.revision) store.delete(item.id);
          };
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
      }

      const AUDIT_LOG_LIMIT = 500;
      const SESSION_STORAGE_KEY = 'tamkeen_manager_session';
      const AUTH_SESSION_KEY = 'browser_session';
      let currentSessionToken = null;
      let defaultPasswordHash;
      let pendingPasswordChange = null;
      let authGeneration = 0;

      function capAuditLogs() {
        if (state.auditLogs.length <= AUDIT_LOG_LIMIT) return;
        state.auditLogs.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
        state.auditLogs.length = AUDIT_LOG_LIMIT;
      }

      function redactOtherPasswordHashes() {
        if (!state.currentUser || isSuperAdmin()) return;
        for (const user of state.usersList) {
          if (user.id === state.currentUser.id) continue;
          user.passwordHash = '';
          delete user.password_hash;
        }
      }

      let stateSaveTimer;
      let stateSavePending = false;
      let queueChangesOnSave = false;
      let stateSaveRunning = Promise.resolve();
      let localEditRevision = 0;
      let stateSaveVersion = 0;
      const STATE_SAVE_VERSION_KEY = 'stateSaveVersion';
      const BULK_STATE_FALLBACK_KEY = 'app_data_bulkStateFallback';
      const BULK_STATE_FALLBACK_VERSION_KEY = 'app_data_bulkStateFallbackVersion';
      const MIRRORED_STATE_KEYS = new Set(['usersList', 'customLookups', 'managerWorkspaces', 'campaignLinks']);
      const STATE_DATA_KEYS = ['beneficiaries', 'aidRecords', 'workshops', 'aidTemplates', 'trainers', 'needyFamilies', 'donors', 'customLookups', 'pendingRequests', 'selfRegistrations', 'auditLogs', 'usersList', 'managerWorkspaces', 'campaignLinks'];

      async function writeAppDataSnapshot(items, version) {
        const db = await openOfflineDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction('app_data', 'readwrite');
          const store = tx.objectStore('app_data');
          items.forEach(([key, value]) => store.put({ key, value }));
          store.put({ key: STATE_SAVE_VERSION_KEY, value: version });
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error);
        });
      }

      function saveStateToIndexedDB({ queueChanges = false } = {}) {
        stateSavePending = true;
        queueChangesOnSave ||= queueChanges;
        clearTimeout(stateSaveTimer);
        stateSaveTimer = setTimeout(flushPendingStateSave, 350);
      }

      function flushPendingStateSave() {
        if (!stateSavePending) return stateSaveRunning;
        clearTimeout(stateSaveTimer);
        stateSavePending = false;
        const baseline = queueChangesOnSave ? cloudStateBaseline : null;
        queueChangesOnSave = false;
        const generation = authGeneration;
        capAuditLogs();
        redactOtherPasswordHashes();
        const items = structuredClone(STATE_DATA_KEYS.map(key => [key, state[key]]));
        const cloudSnapshot = baseline ? cloudStateRows(Object.fromEntries(items)) : null;
        const version = stateSaveVersion = Math.max(Date.now(), stateSaveVersion + 1);
        stateSaveRunning = stateSaveRunning.then(async () => {
          try {
            await writeAppDataSnapshot(items, version);
            for (const [key, value] of items) {
              if (MIRRORED_STATE_KEYS.has(key)) lsSetSafe('app_data_' + key, value);
            }
            lsSetSafe('app_data_' + STATE_SAVE_VERSION_KEY, version);
          } catch (error) {
            console.warn('Unable to save state to IndexedDB:', error);
          }
          if (generation === authGeneration) await rememberBellMessages(state.pendingRequests);
          if (cloudSnapshot) await queueStateDiff(cloudSnapshot, generation, baseline);
        }).catch(error => console.warn('Unable to finish saving local state:', error));
        return stateSaveRunning;
      }

      async function loadStateFromIndexedDB() {
        const mirrorVersion = Number(lsGetSafe('app_data_' + STATE_SAVE_VERSION_KEY)) || 0;
        const databaseVersion = Number(await idbGet('app_data', STATE_SAVE_VERSION_KEY, { mirror: false })) || 0;
        const legacyKeys = new Set();
        try {
          const storedKeys = new Set(Object.keys(localStorage));
          for (const key of STATE_DATA_KEYS) {
            if (!MIRRORED_STATE_KEYS.has(key) && storedKeys.has(LS_PREFIX + 'app_data_' + key)) legacyKeys.add(key);
          }
        } catch { /* IndexedDB can still load without access to localStorage. */ }
        const fallbackVersion = lsGetSafe(BULK_STATE_FALLBACK_VERSION_KEY);
        const bulkFallback = fallbackVersion > databaseVersion ? lsGetSafe(BULK_STATE_FALLBACK_KEY) : null;
        const recoverLegacyMirror = legacyKeys.size > 0 && fallbackVersion === null && mirrorVersion > databaseVersion;
        stateSaveVersion = Math.max(mirrorVersion, databaseVersion, Number(fallbackVersion) || 0);
        const localRequests = legacyKeys.has('pendingRequests') ? lsGetSafe('app_data_pendingRequests') : null;
        const vals = await Promise.all([...STATE_DATA_KEYS, BELL_MESSAGES_KEY].map(async key => {
          if (key === 'usersList' || key === BELL_MESSAGES_KEY) return idbGet('app_data', key);
          if (bulkFallback?.version === fallbackVersion && bulkFallback.data) {
            if (Object.hasOwn(bulkFallback.data, key)) return bulkFallback.data[key];
            if (MIRRORED_STATE_KEYS.has(key)) return lsGetSafe('app_data_' + key) ?? idbGet('app_data', key);
          }
          const mirror = MIRRORED_STATE_KEYS.has(key);
          const legacyValue = () => key === 'pendingRequests' ? localRequests : lsGetSafe('app_data_' + key);
          if (recoverLegacyMirror && (mirror || legacyKeys.has(key))) {
            const value = legacyValue();
            if (value !== null) return value;
          }
          const value = await idbGet('app_data', key, { mirror });
          return value === null && legacyKeys.has(key) ? legacyValue() : value;
        }));
        if (legacyKeys.size || fallbackVersion !== null) {
          try {
            // Import old browser copies once and clean them up only after IndexedDB commits.
            const items = STATE_DATA_KEYS.map((key, index) => [key, vals[index]])
              .filter(([key, value]) => key !== 'usersList' && value !== null);
            await writeAppDataSnapshot(items, stateSaveVersion);
            for (const key of legacyKeys) localStorage.removeItem(LS_PREFIX + 'app_data_' + key);
            localStorage.removeItem(LS_PREFIX + BULK_STATE_FALLBACK_KEY);
            localStorage.removeItem(LS_PREFIX + BULK_STATE_FALLBACK_VERSION_KEY);
          } catch (error) {
            console.warn('Unable to migrate the legacy local cache to IndexedDB:', error);
          }
        }
        const [ben, aid, ws, tpl, trn, needy, dnr, lkp, reqs, selfRegs, logs, usrs, mgrWs, campLinks, bellMessages] = vals;
        state.beneficiaries = Array.isArray(ben) ? ben : [];
        state.aidRecords = Array.isArray(aid) ? aid : [];
        state.workshops = Array.isArray(ws) ? ws : [];
        state.aidTemplates = Array.isArray(tpl) ? tpl : [];
        state.trainers = Array.isArray(trn) ? trn : [];
        state.needyFamilies = Array.isArray(needy) ? needy : [];
        state.donors = Array.isArray(dnr) ? dnr : [];
        state.customLookups = lkp && typeof lkp === 'object' ? lkp : JSON.parse(JSON.stringify(DEFAULT_LOOKUPS));
        state.pendingRequests = Array.isArray(reqs) ? reqs : [];
        mergeBellMessageRows(state.bellMessages, bellMessages);
        mergeBellMessageRows(state.bellMessages, lsGetSafe('app_data_' + BELL_MESSAGES_KEY));
        await rememberBellMessages(Array.isArray(localRequests) ? state.pendingRequests.concat(localRequests) : state.pendingRequests);
        state.selfRegistrations = Array.isArray(selfRegs) ? selfRegs : [];
        state.auditLogs = Array.isArray(logs) ? logs : [];
        capAuditLogs();
        defaultPasswordHash = await hashPassword('123456');
        state.usersList = Array.isArray(usrs) ? usrs : [];
        state.managerWorkspaces = Array.isArray(mgrWs) ? mgrWs : [];
        state.campaignLinks = Array.isArray(campLinks) ? campLinks : [];

        if (usrs === null && vals.every(value => value === null)) {
          state.usersList = [
            {
              id: 'USR-ADMIN-1',
              username: 'admin',
              passwordHash: defaultPasswordHash,
              localOnly: true,
              fullName: 'المشرف العام',
              role: 'admin',
              managerId: 'main',
              regionName: 'الإدارة العامة',
              maxStaff: 100,
              isActive: true,
              createdAt: nowDateTimeEn()
            }
          ];
          await idbSet('app_data', 'usersList', state.usersList);
        }
        state.usersList.forEach(u => {
          if (!u.managerId) u.managerId = 'main';
        });
        if (!state.managerWorkspaces.some(w => w.managerId === 'main')) {
          state.managerWorkspaces.push({
            managerId: 'main',
            regionName: 'الإدارة العامة',
            maxStaff: 100,
            campaignTitle: '',
            campaignMode: 'full',
            isActive: true,
            updatedAt: nowDateTimeEn()
          });
        }
      }

      function persistAll() {
        stampWorkspaceManagerId();
        localEditRevision += 1;
        saveStateToIndexedDB({ queueChanges: cloudSyncInitialized || cloudStateBaseline !== null });
        return true;
      }

      function recordAuditLog(actionType, entityType, entityId, summary) {
        const actor = state.currentUser || { id: 'system', fullName: 'النظام', role: state.role };
        const entry = {
          id: 'AUD-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
          actionType,
          entityType,
          entityId: String(entityId || ''),
          summary: toEnDigits(summary),
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role === 'admin' ? 'مدير النظام' : 'موظف',
          createdAt: nowDateTimeEn()
        };
        state.auditLogs.unshift(entry);
        capAuditLogs();
        persistAll();
      }

      const SUPABASE_URL = 'https://gpkxanlxqzeczqfsjuee.supabase.co';
      const SUPABASE_ANON_KEY = 'sb_publishable_XBPTuhX4qA_o2GcC16S06g_jKZqF0EJ';
      function normalizeCampaigns(val) {
        if (!val) return [];
        let arr = [];
        if (Array.isArray(val)) arr = val;
        else if (typeof val === 'string') {
          const s = val.trim();
          if (!s) return [];
          if (s.startsWith('[')) {
            try { const p = JSON.parse(s); if (Array.isArray(p)) arr = p; else arr = [s]; } catch (e) { arr = [s]; }
          } else {
            arr = [s];
          }
        }
        const seen = new Set();
        const out = [];
        arr.forEach(item => {
          const c = String(item || '').trim();
          if (c && !seen.has(c)) { seen.add(c); out.push(c); }
        });
        return out;
      }
      function normalizeChildrenArr(val) {
        if (!val) return [];
        let arr = val;
        if (typeof val === 'string') { try { arr = JSON.parse(val); } catch (e) { arr = []; } }
        return Array.isArray(arr) ? arr : [];
      }
      const campaignEditor = { userId: null, managerId: null, dirty: false, busy: false };
      let announcementRevision = 0;

      function getActiveManagerId() {
        return (state.currentUser && state.currentUser.managerId) ? String(state.currentUser.managerId) : 'main';
      }
      function isSuperAdmin() {
        return !!(state.currentUser && state.currentUser.role === 'admin' && getActiveManagerId() === 'main');
      }
      function getManagerDisplayName(managerId) {
        const id = String(managerId || 'main');
        if (id === 'main') return 'الإدارة العامة';
        const user = state.usersList.find(account => String(account.id) === id)
          || state.usersList.find(account => account.role !== 'employee' && String(account.managerId) === id);
        return user?.fullName || user?.name || user?.username ||
          state.managerWorkspaces.find(workspace => String(workspace.managerId) === id)?.regionName || id;
      }

      function renderManagerBadge(managerId) {
        if (!isSuperAdmin()) return '';
        return `<span class="super-admin-only inline-block rounded-full border border-sky-300 text-sky-700 px-2 py-0.5 text-xs font-semibold">المستخدم: <bdi>${escapeHtml(getManagerDisplayName(managerId))}</bdi></span>`;
      }

      function getManagerFilterValue(id) {
        if (!isSuperAdmin()) return '';
        const select = document.getElementById(id);
        const users = new Map([['main', getManagerDisplayName('main')]]);
        for (const user of state.usersList) {
          if (user.isActive === false) continue;
          // Employees share their manager's workspace. Their own account ID is a distinct owner key.
          const ownerId = user.role === 'employee' ? user.id : user.managerId || user.id;
          if (ownerId && !users.has(String(ownerId))) {
            users.set(String(ownerId), user.fullName || user.name || user.username || String(ownerId));
          }
        }
        const options = [['', 'كل المستخدمين'], ...users];
        const selected = select.value;
        if (select.options.length !== options.length || options.some(([value, label], index) =>
          select.options[index].value !== value || select.options[index].text !== label)) {
          select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
          select.value = users.has(selected) ? selected : '';
        }
        select.hidden = false;
        return select.value;
      }

      function clearManagerFilters() {
        document.querySelectorAll('[data-manager-filter]').forEach(select => {
          select.hidden = true;
          select.options.length = 1;
          select.value = '';
        });
      }

      function isRegionalManager() {
        return !!(state.currentUser && state.currentUser.role === 'regional_manager');
      }
      function canManageCitizenRequests() {
        return state.currentUser?.role === 'admin' || isRegionalManager();
      }
      function stampWorkspaceManagerId() {
        const mgrId = getActiveManagerId();
        ['beneficiaries', 'aidRecords', 'workshops', 'needyFamilies', 'donors', 'aidTemplates', 'trainers', 'pendingRequests', 'auditLogs', 'campaignLinks'].forEach(key => {
          (state[key] || []).forEach(item => {
            if (item && typeof item === 'object' && !item.managerId) item.managerId = mgrId;
          });
        });
      }

      const MANAGER_SCOPED_TABLES = new Set(['app_users', 'beneficiaries', 'aid_records', 'workshops', 'needy_families', 'donors', 'aid_templates', 'trainers', 'pending_requests', 'self_registrations', 'audit_logs', 'manager_workspaces', 'campaign_links']);
      const SUPABASE_TABLES = ['manager_workspaces', 'campaign_links', 'app_users', 'beneficiaries', 'aid_records', 'workshops', 'needy_families', 'donors', 'aid_templates', 'trainers', 'app_settings', 'pending_requests', 'self_registrations', 'audit_logs'];
      const CLOUD_TABLES = {
        manager_workspaces: { stateKey: 'managerWorkspaces', pk: 'manager_id', columns: '*' },
        campaign_links: { stateKey: 'campaignLinks', pk: 'id', columns: 'id,manager_id,topic_title,description,external_link,is_active,created_at' },
        app_users: { stateKey: 'usersList', pk: 'id', columns: '*' },
        beneficiaries: { stateKey: 'beneficiaries', pk: 'national_id', columns: '*' },
        aid_records: { stateKey: 'aidRecords', pk: 'id', columns: 'id,national_id,beneficiary_name,beneficiary_phone,type,date,aid_name,template_id,description,amount,staff,donor_id,notes,source_type,manager_id' },
        workshops: { stateKey: 'workshops', pk: 'id', columns: 'id,title,trainer,date,location,donor_id,attendee_count,attendee_ids,manager_id' },
        needy_families: { stateKey: 'needyFamilies', pk: 'national_id', columns: 'national_id,difficulty_level,added_date,manager_id' },
        donors: { stateKey: 'donors', pk: 'id', columns: 'id,name,type,phone,address,notes,manager_id' },
        aid_templates: { stateKey: 'aidTemplates', pk: 'id', columns: 'id,name,date,type,amount,notes,manager_id' },
        trainers: { stateKey: 'trainers', pk: 'id', columns: 'id,name,specialty,phone,notes,manager_id' },
        pending_requests: { stateKey: 'pendingRequests', pk: 'id', columns: 'id,request_type,national_id,old_data,new_data,submitted_by_id,submitted_by_name,submitted_at,status,reviewed_by_name,reviewed_at,review_note,manager_id' },
        self_registrations: { stateKey: 'selfRegistrations', pk: 'id', columns: '*' },
        audit_logs: { stateKey: 'auditLogs', pk: 'id', columns: 'id,action_type,entity_type,entity_id,summary,actor_id,actor_name,actor_role,created_at,manager_id' },
        app_settings: { stateKey: 'customLookups', pk: 'key', columns: 'key,value' }
      };
      const supabaseClient = (window.supabase && typeof window.supabase.createClient === 'function')
        ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
      let cloudClient = null;
      let cloudSyncRunning = null;
      let cloudRealtimeChannel = null;
      let cloudRealtimeTimer = null;
      let cloudTablesChanged = new Set();
      let cloudSyncInitialized = false;
      let initialCloudSyncPending = false;
      let initialCloudSyncTimer = null;
      let cloudSyncInterval = null;
      let lastCloudSyncAt = -Infinity;
      let cloudStateBaseline = null;

      function cloudPick(obj, ...keys) {
        for (const key of keys) if (obj && obj[key] !== undefined) return obj[key];
        return undefined;
      }
      function toIntOrNull(val) {
        if (val === '' || val === null || val === undefined) return null;
        const n = parseInt(toEnDigits(String(val)).trim(), 10);
        return Number.isFinite(n) ? n : null;
      }
      function readFamilyCount(row) {
        return toIntOrNull(row?.familyCount) ?? toIntOrNull(row?.family_count) ??
          toIntOrNull(row?.family_size) ?? toIntOrNull(row?._raw?.family_size);
      }

      function familyCountCloudFields(row, column = 'family_count') {
        const count = readFamilyCount(row);
        const known = row._rawKeys?.filter(key => key === 'family_count' || key === 'family_size');
        return known?.length ? Object.fromEntries(known.map(key => [key, count])) : { [column]: count };
      }

      function toCloudRow(table, obj) {
        if (!obj) return null;
        const mgrId = cloudPick(obj, 'managerId', 'manager_id') || getActiveManagerId();
        if (table === 'app_settings') return { key: 'custom_lookups', value: obj.value || obj };
        if (table === 'manager_workspaces') return { manager_id: cloudPick(obj, 'managerId', 'manager_id') || 'main', region_name: cloudPick(obj, 'regionName', 'region_name') || '', max_staff: toIntOrNull(cloudPick(obj, 'maxStaff', 'max_staff')) ?? 5, external_link: cloudPick(obj, 'externalLink', 'external_link') || '', is_active: cloudPick(obj, 'isActive', 'is_active') !== false, updated_at: cloudPick(obj, 'updatedAt', 'updated_at') || nowDateTimeEn() };
        if (table === 'campaign_links') return { id: obj.id, manager_id: mgrId, topic_title: cloudPick(obj, 'topicTitle', 'topic_title') || '', description: obj.description || '', external_link: mgrId === 'main' ? '' : cloudPick(obj, 'externalLink', 'external_link') || '', is_active: cloudPick(obj, 'isActive', 'is_active') === true, created_at: cloudPick(obj, 'createdAt', 'created_at') || nowDateTimeEn() };
        if (table === 'app_users') return { id: obj.id, username: obj.username, ...(cloudPick(obj, 'passwordHash', 'password_hash') ? { password_hash: cloudPick(obj, 'passwordHash', 'password_hash') } : {}), full_name: cloudPick(obj, 'fullName', 'full_name'), role: obj.role, manager_id: mgrId, region_name: cloudPick(obj, 'regionName', 'region_name') || '', max_staff: toIntOrNull(cloudPick(obj, 'maxStaff', 'max_staff')), campaign_title: cloudPick(obj, 'campaignTitle', 'campaign_title') || '', is_active: cloudPick(obj, 'isActive', 'is_active') !== false, created_at: cloudPick(obj, 'createdAt', 'created_at') || nowDateTimeEn() };
        if (table === 'beneficiaries') return { national_id: cloudPick(obj, 'nationalId', 'national_id'), full_name: cloudPick(obj, 'fullName', 'full_name'), phone: obj.phone || '', dob: obj.dob || '', marital_status: cloudPick(obj, 'maritalStatus', 'marital_status') || '', ...familyCountCloudFields(obj), education: obj.education || '', address: obj.address || '', health_status: cloudPick(obj, 'healthStatus', 'health_status') || '', notes: obj.notes || '', ...(obj.citizenFamily ? { citizen_family: obj.citizenFamily } : {}), ...(obj.sourceRegistrationId ? { source_registration_id: String(obj.sourceRegistrationId) } : {}), manager_id: mgrId, created_by: cloudPick(obj, 'createdBy', 'created_by') || null, created_by_name: cloudPick(obj, 'createdByName', 'created_by_name') || '', created_at: cloudPick(obj, 'createdAt', 'created_at') || nowDateTimeEn(), updated_by: cloudPick(obj, 'updatedBy', 'updated_by') || null, updated_by_name: cloudPick(obj, 'updatedByName', 'updated_by_name') || '', updated_at: cloudPick(obj, 'updatedAt', 'updated_at') || nowDateTimeEn() };
        if (table === 'aid_records') return { id: obj.id, national_id: cloudPick(obj, 'nationalId', 'national_id'), beneficiary_name: cloudPick(obj, 'beneficiaryName', 'beneficiary_name') || '', beneficiary_phone: cloudPick(obj, 'beneficiaryPhone', 'beneficiary_phone') || '', type: obj.type || '', date: obj.date || '', aid_name: cloudPick(obj, 'aidName', 'aid_name') || '', template_id: cloudPick(obj, 'templateId', 'template_id') || null, description: obj.description || '', amount: obj.amount || '', staff: obj.staff || '', donor_id: cloudPick(obj, 'donorId', 'donor_id') || null, notes: obj.notes || '', source_type: cloudPick(obj, 'sourceType', 'source_type') || 'direct', manager_id: mgrId };
        if (table === 'workshops') return { id: obj.id, title: obj.title || '', trainer: obj.trainer || '', date: obj.date || '', location: obj.location || '', donor_id: cloudPick(obj, 'donorId', 'donor_id') || null, attendee_count: toIntOrNull(cloudPick(obj, 'attendeeCount', 'attendee_count')) ?? 0, attendee_ids: cloudPick(obj, 'attendeeIds', 'attendee_ids') || [], manager_id: mgrId };
        if (table === 'needy_families') return { national_id: cloudPick(obj, 'nationalId', 'national_id'), difficulty_level: cloudPick(obj, 'difficultyLevel', 'difficulty_level') || '', added_date: cloudPick(obj, 'addedDate', 'added_date') || todayISO(), manager_id: mgrId };
        if (table === 'donors') return { id: obj.id, name: obj.name || '', type: obj.type || '', phone: obj.phone || '', address: obj.address || '', notes: obj.notes || '', manager_id: mgrId };
        if (table === 'aid_templates') return { id: obj.id, name: obj.name || '', date: obj.date || '', type: obj.type || '', amount: obj.amount || '', notes: obj.notes || '', manager_id: mgrId };
        if (table === 'trainers') return { id: obj.id, name: obj.name || '', specialty: obj.specialty || '', phone: obj.phone || '', notes: obj.notes || '', manager_id: mgrId };
        if (table === 'pending_requests') return { id: obj.id, request_type: cloudPick(obj, 'requestType', 'request_type'), national_id: cloudPick(obj, 'nationalId', 'national_id') || '', old_data: cloudPick(obj, 'oldData', 'old_data') ?? null, new_data: cloudPick(obj, 'newData', 'new_data') ?? null, submitted_by_id: cloudPick(obj, 'submittedById', 'submitted_by_id') || '', submitted_by_name: cloudPick(obj, 'submittedByName', 'submitted_by_name') || '', submitted_at: cloudPick(obj, 'submittedAt', 'submitted_at') || nowDateTimeEn(), status: obj.status || 'pending', reviewed_by_name: cloudPick(obj, 'reviewedByName', 'reviewed_by_name') || '', reviewed_at: cloudPick(obj, 'reviewedAt', 'reviewed_at') || '', review_note: cloudPick(obj, 'reviewNote', 'review_note') || '', manager_id: mgrId };
        if (table === 'self_registrations') {
          const base = {
            id: (obj.id === '' || obj.id === undefined) ? null : obj.id,
            national_id: cloudPick(obj, 'nationalId', 'national_id') || '',
            full_name: cloudPick(obj, 'fullName', 'full_name') || '',
            phone: obj.phone || '',
            whatsapp: obj.whatsapp || '',
            dob: obj.dob || null,
            marital_status: cloudPick(obj, 'maritalStatus', 'marital_status') || '',
            ...familyCountCloudFields(obj, 'family_size'),
            manager_id: mgrId,
            address: obj.address || '',
            health_status: cloudPick(obj, 'healthStatus', 'health_status') || '',
            health_details: cloudPick(obj, 'healthDetails', 'health_details') || '',
            notes: obj.notes || '',
            spouse_name: cloudPick(obj, 'spouseName', 'spouse_name') || '',
            spouse_id: cloudPick(obj, 'spouseNationalId', 'spouse_national_id', 'spouse_id') || '',
            spouse_dob: cloudPick(obj, 'spouseDob', 'spouse_dob') || null,
            family_members: cloudPick(obj, 'familyMembers', 'family_members') || [],
            request_type: cloudPick(obj, 'requestType', 'request_type') || 'new',
            status: obj.status || 'pending',
            updated_at: cloudPick(obj, 'updatedAt', 'updated_at')
          };
          if (Array.isArray(obj._rawKeys) && obj._rawKeys.length) {
            const filtered = {};
            obj._rawKeys.forEach(k => {
              if (base[k] !== undefined) filtered[k] = base[k];
              else if (k === 'spouse_phone') filtered[k] = obj.spousePhone ?? obj._raw?.[k];
              else if (k === 'spouse_national_id') filtered[k] = base.spouse_id;
            });
            ['family_count', 'family_size'].forEach(k => {
              if (k in filtered) filtered[k] = toIntOrNull(filtered[k]);
            });
            if (base.id !== undefined && base.id !== null) filtered.id = base.id;
            if (base.status !== undefined) filtered.status = base.status;
            return filtered;
          }
          return base;
        }
        if (table === 'audit_logs') return { id: obj.id, action_type: cloudPick(obj, 'actionType', 'action_type'), entity_type: cloudPick(obj, 'entityType', 'entity_type'), entity_id: String(cloudPick(obj, 'entityId', 'entity_id') || ''), summary: obj.summary || '', actor_id: cloudPick(obj, 'actorId', 'actor_id') || '', actor_name: cloudPick(obj, 'actorName', 'actor_name') || '', actor_role: cloudPick(obj, 'actorRole', 'actor_role') || '', created_at: cloudPick(obj, 'createdAt', 'created_at') || nowDateTimeEn(), manager_id: mgrId };
        return obj;
      }
      function fromCloudRow(table, row) {
        if (table === 'app_settings') return row && row.value && typeof row.value === 'object' ? row.value : {};
        if (table === 'manager_workspaces') return { managerId: row.manager_id || 'main', regionName: row.region_name || '', maxStaff: row.max_staff ?? 5, externalLink: row.external_link || '', isActive: row.is_active !== false, updatedAt: row.updated_at || '' };
        if (table === 'campaign_links') return { id: row.id, managerId: row.manager_id, topicTitle: row.topic_title || '', description: row.description || '', externalLink: row.manager_id === 'main' ? '' : row.external_link || '', isActive: row.is_active === true, createdAt: row.created_at || '' };
        if (table === 'app_users') return { id: row.id, username: row.username, passwordHash: row.password_hash, fullName: row.full_name, role: row.role, managerId: row.manager_id || 'main', regionName: row.region_name || '', maxStaff: row.max_staff ?? null, duplicateGroup: row.duplicate_group ?? row.duplicateGroup ?? '', campaignTitle: row.campaign_title || '', isActive: row.is_active !== false, createdAt: row.created_at || '' };
        if (table === 'beneficiaries') return { nationalId: row.national_id, fullName: row.full_name || '', phone: row.phone || '', dob: row.dob || '', maritalStatus: row.marital_status || '', familyCount: row.family_count ?? row.familyCount ?? row.family_size ?? '', _rawKeys: Object.keys(row), education: row.education || '', address: row.address || '', healthStatus: row.health_status || '', notes: row.notes || '', campaigns: normalizeCampaigns(row.campaigns || row.campaign_title), selectedChildren: normalizeChildrenArr(row.selected_children), citizenFamily: row.citizen_family || null, sourceRegistrationId: row.source_registration_id || null, managerId: row.manager_id || 'main', createdBy: row.created_by || '', createdByName: row.created_by_name || '', createdAt: row.created_at || '', updatedBy: row.updated_by || '', updatedByName: row.updated_by_name || '', updatedAt: row.updated_at || '' };
        if (table === 'aid_records') return { id: row.id, nationalId: row.national_id, beneficiaryName: row.beneficiary_name || '', beneficiaryPhone: row.beneficiary_phone || '', type: row.type || '', date: row.date || '', aidName: row.aid_name || '', templateId: row.template_id || '', description: row.description || '', amount: row.amount || '', staff: row.staff || '', donorId: row.donor_id || '', notes: row.notes || '', sourceType: row.source_type || 'direct', managerId: row.manager_id || 'main' };
        if (table === 'workshops') return { id: row.id, title: row.title || '', trainer: row.trainer || '', date: row.date || '', location: row.location || '', donorId: row.donor_id || '', attendeeCount: row.attendee_count || 0, attendeeIds: Array.isArray(row.attendee_ids) ? row.attendee_ids : [], managerId: row.manager_id || 'main' };
        if (table === 'needy_families') return { nationalId: row.national_id, difficultyLevel: row.difficulty_level || '', addedDate: row.added_date || '', managerId: row.manager_id || 'main' };
        if (table === 'donors') return { id: row.id, name: row.name || '', type: row.type || '', phone: row.phone || '', address: row.address || '', notes: row.notes || '', managerId: row.manager_id || 'main' };
        if (table === 'aid_templates') return { id: row.id, name: row.name || '', date: row.date || '', type: row.type || '', amount: row.amount || '', notes: row.notes || '', managerId: row.manager_id || 'main' };
        if (table === 'trainers') return { id: row.id, name: row.name || '', specialty: row.specialty || '', phone: row.phone || '', notes: row.notes || '', managerId: row.manager_id || 'main' };
        if (table === 'pending_requests') return { id: row.id, requestType: row.request_type, nationalId: row.national_id || '', oldData: row.old_data, newData: row.new_data, submittedById: row.submitted_by_id || '', submittedByName: row.submitted_by_name || '', submittedAt: row.submitted_at || '', status: row.status || 'pending', reviewedByName: row.reviewed_by_name || '', reviewedAt: row.reviewed_at || '', reviewNote: row.review_note || '', managerId: row.manager_id || 'main' };
        if (table === 'self_registrations') {
          let members = row.family_members ?? row.familyMembers ?? [];
          if (typeof members === 'string') { try { members = JSON.parse(members); } catch (e) { members = []; } }
          if (!Array.isArray(members)) members = [];
          const spouseObj = (row.spouse && typeof row.spouse === 'object') ? row.spouse : null;
          return {
            id: row.id,
            nationalId: row.national_id || row.nationalId || '',
            fullName: row.full_name || row.fullName || '',
            phone: row.phone || '',
            whatsapp: row.whatsapp || row.whatsapp_number || '',
            dob: row.dob || row.birth_date || '',
            maritalStatus: row.marital_status || row.maritalStatus || '',
            familyCount: row.family_count ?? row.familyCount ?? row.family_size ?? '',
            address: row.address || '',
            healthStatus: row.health_status || row.healthStatus || '',
            healthDetails: row.health_details || row.healthDetails || '',
            notes: row.notes || '',
            spouseName: row.spouse_name || row.spouseName || (spouseObj ? (spouseObj.name || spouseObj.full_name || '') : (typeof row.spouse === 'string' ? row.spouse : '')),
            spouseNationalId: row.spouse_national_id || row.spouseNationalId || row.spouse_id || (spouseObj ? (spouseObj.national_id || spouseObj.nationalId || '') : ''),
            spouseDob: row.spouse_dob || row.spouseDob || (spouseObj ? (spouseObj.dob || '') : ''),
            spousePhone: row.spouse_phone || row.spousePhone || (spouseObj ? (spouseObj.phone || '') : ''),
            familyMembers: members,
            managerId: row.manager_id || row.managerId || 'main',
            campaignTitle: row.campaign_title || row.campaignTitle || '',
            campaigns: normalizeCampaigns(row.campaigns || row.campaign_title || row.campaignTitle),
            selectedChildren: normalizeChildrenArr(row.selected_children || row.selectedChildren),
            requestType: row.request_type || row.requestType || 'new',
            status: row.status || 'pending',
            createdAt: row.created_at || row.createdAt || '',
            updatedAt: row.updated_at || row.updatedAt || '',
            _rawKeys: Object.keys(row || {}),
            _raw: row
          };
        }
        if (table === 'audit_logs') return { id: row.id, actionType: row.action_type || '', entityType: row.entity_type || '', entityId: row.entity_id || '', summary: row.summary || '', actorId: row.actor_id || '', actorName: row.actor_name || '', actorRole: row.actor_role || '', createdAt: row.created_at || '', managerId: row.manager_id || 'main' };
        return row;
      }

      function cloudStatus(text, tone = 'slate') {
        const indicator = document.getElementById('syncStatusIndicator');
        const dot = document.getElementById('syncStatusDot');
        if (indicator) {
          indicator.title = `${text} — اضغط للمزامنة الآن`;
          indicator.setAttribute('aria-label', text);
        }
        if (dot) {
          const toneCls = tone === 'green'
            ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.85)]'
            : tone === 'amber'
              ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.85)]'
              : tone === 'rose'
                ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.85)]'
                : 'bg-slate-400';
          dot.className = `w-[10px] h-[10px] rounded-full inline-block transition-colors ${toneCls}`;
        }
        const info = document.getElementById('syncPanelInfoText');
        if (info) info.textContent = `مزامنة Supabase: ${text}`;
      }
      async function refreshCloudStatus() {
        let pending = 0;
        try { pending = (await idbQueueAll()).length; } catch (e) {}
        if (!navigator.onLine || !cloudClient) cloudStatus('غير متصل بالإنترنت', 'rose');
        else if (cloudSyncRunning) cloudStatus('جاري المزامنة', 'green');
        else if (pending) cloudStatus(`معلق (${pending})`, 'amber');
        else cloudStatus('متصل ومتزامن', 'green');
      }

      async function writeFamilyCountCompatible(table, rows, write) {
        const result = await write(rows);
        if (table !== 'beneficiaries' && table !== 'self_registrations') return result;
        if (!['42703', 'PGRST204'].includes(result.error?.code)) return result;

        const missing = /\bfamily_(?:count|size)\b/i.exec(result.error.message || '')?.[0].toLowerCase();
        const alternate = missing === 'family_count' ? 'family_size' : 'family_count';
        if (!missing || !rows.every(row => missing in row)) return result;

        return write(rows.map(row => {
          const { [missing]: count, ...compatible } = row;
          return { ...compatible, [alternate]: count };
        }));
      }

      function isCloudPermissionError({ error, status }) {
        return Boolean(error) && (String(error.status || status) === '401' || ['401', '42501'].includes(String(error.code)));
      }

      async function writeQueuedCitizenRecord(item, payload) {
        const { table, pk, pkValue } = item;
        const beneficiary = table === 'beneficiaries';
        const scope = query => beneficiary ? query.eq('manager_id', payload.manager_id).eq(pk, pkValue) : query.eq(pk, pkValue);
        const conflictKey = beneficiary ? 'manager_id,national_id' : pk;
        const knownRegistration = table === 'self_registrations' && item.record._rawKeys?.length;
        const queuedStamp = item.record.updatedAt || item.record.updated_at;
        const timestamp = value => Date.parse(String(value || '').replace(' ', 'T'));
        const parsedQueuedTime = timestamp(queuedStamp);
        const queuedTime = Number.isFinite(parsedQueuedTime) ? parsedQueuedTime : item.queuedAt;
        if (payload.updated_at && Number.isFinite(parsedQueuedTime)) {
          payload.updated_at = new Date(parsedQueuedTime).toISOString();
        }
        if (beneficiary && item.record.registrationPending) {
          const inserted = await writeFamilyCountCompatible(table, [payload], rows => cloudClient.from(table).insert(rows));
          if (inserted.error?.code !== '23505' ||
              [DUPLICATE_GROUP_MESSAGE, DUPLICATE_WORKSPACE_MESSAGE].includes(inserted.error.message)) return inserted;
          // If a previous attempt committed before the connection dropped, acknowledge that same insert.
          const existing = await scope(cloudClient.from(table).select('created_at,created_by')).maybeSingle();
          if (existing.error) return existing;
          if (existing.data && timestamp(existing.data.created_at) === timestamp(payload.created_at) &&
              existing.data.created_by === payload.created_by) return { error: null };
          return { error: { code: '23505', message: DUPLICATE_WORKSPACE_MESSAGE } };
        }
        for (let attempt = 0; attempt < 3; attempt++) {
          const latest = await scope(cloudClient.from(table).select(pk + ',updated_at')).maybeSingle();
          if (latest.error) {
            const code = String(latest.error.code);
            const message = latest.error.message || '';
            const columnError = ['42703', 'PGRST204'].includes(code) || /\bcolumn\b.*\b(?:does not exist|not found)\b|\b(?:could not find|unknown)\b.*\bcolumn\b/i.test(message);
            if (isCloudPermissionError(latest) ||
                !(String(latest.status) === '400' || ['400', 'PGRST116'].includes(code) || columnError)) return latest;

            // Older schemas cannot compare row versions or store the timestamp.
            if (columnError && /\bupdated_at\b/i.test(message)) delete payload.updated_at;
            if (knownRegistration) {
              const { [pk]: primaryKey, ...fields } = payload;
              const result = await writeFamilyCountCompatible(table, [fields], ([row]) =>
                scope(cloudClient.from(table).update(row)).select(pk).maybeSingle()
              );
              return !result.error && !result.data ? { staleCitizenEdit: true } : result;
            }
            return writeFamilyCountCompatible(table, [payload], rows =>
              cloudClient.from(table).upsert(rows, { onConflict: conflictKey })
            );
          }

          if (latest.data) {
            const remoteStamp = latest.data.updated_at;
            if (timestamp(remoteStamp) > queuedTime) return { staleCitizenEdit: true };
            const { [pk]: primaryKey, ...fields } = payload;
            const result = await writeFamilyCountCompatible(table, [fields], ([row]) => {
              const update = scope(cloudClient.from(table).update(row));
              const guarded = remoteStamp == null ? update.is('updated_at', null) : update.eq('updated_at', remoteStamp);
              return guarded.select(pk).maybeSingle();
            });
            if (result.error || result.data) return result;
          } else {
            if (knownRegistration) return { staleCitizenEdit: true };
            const result = await writeFamilyCountCompatible(table, [payload], rows =>
              cloudClient.from(table).upsert(rows, { onConflict: conflictKey, ignoreDuplicates: true }).select(pk).maybeSingle()
            );
            if (result.error || result.data) return result;
          }
          // A concurrent writer won after the lookup. Recheck before attempting another write.
        }
        throw new Error('تغير سجل المواطن أثناء المزامنة. ستتم إعادة المحاولة.');
      }

      let saveErrorRevision = 0;
      function reportSaveError(error, generation) {
        if (generation !== authGeneration || !error?.message) return;
        saveErrorRevision++;
        showToast(error.message, false);
      }

      async function processSyncQueue() {
        if (!cloudClient || !navigator.onLine) { await refreshCloudStatus(); return false; }
        if (cloudSyncRunning) return cloudSyncRunning;
        const generation = authGeneration;
        cloudSyncRunning = (async () => {
          cloudStatus('جاري المزامنة', 'green');
          try {
            const queue = await idbQueueAll();
            for (const item of queue) {
              if (generation !== authGeneration) return false;
              if (item.table === 'campaign_links') {
                const ownerId = getAnnouncementOwnerId();
                if (!ownerId || cloudPick(item.record, 'managerId', 'manager_id') !== ownerId) continue;
              }
              if (item.table === 'app_users' && (item.record?.localOnly || item.operation === 'seed' ||
                [defaultPasswordHash, '123456'].includes(cloudPick(item.record, 'passwordHash', 'password_hash')))) {
                await idbDequeue(item);
                continue;
              }
              if (item.record && typeof item.record === 'object') {
                ['familyCount', 'family_count', 'familySize', 'family_size', 'attendeeCount', 'attendee_count'].forEach(k => {
                  if (item.record[k] === '' || item.record[k] === undefined) {
                    if (k in item.record) item.record[k] = null;
                  }
                });
                if (item.record.id === '') item.record.id = null;
              }
              let result;
              if (item.operation === 'delete') {
                const query = cloudClient.from(item.table).delete().eq(item.pk, item.pkValue);
                if (item.table === 'beneficiaries') {
                  if (!item.managerId) {
                    await idbDequeue(item);
                    continue;
                  }
                  query.eq('manager_id', item.managerId);
                } else if (item.table === 'needy_families' && item.managerId) {
                  query.eq('manager_id', item.managerId);
                }
                result = await query;
              } else {
                const payload = toCloudRow(item.table, item.record);
                if (item.table === 'self_registrations' || item.table === 'beneficiaries') {
                  result = await writeQueuedCitizenRecord(item, payload);
                  if (result.staleCitizenEdit) {
                    await idbDequeue(item);
                    showToast('تم تجاوز تحديث غير صالح لأن السجل السحابي غير متاح أو توجد نسخة أحدث');
                    continue;
                  }
                } else if (item.table === 'app_users' && !payload.password_hash) {
                  // Updating account metadata must never reset a redacted password.
                  delete payload.id;
                  result = await cloudClient.from(item.table).update(payload).eq(item.pk, item.pkValue);
                } else {
                  result = await writeFamilyCountCompatible(item.table, [payload], rows =>
                    cloudClient.from(item.table).upsert(rows, { onConflict: item.pk })
                  );
                }
                if (result.error && !isCloudPermissionError(result) && item.table === 'aid_records' && payload && 'source_type' in payload) {
                  const fallbackPayload = { ...payload };
                  delete fallbackPayload.source_type;
                  result = await cloudClient.from(item.table).upsert([fallbackPayload], { onConflict: item.pk });
                }
              }
              if (result.error) {
                if (result.error.code === '23505' && [DUPLICATE_GROUP_MESSAGE, DUPLICATE_WORKSPACE_MESSAGE].includes(result.error.message)) {
                  finalizeQueuedRegistration(item, false);
                  await idbDequeue(item);
                  showToast(result.error.message, false);
                  continue;
                }
                if (isCloudPermissionError(result) || item.table === 'campaign_links') {
                  reportSaveError(result.error, generation);
                  console.warn(`Supabase sync skipped for ${item.table}:`, result.error.message || result.error);
                  await idbDequeue(item);
                  continue;
                }
                throw result.error;
              }
              finalizeQueuedRegistration(item, true);
              await idbDequeue(item);
            }
            return true;
          } catch (error) {
            console.warn('Supabase queue sync failed:', error);
            reportSaveError(error, generation);
            cloudStatus('معلق', 'rose');
            return false;
          } finally {
            cloudSyncRunning = null;
            await refreshCloudStatus();
          }
        })();
        return cloudSyncRunning;
      }

      function finalizeQueuedRegistration(item, accepted) {
        if (item.table !== 'beneficiaries' || !item.record?.registrationPending) return;
        const row = registrantInWorkspace(item.pkValue, item.managerId || item.record.managerId);
        if (!row?.registrationPending || row.createdAt !== item.record.createdAt) return;
        const key = selfRegPickerKey(row);
        if (accepted) delete row.registrationPending;
        else state.beneficiaries = state.beneficiaries.filter(candidate => selfRegPickerKey(candidate) !== key);
        const cached = cloudStateBaseline?.beneficiaries;
        const before = cached?.find(candidate => selfRegPickerKey(candidate) === key);
        if (before) {
          if (accepted) delete before.registrationPending;
          else cloudStateBaseline.beneficiaries = cached.filter(candidate => candidate !== before);
        }
        saveStateToIndexedDB();
        refreshAllViews();
      }

      async function syncRecordToCloud(table, record, pk) {
        if (!CLOUD_TABLES[table] || !record || (table === 'app_users' && record.localOnly)) return false;
        const key = pk || CLOUD_TABLES[table].pk;
        const row = toCloudRow(table, record);
        const value = row && row[key];
        if (value === undefined || value === null || value === '') return false;
        try {
          await idbEnqueue(table, 'upsert', key, value, record);
          refreshCloudStatus();
          processQueuedChangesInBackground();
          return true;
        } catch (error) { console.warn('Unable to enqueue cloud upsert:', error); return false; }
      }
      async function batchUpsertToCloud(table, records, pk) {
        const generation = authGeneration;
        const list = Array.isArray(records) ? records : [];
        if (table === 'beneficiaries' && list.some(record => record.registrationPending)) {
          const queued = await Promise.all(list.filter(record => record.registrationPending)
            .map(record => syncRecordToCloud(table, record, pk)));
          const existing = list.filter(record => !record.registrationPending);
          const synced = existing.length ? await batchUpsertToCloud(table, existing, pk) : { ok: true, count: 0 };
          return { ok: queued.every(Boolean) && synced.ok, count: queued.filter(Boolean).length + synced.count };
        }
        const key = pk || (CLOUD_TABLES[table] && CLOUD_TABLES[table].pk);
        if (!key || !CLOUD_TABLES[table]) return { ok: false, count: 0 };
        const conflictKey = table === 'beneficiaries' ? 'manager_id,national_id' : key;
        try {
          if (!navigator.onLine || !cloudClient) {
            for (const record of list) {
              const row = toCloudRow(table, record), value = row && row[key];
              if (value !== undefined && value !== null && value !== '') await idbEnqueue(table, 'upsert', key, value, record);
            }
            refreshCloudStatus();
            return { ok: false, count: 0 };
          }
          if (!(await processSyncQueue())) {
            for (const record of list) {
              const row = toCloudRow(table, record), value = row && row[key];
              if (value !== undefined && value !== null && value !== '') await idbEnqueue(table, 'upsert', key, value, record);
            }
            return { ok: false, count: 0 };
          }
          let uploaded = 0;
          for (let i = 0; i < list.length; i += 100) {
            const chunk = list.slice(i, i + 100);
            const rows = chunk.map(record => toCloudRow(table, record)).filter(row => row && row[key] !== undefined && row[key] !== null && row[key] !== '');
            if (!rows.length) continue;
            // PostgREST requires matching keys within a bulk write.
            const groups = new Map();
            for (const row of rows) {
              const fields = Object.keys(row).sort().join(',');
              if (!groups.has(fields)) groups.set(fields, []);
              groups.get(fields).push(row);
            }
            for (const group of groups.values()) {
              const result = await writeFamilyCountCompatible(table, group, payload =>
                cloudClient.from(table).upsert(payload, { onConflict: conflictKey })
              );
              if (result.error) {
                reportSaveError(result.error, generation);
                for (const record of list.slice(i)) {
                  const row = toCloudRow(table, record), value = row && row[key];
                  if (value !== undefined && value !== null && value !== '') await idbEnqueue(table, 'upsert', key, value, record);
                }
                refreshCloudStatus();
                return { ok: false, count: uploaded };
              }
              uploaded += group.length;
            }
          }
          refreshCloudStatus();
          return { ok: true, count: uploaded };
        } catch (error) {
          console.warn('Batch cloud upsert failed:', error);
          reportSaveError(error, generation);
          return { ok: false, count: 0 };
        }
      }
      async function deleteRecordFromCloud(table, pk, value, managerId) {
        if (!CLOUD_TABLES[table] || value === undefined || value === null) return false;
        try {
          await idbEnqueue(table, 'delete', pk || CLOUD_TABLES[table].pk, value, null, managerId);
          processQueuedChangesInBackground();
          refreshCloudStatus();
          return true;
        } catch (error) { console.warn('Unable to enqueue cloud delete:', error); return false; }
      }

      function cloudStateRows(snapshot) {
        const data = snapshot || state;
        const rows = {
          manager_workspaces: data.managerWorkspaces || [], campaign_links: data.campaignLinks || [], app_users: data.usersList.filter(user => !user.localOnly), beneficiaries: data.beneficiaries || [], aid_records: data.aidRecords || [], workshops: data.workshops || [], needy_families: data.needyFamilies || [], donors: data.donors || [], aid_templates: data.aidTemplates || [], trainers: data.trainers || [], pending_requests: data.pendingRequests || [], self_registrations: data.selfRegistrations || [], audit_logs: data.auditLogs || [], app_settings: [{ key: 'custom_lookups', value: data.customLookups || {} }]
        };
        rows.beneficiaries = rows.beneficiaries.map(({ isNewlyAdded, pendingDbUpdate, reviewedDbVersions, ...row }) => row);
        return snapshot ? rows : structuredClone(rows);
      }
      function cloudPkFor(table, row) { return CLOUD_TABLES[table].pk === 'key' ? 'custom_lookups' : cloudPick(row, CLOUD_TABLES[table].pk, ({ national_id: 'nationalId', id: 'id', manager_id: 'managerId' })[CLOUD_TABLES[table].pk]); }
      async function queueStateDiff(current, generation, fallbackBaseline) {
        const baseline = generation === authGeneration ? cloudStateBaseline || fallbackBaseline : fallbackBaseline;
        for (const table of SUPABASE_TABLES) {
          if (table === 'campaign_links') continue;
          const oldRows = baseline[table] || [], newRows = current[table] || [];
          const rowKey = row => table === 'beneficiaries' ? selfRegPickerKey(row) : String(cloudPkFor(table, row));
          const oldMap = new Map(oldRows.map(row => [rowKey(row), row]));
          const newMap = new Map(newRows.map(row => [rowKey(row), row]));
          for (const [key, row] of newMap) {
            if (table === 'beneficiaries' && row.registrationPending && generation === authGeneration) {
              const live = registrantInWorkspace(row.nationalId, row.managerId || 'main');
              if (!live || live.createdAt !== row.createdAt) {
                newMap.delete(key);
                continue;
              }
              if (!live.registrationPending) delete row.registrationPending;
            }
            let before = oldMap.get(key);
            let after = row;
            if (table === 'app_users') {
              const { usesDefaultPassword: cachedDefault, ...account } = row;
              after = account;
              if (before) {
                const { usesDefaultPassword: previousDefault, ...previous } = before;
                if (!account.passwordHash) {
                  previous.passwordHash = account.passwordHash;
                  delete previous.password_hash;
                }
                before = previous;
              }
            }
            if (!before || JSON.stringify(before) !== JSON.stringify(after)) await idbEnqueue(table, 'upsert', CLOUD_TABLES[table].pk, cloudPkFor(table, row), row);
          }
          for (const [key, row] of oldMap) {
            // Older audit records falling outside the cache window stay in Supabase.
            if (table === 'audit_logs') break;
            if (table === 'pending_requests' && row.requestType === 'employee_note') continue;
            if (table === 'beneficiaries' && row.registrationPending) continue;
            if (!newMap.has(key)) await idbEnqueue(table, 'delete', CLOUD_TABLES[table].pk, cloudPkFor(table, row), null, row.managerId || 'main');
          }
          if (table === 'beneficiaries') current[table] = [...newMap.values()];
        }
        if (generation !== authGeneration) return;
        cloudStateBaseline = current;
        processQueuedChangesInBackground();
        refreshCloudStatus();
      }

      function processQueuedChangesInBackground() {
        if (!initialCloudSyncPending && navigator.onLine && cloudClient) void processSyncQueue();
      }

      async function syncFromCloud(onlyTables = SUPABASE_TABLES) {
        if (!cloudClient || !navigator.onLine) return false;
        lastCloudSyncAt = Date.now();
        const generation = authGeneration;
        const syncUserId = state.currentUser?.id;
        const editRevision = localEditRevision;
        await flushPendingStateSave();
        if (generation !== authGeneration || editRevision !== localEditRevision) return false;
        if (onlyTables === SUPABASE_TABLES) void loadCitizenNotifications();
        const queueOk = await processSyncQueue();
        if (!queueOk || generation !== authGeneration || editRevision !== localEditRevision) return false;
        let remoteSettingsExists = null;
        const announcementOwner = getAnnouncementOwnerId();
        const announcementSnapshot = announcementRevision;
        const staged = {};
        for (const table of onlyTables) {
          if (generation !== authGeneration || editRevision !== localEditRevision) return false;
          if (table === 'campaign_links' && !announcementOwner) continue;
          const spec = CLOUD_TABLES[table];
          if (!spec) continue;
          try {
            const activeMgrId = getActiveManagerId();
            const shouldFilterMgr = !isSuperAdmin() && MANAGER_SCOPED_TABLES.has(table);
            let q;
            if (table === 'campaign_links') {
              q = queryOwnerAnnouncement(announcementOwner);
            } else {
              q = cloudClient.from(table).select(spec.columns);
              if (table === 'app_settings') q = q.eq('key', 'custom_lookups');
              if (shouldFilterMgr) q = q.eq('manager_id', activeMgrId);
            }
            if (table === 'pending_requests') q = scopeBellMessageQuery(q, state.currentUser);
            if (table === 'audit_logs') q = q.order('created_at', { ascending: false }).limit(AUDIT_LOG_LIMIT);
            let response = await q;
            if (table === 'app_users' && response.error?.code === '42501') continue;
            if (response.error && table !== 'app_users' && table !== 'campaign_links') {
              let fb = table === 'app_settings'
                ? cloudClient.from(table).select('*').eq('key', 'custom_lookups')
                : cloudClient.from(table).select('*');
              if (shouldFilterMgr) fb = fb.eq('manager_id', activeMgrId);
              if (table === 'pending_requests') fb = scopeBellMessageQuery(fb, state.currentUser);
              if (table === 'audit_logs') fb = fb.order('id', { ascending: false }).limit(AUDIT_LOG_LIMIT);
              response = await fb;
            }
            if (response.error) throw response.error;
            if (table === 'app_users') {
              if (!response.data?.length) continue;
            }
            if (table === 'app_settings') remoteSettingsExists = (response.data || []).some(row => row.key === 'custom_lookups');
            const rows = (response.data || []).map(row => fromCloudRow(table, row));
            staged[table] = rows;
          } catch (error) {
            if (table === 'app_users' && error?.code === '42501') continue;
            console.warn(`Supabase download failed for ${table}:`, error);
            if (table === 'campaign_links') continue;
            cloudStatus('مزامنة غير مكتملة', 'rose');
            return false;
          }
        }
        if (generation !== authGeneration || editRevision !== localEditRevision) return false;
        if (staged.pending_requests) {
          void rememberBellMessages([...state.pendingRequests, ...staged.pending_requests]);
          staged.pending_requests = staged.pending_requests.filter(row => row.requestType !== 'employee_note')
            .concat([...state.bellMessages.values()].filter(canViewBellMessage));
        }
        for (const [table, rows] of Object.entries(staged)) {
          if (table === 'beneficiaries') continue;
          if (table === 'campaign_links') {
            if (announcementOwner === getAnnouncementOwnerId() && announcementSnapshot === announcementRevision && !campaignEditor.busy) {
              setOwnerAnnouncements(announcementOwner, rows);
            }
            continue;
          }
          const spec = CLOUD_TABLES[table];
          if (table === 'app_settings') state.customLookups = rows.length ? { ...JSON.parse(JSON.stringify(DEFAULT_LOOKUPS)), ...rows[0] } : JSON.parse(JSON.stringify(DEFAULT_LOOKUPS));
          else if (table === 'app_users') {
            const cachedDefaults = state.usersList.filter(u => u.id === 'USR-ADMIN-1' || u.id === 'USR-EMP-1' || u.username === 'admin' || u.username === 'employee');
            const current = state.currentUser;
            const remoteCurrent = rows.find(user => user.id === current?.id);
            if (remoteCurrent && current.passwordHash) remoteCurrent.passwordHash = current.passwordHash;
            state.usersList = current && !remoteCurrent ? [...rows, current] : rows;
            for (const cached of cachedDefaults) {
              if (!state.usersList.some(u => u.id === cached.id || u.username === cached.username)) state.usersList.push(cached);
            }
            redactOtherPasswordHashes();
          } else if (MANAGER_SCOPED_TABLES.has(table) && !isSuperAdmin()) {
            const activeMgrId = getActiveManagerId();
            state[spec.stateKey] = rows.filter(r => (r.managerId || 'main') === activeMgrId);
          } else state[spec.stateKey] = rows;
        }
        mergeCloudRegistrants(staged);
        cloudStateBaseline = cloudStateRows();
        if (remoteSettingsExists === false && onlyTables.includes('app_settings')) {
          await idbEnqueue('app_settings', 'upsert', 'key', 'custom_lookups', { key: 'custom_lookups', value: state.customLookups });
          if (!await processSyncQueue()) return false;
        }
        if (generation !== authGeneration) return false;
        const latestUser = staged.app_users?.find(user => user.id === syncUserId);
        if (latestUser && state.currentUser?.id === syncUserId) {
          if (latestUser.isActive === false) {
            lockManagerApp();
            await idbSet('app_data', 'usersList', state.usersList);
            return false;
          } else {
            const previousManagerId = getActiveManagerId();
            state.currentUser = latestUser;
            state.role = getSessionRole(latestUser);
            updateRoleUI();
            if (getActiveManagerId() !== previousManagerId || !canVisitScreen(state.currentTab)) {
              switchTab('dashboard');
            }
          }
        }
        if (generation !== authGeneration) return false;
        saveStateToIndexedDB();
        if (onlyTables.includes('app_settings') && !document.getElementById('welcomeModal')?.classList.contains('hidden')) {
          const msgEl = document.getElementById('welcomeMessageText');
          if (msgEl) msgEl.textContent = state.customLookups?.welcomeMessage || WELCOME_CONFIG.message;
        }
        refreshAllViews();
        await refreshCloudStatus();
        return true;
      }

      async function manualCloudSync(showMessage = true) {
        if (!navigator.onLine || !cloudClient) { cloudStatus('غير متصل بالإنترنت', 'rose'); if (showMessage) showToast('لا يوجد اتصال بالإنترنت؛ ستبقى البيانات محفوظة محلياً', false); return false; }
        cloudStatus('جاري المزامنة', 'green');
        const before = saveErrorRevision;
        const ok = await (initialCloudSyncPending ? startInitialCloudSync() : syncFromCloud());
        if (before !== saveErrorRevision) return false;
        if (showMessage) showToast(ok ? 'اكتملت مزامنة البيانات مع السحابة' : 'تعذرت المزامنة؛ بقيت التغييرات محفوظة في قائمة الانتظار', ok);
        return ok;
      }

      function startCloudRealtime() {
        if (!cloudClient || cloudRealtimeChannel) return;
        cloudRealtimeChannel = cloudClient.channel('tamkeen-realtime');
        const announcementOwner = getAnnouncementOwnerId();
        const onCloudChange = table => {
          cloudTablesChanged.add(table);
          if (cloudRealtimeTimer) clearTimeout(cloudRealtimeTimer);
          cloudRealtimeTimer = setTimeout(async () => {
            const changed = Array.from(cloudTablesChanged); cloudTablesChanged.clear();
            if (changed.length && navigator.onLine && !document.hidden) {
              await syncFromCloud(changed);
            }
          }, 300);
        };
        for (const table of SUPABASE_TABLES) {
          const filter = { event: '*', schema: 'public', table };
          if (table === 'campaign_links') {
            if (!announcementOwner) continue;
            filter.filter = `manager_id=eq.${announcementOwner}`;
          }
          cloudRealtimeChannel.on('postgres_changes', filter, () => onCloudChange(table));
        }
        cloudRealtimeChannel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_notifications' }, loadCitizenNotifications);
        cloudRealtimeChannel.subscribe(status => { if (status === 'SUBSCRIBED') refreshCloudStatus(); });
      }

      async function initializeCloudSync() {
        cloudSyncInitialized = true;
        let ok = false;
        if (cloudClient && navigator.onLine) {
          ok = await syncFromCloud();
          if (!ok && !cloudStateBaseline) cloudStateBaseline = cloudStateRows();
          startCloudRealtime();
        } else if (!cloudStateBaseline) cloudStateBaseline = cloudStateRows();
        if (!cloudSyncInterval) cloudSyncInterval = setInterval(() => {
          if (!initialCloudSyncPending && !document.hidden && navigator.onLine && cloudClient) manualCloudSync(false);
        }, 180000);
        window.addEventListener('online', async () => {
          if (initialCloudSyncPending) return;
          await syncFromCloud();
          startCloudRealtime();
        });
        document.addEventListener('visibilitychange', () => {
          if (!initialCloudSyncPending && !document.hidden && navigator.onLine && cloudClient && Date.now() - lastCloudSyncAt >= 60000) manualCloudSync(false);
        });
        window.addEventListener('offline', refreshCloudStatus);
        refreshCloudStatus();
        return ok;
      }

      function clearInitialCloudSync() {
        clearTimeout(initialCloudSyncTimer);
        initialCloudSyncTimer = null;
        initialCloudSyncPending = false;
      }

      function startInitialCloudSync() {
        clearInitialCloudSync();
        const sync = cloudSyncInitialized ? syncFromCloud() : initializeCloudSync();
        if (navigator.onLine) startCloudRealtime();
        loadCampaignLinks().catch(error => console.warn('Initial campaign_links load failed:', error));
        return sync;
      }

      // ---------- Modals ----------
      const WELCOME_CONFIG = {
        message: 'مرحباً بكم في منصة التمكين المجتمعي لإدارة المساعدات والتدريب والحالات الميدانية.',
        siteUrl: 'https://jalalhmd002-collab.github.io/mwaten/'
      };

      let welcomeAutoCloseTimer = null;

      function renderWelcomeQr() {
        const qrEl = document.getElementById('welcomeQrContainer');
        if (!qrEl) return;
        qrEl.innerHTML = '';
        if (typeof window.QRCode === 'undefined') {
          qrEl.innerHTML = '<span class="text-xs text-slate-500">جارٍ تجهيز الباركود...</span>';
          return;
        }
        const targetUrl = getManagerPortalUrl();
        try {
          new window.QRCode(qrEl, {
            text: targetUrl,
            width: 156,
            height: 156,
            colorDark: '#0f172a',
            colorLight: '#ffffff',
            correctLevel: window.QRCode.CorrectLevel.M
          });
        } catch (error) {
          qrEl.innerHTML = '<span class="text-xs text-slate-500">تعذر توليد الباركود</span>';
        }
      }

      window.addEventListener('tamkeen-qr-loaded', () => {
        if (!document.getElementById('welcomeModal')?.classList.contains('hidden')) renderWelcomeQr();
      });

      function getManagerPortalUrl() {
        const base = WELCOME_CONFIG.siteUrl || 'https://jalalhmd002-collab.github.io/mwaten/';
        const mgrId = getActiveManagerId();
        return `${base}?m=${encodeURIComponent(mgrId)}`;
      }
      function updateWelcomeShareHref() {
        const waBtn = document.getElementById('welcomeWhatsappShareBtn');
        if (waBtn) {
          waBtn.href = 'https://wa.me/?text=' + encodeURIComponent(
            'بوابة التسجيل الذاتي وتحديث بيانات الأسر - منصة التمكين المجتمعي:\n' + getManagerPortalUrl());
        }
      }
      function openWelcomeModal() {
        if (welcomeAutoCloseTimer) { clearTimeout(welcomeAutoCloseTimer); welcomeAutoCloseTimer = null; }
        const msgEl = document.getElementById('welcomeMessageText');
        const urlEl = document.getElementById('welcomeSiteUrlLink');
        const copyBtnText = document.getElementById('welcomeCopyLinkBtnText');
        if (msgEl) msgEl.textContent = (state.customLookups && state.customLookups.welcomeMessage) ? state.customLookups.welcomeMessage : WELCOME_CONFIG.message;
        const targetUrl = getManagerPortalUrl();
        if (urlEl) { urlEl.textContent = targetUrl; }
        updateWelcomeShareHref();
        if (copyBtnText) copyBtnText.textContent = 'نسخ الرابط';
        renderWelcomeQr();
        openModal('welcomeModal');
        welcomeAutoCloseTimer = setTimeout(() => {
          welcomeAutoCloseTimer = null;
          closeModal('welcomeModal');
        }, 30000);
      }

      function syncOpenModalClass() {
        const authenticated = document.body.hasAttribute('data-authenticated');
        const selector = authenticated ? '.modal-backdrop:not(.hidden, [hidden])' : '#loginScreen:not(.hidden, [hidden])';
        const isOpen = Array.from(document.querySelectorAll(selector)).some(el => !el.closest('.hidden, [hidden]'));
        document.documentElement.classList.toggle('has-open-modal', isOpen);
      }

      function openModal(id) {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('hidden');
        syncOpenModalClass();
        el.querySelectorAll('.overflow-y-auto, .overflow-auto').forEach(container => { container.scrollTop = 0; });
      }
      function closeModal(id) {
        const el = document.getElementById(id);
        if (el) {
          el.classList.add('hidden');
          el.querySelectorAll('.list-pagination').forEach(bar => {
            bar.hidden = true;
            listPages.delete(bar);
          });
        }
        syncOpenModalClass();
        if (id === 'addUserModal') document.getElementById('newUserGroupPassword').value = '';
        if (id === 'changePasswordModal') document.getElementById('editUserGroupPassword').value = '';
        if (id === 'confirmDeleteModal') state.pendingConfirmAction = null;
        if (id === 'confirmExportModal') state.pendingExportAction = null;
        if (id === 'profileModal') state.viewingProfileId = null;
        if (id === 'selfRegEditModal') selfRegCardSnapshot = null;
        if (id === 'selfRegPickerModal') selfRegPickerSession = null;
        if (id === 'aidViewModal') state.viewingAidId = null;
        if (id === 'workshopViewModal') state.viewingWorkshopId = null;
        if (id === 'bulkImportModal') state.parsedBulkRows = [];
        if (id === 'welcomeModal' && welcomeAutoCloseTimer) { clearTimeout(welcomeAutoCloseTimer); welcomeAutoCloseTimer = null; }
      }
      function openConfirmModal(title, msg, onConfirm) {
        document.getElementById('confirmDeleteTitle').textContent = title || 'تحذير: تأكيد الحذف';
        document.getElementById('confirmDeleteMsg').textContent = toEnDigits(msg || 'هل أنت متأكد؟');
        state.pendingConfirmAction = onConfirm;
        openModal('confirmDeleteModal');
        document.querySelector('#confirmDeleteModal [data-close-modal]')?.focus({ preventScroll: true });
      }

      // ---------- Navigation & Soft Themes ----------
      const ACTIVE_SCREEN_STORAGE_KEY = 'tamkeen_admin_active_screen';

      function canVisitScreen(tabId) {
        if (!state.currentUser) return false;
        if (typeof tabId !== 'string' || !document.getElementById(`tab-${tabId}`)?.classList.contains('tab-content')) return false;
        const item = document.getElementById(`nav-mobile-${tabId}`);
        if (item?.classList.contains('admin-only')) return state.role === 'admin';
        if (item?.classList.contains('employee-only')) return state.role === 'employee';
        return true;
      }

      function rememberActiveScreen() {
        if (!state.currentUser?.id) return;
        try {
          localStorage.setItem(ACTIVE_SCREEN_STORAGE_KEY, JSON.stringify({
            userId: state.currentUser.id,
            managerId: getActiveManagerId(),
            tabId: state.currentTab,
            recordsSection: state.recordsSection
          }));
        } catch {
          // Navigation still works if browser storage is unavailable.
        }
      }

      function restoredScreen() {
        try {
          const saved = JSON.parse(localStorage.getItem(ACTIVE_SCREEN_STORAGE_KEY));
          if (saved?.userId === state.currentUser?.id &&
              saved.managerId === getActiveManagerId() && canVisitScreen(saved.tabId)) {
            if (saved.tabId === 'records' && Object.hasOwn(recordsSectionRenderers, saved.recordsSection)) {
              return saved.recordsSection;
            }
            return saved.tabId;
          }
        } catch {
          // Invalid or unavailable storage falls back to the dashboard.
        }
        return 'dashboard';
      }

      function showRecordsSection(section) {
        if (!Object.hasOwn(recordsSectionRenderers, section)) return;
        const sectionChanged = state.recordsSection !== section;
        state.recordsSection = section;
        if (state.currentTab === 'records') rememberActiveScreen();
        document.querySelectorAll('#recordsNav [data-records-section]').forEach(button => {
          const selected = button.dataset.recordsSection === section;
          button.setAttribute('aria-pressed', String(selected));
          const panel = document.getElementById(button.getAttribute('aria-controls'));
          panel.classList.toggle('hidden', !selected);
          if (selected && sectionChanged && getResponsiveViewMode() === 'cards') resetToolDrawers(panel, true);
        });
        scheduleActiveTabRender();
      }

      function switchTab(tabId) {
        if (tabId === 'campaign-links') tabId = 'dashboard';
        const legacySection = Object.hasOwn(recordsSectionRenderers, tabId) ? tabId : null;
        if (legacySection) tabId = 'records';
        if (!canVisitScreen(tabId)) tabId = 'dashboard';
        const tabChanged = state.currentTab !== tabId;
        state.currentTab = tabId;
        document.body.classList.toggle('is-approvals-tab', tabId === 'approvals');
        closeAllHeaderMenus();
        closeGlobalActionMenu();
        if (tabId !== 'records') rememberActiveScreen();

        const theme = TAB_THEMES[tabId] || TAB_THEMES.dashboard;
        const header = document.getElementById('appHeader');
        Object.values(TAB_THEMES).forEach(t => header.classList.remove(t.headerBorder));
        header.classList.add(theme.headerBorder);
        document.getElementById('headerIconBox').className = `p-2 rounded-xl border shrink-0 transition-colors cursor-pointer ${theme.iconBg}`;

        const activeTab = document.getElementById(`tab-${tabId}`);
        document.querySelectorAll('.tab-content').forEach(el => el.classList.toggle('hidden', el !== activeTab));
        if (activeTab) {
          if (tabChanged && getResponsiveViewMode() === 'cards') resetToolDrawers(activeTab, true);
        }

        document.querySelectorAll('.nav-btn').forEach(btn => {
          Object.values(TAB_THEMES).forEach(t => t.desktopActive.split(' ').forEach(cls => btn.classList.remove(cls)));
          btn.classList.add('border-transparent', 'text-slate-600', 'font-medium');
          btn.classList.remove('font-bold');
        });
        const activeDesktop = document.getElementById(`nav-desktop-${tabId}`);
        if (activeDesktop) {
          activeDesktop.classList.remove('border-transparent', 'text-slate-600', 'font-medium');
          theme.desktopActive.split(' ').forEach(cls => activeDesktop.classList.add(cls));
          activeDesktop.classList.add('font-bold');
        }

        const servicesTabs = ['beneficiaries', 'aid', 'workshops', 'needy', 'donors'];
        const requestsTabs = ['approvals', 'self-registrations'];
        const svcBtn = document.getElementById('navDropdownServicesBtn');
        const reqBtn = document.getElementById('navDropdownRequestsBtn');
        if (svcBtn) {
          const isSvc = servicesTabs.includes(tabId);
          svcBtn.classList.toggle('border-rose-900', isSvc);
          svcBtn.classList.toggle('text-rose-900', isSvc);
          svcBtn.classList.toggle('font-bold', isSvc);
          svcBtn.classList.toggle('border-transparent', !isSvc);
          svcBtn.classList.toggle('text-slate-700', !isSvc);
        }
        if (reqBtn) {
          const isReq = requestsTabs.includes(tabId);
          reqBtn.classList.toggle('border-rose-900', isReq);
          reqBtn.classList.toggle('text-rose-900', isReq);
          reqBtn.classList.toggle('font-bold', isReq);
          reqBtn.classList.toggle('border-transparent', !isReq);
          reqBtn.classList.toggle('text-slate-700', !isReq);
        }

        document.querySelectorAll('.mobile-nav-btn').forEach(btn => {
          btn.removeAttribute('aria-current');
          Object.values(TAB_THEMES).forEach(t => btn.classList.remove(t.mobileText));
          btn.classList.remove('font-bold');
          btn.classList.add('text-slate-500', 'font-medium');
        });
        const activeMobile = document.getElementById(`nav-mobile-${tabId}`);
        if (activeMobile) {
          activeMobile.setAttribute('aria-current', 'page');
          activeMobile.classList.remove('text-slate-500', 'font-medium');
          activeMobile.classList.add(theme.mobileText, 'font-bold');
        }
        document.querySelectorAll('.emp-bottom-nav-btn').forEach(btn => {
          Object.values(TAB_THEMES).forEach(t => btn.classList.remove(t.mobileText));
          btn.classList.remove('border-emerald-600', 'border-teal-600', 'border-sky-600', 'border-amber-600', 'border-rose-600', 'border-rose-900', 'border-purple-600', 'border-violet-600');
          btn.classList.add('border-transparent', 'text-slate-600');
        });
        const activeEmpBottom = document.getElementById(`nav-emp-bottom-${tabId}`);
        if (activeEmpBottom) {
          activeEmpBottom.classList.remove('border-transparent', 'text-slate-600');
          activeEmpBottom.classList.add(theme.mobileText, theme.desktopActive.split(' ')[0]);
        }

        if (tabId === 'records') showRecordsSection(legacySection || state.recordsSection);
        else scheduleActiveTabRender();
      }


      const BELL_MESSAGES_KEY = 'bellMessages';
      let citizenNotifications = [];
      let renderedBellMessages = '';
      let clearedBellView = null;

      function mergeBellMessageRows(messages, rows) {
        let changed = false;
        if (!Array.isArray(rows)) return changed;
        for (const row of rows) {
          if (row?.requestType !== 'employee_note' || row.id == null ||
              typeof row.newData?.noteContent !== 'string') continue;
          const id = String(row.id);
          const previous = messages.get(id);
          if (!previous || (Date.parse(row.submittedAt) || 0) > (Date.parse(previous.submittedAt) || 0)) {
            messages.set(id, row);
            changed = true;
          }
        }
        return changed;
      }

      async function rememberBellMessages(rows) {
        const storageKey = 'app_data_' + BELL_MESSAGES_KEY;
        const changed = mergeBellMessageRows(state.bellMessages, rows);
        const recovered = mergeBellMessageRows(state.bellMessages, lsGetSafe(storageKey));
        if (!changed && !recovered) return;
        const snapshot = [...state.bellMessages.values()];
        lsSetSafe(storageKey, snapshot);
        try {
          const db = await openOfflineDB();
          await new Promise((resolve, reject) => {
            // Merge inside the write transaction so tabs cannot replace each other's messages.
            const tx = db.transaction('app_data', 'readwrite');
            const store = tx.objectStore('app_data');
            const request = store.get(BELL_MESSAGES_KEY);
            request.onsuccess = () => {
              const stored = new Map();
              mergeBellMessageRows(stored, request.result?.value);
              mergeBellMessageRows(stored, snapshot);
              store.put({ key: BELL_MESSAGES_KEY, value: [...stored.values()] });
            };
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error);
          });
        } catch (error) {
          console.warn('Unable to save the bell archive to IndexedDB:', error);
        }
      }

      function scopeBellMessageQuery(query, user) {
        // Preserve ordinary requests while downloading only the current account's message scope.
        if (user?.role === 'employee') {
          return query.or(`request_type.neq.employee_note,submitted_by_id.eq.${JSON.stringify(String(user.id))}`);
        }
        if (isSuperAdmin()) return query.or('request_type.neq.employee_note,manager_id.eq.main,manager_id.is.null');
        if (canManageCitizenRequests()) return query;
        return query.neq('request_type', 'employee_note');
      }

      function updateRoleUI() {
        const isAdmin = state.role === 'admin';
        const superAdm = isSuperAdmin();
        document.getElementById('benImportFromSelfRegBtn').classList.toggle('hidden', !canManageCitizenRequests());
        if (selfRegPickerSession && !canUseSelfRegPicker()) closeModal('selfRegPickerModal');
        const activeRoleText = document.getElementById('activeRoleText');
        if (activeRoleText) {
          const name = state.currentUser ? state.currentUser.fullName : (isAdmin ? 'مدير النظام' : 'موظف');
          activeRoleText.textContent = name;
        }
        document.querySelectorAll('.admin-only').forEach(el => {
          el.classList.toggle('hidden', !isAdmin);
        });
        document.querySelectorAll('.super-admin-only').forEach(el => {
          el.classList.toggle('hidden', !superAdm);
        });
        if (!superAdm) clearManagerFilters();
        document.querySelectorAll('.employee-only').forEach(el => {
          el.classList.toggle('hidden', isAdmin);
        });
        document.getElementById('mobileMenuLogoutBtn')?.classList.toggle('hidden', !state.currentUser);
        const loginBtnTxt = document.getElementById('mobileMenuLoginBtnText');
        if (loginBtnTxt) loginBtnTxt.textContent = state.currentUser ? 'تبديل الحساب' : 'تسجيل الدخول';
        document.body.classList.add('pb-24', 'md:pb-6');
        updatePendingBadges();
      }

      let activeTabRenderFrame = null;
      function scheduleActiveTabRender() {
        if (activeTabRenderFrame !== null) return;
        activeTabRenderFrame = requestAnimationFrame(() => {
          activeTabRenderFrame = null;
          if (!document.body.hasAttribute('data-authenticated')) return;
          renderActiveTab();
          if (initialCloudSyncPending && initialCloudSyncTimer === null) {
            const generation = authGeneration;
            initialCloudSyncTimer = setTimeout(() => {
              if (generation !== authGeneration || !cloudClient) return;
              startInitialCloudSync().catch(error => console.warn('Background cloud initialization failed:', error));
            }, 5000);
          }
        });
      }

      function renderActiveTab() {
        switch (state.currentTab) {
          case 'dashboard': renderDashboard(); renderCampaignLinksView(); break;
          case 'beneficiaries': syncCreatorFilterDropdown(); renderBeneficiaries(); break;
          case 'aid': renderAidView(); break;
          case 'workshops': renderWorkshops(); break;
          case 'needy': renderNeedyView(); break;
          case 'donors': renderDonorsView(); break;
          case 'sync':
          case 'addons': renderAddons(); break;
          case 'self-registrations': renderSelfRegistrationsView(); break;
          case 'approvals': renderApprovalsView(); break;
          case 'records': recordsSectionRenderers[state.recordsSection]?.(); break;
          case 'my-requests': renderMyRequestsView(); break;
          case 'users': renderUsersView(); break;
          case 'backup': void refreshCloudStatus(); break;
        }
      }

      function refreshAllViews() {
        updatePendingBadges();
        scheduleActiveTabRender();
        const picker = document.getElementById('selfRegPickerModal');
        if (picker && !picker.classList.contains('hidden') && canUseSelfRegPicker()) renderSelfRegPicker();
      }

      async function handleLoginSubmit(e) {
        e.preventDefault();
        const submit = document.getElementById('loginSubmitBtn');
        if (submit.disabled || state.currentUser || pendingPasswordChange) return;
        submit.disabled = true;
        try {
          await verifyLogin();
        } catch (error) {
          const errEl = document.getElementById('loginErrorMsg');
          errEl.textContent = 'تعذر تسجيل الدخول. تأكد من فتح المنصة عبر اتصال آمن.';
          errEl.classList.remove('hidden');
        } finally {
          submit.disabled = false;
        }
      }

      async function verifyLogin() {
        const errEl = document.getElementById('loginErrorMsg');
        errEl.classList.add('hidden');
        const username = document.getElementById('loginUsername').value.trim();
        const password = document.getElementById('loginPassword').value;
        const pwdHash = await hashPassword(password);

        const showLoginError = (message = 'اسم المستخدم أو كلمة المرور غير صحيحة.') => {
          errEl.textContent = message;
          errEl.classList.remove('hidden');
        };
        const inactiveMessage = 'تم إيقاف هذا الحساب من قبل مدير النظام.';
        const unavailableMessage = 'تعذر التحقق من بيانات الدخول.';
        const localUser = state.usersList.find(u => u.username === username);

        if (navigator.onLine && supabaseClient) {
          let result;
          try {
            result = await supabaseClient.rpc('verify_app_login', {
              p_username: username,
              p_password_hash: pwdHash
            });
          } catch (error) {
            result = { error };
          }
          const { data, error, status } = result;
          if (!error) {
            if (data?.ok === true && data.user) {
              const profile = data.user;
              const user = fromCloudRow('app_users', {
                ...profile,
                full_name: profile.fullName ?? profile.full_name,
                manager_id: profile.managerId ?? profile.manager_id,
                region_name: profile.regionName ?? profile.region_name,
                max_staff: profile.maxStaff ?? profile.max_staff,
                campaign_title: profile.campaignTitle ?? profile.campaign_title,
                is_active: profile.isActive ?? profile.is_active,
                created_at: profile.createdAt ?? profile.created_at
              });
               await finishVerifiedLogin({ ...user, passwordHash: pwdHash }, true);
              return;
            }
            if (!localUser?.localOnly || data?.reason !== 'invalid_credentials') {
              if (data?.reason === 'inactive') showLoginError(inactiveMessage);
              else if (data?.reason === 'invalid_credentials') showLoginError();
              else showLoginError(unavailableMessage);
              return;
            }
          } else {
            const networkError = status === 0 || (!status && (error.name === 'NetworkError' ||
              /failed to fetch|fetch failed|network ?error|network request failed|load failed/i.test(error.message || '')));
            if (navigator.onLine && error.code !== 'PGRST202' && !networkError) {
              showLoginError(unavailableMessage);
              return;
            }
          }
        }

        if (!localUser || pwdHash !== localUser.passwordHash) {
          showLoginError();
          return;
        }
        if (localUser.isActive === false) {
          showLoginError(inactiveMessage);
          return;
        }
        await finishVerifiedLogin(localUser, false);
      }

      async function finishVerifiedLogin(user, verifiedOnline) {
        if (user.passwordHash === defaultPasswordHash) {
          if (!verifiedOnline && !user.localOnly) {
            const errorBox = document.getElementById('loginErrorMsg');
            errorBox.textContent = 'اتصل بالإنترنت لتغيير كلمة المرور الافتراضية لهذا الحساب.';
            errorBox.classList.remove('hidden');
            return;
          }
          pendingPasswordChange = { user, verifiedOnline };
          document.getElementById('loginForm').reset();
          document.getElementById('loginForm').hidden = true;
          document.getElementById('initialPasswordForm').hidden = false;
          document.getElementById('initialNewPassword').focus();
          return;
        }
        await completeUserLogin(user);
      }

      function resetInitialPasswordForm() {
        pendingPasswordChange = null;
        const form = document.getElementById('initialPasswordForm');
        form.reset();
        form.hidden = true;
        document.getElementById('initialPasswordError').hidden = true;
        document.getElementById('loginForm').hidden = false;
      }

      async function handleInitialPasswordSubmit(e) {
        e.preventDefault();
        const submit = document.getElementById('initialPasswordSubmitBtn');
        if (!pendingPasswordChange || submit.disabled) return;
        const { user, verifiedOnline } = pendingPasswordChange;
        const password = document.getElementById('initialNewPassword').value;
        const errorBox = document.getElementById('initialPasswordError');
        if (password.trim().length < 12 || password !== document.getElementById('initialConfirmPassword').value) {
          errorBox.textContent = 'أدخل كلمة مرور مطابقة في الحقلين بطول 12 حرفاً على الأقل.';
          errorBox.hidden = false;
          return;
        }

        const cancel = document.getElementById('initialPasswordCancelBtn');
        submit.disabled = cancel.disabled = true;
        errorBox.hidden = true;
        try {
          const passwordHash = await hashPassword(password);
          if (verifiedOnline) {
            const { data, error } = await supabaseClient.from('app_users').update({ password_hash: passwordHash })
              .eq('id', user.id).eq('password_hash', defaultPasswordHash).eq('is_active', true).select('id').maybeSingle();
            if (error || !data) throw new Error('Password update was not confirmed');
          }
          const updated = { ...user, passwordHash, localOnly: !verifiedOnline };
          const accounts = [...state.usersList.filter(account => account.id !== user.id), updated];
          const persisted = await idbSet('app_data', 'usersList', accounts);
          if (!verifiedOnline && !persisted) {
            const cached = await idbGet('app_data', 'usersList');
            if (!cached?.some(account => account.id === user.id && account.passwordHash === passwordHash)) {
              throw new Error('Password update was not stored');
            }
          }
          await completeUserLogin(updated);
        } catch (error) {
          errorBox.textContent = 'تعذر تأكيد حفظ كلمة المرور الجديدة. أعد المحاولة أو ارجع إلى تسجيل الدخول.';
          errorBox.hidden = false;
        } finally {
          submit.disabled = cancel.disabled = false;
        }
      }

      function getSessionRole(user) {
        return user.role === 'admin' || user.role === 'regional_manager' ? 'admin' : 'employee';
      }

      function readBrowserSessionToken() {
        try { return localStorage.getItem(SESSION_STORAGE_KEY); }
        catch { return null; }
      }

      async function readBrowserSession() {
        const token = readBrowserSessionToken();
        if (!token) return null;
        const [session, accounts] = await Promise.all([
          idbGet('auth_session', AUTH_SESSION_KEY, { mirror: false }),
          idbGet('app_data', 'usersList', { mirror: false })
        ]);
        if (session?.token !== token || token !== readBrowserSessionToken() || !Array.isArray(accounts)) return null;
        const user = accounts.find(account => account?.id === session.userId);
        return user && user.isActive !== false && ['admin', 'regional_manager', 'employee'].includes(user.role)
          ? { user, token } : null;
      }

      async function persistBrowserSession(userId, generation) {
        const token = Array.from(window.crypto.getRandomValues(new Uint8Array(24)), byte => byte.toString(16).padStart(2, '0')).join('');
        if (!await idbSet('auth_session', AUTH_SESSION_KEY, { token, userId }, { mirror: false }) || generation !== authGeneration) return;
        try {
          localStorage.setItem(SESSION_STORAGE_KEY, token);
          currentSessionToken = token;
        } catch { /* Sign-in still works for the current page. */ }
      }

      async function completeUserLogin(userObj, { sessionToken = null } = {}) {
        const generation = ++authGeneration;
        clearInitialCloudSync();
        resetInitialPasswordForm();
        if (!userObj.managerId) userObj.managerId = 'main';
        if (state.currentUser?.id !== userObj.id) {
          citizenNotifications = [];
          clearedBellView = null;
          document.getElementById('citizenBellMenu').classList.add('hidden');
          document.getElementById('citizenBellBtn').setAttribute('aria-expanded', 'false');
          document.getElementById('citizenBellList').replaceChildren();
          renderedBellMessages = '';
        }
        state.currentUser = userObj;
        state.role = getSessionRole(userObj);
        cloudClient = userObj.localOnly ? null : supabaseClient;
        initialCloudSyncPending = Boolean(cloudClient);
        const accountIndex = state.usersList.findIndex(user => user.id === userObj.id);
        if (accountIndex < 0) state.usersList.push(userObj);
        else state.usersList[accountIndex] = userObj;
        redactOtherPasswordHashes();
        const storedAccount = !sessionToken && await idbSet('app_data', 'usersList', state.usersList);
        if (generation !== authGeneration) return;
        if (sessionToken) {
          if (readBrowserSessionToken() !== sessionToken) { lockManagerApp(); return; }
          currentSessionToken = sessionToken;
        } else if (storedAccount) {
          await persistBrowserSession(userObj.id, generation);
          if (generation !== authGeneration) return;
        }
        document.getElementById('loginForm').reset();
        syncAllDynamicDropdowns();
        document.body.setAttribute('data-authenticated', '');
        syncOpenModalClass();
        updateRoleUI();
        applyResponsiveViewModes(false);
        state.recordsSection = 'admin-actions';
        switchTab(restoredScreen());
        window.scrollTo(0, 0);
        // Capture a baseline so edits made during the delay enter the local sync queue.
        if (cloudClient && !cloudStateBaseline) cloudStateBaseline = cloudStateRows();
        showToast(`مرحباً بك، ${userObj.fullName}`);
      }

      function handleLogout() {
        try { localStorage.removeItem(SESSION_STORAGE_KEY); } catch { /* Clear the IndexedDB session as well. */ }
        void idbSet('auth_session', AUTH_SESSION_KEY, null, { mirror: false });
        lockManagerApp();
      }

      function lockManagerApp() {
        void flushPendingStateSave();
        ++authGeneration;
        currentSessionToken = null;
        document.body.removeAttribute('data-authenticated');
        state.currentUser = null;
        state.role = null;
        clearManagerFilters();
        if (cloudClient && cloudRealtimeChannel) void cloudClient.removeChannel(cloudRealtimeChannel);
        cloudRealtimeChannel = null;
        clearInitialCloudSync();
        clearTimeout(cloudRealtimeTimer);
        cloudTablesChanged.clear();
        cloudClient = null;
        cloudStateBaseline = null;
        closeAllHeaderMenus();
        closeGlobalActionMenu();
        if (activeTabRenderFrame !== null) cancelAnimationFrame(activeTabRenderFrame);
        activeTabRenderFrame = null;
        listPages = new WeakMap();
        document.querySelectorAll('.list-pagination').forEach(bar => { bar.hidden = true; });
        document.querySelectorAll('[data-modal]').forEach(modal => closeModal(modal.id));
        syncOpenModalClass();
        resetInitialPasswordForm();
        document.getElementById('loginForm').reset();
        document.getElementById('loginErrorMsg').classList.add('hidden');
        document.getElementById('loginUsername').focus();
      }

      let selfRegCardSnapshot = null;

      // ---------- Dashboard ----------
      function renderDashboard() {
        if (state.currentTab !== 'dashboard') return;
        document.getElementById('statTotalBeneficiaries').textContent = String(state.beneficiaries.length);
        const currentMonth = new Date().toISOString().slice(0, 7);
        document.getElementById('statMonthAid').textContent = String(state.aidRecords.filter(a => a.date && a.date.startsWith(currentMonth)).length);
        document.getElementById('statTotalAidSub').innerHTML = `إجمالي الكل: <span class="num-en font-bold">${state.aidRecords.length}</span>`;
        document.getElementById('statTotalWorkshops').textContent = String(state.workshops.length);

        const trainedSet = new Set();
        state.workshops.forEach(w => { if (Array.isArray(w.attendeeIds)) w.attendeeIds.forEach(id => trainedSet.add(id)); });
        document.getElementById('statTrainedBeneficiaries').textContent = String(trainedSet.size);


        const recentAidEl = document.getElementById('recentAidList');
        const recentAids = state.aidRecords.slice(-4).reverse();
        recentAidEl.innerHTML = recentAids.length === 0
          ? '<p class="text-xs text-slate-400 py-3 text-center">لا توجد عمليات توزيع مسجلة بعد.</p>'
          : recentAids.map(item => `
              <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <div><p class="font-bold text-slate-800">${escapeHtml(item.beneficiaryName)}</p><p class="text-[11px] text-slate-500">${escapeHtml(item.description)}</p></div>
                <div class="text-left shrink-0"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${item.type === 'مادية' ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'}">${escapeHtml(item.type)}</span><span class="block text-[10px] text-slate-400 mt-1 num-en">${escapeHtml(item.date)}</span></div>
              </div>`).join('');

        const recentWsEl = document.getElementById('recentWorkshopsList');
        const recentWs = state.workshops.slice(-3).reverse();
        recentWsEl.innerHTML = recentWs.length === 0
          ? '<p class="text-xs text-slate-400 py-3 text-center">لا توجد تدريب مسجلة.</p>'
          : recentWs.map(w => {
              const cnt = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : w.attendeeCount;
              return `
                <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs flex items-center justify-between gap-2">
                  <div><h5 class="font-bold text-slate-800">${escapeHtml(w.title)}</h5><p class="text-[11px] text-slate-500">المدرب: ${escapeHtml(w.trainer)} | المكان: ${escapeHtml(w.location || 'قاعة الجمعية')}</p></div>
                  <div class="text-left shrink-0"><span class="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold text-[10px] num-en">${cnt} مشارك</span><span class="block text-[10px] text-slate-400 mt-1 num-en">${escapeHtml(w.date)}</span></div>
                </div>`;
            }).join('');
      }

      let selfRegPickerSession = null;

      function clearPersonSelections() {
        state.selectedBeneficiaryIds.clear();
        state.selectedNeedyIds.clear();
        renderBeneficiaries();
        renderNeedyView();
      }

      function printModalCard(modalId, docTitle) {
        const modalEl = document.getElementById(modalId);
        if (!modalEl) return;
        const bodyClone = modalEl.querySelector('.overflow-y-auto').cloneNode(true);
        modalEl.querySelectorAll('.list-pagination').forEach(bar => listPages.get(bar)?.expandForPrint?.(bodyClone));
        bodyClone.querySelectorAll('.no-print').forEach(el => el.remove());
        bodyClone.querySelectorAll('select').forEach(sel => {
          const span = document.createElement('span');
          span.textContent = sel.value || '-';
          sel.replaceWith(span);
        });

        const printHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(docTitle)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    @page { size: A4; margin: 12mm; }
    * { font-family: 'Cairo', Tahoma, Arial, sans-serif; box-sizing: border-box; font-weight:400; }
    body { margin: 0; padding: 12px; color: #1e293b; direction: rtl; background: #fff; font-size: 12px; line-height: 1.5; }
    .print-header { text-align: center; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 10px; margin-bottom: 14px; }
    .print-header h1 { margin: 0; font-size: 17px; color: #0f172a; }
    .print-header p { margin: 4px 0 0; font-size: 11px; color: #64748b; }
    h3, h4 { margin: 10px 0 6px; font-size: 14px; color: #0f172a; page-break-after: avoid; break-after: avoid; }
    p { margin: 4px 0; }
    .flex { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .rounded-xl { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; }
    .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .col-span-2 { grid-column: span 2 / span 2; }
    .block { display: block; color: #64748b; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; margin-bottom: 12px; font-size: 11.5px; page-break-inside: avoid; break-inside: avoid; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: right; white-space: nowrap; vertical-align: middle; }
    th.text-center, td.text-center { text-align: center !important; }
    th { font-weight: 700 !important; border-top: 1px solid #94a3b8; border-bottom: 2px solid #94a3b8; color: #0f172a; background: transparent; }
    .hidden { display: none !important; }
    .num-en { font-family: 'Inter', 'Cairo', sans-serif; direction: ltr; display: inline-block; unicode-bidi: isolate; }
    td.num-en, th.num-en { display: table-cell !important; direction: rtl; text-align: right; }
    button { border: none; background: transparent; font-weight: 400; color: inherit; padding: 0; }
  </style>
</head>
<body>
  <div class="print-header">
    <h1>منصة التمكين المجتمعي - الجمعية الخيرية</h1>
    <p>${escapeHtml(docTitle)} | تاريخ الطباعة: ${todayISO()}</p>
  </div>
  ${bodyClone.innerHTML}
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };<\/script>
</body>
</html>`;

        const win = window.open('', '_blank', 'width=900,height=700');
        if (win) {
          win.document.open();
          win.document.write(printHtml);
          win.document.close();
          win.focus();
          showToast('تم فتح نافذة الطباعة');
        } else {
          document.body.classList.add('printing-modal');
          modalEl.classList.add('print-target-modal');
          try { window.print(); } catch (e) {}
          setTimeout(() => {
            document.body.classList.remove('printing-modal');
            modalEl.classList.remove('print-target-modal');
          }, 500);
          triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `${docTitle.replace(/\s+/g, '_')}_${todayISO()}.html`);
          showToast('تم تنزيل نسخة جاهزة للطباعة');
        }
      }

      function getWorkspaceUniqueValues(items, extractor) {
        const mgrId = getActiveManagerId();
        const superAdm = isSuperAdmin();
        const set = new Set();
        (items || []).forEach(it => {
          if (!it || (!superAdm && (it.managerId || 'main') !== mgrId)) return;
          const v = (extractor(it) || '').trim();
          if (v) set.add(v);
        });
        return Array.from(set);
      }
      function fillDatalist(id, ...arrays) {
        const el = document.getElementById(id);
        if (!el) return;
        const seen = new Set();
        const opts = [];
        arrays.forEach(arr => {
          (arr || []).forEach(v => {
            const clean = (v || '').trim();
            if (!clean) return;
            const key = clean.toLowerCase();
            if (!seen.has(key)) {
              seen.add(key);
              opts.push(`<option value="${escapeHtml(clean)}"></option>`);
            }
          });
        });
        el.innerHTML = opts.join('');
      }
      function syncAllDynamicDropdowns() {
        syncDonorDropdowns();
        const lk = state.customLookups || DEFAULT_LOOKUPS;
        const fillSel = (id, items, extraBefore = [], extraAfter = []) => {
          const el = document.getElementById(id);
          if (!el) return;
          const prev = el.value;
          const opts = [...extraBefore, ...items.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`), ...extraAfter];
          el.innerHTML = opts.join('');
          if (prev && Array.from(el.options).some(o => o.value === prev)) el.value = prev;
        };

        fillSel('benFilterHealth', lk.health || [], ['<option value="all">كل الحالات الصحية</option>'], ['<option value="custom">حالات خاصة / مخصصة</option>']);
        fillSel('benFilterEdu', lk.education || [], ['<option value="all">كل المستويات التعليمية</option>'], ['<option value="custom">شهادات وتخصصات مخصصة</option>']);
        fillSel('benMaritalStatus', lk.marital || [], ['<option value="">-- غير محدد --</option>']);
        fillDatalist(
          'aidTypesDatalist',
          DEFAULT_LOOKUPS.aidType,
          lk.aidType,
          getWorkspaceUniqueValues(state.aidRecords, a => a.type)
        );
        fillSel('bulkAidType', lk.aidType || [], ['<option value="">-- غير محدد --</option>']);
        fillSel('tplType', lk.aidType || [], ['<option value="">-- غير محدد --</option>']);
        fillSel('addonsTypeFilter', lk.aidType || [], ['<option value="all">كل التصنيفات</option>']);
        fillSel('needyDifficultyFilter', lk.difficulty || [], ['<option value="all">كل درجات الصعوبة</option>']);

        const repPreset = document.getElementById('repFilterPresetEduHealth');
        if (repPreset) {
          const prev = repPreset.value;
          repPreset.innerHTML = `<option value="all">خيارات شائعة (كل البنود)...</option>
            <optgroup label="الوضع الصحي">${(lk.health || []).map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('')}</optgroup>
            <optgroup label="الحالة الاجتماعية">${(lk.marital || []).map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('')}</optgroup>
            <optgroup label="المستوى التعليمي">${(lk.education || []).map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('')}</optgroup>`;
          if (prev && Array.from(repPreset.options).some(o => o.value === prev)) repPreset.value = prev;
        }
      }

      // ---------- Events ----------
      const desktopSidebar = window.matchMedia('(min-width: 768px)');

      function resetHeaderNavigation() {
        document.getElementById('headerNavDropdown')?.classList.toggle('hidden', !desktopSidebar.matches);
        document.getElementById('headerIconBox')?.setAttribute('aria-expanded', 'false');
      }

      function closeMobileHeaderDropdown() {
        if (!desktopSidebar.matches) resetHeaderNavigation();
      }

      function closeAllHeaderMenus(exceptMenuId = null) {
        if (exceptMenuId !== 'headerNavDropdown') closeMobileHeaderDropdown();
        [
          ['navDropdownServicesMenu', 'navDropdownServicesBtn'],
          ['navDropdownRequestsMenu', 'navDropdownRequestsBtn'],
          ['citizenBellMenu', 'citizenBellBtn']
        ].forEach(([menuId, btnId]) => {
          if (menuId === exceptMenuId) return;
          document.getElementById(menuId)?.classList.add('hidden');
          document.getElementById(btnId)?.setAttribute('aria-expanded', 'false');
        });
      }

      function bindEvents() {
        resetHeaderNavigation();
        desktopSidebar.addEventListener('change', resetHeaderNavigation);
        document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
          if (typeof window.__tamkeenToggleTheme === 'function') {
            const mode = window.__tamkeenToggleTheme();
            showToast(mode === 'dark' ? 'تم تفعيل الوضع السكني الداكن' : 'تم تفعيل الوضع الفاتح');
          }
        });
        // PWA Install Buttons
        document.getElementById('headerPwaInstallBtn')?.addEventListener('click', triggerPwaInstallFlow);
        document.getElementById('mobileMenuInstallBtn')?.addEventListener('click', () => {
          closeMobileHeaderDropdown();
          triggerPwaInstallFlow();
        });
        document.getElementById('pwaBannerInstallActionBtn')?.addEventListener('click', triggerPwaInstallFlow);
        document.getElementById('pwaBannerDismissBtn')?.addEventListener('click', () => {
          sessionStorage.setItem('tamkeen_pwa_banner_dismissed', '1');
          document.getElementById('pwaInstallBanner')?.classList.add('hidden');
        });

        document.addEventListener('click', (e) => {
          const drawerBtn = e.target.closest('[data-toggle-drawer]');
          if (drawerBtn) {
            const drawer = document.getElementById(drawerBtn.getAttribute('aria-controls'));
            if (drawer) setToolDrawerExpanded(drawerBtn, drawer, drawer.classList.contains('hidden'));
            return;
          }
          const menuTrigger = e.target.closest('[data-menu-actions]');
          if (menuTrigger) {
            e.stopPropagation();
            const actions = JSON.parse(decodeURIComponent(menuTrigger.dataset.menuActions));
            openGlobalActionMenu(menuTrigger, actions);
            return;
          }
          if (!e.target.closest('#globalActionMenu')) closeGlobalActionMenu();

          if (handleRegistrantNotifications(e)) return;

          const headerToggle = e.target.closest('#headerIconBox');
          if (headerToggle) {
            if (desktopSidebar.matches) return;
            e.stopPropagation();
            const dd = document.getElementById('headerNavDropdown');
            closeAllHeaderMenus('headerNavDropdown');
            if (dd) {
              const willShow = dd.classList.contains('hidden');
              dd.classList.toggle('hidden', !willShow);
              headerToggle.setAttribute('aria-expanded', willShow ? 'true' : 'false');
            }
            return;
          }
          const svcToggle = e.target.closest('#navDropdownServicesBtn');
          if (svcToggle) {
            e.stopPropagation();
            const dd = document.getElementById('navDropdownServicesMenu');
            closeAllHeaderMenus('navDropdownServicesMenu');
            if (dd) {
              const willShow = dd.classList.contains('hidden');
              dd.classList.toggle('hidden', !willShow);
              svcToggle.setAttribute('aria-expanded', willShow ? 'true' : 'false');
            }
            return;
          }
          const reqToggle = e.target.closest('#navDropdownRequestsBtn');
          if (reqToggle) {
            e.stopPropagation();
            const dd = document.getElementById('navDropdownRequestsMenu');
            closeAllHeaderMenus('navDropdownRequestsMenu');
            if (dd) {
              const willShow = dd.classList.contains('hidden');
              dd.classList.toggle('hidden', !willShow);
              reqToggle.setAttribute('aria-expanded', willShow ? 'true' : 'false');
            }
            return;
          }
          if (!e.target.closest('#headerNavDropdown, #navDropdownServicesMenu, #navDropdownRequestsMenu, #citizenBellMenu')) {
            closeAllHeaderMenus();
          }
          const tabBtn = e.target.closest('[data-tab]');
          if (tabBtn) {
            switchTab(tabBtn.dataset.tab);
            return;
          }
          const togglePwdBtn = e.target.closest('[data-toggle-pwd]');
          if (togglePwdBtn) {
            const targetInput = document.getElementById(togglePwdBtn.dataset.togglePwd);
            if (targetInput) targetInput.type = targetInput.type === 'password' ? 'text' : 'password';
            return;
          }
          const closeBtn = e.target.closest('[data-close-modal]');
          if (closeBtn) { closeModal(closeBtn.dataset.closeModal); return; }
          if (e.target.classList.contains('modal-backdrop') && (e.target.dataset.modal === 'customSelectModal' || e.target.dataset.modal === 'welcomeModal')) { closeModal(e.target.dataset.modal); return; }

          if (handleOperationShortcuts(e)) return;
          if (e.target.closest('input, select, option, textarea')) return;
          const actionEl = e.target.closest('[data-action]');
          if (!actionEl) return;
          closeGlobalActionMenu();
          const action = actionEl.dataset.action, id = actionEl.dataset.id;
          if (handleOperationsAction(action, id)) return;
          if (handleRegistrantAction(action, id, actionEl)) return;
          if (action === 'chg-user-pwd' || action === 'delete-user' || action === 'toggle-user-active') handleUserAction(action, id);
        });

        document.addEventListener('change', (e) => {
          if (handleRegistrantSelectionChange(e)) return;
          handleOperationsSelectionChange(e);
        });

        let activeCustomSelectEl = null;
        function openLightSelectModal(selectEl) {
          if (!selectEl || selectEl.disabled) return;
          activeCustomSelectEl = selectEl;
          const lbl = selectEl.dataset.selectTitle || selectEl.closest('div')?.querySelector('label')?.textContent?.replace('*', '').trim() || 'اختر من القائمة';
          document.getElementById('customSelectTitle').textContent = lbl;
          const listEl = document.getElementById('customSelectOptionsList');
          const currentVal = selectEl.value;
          const itemsHtml = [];
          Array.from(selectEl.children).forEach(child => {
            if (child.tagName === 'OPTGROUP') {
              itemsHtml.push(`<div class="px-3 py-1.5 text-[11px] font-bold text-slate-500 bg-slate-50">${escapeHtml(child.label || '')}</div>`);
              Array.from(child.children).forEach(opt => {
                if (opt.hidden || opt.classList.contains('hidden')) return;
                const isSel = opt.value === currentVal;
                itemsHtml.push(`<button type="button" data-custom-opt-val="${escapeHtml(opt.value)}" class="custom-select-opt w-full px-4 py-3 text-right flex items-center justify-between gap-2 hover:bg-slate-50 transition ${isSel ? 'bg-emerald-50/70 text-emerald-800' : 'text-slate-800'}"><span>${escapeHtml(opt.textContent)}</span><span class="w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${isSel ? 'border-emerald-600' : 'border-slate-300'}">${isSel ? '<span class="w-2 h-2 rounded-full bg-emerald-600"></span>' : ''}</span></button>`);
              });
            } else if (child.tagName === 'OPTION') {
              if (child.hidden || child.classList.contains('hidden')) return;
              const isSel = child.value === currentVal;
              itemsHtml.push(`<button type="button" data-custom-opt-val="${escapeHtml(child.value)}" class="custom-select-opt w-full px-4 py-3 text-right flex items-center justify-between gap-2 hover:bg-slate-50 transition ${isSel ? 'bg-emerald-50/70 text-emerald-800' : 'text-slate-800'}"><span>${escapeHtml(child.textContent)}</span><span class="w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${isSel ? 'border-emerald-600' : 'border-slate-300'}">${isSel ? '<span class="w-2 h-2 rounded-full bg-emerald-600"></span>' : ''}</span></button>`);
            }
          });
          listEl.innerHTML = itemsHtml.join('');
          openModal('customSelectModal');
        }
        document.addEventListener('mousedown', (e) => {
          const sel = e.target.closest('select');
          if (!sel) return;
          e.preventDefault();
          openLightSelectModal(sel);
        });
        document.getElementById('customSelectOptionsList').addEventListener('click', (e) => {
          const optBtn = e.target.closest('[data-custom-opt-val]');
          if (!optBtn || !activeCustomSelectEl) return;
          activeCustomSelectEl.value = optBtn.dataset.customOptVal;
          activeCustomSelectEl.dispatchEvent(new Event('change', { bubbles: true }));
          activeCustomSelectEl = null;
          closeModal('customSelectModal');
        });

        document.addEventListener('keydown', (e) => {
          if (e.key !== 'Escape') return;
          closeGlobalActionMenu();
          const openModals = Array.from(document.querySelectorAll('.modal-backdrop:not(.hidden)'));
          if (!openModals.length) return;
          openModals.sort((a, b) => (parseInt(getComputedStyle(b).zIndex, 10) || 0) - (parseInt(getComputedStyle(a).zIndex, 10) || 0));
          closeModal(openModals[0].id);
        });
        window.addEventListener('scroll', closeGlobalActionMenu, true);


        document.getElementById('loginForm').addEventListener('submit', handleLoginSubmit);

        document.getElementById('initialPasswordForm').addEventListener('submit', handleInitialPasswordSubmit);
        document.getElementById('initialPasswordCancelBtn').addEventListener('click', resetInitialPasswordForm);
        document.getElementById('headerLogoutBtn')?.addEventListener('click', handleLogout);
        document.getElementById('mobileMenuLoginBtn')?.addEventListener('click', () => {
          closeMobileHeaderDropdown();
          handleLogout();
        });
        document.getElementById('mobileMenuLogoutBtn').addEventListener('click', handleLogout);
        document.getElementById('recordsNav').addEventListener('click', e => {
          const button = e.target.closest('[data-records-section]');
          if (button) showRecordsSection(button.dataset.recordsSection);
        });

        document.getElementById('confirmDeleteExecuteBtn').addEventListener('click', () => {
          const action = state.pendingConfirmAction;
          closeModal('confirmDeleteModal');
          if (typeof action === 'function') action();
        });
        document.getElementById('resetBenFiltersBtn').addEventListener('click', () => {
          document.getElementById('beneficiarySearchInput').value = '';
          if (document.getElementById('benFilterCampaign')) document.getElementById('benFilterCampaign').value = 'all';
          document.getElementById('benFilterHealth').value = 'all';
          if (document.getElementById('benFilterEdu')) document.getElementById('benFilterEdu').value = 'all';
          document.getElementById('benFilterFamilyMin').value = '';
          document.getElementById('benFilterFamilyMax').value = '';
          document.getElementById('beneficiariesUserFilter').value = '';
          
          renderBeneficiaries();
          showToast('تمت إعادة ضبط البحث');
        });





        document.getElementById('openWelcomeModalBtn').addEventListener('click', openWelcomeModal);
        let welcomeCopyResetTimer = null;
        document.getElementById('welcomeCopyLinkBtn')?.addEventListener('click', async () => {
          const targetUrl = getManagerPortalUrl();
          let copied = false;
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(targetUrl);
              copied = true;
            }
          } catch (err) {}
          if (!copied) {
            try {
              const ta = document.createElement('textarea');
              ta.value = targetUrl;
              ta.setAttribute('readonly', '');
              ta.style.position = 'fixed';
              ta.style.opacity = '0';
              document.body.appendChild(ta);
              ta.select();
              copied = document.execCommand('copy');
              document.body.removeChild(ta);
            } catch (err) {}
          }
          const copyBtnText = document.getElementById('welcomeCopyLinkBtnText');
          if (copyBtnText) {
            copyBtnText.textContent = 'تم نسخ الرابط ✓';
            if (welcomeCopyResetTimer) clearTimeout(welcomeCopyResetTimer);
            welcomeCopyResetTimer = setTimeout(() => {
              copyBtnText.textContent = 'نسخ الرابط';
            }, 2500);
          }
          showToast('تم نسخ الرابط ✓');
        });

        document.getElementById('printDashboardBtn').addEventListener('click', () => {
          const dashEl = document.getElementById('tab-dashboard');
          if (!dashEl) return;
          const clone = dashEl.cloneNode(true);
          clone.querySelectorAll('.no-print, button[data-tab], #dashboardPendingAlert').forEach(el => el.remove());
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>لوحة التحكم</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 portrait;margin:12mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:12px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:14px;}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:14px;}.rounded-2xl,.rounded-xl{border:1px solid #cbd5e1;border-radius:10px;padding:10px;}.space-y-2>*+*{margin-top:6px;}.flex{display:flex;align-items:center;justify-content:space-between;gap:8px;}.text-2xl{font-size:20px;}.text-xs{font-size:11.5px;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}</style></head><body><h1>منصة التمكين المجتمعي - ملخص لوحة التحكم</h1><p class="meta">تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p>${clone.innerHTML}<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=950,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); }
          else { triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `لوحة_التحكم_${todayISO()}.html`); showToast('تم تنزيل نسخة جاهزة للطباعة'); }
        });

        document.getElementById('resetSelfRegFiltersBtn')?.addEventListener('click', () => {
          const inp = document.getElementById('selfRegSearchInput');
          if (inp) inp.value = '';
          renderSelfRegistrationsView();
          showToast('تمت إعادة ضبط البحث والتصفية');
        });
        document.getElementById('manualCloudSyncBtn').addEventListener('click', () => manualCloudSync(true));
        document.getElementById('syncStatusIndicator')?.addEventListener('click', () => manualCloudSync(true));

        bindRegistrantEvents();
        bindOperationsEvents();
        bindAdminEvents();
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
            // Keep the existing action row visible while the phone filter row is collapsed.
            (isMobile ? desktopDrawer : mobileDrawer).classList.remove('hidden');
          }
          const drawer = isMobile && mobileDrawer ? mobileDrawer : desktopDrawer;
          if (drawer) setToolDrawerExpanded(button, drawer, !isMobile);
        });
      }

      function applyResponsiveViewModes(render = true) {
        const mode = getResponsiveViewMode();
        resetToolDrawers(document, mode === 'cards');
        setBeneficiaryViewMode(mode, false);
        setAidViewMode(mode, false);
        setWorkshopViewMode(mode, false);
        setNeedyViewMode(mode, false);
        setDonorsViewMode(mode, false);
        setSelfRegViewMode(mode, false);
        setReportViewMode(mode === 'cards' ? 'report' : 'table', false);
        if (render) renderActiveTab();
      }

      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      const {
        bindRegistrantEvents, handleRegistrantAction, handleRegistrantNotifications,
        handleRegistrantSelectionChange, DUPLICATE_GROUP_MESSAGE, DUPLICATE_WORKSPACE_MESSAGE, canUseSelfRegPicker,
        canViewBellMessage, filterRegistrantImport, formatFamilyMemberText, getFilteredSelfRegistrations,
        loadCitizenNotifications, mergeCloudRegistrants, registrantInWorkspace, registrationConflictMessage,
        renderApprovalsView, renderBeneficiaries, renderMyRequestsView, renderSelfRegPicker,
        renderSelfRegistrationsView, selectedRegistrantIdsForWorkspace, selfRegPickerKey, setBeneficiaryViewMode,
        setSelfRegViewMode, syncCreatorFilterDropdown, updatePendingBadges,
      } = createTamkeenRegistrants({
        state, STANDARD_EDUS, batchUpsertToCloud, bindLiveListSearch, calculateAge, canManageCitizenRequests,
        closeAllHeaderMenus, closeModal, cloudPick, deleteRecordFromCloud, escapeHtml, formatIsoDate, fromCloudRow,
        getActiveManagerId, getListPage, getManagerFilterValue, isSuperAdmin, manualCloudSync, normAr, normalizeCampaigns,
        normalizeChildrenArr, nowDateTimeEn, openConfirmModal, openModal, persistAll, printModalCard,
        readFamilyCount, recordAuditLog, refreshAllViews, rememberBellMessages, renderDashboard, renderManagerBadge, renderPagedMarkup,
        renderThreeDotsBtn, saveStateToIndexedDB, showToast, switchTab, syncFromCloud, syncRecordToCloud,
        toCloudRow, toEnDigits, todayISO, writeFamilyCountCompatible,
        get adminData() { return adminData; },
        get authGeneration() { return authGeneration; },
        get citizenNotifications() { return citizenNotifications; },
        set citizenNotifications(value) { citizenNotifications = value; },
        get clearedBellView() { return clearedBellView; },
        set clearedBellView(value) { clearedBellView = value; },
        get cloudClient() { return cloudClient; },
        get cloudStateBaseline() { return cloudStateBaseline; },
        get ensureAidInAddons() { return ensureAidInAddons; },
        get ensureWorkshopInAddons() { return ensureWorkshopInAddons; },
        get listPages() { return listPages; },
        get pickerWorkspace() { return pickerWorkspace; },
        get renderAidView() { return renderAidView; },
        get renderBeneficiaryOperationsHistory() { return renderBeneficiaryOperationsHistory; },
        get renderNeedyView() { return renderNeedyView; },
        get renderPickerTable() { return renderPickerTable; },
        get renderWorkshops() { return renderWorkshops; },
        get renderedBellMessages() { return renderedBellMessages; },
        set renderedBellMessages(value) { renderedBellMessages = value; },
        get resolveOrAddDonor() { return resolveOrAddDonor; },
        get runAdvancedReport() { return runAdvancedReport; },
        get selfRegCardSnapshot() { return selfRegCardSnapshot; },
        set selfRegCardSnapshot(value) { selfRegCardSnapshot = value; },
        get selfRegPickerSession() { return selfRegPickerSession; },
        set selfRegPickerSession(value) { selfRegPickerSession = value; },
        get syncDonorDropdowns() { return syncDonorDropdowns; },
      });

      const {
        bindOperationsEvents, handleOperationShortcuts, handleOperationsAction, handleOperationsSelectionChange,
        renderBeneficiaryOperationsHistory, ensureAidInAddons, ensureWorkshopInAddons, getDonorActivityCount,
        getFilteredAidBatches, getFilteredDonors, getFilteredWorkshops, pickerWorkspace, renderAddons,
        renderAidView, renderDonorsView, renderNeedyView, renderPickerTable, renderWorkshops, resolveOrAddDonor,
        runAdvancedReport, setAidViewMode, setDonorsViewMode, setNeedyViewMode, setReportViewMode,
        setWorkshopViewMode, syncDonorDropdowns,
      } = createTamkeenOperations({
        state, DEFAULT_LOOKUPS, WELCOME_CONFIG, bindLiveListSearch, clearPersonSelections, closeModal,
        deleteRecordFromCloud, escapeHtml, fillDatalist, formatIsoDate, getActiveManagerId, getListPage,
        getManagerFilterValue, getResponsiveViewMode, getWorkspaceUniqueValues, normAr, nowDateTimeEn, openConfirmModal, openModal,
        openWelcomeModal, persistAll, printModalCard, readFamilyCount, recordAuditLog, registrantInWorkspace,
        renderBeneficiaries, renderDashboard, renderManagerBadge, renderMyRequestsView, renderPagedMarkup, renderThreeDotsBtn,
        selectedRegistrantIdsForWorkspace, selfRegPickerKey, showToast, syncAllDynamicDropdowns,
        syncRecordToCloud, toCloudRow, toEnDigits, todayISO, updatePendingBadges,
        // Report exports use the administration module's existing file helpers.
        get adminData() { return adminData; },
        get listPages() { return listPages; },
      });

      const {
        bindAdminEvents, handleUserAction, getAnnouncementOwnerId, loadCampaignLinks, queryOwnerAnnouncement,
        renderAdminActionsReportView, renderAuditLogView, renderCampaignLinksView, renderUsersView,
        adminData,
        setOwnerAnnouncements, triggerDownload,
      } = createTamkeenAdmin({
        state, CLOUD_TABLES, DEFAULT_LOOKUPS, LS_PREFIX, SUPABASE_TABLES, bindLiveListSearch, campaignEditor,
        closeModal, escapeHtml, filterRegistrantImport, formatIsoDate, fromCloudRow, getActiveManagerId,
        getDonorActivityCount, getFilteredAidBatches, getFilteredDonors, getFilteredWorkshops, getListPage,
        hashPassword, idbEnqueue, isSuperAdmin, normAr, nowDateTimeEn, openConfirmModal, openModal, openOfflineDB,
        persistAll, processSyncQueue, readFamilyCount, recordAuditLog, refreshAllViews,
        registrationConflictMessage, renderThreeDotsBtn, saveStateToIndexedDB, selfRegPickerKey, showToast,
        syncAllDynamicDropdowns, syncCreatorFilterDropdown, syncFromCloud, syncRecordToCloud, toCloudRow,
        toEnDigits, todayISO, updateRoleUI,
        get announcementRevision() { return announcementRevision; },
        set announcementRevision(value) { announcementRevision = value; },
        get authGeneration() { return authGeneration; },
        get cloudClient() { return cloudClient; },
        get queueChangesOnSave() { return queueChangesOnSave; },
        set queueChangesOnSave(value) { queueChangesOnSave = value; },
        get stateSavePending() { return stateSavePending; },
        set stateSavePending(value) { stateSavePending = value; },
        get stateSaveRunning() { return stateSaveRunning; },
        get stateSaveTimer() { return stateSaveTimer; },
      });

      const recordsSectionRenderers = {
        'admin-actions': renderAdminActionsReportView,
        reports: runAdvancedReport,
        audit: renderAuditLogView
      };

      syncOpenModalClass();
      window.scrollTo(0, 0);
      updatePwaInstallVisibility();
      const backGuardState = { appBackGuard: true };
      const showExitConfirmationOnBack = () => {
        history.pushState(backGuardState, '', location.href);
        openModal('exitConfirmModal');
      };
      history.pushState(backGuardState, '', location.href);
      window.addEventListener('popstate', showExitConfirmationOnBack);
      document.getElementById('cancelExitBtn').addEventListener('click', () => closeModal('exitConfirmModal'));
      document.getElementById('exitConfirmModal').addEventListener('click', event => {
        if (event.target === event.currentTarget) closeModal('exitConfirmModal');
      });
      document.getElementById('confirmExitBtn').addEventListener('click', () => {
        closeModal('exitConfirmModal');
        window.removeEventListener('popstate', showExitConfirmationOnBack);
        history.go(-2);
      });
      try {
        await loadStateFromIndexedDB();
      } catch (error) {
        const errorBox = document.getElementById('loginErrorMsg');
        errorBox.textContent = 'تعذر تهيئة تسجيل الدخول. افتح المنصة عبر اتصال آمن ومتصفح يدعم التشفير.';
        errorBox.classList.remove('hidden');
        return;
      }
      state.workshops.forEach(w => { if (Array.isArray(w.attendeeIds)) w.attendeeCount = w.attendeeIds.length; });

      function initSplitDateDropdowns(root = document) {
        const valDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        const curYear = new Date().getFullYear();
        const pad2 = (n) => String(n).padStart(2, '0');
        const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

        root.querySelectorAll('input.split-date-input').forEach(input => {
          if (input.dataset.splitDateInit === '1') return;
          input.dataset.splitDateInit = '1';

          const yearMin = parseInt(input.dataset.yearMin || '1920', 10);
          const yearMax = parseInt(input.dataset.yearMax || String(curYear), 10);
          const isRequired = input.dataset.required === 'true';

          const wrap = document.createElement('div');
          wrap.className = 'grid grid-cols-3 gap-1.5 split-date-group';
          wrap.setAttribute('dir', 'rtl');

          const makeSelect = (title, placeholder, optionsHtml) => {
            const sel = document.createElement('select');
            sel.className = 'app-input text-xs num-en px-1.5';
            sel.dataset.selectTitle = title;
            sel.setAttribute('aria-label', title);
            if (isRequired) sel.required = true;
            sel.innerHTML = `<option value="">${placeholder}</option>${optionsHtml}`;
            return sel;
          };

          const daysHtml = Array.from({ length: 31 }, (_, i) => {
            const v = pad2(i + 1);
            return `<option value="${v}">${v}</option>`;
          }).join('');
          const monthsHtml = monthNames.map((name, i) => {
            const v = pad2(i + 1);
            return `<option value="${v}">${v} - ${name}</option>`;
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
            input.dispatchEvent(new Event('change', { bubbles: true }));
          };

          [daySel, monthSel, yearSel].forEach(sel => sel.addEventListener('change', syncIsoFromDropdowns));

          Object.defineProperty(input, 'value', {
            configurable: true,
            get() { return valDesc.get.call(this); },
            set(v) {
              const next = v == null ? '' : String(v);
              valDesc.set.call(this, next);
              syncDropdownsFromIso(next);
            }
          });

          if (valDesc.get.call(input)) syncDropdownsFromIso(valDesc.get.call(input));
        });
      }

      window.__tamkeenInitSplitDates = initSplitDateDropdowns;
      initSplitDateDropdowns();
      const today = todayISO();
      document.getElementById('aidDate').value = today;
      document.getElementById('wsDate').value = today;
      document.getElementById('bulkAidDate').value = today;

      bindEvents();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) void flushPendingStateSave();
      });
      window.addEventListener('pagehide', () => { void flushPendingStateSave(); });
      const checkBrowserSession = () => {
        if (currentSessionToken && readBrowserSessionToken() !== currentSessionToken) lockManagerApp();
      };
      window.addEventListener('storage', event => {
        if (event.key === SESSION_STORAGE_KEY || event.key === null) checkBrowserSession();
      });
      window.addEventListener('pageshow', event => {
        if (event.persisted) checkBrowserSession();
      });
      let lastIsMobile = window.innerWidth < 768;
      window.addEventListener('resize', () => {
        const isMobile = window.innerWidth < 768;
        if (isMobile !== lastIsMobile) {
          lastIsMobile = isMobile;
          if (state.currentUser) applyResponsiveViewModes();
        }
      });

      updateSyncIndicatorUI();
      const session = await readBrowserSession();
      if (session) await completeUserLogin(session.user, { sessionToken: session.token });
      document.getElementById('loginSubmitBtn').disabled = false;
      if (!state.currentUser) document.getElementById('loginUsername').focus();
    }

    let managerStarted = false;

    function startManager() {
      if (managerStarted || document.readyState === 'loading') return;
      const modules = window.__tamkeenModules;
      const missing = ['admin', 'operations', 'registrants'].filter(name => typeof modules?.[name] !== 'function');
      if (missing.length) {
        if (document.readyState === 'complete') {
          const errorBox = document.getElementById('loginErrorMsg');
          errorBox.textContent = 'تعذر تحميل ملفات المنصة. يرجى إعادة تحميل الصفحة.';
          errorBox.classList.remove('hidden');
          console.error('Tamkeen modules failed to load:', missing.join(', '));
        }
        return;
      }
      managerStarted = true;
      void initializeManager(modules);
    }

    startManager();
    if (!managerStarted && document.readyState !== 'complete') {
      window.addEventListener('DOMContentLoaded', startManager, { once: true });
      // The load event also covers module scripts that finish after DOMContentLoaded.
      window.addEventListener('load', startManager, { once: true });
    }
  })();
  
