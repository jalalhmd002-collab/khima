// PWA setup
    (function initTamkeenPWA() {
      const BRAND_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
        <defs>
          <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#8a1538"/>
            <stop offset="100%" stop-color="#4c0b1f"/>
          </linearGradient>
          <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff"/>
            <stop offset="100%" stop-color="#fce7f3"/>
          </linearGradient>
        </defs>
        <rect width="512" height="512" rx="112" fill="url(#bgGrad)"/>
        <rect x="20" y="20" width="472" height="472" rx="96" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="4"/>
        <!-- Community Empowerment Emblem: Arch + Interlocking Hands/Shield + JH Monogram -->
        <circle cx="256" cy="144" r="36" fill="url(#accentGrad)"/>
        <path d="M156 266 C156 206, 200 186, 256 186 C312 186, 356 206, 356 266" fill="none" stroke="url(#accentGrad)" stroke-width="24" stroke-linecap="round"/>
        <path d="M126 244 C138 308, 192 346, 256 346 C320 346, 374 308, 386 244" fill="none" stroke="#fda4af" stroke-width="18" stroke-linecap="round"/>
        <text x="256" y="434" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-weight="800" font-size="68" letter-spacing="4" fill="#ffffff">JH</text>
      </svg>`;

      const fallbackSvgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(BRAND_SVG);
      const favEl = document.getElementById('pwaFavicon');
      const appleEl = document.getElementById('pwaAppleTouchIcon');
      if (favEl) favEl.href = fallbackSvgUrl;
      if (appleEl) appleEl.href = fallbackSvgUrl;

      const manifestLink = document.getElementById('pwaManifestLink');
      if (manifestLink) {
        const isHttp = window.location.protocol.startsWith('http');
        const manifest = {
          name: 'منصة التمكين المجتمعي - أبو حازم',
          short_name: 'التمكين المجتمعي',
          description: 'إدارة المساعدات والتدريب والحالات الميدانية',
          start_url: isHttp ? window.location.href : './',
          scope: isHttp ? new URL('.', window.location.href).href : './',
          display: 'standalone',
          orientation: 'any',
          dir: 'rtl',
          lang: 'ar',
          theme_color: '#8a1538',
          background_color: '#fcf8f9',
          icons: [{ src: fallbackSvgUrl, sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
        };
        manifestLink.href = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(manifest));
      }

      async function clearStalePwaShell() {
        if ('serviceWorker' in navigator) {
          try {
            const registrations = await navigator.serviceWorker.getRegistrations();
            await Promise.allSettled(registrations.map(registration => registration.unregister()));
          } catch (error) {
            console.warn('Unable to list stale service workers:', error);
          }
        }

        if ('caches' in window) {
          try {
            await window.caches.delete('tamkeen-pwa-shell-v1');
          } catch (error) {
            console.warn('Unable to clear the old Tamkeen PWA shell:', error);
          }
        }
      }

      void clearStalePwaShell();
    })();
  

// Theme setup
    (function initTamkeenTheme() {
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
    })();
  

// Manager application
    (function () {
      'use strict';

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

      const BENEFICIARY_HEADERS = [
        'رقم الهوية', 'الاسم الكامل', 'رقم الهاتف', 'تاريخ الميلاد',
        'الحالة الاجتماعية', 'أفراد الأسرة', 'المستوى التعليمي',
        'العنوان', 'الوضع الصحي', 'ملاحظات'
      ];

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
      const LOOKUP_CAT_LABELS = {
        health: 'الحالة الصحية',
        education: 'المستوى التعليمي',
        aidType: 'نوع المساعدة',
        marital: 'الحالة الاجتماعية',
        difficulty: 'درجات الصعوبة',
        location: 'أماكن التدريب'
      };

      const state = {
        beneficiaries: [],
        aidRecords: [],
        pendingRequests: [],
        bellMessages: new Map(),
        selfRegistrations: [],
        selfRegSearch: '',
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
        benCurrentPage: 1,
        repCurrentPage: 1,
        auditCurrentPage: 1,
        adminActionsCurrentPage: 1,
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
        document.getElementById('toastMsg').textContent = toEnDigits(msg);
        document.getElementById('toastIcon').textContent = isSuccess ? '✓' : '✕';
        document.getElementById('toastIcon').className = isSuccess ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold';
        toast.className = `fixed top-4 left-1/2 -translate-x-1/2 z-[10001] bg-white border border-slate-200 border-t-4 text-xs px-4 py-2.5 rounded-2xl shadow-xl transition duration-300 flex items-center gap-2 ${isSuccess ? 'border-t-emerald-600 text-slate-900' : 'border-t-rose-600 text-rose-800'}`;
        if (state.toastTimer) clearTimeout(state.toastTimer);
        state.toastTimer = setTimeout(() => toast.classList.add('hidden'), 3800);
      }

      function beneficiaryToRow(b) {
        return [
          toEnDigits(b.nationalId || ''), b.fullName || '', toEnDigits(b.phone || ''), toEnDigits(b.dob || ''),
          b.maritalStatus || '', (b.familyCount ? b.familyCount : '-'), b.education || '',
          b.address || '', b.healthStatus || '', b.notes || ''
        ];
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
        saveStateToIndexedDB({ queueChanges: cloudSyncInitialized });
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

      function getAnnouncementOwnerId() {
        const user = state.currentUser;
        if (!user) return null;
        const managerId = getActiveManagerId();
        if (user.role === 'admin' && managerId === 'main') return managerId;
        if (user.role === 'regional_manager' && managerId !== 'main') return managerId;
        return null;
      }

      function ownerAnnouncement(managerId) {
        return state.campaignLinks.filter(row => row.managerId === managerId && row.isActive)
          .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.id).localeCompare(String(a.id)))[0];
      }

      function renderCampaignLinksView() {
        const card = document.getElementById('dashboardCampaignCard');
        const message = document.getElementById('clTopicTitleInput');
        const link = document.getElementById('clExternalLinkInput');
        const ownerId = getAnnouncementOwnerId();
        const allowsLink = Boolean(ownerId && ownerId !== 'main');
        const userId = state.currentUser?.id ?? null;
        if (campaignEditor.userId !== userId || campaignEditor.managerId !== ownerId) {
          Object.assign(campaignEditor, { userId, managerId: ownerId, dirty: false, busy: false });
        }

        card.classList.toggle('hidden', !ownerId);
        card.closest('.dashboard-control-grid').classList.toggle('has-announcement-editor', Boolean(ownerId));
        const linkField = document.getElementById('clExternalLinkField');
        linkField.hidden = !allowsLink;
        linkField.closest('.dashboard-campaign-fields').classList.toggle('has-announcement-link', allowsLink);
        if (!campaignEditor.dirty && !campaignEditor.busy) {
          const item = ownerId ? ownerAnnouncement(ownerId) : null;
          message.value = item?.topicTitle || '';
          link.value = allowsLink ? item?.externalLink || '' : '';
        }
        if (!allowsLink) link.value = '';
        const disabled = !ownerId || campaignEditor.busy;
        message.disabled = document.getElementById('clPrimaryBtn').disabled = disabled;
        link.disabled = !allowsLink || disabled;
      }

      function setOwnerAnnouncements(ownerId, rows) {
        state.campaignLinks = state.campaignLinks.filter(row => row.managerId !== ownerId)
          .concat(rows.filter(row => row.managerId === ownerId));
      }

      function queryOwnerAnnouncement(ownerId) {
        const columns = ownerId === 'main' ? 'id,manager_id,topic_title,is_active,created_at' : CLOUD_TABLES.campaign_links.columns;
        return cloudClient.from('campaign_links').select(columns)
          .eq('manager_id', ownerId).eq('is_active', true)
          .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1);
      }

      async function loadCampaignLinks() {
        const ownerId = getAnnouncementOwnerId();
        if (!ownerId || !cloudClient || !navigator.onLine) return;
        const generation = authGeneration;
        const revision = announcementRevision;
        try {
          await processSyncQueue();
          if (generation !== authGeneration || ownerId !== getAnnouncementOwnerId()) return;
          const { data, error } = await queryOwnerAnnouncement(ownerId);
          if (error) throw error;
          if (generation !== authGeneration || ownerId !== getAnnouncementOwnerId() ||
              revision !== announcementRevision || campaignEditor.busy) return;
          setOwnerAnnouncements(ownerId, (data || []).map(row => fromCloudRow('campaign_links', row)));
          saveStateToIndexedDB();
          if (generation === authGeneration) renderCampaignLinksView();
        } catch (error) {
          console.warn('Unable to load the owner announcement:', error);
        }
      }

      async function saveOwnerAnnouncement(event) {
        event.preventDefault();
        const ownerId = getAnnouncementOwnerId();
        if (!ownerId || campaignEditor.busy) return;
        const message = document.getElementById('clTopicTitleInput').value.replace(/\s+/g, ' ').trim();
        const linkInput = document.getElementById('clExternalLinkInput');
        const externalLink = ownerId === 'main' ? '' : linkInput.value.trim();
        if (externalLink) {
          try {
            const url = new URL(externalLink);
            if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported link');
          } catch {
            showToast('يرجى إدخال رابط يبدأ بـ http:// أو https://', false);
            linkInput.focus();
            return;
          }
        }
        const previous = ownerAnnouncement(ownerId);
        if (!previous && !message && !externalLink) return;
        const entry = {
          id: previous?.id ?? 'link_' + window.crypto.randomUUID(),
          managerId: ownerId,
          topicTitle: message,
          description: '',
          externalLink,
          isActive: true,
          createdAt: previous?.createdAt || new Date().toISOString()
        };
        const generation = authGeneration;
        const online = Boolean(cloudClient && navigator.onLine);
        campaignEditor.busy = true;
        renderCampaignLinksView();
        try {
          if (online) {
            const { manager_id, id, created_at, ...fields } = toCloudRow('campaign_links', entry);
            const query = cloudClient.from('campaign_links');
            const { data, error } = previous
              ? await query.update(fields).eq('id', id).eq('manager_id', ownerId).select('id').maybeSingle()
              : await query.insert([{ id, manager_id, created_at, ...fields }]).select('id').maybeSingle();
            if (error || !data) throw error || new Error('Announcement save was not confirmed');
          } else {
            await idbEnqueue('campaign_links', 'upsert', 'id', entry.id, entry);
          }
          if (generation !== authGeneration || ownerId !== getAnnouncementOwnerId()) return;
          announcementRevision += 1;
          setOwnerAnnouncements(ownerId, [entry]);
          campaignEditor.dirty = false;
          saveStateToIndexedDB();
          if (generation === authGeneration) {
            showToast(online ? 'تم حفظ إعلان المواطنين' : 'حُفظ الإعلان محليًا بانتظار المزامنة');
          }
        } catch (error) {
          if (generation === authGeneration) showToast('تعذر حفظ إعلان المواطنين', false);
          console.warn('Unable to save the owner announcement:', error);
        } finally {
          if (generation === authGeneration) {
            campaignEditor.busy = false;
            renderCampaignLinksView();
          }
        }
      }

      function getActiveManagerId() {
        return (state.currentUser && state.currentUser.managerId) ? String(state.currentUser.managerId) : 'main';
      }
      function isSuperAdmin() {
        return !!(state.currentUser && state.currentUser.role === 'admin' && getActiveManagerId() === 'main');
      }
      function isRegionalManager() {
        return !!(state.currentUser && state.currentUser.role === 'regional_manager');
      }
      function canManageCitizenRequests() {
        return state.currentUser?.role === 'admin' || isRegionalManager();
      }
      const DUPLICATE_GROUP_MESSAGE = 'رقم الهوية مسجل مسبقاً ضمن نفس مجموعة منع التكرار';
      const DUPLICATE_WORKSPACE_MESSAGE = 'رقم الهوية مسجل مسبقاً في نفس المنطقة';

      function registrantInWorkspace(nationalId, managerId = getActiveManagerId()) {
        const key = selfRegPickerKey({ nationalId, managerId });
        return state.beneficiaries.find(row => selfRegPickerKey(row) === key);
      }

      async function checkRegistrantRows(rows) {
        const statuses = new Map();
        const input = [...new Map(rows.map(row => [selfRegPickerKey(row), row])).values()];
        const groups = new Map(state.usersList.filter(user => user.role === 'regional_manager')
          .map(user => [user.managerId, user.duplicateGroup || '']));
        const byId = new Map();
        for (const row of [...state.beneficiaries, ...state.selfRegistrations]) {
          const nationalId = toEnDigits(row.nationalId).trim();
          if (!byId.has(nationalId)) byId.set(nationalId, []);
          byId.get(nationalId).push(row);
        }
        for (const row of input) {
          const nationalId = toEnDigits(row.nationalId).trim();
          const managerId = row.managerId || 'main';
          const group = groups.get(managerId);
          const local = byId.get(nationalId) || [];
          let status = 'new';
          if (group && local.some(other => other.managerId !== managerId && groups.get(other.managerId) === group)) {
            status = 'duplicate_group';
          } else if (local.some(other => (other.managerId || 'main') === managerId &&
            !(row.sourceRegistrationId && String(other.id) === String(row.sourceRegistrationId)))) {
            status = 'registration_here';
          }
          statuses.set(selfRegPickerKey(row), status);
        }
        if (!cloudClient || !navigator.onLine) return statuses;
        for (let start = 0; start < input.length; start += 100) {
          const batch = input.slice(start, start + 100);
          const { data, error } = await cloudClient.rpc('check_registration_duplicates', {
            p_records: batch.map(row => ({
              national_id: toEnDigits(row.nationalId).trim(),
              manager_id: row.managerId || 'main',
              source_registration_id: row.sourceRegistrationId ? String(row.sourceRegistrationId) : null
            }))
          });
          if (error || !Array.isArray(data) || data.length !== batch.length) throw error || new Error('تعذر فحص أرقام الهوية');
          batch.forEach((row, index) => {
            const key = selfRegPickerKey(row);
            if (data[index] === 'duplicate_group' || statuses.get(key) === 'new') statuses.set(key, data[index]);
          });
        }
        return statuses;
      }

      function registrationConflictMessage(status) {
        if (status === 'duplicate_group') return DUPLICATE_GROUP_MESSAGE;
        if (status === 'invalid') return 'رقم الهوية غير صالح';
        return DUPLICATE_WORKSPACE_MESSAGE;
      }

      async function filterRegistrantImport(rows) {
        const existingKeys = new Set(state.beneficiaries.map(selfRegPickerKey));
        const candidates = rows.filter(row => !existingKeys.has(selfRegPickerKey(row)));
        const statuses = await checkRegistrantRows(candidates);
        const groups = new Map(state.usersList.filter(user => user.role === 'regional_manager')
          .map(user => [user.managerId, user.duplicateGroup || '']));
        const seen = new Map();
        let conflict = null;
        const accepted = rows.filter(row => {
          const group = groups.get(row.managerId);
          const groupKey = group && JSON.stringify([group, row.nationalId]);
          const priorManager = groupKey && seen.get(groupKey);
          const status = priorManager && priorManager !== row.managerId ? 'duplicate_group' :
            statuses.get(selfRegPickerKey(row)) || 'new';
          if (status !== 'new') {
            if (!conflict || status === 'duplicate_group') conflict = status;
            return false;
          }
          if (groupKey) seen.set(groupKey, row.managerId);
          return true;
        });
        return { accepted, conflict };
      }

      async function saveManagerDuplicateGroup(user, group, password, create = false) {
        if (!isSuperAdmin() || !cloudClient || !navigator.onLine) {
          throw new Error('يتطلب حفظ مجموعة منع التكرار اتصال المشرف العام بالسحابة');
        }
        if (!password) throw new Error('أدخل كلمة مرور المشرف العام لتأكيد المجموعة');
        const generation = authGeneration;
        const username = state.currentUser.username;
        const passwordHash = await hashPassword(password);
        if (generation !== authGeneration) throw new Error('تغيرت جلسة المستخدم');
        const { error } = await cloudClient.rpc('save_registration_duplicate_group', {
          p_username: username,
          p_password_hash: passwordHash,
          p_user_id: user.id,
          p_group: group,
          p_new_account: create ? toCloudRow('app_users', user) : null
        });
        if (error) throw error;
        if (generation !== authGeneration) throw new Error('تغيرت جلسة المستخدم');
        user.duplicateGroup = group;
      }
      function getManagerWorkspace(managerId = getActiveManagerId()) {
        return (state.managerWorkspaces || []).find(w => w.managerId === managerId) || null;
      }
      function getManagerMaxStaff(managerId = getActiveManagerId()) {
        const ws = getManagerWorkspace(managerId);
        if (ws && ws.maxStaff) return parseInt(ws.maxStaff, 10) || 5;
        const mgrUser = (state.usersList || []).find(u => u.role === 'regional_manager' && u.managerId === managerId);
        if (mgrUser && mgrUser.maxStaff) return parseInt(mgrUser.maxStaff, 10) || 5;
        if (state.currentUser && state.currentUser.managerId === managerId && state.currentUser.maxStaff) {
          return parseInt(state.currentUser.maxStaff, 10) || 5;
        }
        return managerId === 'main' ? 100 : 5;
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

      function familyCountCloudFields(row) {
        const count = readFamilyCount(row);
        const fields = { family_count: count, family_size: count };
        if (Array.isArray(row._rawKeys) && row._rawKeys.length) {
          for (const key of Object.keys(fields)) {
            if (!row._rawKeys.includes(key)) delete fields[key];
          }
        }
        return fields;
      }

      const registrantFields = {
        fullName: 'الاسم الكامل', phone: 'الهاتف', dob: 'تاريخ الميلاد', maritalStatus: 'الحالة الاجتماعية',
        familyCount: 'عدد أفراد الأسرة', education: 'التعليم', address: 'العنوان', healthStatus: 'الوضع الصحي', notes: 'الملاحظات'
      };
      const registrantFamilyFields = {
        whatsapp: 'واتساب', healthDetails: 'التفاصيل الصحية', spouseName: 'اسم الزوج أو الزوجة',
        spouseNationalId: 'هوية الزوج أو الزوجة', spouseDob: 'ميلاد الزوج أو الزوجة', spousePhone: 'هاتف الزوج أو الزوجة',
        familyMembers: 'أفراد الأسرة', selectedChildren: 'الأبناء المختارون'
      };

      function registrantDbFields(row, source) {
        const fields = {};
        const family = source === 'self_registrations' ? row : (row.citizenFamily || {});
        const aliases = {
          fullName: ['full_name'], dob: ['birth_date'], maritalStatus: ['marital_status'], familyCount: ['family_count', 'family_size'],
          healthStatus: ['health_status'], healthDetails: ['health_details'], spouseName: ['spouse_name'],
          spouseNationalId: ['spouse_national_id', 'spouse_id'], spouseDob: ['spouse_dob'], spousePhone: ['spouse_phone'],
          familyMembers: ['family_members'], selectedChildren: ['selected_children'], whatsapp: ['whatsapp_number']
        };
        for (const [data, keys] of [[row, registrantFields], [family, registrantFamilyFields]]) {
          for (const key of Object.keys(keys)) {
            const columns = [key, ...(aliases[key] || [])];
            const fromRemoteRow = data === row && source && row._rawKeys?.length;
            if (fromRemoteRow && !columns.some(column => row._rawKeys.includes(column)) &&
                !(key.startsWith('spouse') && row._rawKeys.includes('spouse'))) continue;
            const value = cloudPick(data, ...columns);
            if (value === undefined) continue;
            fields[key] = key === 'familyCount' ? (readFamilyCount(data) ?? '') :
              ['familyMembers', 'selectedChildren'].includes(key) ? normalizeChildrenArr(value) :
              (key === 'dob' || key === 'spouseDob') ? formatIsoDate(value) || toEnDigits(value).trim() : toEnDigits(value).trim();
          }
        }
        if (source !== 'self_registrations' && !('selectedChildren' in fields) &&
            (row.selectedChildren?.length || row._rawKeys?.includes('selected_children'))) {
          fields.selectedChildren = row.selectedChildren;
        }
        return fields;
      }

      function registrantFieldValue(fields, key) {
        return fields[key] ?? (key === 'familyMembers' || key === 'selectedChildren' ? [] : '');
      }

      function registrantValueKey(value) {
        return JSON.stringify(value, (_, part) => part && typeof part === 'object' && !Array.isArray(part)
          ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => a.localeCompare(b))) : part);
      }

      function registrantVersionTime(version) {
        return Date.parse(String(version || '').replace(' ', 'T')) || 0;
      }

      function stageRegistrantDbUpdate(beneficiary, row, source) {
        const fields = registrantDbFields(row, source);
        const updatedAt = row.updatedAt || '';
        const version = { updatedAt, key: registrantValueKey(fields) };
        const reviewed = beneficiary.reviewedDbVersions?.[source];
        const pending = beneficiary.pendingDbUpdate?.[source];
        const previous = pending || reviewed;
        const incomingTime = registrantVersionTime(updatedAt);
        const previousTime = registrantVersionTime(previous?.updatedAt);
        if (previous && ((incomingTime && previousTime && incomingTime < previousTime) ||
            (previousTime === incomingTime && previous.key === version.key))) return false;
        const local = registrantDbFields(beneficiary);
        const differs = Object.entries(fields).some(([key, value]) =>
          registrantValueKey(value) !== registrantValueKey(registrantFieldValue(local, key)));
        if (pending || differs || incomingTime > registrantVersionTime(beneficiary.updatedAt || beneficiary.createdAt)) {
          beneficiary.pendingDbUpdate = { ...beneficiary.pendingDbUpdate, [source]: { ...version, fields } };
        } else {
          beneficiary.reviewedDbVersions = { ...beneficiary.reviewedDbVersions, [source]: version };
        }
        return true;
      }

      function mergeCloudRegistrants(staged) {
        const visible = row => isSuperAdmin() || (row.managerId || 'main') === getActiveManagerId();
        if (staged.beneficiaries) {
          state.beneficiaries = state.beneficiaries.filter(visible);
          const registry = new Map(state.beneficiaries.map(row => [selfRegPickerKey(row), row]));
          for (const incoming of staged.beneficiaries.filter(visible)) {
            const local = registry.get(selfRegPickerKey(incoming));
            if (local) {
              local._rawKeys = incoming._rawKeys;
              stageRegistrantDbUpdate(local, incoming, 'beneficiaries');
            } else {
              state.beneficiaries.push(incoming);
              registry.set(selfRegPickerKey(incoming), incoming);
            }
          }
        }
        if (staged.beneficiaries || staged.self_registrations) {
          const registrations = getSelfRegPickerRecords(newestDbRegistrationFirst);
          for (const row of state.beneficiaries.filter(visible)) {
            const registration = registrations.get(selfRegPickerKey(row));
            if (registration) stageRegistrantDbUpdate(row, registration, 'self_registrations');
          }
        }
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
            dob: obj.dob || '',
            marital_status: cloudPick(obj, 'maritalStatus', 'marital_status') || '',
            ...familyCountCloudFields(obj),
            address: obj.address || '',
            health_status: cloudPick(obj, 'healthStatus', 'health_status') || '',
            health_details: cloudPick(obj, 'healthDetails', 'health_details') || '',
            notes: obj.notes || '',
            spouse_name: cloudPick(obj, 'spouseName', 'spouse_name') || '',
            spouse_national_id: cloudPick(obj, 'spouseNationalId', 'spouse_national_id', 'spouse_id') || '',
            spouse_id: cloudPick(obj, 'spouseNationalId', 'spouse_national_id', 'spouse_id') || '',
            spouse_dob: cloudPick(obj, 'spouseDob', 'spouse_dob') || null,
            spouse_phone: cloudPick(obj, 'spousePhone', 'spouse_phone') || '',
            family_members: cloudPick(obj, 'familyMembers', 'family_members') || [],
            request_type: cloudPick(obj, 'requestType', 'request_type') || 'new',
            status: obj.status || 'pending',
            updated_at: cloudPick(obj, 'updatedAt', 'updated_at')
          };
          if (Array.isArray(obj._rawKeys) && obj._rawKeys.length) {
            const filtered = {};
            obj._rawKeys.forEach(k => {
              if (base[k] !== undefined) filtered[k] = base[k];
              else if (obj._raw && obj._raw[k] !== undefined) filtered[k] = obj._raw[k];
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
        if (!missing || !rows.every(row => missing in row && alternate in row)) return result;

        return write(rows.map(row => {
          const { [missing]: omitted, ...compatible } = row;
          return compatible;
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
          if (navigator.onLine && cloudClient) processSyncQueue();
          return true;
        } catch (error) { console.warn('Unable to enqueue cloud upsert:', error); return false; }
      }
      async function batchUpsertToCloud(table, records, pk) {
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
              const fields = table === 'beneficiaries' || table === 'self_registrations'
                ? String('family_count' in row) + ':' + String('family_size' in row) : '';
              if (!groups.has(fields)) groups.set(fields, []);
              groups.get(fields).push(row);
            }
            for (const group of groups.values()) {
              const result = await writeFamilyCountCompatible(table, group, payload =>
                cloudClient.from(table).upsert(payload, { onConflict: conflictKey })
              );
              if (result.error) {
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
        } catch (error) { console.warn('Batch cloud upsert failed:', error); return { ok: false, count: 0 }; }
      }
      async function deleteRecordFromCloud(table, pk, value, managerId) {
        if (!CLOUD_TABLES[table] || value === undefined || value === null) return false;
        try {
          await idbEnqueue(table, 'delete', pk || CLOUD_TABLES[table].pk, value, null, managerId);
          if (navigator.onLine && cloudClient) processSyncQueue();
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
        if (navigator.onLine && cloudClient) processSyncQueue();
        refreshCloudStatus();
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
              if (table === 'audit_logs') fb = fb.order('created_at', { ascending: false }).limit(AUDIT_LOG_LIMIT);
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
        const ok = await syncFromCloud();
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
        if (cloudSyncInitialized) return;
        cloudSyncInitialized = true;
        if (cloudClient && navigator.onLine) {
          const ok = await syncFromCloud();
          if (!ok && !cloudStateBaseline) cloudStateBaseline = cloudStateRows();
          startCloudRealtime();
        } else cloudStateBaseline = cloudStateRows();
        if (!cloudSyncInterval) cloudSyncInterval = setInterval(() => {
          if (!document.hidden && navigator.onLine && cloudClient) manualCloudSync(false);
        }, 180000);
        window.addEventListener('online', async () => { await syncFromCloud(); startCloudRealtime(); });
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden && navigator.onLine && cloudClient && Date.now() - lastCloudSyncAt >= 60000) manualCloudSync(false);
        });
        window.addEventListener('offline', refreshCloudStatus);
        document.getElementById('syncStatusIndicator')?.addEventListener('click', manualCloudSync);
        refreshCloudStatus();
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
        if (el) el.classList.add('hidden');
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
      function openExportConfirmModal(title, msg, onConfirm) {
        document.getElementById('confirmExportTitle').textContent = title || 'تأكيد تصدير البيانات';
        document.getElementById('confirmExportMsg').textContent = toEnDigits(msg || 'هل تريد تأكيد تصدير البيانات؟');
        state.pendingExportAction = onConfirm;
        openModal('confirmExportModal');
      }

      function openConfirmModal(title, msg, onConfirm) {
        document.getElementById('confirmDeleteTitle').textContent = title || 'تحذير: تأكيد الحذف';
        document.getElementById('confirmDeleteMsg').textContent = toEnDigits(msg || 'هل أنت متأكد؟');
        state.pendingConfirmAction = onConfirm;
        openModal('confirmDeleteModal');
        document.querySelector('#confirmDeleteModal [data-close-modal]')?.focus({ preventScroll: true });
      }

      // ---------- Navigation & Soft Themes ----------
      const recordsSectionRenderers = {
        'admin-actions': renderAdminActionsReportView,
        reports: runAdvancedReport,
        audit: renderAuditLogView
      };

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
        scheduleActiveTabRender({ resetRecordsPage: true });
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

      function clearBellView() {
        const knownIds = rows => new Set(rows.map(row => String(row.id)));
        clearedBellView = {
          userId: state.currentUser.id,
          managerId: getActiveManagerId(),
          openedAt: Date.now(),
          messages: knownIds([...state.bellMessages.values(), ...state.pendingRequests.filter(row => row.requestType === 'employee_note')]),
          registrations: knownIds(state.selfRegistrations),
          notices: knownIds(citizenNotifications)
        };
        renderedBellMessages = '';
        document.getElementById('citizenBellList').replaceChildren();
        document.getElementById('citizenBellNoticeList').replaceChildren();
        document.getElementById('citizenBellNotices').classList.add('hidden');
        const badge = document.getElementById('citizenBellBadge');
        badge.textContent = '0';
        badge.classList.add('hidden');
        document.getElementById('citizenBellBtn').setAttribute('aria-label', 'الرسائل والإشعارات (0)');
      }

      function isNewBellItem(clearedView, kind, id, time) {
        // A refresh on open can return old items not yet cached on this device.
        return !clearedView || (!clearedView[kind].has(String(id)) && Date.parse(time) >= clearedView.openedAt);
      }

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

      function canViewBellMessage(row) {
        const user = state.currentUser;
        if (row.requestType !== 'employee_note' || !user || (row.managerId || 'main') !== getActiveManagerId()) return false;
        if (user.role === 'employee') return row.submittedById === user.id;
        return canManageCitizenRequests() && (!row.newData?.managerUserId || row.newData.managerUserId === user.id);
      }

      function bellTimestamp(value) {
        const time = Date.parse(value);
        return Number.isFinite(time) ? nowDateTimeEn(new Date(time)) : '—';
      }

      function renderBellMessages(list, clearedView) {
        void rememberBellMessages(state.pendingRequests);
        const rows = [...state.bellMessages.values()].filter(row =>
          canViewBellMessage(row) && isNewBellItem(clearedView, 'messages', row.id, row.submittedAt)
        );
        const count = rows.length;
        const badge = document.getElementById('citizenBellBadge');
        badge.textContent = String(count);
        badge.classList.toggle('hidden', count === 0);
        document.getElementById('citizenBellBtn').setAttribute('aria-label', `الرسائل والإشعارات (${count})`);
        const menu = document.getElementById('citizenBellMenu');
        if (menu.classList.contains('hidden')) return;
        const byThread = new Map();
        for (const row of rows) {
          const threadId = String(row.newData?.threadId || row.id);
          if (!byThread.has(threadId)) byThread.set(threadId, []);
          byThread.get(threadId).push(row);
        }
        const sortByTime = (a, b) => (Date.parse(a.submittedAt) || 0) - (Date.parse(b.submittedAt) || 0);
        const threads = [...byThread.values()];
        for (const thread of threads) {
          thread.sort((a, b) => Number(Boolean(a.newData?.threadId)) - Number(Boolean(b.newData?.threadId)) || sortByTime(a, b));
        }
        threads.sort((a, b) => sortByTime(b.at(-1), a.at(-1)));
        const emptyList = clearedView ? '' : '<li class="p-2 text-xs text-slate-500">لا توجد رسائل</li>';
        const html = threads.length ? threads.map(thread => `<li><ul class="space-y-1.5">
          ${thread.map((row, index) => {
            const data = row.newData || {};
            const sender = data.senderRole === 'manager' ? 'المدير' : 'الموظف';
            const name = data.senderName || row.submittedByName;
            const id = escapeHtml(String(row.id));
            return `<li class="p-2 rounded-lg border border-slate-200 text-xs text-slate-700 ${index ? 'ms-3' : ''}">
              <div class="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                <span class="font-bold break-words min-w-0">${escapeHtml(name ? sender + ' · ' + name : sender)}</span>
                <time class="text-slate-500 num-en">${escapeHtml(bellTimestamp(row.submittedAt))}</time>
              </div>
              ${data.noteTitle ? `<p class="font-bold mt-1 break-words">${escapeHtml(data.noteTitle)}</p>` : ''}
              <p class="mt-1 whitespace-pre-wrap break-words">${escapeHtml(data.noteContent || '')}</p>
              <button type="button" data-bell-reply-toggle aria-expanded="false" class="mt-1 font-bold text-teal-700">رد</button>
              <form hidden data-bell-reply-form="${id}" class="mt-1">
                <textarea required rows="2" aria-label="نص الرد" placeholder="اكتب ردك" class="app-input text-xs w-full"></textarea>
                <button type="submit" class="app-btn-sm mt-1 border border-teal-600 text-teal-700">إرسال</button>
              </form>
            </li>`;
          }).join('')}
        </ul></li>`).join('') : emptyList;

        const viewKey = JSON.stringify([state.currentUser?.id, html]);
        if (renderedBellMessages === viewKey) return;
        const openForm = list.querySelector('form:not([hidden])');
        const draft = openForm?.querySelector('textarea');
        const focused = document.activeElement === draft;
        const scrollTop = menu.scrollTop;
        renderedBellMessages = viewKey;
        list.innerHTML = html;
        if (openForm && draft) {
          const nextForm = list.querySelector(`form[data-bell-reply-form="${CSS.escape(openForm.dataset.bellReplyForm)}"]`);
          if (nextForm) {
            nextForm.hidden = false;
            nextForm.previousElementSibling.setAttribute('aria-expanded', 'true');
            const input = nextForm.querySelector('textarea');
            input.value = draft.value;
            if (focused) {
              input.focus({ preventScroll: true });
              input.setSelectionRange(draft.selectionStart, draft.selectionEnd);
            }
          }
        }
        menu.scrollTop = scrollTop;
      }

      function appendBellMessage(message) {
        state.pendingRequests.unshift(message);
        void rememberBellMessages([message]);
        void syncRecordToCloud('pending_requests', message, 'id');
        persistAll();
        renderCitizenNotifications();
      }

      function createBellMessage(employeeId, employeeName, managerId, data) {
        return {
          id: 'MSG-' + (crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2)), requestType: 'employee_note', nationalId: '',
          submittedById: employeeId, submittedByName: employeeName, managerId,
          submittedAt: new Date().toISOString(), status: 'pending', newData: data
        };
      }

      async function loadCitizenNotifications() {
        renderCitizenNotifications();
        if (!canManageCitizenRequests() || !cloudClient || !navigator.onLine) return;
        const user = state.currentUser;
        try {
          let query = cloudClient.from('admin_notifications')
            .select('id,manager_id,national_id,citizen_name,message,created_at')
            .order('created_at', { ascending: false }).limit(40);
          if (!isSuperAdmin()) query = query.eq('manager_id', getActiveManagerId());
          const { data, error } = await query;
          if (error) throw error;
          if (state.currentUser?.id !== user.id || !canManageCitizenRequests()) return;
          citizenNotifications = (data || []).filter(row => /^(حدّث المواطن بياناته مباشرة|قام المواطن بتحديث بياناته الأسرية)/.test(row.message));
          renderCitizenNotifications();
        } catch (error) {
          console.warn('Unable to load citizen notifications:', error);
        }
      }

      function renderCitizenNotifications() {
        const bell = document.getElementById('citizenBell');
        if (!bell) return;
        const canManage = canManageCitizenRequests();
        const canOpenBell = canManage || state.currentUser?.role === 'employee';
        bell.classList.toggle('hidden', !canOpenBell);
        const messages = document.getElementById('citizenBellList');
        const clearedView = clearedBellView?.userId === state.currentUser?.id &&
          clearedBellView?.managerId === getActiveManagerId() ? clearedBellView : null;
        if (canOpenBell) {
          renderBellMessages(messages, clearedView);
        } else {
          messages.replaceChildren();
          renderedBellMessages = '';
          document.getElementById('citizenBellMenu').classList.add('hidden');
          document.getElementById('citizenBellBtn').setAttribute('aria-expanded', 'false');
        }
        const notices = document.getElementById('citizenBellNotices');
        const list = document.getElementById('citizenBellNoticeList');
        notices.classList.toggle('hidden', !canManage);
        if (!canManage) {
          list.replaceChildren();
          return;
        }
        if (document.getElementById('citizenBellMenu').classList.contains('hidden')) return;
        const inWorkspace = managerId => isSuperAdmin() || (managerId || 'main') === getActiveManagerId();
        const registrations = state.selfRegistrations.filter(r =>
          inWorkspace(r.managerId) && isNewBellItem(clearedView, 'registrations', r.id, r.createdAt)
        );
        const items = [
          ...registrations.map(r => ({ name: r.fullName, nationalId: r.nationalId, time: r.createdAt, requestId: r.id,
            message: 'طلب تسجيل مواطن' })),
          ...citizenNotifications.filter(r =>
            inWorkspace(r.manager_id) && isNewBellItem(clearedView, 'notices', r.id, r.created_at)
          ).map(r => ({ name: r.citizen_name, nationalId: r.national_id, time: r.created_at, message: r.message }))
        ].sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));
        if (clearedView && !items.length) {
          notices.classList.add('hidden');
          list.replaceChildren();
          return;
        }
        list.innerHTML = items.length ? items.map(item => {
          const timestamp = Date.parse(item.time);
          const displayedTime = Number.isFinite(timestamp) ? nowDateTimeEn(new Date(timestamp)) : '—';
          const summary = `<span class="block font-bold">${escapeHtml(item.name || '—')} <bdi class="num-en">${escapeHtml(item.nationalId || '—')}</bdi></span>
            <span class="block">${escapeHtml(item.message)}</span><span class="block text-slate-500 num-en">${escapeHtml(displayedTime)}</span>`;
          return item.requestId == null
            ? `<li class="p-2.5 text-xs text-slate-700">${summary}</li>`
            : `<li><button type="button" data-citizen-request="${escapeHtml(String(item.requestId))}" class="block w-full p-2.5 text-start text-xs text-slate-700 hover:bg-rose-50">${summary}</button></li>`;
        }).join('') : '<li class="p-2.5 text-xs text-slate-500">لا توجد إشعارات</li>';
      }

      function updatePendingBadges() {
        updateRegistrantCount();
        renderCitizenNotifications();
        const pendingCount = state.pendingRequests.filter(r => r.requestType !== 'employee_note' && r.status === 'pending').length;
        ['mobileMenuPendingBadge', 'desktopPendingBadge'].forEach(id => {
          const el = document.getElementById(id);
          if (!el) return;
          el.textContent = toEnDigits(String(pendingCount));
          el.classList.toggle('hidden', pendingCount === 0);
        });
        const dashAlert = document.getElementById('dashboardPendingAlert');
        const dashCount = document.getElementById('dashboardPendingCount');
        if (dashAlert && dashCount) {
          dashCount.textContent = toEnDigits(String(pendingCount));
          dashAlert.classList.toggle('hidden', state.role !== 'admin' || pendingCount === 0);
        }

        const selfRegCount = state.selfRegistrations.length;
        ['mobileMenuSelfRegBadge', 'desktopSelfRegBadge'].forEach(id => {
          const el = document.getElementById(id);
          if (!el) return;
          el.textContent = toEnDigits(String(selfRegCount));
          el.classList.toggle('hidden', selfRegCount === 0);
        });
        const combinedBadge = document.getElementById('combinedRequestsBadge');
        if (combinedBadge) {
          const combinedCount = (state.role === 'admin' ? pendingCount : 0) + selfRegCount;
          combinedBadge.textContent = toEnDigits(String(combinedCount));
          combinedBadge.classList.toggle('hidden', combinedCount === 0);
        }

        if (state.currentUser) {
          const myPending = state.pendingRequests.filter(r => r.requestType !== 'employee_note' && r.submittedById === state.currentUser.id && r.status === 'pending').length;
          ['mobileMenuMyPendingBadge', 'desktopMyPendingBadge'].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            el.textContent = toEnDigits(String(myPending));
            el.classList.toggle('hidden', myPending === 0);
          });
        }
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
      let resetRecordsPageOnRender = false;

      function scheduleActiveTabRender({ resetRecordsPage = false } = {}) {
        resetRecordsPageOnRender ||= resetRecordsPage;
        if (activeTabRenderFrame !== null) return;
        // Give the browser a paint with the newly visible tab before rebuilding its content.
        activeTabRenderFrame = requestAnimationFrame(() => {
          activeTabRenderFrame = requestAnimationFrame(() => {
            activeTabRenderFrame = null;
            const keepRecordsPage = !resetRecordsPageOnRender;
            resetRecordsPageOnRender = false;
            if (document.body.hasAttribute('data-authenticated')) renderActiveTab(keepRecordsPage);
          });
        });
      }

      function renderActiveTab(keepRecordsPage = true) {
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
          case 'records': recordsSectionRenderers[state.recordsSection]?.(keepRecordsPage); break;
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

      function syncCreatorFilterDropdown() {
        if (state.currentTab !== 'beneficiaries') return;
        const sel = document.getElementById('benFilterCreatedBy');
        if (!sel) return;
        const prev = sel.value || 'all';
        const namesSet = new Set();
        state.beneficiaries.forEach(b => { if (b.createdByName) namesSet.add(b.createdByName); });
        state.usersList.forEach(u => { if (u.fullName) namesSet.add(u.fullName); });
        const names = Array.from(namesSet).sort((a, b) => a.localeCompare(b, 'ar'));
        sel.innerHTML = '<option value="all">كل المدخلين (الموظفين)</option>' +
          names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
        sel.value = (prev === 'all' || names.includes(prev)) ? prev : 'all';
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
        if (cloudClient) {
          const sync = cloudSyncInitialized ? syncFromCloud() : initializeCloudSync();
          if (navigator.onLine) startCloudRealtime();
          sync.catch(error => console.warn('Background cloud initialization failed:', error));
        }
        loadCampaignLinks().catch(error => console.warn('Initial campaign_links load failed:', error));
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
        if (cloudClient && cloudRealtimeChannel) void cloudClient.removeChannel(cloudRealtimeChannel);
        cloudRealtimeChannel = null;
        clearTimeout(cloudRealtimeTimer);
        cloudTablesChanged.clear();
        cloudClient = null;
        cloudStateBaseline = null;
        closeAllHeaderMenus();
        closeGlobalActionMenu();
        if (activeTabRenderFrame !== null) cancelAnimationFrame(activeTabRenderFrame);
        activeTabRenderFrame = null;
        resetRecordsPageOnRender = false;
        document.querySelectorAll('[data-modal]').forEach(modal => closeModal(modal.id));
        syncOpenModalClass();
        resetInitialPasswordForm();
        document.getElementById('loginForm').reset();
        document.getElementById('loginErrorMsg').classList.add('hidden');
        document.getElementById('loginUsername').focus();
      }

      // ---------- Self Registrations (طلبات التسجيل الذاتي) ----------
      function formatFamilyMemberText(m) {
        if (!m || typeof m !== 'object') return String(m || '');
        const name = m.full_name || m.fullName || m.name || '-';
        const rel = m.relation || m.relationship || m.kinship || '';
        const nid = m.national_id || m.nationalId || '';
        const dobOrAge = m.dob || m.birth_date || (m.age !== undefined && m.age !== '' ? `العمر: ${m.age}` : '');
        const health = m.health_status || m.healthStatus || m.health || '';
        const parts = [rel, dobOrAge, nid ? `هوية: ${nid}` : '', health].filter(Boolean);
        return parts.length ? `${name} (${parts.join(' - ')})` : name;
      }

      function getFilteredSelfRegistrations() {
        const list = state.selfRegistrations || [];
        const q = normAr(state.selfRegSearch || '');
        return list.filter(r => {
          if (!q) return true;
          const membersText = Array.isArray(r.familyMembers) ? r.familyMembers.map(formatFamilyMemberText).join(' ') : '';
          const haystack = normAr([
            r.nationalId, r.fullName, r.phone, r.whatsapp, r.address,
            r.spouseName, r.spouseNationalId, r.spousePhone, r.notes, membersText
          ].join(' '));
          return haystack.includes(q);
        });
      }

      function setSelfRegViewMode(mode, render = true) {
        state.selfRegViewMode = mode === 'cards' ? 'cards' : 'table';
        const tblBtn = document.getElementById('selfRegModeTableBtn');
        const cardBtn = document.getElementById('selfRegModeCardBtn');
        const tblWrap = document.getElementById('selfRegTableWrapper');
        const cardWrap = document.getElementById('selfRegCardsContainer');
        if (tblBtn && cardBtn) {
          if (state.selfRegViewMode === 'cards') {
            cardBtn.className = 'app-btn-sm btn-active-emerald';
            tblBtn.className = 'app-btn-sm border border-transparent text-slate-600';
          } else {
            tblBtn.className = 'app-btn-sm btn-active-emerald';
            cardBtn.className = 'app-btn-sm border border-transparent text-slate-600';
          }
        }
        if (!render) return;
        const hasRows = (getFilteredSelfRegistrations().length > 0);
        if (tblWrap) tblWrap.classList.toggle('hidden', !hasRows || state.selfRegViewMode !== 'table');
        if (cardWrap) cardWrap.classList.toggle('hidden', !hasRows || state.selfRegViewMode !== 'cards');
      }

      function renderSelfRegistrationsView() {
        if (state.currentTab !== 'self-registrations') return;
        const tbody = document.getElementById('selfRegTableBody');
        const cardsEl = document.getElementById('selfRegCardsContainer');
        const wrapper = document.getElementById('selfRegTableWrapper');
        const noMsg = document.getElementById('noSelfRegMsg');
        if (!tbody || !wrapper || !noMsg) return;

        const filtered = getFilteredSelfRegistrations();
        if (!filtered.length) {
          tbody.innerHTML = '';
          if (cardsEl) cardsEl.innerHTML = '';
          wrapper.classList.add('hidden');
          if (cardsEl) cardsEl.classList.add('hidden');
          noMsg.classList.remove('hidden');
          return;
        }
        noMsg.classList.add('hidden');
        wrapper.classList.toggle('hidden', state.selfRegViewMode !== 'table');
        if (cardsEl) cardsEl.classList.toggle('hidden', state.selfRegViewMode !== 'cards');

        const buildMenuAttr = r => {
          const ridStr = String(r.id ?? '');
          const actions = [
            { action: 'selfreg-read', id: ridStr, label: 'عرض للقراءة', type: 'view' },
            { action: 'selfreg-edit', id: ridStr, label: 'تعديل', type: 'edit' }
          ];
          if (state.role === 'admin') actions.push({ action: 'selfreg-delete', id: ridStr, label: 'حذف', type: 'delete' });
          return encodeURIComponent(JSON.stringify(actions));
        };

        const dotsSvg = '<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M10 6a1.75 1.75 0 110-3.5 1.75 1.75 0 010 3.5zm0 5.75a1.75 1.75 0 110-3.5 1.75 1.75 0 010 3.5zm0 5.75a1.75 1.75 0 110-3.5 1.75 1.75 0 010 3.5z"/></svg>';

        tbody.innerHTML = filtered.map(r => {
          const menuData = buildMenuAttr(r);

          return `<tr class="hover:bg-slate-50/70 transition-colors">
            <td class="p-3.5 font-semibold text-slate-900"><div><span>${escapeHtml(r.fullName || '-')}</span></div></td>
            <td class="p-3.5 font-bold num-en text-slate-900">${escapeHtml(toEnDigits(r.nationalId || '-'))}</td>
            <td class="p-3.5 num-en text-slate-700">${escapeHtml(formatIsoDate(r.dob) || '-')}</td>
            <td class="p-3.5 num-en text-slate-800">${escapeHtml(toEnDigits(r.phone || '-'))}</td>
            <td class="p-3.5 text-center">
              <button type="button" data-menu-actions="${menuData}" aria-label="خيارات الطلب" class="inline-flex items-center justify-center p-2.5 rounded-xl text-slate-600 hover:bg-slate-100 transition">${dotsSvg}</button>
            </td>
          </tr>`;
        }).join('');

        if (cardsEl) {
          cardsEl.innerHTML = filtered.map(r => {
            const menuData = buildMenuAttr(r);

            return `<div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-bold text-base text-slate-900">${escapeHtml(r.fullName || '-')}</span>
                </div>
                <div class="text-sm text-slate-700 space-y-1">
                  <div><span class="text-slate-500">رقم الهوية:</span> <span class="font-bold num-en text-slate-900">${escapeHtml(toEnDigits(r.nationalId || '-'))}</span></div>
                  <div><span class="text-slate-500">تاريخ الميلاد:</span> <span class="num-en text-slate-800">${escapeHtml(formatIsoDate(r.dob) || '-')}</span></div>
                  <div><span class="text-slate-500">رقم الهاتف:</span> <span class="num-en text-slate-800">${escapeHtml(toEnDigits(r.phone || '-'))}</span></div>
                </div>
              </div>
              <div class="shrink-0 flex items-start justify-end pl-1">
                <button type="button" data-menu-actions="${menuData}" aria-label="خيارات الطلب" class="inline-flex items-center justify-center p-2.5 -m-1 rounded-xl text-slate-600 hover:bg-slate-100 transition">${dotsSvg}</button>
              </div>
            </div>`;
          }).join('');
        }
      }

      function openSelfRegFamilyModal(id) {
        const r = (state.selfRegistrations || []).find(x => String(x.id) === String(id));
        if (!r) return;
        renderFamilyModal(r);
      }

      function renderFamilyModal(r, beneficiary = null) {
        document.getElementById('registrantDbUpdateReview')?.remove();
        document.getElementById('selfRegFamilyTitle').textContent = `أفراد الأسرة والأبناء — ${r.fullName || ''}`;
        document.getElementById('selfRegFamilySubtitle').textContent = `رقم الهوية: ${toEnDigits(r.nationalId || '-')} | عدد أفراد الأسرة المسجل: ${toEnDigits(String(r.familyCount || 0))}`;

        const spouseBox = document.getElementById('selfRegSpouseBox');
        const spouseDetails = document.getElementById('selfRegSpouseDetails');
        const spouseParts = [
          r.spouseName ? `الاسم: ${r.spouseName}` : '',
          r.spouseNationalId ? `رقم الهوية: ${toEnDigits(r.spouseNationalId)}` : '',
          r.spousePhone ? `الهاتف: ${toEnDigits(r.spousePhone)}` : ''
        ].filter(Boolean);
        if (spouseParts.length) {
          spouseBox.classList.remove('hidden');
          spouseDetails.textContent = spouseParts.join(' | ');
        } else {
          spouseBox.classList.add('hidden');
        }

        const listEl = document.getElementById('selfRegFamilyList');
        const selKidsBox = document.getElementById('selfRegSelectedChildrenBox');
        const selKidsList = document.getElementById('selfRegSelectedChildrenList');
        const selKids = normalizeChildrenArr(r.selectedChildren);
        if (selKidsBox && selKidsList) {
          if (selKids.length) {
            selKidsBox.classList.remove('hidden');
            selKidsList.innerHTML = selKids.map(c => {
              const nm = c.full_name || c.fullName || c.name || '-';
              const idStr = toEnDigits(c.national_id || c.nationalId || '');
              const dobStr = toEnDigits(c.dob || c.birth_date || '');
              return `<span class="px-2.5 py-1 rounded-lg border border-emerald-400 bg-white text-emerald-900 font-semibold">${escapeHtml(nm)}${idStr ? ` (<span class="num-en">${escapeHtml(idStr)}</span>)` : ''}${dobStr ? ` · <span class="num-en">${escapeHtml(dobStr)}</span>` : ''}</span>`;
            }).join('');
          } else {
            selKidsBox.classList.add('hidden');
            selKidsList.innerHTML = '';
          }
        }
        const members = Array.isArray(r.familyMembers) ? r.familyMembers : [];
        if (!members.length) {
          listEl.innerHTML = '<div class="p-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-slate-200">لا توجد بيانات لأفراد الأسرة أو الأبناء في هذا الطلب.</div>';
        } else {
          listEl.innerHTML = `<div class="max-w-full overflow-x-auto border border-slate-200 rounded-xl"><table class="w-full text-right text-xs"><thead class="bg-slate-50 text-slate-700 font-bold border-b border-slate-200"><tr><th class="p-2.5">#</th><th class="p-2.5">الاسم</th><th class="p-2.5">صلة القرابة</th><th class="p-2.5">رقم الهوية</th><th class="p-2.5">تاريخ الميلاد / العمر</th><th class="p-2.5">الوضع الصحي / ملاحظات</th></tr></thead><tbody class="divide-y divide-slate-100">${members.map((m, idx) => {
            const obj = (m && typeof m === 'object') ? m : { name: String(m || '') };
            const name = obj.full_name || obj.fullName || obj.name || '-';
            const rel = obj.relation || obj.relationship || obj.kinship || '-';
            const nid = toEnDigits(obj.national_id || obj.nationalId || '-');
            const dobAge = toEnDigits(obj.dob || obj.birth_date || (obj.age !== undefined && obj.age !== '' ? `${obj.age} سنة` : '-'));
            const health = obj.health_status || obj.healthStatus || obj.health || obj.notes || '-';
            return `<tr><td class="p-2.5 num-en text-slate-500">${idx + 1}</td><td class="p-2.5 font-semibold text-slate-900">${escapeHtml(name)}</td><td class="p-2.5 text-slate-700">${escapeHtml(rel)}</td><td class="p-2.5 num-en text-slate-700">${escapeHtml(nid)}</td><td class="p-2.5 num-en text-slate-700">${escapeHtml(dobAge)}</td><td class="p-2.5 text-slate-600">${escapeHtml(health)}</td></tr>`;
          }).join('')}</tbody></table></div>`;
        }
        if (beneficiary?.pendingDbUpdate && canApproveRegistrantUpdate(beneficiary)) {
          listEl.before(renderRegistrantDbUpdateReview(beneficiary));
        }
        openModal('selfRegFamilyModal');
      }

      function syncSelfRegWhatsappLink() {
        const link = document.getElementById('selfRegWhatsappLink');
        const input = document.getElementById('selfRegEditWhatsapp');
        if (!link || !input) return;
        let digits = toEnDigits(input.value || '').replace(/[^\d]/g, '');
        if (digits.startsWith('05') && digits.length === 10) digits = '970' + digits.slice(1);
        else if (digits.startsWith('00')) digits = digits.slice(2);
        if (digits.length >= 7) {
          link.href = `https://wa.me/${digits}`;
          link.classList.remove('hidden');
        } else {
          link.href = '#';
          link.classList.add('hidden');
        }
      }

      function toggleSelfRegSpouseSection() {
        const sel = document.getElementById('selfRegEditMaritalStatus');
        const sec = document.getElementById('selfRegEditSpouseSection');
        if (!sel || !sec) return;
        const val = (sel.value || '').trim();
        const isMarried = val.includes('متزوج');
        sec.classList.toggle('hidden', !isMarried);
      }

      function toggleSelfRegHealthDetails() {
        const checked = document.querySelector('input[name="selfRegHealthRadio"]:checked');
        const wrap = document.getElementById('selfRegEditHealthDetailsWrap');
        if (!wrap) return;
        wrap.classList.toggle('hidden', !checked || checked.value === 'سليم');
      }

      function addSelfRegMemberRow(member = {}) {
        const listEl = document.getElementById('selfRegEditFamilyMembersList');
        const hintEl = document.getElementById('selfRegNoMembersHint');
        if (!listEl) return;
        const row = document.createElement('div');
        row.className = 'selfreg-member-row p-3.5 rounded-xl border border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-12 gap-3 items-end';
        const nameVal = member.full_name || member.fullName || member.name || '';
        const nidVal = toEnDigits(member.national_id || member.nationalId || '');
        const dobVal = formatIsoDate(member.dob || member.birth_date);
        row.innerHTML = `
          <div class="sm:col-span-4">
            <label class="app-label">الاسم الكامل</label>
            <input type="text" class="app-input selfreg-m-name" value="${escapeHtml(nameVal)}" placeholder="اسم الفرد">
          </div>
          <div class="sm:col-span-3">
            <label class="app-label">رقم الهوية (9 أرقام)</label>
            <input type="text" inputmode="numeric" maxlength="15" class="app-input num-en selfreg-m-nid" value="${escapeHtml(nidVal)}" placeholder="400000000">
          </div>
          <div class="sm:col-span-4">
            <label class="app-label">تاريخ الميلاد</label>
            <input type="hidden" class="split-date-input selfreg-m-dob" data-year-min="1930" data-year-max="2026" value="${escapeHtml(dobVal)}">
          </div>
          <div class="sm:col-span-1 flex justify-end">
            <button type="button" class="selfreg-m-del app-btn-sm border border-rose-400 text-rose-700 w-full sm:w-auto">حذف</button>
          </div>
        `;
        listEl.appendChild(row);
        if (typeof window.__tamkeenInitSplitDates === 'function') window.__tamkeenInitSplitDates(row);
        if (hintEl) hintEl.classList.add('hidden');
      }

      let selfRegCardSnapshot = null;

      function renderSelfRegEditFields(r) {
        document.getElementById('selfRegEditId').value = String(r.id);
        const typeBadge = document.getElementById('selfRegCardTypeBadge');
        if (typeBadge) typeBadge.classList.toggle('hidden', (r.requestType || r.request_type) !== 'update');

        document.getElementById('selfRegEditNationalId').value = toEnDigits(r.nationalId || '');
        document.getElementById('selfRegEditFullName').value = r.fullName || '';
        document.getElementById('selfRegEditDob').value = formatIsoDate(r.dob);
        document.getElementById('selfRegEditPhone').value = toEnDigits(r.phone || '');
        document.getElementById('selfRegEditWhatsapp').value = toEnDigits(r.whatsapp || '');
        syncSelfRegWhatsappLink();

        const mSel = document.getElementById('selfRegEditMaritalStatus');
        const rawMarital = (r.maritalStatus || '').trim();
        let mappedMarital = rawMarital;
        if (rawMarital === 'متزوج' || rawMarital === 'متزوجة') mappedMarital = 'متزوج/متزوجة';
        else if (rawMarital === 'أعزب' || rawMarital === 'عزباء') mappedMarital = 'أعزب/عزباء';
        else if (rawMarital === 'أرمل' || rawMarital === 'أرملة') mappedMarital = 'أرمل/أرملة';
        else if (rawMarital === 'مطلق' || rawMarital === 'مطلقة') mappedMarital = 'مطلق/مطلقة';
        else if (rawMarital === 'مهجور' || rawMarital === 'مهجورة') mappedMarital = 'مهجور/ة';
        if (mappedMarital && !Array.from(mSel.options).some(o => o.value === mappedMarital)) {
          const opt = document.createElement('option');
          opt.value = mappedMarital; opt.textContent = mappedMarital;
          mSel.appendChild(opt);
        }
        mSel.value = mappedMarital;
        toggleSelfRegSpouseSection();

        document.getElementById('selfRegEditSpouseName').value = r.spouseName || '';
        document.getElementById('selfRegEditSpouseNationalId').value = toEnDigits(r.spouseNationalId || '');
        document.getElementById('selfRegEditSpouseDob').value = formatIsoDate(r.spouseDob);
        document.getElementById('selfRegEditSpousePhone').value = toEnDigits(r.spousePhone || '');
        document.getElementById('selfRegEditFamilyCount').value = r.familyCount !== '' && r.familyCount != null ? toEnDigits(String(r.familyCount)) : '';

        const listEl = document.getElementById('selfRegEditFamilyMembersList');
        const hintEl = document.getElementById('selfRegNoMembersHint');
        listEl.innerHTML = '';
        const members = Array.isArray(r.familyMembers) ? r.familyMembers : [];
        if (members.length) {
          members.forEach(m => addSelfRegMemberRow(m));
          if (hintEl) hintEl.classList.add('hidden');
        } else {
          if (hintEl) hintEl.classList.remove('hidden');
        }

        const rawHealth = (r.healthStatus || '').trim();
        const isHealthy = !rawHealth || rawHealth === 'سليم' || rawHealth === 'سليم والحمد لله';
        const radios = document.querySelectorAll('input[name="selfRegHealthRadio"]');
        radios.forEach(rad => { rad.checked = isHealthy ? (rad.value === 'سليم') : (rad.value !== 'سليم'); });
        document.getElementById('selfRegEditHealthDetails').value = r.healthDetails || (!isHealthy ? rawHealth : '');
        toggleSelfRegHealthDetails();

        document.getElementById('selfRegEditAddress').value = r.address || '';
        document.getElementById('selfRegEditNotes').value = r.notes || '';

      }

      function setSelfRegReadOnly(readOnly) {
        const form = document.getElementById('selfRegEditForm');
        form.dataset.readOnly = String(readOnly);
        form.querySelectorAll('input, select, textarea, button').forEach(control => {
          control.disabled = readOnly;
        });
        const saveButton = document.getElementById('selfRegSaveChangesBtn');
        saveButton.hidden = readOnly;
        saveButton.disabled = readOnly;
      }

      function openSelfRegEditModal(id, { readOnly = false } = {}) {
        const r = state.selfRegistrations.find(row => String(row.id) === String(id));
        if (!r) return;
        selfRegCardSnapshot = structuredClone(r);
        renderSelfRegEditFields(selfRegCardSnapshot);
        setSelfRegReadOnly(readOnly);
        openModal('selfRegEditModal');
        const overlay = document.getElementById('selfRegEditModal');
        overlay.scrollTop = 0;
        overlay.querySelector('[data-close-modal]').focus({ preventScroll: true });
      }

      async function saveSelfRegEditForm(e) {
        e.preventDefault();
        const form = document.getElementById('selfRegEditForm');
        const saveBtn = document.getElementById('selfRegSaveChangesBtn');
        if (!selfRegCardSnapshot || form.dataset.readOnly === 'true' || saveBtn.disabled || !form.reportValidity()) return;
        const id = document.getElementById('selfRegEditId').value;
        const current = state.selfRegistrations.find(row => String(row.id) === id);
        if (!current) return;
        const r = { ...current };

        r.nationalId = toEnDigits(document.getElementById('selfRegEditNationalId').value).trim();
        r.fullName = document.getElementById('selfRegEditFullName').value.trim();
        r.dob = formatIsoDate(document.getElementById('selfRegEditDob').value);
        r.phone = toEnDigits(document.getElementById('selfRegEditPhone').value).trim();
        r.whatsapp = toEnDigits(document.getElementById('selfRegEditWhatsapp').value).trim();
        r.maritalStatus = document.getElementById('selfRegEditMaritalStatus').value.trim();
        r.spouseName = document.getElementById('selfRegEditSpouseName').value.trim();
        r.spouseNationalId = toEnDigits(document.getElementById('selfRegEditSpouseNationalId').value).trim();
        r.spouseDob = formatIsoDate(document.getElementById('selfRegEditSpouseDob').value);
        r.spousePhone = toEnDigits(document.getElementById('selfRegEditSpousePhone').value).trim();

        const fcRaw = document.getElementById('selfRegEditFamilyCount').value.trim();
        r.familyCount = fcRaw !== '' ? parseInt(toEnDigits(fcRaw), 10) : '';

        const memberRows = Array.from(document.querySelectorAll('#selfRegEditFamilyMembersList .selfreg-member-row'));
        r.familyMembers = memberRows.map(row => ({
          full_name: row.querySelector('.selfreg-m-name')?.value.trim() || '',
          national_id: toEnDigits(row.querySelector('.selfreg-m-nid')?.value || '').trim(),
          dob: formatIsoDate(row.querySelector('.selfreg-m-dob')?.value)
        })).filter(m => m.full_name || m.national_id || m.dob);

        const healthChecked = document.querySelector('input[name="selfRegHealthRadio"]:checked');
        r.healthStatus = healthChecked ? healthChecked.value : 'سليم';
        r.healthDetails = r.healthStatus === 'سليم' ? '' : (document.getElementById('selfRegEditHealthDetails').value.trim());
        r.address = document.getElementById('selfRegEditAddress').value.trim();
        r.notes = document.getElementById('selfRegEditNotes').value.trim();
        r.updatedAt = nowDateTimeEn();

        const snapshot = selfRegCardSnapshot;
        saveBtn.disabled = true;
        try {
          if (!await syncRecordToCloud('self_registrations', r, 'id')) {
            showToast('تعذر جدولة حفظ بطاقة الأسرة. يرجى المحاولة مرة أخرى.', false);
            return;
          }
          const index = state.selfRegistrations.findIndex(row => String(row.id) === id);
          if (index !== -1) state.selfRegistrations[index] = r;
          recordAuditLog('update', 'self_registrations', r.id, `تعديل بطاقة طلب التسجيل الذاتي: ${r.fullName} (${r.nationalId})`);
          if (selfRegCardSnapshot === snapshot) closeModal('selfRegEditModal');
          refreshAllViews();
          showToast('تم حفظ تعديلات بطاقة الأسرة وجدولة مزامنتها');
        } finally {
          if (selfRegCardSnapshot === snapshot) saveBtn.disabled = false;
        }
      }

      function exportSelfRegExcel(list) {
        const statusLabels = {
          pending: 'قيد الانتظار',
          approved: 'مقبول',
          rejected: 'مرفوض',
          transferred: 'تم الترحيل للمسجلين'
        };
        const headers = [
          'رقم الهوية', 'الاسم', 'نوع الطلب', 'الهاتف', 'الواتساب', 'تاريخ الميلاد',
          'الحالة الاجتماعية', 'بيانات الزوج/ة',
          'عدد أفراد الأسرة', 'أفراد الأسرة',
          'العنوان', 'الوضع الصحي', 'ملاحظات', 'حالة الطلب', 'تاريخ التسجيل'
        ];
        const rows = list.map(r => {
          const membersStr = Array.isArray(r.familyMembers) && r.familyMembers.length
            ? r.familyMembers.map(formatFamilyMemberText).join(' | ')
            : '';
          const spouseStr = [
            r.spouseName ? `الاسم: ${r.spouseName}` : '',
            r.spouseNationalId ? `الهوية: ${toEnDigits(r.spouseNationalId)}` : '',
            r.spouseDob ? `الميلاد: ${toEnDigits(r.spouseDob)}` : '',
            r.spousePhone ? `الهاتف: ${toEnDigits(r.spousePhone)}` : ''
          ].filter(Boolean).join(' | ');
          const reqTypeLabel = (r.requestType || r.request_type) === 'update' ? 'تعديل' : 'جديد';
          const healthFull = [r.healthStatus, r.healthDetails].filter(Boolean).join(' - ');
          const statusLabel = statusLabels[r.status] || statusLabels.pending;
          return [
            r.nationalId || '', r.fullName || '', reqTypeLabel, r.phone || '', r.whatsapp || '', r.dob || '',
            r.maritalStatus || '', spouseStr,
            r.familyCount ?? '', membersStr,
            r.address || '', healthFull, r.notes || '', statusLabel, r.createdAt || ''
          ];
        });
        downloadNativeExcel(headers, rows, `طلبات_التسجيل_الذاتي_${todayISO()}`, 'طلبات التسجيل الذاتي');
        showToast('تم تصدير كشف طلبات التسجيل الذاتي الكامل (.xlsx)');
      }

      // ---------- Approvals (Maker-Checker) ----------
      const FIELD_LABELS_AR = {
        nationalId: 'رقم الهوية', fullName: 'الاسم الكامل', phone: 'رقم الهاتف', dob: 'تاريخ الميلاد',
        maritalStatus: 'الحالة الاجتماعية', familyCount: 'أفراد الأسرة', education: 'المستوى التعليمي',
        address: 'العنوان', healthStatus: 'الوضع الصحي', notes: 'ملاحظات', photoImg: 'الصورة الشخصية',
        difficultyLevel: 'درجة الصعوبة'
      };

      function getChronologicalAuditLogs() {
        return state.auditLogs.map(log => {
          const timestamp = toEnDigits(log.createdAt).trim();
          const date = formatIsoDate(timestamp);
          const time = /[T\s](\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)$/i.exec(timestamp)?.[1];
          const instant = date && time ? Date.parse(date + 'T' + time) : NaN;
          return { ...log, createdAt: Number.isFinite(instant) ? nowDateTimeEn(new Date(instant)) : date };
        }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }

      function renderAdminActionsReportView() {
        if (state.currentTab !== 'records' || state.recordsSection !== 'admin-actions') return;
        const container = document.getElementById('adminActionsListContainer');
        const noMsg = document.getElementById('noAdminActionsMsg');
        if (!container || !noMsg) return;
        const timeF = (document.getElementById('adminActionsTimeFilter') && document.getElementById('adminActionsTimeFilter').value) || 'today';
        const q = normAr((document.getElementById('adminActionsSearchInput') && document.getElementById('adminActionsSearchInput').value) || '');
        const todayStr = nowDateTimeEn().slice(0, 10);
        const list = getChronologicalAuditLogs().filter(l => {
          if (l.actorRole !== 'مدير النظام') return false;
          if (timeF === 'today' && (!l.createdAt || !l.createdAt.startsWith(todayStr))) return false;
          if (q) {
            const m = normAr(l.actorName).includes(q) || normAr(l.summary).includes(q) || normAr(l.entityType).includes(q) || normAr(l.actionType).includes(q);
            if (!m) return false;
          }
          return true;
        });
        const pagBar = document.getElementById('adminActionsPaginationBar');
        if (!list.length) {
          container.innerHTML = '';
          noMsg.classList.remove('hidden');
          if (pagBar) pagBar.classList.add('hidden');
          return;
        }
        noMsg.classList.add('hidden');
        const PAGE_SIZE = 10;
        const totalCount = list.length;
        const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
        if (state.adminActionsCurrentPage > totalPages) state.adminActionsCurrentPage = totalPages;
        if (state.adminActionsCurrentPage < 1) state.adminActionsCurrentPage = 1;
        const startIdx = (state.adminActionsCurrentPage - 1) * PAGE_SIZE;
        const pageList = list.slice(startIdx, startIdx + PAGE_SIZE);
        if (pagBar) {
          pagBar.classList.remove('hidden');
          document.getElementById('adminActionsPaginationInfo').innerHTML = `عرض <span class="num-en">${startIdx + 1}-${startIdx + pageList.length}</span> من <span class="num-en">${totalCount}</span>`;
          document.getElementById('adminActionsPageStatus').innerHTML = `صفحة <span class="num-en">${state.adminActionsCurrentPage}</span> من <span class="num-en">${totalPages}</span>`;
          document.getElementById('adminActionsPrevPageBtn').disabled = state.adminActionsCurrentPage <= 1;
          document.getElementById('adminActionsNextPageBtn').disabled = state.adminActionsCurrentPage >= totalPages;
        }
        container.innerHTML = pageList.map(l => `
          <article class="records-activity-entry bg-white rounded-2xl border border-slate-200 border-t-4 border-t-indigo-500 shadow-sm">
            <div class="records-activity-main">
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2 py-0.5 rounded-full border border-indigo-300 text-indigo-800 text-xs">${escapeHtml(l.actionType)}</span>
                <span class="text-xs text-slate-600">${escapeHtml(l.entityType)}</span>
              </div>
              <p class="records-activity-summary">${escapeHtml(l.summary)}</p>
            </div>
            <div class="records-activity-meta text-xs text-slate-600">
              <time class="num-en records-activity-time">${escapeHtml(l.createdAt || '—')}</time>
              <span>المدير: ${escapeHtml(l.actorName || '—')}</span>
            </div>
          </article>`).join('');
      }

      function renderApprovalsView() {
        if (state.currentTab !== 'approvals') return;
        const container = document.getElementById('approvalsListContainer');
        const noMsg = document.getElementById('noApprovalsMsg');
        const filter = document.getElementById('approvalsStatusFilter').value;
        const list = state.pendingRequests.filter(r => r.requestType !== 'employee_note' && (filter === 'all' || r.status === filter));
        if (!list.length) {
          container.innerHTML = '';
          noMsg.classList.remove('hidden');
          return;
        }
        noMsg.classList.add('hidden');
        const REQ_TYPE_META = {
          create: { label: 'إضافة مستفيد جديد', cls: 'border-emerald-300 text-emerald-800' },
          update: { label: 'تعديل بيانات مستفيد / حالة', cls: 'border-sky-300 text-sky-800' },
          add_to_needy: { label: 'إدراج أفراد في الحالات', cls: 'border-rose-300 text-rose-800' },
          add_to_aid: { label: 'ترشيح / إدراج في المساعدات', cls: 'border-sky-300 text-sky-800' },
          add_to_training: { label: 'ترشيح / إدراج في التدريب', cls: 'border-amber-300 text-amber-800' },
          add_donor: { label: 'إضافة مانح', cls: 'border-purple-300 text-purple-800' }
        };
        container.innerHTML = list.map(req => {
          const meta = REQ_TYPE_META[req.requestType] || REQ_TYPE_META.update;
          const statusLabel = req.status === 'pending' ? 'قيد المراجعة' : (req.status === 'approved' ? 'معتمد' : 'مرفوض');
          const statusCls = req.status === 'pending' ? 'border-amber-400 text-amber-800' : (req.status === 'approved' ? 'border-emerald-400 text-emerald-800' : 'border-rose-400 text-rose-800');
          const oldD = req.oldData || {};
          const newD = req.newData || {};
          let titleLine = '';
          let diffHtml = '';

          if (req.requestType === 'add_donor') {
            titleLine = escapeHtml(newD.name || 'مانح جديد');
            diffHtml = `<div class="p-3 rounded-xl border border-purple-200 bg-purple-50/40 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div><span class="text-slate-500 block">الاسم:</span><span>${escapeHtml(newD.name || '-')}</span></div>
              <div><span class="text-slate-500 block">النوع:</span><span>${escapeHtml(newD.type || '-')}</span></div>
              <div><span class="text-slate-500 block">الهاتف:</span><span class="num-en">${escapeHtml(newD.phone || '-')}</span></div>
              <div><span class="text-slate-500 block">العنوان:</span><span>${escapeHtml(newD.address || '-')}</span></div>
            </div>`;
          } else if (req.requestType === 'add_to_needy') {
            const ids = Array.isArray(newD.nationalIds) ? newD.nationalIds : [];
            const names = ids.map(nid => {
              const b = state.beneficiaries.find(x => x.nationalId === nid);
              return b ? `${b.fullName} (${nid})` : nid;
            });
            titleLine = `إدراج (${toEnDigits(String(ids.length))}) أسرة في الحالات — ${escapeHtml(newD.difficultyLevel || 'غير محدد')}`;
            diffHtml = `<div class="p-3 rounded-xl border border-rose-200 bg-rose-50/40 space-y-1.5 text-xs">
              <div><span class="text-slate-500">درجة الصعوبة المقترحة:</span> <strong class="text-rose-800">${escapeHtml(newD.difficultyLevel || 'غير محدد')}</strong></div>
              <div><span class="text-slate-500">الأفراد المحددين:</span> <span class="text-slate-800 num-en">${escapeHtml(names.join('، ') || '-')}</span></div>
            </div>`;
          } else if (req.requestType === 'add_to_aid') {
            const ids = Array.isArray(newD.nationalIds) ? newD.nationalIds : [];
            const names = ids.map(nid => {
              const b = state.beneficiaries.find(x => x.nationalId === nid);
              return b ? `${b.fullName} (${nid})` : nid;
            });
            titleLine = `ترشيح (${toEnDigits(String(ids.length))}) مستفيد لمساعدة: ${escapeHtml(newD.description || '-')}`;
            diffHtml = `<div class="p-3 rounded-xl border border-sky-200 bg-sky-50/40 space-y-1.5 text-xs">
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div><span class="text-slate-500 block">التفاصيل:</span><span>${escapeHtml(newD.description || '-')}</span></div>
                <div><span class="text-slate-500 block">النوع:</span><span>${escapeHtml(newD.type || '-')}</span></div>
                <div><span class="text-slate-500 block">القيمة / الكمية:</span><span class="num-en">${escapeHtml(newD.amount || '-')}</span></div>
                <div><span class="text-slate-500 block">التاريخ:</span><span class="num-en">${escapeHtml(newD.date || '-')}</span></div>
              </div>
              <div><span class="text-slate-500">المرشحون (${toEnDigits(String(ids.length))}):</span> <span class="text-slate-800 num-en">${escapeHtml(names.join('، ') || '-')}</span></div>
            </div>`;
          } else if (req.requestType === 'add_to_training') {
            const ids = Array.isArray(newD.nationalIds) ? newD.nationalIds : [];
            const names = ids.map(nid => {
              const b = state.beneficiaries.find(x => x.nationalId === nid);
              return b ? `${b.fullName} (${nid})` : nid;
            });
            titleLine = `ترشيح (${toEnDigits(String(ids.length))}) متدرب لتدريب: ${escapeHtml(newD.title || '-')}`;
            diffHtml = `<div class="p-3 rounded-xl border border-amber-200 bg-amber-50/40 space-y-1.5 text-xs">
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div><span class="text-slate-500 block">التدريب:</span><span>${escapeHtml(newD.title || '-')}</span></div>
                <div><span class="text-slate-500 block">المدرب:</span><span>${escapeHtml(newD.trainer || '-')}</span></div>
                <div><span class="text-slate-500 block">التاريخ:</span><span class="num-en">${escapeHtml(newD.date || '-')}</span></div>
                <div><span class="text-slate-500 block">الوضع:</span><span>${newD.existingWorkshopId ? 'إلحاق بتدريب قائم' : 'برنامج تدريب جديد'}</span></div>
              </div>
              <div><span class="text-slate-500">المرشحون (${toEnDigits(String(ids.length))}):</span> <span class="text-slate-800 num-en">${escapeHtml(names.join('، ') || '-')}</span></div>
            </div>`;
          } else {
            const isCreate = req.requestType === 'create';
            const keys = ['fullName', 'phone', 'dob', 'maritalStatus', 'familyCount', 'education', 'address', 'healthStatus', 'notes', 'difficultyLevel'].filter(k => k !== 'difficultyLevel' || oldD.difficultyLevel !== undefined || newD.difficultyLevel !== undefined);
            titleLine = `${escapeHtml(newD.fullName || req.nationalId)} <span class="num-en text-slate-500">(${escapeHtml(req.nationalId)})</span>`;
            if (isCreate) {
              diffHtml = `<div class="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                <div><span class="text-slate-400 block">رقم الهوية:</span><span class="num-en">${escapeHtml(newD.nationalId || '')}</span></div>
                ${keys.map(k => `<div><span class="text-slate-400 block">${escapeHtml(FIELD_LABELS_AR[k])}:</span><span class="${k==='phone'||k==='dob'||k==='familyCount'?'num-en':''}">${escapeHtml(String(newD[k] || '-'))}</span></div>`).join('')}
              </div>`;
            } else {
              diffHtml = `<div class="max-w-full overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full text-right text-xs">
                  <thead class="text-slate-700 border-b border-slate-200">
                    <tr><th class="p-2">الحقل</th><th class="p-2">البيانات القديمة</th><th class="p-2">البيانات الجديدة المقترحة</th></tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    ${keys.map(k => {
                      const ov = String(oldD[k] ?? '');
                      const nv = String(newD[k] ?? '');
                      const changed = ov !== nv;
                      return `<tr class="${changed ? 'bg-amber-50/70' : ''}">
                        <td class="p-2 text-slate-600">${escapeHtml(FIELD_LABELS_AR[k])}</td>
                        <td class="p-2 text-slate-500 ${k==='phone'||k==='dob'||k==='familyCount'?'num-en':''}">${escapeHtml(ov || '-')}</td>
                        <td class="p-2 ${changed ? 'text-emerald-800' : 'text-slate-700'} ${k==='phone'||k==='dob'||k==='familyCount'?'num-en':''}">${escapeHtml(nv || '-')} ${changed ? '<span class="text-[10px] text-amber-700">(تعديل)</span>' : ''}</td>
                      </tr>`;
                    }).join('')}
                  </tbody>
                </table>
              </div>`;
            }
          }

          return `
            <div class="bg-white p-4 rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 shadow-sm space-y-3 text-xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="space-y-0.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full border text-[11px] ${meta.cls}">${meta.label}</span>
                    <span class="text-slate-900 text-sm">${titleLine}</span>
                  </div>
                  <p class="text-[11px] text-slate-500 num-en">أُرسل بواسطة: ${escapeHtml(req.submittedByName)} | التاريخ: ${escapeHtml(req.submittedAt)}</p>
                </div>
                <span class="px-2.5 py-1 rounded-full border text-[11px] ${statusCls}">${statusLabel}</span>
              </div>
              ${diffHtml}
              ${req.status === 'pending' ? `
                <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                  <button type="button" data-action="reject-request" data-id="${escapeHtml(req.id)}" class="app-btn-sm border border-rose-500 text-rose-700">رفض الطلب</button>
                  <button type="button" data-action="approve-request" data-id="${escapeHtml(req.id)}" class="app-btn-sm border border-emerald-600 text-emerald-700">اعتماد وموافقة</button>
                </div>` : `
                <p class="text-[11px] text-slate-500 num-en">تمت المراجعة بواسطة: ${escapeHtml(req.reviewedByName || '-')} | ${escapeHtml(req.reviewedAt || '-')}</p>
              `}
            </div>`;
        }).join('');
      }

      async function approvePendingRequest(reqId) {
        if (state.role !== 'admin') return;
        const req = state.pendingRequests.find(r => r.id === reqId && r.requestType !== 'employee_note');
        if (!req || req.status !== 'pending') return;
        const now = nowDateTimeEn();
        const nd = req.newData || {};
        const managerId = req.managerId || getActiveManagerId();
        const target = { nationalId: req.nationalId, managerId };
        if (req.requestType === 'create' || (req.requestType === 'update' && !registrantInWorkspace(req.nationalId, managerId))) {
          const generation = authGeneration;
          try {
            const status = (await checkRegistrantRows([target])).get(selfRegPickerKey(target));
            if (generation !== authGeneration || req.status !== 'pending') return;
            if (status !== 'new') { showToast(registrationConflictMessage(status), false); return; }
          } catch {
            if (generation === authGeneration) showToast('تعذر فحص تكرار رقم الهوية', false);
            return;
          }
        }

        if (req.requestType === 'add_donor') {
          if (nd && nd.name && !state.donors.some(d => d.id === nd.id)) {
            state.donors.push(nd);
            syncDonorDropdowns();
          }
          recordAuditLog('اعتماد طلب', 'المانحين', nd.id || req.id, `اعتماد إضافة المانح (${nd.name || '-'}) المرسل من ${req.submittedByName}`);
        } else if (req.requestType === 'add_to_needy') {
          const ids = Array.isArray(nd.nationalIds) ? nd.nationalIds : [];
          const level = nd.difficultyLevel || '';
          const existing = new Set(state.needyFamilies.map(n => n.nationalId));
          ids.forEach(nid => {
            if (!existing.has(nid)) {
              state.needyFamilies.push({ nationalId: nid, difficultyLevel: level, addedDate: todayISO() });
              existing.add(nid);
            } else {
              const found = state.needyFamilies.find(n => n.nationalId === nid);
              if (found && level) found.difficultyLevel = level;
            }
          });
          recordAuditLog('اعتماد طلب', 'الحالات', ids.join(','), `اعتماد إدراج (${toEnDigits(String(ids.length))}) أسرة في الحالات المرسل من ${req.submittedByName}`);
        } else if (req.requestType === 'add_to_aid') {
          const ids = Array.isArray(nd.nationalIds) ? nd.nationalIds : [];
          ids.forEach((nid, i) => {
            const b = state.beneficiaries.find(x => x.nationalId === nid);
            if (!b) return;
            state.aidRecords.push({
              id: `AID-${Date.now()}-${i}`,
              nationalId: b.nationalId,
              beneficiaryName: b.fullName,
              beneficiaryPhone: toEnDigits(b.phone || ''),
              type: nd.type || 'عينية',
              date: nd.date || todayISO(),
              aidName: nd.aidName || '',
              templateId: nd.templateId || '',
              description: nd.description || '',
              amount: nd.amount || '',
              staff: nd.staff || req.submittedByName,
              donorId: resolveOrAddDonor(nd.donorId || ''),
              notes: nd.notes || ''
            });
          });
          ensureAidInAddons(nd.aidName, nd.type, nd.date, nd.amount, nd.notes);
          recordAuditLog('اعتماد طلب', 'المساعدات', nd.description || '', `اعتماد ترشيح (${toEnDigits(String(ids.length))}) مستفيد لمساعدة (${nd.description || '-'}) المرسل من ${req.submittedByName}`);
        } else if (req.requestType === 'add_to_training') {
          const ids = Array.isArray(nd.nationalIds) ? nd.nationalIds : [];
          if (nd.existingWorkshopId) {
            const w = state.workshops.find(x => x.id === nd.existingWorkshopId);
            if (w) {
              const set = new Set(w.attendeeIds || []);
              ids.forEach(nid => set.add(nid));
              w.attendeeIds = Array.from(set);
              w.attendeeCount = w.attendeeIds.length;
            }
          } else {
            state.workshops.push({
              id: 'WS-' + Date.now(),
              title: nd.title || 'برنامج تدريب',
              trainer: nd.trainer || '-',
              date: nd.date || todayISO(),
              location: nd.location || 'قاعة الجمعية',
              donorId: resolveOrAddDonor(nd.donorRaw || ''),
              attendeeCount: ids.length,
              attendeeIds: [...ids]
            });
          }
          ensureWorkshopInAddons(nd.trainer, nd.location, nd.title);
          recordAuditLog('اعتماد طلب', 'التدريب', nd.title || '', `اعتماد ترشيح (${toEnDigits(String(ids.length))}) متدرب لتدريب (${nd.title || '-'}) المرسل من ${req.submittedByName}`);
        } else {
          const existingIdx = state.beneficiaries.indexOf(registrantInWorkspace(req.nationalId, managerId));
          if (existingIdx === -1) {
            state.beneficiaries.push({
              ...nd,
              ...target,
              isNewlyAdded: true,
              registrationPending: true,
              createdBy: req.submittedById,
              createdByName: req.submittedByName,
              createdAt: req.submittedAt,
              updatedBy: state.currentUser.id,
              updatedByName: state.currentUser.fullName,
              updatedAt: now
            });
            void syncRecordToCloud('beneficiaries', state.beneficiaries.at(-1), 'national_id');
          } else {
            const prev = state.beneficiaries[existingIdx];
            state.beneficiaries[existingIdx] = {
              ...prev,
              ...nd,
              createdBy: prev.createdBy || req.submittedById,
              createdByName: prev.createdByName || req.submittedByName,
              createdAt: prev.createdAt || req.submittedAt,
              updatedBy: req.submittedById || state.currentUser.id,
              updatedByName: req.submittedByName || state.currentUser.fullName,
              updatedAt: now
            };
            state.aidRecords.forEach(a => { if (selfRegPickerKey(a) === selfRegPickerKey(target)) a.beneficiaryName = nd.fullName; });
          }
          if (nd.difficultyLevel !== undefined) {
            const needyEntry = state.needyFamilies.find(n => n.nationalId === req.nationalId);
            if (needyEntry) needyEntry.difficultyLevel = nd.difficultyLevel;
          }
          recordAuditLog('اعتماد طلب', 'المسجلين', req.nationalId, `اعتماد طلب ${req.requestType === 'create' ? 'إضافة' : 'تعديل'} للمستفيد ${nd.fullName || req.nationalId} المرسل من ${req.submittedByName}`);
        }

        req.status = 'approved';
        req.reviewedByName = state.currentUser.fullName;
        req.reviewedAt = now;
        persistAll();
        refreshAllViews();
        showToast('تم اعتماد الطلب ودمج البيانات في السجل الرسمي بنجاح');
      }

      function rejectPendingRequest(reqId) {
        if (state.role !== 'admin') return;
        const req = state.pendingRequests.find(r => r.id === reqId && r.requestType !== 'employee_note');
        if (!req || req.status !== 'pending') return;
        const now = nowDateTimeEn();
        req.status = 'rejected';
        req.reviewedByName = state.currentUser.fullName;
        req.reviewedAt = now;
        syncRecordToCloud('pending_requests', {
          id: req.id, status: 'rejected', reviewed_by_name: req.reviewedByName, reviewed_at: req.reviewedAt
        }, 'id');
        recordAuditLog('رفض طلب', 'الطلبات المعلقة', req.nationalId, `رفض طلب ${req.requestType === 'create' ? 'إضافة' : 'تعديل'} المرسل من ${req.submittedByName}`);
        persistAll();
        refreshAllViews();
        showToast('تم رفض الطلب');
      }

      function renderMyRequestsView() {
        if (state.currentTab !== 'my-requests') return;
        const container = document.getElementById('myRequestsListContainer');
        const noMsg = document.getElementById('noMyRequestsMsg');
        const filter = document.getElementById('myReqStatusFilter').value;
        const myId = state.currentUser ? state.currentUser.id : '';
        const list = state.pendingRequests.filter(r => r.requestType !== 'employee_note' && r.submittedById === myId && (filter === 'all' || r.status === filter));
        if (!list.length) {
          container.innerHTML = '';
          noMsg.classList.remove('hidden');
          return;
        }
        noMsg.classList.add('hidden');
        container.innerHTML = list.map(req => {
          const statusLabel = req.status === 'pending' ? 'قيد المراجعة' : (req.status === 'approved' ? 'مقبول' : 'مرفوض');
          const statusCls = req.status === 'pending' ? 'border-amber-400 text-amber-800' : (req.status === 'approved' ? 'border-emerald-400 text-emerald-800' : 'border-rose-400 text-rose-800');
          return `
            <div class="bg-white p-4 rounded-2xl border border-slate-200 border-t-4 border-t-sky-500 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <h4 class="text-sm text-slate-900">${
                  req.requestType === 'create' ? 'طلب إضافة مستفيد' :
                  req.requestType === 'add_to_needy' ? 'طلب إدراج في الحالات' :
                  req.requestType === 'add_to_aid' ? 'طلب ترشيح لمساعدة' :
                  req.requestType === 'add_to_training' ? 'طلب ترشيح لتدريب' :
                  req.requestType === 'add_donor' ? 'طلب إضافة مانح' :
                  'طلب تعديل بيانات'
                }: ${escapeHtml((req.newData && (req.newData.name || req.newData.noteTitle || req.newData.noteContent || req.newData.fullName || req.newData.description || req.newData.title || req.newData.difficultyLevel)) || req.nationalId)}</h4>
                <p class="text-[11px] text-slate-500 num-en mt-0.5">تاريخ الإرسال: ${escapeHtml(req.submittedAt)}${req.reviewedAt ? ` | تمت المراجعة: ${escapeHtml(req.reviewedAt)}` : ''}</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                ${req.status === 'pending' ? `
                  ${(req.requestType === 'create' || req.requestType === 'update') ? `<button type="button" data-action="edit-my-request" data-id="${escapeHtml(req.id)}" class="app-btn-sm border border-sky-500 text-sky-700">تعديل</button>` : ''}
                  <button type="button" data-action="delete-my-request" data-id="${escapeHtml(req.id)}" class="app-btn-sm border border-rose-500 text-rose-700">حذف / إلغاء</button>
                ` : ''}
                <span class="px-3 py-1 rounded-full border text-xs ${statusCls}">${statusLabel}</span>
              </div>
            </div>`;
        }).join('');
      }

      function openEmpNoteModal() {
        if (state.currentUser?.role !== 'employee') return;
        document.getElementById('empNoteForm').reset();
        openModal('empNoteModal');
      }

      function saveEmpNote() {
        const actor = state.currentUser;
        if (actor?.role !== 'employee') return false;
        const noteTitle = document.getElementById('empNoteTitle').value.trim();
        const noteContent = document.getElementById('empNoteContent').value.trim();
        if (!noteContent) {
          showToast('يرجى كتابة نص الرسالة قبل الإرسال', false);
          return false;
        }
        const managerId = getActiveManagerId();
        const manager = state.usersList.find(user => user.isActive !== false &&
          (user.managerId || 'main') === managerId &&
          user.role === (managerId === 'main' ? 'admin' : 'regional_manager'));
        appendBellMessage(createBellMessage(actor.id, actor.fullName, managerId, {
          noteTitle, noteContent, managerUserId: manager?.id || ''
        }));
        closeModal('empNoteCloseConfirmModal');
        closeModal('empNoteModal');
        showToast('تم إرسال الرسالة للإدارة');
        return true;
      }

      function requestCloseEmpNoteModal() {
        const curTitle = document.getElementById('empNoteTitle').value.trim();
        const curContent = document.getElementById('empNoteContent').value.trim();
        if (curTitle || curContent) {
          openModal('empNoteCloseConfirmModal');
        } else {
          closeModal('empNoteModal');
        }
      }

      function openPendingRequestForEdit(reqId) {
        const req = state.pendingRequests.find(r => r.id === reqId && r.requestType !== 'employee_note' && r.status === 'pending');
        if (!req) return;
        const d = req.newData || {};
        document.getElementById('beneficiaryForm').reset();

        const nidInput = document.getElementById('benNationalId');
                const benNeedyWrap = document.getElementById('benNeedyDifficultyWrap'), benNeedySel = document.getElementById('benNeedyDifficultySelect');
        if (benNeedyWrap) benNeedyWrap.classList.add('hidden');

        document.getElementById('beneficiaryModalTitle').textContent = 'تعديل الطلب المعلق';
        document.getElementById('benEditingRequestId').value = req.id;
        nidInput.value = d.nationalId || req.nationalId || '';
        nidInput.readOnly = req.requestType !== 'create';
        document.getElementById('benFullName').value = d.fullName || '';
        document.getElementById('benPhone').value = d.phone || '';
        document.getElementById('benDob').value = d.dob || '';
        document.getElementById('benMaritalStatus').value = d.maritalStatus || '';
        document.getElementById('benFamilyCount').value = d.familyCount || '';
        document.getElementById('benAddress').value = d.address || '';
        document.getElementById('benNotes').value = d.notes || '';

        if (d.difficultyLevel !== undefined && benNeedyWrap && benNeedySel) {
          benNeedySel.value = d.difficultyLevel || '';
          benNeedyWrap.classList.remove('hidden');
        }

        document.getElementById('benHealthStatus').value = (d.healthStatus && d.healthStatus !== '-') ? d.healthStatus : '';

        openModal('beneficiaryModal');
      }

      function requestDeleteMyPendingRequest(reqId) {
        const req = state.pendingRequests.find(r => r.id === reqId && r.requestType !== 'employee_note' && r.status === 'pending');
        if (!req) return;
        const label = (req.newData && req.newData.fullName) || req.nationalId;
        openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف الطلب المعلق الخاص بـ "${label}" نهائياً من قائمة الانتظار؟`, () => {
          state.pendingRequests = state.pendingRequests.filter(r => r.id !== reqId);
          deleteRecordFromCloud('pending_requests', 'id', reqId);
          recordAuditLog('حذف', 'الطلبات المعلقة', req.nationalId, `إلغاء طلب معلق للمستفيد (${label}) بواسطة الموظف`);
          persistAll();
          updatePendingBadges();
          renderMyRequestsView();
          showToast('تم حذف الطلب المعلق نهائياً');
        });
      }

      // ---------- Users Management (Super Admin & Regional Manager) ----------
      function getWorkspaceEmployeesCount(mgrId = getActiveManagerId()) {
        return state.usersList.filter(u => u.role === 'employee' && (u.managerId || 'main') === mgrId).length;
      }
      function renderUsersView() {
        if (state.currentTab !== 'users') return;
        const tbody = document.getElementById('usersTableBody');
        if (!tbody) return;
        const activeMgrId = getActiveManagerId();
        const superAdm = isSuperAdmin();
        const quotaBadge = document.getElementById('usersQuotaBadge');
        const addBtn = document.getElementById('openAddUserModalBtn');
        const empCount = getWorkspaceEmployeesCount(activeMgrId);
        const maxStaff = getManagerMaxStaff(activeMgrId);
        if (quotaBadge) {
          if (superAdm) {
            const regMgrCount = state.usersList.filter(u => u.role === 'regional_manager').length;
            const totalAccounts = state.usersList.length;
            quotaBadge.textContent = `مديرو المناطق: ${toEnDigits(String(regMgrCount))} | الحسابات: ${toEnDigits(String(totalAccounts))}`;
            quotaBadge.classList.remove('hidden');
          } else {
            quotaBadge.textContent = `الموظفون: ${toEnDigits(String(empCount))} / ${toEnDigits(String(maxStaff))}`;
            quotaBadge.classList.remove('hidden');
          }
        }
        if (addBtn) {
          const atLimit = !superAdm && empCount >= maxStaff;
          addBtn.disabled = atLimit;
          addBtn.classList.toggle('opacity-50', atLimit);
          addBtn.classList.toggle('cursor-not-allowed', atLimit);
        }
        const visibleUsers = superAdm
          ? state.usersList
          : state.usersList.filter(u => (u.managerId || 'main') === activeMgrId && u.role !== 'admin');
        tbody.innerHTML = visibleUsers.map((u, idx) => {
          const isSelf = state.currentUser && state.currentUser.id === u.id;
          const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
          const uMgrId = u.managerId || 'main';
          const ws = getManagerWorkspace(uMgrId);
          const regionLabel = u.regionName || (ws && ws.regionName) || (uMgrId === 'main' ? 'الإدارة العامة' : uMgrId);
          const roleLabel = u.role === 'admin' ? 'مشرف عام' : (u.role === 'regional_manager' ? 'مدير منطقة' : 'موظف');
          const roleCls = u.role === 'admin' ? 'border-indigo-300 text-indigo-800' : (u.role === 'regional_manager' ? 'border-purple-300 text-purple-800' : 'border-sky-300 text-sky-800');
          const wsEmpCount = getWorkspaceEmployeesCount(uMgrId);
          const wsMaxStaff = getManagerMaxStaff(uMgrId);
          const mgrStaffInfo = u.role === 'regional_manager'
            ? ` (${toEnDigits(String(wsEmpCount))} / ${toEnDigits(String(wsMaxStaff))} موظفين)`
            : (u.role === 'admin' ? ` (${toEnDigits(String(wsEmpCount))} موظفين)` : '');
          const accountActions = [{ type: 'edit', label: 'تعديل الحساب', action: 'chg-user-pwd', id: u.id }];
          if (!isSelf && !isMainAdmin) {
            accountActions.push(
              { type: 'toggle', label: u.isActive ? 'إيقاف' : 'تفعيل', action: 'toggle-user-active', id: u.id },
              { type: 'delete', label: 'حذف', action: 'delete-user', id: u.id }
            );
          }
          const statusLabel = u.isActive ? 'نشط' : 'موقوف';
          return `
            <tr role="row" class="user-management-row hover:bg-slate-50">
              <td role="cell" class="p-3.5 text-center num-en text-slate-500 management-card-index">${idx + 1}</td>
              <td role="cell" class="p-3.5 text-slate-900 font-bold user-name-cell" title="${escapeHtml(u.fullName)}">${escapeHtml(u.fullName)}</td>
              <td role="cell" class="p-3.5 text-slate-700 user-username-cell" title="${escapeHtml(u.username)}"><bdi class="num-en">${escapeHtml(u.username)}</bdi></td>
              <td role="cell" class="p-3.5"><span class="user-row-badge px-2 py-0.5 rounded-full border text-[11px] ${roleCls}" title="${roleLabel}">${roleLabel}</span></td>
              <td role="cell" class="p-3.5 text-slate-700 user-region-cell" title="${escapeHtml(regionLabel + mgrStaffInfo)}">${escapeHtml(regionLabel)}<span class="user-manager-staff num-en text-[11px] text-slate-500">${mgrStaffInfo}</span></td>
              <td role="cell" class="p-3.5"><span class="user-row-badge px-2 py-0.5 rounded-full border text-[11px] ${u.isActive ? 'border-emerald-300 text-emerald-800' : 'border-rose-300 text-rose-800'}" title="${statusLabel}">${statusLabel}</span></td>
              <td role="cell" class="p-3.5 text-center user-actions-cell">
                <div class="user-desktop-actions inline-flex flex-wrap items-center justify-center gap-1.5">
                  <button type="button" data-action="chg-user-pwd" data-id="${escapeHtml(u.id)}" class="app-btn-sm border border-amber-400 text-amber-700">تعديل الحساب</button>
                  ${(!isSelf && !isMainAdmin) ? `<button type="button" data-action="toggle-user-active" data-id="${escapeHtml(u.id)}" class="app-btn-sm border ${u.isActive ? 'border-amber-500 text-amber-700' : 'border-emerald-400 text-emerald-700'}">${u.isActive ? 'إيقاف' : 'تفعيل'}</button><button type="button" data-action="delete-user" data-id="${escapeHtml(u.id)}" class="app-btn-sm border border-rose-500 text-rose-700">حذف</button>` : ''}
                </div>
                <div class="user-mobile-actions">${renderThreeDotsBtn(accountActions)}</div>
              </td>
            </tr>`;
        }).join('');
      }

      // ---------- Audit Log (Admin Only) ----------
      function renderAuditLogView() {
        if (state.currentTab !== 'records' || state.recordsSection !== 'audit') return;
        const tbody = document.getElementById('auditTableBody');
        const noMsg = document.getElementById('noAuditMsg');
        const q = normAr(document.getElementById('auditSearchInput').value || '');
        const actFilter = document.getElementById('auditActionFilter').value;
        const list = getChronologicalAuditLogs().filter(l => {
          if (actFilter !== 'all' && l.actionType !== actFilter) return false;
          if (!q) return true;
          return normAr(l.actorName).includes(q) || normAr(l.summary).includes(q) || normAr(l.entityId).includes(q);
        });
        const pagBar = document.getElementById('auditPaginationBar');
        if (!list.length) {
          tbody.innerHTML = '';
          noMsg.classList.remove('hidden');
          if (pagBar) pagBar.classList.add('hidden');
          return;
        }
        noMsg.classList.add('hidden');
        const PAGE_SIZE = 10;
        const totalCount = list.length;
        const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
        if (state.auditCurrentPage > totalPages) state.auditCurrentPage = totalPages;
        if (state.auditCurrentPage < 1) state.auditCurrentPage = 1;
        const startIdx = (state.auditCurrentPage - 1) * PAGE_SIZE;
        const pageList = list.slice(startIdx, startIdx + PAGE_SIZE);
        if (pagBar) {
          pagBar.classList.remove('hidden');
          document.getElementById('auditPaginationInfo').innerHTML = `عرض <span class="num-en">${startIdx + 1}-${startIdx + pageList.length}</span> من <span class="num-en">${totalCount}</span>`;
          document.getElementById('auditPageStatus').innerHTML = `صفحة <span class="num-en">${state.auditCurrentPage}</span> من <span class="num-en">${totalPages}</span>`;
          document.getElementById('auditPrevPageBtn').disabled = state.auditCurrentPage <= 1;
          document.getElementById('auditNextPageBtn').disabled = state.auditCurrentPage >= totalPages;
        }
        tbody.innerHTML = pageList.map((l, idx) => {
          const summary = String(l.summary ?? '').trim();
          const preview = summary.length > 100 ? summary.slice(0, 99).trimEnd() + '…' : summary;
          const summaryHtml = summary.length > 100
            ? `<span class="audit-summary-preview">${escapeHtml(preview)}</span>
                <details class="audit-entry-details">
                  <summary>عرض التفاصيل</summary>
                  <p class="audit-summary-full">${escapeHtml(summary)}</p>
                </details>`
            : escapeHtml(summary || '—');
          return `
          <tr class="hover:bg-slate-50">
            <td class="text-center num-en text-slate-500">${startIdx + idx + 1}</td>
            <td class="num-en text-slate-600"><span class="block whitespace-nowrap">${escapeHtml(l.createdAt.slice(0, 10) || "—")}</span><span class="block text-xs text-slate-500">${escapeHtml(l.createdAt.slice(11))}</span></td>
            <td class="text-slate-900">${escapeHtml(l.actorName)}<span class="block text-xs text-slate-500">${escapeHtml(l.actorRole)}</span></td>
            <td><span class="px-2 py-0.5 rounded-full border border-slate-300 text-slate-700 text-[11px]">${escapeHtml(l.actionType)}</span></td>
            <td class="text-slate-700">${escapeHtml(l.entityType)}</td>
            <td class="audit-log-summary text-slate-700">${summaryHtml}</td>
          </tr>`;
        }).join('');
      }

      // ---------- Donors ----------
      function setDonorsViewMode(mode) {
        state.donorsViewMode = mode;
        const btnT = document.getElementById('donorViewTableBtn'), btnC = document.getElementById('donorViewCardsBtn');
        const tblWrap = document.getElementById('donorsTableWrapper'), cardsWrap = document.getElementById('donorsCardsContainer');
        if (mode === 'table') {
          btnT.className = 'px-3 py-1 rounded-lg text-xs border border-purple-500 text-purple-700';
          btnC.className = 'px-3 py-1 rounded-lg text-xs text-slate-600';
          tblWrap.classList.remove('hidden'); cardsWrap.classList.add('hidden');
        } else {
          btnC.className = 'px-3 py-1 rounded-lg text-xs border border-purple-500 text-purple-700';
          btnT.className = 'px-3 py-1 rounded-lg text-xs text-slate-600';
          tblWrap.classList.add('hidden'); cardsWrap.classList.remove('hidden');
        }
      }

      function getDonorActivityCount(donorId) {
        const aidKeys = new Set();
        state.aidRecords.filter(a => a.donorId === donorId).forEach(a => aidKeys.add(a.batchId || `${a.date}|${a.type}|${a.description}`));
        const wsCount = state.workshops.filter(w => w.donorId === donorId).length;
        return aidKeys.size + wsCount;
      }

      function getFilteredDonors() {
        const q = normAr(document.getElementById('donorSearchInput').value || '');
        const typeF = document.getElementById('donorTypeFilter').value;
        return state.donors.filter(d => {
          const matchType = typeF === 'all' || d.type === typeF;
          const matchQ = !q || normAr(d.name).includes(q) || normAr(d.type).includes(q) || normAr(d.phone).includes(q) || normAr(d.address).includes(q) || normAr(d.notes).includes(q);
          return matchType && matchQ;
        });
      }

      function renderDonorsView() {
        if (state.currentTab !== 'donors') return;
        const list = getFilteredDonors();
        const tbody = document.getElementById('donorsTableBody');
        const cards = document.getElementById('donorsCardsContainer');
        const noMsg = document.getElementById('noDonorsMsg');
        if (!list.length) {
          tbody.innerHTML = ''; cards.innerHTML = ''; noMsg.classList.remove('hidden'); return;
        }
        noMsg.classList.add('hidden');

        tbody.innerHTML = list.map((d, idx) => {
          const contribCount = getDonorActivityCount(d.id);
          const actions = [];
          if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-donor', id: d.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-donor', id: d.id }); }
          return `
            <tr class="hover:bg-slate-50/70 transition">
              <td class="p-3.5 text-center text-slate-500 font-bold num-en">${idx + 1}</td>
              <td class="p-3.5 text-slate-900"><button type="button" data-action="view-donor" data-id="${escapeHtml(d.id)}" class="text-purple-700 hover:text-purple-900 text-right">${escapeHtml(d.name)}</button></td>
              <td class="p-3.5 text-slate-700">${escapeHtml(d.type || '-')}</td>
              ${state.role === 'admin' ? `<td class="p-3.5 num-en text-slate-700">${escapeHtml(toEnDigits(d.phone || '-'))}</td>` : ''}
              <td class="p-3.5 text-slate-700"><span class="num-en">${toEnDigits(String(contribCount))}</span> مساهمة</td>
              <td class="p-3.5 text-center">${renderThreeDotsBtn(actions)}</td>
            </tr>`;
        }).join('');

        cards.innerHTML = list.map(d => {
          const contribCount = getDonorActivityCount(d.id);
          const actions = [];
          if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-donor', id: d.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-donor', id: d.id }); }
          return `
            <div data-action="view-donor" data-id="${escapeHtml(d.id)}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-purple-500 shadow-sm p-3.5 flex flex-col justify-between hover:border-purple-400 transition">
              <div class="flex items-start justify-between gap-2">
                <h4 class="text-slate-900 text-sm leading-snug">${escapeHtml(d.name)} <span class="text-xs text-slate-500">(${escapeHtml(d.type || '-')})</span></h4>
                ${renderThreeDotsBtn(actions)}
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 mt-2">
                ${state.role === 'admin' ? `<span>الهاتف: <span class="num-en">${escapeHtml(toEnDigits(d.phone || '-'))}</span></span>` : ''}
                <span>عدد المساهمات: <span class="num-en">${toEnDigits(String(contribCount))}</span></span>
              </div>
            </div>`;
        }).join('');
      }

      function openDonorModal(editId = null) {
        document.getElementById('donorForm').reset();
        if (!editId) {
          document.getElementById('donorModalTitle').textContent = 'إضافة مانح جديد';
          document.getElementById('donorEditId').value = 'new';
        } else {
          const d = state.donors.find(x => x.id === editId);
          if (!d) return;
          document.getElementById('donorModalTitle').textContent = 'تعديل بيانات المانح';
          document.getElementById('donorEditId').value = d.id;
          document.getElementById('donorName').value = d.name || '';
          document.getElementById('donorType').value = d.type || '';
          document.getElementById('donorPhone').value = toEnDigits(d.phone || '');
          document.getElementById('donorAddress').value = d.address || '';
          document.getElementById('donorNotes').value = d.notes || '';
        }
        openModal('donorModal');
      }

      function saveDonor(e) {
        e.preventDefault();
        const editId = document.getElementById('donorEditId').value;
        const name = document.getElementById('donorName').value.trim();
        if (!name) return;
        const payload = {
          id: editId === 'new' ? 'DNR-' + Date.now() : editId,
          name,
          type: document.getElementById('donorType').value.trim(),
          phone: toEnDigits(document.getElementById('donorPhone').value.trim()),
          address: document.getElementById('donorAddress').value.trim(),
          notes: document.getElementById('donorNotes').value.trim(),
        };
        if (state.role !== 'admin') {
          const actor = state.currentUser || { id: 'emp', fullName: 'الموظف' };
          const req = {
            id: 'REQ-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
            requestType: 'add_donor',
            nationalId: payload.id,
            oldData: null,
            newData: payload,
            submittedById: actor.id,
            submittedByName: actor.fullName,
            submittedAt: nowDateTimeEn(),
            status: 'pending',
            reviewedByName: '',
            reviewedAt: '',
            reviewNote: ''
          };
          state.pendingRequests.unshift(req);
          recordAuditLog('إضافة', 'الطلبات المعلقة', payload.id, `طلب إضافة مانح (${name}) بانتظار موافقة المدير`);
          persistAll(); closeModal('donorModal'); updatePendingBadges();
          if (state.currentTab === 'my-requests') renderMyRequestsView();
          showToast('تم إرسال طلب إضافة المانح إلى المدير للمراجعة');
          return;
        }
        if (editId === 'new') {
          state.donors.push(payload);
          showToast('تمت إضافة المانح بنجاح');
        } else {
          const idx = state.donors.findIndex(x => x.id === editId);
          if (idx !== -1) state.donors[idx] = payload;
          showToast('تم تحديث بيانات المانح');
        }
        syncRecordToCloud('donors', { id: payload.id, name: payload.name, type: payload.type, phone: payload.phone, address: payload.address, notes: payload.notes, photos: payload.photos }, 'id');
        recordAuditLog(editId === 'new' ? 'إضافة' : 'تعديل', 'المانحين', payload.id, `${editId === 'new' ? 'إضافة' : 'تعديل'} مانح: ${name}`);
        persistAll();
        syncDonorDropdowns();
        closeModal('donorModal');
        renderDonorsView();
      }

      function viewDonorDetails(id) {
        const d = state.donors.find(x => x.id === id);
        if (!d) return;
        state.viewingDonorId = id;
        const totalActivities = getDonorActivityCount(d.id);
        document.getElementById('donorViewName').textContent = d.name;
        document.getElementById('donorViewTypeDate').textContent = d.type || '-';
        document.getElementById('donorViewAmountBadge').innerHTML = `<span class="num-en">${toEnDigits(String(totalActivities))}</span> مساهمات`;
        document.getElementById('donorViewPhone').textContent = state.role === 'admin' ? toEnDigits(d.phone || '-') : 'مخفي للموظف';
        document.getElementById('donorViewType').textContent = d.type || '-';
        document.getElementById('donorViewAddress').textContent = d.address || '-';
        const notesBox = document.getElementById('donorViewNotesBox');
        if (d.notes) { notesBox.classList.remove('hidden'); document.getElementById('donorViewNotes').textContent = d.notes; }
        else notesBox.classList.add('hidden');

        const aidsWrap = document.getElementById('donorViewAidsWrap'), aidsBody = document.getElementById('donorViewAidsTableBody'), noAidsMsg = document.getElementById('donorViewNoAidsMsg');
        const aidBatchesMap = new Map();
        state.aidRecords.filter(a => a.donorId === id).forEach(a => {
          const key = a.batchId || `${a.date}|${a.type}|${a.description}`;
          if (!aidBatchesMap.has(key)) aidBatchesMap.set(key, { id: a.id, date: a.date, type: a.type, description: a.description, amount: a.amount, count: 0 });
          aidBatchesMap.get(key).count += 1;
        });
        const linkedAids = Array.from(aidBatchesMap.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        if (linkedAids.length > 0) {
          aidsWrap.classList.remove('hidden'); noAidsMsg.classList.add('hidden');
          aidsBody.innerHTML = linkedAids.map(a => `
            <tr data-action="view-aid-card" data-id="${escapeHtml(a.id)}" class="cursor-pointer hover:bg-purple-50/50 transition">
              <td class="p-2.5 num-en text-slate-600">${escapeHtml(toEnDigits(a.date || '-'))}</td>
              <td class="p-2.5 text-slate-800">${escapeHtml(a.type || '-')}</td>
              <td class="p-2.5 text-slate-800">${escapeHtml(a.description || '-')}</td>
              <td class="p-2.5 num-en text-slate-700">${state.role === 'admin' ? escapeHtml(toEnDigits(a.amount || '-')) : 'مخفي'}</td>
              <td class="p-2.5 num-en text-slate-700">${toEnDigits(String(a.count))} مستفيد</td>
            </tr>`).join('');
        } else {
          aidsWrap.classList.add('hidden'); noAidsMsg.classList.remove('hidden'); aidsBody.innerHTML = '';
        }

        const wsWrap = document.getElementById('donorViewWsWrap'), wsBody = document.getElementById('donorViewWsTableBody'), noWsMsg = document.getElementById('donorViewNoWsMsg');
        const linkedWs = state.workshops.filter(w => w.donorId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        if (linkedWs.length > 0) {
          wsWrap.classList.remove('hidden'); noWsMsg.classList.add('hidden');
          wsBody.innerHTML = linkedWs.map(w => `
            <tr data-action="view-ws" data-id="${escapeHtml(w.id)}" class="cursor-pointer hover:bg-purple-50/50 transition">
              <td class="p-2.5 num-en text-slate-600">${escapeHtml(toEnDigits(w.date || '-'))}</td>
              <td class="p-2.5 text-slate-800">${escapeHtml(w.title || '-')}</td>
              <td class="p-2.5 text-slate-700">${escapeHtml(w.trainer || '-')}</td>
              <td class="p-2.5 num-en text-slate-700">${toEnDigits(String(Array.isArray(w.attendeeIds) ? w.attendeeIds.length : (w.attendeeCount || 0)))} مشارك</td>
            </tr>`).join('');
        } else {
          wsWrap.classList.add('hidden'); noWsMsg.classList.remove('hidden'); wsBody.innerHTML = '';
        }

        openModal('donorViewModal');
      }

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

      // ---------- Beneficiaries (Table Default) ----------
      function setBeneficiaryViewMode(mode, render = true) {
        state.benViewMode = mode;
        const tblBtn = document.getElementById('benViewTableBtn'), crdBtn = document.getElementById('benViewCardsBtn');
        if (mode === 'table') { tblBtn.className = 'app-btn-sm btn-active-teal'; crdBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        else { crdBtn.className = 'app-btn-sm btn-active-teal'; tblBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        if (render) renderBeneficiaries();
      }

      let selfRegPickerSession = null;

      function canUseSelfRegPicker() {
        return selfRegPickerSession && canManageCitizenRequests() &&
          selfRegPickerSession.userId === state.currentUser.id &&
          selfRegPickerSession.managerId === getActiveManagerId();
      }

      function newestSelfRegistrationFirst(a, b) {
        return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) ||
          String(b.id).localeCompare(String(a.id), 'en', { numeric: true });
      }

      function newestDbRegistrationFirst(a, b) {
        return registrantVersionTime(b.updatedAt || b.createdAt) - registrantVersionTime(a.updatedAt || a.createdAt) ||
          newestSelfRegistrationFirst(a, b);
      }

      function selfRegPickerKey(row) {
        const nationalId = toEnDigits(row.nationalId).trim();
        return nationalId ? JSON.stringify([row.managerId || 'main', nationalId]) : '';
      }

      function getSelfRegPickerRecords(compare = newestSelfRegistrationFirst) {
        const records = new Map();
        for (const row of state.selfRegistrations) {
          const managerId = row.managerId || 'main';
          if (!isSuperAdmin() && managerId !== getActiveManagerId()) continue;
          const key = selfRegPickerKey(row);
          if (!key) continue;
          const previous = records.get(key);
          if (!previous || compare(row, previous) < 0) records.set(key, row);
        }
        return records;
      }

      function updateSelfRegPickerCount() {
        const { selected, refreshing, saving } = selfRegPickerSession;
        document.getElementById('selfRegPickerCount').textContent = String(selected.size);
        document.getElementById('selfRegPickerConfirmBtn').disabled = !selected.size || refreshing || saving;
      }

      function renderSelfRegPicker() {
        const session = selfRegPickerSession;
        const records = getSelfRegPickerRecords();
        const beneficiaryKeys = new Set(state.beneficiaries.map(selfRegPickerKey));
        for (const key of session.selected) {
          if (!records.has(key)) session.selected.delete(key);
        }
        const rows = [...records].filter(([, row]) => [row.fullName, row.nationalId, row.phone]
          .some(value => normAr(value).includes(session.search)));
        rows.sort(([, a], [, b]) => newestSelfRegistrationFirst(a, b));
        const status = document.getElementById('selfRegPickerStatus');
        status.textContent = session.refreshing ? 'جاري تحديث قاعدة البيانات…' : session.refreshFailed ? 'تعذر التحديث. تظهر البيانات المحفوظة على هذا الجهاز.' : '';
        status.classList.toggle('hidden', !status.textContent);
        document.getElementById('selfRegPickerRows').innerHTML = rows.length ? rows.map(([key, row]) => `
          <tr>
            <td class="p-2 text-center"><input type="checkbox" data-selfreg-pick="${escapeHtml(key)}" aria-label="اختيار ${escapeHtml(row.fullName || row.nationalId)}" ${session.selected.has(key) ? 'checked' : ''}></td>
            <td class="p-2 font-bold break-words">
              ${escapeHtml(row.fullName || '—')}
              ${beneficiaryKeys.has(key) ? '<span class="ms-1 inline-block whitespace-nowrap rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs text-teal-800">في السجل</span>' : ''}
            </td>
            <td class="p-2 num-en whitespace-nowrap">${escapeHtml(row.nationalId)}</td>
            <td class="p-2 num-en whitespace-nowrap">${escapeHtml(row.phone || '—')}</td>
            <td class="p-2 text-center num-en">${escapeHtml(readFamilyCount(row) ?? '—')}</td>
          </tr>`).join('') : '<tr><td colspan="5" class="p-3 text-center text-slate-500">لا توجد نتائج</td></tr>';
        updateSelfRegPickerCount();
      }

      async function openSelfRegPicker() {
        if (!canManageCitizenRequests()) return;
        const session = {
          userId: state.currentUser.id, managerId: getActiveManagerId(),
          selected: new Set(), search: '', refreshing: Boolean(cloudClient && navigator.onLine),
          saving: false, refreshFailed: false
        };
        selfRegPickerSession = session;
        const searchInput = document.getElementById('selfRegPickerSearchInput');
        searchInput.value = '';
        renderSelfRegPicker();
        openModal('selfRegPickerModal');
        searchInput.focus();
        if (!session.refreshing) return;
        try {
          session.refreshFailed = !await syncFromCloud(['self_registrations']);
        } catch (error) {
          session.refreshFailed = true;
          console.warn('Unable to refresh self registrations:', error);
        } finally {
          session.refreshing = false;
          if (selfRegPickerSession === session && canUseSelfRegPicker()) renderSelfRegPicker();
        }
      }

      async function saveSelfRegPickerSelection() {
        if (!canUseSelfRegPicker()) return;
        const session = selfRegPickerSession;
        if (!session.selected.size || session.refreshing || session.saving) return;
        session.saving = true;
        updateSelfRegPickerCount();

        const records = getSelfRegPickerRecords();
        const beneficiariesById = new Map(state.beneficiaries.map(row => [selfRegPickerKey(row), row]));
        let selection;
        try {
          selection = await filterRegistrantImport([...session.selected].map(key => records.get(key)).filter(Boolean)
            .map(row => ({ ...row, sourceRegistrationId: row.id })));
        } catch (error) {
          session.saving = false;
          if (selfRegPickerSession === session) {
            updateSelfRegPickerCount();
            showToast('تعذر التحقق من تكرار أرقام الهوية في السحابة', false);
          }
          return;
        }
        if (selfRegPickerSession !== session || state.currentUser?.id !== session.userId) return;
        const writes = [];
        let pending = 0;
        for (const row of selection.accepted) {
          const key = selfRegPickerKey(row);
          const nationalId = toEnDigits(row.nationalId).trim();
          const managerId = row.managerId || 'main';
          const existing = beneficiariesById.get(key);
          if (existing) {
            stageRegistrantDbUpdate(existing, row, 'self_registrations');
            if (existing.pendingDbUpdate) pending += 1;
            continue;
          }

          const beneficiary = {
            nationalId,
            fullName: row.fullName || '',
            phone: toEnDigits(row.phone).trim(),
            dob: formatIsoDate(row.dob),
            maritalStatus: row.maritalStatus || '',
            familyCount: readFamilyCount(row) ?? '',
            address: row.address || '',
            healthStatus: row.healthStatus || '',
            notes: row.notes || '',
            managerId,
            sourceRegistrationId: row.id,
            isNewlyAdded: true,
            registrationPending: true,
            createdAt: nowDateTimeEn(),
            updatedAt: nowDateTimeEn()
          };
          const fields = registrantDbFields(row, 'self_registrations');
          beneficiary.citizenFamily = Object.fromEntries(Object.entries(fields).filter(([key]) => key in registrantFamilyFields));
          beneficiary.reviewedDbVersions = { self_registrations: { updatedAt: row.updatedAt || '', key: registrantValueKey(fields) } };
          beneficiariesById.set(key, beneficiary);
          state.beneficiaries.push(beneficiary);
          writes.push(syncRecordToCloud('beneficiaries', beneficiary, 'national_id'));
        }
        if (writes.length || pending) {
          persistAll();
          refreshAllViews();
        }
        if (selfRegPickerSession === session) closeModal('selfRegPickerModal');
        const queued = await Promise.all(writes);
        if (state.currentUser?.id !== session.userId) return;
        if (selection.conflict) {
          showToast(registrationConflictMessage(selection.conflict), false);
        } else if (queued.some(ok => !ok)) {
          showToast('حُفظ الاختيار محليًا وتعذرت جدولة مزامنة بعض السجلات', false);
        } else if (writes.length) {
          showToast(`تم حفظ ${writes.length} في سجل المسجلين${pending ? `، و${pending} تحديث بانتظار الموافقة` : ''}`);
        } else if (pending) {
          showToast('تحديثات قاعدة البيانات بانتظار الموافقة من عرض الأسرة');
        }
      }

      function registrantIdBadge(row, classes) {
        const id = escapeHtml(row.nationalId);
        if (row.pendingDbUpdate) {
          return `<span class="${classes} text-orange-500 font-bold" style="color:#f97316" title="يوجد تحديث في قاعدة البيانات">${id}</span>`;
        }
        if (row.isNewlyAdded) {
          return `<span class="${classes} text-emerald-500 font-bold" style="color:#22c55e" title="أضيف حديثًا إلى السجل">${id}</span> <span class="text-xs font-bold text-emerald-700">جديد</span>`;
        }
        return `<span class="${classes} text-slate-800 font-extrabold">${id}</span>`;
      }

      function visibleRegistrantRows() {
        if (!state.currentUser) return [];
        const managerId = getActiveManagerId();
        return isSuperAdmin() ? state.beneficiaries : state.beneficiaries.filter(row => (row.managerId || 'main') === managerId);
      }

      function updateRegistrantCount(rows = visibleRegistrantRows()) {
        const counter = document.getElementById('mobileMenuRegistrantsCount');
        const count = String(rows.length);
        if (counter.textContent !== count) counter.textContent = count;
      }

      function renderBeneficiaries() {
        const visibleRegistrants = visibleRegistrantRows();
        updateRegistrantCount(visibleRegistrants);
        if (state.currentTab !== 'beneficiaries') return;
        const search = normAr(document.getElementById('beneficiarySearchInput').value || '');
        const filterCampaign = (document.getElementById('benFilterCampaign')?.value) || 'all';
        const filterHealth = document.getElementById('benFilterHealth').value;
        const filterEdu = (document.getElementById('benFilterEdu')?.value) || 'all';
        const filterCreator = (document.getElementById('benFilterCreatedBy') && document.getElementById('benFilterCreatedBy').value) || 'all';
        const minFam = parseInt(document.getElementById('benFilterFamilyMin').value, 10);
        const maxFam = parseInt(document.getElementById('benFilterFamilyMax').value, 10);

        const registrations = getSelfRegPickerRecords();
        const countFor = beneficiary => readFamilyCount(beneficiary) ??
          (beneficiary.pendingDbUpdate ? null : readFamilyCount(registrations.get(selfRegPickerKey(beneficiary))));
        const filtered = visibleRegistrants.filter(b => {
          const matchSearch = !search || normAr(b.nationalId).includes(search) || normAr(b.fullName).includes(search) ||
            (b.phone && normAr(b.phone).includes(search)) || (b.address && normAr(b.address).includes(search)) ||
            (b.healthStatus && normAr(b.healthStatus).includes(search)) || (b.education && normAr(b.education).includes(search));
          if (!matchSearch) return false;
          if (filterCampaign !== 'all') {
            const cList = normalizeCampaigns(b.campaigns || b.campaignTitle);
            if (!cList.includes(filterCampaign)) return false;
          }
          if (filterHealth !== 'all') {
            if (filterHealth === 'custom') { if (!b.healthStatus || b.healthStatus === 'سليم') return false; }
            else if (!b.healthStatus || !b.healthStatus.includes(filterHealth)) return false;
          }
          if (state.role === 'admin' && filterCreator !== 'all' && b.createdByName !== filterCreator) return false;
          if (filterEdu !== 'all') {
            if (filterEdu === 'custom') { if (STANDARD_EDUS.includes(b.education)) return false; }
            else if (!b.education || !b.education.includes(filterEdu)) return false;
          }
          const fCount = countFor(b) ?? 0;
          if (!isNaN(minFam) && fCount < minFam) return false;
          if (!isNaN(maxFam) && fCount > maxFam) return false;
          return true;
        }).sort((a, b) => {
          const ta = String(a.updatedAt || a.createdAt || '');
          const tb = String(b.updatedAt || b.createdAt || '');
          return tb.localeCompare(ta);
        });

        const PAGE_SIZE = 20;
        const totalCount = filtered.length;
        const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
        if (state.benCurrentPage > totalPages) state.benCurrentPage = totalPages;
        if (state.benCurrentPage < 1) state.benCurrentPage = 1;
        const startIdx = (state.benCurrentPage - 1) * PAGE_SIZE;
        const displayList = filtered.slice(startIdx, startIdx + PAGE_SIZE);
        state.displayedBeneficiaries = displayList;

        const tblWrap = document.getElementById('beneficiariesTableWrapper'), tbody = document.getElementById('beneficiariesTableBody');
        const cards = document.getElementById('beneficiariesCardContainer'), noMsg = document.getElementById('noBeneficiariesMsg');

        if (displayList.length === 0) {
          tbody.innerHTML = ''; cards.innerHTML = ''; tblWrap.classList.add('hidden'); cards.classList.add('hidden'); noMsg.classList.remove('hidden');
        } else {
          noMsg.classList.add('hidden');
          if (state.benViewMode === 'table') {
            tblWrap.classList.remove('hidden'); cards.classList.add('hidden');
            tbody.innerHTML = displayList.map((b, idx) => {
              const isSel = state.selectedBeneficiaryIds.has(selfRegPickerKey(b));
              const actions = [];
              if (state.role === 'admin') actions.push({ type: 'delete', label: 'حذف', action: 'delete-ben', id: selfRegPickerKey(b) });
              return `
                <tr class="hover:bg-slate-50 transition ${isSel ? 'bg-teal-50/50' : ''}">
                  <td class="p-3.5 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
                  <td class="p-3 text-center"><input type="checkbox" data-action="select-ben" data-id="${escapeHtml(selfRegPickerKey(b))}" ${isSel ? 'checked' : ''} class="rounded text-teal-600 focus:ring-teal-500"></td>
                   <td class="p-3.5">${registrantIdBadge(b, 'bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200 text-xs num-en')}</td>
                  <td class="p-3.5 font-bold text-slate-800"><button type="button" data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(b))}" class="text-teal-700 hover:text-teal-900 no-underline text-right">${escapeHtml(b.fullName)}</button></td>
                  <td class="p-3.5 text-slate-600 num-en">${escapeHtml(b.phone || '-')}</td>
                  <td class="p-3.5 text-slate-700"><span class="num-en font-bold">${countFor(b) ?? '-'}</span> أفراد</td>
                  <td class="p-3.5 text-center">${actions.length ? renderThreeDotsBtn(actions) : ''}</td>
                </tr>`;
            }).join('');

          } else {
            tblWrap.classList.add('hidden'); cards.classList.remove('hidden');
            cards.innerHTML = displayList.map(b => {
              const isSel = state.selectedBeneficiaryIds.has(selfRegPickerKey(b));
              const actions = [];
              if (state.role === 'admin') actions.push({ type: 'delete', label: 'حذف', action: 'delete-ben', id: selfRegPickerKey(b) });
              return `
                <div data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(b))}" class="cursor-pointer bg-white/90 p-4 rounded-2xl border border-slate-200/80 border-t-4 border-t-teal-500 shadow-sm space-y-2.5 ${isSel ? 'ring-2 ring-teal-500 bg-teal-50/20' : ''}">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <input type="checkbox" data-action="select-ben" data-id="${escapeHtml(selfRegPickerKey(b))}" ${isSel ? 'checked' : ''} class="rounded text-teal-600 focus:ring-teal-500 mt-0.5">
                      <div>
                         <h4 class="text-slate-800 text-sm">${escapeHtml(b.fullName)} ${registrantIdBadge(b, 'text-xs num-en')}</h4>
                      </div>
                    </div>
                    ${actions.length ? renderThreeDotsBtn(actions) : ''}
                  </div>
                  <div class="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <div><span class="text-slate-400">رقم الهاتف:</span> <span class="font-semibold text-slate-700 num-en">${escapeHtml(b.phone || '-')}</span></div>
                    <div><span class="text-slate-400">عدد أفراد الأسرة:</span> <span class="font-semibold text-slate-700 num-en">${countFor(b) ?? '-'}</span> أفراد</div>
                  </div>
                </div>`;
            }).join('');
          }
        }
        const pagBar = document.getElementById('benPaginationBar');
        if (pagBar) {
          if (totalCount === 0) {
            pagBar.classList.add('hidden');
          } else {
            pagBar.classList.remove('hidden');
            const fromN = startIdx + 1, toN = startIdx + displayList.length;
            document.getElementById('benPaginationInfo').innerHTML = `عرض <span class="num-en">${fromN}-${toN}</span> من <span class="num-en">${totalCount}</span>`;
            document.getElementById('benPageStatus').innerHTML = `صفحة <span class="num-en">${state.benCurrentPage}</span> من <span class="num-en">${totalPages}</span>`;
            document.getElementById('benPrevPageBtn').disabled = state.benCurrentPage <= 1;
            document.getElementById('benNextPageBtn').disabled = state.benCurrentPage >= totalPages;
          }
        }
        updateSelectionUI();
      }

      function updateSelectionUI() {
        const bar = document.getElementById('benSelectionBar'), count = state.selectedBeneficiaryIds.size;
        document.getElementById('benSelectedCount').textContent = String(count);
        bar.classList.toggle('hidden', count === 0);
        const headerCb = document.getElementById('benSelectAllHeader');
        if (headerCb) headerCb.checked = state.displayedBeneficiaries.length > 0 && state.displayedBeneficiaries.every(b => state.selectedBeneficiaryIds.has(selfRegPickerKey(b)));
      }

      async function savePendingBeneficiaryRequest(e) {
        e.preventDefault();
        const requestId = document.getElementById('benEditingRequestId').value;
        const req = state.pendingRequests.find(r => r.id === requestId && r.requestType !== 'employee_note' && r.status === 'pending');
        if (!req || req.submittedById !== state.currentUser?.id || state.role === 'admin') return;

        const nationalId = toEnDigits(document.getElementById('benNationalId').value).replace(/[^\d]/g, '').trim();
        if (nationalId.length < 5) { showToast('رقم الهوية يجب أن يتكون من 5 أرقام على الأقل', false); return; }
        const isNew = req.requestType === 'create';
        const managerId = req.managerId || getActiveManagerId();
        if (isNew) {
          const generation = authGeneration;
          const target = { nationalId, managerId };
          try {
            const status = (await checkRegistrantRows([target])).get(selfRegPickerKey(target));
            if (generation !== authGeneration || req.status !== 'pending') return;
            if (status !== 'new') { showToast(registrationConflictMessage(status), false); return; }
          } catch {
            if (generation === authGeneration) showToast('تعذر فحص تكرار رقم الهوية', false);
            return;
          }
        }

        const previous = isNew ? null : registrantInWorkspace(req.nationalId, managerId);
        const needyEntry = state.needyFamilies.find(n => n.nationalId === nationalId);
        const difficultyInput = document.getElementById('benNeedyDifficultySelect');
        const hasDifficulty = needyEntry && difficultyInput && !document.getElementById('benNeedyDifficultyWrap').classList.contains('hidden');
        const fullName = document.getElementById('benFullName').value.trim();
        req.nationalId = nationalId;
        req.newData = {
          nationalId, fullName,
          phone: toEnDigits(document.getElementById('benPhone').value).trim(),
          dob: document.getElementById('benDob').value,
          maritalStatus: document.getElementById('benMaritalStatus').value,
          familyCount: parseInt(document.getElementById('benFamilyCount').value, 10) || '',
          education: previous?.education || '',
          address: document.getElementById('benAddress').value.trim(),
          healthStatus: document.getElementById('benHealthStatus').value.trim(),
          notes: document.getElementById('benNotes').value.trim(),
          ...(hasDifficulty ? { difficultyLevel: difficultyInput.value } : {})
        };
        if (previous) req.oldData = { ...previous, ...(hasDifficulty ? { difficultyLevel: needyEntry.difficultyLevel || '' } : {}) };
        req.submittedAt = nowDateTimeEn();
        syncRecordToCloud('pending_requests', {
          id: req.id, request_type: req.requestType, national_id: nationalId,
          old_data: req.oldData, new_data: req.newData,
          submitted_by_id: req.submittedById, submitted_by_name: req.submittedByName,
          submitted_at: req.submittedAt, status: 'pending'
        }, 'id');
        recordAuditLog('تعديل', 'الطلبات المعلقة', nationalId, `تحديث الطلب المعلق للمستفيد (${fullName})`);
        persistAll();
        closeModal('beneficiaryModal');
        updatePendingBadges();
        if (state.currentTab === 'my-requests') renderMyRequestsView();
        showToast('تم تحديث الطلب المعلق بنجاح');
      }

      function deleteBeneficiariesByIds(idsSet) {
        const deletedList = state.beneficiaries.filter(row => idsSet.has(selfRegPickerKey(row)));

        state.aidRecords.forEach(a => {
          const del = deletedList.find(d => selfRegPickerKey(d) === selfRegPickerKey(a));
          if (del && !a.beneficiaryPhone && del.phone) a.beneficiaryPhone = del.phone;
        });

        state.workshops.forEach(w => {
          if (!Array.isArray(w.attendeeIds)) return;
          if (!w.attendeeNames) w.attendeeNames = {};
          if (!w.attendeePhones) w.attendeePhones = {};
          if (!Array.isArray(w.attendees)) w.attendees = [];
          let wsTouched = false;
          deletedList.forEach(item => {
            if ((w.managerId || 'main') === (item.managerId || 'main') && w.attendeeIds.includes(item.nationalId)) {
              if (!w.attendeeNames[item.nationalId]) { w.attendeeNames[item.nationalId] = item.fullName; wsTouched = true; }
              if (!w.attendeePhones[item.nationalId] && item.phone) { w.attendeePhones[item.nationalId] = item.phone; wsTouched = true; }
              if (!w.attendees.some(a => a.nationalId === item.nationalId)) {
                w.attendees.push({ nationalId: item.nationalId, fullName: item.fullName, phone: item.phone });
                wsTouched = true;
              }
            }
          });
          if (wsTouched) {
            syncRecordToCloud('workshops', {
              id: w.id, title: w.title, trainer: w.trainer, date: w.date, location: w.location,
              donor_id: w.donorId, attendee_count: w.attendeeCount, attendee_ids: w.attendeeIds,
              attendance_img: w.attendanceImg, photo_img: w.photoImg, photos: w.photos
            }, 'id');
          }
        });

        state.beneficiaries = state.beneficiaries.filter(b => !idsSet.has(selfRegPickerKey(b)));
        state.needyFamilies = state.needyFamilies.filter(n => !idsSet.has(selfRegPickerKey(n)));

        for (const row of deletedList) {
          const managerId = row.managerId || 'main';
          state.selectedBeneficiaryIds.delete(selfRegPickerKey(row));
          if (managerId === getActiveManagerId()) state.selectedNeedyIds.delete(row.nationalId);
          deleteRecordFromCloud('beneficiaries', 'national_id', row.nationalId, managerId);
          deleteRecordFromCloud('needy_families', 'national_id', row.nationalId, managerId);
        }

        const auditSummary = deletedList.length === 1
          ? `حذف سجل المستفيد: ${deletedList[0].fullName} - هوية رقم: ${deletedList[0].nationalId}`
          : `حذف جماعي لـ ${toEnDigits(String(deletedList.length))} مستفيدين: ${deletedList.map(d => `${d.fullName} (هوية رقم: ${d.nationalId})`).join('، ')}`;
        recordAuditLog('حذف', 'المسجلين', deletedList.map(d => d.nationalId).join(','), auditSummary);
        persistAll(); syncCreatorFilterDropdown(); renderBeneficiaries(); renderAidView(); renderWorkshops(); renderNeedyView(); renderDashboard(); runAdvancedReport();
      }

      function requestDeleteBeneficiary(id) {
        if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
        const row = visibleRegistrantRows().find(b => selfRegPickerKey(b) === id);
        if (!row) return;
        const linked = state.aidRecords.some(a => selfRegPickerKey(a) === id);
        openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف سجل المستفيد "${row.fullName}" (هوية رقم: ${toEnDigits(row.nationalId)})؟${linked ? ' (ستبقى سجلات المساعدات والتدريب السابقة محفوظة بالتاريخ)' : ''}`, () => {
          deleteBeneficiariesByIds(new Set([id])); showToast(`تم حذف سجل المستفيد (${row.fullName})`);
        });
      }

      function selectedRegistrantIdsForWorkspace() {
        const rows = visibleRegistrantRows().filter(row => state.selectedBeneficiaryIds.has(selfRegPickerKey(row)));
        if (rows.some(row => (row.managerId || 'main') !== getActiveManagerId())) {
          showToast('يرجى تحديد المسجلين من المنطقة الحالية لهذه العملية', false);
          return [];
        }
        return rows.map(row => row.nationalId);
      }

      // ---------- Aid Records ----------
      function setAidViewMode(mode, render = true) {
        state.aidViewMode = mode;
        const crdBtn = document.getElementById('aidViewCardsBtn'), tblBtn = document.getElementById('aidViewTableBtn');
        if (mode === 'table') { tblBtn.className = 'app-btn-sm btn-active-sky'; crdBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        else { crdBtn.className = 'app-btn-sm btn-active-sky'; tblBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        if (render) renderAidView();
      }

      function renderAidSourceTag(sourceType) {
        return sourceType === 'campaign_link'
          ? '<span class="inline-block text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">رابط</span>'
          : '<span class="inline-block text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-bold">مباشر</span>';
      }
      function getAidBatches() {
        const map = new Map();
        state.aidRecords.forEach(a => {
          const src = a.sourceType || 'direct';
          const key = JSON.stringify([a.managerId || 'main', a.date, a.type, a.description, src]);
          if (!map.has(key)) {
            map.set(key, {
              id: a.id,
              date: a.date,
              type: a.type,
              aidName: a.aidName || '',
              templateId: a.templateId || '',
              donorId: a.donorId || '',
              description: a.description,
              amount: a.amount || '',
              staff: a.staff || '',
              notes: a.notes || '',
              sourceType: src,
              sheetImg: a.sheetImg || null,
              sheetImgs: Array.isArray(a.sheetImgs) ? a.sheetImgs : (a.sheetImg ? [a.sheetImg] : []),
              recipientIds: new Set([a.nationalId]),
              recipientNames: [a.beneficiaryName],
              recordIds: [a.id]
            });
          } else {
            const batch = map.get(key);
            if (!batch.recipientIds.has(a.nationalId)) {
              batch.recipientIds.add(a.nationalId);
              batch.recipientNames.push(a.beneficiaryName);
            }
            batch.recordIds.push(a.id);
            if (!batch.sheetImgs && Array.isArray(a.sheetImgs) && a.sheetImgs.length) batch.sheetImgs = a.sheetImgs;
            if (!batch.sheetImg && a.sheetImg) batch.sheetImg = a.sheetImg;
          }
        });
        return Array.from(map.values());
      }

      function getFilteredAidBatches() {
        const search = normAr(document.getElementById('aidSearchInput').value || '');
        const typeFilter = document.getElementById('aidTypeFilter').value;
        const sourceFilter = (document.getElementById('aidSourceFilter')?.value) || 'all';
        return getAidBatches().filter(b => {
          const match = !search ||
            normAr(b.description).includes(search) ||
            (b.aidName && normAr(b.aidName).includes(search)) ||
            (b.staff && normAr(b.staff).includes(search)) ||
            (b.date && normAr(b.date).includes(search)) ||
            Array.from(b.recipientIds).some(id => normAr(id).includes(search)) ||
            b.recipientNames.some(n => n && normAr(n).includes(search));
          if (!match) return false;
          if (typeFilter !== 'all' && b.type !== typeFilter) return false;
          if (sourceFilter !== 'all' && (b.sourceType || 'direct') !== sourceFilter) return false;
          return true;
        }).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      }

      function renderAidView() {
        if (state.currentTab !== 'aid') return;
        const batches = getFilteredAidBatches();

        const cards = document.getElementById('aidCardsContainer'), tblWrap = document.getElementById('aidTableWrapper'), tbody = document.getElementById('aidTableBody'), noMsg = document.getElementById('noAidMsg');
        if (batches.length === 0) { cards.innerHTML = ''; tbody.innerHTML = ''; cards.classList.add('hidden'); tblWrap.classList.add('hidden'); noMsg.classList.remove('hidden'); return; }
        noMsg.classList.add('hidden');

        if (state.aidViewMode === 'table') {
          tblWrap.classList.remove('hidden'); cards.classList.add('hidden');
          tbody.innerHTML = batches.map((b, idx) => {
            const badge = b.type === 'مادية' ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800';
            const actions = [];
            if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-aid', id: b.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-aid', id: b.id }); }
            return `
              <tr class="hover:bg-slate-50 transition text-xs">
                <td class="p-3.5 text-center text-slate-500 font-bold num-en">${idx + 1}</td>
                <td class="p-3.5 text-slate-500 font-bold num-en whitespace-nowrap">${escapeHtml(b.date)}</td>
                <td class="p-3.5 font-bold text-slate-800">
                  <div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="view-aid-card" data-id="${escapeHtml(b.id)}" class="text-sky-800 hover:underline text-right">${escapeHtml(b.aidName || b.description)}</button>${renderAidSourceTag(b.sourceType)}</div>
                  ${b.aidName && b.description && b.description !== b.aidName ? `<div class="text-[11px] font-normal text-slate-500 mt-0.5">${escapeHtml(b.description)}</div>` : ''}
                </td>
                <td class="p-3.5 text-slate-700">${escapeHtml(b.staff || '-')}</td>
                <td class="p-3.5"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badge}">${escapeHtml(b.type)}</span> <span class="text-slate-600 font-semibold num-en mr-1">${escapeHtml(b.amount || '')}</span></td>
                <td class="p-3.5 text-center"><span class="bg-sky-100 text-sky-900 px-2.5 py-0.5 rounded-full font-bold num-en">${b.recipientIds.size}</span></td>
                <td class="p-3.5 text-center">${renderThreeDotsBtn(actions)}</td>
              </tr>`;
          }).join('');
          updateNeedySelectionUI();
        } else {
          tblWrap.classList.add('hidden'); cards.classList.remove('hidden');
          cards.innerHTML = batches.map(b => {
            const actions = [];
            if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-aid', id: b.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-aid', id: b.id }); }
            return `
              <div data-action="view-aid-card" data-id="${escapeHtml(b.id)}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-sky-500 shadow-sm p-3.5 flex flex-col justify-between hover:border-sky-400 transition">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="flex flex-wrap items-center gap-1.5"><h4 class="text-slate-800 text-sm leading-snug">${escapeHtml(b.aidName || b.description)}</h4>${renderAidSourceTag(b.sourceType)}</div>
                    ${b.aidName && b.description && b.description !== b.aidName ? `<p class="text-[11px] text-slate-500 mt-0.5">${escapeHtml(b.description)}</p>` : ''}
                  </div>
                  ${renderThreeDotsBtn(actions)}
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 mt-2">
                  <span>${escapeHtml(b.type)}${b.amount ? ` (${escapeHtml(b.amount)})` : ''} · ${escapeHtml(b.staff || '-')}</span>
                  <span class="num-en text-slate-500">${b.recipientIds.size} مستفيد · ${escapeHtml(b.date)}</span>
                </div>
              </div>`;
          }).join('');
          updateNeedySelectionUI();
        }
      }

      function updateNeedySelectionUI() {
        const bar = document.getElementById('needySelectionBar');
        const cntEl = document.getElementById('needySelectedCount');
        const cnt = state.selectedNeedyIds.size;
        if (cntEl) cntEl.textContent = toEnDigits(String(cnt));
        if (bar) bar.classList.toggle('hidden', cnt === 0);
        const headerCb = document.getElementById('needySelectAllHeader');
        if (headerCb) {
          const visibleIds = state.needyFamilies.map(n => n.nationalId);
          headerCb.checked = visibleIds.length > 0 && visibleIds.every(id => state.selectedNeedyIds.has(id));
        }
      }

      function clearPersonSelections() {
        state.selectedBeneficiaryIds.clear();
        state.selectedNeedyIds.clear();
        renderBeneficiaries();
        renderNeedyView();
      }

      function getAidBatchRecipients(a) {
        const matches = state.aidRecords.filter(x => sameAidBatch(x, a));
        const seen = new Set();
        const unique = [];
        matches.forEach(m => {
          if (!seen.has(m.nationalId)) { seen.add(m.nationalId); unique.push(m); }
        });
        return unique;
      }

      function sameAidBatch(a, b) {
        return (a.managerId || 'main') === (b.managerId || 'main') &&
          a.description === b.description && a.date === b.date && a.type === b.type &&
          (a.sourceType || 'direct') === (b.sourceType || 'direct');
      }

      function viewAidCard(id) {
        const a = state.aidRecords.find(x => x.id === id); if (!a) return;
        state.viewingAidId = id;
        const recipients = getAidBatchRecipients(a);

        document.getElementById('aidViewTitle').textContent = toEnDigits(a.aidName || a.description);
        document.getElementById('aidViewStaffDate').textContent = `المسلم: ${a.staff || '-'} | التاريخ: ${toEnDigits(a.date)}`;
        document.getElementById('aidViewCount').textContent = `${recipients.length} مستفيد`;
        document.getElementById('aidViewTypeAmount').textContent = `${a.type}${a.amount ? ` (${toEnDigits(a.amount)})` : ''}`;

        const notesWrap = document.getElementById('aidViewNotesWrap');
        if (a.notes && a.notes.trim()) { notesWrap.classList.remove('hidden'); document.getElementById('aidViewNotes').textContent = toEnDigits(a.notes); }
        else notesWrap.classList.add('hidden');

        const listEl = document.getElementById('aidViewRecipientsList');
        listEl.innerHTML = `
          <div class="max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table class="w-full text-right text-xs">
              <thead class="bg-sky-50 text-sky-900 font-bold border-b border-sky-100">
                <tr><th class="p-2.5 w-10 text-center">#</th><th class="p-2.5">الاسم الكامل</th><th class="p-2.5 text-center">رقم الهوية</th><th class="p-2.5 text-center">رقم الهاتف</th></tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${recipients.map((r, idx) => {
                  const b = registrantInWorkspace(r.nationalId, r.managerId || "main");
                  const phone = r.beneficiaryPhone ? toEnDigits(r.beneficiaryPhone) : (b && b.phone ? toEnDigits(b.phone) : '-');
                  return `
                  <tr class="hover:bg-slate-50">
                    <td class="p-2.5 text-center text-slate-500 font-bold num-en">${idx + 1}</td>
                    <td class="p-2.5 font-bold text-slate-800">${escapeHtml(r.beneficiaryName)} ${renderAidSourceTag(r.sourceType || "direct")}${!b ? ' <span class="text-[11px] text-rose-600">(محذوف من السجل)</span>' : ''}</td>
                    <td class="p-2.5 text-center">
                      <button type="button" data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(r))}" class="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-lg font-extrabold text-xs num-en transition">${escapeHtml(r.nationalId)}</button>
                    </td>
                    <td class="p-2.5 text-center">
                      <span class="inline-block px-2.5 py-1 bg-sky-50 text-sky-900 border border-sky-200 rounded-lg font-extrabold text-xs num-en">${escapeHtml(phone)}</span>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>`;

        openModal('aidViewModal');
      }

      function openAidModal(preselectedNationalId = null, editAidId = null) {
        document.getElementById('aidForm').reset();
        state.aidSelectedIds = new Set();
        syncDonorDropdowns();
        syncAddonsQuickInputs();

        if (editAidId) {
          const a = state.aidRecords.find(x => x.id === editAidId);
          if (!a) return;
          const batchRecipients = getAidBatchRecipients(a);
          document.getElementById('aidModalTitle').textContent = 'تعديل بيانات المساعدة';
          document.getElementById('aidEditId').value = editAidId;
          batchRecipients.forEach(r => state.aidSelectedIds.add(r.nationalId));
          const tplSel = document.getElementById('aidTemplateQuickSelect');
          if (tplSel) {
            const matchedName = a.aidName || (a.templateId ? (state.aidTemplates.find(t => t.id === a.templateId)?.name || '') : '');
            tplSel.value = matchedName;
          }
          const donorSel = document.getElementById('aidDonorId');
          if (donorSel) { const dObj = a.donorId ? state.donors.find(x => x.id === a.donorId) : null; donorSel.value = dObj ? dObj.name : (a.donorId || ''); }
          document.getElementById('aidType').value = a.type || '';
          document.getElementById('aidDate').value = a.date || '';
          document.getElementById('aidDescription').value = a.description || '';
          document.getElementById('aidAmount').value = a.amount || '';
          document.getElementById('aidStaff').value = a.staff || '';
          document.getElementById('aidNotes').value = a.notes || '';

        } else {
          document.getElementById('aidModalTitle').textContent = 'تسجيل مساعدة جديدة';
          document.getElementById('aidEditId').value = 'new';
          if (Array.isArray(preselectedNationalId)) preselectedNationalId.forEach(id => state.aidSelectedIds.add(id));
          else if (preselectedNationalId) state.aidSelectedIds.add(preselectedNationalId);
          document.getElementById('aidDate').value = todayISO();
          document.getElementById('aidDonorId').value = '';
          const tplSel = document.getElementById('aidTemplateQuickSelect');
          if (tplSel) tplSel.value = '';
          document.getElementById('aidStaff').value = state.role === 'admin' ? 'الإدارة العامة' : 'موظف';
        }
        document.getElementById('aidBeneficiaryCount').value = state.aidSelectedIds.size;
        document.getElementById('aidSelectedCountText').textContent = String(state.aidSelectedIds.size);
        openModal('aidModal');
      }

      function ensureAidInAddons(name, type, date, amount, notes) {
        let changed = false;
        const cleanName = (name || '').trim();
        const cleanType = (type || '').trim();
        if (cleanName && !state.aidTemplates.some(t => (t.name || '').trim().toLowerCase() === cleanName.toLowerCase())) {
          state.aidTemplates.push({
            id: 'TPL-' + Date.now() + '-' + Math.floor(Math.random() * 100),
            name: cleanName,
            date: date || todayISO(),
            type: cleanType || 'عينية',
            amount: amount || '',
            notes: notes || ''
          });
          changed = true;
        }
        if (cleanType) {
          if (!state.customLookups.aidType) state.customLookups.aidType = [];
          if (!state.customLookups.aidType.some(v => v.trim().toLowerCase() === cleanType.toLowerCase())) {
            state.customLookups.aidType.push(cleanType);
            changed = true;
          }
        }
        if (changed) { syncAddonsQuickInputs(); renderAddons(); }
      }

      function ensureWorkshopInAddons(trainer, location, specialty) {
        let changed = false;
        const cleanTrainer = (trainer || '').trim();
        const cleanLoc = (location || '').trim();
        if (cleanTrainer && !state.trainers.some(tr => (tr.name || '').trim().toLowerCase() === cleanTrainer.toLowerCase())) {
          state.trainers.push({
            id: 'TRN-' + Date.now() + '-' + Math.floor(Math.random() * 100),
            name: cleanTrainer,
            specialty: (specialty || '').trim() || 'تدريب',
            phone: '',
            notes: ''
          });
          changed = true;
        }
        if (cleanLoc) {
          if (!state.customLookups.location) state.customLookups.location = [];
          if (!state.customLookups.location.some(v => v.trim().toLowerCase() === cleanLoc.toLowerCase())) {
            state.customLookups.location.push(cleanLoc);
            changed = true;
          }
        }
        if (changed) { syncAddonsQuickInputs(); renderAddons(); }
      }

      function saveAid(e) {
        e.preventDefault();
        if (state.aidSelectedIds.size === 0) { showToast('يرجى اختيار مستفيد واحد على الأقل من زر إدارة واختيار الأسماء', false); return; }
        const editId = document.getElementById('aidEditId').value;
        const previous = state.role === 'admin' && state.aidRecords.find(a => a.id === editId);
        if (previous) {
          openConfirmModal('تحذير: تأكيد الحذف', `سيتم حذف سجلات المساعدة السابقة «${previous.description}» واستبدالها بالبيانات المحدّثة. هل تريد المتابعة؟`, () => saveAidChanges(editId));
          return;
        }
        saveAidChanges(editId);
      }

      function saveAidChanges(editId) {
        const type = document.getElementById('aidType').value, date = document.getElementById('aidDate').value;
        const description = document.getElementById('aidDescription').value.trim(), amount = toEnDigits(document.getElementById('aidAmount').value.trim());
        const staff = document.getElementById('aidStaff').value.trim(), notes = document.getElementById('aidNotes').value.trim();
        const donorRaw = (document.getElementById('aidDonorId') && document.getElementById('aidDonorId').value.trim()) || '';
        const donorId = state.role === 'admin' ? resolveOrAddDonor(donorRaw) : donorRaw;
        const tplSel = document.getElementById('aidTemplateQuickSelect');
        const aidName = (tplSel && tplSel.value ? tplSel.value.trim() : '');
        const tplObj = aidName ? state.aidTemplates.find(t => (t.name || '').trim().toLowerCase() === aidName.toLowerCase()) : null;
        const templateId = tplObj ? tplObj.id : '';

        const selectedList = Array.from(state.aidSelectedIds);
        if (state.role !== 'admin') {
          const actor = state.currentUser || { id: 'emp', fullName: 'موظف' };
          const req = {
            id: 'REQ-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
            requestType: 'add_to_aid',
            nationalId: selectedList.join(','),
            oldData: null,
            newData: { nationalIds: selectedList, type, date, aidName, templateId, description, amount, staff: staff || actor.fullName, donorId, notes },
            submittedById: actor.id,
            submittedByName: actor.fullName,
            submittedAt: nowDateTimeEn(),
            status: 'pending',
            reviewedByName: '',
            reviewedAt: '',
            reviewNote: ''
          };
          state.pendingRequests.unshift(req);
          recordAuditLog('إضافة', 'الطلبات المعلقة', description, `ترشيح (${toEnDigits(String(selectedList.length))}) مستفيد لمساعدة (${description}) بانتظار موافقة المدير`);
          clearPersonSelections();
          persistAll(); closeModal('aidModal'); updatePendingBadges();
          if (state.currentTab === 'my-requests') renderMyRequestsView();
          showToast('تم إرسال طلب الترشيح للمساعدة إلى المدير للمراجعة');
          return;
        }
        const orig = editId !== 'new' ? state.aidRecords.find(a => a.id === editId) : null;
        const managerId = orig ? orig.managerId || 'main' : getActiveManagerId();
        if (editId !== 'new') {
          if (orig) {
            const oldBatch = state.aidRecords.filter(x => sameAidBatch(x, orig));
            oldBatch.forEach(r => deleteRecordFromCloud('aid_records', 'id', r.id));
            state.aidRecords = state.aidRecords.filter(x => !sameAidBatch(x, orig));
            selectedList.forEach((nid, i) => {
              const b = registrantInWorkspace(nid, managerId);
              if (!b) return;
              state.aidRecords.push({ id: `AID-${Date.now()}-${i}`, nationalId: b.nationalId, beneficiaryName: b.fullName, beneficiaryPhone: toEnDigits(b.phone || ''), type, date, aidName, templateId, description, amount, staff, donorId, notes, sourceType: 'direct', managerId });
            });
            showToast(`تم تحديث المساعدة (${selectedList.length} مستفيد)`);
          }
        } else {
          let added = 0;
          selectedList.forEach((nid, i) => {
            const b = registrantInWorkspace(nid);
            if (!b) return;
            state.aidRecords.push({ id: `AID-${Date.now()}-${i}`, nationalId: b.nationalId, beneficiaryName: b.fullName, beneficiaryPhone: toEnDigits(b.phone || ''), type, date, aidName, templateId, description, amount, staff, donorId, notes, sourceType: 'direct', managerId: getActiveManagerId() });
            added++;
          });
          showToast(`تم تسجيل المساعدة لـ ${added} مستفيد بنجاح`);
        }
        recordAuditLog(editId === 'new' ? 'إضافة' : 'تعديل', 'المساعدات', description, `${editId === 'new' ? 'تسجيل' : 'تعديل'} مساعدة (${description}) لـ ${selectedList.length} مستفيد`);
        state.aidRecords.filter(row => sameAidBatch(row, { managerId, date, description, type }))
          .forEach(row => syncRecordToCloud('aid_records', row, 'id'));
        ensureAidInAddons(aidName, type, date, amount, notes);
        clearPersonSelections();
        persistAll(); closeModal('aidModal'); renderAidView(); renderDashboard(); runAdvancedReport();
      }

      function requestDeleteAid(id) {
        if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
        const a = state.aidRecords.find(x => x.id === id);
        if (!a) return;
        const count = getAidBatchRecipients(a).length;
        openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف "${a.description}" وجميع سجلاتها (${count} مستفيد)؟`, () => {
          const toDelete = state.aidRecords.filter(x => sameAidBatch(x, a));
          toDelete.forEach(r => deleteRecordFromCloud('aid_records', 'id', r.id));
          state.aidRecords = state.aidRecords.filter(x => !sameAidBatch(x, a));
          recordAuditLog('حذف', 'المساعدات', a.id, `حذف سجل المساعدة: ${a.description} (التاريخ: ${toEnDigits(a.date)}، عدد المستفيدين: ${toEnDigits(String(count))})`);
          persistAll(); showToast('تم حذف المساعدة بنجاح'); renderAidView(); renderDashboard(); runAdvancedReport();
        });
      }

      // ---------- Workshops ----------
      function setWorkshopViewMode(mode, render = true) {
        state.workshopViewMode = mode;
        const cardsBtn = document.getElementById('wsViewCardsBtn'), tableBtn = document.getElementById('wsViewTableBtn');
        if (mode === 'table') { tableBtn.className = 'app-btn-sm btn-active-amber'; cardsBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        else { cardsBtn.className = 'app-btn-sm btn-active-amber'; tableBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        if (render) renderWorkshops();
      }

      function getFilteredWorkshops() {
        const search = normAr(document.getElementById('wsSearchInput').value || '');
        return state.workshops.filter(w => {
          return !search ||
            (w.title && normAr(w.title).includes(search)) ||
            (w.trainer && normAr(w.trainer).includes(search)) ||
            (w.location && normAr(w.location).includes(search)) ||
            (w.date && normAr(w.date).includes(search)) ||
            (Array.isArray(w.attendeeIds) && w.attendeeIds.some(id => normAr(id).includes(search)));
        }).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      }

      function renderWorkshops() {
        if (state.currentTab !== 'workshops') return;
        const filtered = getFilteredWorkshops();

        const grid = document.getElementById('workshopsGrid'), tableWrapper = document.getElementById('workshopsTableWrapper'), tbody = document.getElementById('workshopsTableBody'), noMsg = document.getElementById('noWorkshopsMsg');
        if (filtered.length === 0) { grid.innerHTML = ''; tbody.innerHTML = ''; grid.classList.add('hidden'); tableWrapper.classList.add('hidden'); noMsg.classList.remove('hidden'); return; }
        noMsg.classList.add('hidden');

        if (state.workshopViewMode === 'table') {
          grid.classList.add('hidden'); tableWrapper.classList.remove('hidden');
          tbody.innerHTML = filtered.map((w, idx) => {
            const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : w.attendeeCount;
            const actions = [];
            if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-ws', id: w.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-ws', id: w.id }); }
            return `
              <tr class="hover:bg-slate-50 transition text-xs">
                <td class="p-3.5 text-center text-slate-500 font-bold num-en">${idx + 1}</td>
                <td class="p-3.5 text-slate-500 font-bold num-en whitespace-nowrap">${escapeHtml(w.date)}</td>
                <td class="p-3.5 font-bold text-slate-800"><button type="button" data-action="view-ws" data-id="${escapeHtml(w.id)}" class="text-amber-800 hover:underline text-right">${escapeHtml(w.title)}</button></td>
                <td class="p-3.5 text-slate-700">${escapeHtml(w.trainer)}</td>
                <td class="p-3.5 text-slate-500">${escapeHtml(w.location || 'قاعة الجمعية')}</td>
                <td class="p-3.5 text-center"><span class="bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full font-bold num-en">${count}</span></td>
                <td class="p-3.5 text-center">${renderThreeDotsBtn(actions)}</td>
              </tr>`;
          }).join('');
        } else {
          tableWrapper.classList.add('hidden'); grid.classList.remove('hidden');
          grid.innerHTML = filtered.map(w => {
            const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : w.attendeeCount;
            const actions = [];
            if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-ws', id: w.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-ws', id: w.id }); }
            return `
              <div data-action="view-ws" data-id="${escapeHtml(w.id)}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-amber-500 shadow-sm p-4 flex flex-col justify-between hover:border-amber-400 transition">
                <div>
                  <div class="flex items-center justify-between gap-2 mb-2">
                    <div class="flex items-center gap-2"><span class="bg-amber-100 text-amber-900 text-[10px] font-black px-2.5 py-0.5 rounded-full num-en">${count} مشارك</span><span class="text-xs font-semibold text-slate-500 num-en">${escapeHtml(w.date)}</span></div>
                    ${renderThreeDotsBtn(actions)}
                  </div>
                  <h4 class="font-bold text-slate-800 text-sm mb-1.5 leading-snug">${escapeHtml(w.title)}</h4>
                  <p class="text-xs text-slate-500 mb-1">المدرب: <strong class="text-slate-700">${escapeHtml(w.trainer)}</strong></p>
                  <p class="text-xs text-slate-400">المكان: ${escapeHtml(w.location || 'قاعة الجمعية')}</p>
                </div>
              </div>`;
          }).join('');
        }
      }

      function openWorkshopModal(editId = null) {
        document.getElementById('workshopForm').reset();
        state.wsSelectedIds = new Set();

        if (!editId) {
          document.getElementById('workshopModalTitle').textContent = 'توثيق برنامج تدريب جديد';
          document.getElementById('wsEditId').value = 'new';
          document.getElementById('wsDate').value = todayISO();
          syncDonorDropdowns();
          document.getElementById('wsDonorId').value = '';
        } else {
          const w = state.workshops.find(x => x.id === editId);
          if (!w) return;
          document.getElementById('workshopModalTitle').textContent = 'تعديل بيانات التدريب';
          document.getElementById('wsEditId').value = w.id;
          syncDonorDropdowns();
          const wsDnr = w.donorId ? state.donors.find(x => x.id === w.donorId) : null; document.getElementById('wsDonorId').value = wsDnr ? wsDnr.name : (w.donorId || '');
          document.getElementById('wsTitle').value = w.title; document.getElementById('wsTrainer').value = w.trainer;
          document.getElementById('wsDate').value = w.date; document.getElementById('wsLocation').value = w.location || '';
          state.wsSelectedIds = new Set(w.attendeeIds || []);
        }
        document.getElementById('wsAttendeeCount').value = state.wsSelectedIds.size;
        document.getElementById('wsSelectedCountText').textContent = String(state.wsSelectedIds.size);
        syncAddonsQuickInputs();
        openModal('workshopModal');
      }

      function saveWorkshop(e) {
        e.preventDefault();
        const editId = document.getElementById('wsEditId').value;
        const workshop = state.role === 'admin' && state.workshops.find(w => w.id === editId);
        const removedCount = workshop ? (workshop.attendeeIds || []).filter(id => !state.wsSelectedIds.has(id)).length : 0;
        if (removedCount) {
          openConfirmModal('تحذير: تأكيد الحذف', `سيتم حذف ${removedCount} من المشاركين من سجل حضور هذا التدريب. هل تريد المتابعة؟`, () => saveWorkshopChanges(editId));
          return;
        }
        saveWorkshopChanges(editId);
      }

      function saveWorkshopChanges(editId) {
        const title = document.getElementById('wsTitle').value.trim(), trainer = document.getElementById('wsTrainer').value.trim();
        const date = document.getElementById('wsDate').value, location = document.getElementById('wsLocation').value.trim() || 'قاعة الجمعية';
        const donorRaw = (document.getElementById('wsDonorId') && document.getElementById('wsDonorId').value.trim()) || '';
        const donorId = resolveOrAddDonor(donorRaw);
        const attendeeIds = Array.from(state.wsSelectedIds), attendeeCount = attendeeIds.length;
        if (state.role !== 'admin') {
          const actor = state.currentUser || { id: 'emp', fullName: 'موظف' };
          const req = {
            id: 'REQ-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
            requestType: 'add_to_training',
            nationalId: attendeeIds.join(','),
            oldData: null,
            newData: { nationalIds: attendeeIds, existingWorkshopId: '', title, trainer, date, location, donorRaw: (document.getElementById('wsDonorId')?.value || '').trim() },
            submittedById: actor.id,
            submittedByName: actor.fullName,
            submittedAt: nowDateTimeEn(),
            status: 'pending',
            reviewedByName: '',
            reviewedAt: '',
            reviewNote: ''
          };
          state.pendingRequests.unshift(req);
          recordAuditLog('إضافة', 'الطلبات المعلقة', title, `طلب إضافة تدريب (${title}) مع (${toEnDigits(String(attendeeCount))}) متدرب بانتظار موافقة المدير`);
          persistAll(); closeModal('workshopModal'); updatePendingBadges();
          if (state.currentTab === 'my-requests') renderMyRequestsView();
          showToast('تم إرسال طلب إضافة التدريب إلى المدير للمراجعة');
          return;
        }
        const attendeeNames = {};
        const attendeePhones = {};
        const attendees = [];
        const existingWs = editId !== 'new' ? state.workshops.find(w => w.id === editId) : null;
        attendeeIds.forEach(nid => {
          const b = registrantInWorkspace(nid, existingWs?.managerId || getActiveManagerId());
          const prevAtt = existingWs && Array.isArray(existingWs.attendees) ? existingWs.attendees.find(a => a.nationalId === nid) : null;
          const nameVal = (b && b.fullName) || (prevAtt && prevAtt.fullName) || (existingWs && existingWs.attendeeNames && existingWs.attendeeNames[nid]) || '';
          const phoneVal = toEnDigits((b && b.phone) || (prevAtt && prevAtt.phone) || (existingWs && existingWs.attendeePhones && existingWs.attendeePhones[nid]) || '');
          if (nameVal) attendeeNames[nid] = nameVal;
          if (phoneVal) attendeePhones[nid] = phoneVal;
          attendees.push({ nationalId: nid, fullName: nameVal, phone: phoneVal });
        });

        let savedWs = null;
        if (editId === 'new') {
          savedWs = { id: 'WS-' + Date.now(), title, trainer, date, location, donorId, attendeeCount, attendeeIds, attendees, attendeeNames, attendeePhones };
          state.workshops.push(savedWs);
          showToast(`تمت إضافة التدريب بنجاح (${attendeeCount} مشارك)`);
        } else {
          const idx = state.workshops.findIndex(w => w.id === editId);
          if (idx !== -1) {
            const prev = state.workshops[idx];
            savedWs = { ...prev, title, trainer, date, location, donorId, attendeeCount, attendeeIds, attendees, attendeeNames: { ...(prev.attendeeNames || {}), ...attendeeNames }, attendeePhones: { ...(prev.attendeePhones || {}), ...attendeePhones } };
            state.workshops[idx] = savedWs;
            showToast(`تم تعديل التدريب (${attendeeCount} مشارك)`);
          }
        }
        if (state.role === 'admin' && savedWs) {
          syncRecordToCloud('workshops', { id: savedWs.id, title: savedWs.title, trainer: savedWs.trainer, date: savedWs.date, location: savedWs.location, donor_id: savedWs.donorId, attendee_count: savedWs.attendeeCount, attendee_ids: savedWs.attendeeIds, attendance_img: savedWs.attendanceImg, photo_img: savedWs.photoImg, photos: savedWs.photos }, 'id');
          recordAuditLog(editId === 'new' ? 'إضافة' : 'تعديل', 'التدريب', savedWs.id, `${editId === 'new' ? 'إضافة' : 'تعديل'} تدريب: ${title}`);
        }
        ensureWorkshopInAddons(trainer, location, title);
        persistAll(); closeModal('workshopModal'); renderWorkshops(); renderDonorsView(); renderDashboard(); runAdvancedReport();
      }

      function requestDeleteWorkshop(id) {
        if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
        const w = state.workshops.find(x => x.id === id);
        openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف التدريب "${w ? w.title : id}"؟`, () => {
          state.workshops = state.workshops.filter(x => x.id !== id);
          deleteRecordFromCloud('workshops', 'id', id);
          recordAuditLog('حذف', 'التدريب', id, `حذف التدريب: ${w ? w.title : id} (رقم: ${toEnDigits(id)})`);
          persistAll(); showToast('تم حذف التدريب'); renderWorkshops(); renderDashboard(); runAdvancedReport();
        });
      }

      function viewWorkshopDetails(id) {
        const w = state.workshops.find(x => x.id === id); if (!w) return;
        state.viewingWorkshopId = id;
        const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : w.attendeeCount;
        document.getElementById('wsViewTitle').textContent = w.title;
        document.getElementById('wsViewDateTrainer').textContent = `المدرب: ${w.trainer} | التاريخ: ${toEnDigits(w.date)}`;
        document.getElementById('wsViewCount').textContent = `${count} مشارك`;
        document.getElementById('wsViewLoc').textContent = w.location || 'قاعة التدريب';

        const listEl = document.getElementById('wsViewAttendeesList');
        if (!w.attendeeIds || w.attendeeIds.length === 0) {
          listEl.innerHTML = '<div class="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-400 text-xs text-center">لا توجد أسماء مرفقة لهذا التدريب.</div>';
        } else {
          listEl.innerHTML = `
            <div class="max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table class="w-full text-right text-xs">
                <thead class="bg-amber-50 text-amber-900 font-bold border-b border-amber-100"><tr><th class="p-2.5 w-10 text-center">#</th><th class="p-2.5">الاسم الكامل</th><th class="p-2.5 text-center">رقم الهوية</th><th class="p-2.5 text-center">رقم الهاتف</th></tr></thead>
                <tbody class="divide-y divide-slate-100">
                  ${w.attendeeIds.map((attId, idx) => {
                    const b = registrantInWorkspace(attId, w.managerId || "main");
                    const attSnap = Array.isArray(w.attendees) ? w.attendees.find(a => a.nationalId === attId) : null;
                    const savedPhone = (attSnap && attSnap.phone) || (w.attendeePhones && w.attendeePhones[attId]) || '';
                    const phone = savedPhone ? toEnDigits(savedPhone) : (b && b.phone ? toEnDigits(b.phone) : '-');
                    const savedName = (attSnap && attSnap.fullName) || (w.attendeeNames && w.attendeeNames[attId]) || '';
                    const displayName = b ? escapeHtml(b.fullName) : `${savedName ? escapeHtml(savedName) : `مستفيد (${escapeHtml(attId)})`} <span class="text-[11px] text-rose-600">(محذوف من السجل)</span>`;
                    return `<tr class="hover:bg-slate-50"><td class="p-2.5 text-center text-slate-500 font-bold num-en">${idx + 1}</td><td class="p-2.5 font-bold text-slate-800">${displayName}</td><td class="p-2.5 text-center"><button type="button" data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey({nationalId: attId, managerId: w.managerId}))}" class="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg font-extrabold text-xs num-en transition">${escapeHtml(attId)}</button></td><td class="p-2.5 text-center"><span class="inline-block px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg font-extrabold text-xs num-en">${escapeHtml(phone)}</span></td></tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>`;
        }

        openModal('workshopViewModal');
      }

      // ---------- SHARED DEDICATED NAMES PICKER CARD ----------
      function openNamesPicker(target) {
        state.pickerTarget = target;
        if (target === 'workshop') state.pickerTempSet = new Set(state.wsSelectedIds);
        else if (target === 'aid') state.pickerTempSet = new Set(state.aidSelectedIds);
        else state.pickerTempSet = new Set();
        state.pickerInitialSelected = new Set(state.pickerTempSet);

        const card = document.getElementById('namesPickerCard');
        card.classList.remove('border-t-amber-600', 'border-t-sky-600', 'border-t-rose-600');
        card.classList.add(target === 'workshop' ? 'border-t-amber-600' : target === 'aid' ? 'border-t-sky-600' : 'border-t-rose-600');
        document.getElementById('pickerModalTitle').textContent =
          target === 'workshop' ? 'بطاقة اختيار وإدارة المشاركين بالتدريب' :
          target === 'aid' ? 'بطاقة اختيار وإدارة المستفيدين من المساعدة' :
          'بطاقة اختيار وإدارة الحالات';
        document.getElementById('pickerSearchInput').value = '';
        document.getElementById('pickerImportBox').classList.add('hidden');
        document.getElementById('pickerPasteInput').value = '';
        renderPickerTable();
        openModal('namesPickerModal');
      }

      function getPickerFilteredList() {
        const q = normAr(document.getElementById('pickerSearchInput').value || '');
        const managerId = pickerWorkspace();
        const existingNeedyIds = state.pickerTarget === 'needy' ? new Set(state.needyFamilies.map(n => n.nationalId)) : null;
        return state.beneficiaries.filter(b => {
          if ((b.managerId || 'main') !== managerId) return false;
          if (existingNeedyIds && existingNeedyIds.has(b.nationalId)) return false;
          return !q || normAr(b.fullName).includes(q) || normAr(b.nationalId).includes(q) || (b.phone && normAr(b.phone).includes(q));
        }).sort((a, b) => {
          const aInit = state.pickerInitialSelected && state.pickerInitialSelected.has(a.nationalId) ? 1 : 0;
          const bInit = state.pickerInitialSelected && state.pickerInitialSelected.has(b.nationalId) ? 1 : 0;
          return bInit - aInit;
        });
      }

      function pickerWorkspace() {
        if (state.pickerTarget === 'aid') {
          const editId = document.getElementById('aidEditId').value;
          return state.aidRecords.find(row => row.id === editId)?.managerId || getActiveManagerId();
        }
        if (state.pickerTarget === 'workshop') {
          const editId = document.getElementById('wsEditId').value;
          return state.workshops.find(row => row.id === editId)?.managerId || getActiveManagerId();
        }
        return getActiveManagerId();
      }

      function updatePickerCountBadges() {
        const cnt = String(state.pickerTempSet.size);
        document.getElementById('pickerSelectedBadge').textContent = cnt;
        document.getElementById('pickerConfirmCount').textContent = cnt;
      }

      function renderPickerTable() {
        const list = getPickerFilteredList();
        const tbody = document.getElementById('pickerTableBody');
        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="5" class="p-6 text-center text-slate-400">لا توجد أسماء مطابقة.</td></tr>';
        } else {
          tbody.innerHTML = list.map(b => {
            const checked = state.pickerTempSet.has(b.nationalId) ? 'checked' : '';
            return `
              <tr data-picker-row="${escapeHtml(b.nationalId)}" class="hover:bg-slate-50 cursor-pointer select-none ${checked ? 'bg-emerald-50/40' : ''}">
                <td class="p-2.5 text-center"><input type="checkbox" data-picker-id="${escapeHtml(b.nationalId)}" ${checked} class="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"></td>
                <td class="p-2.5 font-bold text-slate-800">${escapeHtml(b.fullName)}</td>
                <td class="p-2.5 text-center"><span class="font-extrabold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200 num-en">${escapeHtml(b.nationalId)}</span></td>
                <td class="p-2.5 text-center text-slate-600 num-en">${escapeHtml(b.phone || '-')}</td>
                <td class="p-2.5 text-center text-slate-700 font-bold num-en">${escapeHtml(readFamilyCount(b) ?? '-')}</td>
              </tr>`;
          }).join('');
        }
        updatePickerCountBadges();
      }

      async function applyPickerExcelRows(parsedRows) {
        if (!parsedRows.length) { showToast('لم يتم العثور على أرقام هوية صالحة', false); return; }
        const generation = authGeneration;
        const pickerTarget = state.pickerTarget;
        let checked;
        try {
          const managerId = pickerWorkspace();
          checked = await filterRegistrantImport(parsedRows.map(row => ({ ...row, managerId })));
        } catch {
          if (generation === authGeneration) showToast('تعذر فحص تكرار أرقام الهوية', false);
          return;
        }
        if (generation !== authGeneration || pickerTarget !== state.pickerTarget) return;
        let linked = 0, added = 0;
        const benPayloads = [];
        checked.accepted.forEach(row => {
          const { target, status } = upsertBeneficiaryFromRow(row, state.pickerTarget === 'workshop' ? 'تمت إضافته عبر كشف تدريب' : 'تمت إضافته عبر كشف مساعدة');
          if (status === 'added') added++; else linked++;
          if (status === 'added' || status === 'updated') benPayloads.push({ ...target });
          state.pickerTempSet.add(row.nationalId);
        });
        persistAll();
        if (benPayloads.length) batchUpsertToCloud('beneficiaries', benPayloads, 'national_id');
        renderPickerTable();
        renderBeneficiaries();
        renderDashboard();
        document.getElementById('pickerImportStatus').textContent = `تم ربط ${linked} موجود مسبقاً وإضافة ${added} جديد للقاعدة.`;
        if (checked.conflict) showToast(registrationConflictMessage(checked.conflict), false);
        else showToast(`تم جلب ${linked} و إضافة ${added} اسم جديد`);
      }

      // ---------- Beneficiary Profile ----------
      function viewBeneficiaryProfile(id) {
        const normalizeId = value => toEnDigits(value).trim();
        const b = visibleRegistrantRows().find(row => selfRegPickerKey(row) === id);
        if (!b) { showToast('سجل المستفيد غير موجود أو تم حذفه', false); return; }
        const nationalId = normalizeId(b.nationalId);
        state.viewingProfileId = id;
        document.getElementById('profOpenDbCardBtn').textContent = 'عرض الأسرة';
        const dob = formatIsoDate(b.dob);
        document.getElementById('profName').textContent = b.fullName || '-';
        document.getElementById('profId').textContent = `رقم الهوية: ${toEnDigits(b.nationalId)}`;
        document.getElementById('profPhone').textContent = toEnDigits(b.phone || '-');
        document.getElementById('profDob').textContent = dob || '-';
        document.getElementById('profAge').textContent = toEnDigits(calculateAge(dob || toEnDigits(b.dob)));
        document.getElementById('profFamilyCount').textContent = toEnDigits(b.familyCount || b.family_size || '-');
        const notes = b.notes?.trim() || '';
        document.getElementById('profNotesBox').classList.toggle('hidden', !notes);
        document.getElementById('profNotes').textContent = toEnDigits(notes);

        const managerId = b.managerId || getActiveManagerId();
        const inWorkspace = row => (row.managerId || 'main') === managerId;
        const newestFirst = (a, b) => formatIsoDate(b.date).localeCompare(formatIsoDate(a.date));
        const aids = state.aidRecords.filter(row =>
          inWorkspace(row) && normalizeId(row.nationalId) === nationalId
        ).sort(newestFirst);
        const workshops = state.workshops.filter(row =>
          inWorkspace(row) && Array.isArray(row.attendeeIds) && row.attendeeIds.some(value => normalizeId(value) === nationalId)
        ).sort(newestFirst);

        document.getElementById('profAidHistoryRows').innerHTML = aids.length ? aids.map(row => {
          const aidName = String(row.aidName || '').trim();
          const description = String(row.description || '').trim();
          const amount = String(row.amount ?? '').trim();
          return `<tr>
            <td class="px-2 py-1.5 text-xs num-en whitespace-nowrap">${escapeHtml(formatIsoDate(row.date) || '—')}</td>
            <td class="px-2 py-1.5 text-xs">${escapeHtml(row.type || '—')}</td>
            <td class="px-2 py-1.5 text-xs">
              ${escapeHtml(aidName || description || '—')}
              ${aidName && description && aidName !== description ? `<span class="block text-slate-500">${escapeHtml(description)}</span>` : ''}
            </td>
            <td class="px-2 py-1.5 text-xs"><bdi class="num-en">${escapeHtml(amount || '—')}</bdi></td>
          </tr>`;
        }).join('') : '<tr><td colspan="4" class="p-2 text-center text-xs text-slate-500">لا توجد مساعدات مستلمة لهذا المستفيد.</td></tr>';

        document.getElementById('profTrainingHistoryRows').innerHTML = workshops.length ? workshops.map(row => `<tr>
          <td class="px-2 py-1.5 text-xs num-en whitespace-nowrap">${escapeHtml(formatIsoDate(row.date) || '—')}</td>
          <td class="px-2 py-1.5 text-xs">${escapeHtml(row.title || '—')}</td>
          <td class="px-2 py-1.5 text-xs">${escapeHtml(row.trainer || '—')}</td>
          <td class="px-2 py-1.5 text-xs">${escapeHtml(row.location || '—')}</td>
        </tr>`).join('') : '<tr><td colspan="4" class="p-2 text-center text-xs text-slate-500">لا توجد تدريبات أو ورش عمل مسجلة لهذا المستفيد.</td></tr>';
        openModal('profileModal');
      }

      function canApproveRegistrantUpdate(row) {
        return canManageCitizenRequests() && (isSuperAdmin() || (row.managerId || 'main') === getActiveManagerId());
      }

      function registrantUpdateChanges(beneficiary) {
        const local = registrantDbFields(beneficiary);
        const changes = {};
        const versions = Object.values(beneficiary.pendingDbUpdate || {}).sort((a, b) =>
          registrantVersionTime(a.updatedAt) - registrantVersionTime(b.updatedAt));
        for (const { fields } of versions) {
          for (const [key, value] of Object.entries(fields)) {
            if (!(Object.hasOwn(registrantFields, key) || Object.hasOwn(registrantFamilyFields, key))) continue;
            const current = registrantFieldValue(local, key);
            if (registrantValueKey(current) !== registrantValueKey(value)) changes[key] = { current, value };
          }
        }
        return changes;
      }

      function renderRegistrantFamilyModal(beneficiary) {
        const fields = registrantDbFields(beneficiary);
        const family = Object.fromEntries(Object.entries(fields).filter(([key]) => Object.hasOwn(registrantFamilyFields, key)));
        renderFamilyModal({ ...beneficiary, ...family }, beneficiary);
      }

      function renderRegistrantDbUpdateReview(beneficiary) {
        const pending = beneficiary.pendingDbUpdate;
        const changes = registrantUpdateChanges(beneficiary);
        const showValue = value => {
          const text = Array.isArray(value) ? value.map(member =>
            [formatFamilyMemberText(member), member?.phone, member?.notes].filter(Boolean).join(' · ')).join('، ') : value;
          return escapeHtml(text === '' || text == null ? '—' : text);
        };
        const review = document.createElement('section');
        review.id = 'registrantDbUpdateReview';
        review.className = 'mb-3 rounded-xl border-2 border-orange-500 bg-white p-3 space-y-3 text-xs';
        review.innerHTML = `
          <h3 class="text-sm font-bold text-orange-700">يوجد تحديث في قاعدة البيانات</h3>
          ${Object.keys(changes).length ? `<dl class="divide-y divide-slate-200">${Object.entries(changes).map(([key, { current, value }]) => `
            <div class="py-2 break-words">
              <dt class="font-bold text-slate-900">${registrantFields[key] || registrantFamilyFields[key]}</dt>
              <dd class="text-slate-700">الحالي: ${showValue(current)}</dd>
              <dd class="font-semibold text-orange-700">من قاعدة البيانات: ${showValue(value)}</dd>
            </div>`).join('')}</dl>` : '<p class="text-slate-700">يوجد إصدار أحدث وتطابق حقوله البيانات الحالية.</p>'}
          <div class="flex flex-wrap gap-2">
            <button type="button" data-db-review="approve" class="app-btn border border-emerald-600 text-emerald-700">الموافقة وتحديث البيانات</button>
            <button type="button" data-db-review="ignore" class="app-btn border border-slate-300 text-slate-700">تجاهل / إبقاء الحالي</button>
          </div>`;
        review.querySelector('[data-db-review="approve"]').addEventListener('click', () => {
          if (!state.beneficiaries.includes(beneficiary) || !canApproveRegistrantUpdate(beneficiary)) return;
          if (beneficiary.pendingDbUpdate !== pending || registrantValueKey(changes) !== registrantValueKey(registrantUpdateChanges(beneficiary))) {
            renderRegistrantFamilyModal(beneficiary);
            return;
          }
          const family = { ...beneficiary.citizenFamily };
          for (const [key, { value }] of Object.entries(changes)) {
            if (Object.hasOwn(registrantFamilyFields, key)) family[key] = structuredClone(value);
            else beneficiary[key] = value;
          }
          if (Object.keys(family).length) beneficiary.citizenFamily = family;
          const reviewed = { ...beneficiary.reviewedDbVersions };
          for (const [source, { updatedAt, key }] of Object.entries(pending)) reviewed[source] = { updatedAt, key };
          beneficiary.reviewedDbVersions = reviewed;
          beneficiary.updatedAt = new Date(Math.max(Date.now(), ...Object.values(pending).map(version => registrantVersionTime(version.updatedAt)))).toISOString();
          beneficiary.updatedBy = state.currentUser.id;
          beneficiary.updatedByName = state.currentUser.fullName;
          delete beneficiary.pendingDbUpdate;
          delete beneficiary.isNewlyAdded;
          persistAll();
          if (!cloudStateBaseline) void syncRecordToCloud('beneficiaries', beneficiary, 'national_id');
          refreshAllViews();
          renderRegistrantFamilyModal(beneficiary);
          showToast('تمت الموافقة وتحديث بيانات المسجل وأسرته');
        });
        review.querySelector('[data-db-review="ignore"]').addEventListener('click', () => {
          review.remove();
          showToast('تم إبقاء البيانات الحالية والتحديث بانتظار الموافقة');
        });
        return review;
      }

      async function openBeneficiaryDbCard() {
        const id = state.viewingProfileId;
        const beneficiary = visibleRegistrantRows().find(row => selfRegPickerKey(row) === id);
        if (!beneficiary) return;
        const nationalId = toEnDigits(beneficiary.nationalId).trim();
        const managerId = beneficiary.managerId || getActiveManagerId();
        const findRegistration = rows => rows.filter(row =>
          toEnDigits(row.nationalId).trim() === nationalId && (row.managerId || 'main') === managerId
        ).sort(newestDbRegistrationFirst)[0];

        let registration = findRegistration(state.selfRegistrations);
        if (!registration && cloudClient && navigator.onLine) {
          const button = document.getElementById('profOpenDbCardBtn');
          button.disabled = true;
          try {
            const query = cloudClient.from('self_registrations').select('*').eq('national_id', nationalId);
            const { data, error } = await (managerId === 'main'
              ? query.or('manager_id.eq.main,manager_id.is.null')
              : query.eq('manager_id', managerId));
            if (state.viewingProfileId !== id) return;
            if (error) throw error;
            registration = findRegistration([...state.selfRegistrations, ...(data || []).map(row => fromCloudRow('self_registrations', row))]);
            if (registration && !state.selfRegistrations.some(row => String(row.id) === String(registration.id))) {
              state.selfRegistrations.push(registration);
              const baseline = cloudStateBaseline?.self_registrations;
              if (baseline && !baseline.some(row => String(row.id) === String(registration.id))) {
                baseline.push(structuredClone(registration));
              }
            }
          } catch (error) {
            if (!beneficiary.pendingDbUpdate && !beneficiary.citizenFamily) {
              if (state.viewingProfileId === id) showToast('تعذر جلب بطاقة الأسرة', false);
              return;
            }
          } finally {
            button.disabled = false;
          }
        }
        if (state.viewingProfileId !== id || !state.beneficiaries.includes(beneficiary)) return;
        if (registration && stageRegistrantDbUpdate(beneficiary, registration, 'self_registrations')) {
          void saveStateToIndexedDB();
          renderBeneficiaries();
        }
        if (beneficiary.pendingDbUpdate || beneficiary.citizenFamily) {
          closeModal('profileModal');
          renderRegistrantFamilyModal(beneficiary);
          return;
        }
        if (!registration) { showToast('لم تُعثر على بطاقة أسرة لهذا المستفيد', false); return; }
        closeModal('profileModal');
        openSelfRegEditModal(registration.id, { readOnly: true });
      }

      // ---------- Excel / CSV Parsing & Export ----------
      function splitDelimitedLine(line, delimiter) {
        const result = []; let current = '', inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') { if (inQuotes && line[i + 1] === '"') { current += '"'; i++; } else inQuotes = !inQuotes; }
          else if (ch === delimiter && !inQuotes) { result.push(current.trim()); current = ''; }
          else current += ch;
        }
        result.push(current.trim()); return result;
      }

      function readSpreadsheetFileToRows(file) {
        return new Promise((resolve, reject) => {
          const name = file.name.toLowerCase();
          if ((name.endsWith('.xlsx') || name.endsWith('.xls')) && typeof window.XLSX !== 'undefined') {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('فشل قراءة الملف'));
            reader.onload = (evt) => {
              try {
                const wb = window.XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
                resolve(window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }));
              } catch (err) { reject(err); }
            };
            reader.readAsArrayBuffer(file);
          } else {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('فشل قراءة الملف'));
            reader.onload = (evt) => {
              const lines = String(evt.target.result).split(/\r?\n/).filter(l => l.trim().length > 0);
              resolve(lines.map(l => l.includes('\t') ? splitDelimitedLine(l, '\t') : l.includes(',') ? splitDelimitedLine(l, ',') : l.includes(';') ? splitDelimitedLine(l, ';') : l.trim().split(/\s{2,}/)));
            };
            reader.readAsText(file);
          }
        });
      }

      const IMPORT_FIELD_DEFS = [
        { key: 'nationalId', label: 'رقم الهوية *', aliases: ['رقم الهويه', 'الهويه', 'هويه', 'الرقم الوطني', 'رقم وطني', 'national id', 'nationalid', 'id', 'ssn'] },
        { key: 'fullName', label: 'الاسم الكامل', aliases: ['الاسم الكامل', 'الاسم الرباعي', 'اسم المستفيد', 'الاسم', 'اسم', 'full name', 'fullname', 'name'] },
        { key: 'phone', label: 'رقم الهاتف / الجوال', aliases: ['رقم الهاتف', 'الهاتف', 'رقم الجوال', 'الجوال', 'موبايل', 'تلفون', 'تليفون', 'هاتف', 'جوال', 'phone', 'mobile', 'tel'] },
        { key: 'dob', label: 'تاريخ الميلاد', aliases: ['تاريخ الميلاد', 'الميلاد', 'تاريخ الولاده', 'تولد', 'dob', 'birth', 'birthdate'] },
        { key: 'maritalStatus', label: 'الحالة الاجتماعية', aliases: ['الحاله الاجتماعيه', 'الوضع الاجتماعي', 'اجتماعيه', 'marital'] },
        { key: 'familyCount', label: 'عدد أفراد الأسرة', aliases: ['عدد افراد الاسره', 'افراد الاسره', 'عدد الافراد', 'حجم الاسره', 'الاسره', 'الافراد', 'family', 'members'] },
        { key: 'education', label: 'المستوى التعليمي', aliases: ['المستوى التعليمي', 'التعليم', 'المؤهل', 'الشهاده', 'التخصص', 'education'] },
        { key: 'address', label: 'العنوان / السكن', aliases: ['العنوان بالتفصيل', 'العنوان', 'مكان السكن', 'السكن', 'المنطقه', 'الحي', 'عنوان', 'address'] },
        { key: 'healthStatus', label: 'الوضع الصحي', aliases: ['الوضع الصحي', 'الحاله الصحيه', 'الصحه', 'المرض', 'صحي', 'health'] },
        { key: 'notes', label: 'ملاحظات', aliases: ['ملاحظات', 'ملاحظه', 'notes', 'note'] },
        { key: 'customAidDesc', label: 'تفاصيل المساعدة (اختياري)', aliases: ['تفاصيل المساعده', 'وصف المساعده', 'نوع المساعده', 'المساعده', 'aid'] }
      ];

      function normalizeHeaderStr(str) {
        return toEnDigits(str || '')
          .replace(/[\u064B-\u065F\u0670]/g, '')
          .replace(/[أإآ]/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/ى/g, 'ي')
          .trim()
          .toLowerCase();
      }

      function colIdxToLetter(idx) {
        let s = '', n = idx + 1;
        while (n > 0) {
          const r = (n - 1) % 26;
          s = String.fromCharCode(65 + r) + s;
          n = Math.floor((n - 1) / 26);
        }
        return s;
      }

      function autoDetectColumnMapping(rawRows) {
        if (!Array.isArray(rawRows) || rawRows.length === 0) return null;
        const firstRow = rawRows[0].map(c => String(c ?? '').trim());
        const normHeaders = firstRow.map(normalizeHeaderStr);
        const allAliases = IMPORT_FIELD_DEFS.flatMap(f => f.aliases);
        const looksLikeHeader = normHeaders.some(nh => nh && allAliases.some(al => nh === al || nh.includes(al)));

        const dataRows = looksLikeHeader ? rawRows.slice(1) : rawRows;
        const cleanDataRows = dataRows.filter(cols => Array.isArray(cols) && cols.some(c => String(c ?? '').trim() !== ''));
        const maxCols = Math.max(firstRow.length, ...cleanDataRows.map(r => r.length), 0);
        const headers = Array.from({ length: maxCols }, (_, i) => (looksLikeHeader && firstRow[i]) ? firstRow[i] : `عمود ${colIdxToLetter(i)}`);

        const mapping = {};
        const usedCols = new Set();
        if (looksLikeHeader) {
          IMPORT_FIELD_DEFS.forEach(def => {
            let bestCol = -1, bestScore = 0;
            normHeaders.forEach((nh, cIdx) => {
              if (!nh || usedCols.has(cIdx)) return;
              def.aliases.forEach(al => {
                if (nh === al && 100 + al.length > bestScore) { bestScore = 100 + al.length; bestCol = cIdx; }
                else if (nh.includes(al) && 50 + al.length > bestScore) { bestScore = 50 + al.length; bestCol = cIdx; }
              });
            });
            mapping[def.key] = bestCol;
            if (bestCol >= 0) usedCols.add(bestCol);
          });
        } else {
          IMPORT_FIELD_DEFS.forEach((def, idx) => { mapping[def.key] = idx < maxCols ? idx : -1; });
        }
        return { headers, dataRows: cleanDataRows, mapping };
      }

      function buildParsedRowsFromMapping(ctx) {
        const { dataRows, mapping } = ctx;
        const parsed = [];
        dataRows.forEach(cols => {
          const getVal = (key) => {
            const cIdx = mapping[key];
            return (cIdx >= 0 && cIdx < cols.length) ? String(cols[cIdx] ?? '').trim() : '';
          };
          const rawId = toEnDigits(getVal('nationalId')).replace(/[^\d]/g, '');
          if (!rawId || rawId.length < 5) return;
          const famStr = toEnDigits(getVal('familyCount')).trim();
          const famNum = famStr ? parseInt(famStr, 10) : null;
          if (ctx.filterNewOnly) {
            if (state.beneficiaries.some(b => b.nationalId === rawId) || state.needyFamilies.some(n => n.nationalId === rawId)) return;
          }
          parsed.push({
            nationalId: rawId,
            fullName: getVal('fullName'),
            phone: toEnDigits(getVal('phone')),
            dob: toEnDigits(getVal('dob')),
            maritalStatus: getVal('maritalStatus'),
            familyCount: (famNum && famNum > 0) ? famNum : null,
            education: getVal('education'),
            address: getVal('address'),
            healthStatus: getVal('healthStatus'),
            notes: getVal('notes'),
            customAidDesc: getVal('customAidDesc'),
            isExisting: state.beneficiaries.some(b => b.nationalId === rawId)
          });
        });
        return parsed;
      }

      function renderExcelMappingPreview() {
        const ctx = state.excelMappingContext;
        if (!ctx) return;
        const parsed = buildParsedRowsFromMapping(ctx);
        document.getElementById('mapTotalRowsCount').textContent = toEnDigits(String(parsed.length));
        const previewFields = IMPORT_FIELD_DEFS.filter(f => ctx.mapping[f.key] >= 0);
        const headEl = document.getElementById('excelMappingPreviewHead');
        const bodyEl = document.getElementById('excelMappingPreviewBody');
        if (previewFields.length === 0) {
          headEl.innerHTML = '';
          bodyEl.innerHTML = '<tr><td class="p-3 text-center text-slate-400">يرجى مطابقة عمود واحد على الأقل لعرض المعاينة.</td></tr>';
          return;
        }
        headEl.innerHTML = '<tr>' + previewFields.map(f => `<th class="p-2 whitespace-nowrap">${escapeHtml(f.label)}</th>`).join('') + '</tr>';
        if (parsed.length === 0) {
          bodyEl.innerHTML = `<tr><td colspan="${previewFields.length}" class="p-3 text-center text-slate-400">لا توجد صفوف صالحة تحتوي على رقم هوية مطابق.</td></tr>`;
          return;
        }
        bodyEl.innerHTML = parsed.slice(0, 3).map(row => '<tr>' + previewFields.map(f => {
          const val = row[f.key];
          return `<td class="p-2 whitespace-nowrap ${f.key === 'nationalId' || f.key === 'phone' || f.key === 'dob' || f.key === 'familyCount' ? 'num-en' : ''}">${escapeHtml(val === null || val === undefined || val === '' ? '' : String(val))}</td>`;
        }).join('') + '</tr>').join('');
      }

      function openExcelMappingModal(rawRows, target) {
        const detected = autoDetectColumnMapping(rawRows);
        if (!detected || detected.dataRows.length === 0) {
          showToast('الملف فارغ أو لا يحتوي على صفوف بيانات صالحة', false);
          return;
        }
        const filterNewOnly = (target === 'picker' && state.pickerTarget === 'needy');
        state.excelMappingContext = { ...detected, target, filterNewOnly };
        const tbody = document.getElementById('excelMappingTableBody');
        tbody.innerHTML = IMPORT_FIELD_DEFS.map(def => {
          const selectedIdx = detected.mapping[def.key];
          const optionsHtml = ['<option value="-1">-- تجاهل / غير موجود --</option>', ...detected.headers.map((h, i) => `<option value="${i}" ${i === selectedIdx ? 'selected' : ''}>${escapeHtml(h)} (عمود ${colIdxToLetter(i)})</option>`)].join('');
          return `
            <tr class="hover:bg-slate-50">
              <td class="p-2.5 font-bold text-slate-800">${escapeHtml(def.label)}</td>
              <td class="p-2.5"><select data-map-field="${escapeHtml(def.key)}" class="app-input text-xs">${optionsHtml}</select></td>
            </tr>`;
        }).join('');
        renderExcelMappingPreview();
        openModal('excelMappingModal');
      }

      function rowsArrayToParsedBeneficiaries(rawRows) {
        const parsed = [];
        rawRows.forEach((cols, idx) => {
          if (!Array.isArray(cols) || cols.length === 0) return;
          const first = toEnDigits(cols[0] ?? '').trim();
          if (idx === 0 && (first.includes('هوية') || first.includes('الرقم') || first.toLowerCase().includes('id'))) return;
          const nationalId = first.replace(/[^\d]/g, '');
          if (!nationalId || nationalId.length < 5) return;
          parsed.push({
            nationalId, fullName: String(cols[1] ?? '').trim(), phone: toEnDigits(cols[2] ?? '').trim(),
            dob: toEnDigits(cols[3] ?? '').trim(), maritalStatus: String(cols[4] ?? '').trim(),
            familyCount: parseInt(toEnDigits(cols[5] ?? ''), 10) || null, education: String(cols[6] ?? '').trim(),
            address: String(cols[7] ?? '').trim(), healthStatus: String(cols[8] ?? '').trim(), notes: String(cols[9] ?? '').trim(),
            customAidDesc: String(cols[10] ?? '').trim(), isExisting: Boolean(registrantInWorkspace(nationalId))
          });
        });
        return parsed;
      }

      function upsertBeneficiaryFromRow(row) {
        const managerId = row.managerId || getActiveManagerId();
        let target = registrantInWorkspace(row.nationalId, managerId);
        let status = 'unchanged';
        if (target) {
          let changed = false;
          if (row.fullName && !target.fullName) { target.fullName = row.fullName; changed = true; }
          if (row.phone && target.phone !== row.phone) { target.phone = row.phone; changed = true; }
          if (row.dob && !target.dob) { target.dob = row.dob; changed = true; }
          if (row.maritalStatus && !target.maritalStatus) { target.maritalStatus = row.maritalStatus; changed = true; }
          if (row.familyCount && row.familyCount > 0 && !target.familyCount) { target.familyCount = row.familyCount; changed = true; }
          if (row.education && !target.education) { target.education = row.education; changed = true; }
          if (row.address && !target.address) { target.address = row.address; changed = true; }
          if (row.healthStatus && !target.healthStatus) { target.healthStatus = row.healthStatus; changed = true; }
          if (row.notes && !target.notes) { target.notes = row.notes; changed = true; }
          if (changed) target.updatedAt = nowDateTimeEn();
          status = changed ? 'updated' : 'existing';
        } else {
          target = {
            nationalId: row.nationalId,
            managerId,
            fullName: row.fullName || '',
            phone: row.phone || '',
            dob: row.dob || '',
            maritalStatus: row.maritalStatus || '',
            familyCount: (row.familyCount && row.familyCount > 0) ? row.familyCount : '',
            education: row.education || '',
            address: row.address || '',
            healthStatus: row.healthStatus || '',
            notes: row.notes || '',
            isNewlyAdded: true,
            registrationPending: true,
            createdAt: nowDateTimeEn(),
            updatedAt: nowDateTimeEn()
          };
          state.beneficiaries.push(target);
          status = 'added';
        }
        return { target, status };
      }

      function setImportMode(mode) {
        state.bulkImportMode = mode;
        const tabAid = document.getElementById('importTabAid'), tabBen = document.getElementById('importTabBen'), box = document.getElementById('bulkAidConfigBox');
        if (mode === 'aid_sheet') { tabAid.className = 'app-btn-sm flex-1 btn-active-emerald'; tabBen.className = 'app-btn-sm flex-1 border border-transparent text-slate-600'; box.classList.remove('hidden'); }
        else { tabBen.className = 'app-btn-sm flex-1 btn-active-emerald'; tabAid.className = 'app-btn-sm flex-1 border border-transparent text-slate-600'; box.classList.add('hidden'); }
        parseBulkInput();
      }

      function renderBulkPreview(rows) {
        state.parsedBulkRows = rows;
        const previewSec = document.getElementById('bulkPreviewSection'), confirmBtn = document.getElementById('bulkConfirmBtn');
        if (!rows.length) { previewSec.classList.add('hidden'); confirmBtn.disabled = true; return; }
        previewSec.classList.remove('hidden'); confirmBtn.disabled = false;
        document.getElementById('bulkStatsBadge').textContent = `تم تمييز ${rows.length} صف`;
        document.getElementById('bulkPreviewTableBody').innerHTML = rows.slice(0, 15).map(r => `
          <tr class="hover:bg-slate-50">
            <td class="p-2 font-extrabold num-en">${escapeHtml(r.nationalId)}</td>
            <td class="p-2 font-semibold text-slate-800">${escapeHtml(r.fullName || '-')}</td>
            <td class="p-2 num-en">${escapeHtml(r.phone || '-')}</td>
            <td class="p-2 num-en">${escapeHtml(readFamilyCount(r) ?? '-')}</td>
            <td class="p-2">${escapeHtml(r.healthStatus || '-')}</td>
            <td class="p-2">${r.isExisting ? '<span class="bg-sky-100 text-sky-800 px-2 py-0.5 rounded font-bold">موجود (تحديث)</span>' : '<span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">جديد (إضافة)</span>'}</td>
          </tr>`).join('');
      }

      function parseBulkInput() {
        const text = document.getElementById('bulkPasteTextarea').value.trim();
        if (!text) { renderBulkPreview([]); return; }
        const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
        renderBulkPreview(rowsArrayToParsedBeneficiaries(lines.map(l => l.includes('\t') ? splitDelimitedLine(l, '\t') : l.includes(',') ? splitDelimitedLine(l, ',') : l.includes(';') ? splitDelimitedLine(l, ';') : l.trim().split(/\s{2,}/))));
      }

      async function executeBulkImport() {
        if (!state.parsedBulkRows.length) return;
        const generation = authGeneration;
        const rows = state.parsedBulkRows;
        const confirmButton = document.getElementById('bulkConfirmBtn');
        if (confirmButton.disabled) return;
        confirmButton.disabled = true;
        let checked;
        try {
          checked = await filterRegistrantImport(rows.map(row => ({ ...row, managerId: getActiveManagerId() })));
        } catch {
          if (generation === authGeneration) showToast('تعذر فحص تكرار أرقام الهوية', false);
          return;
        } finally {
          if (generation === authGeneration && state.parsedBulkRows === rows) confirmButton.disabled = false;
        }
        if (generation !== authGeneration || state.parsedBulkRows !== rows) return;
        if (!checked.accepted.length) { showToast(registrationConflictMessage(checked.conflict), false); return; }
        let addedBen = 0, updatedBen = 0, addedAid = 0;
        const benPayloads = [];
        const aidPayloads = [];
        const aidType = document.getElementById('bulkAidType').value || '', defaultDesc = document.getElementById('bulkAidDesc').value.trim(), aidDate = document.getElementById('bulkAidDate').value || '', aidStaff = document.getElementById('bulkAidStaff').value.trim();
        checked.accepted.forEach((row, i) => {
          const { target, status } = upsertBeneficiaryFromRow(row);
          if (status === 'added') addedBen++; if (status === 'updated') updatedBen++;
          if (status === 'added' || status === 'updated') benPayloads.push({ ...target });
          if (state.bulkImportMode === 'aid_sheet') {
            const aidObj = { id: `AID-BULK-${Date.now()}-${i}`, nationalId: target.nationalId, beneficiaryName: target.fullName, beneficiaryPhone: toEnDigits(target.phone || ''), type: aidType, date: aidDate, description: row.customAidDesc || defaultDesc, amount: '', staff: aidStaff, notes: row.notes || '' };
            state.aidRecords.push(aidObj);
            aidPayloads.push({ id: aidObj.id, national_id: aidObj.nationalId, beneficiary_name: aidObj.beneficiaryName, type: aidObj.type, date: aidObj.date, aid_name: '', template_id: '', description: aidObj.description, amount: aidObj.amount, staff: aidObj.staff, donor_id: '', notes: aidObj.notes, sheet_imgs: [] });
            addedAid++;
          }
        });
        persistAll(); closeModal('bulkImportModal'); renderBeneficiaries(); renderAidView(); renderDashboard(); runAdvancedReport();
        if (checked.conflict) showToast(registrationConflictMessage(checked.conflict), false);
        else showToast(`تم الاستيراد: إضافة ${addedBen}، تحديث ${updatedBen}، وتسجيل ${addedAid} مساعدة.`);
        switchTab(state.bulkImportMode === 'aid_sheet' ? 'aid' : 'beneficiaries');
        if (benPayloads.length) batchUpsertToCloud('beneficiaries', benPayloads, 'national_id');
        if (aidPayloads.length) batchUpsertToCloud('aid_records', aidPayloads, 'id');
      }

      function triggerDownload(blob, filename) {
        const url = URL.createObjectURL(blob), link = document.createElement('a');
        link.href = url; link.download = filename; document.body.appendChild(link); link.click(); document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      function downloadCsv(headers, rows, filename) {
        const csvCell = (val) => `"${toEnDigits(val ?? '').replace(/"/g, '""')}"`;
        const lines = [headers.map(csvCell).join(','), ...rows.map(r => r.map(csvCell).join(','))];
        triggerDownload(new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), filename.endsWith('.csv') ? filename : `${filename}.csv`);
      }

      function downloadNativeExcel(headers, rows, filename, sheetName = 'البيانات') {
        const cleanName = filename.replace(/\.(xlsx|xls)$/i, '');
        if (typeof window.XLSX !== 'undefined') {
          const aoa = [headers, ...rows.map(r => r.map(v => toEnDigits(v ?? '')))];
          const ws = window.XLSX.utils.aoa_to_sheet(aoa);
          ws['!cols'] = headers.map((h, i) => ({ wch: Math.min(40, Math.max(String(h).length + 4, ...rows.map(r => String(r[i] ?? '').length + 2), 12)) }));
          const wb = window.XLSX.utils.book_new();
          wb.Workbook = { Views: [{ RTL: true }] };
          window.XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
          window.XLSX.writeFile(wb, `${cleanName}.xlsx`);
        } else {
          downloadCsv(headers, rows, cleanName);
        }
      }

      function exportBeneficiariesList(list, filename) {
        if (!list.length) { showToast('لا توجد بيانات مستفيدين!', false); return; }
        downloadNativeExcel(BENEFICIARY_HEADERS, list.map(beneficiaryToRow), filename, 'سجل المستفيدين');
        showToast('تم تصدير كشف المستفيدين بصيغة Excel (.xlsx)');
      }

      function exportFilteredReport(asCsv = false) {
        if (!state.filteredReportResults.length) { showToast('لا توجد نتائج لتصديرها!', false); return; }
        const headers = [...BENEFICIARY_HEADERS, 'إجمالي المساعدات', 'برامج التدريب'];
        const rows = state.filteredReportResults.map(b => [...beneficiaryToRow(b), state.aidRecords.filter(a => a.nationalId === b.nationalId).length, state.workshops.filter(w => Array.isArray(w.attendeeIds) && w.attendeeIds.includes(b.nationalId)).length]);
        const name = `تقرير_المستفيدين_المفلتر_${todayISO()}`;
        if (asCsv) downloadCsv(headers, rows, name);
        else downloadNativeExcel(headers, rows, name, 'التقرير المفلتر');
        showToast(`تم تصدير التقرير المفلتر إلى ${asCsv ? 'CSV' : 'Excel (.xlsx)'} بنجاح`);
      }

      // ---------- Reports ----------
      function setReportViewMode(mode) {
        const showTable = mode === 'table' && getResponsiveViewMode() === 'table';
        state.reportViewMode = showTable ? 'table' : 'report';
        const repBtn = document.getElementById('repModeReportBtn');
        const tblBtn = document.getElementById('repModeTableBtn');
        const cardsList = document.getElementById('repInteractiveCardsList');
        const tblContainer = document.getElementById('repTableModeContainer');
        tblBtn.setAttribute('aria-pressed', String(showTable));
        repBtn.setAttribute('aria-pressed', String(!showTable));
        tblBtn.className = showTable ? 'app-btn-sm btn-active-indigo' : 'app-btn-sm border border-transparent text-slate-600';
        repBtn.className = !showTable ? 'app-btn-sm btn-active-indigo' : 'app-btn-sm border border-transparent text-slate-600';
        tblContainer.classList.toggle('hidden', !showTable);
        cardsList.classList.toggle('hidden', showTable);
      }

      function highlightReportCard(cardKey) {
        state.activeReportCard = cardKey;
        document.querySelectorAll('.rep-kpi-card').forEach(btn => {
          const isMatch = btn.dataset.repCard === cardKey;
          btn.setAttribute('aria-pressed', String(isMatch));
        });
      }

      function runAdvancedReport(keepPage = false) {
        if (state.currentTab !== 'records' || state.recordsSection !== 'reports') return;
        if (!keepPage) state.repCurrentPage = 1;
        const dateFrom = document.getElementById('repDateFrom').value, dateTo = document.getElementById('repDateTo').value;
        const serviceFilter = document.getElementById('repFilterService').value;
        const donorFilter = (document.getElementById('repDonorFilter') && document.getElementById('repDonorFilter').value) || 'all';
        const minFam = parseInt(document.getElementById('repFamilyMin').value, 10), maxFam = parseInt(document.getElementById('repFamilyMax').value, 10);
        const customQuery = normAr(document.getElementById('repCustomQuery').value || '');
        const isDateInRange = (d) => (!d ? false : (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo));

        const contextMatches = state.beneficiaries.filter(b => {
          const fCount = Number(b.familyCount) || 0;
          if (!isNaN(minFam) && fCount < minFam) return false;
          if (!isNaN(maxFam) && fCount > maxFam) return false;
          if (customQuery) {
            const match = normAr(b.healthStatus).includes(customQuery) || normAr(b.education).includes(customQuery) ||
              normAr(b.maritalStatus).includes(customQuery) || normAr(b.fullName).includes(customQuery) || normAr(b.address).includes(customQuery) || normAr(b.notes).includes(customQuery);
            if (!match) return false;
          }
          return true;
        });

        document.getElementById('repCardTotal').textContent = String(contextMatches.length);
        document.getElementById('repCardMembersSub').textContent = `${contextMatches.reduce((s, b) => s + (Number(b.familyCount) || 0), 0)} فرد ضمن الأسر`;
        document.getElementById('repCardAided').textContent = String(contextMatches.filter(b => state.aidRecords.some(a => a.nationalId === b.nationalId && isDateInRange(a.date))).length);
        document.getElementById('repCardTrained').textContent = String(contextMatches.filter(b => state.workshops.some(w => Array.isArray(w.attendeeIds) && w.attendeeIds.includes(b.nationalId) && isDateInRange(w.date))).length);
        document.getElementById('repCardHealth').textContent = String(contextMatches.filter(b => b.healthStatus && b.healthStatus !== 'سليم').length);
        document.getElementById('repCardUnserved').textContent = String(contextMatches.filter(b => !state.aidRecords.some(a => a.nationalId === b.nationalId) && !state.workshops.some(w => Array.isArray(w.attendeeIds) && w.attendeeIds.includes(b.nationalId))).length);

        const results = contextMatches.filter(b => {
          const userAids = state.aidRecords.filter(a => a.nationalId === b.nationalId && (donorFilter === 'all' || a.donorId === donorFilter));
          const userWs = state.workshops.filter(w => Array.isArray(w.attendeeIds) && w.attendeeIds.includes(b.nationalId) && (donorFilter === 'all' || w.donorId === donorFilter));
          const aidsInRange = userAids.filter(a => isDateInRange(a.date));
          const wsInRange = userWs.filter(w => isDateInRange(w.date));
          if (donorFilter !== 'all' && aidsInRange.length === 0 && wsInRange.length === 0) return false;
          if (state.activeReportCard === 'health' && (!b.healthStatus || b.healthStatus === 'سليم')) return false;
          if (serviceFilter === 'never_helped') return userAids.length === 0 && userWs.length === 0;
          if (serviceFilter === 'aid_any') return aidsInRange.length > 0;
          if (serviceFilter === 'aid_cash') return aidsInRange.some(a => a.type === 'مادية');
          if (serviceFilter === 'aid_inkind') return aidsInRange.some(a => a.type === 'عينية');
          if (serviceFilter === 'trained') return wsInRange.length > 0;
          if (dateFrom || dateTo) return aidsInRange.length > 0 || wsInRange.length > 0;
          return true;
        });

        state.filteredReportResults = results;
        renderReportViews(results);
      }

      function renderReportViews(list) {
        const reportCardsEl = document.getElementById('repInteractiveCardsList'), tbody = document.getElementById('reportTableBody'), thead = document.getElementById('reportTableHead');
        const countBadge = document.getElementById('repResultsCountBadge');
        if (countBadge) {
          const cnt = state.activeReportCard === 'addons_aid' ? state.aidTemplates.length : state.activeReportCard === 'addons_trainers' ? state.trainers.length : list.length;
          countBadge.textContent = `(${toEnDigits(String(cnt))} نتيجة)`;
        }
        const pagBar = document.getElementById('repPaginationBar');
        thead.innerHTML = '<tr><th class="p-3 w-10 text-center">#</th><th class="p-3">رقم الهوية</th><th class="p-3">الاسم الكامل</th><th class="p-3">الهاتف</th><th class="p-3">أفراد الأسرة</th><th class="p-3">التعليم</th><th class="p-3">الوضع الصحي</th><th class="p-3">إجمالي المساعدات</th><th class="p-3">برامج التدريب</th></tr>';
        if (list.length === 0) {
          reportCardsEl.innerHTML = '<div class="md:col-span-2 p-8 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200">لا توجد نتائج مطابقة.</div>';
          tbody.innerHTML = '<tr><td colspan="9" class="p-8 text-center text-slate-400 text-xs">لا يوجد مستفيدون يطابقون هذه الفلاتر المحددة.</td></tr>';
          if (pagBar) pagBar.classList.add('hidden');
          return;
        }

        const PAGE_SIZE = 10;
        const totalCount = list.length;
        const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
        if (state.repCurrentPage > totalPages) state.repCurrentPage = totalPages;
        if (state.repCurrentPage < 1) state.repCurrentPage = 1;
        const startIdx = (state.repCurrentPage - 1) * PAGE_SIZE;
        const pageList = list.slice(startIdx, startIdx + PAGE_SIZE);

        tbody.innerHTML = pageList.map((b, idx) => {
          const userAids = state.aidRecords.filter(a => a.nationalId === b.nationalId).length;
          const userWs = state.workshops.filter(w => Array.isArray(w.attendeeIds) && w.attendeeIds.includes(b.nationalId)).length;
          const badge = (!b.healthStatus || b.healthStatus === 'سليم') ? 'bg-slate-100 text-slate-600' : 'bg-rose-100 text-rose-700';
          return `
            <tr class="hover:bg-slate-50 transition text-xs">
              <td class="p-3 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
              <td class="p-3"><span class="font-extrabold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200 text-xs num-en">${escapeHtml(b.nationalId)}</span></td>
              <td class="p-3 font-bold text-slate-900"><button type="button" data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(b))}" class="text-indigo-700 hover:underline text-right">${escapeHtml(b.fullName)}</button></td>
              <td class="p-3 text-slate-600 num-en">${escapeHtml(b.phone || '-')}</td>
              <td class="p-3 font-semibold text-slate-700"><span class="num-en">${escapeHtml(b.familyCount || '-')}</span></td>
              <td class="p-3 text-slate-600">${escapeHtml(b.education || '-')}</td>
              <td class="p-3"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badge}">${escapeHtml(b.healthStatus || 'سليم')}</span></td>
              <td class="p-3 font-bold text-sky-700"><span class="num-en">${userAids}</span> مساعدة</td>
              <td class="p-3 font-bold text-amber-700"><span class="num-en">${userWs}</span> تدريب</td>
            </tr>`;
        }).join('');

        reportCardsEl.innerHTML = pageList.map(b => {
          const aidCount = state.aidRecords.filter(a => a.nationalId === b.nationalId).length;
          const trainingCount = state.workshops.filter(w => Array.isArray(w.attendeeIds) && w.attendeeIds.includes(b.nationalId)).length;
          const actions = [];
          if (state.role === 'admin') actions.push({ type: 'delete', label: 'حذف', action: 'delete-ben', id: selfRegPickerKey(b) });
          return `
            <article data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(b))}" class="report-beneficiary-card cursor-pointer bg-white rounded-2xl border border-slate-200 border-t-4 border-t-indigo-500 shadow-sm">
              <div class="report-card-heading">
                <div>
                  <h4><button type="button" class="report-profile-button hover:underline">${escapeHtml(b.fullName)}</button></h4>
                  <div class="text-xs text-slate-600">رقم الهوية <bdi class="num-en">${escapeHtml(b.nationalId)}</bdi></div>
                </div>
                ${actions.length ? renderThreeDotsBtn(actions) : ''}
              </div>
              <dl class="report-card-facts">
                <div><dt>الهاتف</dt><dd><bdi class="num-en">${escapeHtml(b.phone || '—')}</bdi></dd></div>
                <div><dt>أفراد الأسرة</dt><dd><bdi class="num-en">${escapeHtml(b.familyCount ?? '—')}</bdi></dd></div>
                <div><dt>التعليم</dt><dd>${escapeHtml(b.education || '—')}</dd></div>
                <div><dt>الوضع الصحي</dt><dd>${escapeHtml(b.healthStatus || 'سليم')}</dd></div>
              </dl>
              <dl class="report-card-services bg-slate-50 rounded-xl">
                <div><dt>المساعدات</dt><dd class="num-en text-sky-700">${aidCount}</dd></div>
                <div><dt>برامج التدريب</dt><dd class="num-en text-amber-700">${trainingCount}</dd></div>
              </dl>
            </article>`;
        }).join('');

        if (pagBar) {
          pagBar.classList.remove('hidden');
          const fromN = startIdx + 1, toN = startIdx + pageList.length;
          document.getElementById('repPaginationInfo').innerHTML = `عرض <span class="num-en">${fromN}-${toN}</span> من <span class="num-en">${totalCount}</span>`;
          document.getElementById('repPageStatus').innerHTML = `صفحة <span class="num-en">${state.repCurrentPage}</span> من <span class="num-en">${totalPages}</span>`;
          document.getElementById('repPrevPageBtn').disabled = state.repCurrentPage <= 1;
          document.getElementById('repNextPageBtn').disabled = state.repCurrentPage >= totalPages;
        }
      }

      // ---------- Backup & Restore ----------
      function omitBackupCredentials(key, value) {
        return /^(?:password|password_?hash|usesDefaultPassword|localOnly)$/i.test(key) ? undefined : value;
      }

      function parseBackup(text) {
        const template = document.createElement('template');
        return JSON.parse(text, (key, value) => {
          if (['__proto__', 'constructor', 'prototype', 'isNewlyAdded', 'pendingDbUpdate', 'reviewedDbVersions', 'registrationPending'].includes(key)) return undefined;
          value = omitBackupCredentials(key, value);
          if (typeof value !== 'string' || !value.includes('<')) return value;
          template.innerHTML = value;
          template.content.querySelectorAll('script, style, template, noscript, iframe, object, embed, svg, math')
            .forEach(node => node.remove());
          return template.content.textContent;
        });
      }

      function exportBackup() {
        if (!state.currentUser || state.role !== 'admin') return;
        const backup = { fileType: 'tamkeen_full_backup', exportedAt: new Date().toISOString(), version: '5.0', beneficiaries: state.beneficiaries, aidRecords: state.aidRecords, workshops: state.workshops, aidTemplates: state.aidTemplates, trainers: state.trainers, needyFamilies: state.needyFamilies, donors: state.donors, customLookups: state.customLookups, pendingRequests: state.pendingRequests, auditLogs: state.auditLogs, usersList: state.usersList };
        triggerDownload(new Blob([JSON.stringify(backup, omitBackupCredentials, 2)], { type: 'application/json;charset=utf-8' }), `النسخة_الاحتياطية_الأساسية_${todayISO()}.json`);
        showToast('تم تنزيل النسخة الاحتياطية الأساسية بنجاح');
      }

      function importBackup(e) {
        const file = e.target.files[0]; if (!file) return;
        if (!state.currentUser || state.role !== 'admin') return;
        const generation = authGeneration;
        const reader = new FileReader();
        reader.onload = (evt) => {
          try {
            if (generation !== authGeneration) return;
            const imported = parseBackup(evt.target.result);
            if (!Array.isArray(imported?.beneficiaries)) { showToast('تنسيق ملف النسخة الاحتياطية غير صالح', false); return; }
            const removesLookupItems = Object.keys(DEFAULT_LOOKUPS).some(key => {
              const incoming = imported.customLookups?.[key];
              const current = state.customLookups[key];
              return Array.isArray(incoming) && Array.isArray(current) && current.some(item => !incoming.includes(item));
            });
            const merge = async () => {
              if (generation !== authGeneration || state.role !== 'admin') return;
              try {
                const candidates = imported.beneficiaries.filter(item => item && /^\d{5,18}$/.test(toEnDigits(item.nationalId).trim()))
                  .map(item => ({ ...item, nationalId: toEnDigits(item.nationalId).trim(),
                    managerId: isSuperAdmin() ? item.managerId || 'main' : getActiveManagerId() }));
                const { accepted, conflict } = await filterRegistrantImport(candidates);
                if (generation !== authGeneration) return;
                let added = 0, updated = 0;
                const benMap = new Map(state.beneficiaries.map(b => [selfRegPickerKey(b), b]));
                accepted.forEach(item => {
                  const key = selfRegPickerKey(item);
                  item.familyCount = readFamilyCount(item);
                  if (benMap.has(key)) { Object.assign(benMap.get(key), item); updated++; }
                  else {
                    item.isNewlyAdded = true;
                    item.registrationPending = true;
                    item.createdAt ||= nowDateTimeEn();
                    state.beneficiaries.push(item);
                    benMap.set(key, item);
                    void syncRecordToCloud('beneficiaries', item, 'national_id');
                    added++;
                  }
                });
                if (Array.isArray(imported.aidRecords)) { const s = new Set(state.aidRecords.map(a => a.id)); imported.aidRecords.forEach(a => { if (a.id && !s.has(a.id)) { state.aidRecords.push(a); s.add(a.id); } }); }
                if (Array.isArray(imported.workshops)) { const s = new Set(state.workshops.map(w => w.id)); imported.workshops.forEach(w => { if (w.id && !s.has(w.id)) { state.workshops.push(w); s.add(w.id); } }); }
                if (Array.isArray(imported.aidTemplates)) { const s = new Set(state.aidTemplates.map(t => t.id)); imported.aidTemplates.forEach(t => { if (t.id && !s.has(t.id)) { state.aidTemplates.push(t); s.add(t.id); } }); }
                if (Array.isArray(imported.trainers)) { const s = new Set(state.trainers.map(t => t.id)); imported.trainers.forEach(t => { if (t.id && !s.has(t.id)) { state.trainers.push(t); s.add(t.id); } }); }
                if (Array.isArray(imported.needyFamilies)) { const s = new Set(state.needyFamilies.map(n => n.nationalId)); imported.needyFamilies.forEach(n => { if (n.nationalId && !s.has(n.nationalId)) { state.needyFamilies.push(n); s.add(n.nationalId); } }); }
                if (Array.isArray(imported.donors)) { const s = new Set(state.donors.map(d => d.id)); imported.donors.forEach(d => { if (d.id && !s.has(d.id)) { state.donors.push(d); s.add(d.id); } }); }
                if (Array.isArray(imported.pendingRequests)) { const s = new Set(state.pendingRequests.map(r => r.id)); imported.pendingRequests.forEach(r => { if (r.id && !s.has(r.id)) { state.pendingRequests.push(r); s.add(r.id); } }); }
                if (Array.isArray(imported.auditLogs)) { const s = new Set(state.auditLogs.map(l => l.id)); imported.auditLogs.forEach(l => { if (l.id && !s.has(l.id)) { state.auditLogs.push(l); s.add(l.id); } }); }
                if (imported.customLookups && typeof imported.customLookups === 'object') { Object.keys(DEFAULT_LOOKUPS).forEach(k => { if (Array.isArray(imported.customLookups[k])) state.customLookups[k] = imported.customLookups[k]; }); if (typeof imported.customLookups.welcomeMessage === 'string') state.customLookups.welcomeMessage = imported.customLookups.welcomeMessage; syncAllDynamicDropdowns(); }
                persistAll(); refreshAllViews();
                if (conflict) showToast(registrationConflictMessage(conflict), false);
                else showToast(`تم الدمج بنجاح: إضافة ${added} وتحديث ${updated} مستفيد.`);
              } catch (error) { showToast('حدث خطأ أثناء دمج النسخة الاحتياطية', false); }
            };
            if (removesLookupItems) {
              openConfirmModal('تحذير: تأكيد الحذف', 'ستحلّ القوائم المستوردة محل بعض القوائم الحالية وقد تُحذف منها بنود. هل تريد المتابعة؟', merge);
            } else merge();
          } catch (err) { showToast('حدث خطأ أثناء قراءة الملف', false); }
          finally { e.target.value = ''; }
        };
        reader.readAsText(file);
      }

      function printModalCard(modalId, docTitle) {
        const modalEl = document.getElementById(modalId);
        if (!modalEl) return;
        const bodyClone = modalEl.querySelector('.overflow-y-auto').cloneNode(true);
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

      // ---------- Needy Families ----------
      function setNeedyViewMode(mode, render = true) {
        state.needyViewMode = mode;
        const tblBtn = document.getElementById('needyViewTableBtn'), crdBtn = document.getElementById('needyViewCardsBtn');
        if (mode === 'table') { tblBtn.className = 'app-btn-sm btn-active-rose'; crdBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        else { crdBtn.className = 'app-btn-sm btn-active-rose'; tblBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        if (render) renderNeedyView();
      }

      function renderNeedyView() {
        if (state.currentTab !== 'needy') return;
        const search = normAr(document.getElementById('needySearchInput').value || '');
        const diffFilter = document.getElementById('needyDifficultyFilter').value;

        const items = state.needyFamilies
          .map(n => {
            const b = state.beneficiaries.find(x => x.nationalId === n.nationalId);
            return b ? { ...n, b } : null;
          })
          .filter(item => {
            if (!item) return false;
            const b = item.b;
            const matchSearch = !search ||
              normAr(b.nationalId).includes(search) ||
              normAr(b.fullName).includes(search) ||
              (b.phone && normAr(b.phone).includes(search)) ||
              (b.address && normAr(b.address).includes(search)) ||
              (b.healthStatus && normAr(b.healthStatus).includes(search));
            if (!matchSearch) return false;
            if (diffFilter !== 'all' && item.difficultyLevel !== diffFilter) return false;
            return true;
          }).sort((a, b) => (b.addedDate || '').localeCompare(a.addedDate || ''));

        const tblWrap = document.getElementById('needyTableWrapper'), tbody = document.getElementById('needyTableBody');
        const cards = document.getElementById('needyCardsContainer'), noMsg = document.getElementById('noNeedyMsg');
        if (items.length === 0) {
          tbody.innerHTML = ''; cards.innerHTML = '';
          tblWrap.classList.add('hidden'); cards.classList.add('hidden');
          noMsg.classList.remove('hidden');
          updateNeedySelectionUI();
          return;
        }
        noMsg.classList.add('hidden');

        const diffOptions = (state.customLookups && state.customLookups.difficulty && state.customLookups.difficulty.length) ? state.customLookups.difficulty : ['شديدة الصعوبة', 'متوسطة الصعوبة', 'بسيطة / متابعة'];
        if (state.needyViewMode === 'table') {
          tblWrap.classList.remove('hidden'); cards.classList.add('hidden');
          tbody.innerHTML = items.map(({ nationalId, difficultyLevel, b }, idx) => {
            const actions = [];
            if (state.role === 'admin') actions.push({ type: 'delete', label: 'إزالة من القائمة', action: 'delete-needy', id: nationalId });
            return `
              <tr class="hover:bg-slate-50 transition text-xs ${state.selectedNeedyIds.has(b.nationalId) ? 'bg-rose-50/50' : ''}">
                <td class="p-3.5 text-center text-slate-500 font-bold num-en">${idx + 1}</td>
                <td class="p-3 text-center"><input type="checkbox" data-action="select-needy" data-id="${escapeHtml(b.nationalId)}" ${state.selectedNeedyIds.has(b.nationalId) ? 'checked' : ''} class="rounded text-rose-600 focus:ring-rose-500"></td>
                <td class="p-3.5"><span class="font-extrabold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200 num-en">${escapeHtml(b.nationalId)}</span></td>
                <td class="p-3.5 font-bold text-slate-900"><button type="button" data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(b))}" class="text-rose-700 hover:underline text-right">${escapeHtml(b.fullName)}</button></td>
                <td class="p-3.5 text-slate-600 num-en">${escapeHtml(b.phone || '-')}</td>
                <td class="p-3.5 font-bold text-slate-700"><span class="num-en">${escapeHtml(readFamilyCount(b) ?? '-')}</span> أفراد</td>
                <td class="p-3.5 text-slate-600">${escapeHtml(b.healthStatus || 'سليم')} (${escapeHtml(b.maritalStatus || '-')})</td>
                <td class="p-3.5 text-slate-500">${escapeHtml(b.address || '-')}</td>
                <td class="p-2.5">
                  <select data-needy-diff-id="${escapeHtml(nationalId)}" aria-label="درجة الصعوبة" class="app-input text-xs py-1 px-2 min-h-[34px] w-36">
                    <option value="">-- غير محدد --</option>
                    ${diffOptions.map(opt => `<option value="${escapeHtml(opt)}" ${opt === difficultyLevel ? 'selected' : ''}>${escapeHtml(opt)}</option>`).join('')}
                  </select>
                </td>
                <td class="p-3.5 text-center">${actions.length ? renderThreeDotsBtn(actions) : ''}</td>
              </tr>`;
          }).join('');
        } else {
          tblWrap.classList.add('hidden'); cards.classList.remove('hidden');
          cards.innerHTML = items.map(({ nationalId, difficultyLevel, b }) => {
            const actions = [];
            if (state.role === 'admin') actions.push({ type: 'delete', label: 'إزالة من القائمة', action: 'delete-needy', id: nationalId });
            return `
              <div data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(b))}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-rose-500 shadow-sm p-4 flex flex-col justify-between space-y-2.5 text-xs">
                <div>
                  <div class="flex items-start justify-between gap-2 mb-2">
                    <div class="flex items-center gap-2">
                      <input type="checkbox" data-action="select-needy" data-id="${escapeHtml(b.nationalId)}" ${state.selectedNeedyIds.has(b.nationalId) ? 'checked' : ''} class="rounded text-rose-600 focus:ring-rose-500 mt-0.5">
                      <h4 class="text-slate-900 text-sm">${escapeHtml(b.fullName)} <span class="text-xs text-slate-600 num-en">(${escapeHtml(b.nationalId)})</span></h4>
                    </div>
                    ${actions.length ? renderThreeDotsBtn(actions) : ''}
                  </div>
                  <div class="text-xs text-slate-700 space-y-1 mt-1">
                    <div><span class="text-slate-400">الهاتف:</span> <span class="num-en">${escapeHtml(b.phone || '-')}</span> · <span class="text-slate-400">الأسرة:</span> <span class="num-en">${escapeHtml(readFamilyCount(b) ?? '-')}</span> · <span>${escapeHtml(b.healthStatus || 'سليم')}</span></div>
                    <div class="truncate"><span class="text-slate-400">الصعوبة:</span> <span>${escapeHtml(difficultyLevel || '-')}</span> · <span class="text-slate-400">العنوان:</span> <span>${escapeHtml(b.address || '-')}</span></div>
                  </div>
                </div>
              </div>`;
          }).join('');
        }
        updateNeedySelectionUI();
      }

      // ---------- Addons (Aid Templates & Trainers) ----------
      function setAddonsSubTab(sub, lookupCat = null) {
        state.addonsSubTab = sub;
        const aidBtn = document.getElementById('addonsSubAidBtn'), trnBtn = document.getElementById('addonsSubTrainersBtn');
        const aidSec = document.getElementById('addonsAidSection'), trnSec = document.getElementById('addonsTrainersSection'), lkpSec = document.getElementById('addonsLookupsSection');
        const typeFilter = document.getElementById('addonsTypeFilter'), lkpFilter = document.getElementById('addonsLookupCatFilter');
        if (!aidBtn || !trnBtn || !aidSec || !trnSec || !lkpSec || !typeFilter || !lkpFilter) return;

        aidBtn.className = 'flex-1 px-3 py-2 text-xs font-bold text-right bg-white hover:bg-indigo-50 text-indigo-800 transition';
        trnBtn.className = 'flex-1 px-3 py-2 text-xs font-bold text-right bg-white hover:bg-amber-50 text-amber-800 transition';
        document.querySelectorAll('.addons-lkp-tab').forEach(btn => {
          btn.classList.remove('btn-active-teal', 'bg-teal-600', 'text-white');
          btn.classList.add('bg-white');
        });
        aidSec.classList.add('hidden'); trnSec.classList.add('hidden'); lkpSec.classList.add('hidden');
        typeFilter.classList.add('hidden'); lkpFilter.classList.add('hidden');

        if (sub === 'aid') {
          aidBtn.className = 'flex-1 px-3 py-2 text-xs font-bold text-right border border-indigo-500 text-indigo-700 transition';
          aidSec.classList.remove('hidden'); typeFilter.classList.remove('hidden');
        } else if (sub === 'trainers') {
          trnBtn.className = 'flex-1 px-3 py-2 text-xs font-bold text-right border border-amber-500 text-amber-700 transition';
          trnSec.classList.remove('hidden');
        } else {
          if (lookupCat) lkpFilter.value = lookupCat;
          const activeCat = lkpFilter.value !== 'all' ? lkpFilter.value : 'health';
          lkpFilter.value = activeCat;
          const activeBtn = document.querySelector(`.addons-lkp-tab[data-addons-lkp="${activeCat}"]`);
          if (activeBtn) {
            activeBtn.classList.remove('bg-white');
            activeBtn.classList.add('btn-active-teal');
          }
          lkpSec.classList.remove('hidden');
        }
        renderAddons();
      }

      function renderAddons() {
        if (state.currentTab !== 'addons' && state.currentTab !== 'sync') return;
        const wmInp = document.getElementById('addonsWelcomeMessageInput');
        if (wmInp && document.activeElement !== wmInp) {
          wmInp.value = (state.customLookups && state.customLookups.welcomeMessage !== undefined) ? state.customLookups.welcomeMessage : WELCOME_CONFIG.message;
        }
        const searchEl = document.getElementById('addonsSearchInput');
        const typeFilterEl = document.getElementById('addonsTypeFilter');
        if (!searchEl || !typeFilterEl) return;
        const search = normAr(searchEl?.value || '');
        const typeFilter = typeFilterEl?.value || 'all';

        const tpls = state.aidTemplates.filter(t => {
          const match = !search || normAr(t.name).includes(search) || normAr(t.notes).includes(search) || normAr(t.amount).includes(search);
          if (!match) return false;
          if (typeFilter !== 'all' && t.type !== typeFilter) return false;
          return true;
        });
        const tplBody = document.getElementById('addonsAidTableBody'), noTpl = document.getElementById('noAddonsAidMsg');
        if (tplBody && noTpl) {
          if (tpls.length === 0) { tplBody.innerHTML = ''; noTpl.classList.remove('hidden'); }
          else {
            noTpl.classList.add('hidden');
            tplBody.innerHTML = tpls.map(t => {
              const badge = t.type === 'مادية' ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800';
              const actions = [{ type: 'edit', label: 'تعديل', action: 'edit-tpl', id: t.id }];
              if (state.role === 'admin') actions.push({ type: 'delete', label: 'حذف', action: 'delete-tpl', id: t.id });
              return `
              <tr class="hover:bg-slate-50 transition text-xs">
                <td class="p-3.5 text-slate-500 font-bold num-en whitespace-nowrap">${escapeHtml(t.date || '-')}</td>
                <td class="p-3.5 font-bold text-slate-900">${escapeHtml(t.name)}</td>
                <td class="p-3.5"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badge}">${escapeHtml(t.type)}</span></td>
                <td class="p-3.5 text-slate-700 font-semibold num-en">${escapeHtml(t.amount || '-')}</td>
                <td class="p-3.5 text-slate-500">${escapeHtml(t.notes || '-')}</td>
                <td class="p-3.5 text-center">${renderThreeDotsBtn(actions)}</td>
              </tr>`;
            }).join('');
          }
        }

        const trns = state.trainers.filter(tr => !search || normAr(tr.name).includes(search) || normAr(tr.specialty).includes(search) || normAr(tr.phone).includes(search) || normAr(tr.notes).includes(search));
        const trnBody = document.getElementById('addonsTrainersTableBody'), noTrn = document.getElementById('noAddonsTrainersMsg');
        if (trnBody && noTrn) {
          if (trns.length === 0) { trnBody.innerHTML = ''; noTrn.classList.remove('hidden'); }
          else {
            noTrn.classList.add('hidden');
            trnBody.innerHTML = trns.map(tr => {
              const actions = [{ type: 'edit', label: 'تعديل', action: 'edit-trn', id: tr.id }];
              if (state.role === 'admin') actions.push({ type: 'delete', label: 'حذف', action: 'delete-trn', id: tr.id });
              return `
              <tr class="hover:bg-slate-50 transition text-xs">
                <td class="p-3.5 font-bold text-slate-900">${escapeHtml(tr.name)}</td>
                <td class="p-3.5 text-amber-800 font-semibold">${escapeHtml(tr.specialty || '-')}</td>
                <td class="p-3.5 text-slate-600 num-en">${escapeHtml(tr.phone || '-')}</td>
                <td class="p-3.5 text-slate-500">${escapeHtml(tr.notes || '-')}</td>
                <td class="p-3.5 text-center">${renderThreeDotsBtn(actions)}</td>
              </tr>`;
            }).join('');
          }
        }

        const lkpCat = document.getElementById('addonsLookupCatFilter')?.value || 'all';
        const lkpRows = [];
        Object.keys(LOOKUP_CAT_LABELS).forEach(cat => {
          if (lkpCat !== 'all' && lkpCat !== cat) return;
          (state.customLookups[cat] || []).forEach((val, idx) => {
            if (!search || normAr(val).includes(search) || normAr(LOOKUP_CAT_LABELS[cat]).includes(search)) {
              lkpRows.push({ cat, label: LOOKUP_CAT_LABELS[cat], val, idx });
            }
          });
        });
        const lkpBody = document.getElementById('addonsLookupsTableBody'), noLkp = document.getElementById('noAddonsLookupsMsg');
        if (lkpBody && noLkp) {
          if (lkpRows.length === 0) { lkpBody.innerHTML = ''; noLkp.classList.remove('hidden'); }
          else {
            noLkp.classList.add('hidden');
            lkpBody.innerHTML = lkpRows.map(r => {
              const idToken = `${r.cat}::${r.idx}`;
              const actions = [{ type: 'edit', label: 'تعديل', action: 'edit-lkp', id: idToken }];
              if (state.role === 'admin') actions.push({ type: 'delete', label: 'حذف', action: 'delete-lkp', id: idToken });
              return `<tr class="hover:bg-slate-50 transition text-xs"><td class="p-3.5"><span class="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 font-bold text-[11px]">${escapeHtml(r.label)}</span></td><td class="p-3.5 font-bold text-slate-900">${escapeHtml(r.val)}</td><td class="p-3.5 text-center">${renderThreeDotsBtn(actions)}</td></tr>`;
            }).join('');
          }
        }
      }

      function openLookupItemModal(token = null, presetCat = null) {
        document.getElementById('lookupItemForm').reset();
        if (!token) {
          document.getElementById('lookupModalTitle').textContent = 'إضافة بند جديد للقوائم';
          document.getElementById('lkpEditIndex').value = '-1';
          document.getElementById('lkpOrigCat').value = '';
          const catFilter = presetCat || document.getElementById('addonsLookupCatFilter')?.value || 'all';
          if (catFilter && catFilter !== 'all') document.getElementById('lkpCategory').value = catFilter;
        } else {
          const [cat, idxStr] = token.split('::');
          const idx = parseInt(idxStr, 10);
          const val = (state.customLookups[cat] || [])[idx];
          if (val === undefined) return;
          document.getElementById('lookupModalTitle').textContent = 'تعديل بند القائمة';
          document.getElementById('lkpEditIndex').value = String(idx);
          document.getElementById('lkpOrigCat').value = cat;
          document.getElementById('lkpCategory').value = cat;
          document.getElementById('lkpValue').value = val;
        }
        openModal('lookupItemModal');
      }

      function learnLookupValue(category, val) {
        const clean = (val || '').trim();
        if (!clean) return;
        if (!state.customLookups || typeof state.customLookups !== 'object') state.customLookups = {};
        if (!Array.isArray(state.customLookups[category])) state.customLookups[category] = [];
        if (!state.customLookups[category].some(x => x.trim().toLowerCase() === clean.toLowerCase())) {
          state.customLookups[category].push(clean);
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
      function syncAddonsQuickInputs() {
        const lk = state.customLookups || DEFAULT_LOOKUPS;
        fillDatalist(
          'aidTemplatesDatalist',
          getWorkspaceUniqueValues(state.aidTemplates, t => t.name),
          getWorkspaceUniqueValues(state.aidRecords, a => a.aidName || a.description)
        );
        fillDatalist(
          'wsTrainersDatalist',
          getWorkspaceUniqueValues(state.trainers, tr => tr.name),
          getWorkspaceUniqueValues(state.workshops, w => w.trainer)
        );
        fillDatalist(
          'wsLocationsDatalist',
          DEFAULT_LOOKUPS.location,
          lk.location,
          getWorkspaceUniqueValues(state.workshops, w => w.location)
        );
        fillDatalist(
          'healthDatalist',
          DEFAULT_LOOKUPS.health,
          lk.health,
          getWorkspaceUniqueValues(state.beneficiaries, b => b.healthStatus)
        );
        fillDatalist(
          'maritalDatalist',
          DEFAULT_LOOKUPS.marital,
          lk.marital,
          getWorkspaceUniqueValues(state.beneficiaries, b => b.maritalStatus)
        );
        fillDatalist(
          'difficultyDatalist',
          DEFAULT_LOOKUPS.difficulty,
          lk.difficulty,
          getWorkspaceUniqueValues(state.needyFamilies, n => n.difficultyLevel)
        );
        syncAllDynamicDropdowns();
      }

      function resolveOrAddDonor(inputVal) {
        const clean = (inputVal || '').trim();
        if (!clean) return '';
        const existing = state.donors.find(d => d.id === clean || (d.name || '').trim().toLowerCase() === clean.toLowerCase());
        if (existing) return existing.id;
        const newDonor = { id: 'DNR-' + Date.now() + '-' + Math.floor(Math.random() * 100), name: clean, type: 'متبرع', phone: '', address: '', notes: '' };
        state.donors.push(newDonor);
        syncDonorDropdowns();
        renderDonorsView();
        return newDonor.id;
      }

      function syncDonorDropdowns() {
        const donorsList = [...state.donors].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
        const dl = document.getElementById('donorsDatalist');
        if (dl) {
          dl.innerHTML = donorsList.map(d => `<option value="${escapeHtml(d.name)}"></option>`).join('');
        }
        const repEl = document.getElementById('repDonorFilter');
        if (repEl) {
          const prevRep = repEl.value || 'all';
          repEl.innerHTML = '<option value="all">جميع المانحين</option>' +
            donorsList.map(d => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join('');
          repEl.value = (prevRep === 'all' || donorsList.some(d => d.id === prevRep)) ? prevRep : 'all';
        }
        const typeFilterEl = document.getElementById('donorTypeFilter');
        if (typeFilterEl) {
          const prevTf = typeFilterEl.value || 'all';
          const types = Array.from(new Set(state.donors.map(d => (d.type || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ar'));
          typeFilterEl.innerHTML = '<option value="all">جميع أنواع المانحين</option>' +
            types.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
          typeFilterEl.value = (prevTf === 'all' || types.includes(prevTf)) ? prevTf : 'all';
        }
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

      function openAidTemplateModal(editId = null) {
        document.getElementById('aidTemplateForm').reset();
        if (!editId) {
          document.getElementById('aidTemplateModalTitle').textContent = 'إضافة تصنيف مساعدة';
          document.getElementById('tplEditId').value = 'new';
          document.getElementById('tplDate').value = todayISO();
        } else {
          const t = state.aidTemplates.find(x => x.id === editId); if (!t) return;
          document.getElementById('aidTemplateModalTitle').textContent = 'تعديل تصنيف المساعدة';
          document.getElementById('tplEditId').value = t.id;
          document.getElementById('tplName').value = t.name;
          document.getElementById('tplDate').value = t.date || todayISO();
          document.getElementById('tplType').value = t.type;
          document.getElementById('tplAmount').value = t.amount || '';
          document.getElementById('tplNotes').value = t.notes || '';
        }
        openModal('aidTemplateModal');
      }

      function openTrainerModal(editId = null) {
        document.getElementById('trainerForm').reset();
        if (!editId) {
          document.getElementById('trainerModalTitle').textContent = 'إضافة مدرب جديد';
          document.getElementById('trnEditId').value = 'new';
        } else {
          const tr = state.trainers.find(x => x.id === editId); if (!tr) return;
          document.getElementById('trainerModalTitle').textContent = 'تعديل بيانات المدرب';
          document.getElementById('trnEditId').value = tr.id;
          document.getElementById('trnName').value = tr.name;
          document.getElementById('trnSpecialty').value = tr.specialty || '';
          document.getElementById('trnPhone').value = tr.phone || '';
          document.getElementById('trnNotes').value = tr.notes || '';
        }
        openModal('trainerModal');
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
          const benPageBtn = e.target.closest('[data-ben-page]');
          if (benPageBtn && !benPageBtn.disabled) {
            state.benCurrentPage = parseInt(benPageBtn.dataset.benPage, 10);
            renderBeneficiaries();
            document.getElementById('beneficiariesTableWrapper')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            return;
          }

          const citizenBellToggle = e.target.closest('#citizenBellBtn');
          if (citizenBellToggle && (canManageCitizenRequests() || state.currentUser?.role === 'employee')) {
            const menu = document.getElementById('citizenBellMenu');
            const willShow = menu.classList.contains('hidden');
            closeAllHeaderMenus('citizenBellMenu');
            if (willShow) clearBellView();
            menu.classList.toggle('hidden', !willShow);
            citizenBellToggle.setAttribute('aria-expanded', String(willShow));
            if (willShow) {
              void loadCitizenNotifications();
              void syncFromCloud(['pending_requests']);
            }
            return;
          }
          const citizenRequest = e.target.closest('[data-citizen-request]');
          if (citizenRequest && canManageCitizenRequests()) {
            closeAllHeaderMenus();
            openSelfRegEditModal(citizenRequest.dataset.citizenRequest);
            return;
          }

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

          const repCard = e.target.closest('[data-rep-card]');
          if (repCard) {
            const key = repCard.dataset.repCard;
            highlightReportCard(key);
            if (key !== 'addons_aid' && key !== 'addons_trainers') {
              document.getElementById('repFilterService').value = key === 'health' ? 'all' : key;
            }
            runAdvancedReport();
            return;
          }

          const pickerRow = e.target.closest('[data-picker-row]');
          if (pickerRow && !e.target.closest('[data-picker-id]')) {
            const nid = pickerRow.dataset.pickerRow;
            const cb = pickerRow.querySelector('[data-picker-id]');
            const willSelect = !state.pickerTempSet.has(nid);
            if (willSelect) state.pickerTempSet.add(nid);
            else state.pickerTempSet.delete(nid);
            if (cb) cb.checked = willSelect;
            pickerRow.classList.toggle('bg-emerald-50/40', willSelect);
            updatePickerCountBadges();
            return;
          }
          if (e.target.closest('input, select, option, textarea')) return;
          const actionEl = e.target.closest('[data-action]');
          if (!actionEl) return;
          closeGlobalActionMenu();
          const action = actionEl.dataset.action, id = actionEl.dataset.id;
          if (action === 'open-bulk-import') {
            if (state.role !== 'admin') { showToast('عذراً: استيراد إكسل متاح للمدير فقط', false); return; }
            setImportMode(actionEl.dataset.mode === 'beneficiaries' ? 'beneficiary_sheet' : 'aid_sheet');
            document.getElementById('bulkPasteTextarea').value = '';
            document.getElementById('bulkPreviewSection').classList.add('hidden');
            document.getElementById('bulkConfirmBtn').disabled = true;
            openModal('bulkImportModal');
          } else if (action === 'open-aid-modal') openAidModal();
          else if (action === 'open-workshop-modal') openWorkshopModal();
          else if (action === 'selfreg-read') openSelfRegEditModal(id, { readOnly: true });
          else if (action === 'selfreg-edit') openSelfRegEditModal(id);
          else if (action === 'selfreg-delete') {
            if (state.role !== 'admin') return;
            const matchesId = row => String(row.id) === id;
            const request = state.selfRegistrations.find(matchesId);
            if (!request) return;
            const label = request.fullName || request.nationalId || id;
            openConfirmModal('تحذير: تأكيد الحذف', `هل تريد حذف طلب «${label}» نهائياً؟`, async () => {
              if (state.role !== 'admin' || !state.selfRegistrations.some(matchesId)) return;
              if (!await deleteRecordFromCloud('self_registrations', 'id', id)) {
                showToast('تعذر جدولة حذف الطلب. يرجى المحاولة مرة أخرى.', false);
                return;
              }
              if (!state.selfRegistrations.some(matchesId)) return;
              state.selfRegistrations = state.selfRegistrations.filter(row => !matchesId(row));
              recordAuditLog('حذف', 'self_registrations', id, `حذف طلب التسجيل الذاتي: ${label}`);
              renderSelfRegistrationsView();
              updatePendingBadges();
              showToast('تم حذف الطلب من القائمة وجدولة مزامنته');
            });
          }
          else if (action === 'view-profile') viewBeneficiaryProfile(id);
          else if (action === 'delete-ben') requestDeleteBeneficiary(id);
          else if (action === 'view-aid-card') viewAidCard(id);
          else if (action === 'edit-aid') openAidModal(null, id);
          else if (action === 'delete-aid') requestDeleteAid(id);
          else if (action === 'view-ws') viewWorkshopDetails(id);
          if (action === 'view-donor') viewDonorDetails(id);
          if (action === 'edit-donor') openDonorModal(id);
          if (action === 'delete-donor') {
            if (state.role !== 'admin') { showToast('صلاحية الحذف متاحة لمدير النظام فقط!', false); return; }
            const d = state.donors.find(x => x.id === id);
            openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف بيانات المانح "${d ? d.name : ''}" نهائياً؟`, () => {
              state.donors = state.donors.filter(x => x.id !== id);
              deleteRecordFromCloud('donors', 'id', id);
              recordAuditLog('حذف', 'المانحين', id, `حذف سجل المانح: ${d ? d.name : id} - معرف: ${toEnDigits(id)}`);
              persistAll(); syncDonorDropdowns(); renderDonorsView(); showToast('تم حذف المانح');
            });
          }
          else if (action === 'edit-ws') openWorkshopModal(id);
          else if (action === 'delete-ws') requestDeleteWorkshop(id);
          else if (action === 'delete-needy') {
            if (state.role !== 'admin') { showToast('عذراً: الإزالة مسموحة لمدير النظام فقط', false); return; }
            const bNeedy = state.beneficiaries.find(x => x.nationalId === id);
            openConfirmModal('تحذير: تأكيد الحذف', 'هل تريد إزالة هذه الأسرة من قائمة الحالات (سيبقى سجلها محفوظاً في سجل المستفيدين)؟', () => {
              state.needyFamilies = state.needyFamilies.filter(n => n.nationalId !== id);
              deleteRecordFromCloud('needy_families', 'national_id', id);
              recordAuditLog('حذف', 'الحالات', id, `إزالة من قائمة الحالات: ${bNeedy ? bNeedy.fullName : id} - هوية رقم: ${toEnDigits(id)}`);
              persistAll(); renderNeedyView(); showToast('تمت الإزالة من قائمة الحالات');
            });
          } else if (action === 'edit-tpl') openAidTemplateModal(id);
          else if (action === 'delete-tpl') {
            if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
            openConfirmModal('تحذير: تأكيد الحذف', 'هل أنت متأكد من حذف هذا التصنيف؟', () => {
              state.aidTemplates = state.aidTemplates.filter(t => t.id !== id);
              persistAll(); renderAddons(); renderDashboard(); showToast('تم حذف التصنيف');
            });
          } else if (action === 'approve-request') approvePendingRequest(id);
          else if (action === 'edit-my-request') openPendingRequestForEdit(id);
          else if (action === 'delete-my-request') requestDeleteMyPendingRequest(id);
          else if (action === 'reject-request') rejectPendingRequest(id);
          else if (action === 'chg-user-pwd') {
            const u = state.usersList.find(x => x.id === id);
            if (!u) return;
            const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
            document.getElementById('chgPwdUserId').value = u.id;
            document.getElementById('editUserFullName').value = u.fullName || '';
            document.getElementById('editUserUsername').value = u.username || '';
            const roleSel = document.getElementById('editUserRole');
            const superAdm = isSuperAdmin();
            const empOpt = roleSel.querySelector('option[value="employee"]');
            if (empOpt) {
              empOpt.hidden = superAdm;
              empOpt.classList.toggle('hidden', superAdm);
            }
            roleSel.value = (superAdm && u.role === 'employee') ? 'regional_manager' : (u.role || 'employee');
            roleSel.disabled = isMainAdmin || !superAdm;
            document.getElementById('editUserMainAdminNote').classList.toggle('hidden', !isMainAdmin);
            const mgrFields = document.getElementById('editUserManagerFields');
            const isRegMgr = roleSel.value === 'regional_manager';
            if (mgrFields) mgrFields.classList.toggle('hidden', !(isSuperAdmin() && isRegMgr));
            const groupInput = document.getElementById('editUserDuplicateGroup');
            groupInput.value = superAdm && u.role === 'regional_manager' ? u.duplicateGroup || '' : '';
            groupInput.dataset.original = groupInput.value;
            document.getElementById('editUserGroupPassword').value = '';
            document.getElementById('editUserGroupConfirmation').classList.add('hidden');
            if (isRegMgr) {
              const ws = getManagerWorkspace(u.managerId || 'main');
              document.getElementById('editUserRegionName').value = u.regionName || (ws && ws.regionName) || '';
              document.getElementById('editUserMaxStaff').value = toEnDigits(String(u.maxStaff || (ws && ws.maxStaff) || 5));
                          }
            const pwdNewEl = document.getElementById('chgPwdNewInput');
            const pwdConfEl = document.getElementById('chgPwdConfirmInput');
            pwdNewEl.value = '';
            pwdConfEl.value = '';
            pwdNewEl.type = 'password';
            pwdConfEl.type = 'password';
            document.getElementById('editUserErrorMsg').classList.add('hidden');
            openModal('changePasswordModal');
            requestAnimationFrame(() => { pwdNewEl.value = ''; pwdConfEl.value = ''; });
            setTimeout(() => { pwdNewEl.value = ''; pwdConfEl.value = ''; }, 60);
          } else if (action === 'delete-user') {
            if (state.role !== 'admin') return;
            const u = state.usersList.find(x => x.id === id);
            if (!u) return;
            const isSelf = state.currentUser && state.currentUser.id === u.id;
            const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
            if (isSelf || isMainAdmin) { showToast('لا يمكن حذف حساب المدير الرئيسي أو الحساب الحالي', false); return; }
            if (u.duplicateGroup) { showToast('أزل مجموعة منع التكرار من الحساب قبل حذفه', false); return; }
            openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف حساب "${u.fullName}" (${u.username}) نهائياً؟`, () => {
              state.usersList = state.usersList.filter(x => x.id !== id);
              recordAuditLog('حذف', 'المستخدمين', u.id, `حذف حساب المستخدم: ${u.fullName} (${u.username})`);
              persistAll();
              renderUsersView();
              syncCreatorFilterDropdown();
              showToast('تم حذف الحساب بنجاح');
            });
          } else if (action === 'toggle-user-active') {
            const u = state.usersList.find(x => x.id === id);
            if (!u) return;
            u.isActive = !u.isActive;
            syncRecordToCloud('app_users', u, 'id');
            recordAuditLog('إدارة مستخدم', 'المستخدمين', u.id, `${u.isActive ? 'تفعيل' : 'إيقاف'} حساب المستخدم: ${u.fullName}`);
            persistAll();
            renderUsersView();
            showToast(u.isActive ? 'تم تفعيل الحساب' : 'تم إيقاف الحساب');
          }
          else if (action === 'edit-trn') openTrainerModal(id);
          else if (action === 'edit-lkp') openLookupItemModal(id);
          else if (action === 'delete-lkp') {
            if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
            const [cat, idxStr] = id.split('::');
            const idx = parseInt(idxStr, 10);
            const value = state.customLookups[cat]?.[idx];
            if (value === undefined) return;
            openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف «${value}» من القوائم المنسدلة؟`, () => {
              if (state.customLookups[cat]?.[idx] !== value) {
                showToast('تغيّر البند أثناء الانتظار. أعد اختياره.', false);
                return;
              }
              state.customLookups[cat].splice(idx, 1);
              persistAll(); syncAllDynamicDropdowns(); renderAddons(); showToast('تم حذف البند وتحديث القوائم');
            });
          }
          else if (action === 'delete-trn') {
            if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
            openConfirmModal('تحذير: تأكيد الحذف', 'هل أنت متأكد من حذف بيانات هذا المدرب؟', () => {
              state.trainers = state.trainers.filter(tr => tr.id !== id);
              persistAll(); renderAddons(); renderDashboard(); showToast('تم حذف المدرب');
            });
          }
        });

        document.addEventListener('change', (e) => {
          const cb = e.target.closest('[data-action="select-ben"]');
          if (cb) { if (cb.checked) state.selectedBeneficiaryIds.add(cb.dataset.id); else state.selectedBeneficiaryIds.delete(cb.dataset.id); updateSelectionUI(); return; }
          const needyCb = e.target.closest('[data-action="select-needy"]');
          if (needyCb) { if (needyCb.checked) state.selectedNeedyIds.add(needyCb.dataset.id); else state.selectedNeedyIds.delete(needyCb.dataset.id); updateNeedySelectionUI(); return; }
          const pickerCb = e.target.closest('[data-picker-id]');
          if (pickerCb) {
            if (pickerCb.checked) state.pickerTempSet.add(pickerCb.dataset.pickerId);
            else state.pickerTempSet.delete(pickerCb.dataset.pickerId);
            const rowEl = pickerCb.closest('[data-picker-row]');
            if (rowEl) rowEl.classList.toggle('bg-emerald-50/40', pickerCb.checked);
            updatePickerCountBadges();
            return;
          }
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

        document.getElementById('addonsSubAidBtn')?.addEventListener('click', () => setAddonsSubTab('aid'));
        document.getElementById('addonsSubTrainersBtn')?.addEventListener('click', () => setAddonsSubTab('trainers'));
        document.querySelectorAll('[data-addons-lkp]').forEach(btn => {
          btn.addEventListener('click', () => setAddonsSubTab('lookups', btn.dataset.addonsLkp));
        });
        document.querySelectorAll('[data-add-lkp-cat]').forEach(btn => {
          btn.addEventListener('click', () => openLookupItemModal(null, btn.dataset.addLkpCat));
        });
        document.getElementById('addonsLookupCatFilter')?.addEventListener('change', renderAddons);
        document.getElementById('lookupItemForm')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const cat = document.getElementById('lkpCategory').value;
          const val = document.getElementById('lkpValue').value.trim();
          const editIdx = parseInt(document.getElementById('lkpEditIndex').value, 10);
          const origCat = document.getElementById('lkpOrigCat').value;
          if (!val) return;
          const oldVal = state.customLookups[origCat]?.[editIdx];
          const save = () => {
            if (oldVal !== undefined && state.customLookups[origCat]?.[editIdx] !== oldVal) {
              showToast('تغيّر البند أثناء الانتظار. أعد فتحه للتعديل.', false);
              return;
            }
            if (!state.customLookups[cat]) state.customLookups[cat] = [];
            if (oldVal !== undefined) {
              if (origCat === cat) state.customLookups[cat][editIdx] = val;
              else { state.customLookups[origCat].splice(editIdx, 1); state.customLookups[cat].push(val); }
              if (oldVal && oldVal !== val) {
                if (origCat === 'health') state.beneficiaries.forEach(b => { if (b.healthStatus === oldVal) b.healthStatus = val; });
                else if (origCat === 'education') state.beneficiaries.forEach(b => { if (b.education === oldVal) b.education = val; });
                else if (origCat === 'marital') state.beneficiaries.forEach(b => { if (b.maritalStatus === oldVal) b.maritalStatus = val; });
                else if (origCat === 'aidType') {
                  state.aidRecords.forEach(a => { if (a.type === oldVal) a.type = val; });
                  state.aidTemplates.forEach(t => { if (t.type === oldVal) t.type = val; });
                }
                else if (origCat === 'difficulty') state.needyFamilies.forEach(n => { if (n.difficultyLevel === oldVal) n.difficultyLevel = val; });
                else if (origCat === 'location') state.workshops.forEach(w => { if (w.location === oldVal) w.location = val; });
              }
              renderBeneficiaries(); renderAidView(); renderWorkshops(); renderNeedyView(); renderDonorsView(); renderDashboard(); runAdvancedReport();
              showToast('تم تعديل البند وتحديث جميع الشاشات والبطاقات');
            } else {
              if (!state.customLookups[cat].includes(val)) state.customLookups[cat].push(val);
              showToast('تمت إضافة البند الجديد وتحديث القوائم');
            }
            persistAll(); syncAllDynamicDropdowns(); closeModal('lookupItemModal'); setAddonsSubTab('lookups', cat);
          };
          if (oldVal !== undefined && origCat !== cat) {
            openConfirmModal('تحذير: تأكيد الحذف', `سيتم حذف «${oldVal}» من قائمته الحالية ونقله إلى القائمة المحددة. هل تريد المتابعة؟`, save);
          } else save();
        });
        document.getElementById('addonsAddAidBtn')?.addEventListener('click', () => openAidTemplateModal());
        document.getElementById('addonsAddTrainerBtn')?.addEventListener('click', () => openTrainerModal());
        document.getElementById('saveWelcomeMsgAddonBtn')?.addEventListener('click', () => {
          const val = document.getElementById('addonsWelcomeMessageInput').value.trim();
          if (!state.customLookups || typeof state.customLookups !== 'object') state.customLookups = {};
          state.customLookups.welcomeMessage = val || WELCOME_CONFIG.message;
          persistAll();
          showToast('تم حفظ نص رسالة الترحيب بنجاح');
        });
        document.getElementById('previewWelcomeFromAddonsBtn')?.addEventListener('click', () => {
          const val = document.getElementById('addonsWelcomeMessageInput').value.trim();
          if (!state.customLookups || typeof state.customLookups !== 'object') state.customLookups = {};
          if (val) state.customLookups.welcomeMessage = val;
          openWelcomeModal();
        });
        document.getElementById('addonsPrintBtn')?.addEventListener('click', () => {
          const secId = state.addonsSubTab === 'aid' ? 'addonsAidSection' : state.addonsSubTab === 'trainers' ? 'addonsTrainersSection' : 'addonsLookupsSection';
          const secEl = document.getElementById(secId);
          if (!secEl) return;
          const clone = secEl.cloneNode(true);
          clone.querySelectorAll('th:last-child, td:last-child').forEach(el => el.remove());
          const title = state.addonsSubTab === 'aid' ? 'تقرير اسم المساعدة (الملحقات)' : state.addonsSubTab === 'trainers' ? 'تقرير اسماء المدربين (الملحقات)' : 'قوائم الحقول القابلة للتعديل (الملحقات)';
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>${title}</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet"><style>@page{size:A4;margin:12mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:12px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;margin-top:8px;font-size:11.5px;}thead{display:table-header-group;}tr{page-break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:7px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;}.hidden{display:none!important;}.num-en{direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - ${title}</h1><p class="meta">تاريخ الطباعة: ${todayISO()}</p>${clone.innerHTML}<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=900,height=700');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); showToast('تم فتح نافذة الطباعة'); }
          else {
            triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `${title.replace(/\s+/g, '_')}_${todayISO()}.html`);
            showToast('تم تنزيل نسخة جاهزة للطباعة');
          }
        });
        document.getElementById('addonsSearchBtn')?.addEventListener('click', renderAddons);
        document.getElementById('addonsSearchInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderAddons(); } });
        document.getElementById('addonsTypeFilter')?.addEventListener('change', renderAddons);
        document.getElementById('aidTemplateQuickSelect').addEventListener('change', (e) => {
          const val = (e.target.value || '').trim().toLowerCase();
          const t = state.aidTemplates.find(x => (x.name || '').trim().toLowerCase() === val);
          if (!t) return;
          document.getElementById('aidType').value = t.type;
          document.getElementById('aidAmount').value = t.amount || '';
          document.getElementById('aidDate').value = t.date || todayISO();
          document.getElementById('aidNotes').value = t.notes || '';
        });
        document.getElementById('aidTemplateForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const editId = document.getElementById('tplEditId').value;
          const payload = {
            name: document.getElementById('tplName').value.trim(),
            date: document.getElementById('tplDate').value,
            type: document.getElementById('tplType').value,
            amount: toEnDigits(document.getElementById('tplAmount').value.trim()),
            notes: document.getElementById('tplNotes').value.trim()
          };
          if (editId === 'new') { state.aidTemplates.push({ id: 'TPL-' + Date.now(), ...payload }); showToast('تمت إضافة تصنيف المساعدة'); }
          else { const idx = state.aidTemplates.findIndex(t => t.id === editId); if (idx !== -1) { const oldName = state.aidTemplates[idx].name; state.aidTemplates[idx] = { ...state.aidTemplates[idx], ...payload }; if (oldName && oldName !== payload.name) { state.aidRecords.forEach(a => { if (a.description === oldName) a.description = payload.name; }); renderAidView(); runAdvancedReport(); } showToast('تم تعديل التصنيف وتحديث السجلات'); } }
          persistAll(); closeModal('aidTemplateModal'); renderAddons(); renderDashboard();
        });
        document.getElementById('trainerForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const editId = document.getElementById('trnEditId').value;
          const payload = {
            name: document.getElementById('trnName').value.trim(),
            specialty: document.getElementById('trnSpecialty').value.trim(),
            phone: toEnDigits(document.getElementById('trnPhone').value.trim()),
            notes: document.getElementById('trnNotes').value.trim()
          };
          if (editId === 'new') { state.trainers.push({ id: 'TRN-' + Date.now(), ...payload }); showToast('تمت إضافة المدرب'); }
          else { const idx = state.trainers.findIndex(tr => tr.id === editId); if (idx !== -1) { const oldName = state.trainers[idx].name; state.trainers[idx] = { ...state.trainers[idx], ...payload }; if (oldName && oldName !== payload.name) { state.workshops.forEach(w => { if (w.trainer === oldName) w.trainer = payload.name; }); renderWorkshops(); } showToast('تم تعديل بيانات المدرب وتحديث الورش'); } }
          persistAll(); closeModal('trainerModal'); renderAddons(); renderDashboard();
        });

        document.getElementById('loginForm').addEventListener('submit', handleLoginSubmit);

        document.getElementById('initialPasswordForm').addEventListener('submit', handleInitialPasswordSubmit);
        document.getElementById('initialPasswordCancelBtn').addEventListener('click', resetInitialPasswordForm);
        document.getElementById('headerLogoutBtn')?.addEventListener('click', handleLogout);
        document.getElementById('mobileMenuLoginBtn')?.addEventListener('click', () => {
          closeMobileHeaderDropdown();
          handleLogout();
        });
        document.getElementById('mobileMenuLogoutBtn').addEventListener('click', handleLogout);
        document.getElementById('approvalsStatusFilter').addEventListener('change', renderApprovalsView);
        document.getElementById('recordsNav').addEventListener('click', e => {
          const button = e.target.closest('[data-records-section]');
          if (button) showRecordsSection(button.dataset.recordsSection);
        });
        document.getElementById('adminActionsTimeFilter').addEventListener('change', () => { state.adminActionsCurrentPage = 1; renderAdminActionsReportView(); });
        document.getElementById('adminActionsSearchBtn').addEventListener('click', () => { state.adminActionsCurrentPage = 1; renderAdminActionsReportView(); });
        document.getElementById('adminActionsSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); state.adminActionsCurrentPage = 1; renderAdminActionsReportView(); } });
        document.getElementById('adminActionsPrevPageBtn').addEventListener('click', () => { if (state.adminActionsCurrentPage > 1) { state.adminActionsCurrentPage--; renderAdminActionsReportView(); } });
        document.getElementById('adminActionsNextPageBtn').addEventListener('click', () => { state.adminActionsCurrentPage++; renderAdminActionsReportView(); });
        document.getElementById('myReqStatusFilter').addEventListener('change', renderMyRequestsView);
        const bellMessages = document.getElementById('citizenBellList');
        bellMessages.addEventListener('click', e => {
          const button = e.target.closest('[data-bell-reply-toggle]');
          if (!button) return;
          const form = button.nextElementSibling;
          const open = form.hidden;
          const previous = bellMessages.querySelector('form:not([hidden])');
          if (previous) {
            previous.hidden = true;
            previous.previousElementSibling.setAttribute('aria-expanded', 'false');
          }
          form.hidden = !open;
          button.setAttribute('aria-expanded', String(open));
          if (open) form.querySelector('textarea').focus();
        });
        bellMessages.addEventListener('submit', e => {
          const form = e.target.closest('[data-bell-reply-form]');
          if (!form) return;
          e.preventDefault();
          const actor = state.currentUser;
          const parent = state.bellMessages.get(form.dataset.bellReplyForm);
          if (!actor || !parent || !canViewBellMessage(parent)) return;
          const threadId = String(parent.newData?.threadId || parent.id);
          const root = state.bellMessages.get(threadId) || parent;
          if (!canViewBellMessage(root)) return;
          const input = form.querySelector('textarea');
          const noteContent = input.value.trim();
          if (!noteContent) {
            input.focus();
            return;
          }
          const senderRole = actor.role === 'employee' ? 'employee' : 'manager';
          const managerUserId = root.newData?.managerUserId || (senderRole === 'manager' ? actor.id : '');
          form.hidden = true;
          form.reset();
          appendBellMessage(createBellMessage(root.submittedById, root.submittedByName, root.managerId || 'main', {
            threadId, noteContent, managerUserId, senderRole, senderName: actor.fullName
          }));
        });
        document.getElementById('openEmpNoteModalBtn').addEventListener('click', () => openEmpNoteModal());
        document.getElementById('empNoteForm').addEventListener('submit', (e) => { e.preventDefault(); saveEmpNote(); });
        document.getElementById('empNoteCloseBtn').addEventListener('click', requestCloseEmpNoteModal);
        document.getElementById('empNoteCloseXBtn').addEventListener('click', requestCloseEmpNoteModal);
        document.getElementById('empNoteConfirmSaveBtn').addEventListener('click', () => { saveEmpNote(); });
        document.getElementById('empNoteConfirmDiscardBtn').addEventListener('click', () => {
          closeModal('empNoteCloseConfirmModal');
          closeModal('empNoteModal');
        });
        document.getElementById('auditSearchBtn').addEventListener('click', () => { state.auditCurrentPage = 1; renderAuditLogView(); });
        document.getElementById('auditSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); state.auditCurrentPage = 1; renderAuditLogView(); } });
        document.getElementById('auditActionFilter').addEventListener('change', () => { state.auditCurrentPage = 1; renderAuditLogView(); });
        document.getElementById('auditPrevPageBtn').addEventListener('click', () => { if (state.auditCurrentPage > 1) { state.auditCurrentPage--; renderAuditLogView(); } });
        document.getElementById('auditNextPageBtn').addEventListener('click', () => { state.auditCurrentPage++; renderAuditLogView(); });
        document.getElementById('benFilterCreatedBy').addEventListener('change', () => { state.benCurrentPage = 1; renderBeneficiaries(); });

        function syncAddUserRoleFields() {
          const roleVal = document.getElementById('newUserRole')?.value || 'employee';
          const superAdm = isSuperAdmin();
          const mgrFields = document.getElementById('newUserManagerFields');
          const assignWrap = document.getElementById('newUserAssignMgrWrap');
          const assignSel = document.getElementById('newUserAssignManagerId');
          if (mgrFields) mgrFields.classList.toggle('hidden', !(superAdm && roleVal === 'regional_manager'));
          document.getElementById('newUserGroupConfirmation').classList.toggle('hidden',
            !(superAdm && roleVal === 'regional_manager' && document.getElementById('newUserDuplicateGroup').value.trim()));
          if (assignWrap && assignSel) {
            const showAssign = superAdm && roleVal === 'employee';
            assignWrap.classList.toggle('hidden', !showAssign);
            if (showAssign) {
              const mgrs = state.managerWorkspaces.length ? state.managerWorkspaces : [{ managerId: 'main', regionName: 'الإدارة العامة' }];
              assignSel.innerHTML = mgrs.map(w => `<option value="${escapeHtml(w.managerId)}">${escapeHtml(w.regionName || w.managerId)} (${escapeHtml(w.managerId)})</option>`).join('');
            }
          }
        }
        ['newUserMaxStaff', 'editUserMaxStaff'].forEach(id => {
          document.getElementById(id)?.addEventListener('input', (e) => {
            const clean = toEnDigits(e.target.value).replace(/[^\d]/g, '');
            if (e.target.value !== clean) e.target.value = clean;
          });
        });
        document.getElementById('newUserRole')?.addEventListener('change', syncAddUserRoleFields);
        document.getElementById('newUserDuplicateGroup').addEventListener('input', syncAddUserRoleFields);
        const syncEditGroupConfirmation = () => {
          const input = document.getElementById('editUserDuplicateGroup');
          const group = document.getElementById('editUserRole').value === 'regional_manager' ? input.value.trim() : '';
          document.getElementById('editUserGroupConfirmation').classList.toggle('hidden',
            !isSuperAdmin() || group === (input.dataset.original || ''));
        };
        document.getElementById('editUserDuplicateGroup').addEventListener('input', syncEditGroupConfirmation);
        document.getElementById('editUserRole')?.addEventListener('change', (e) => {
          document.getElementById('editUserManagerFields')?.classList.toggle('hidden', !(isSuperAdmin() && e.target.value === 'regional_manager'));
          syncEditGroupConfirmation();
        });
        document.getElementById('openAddUserModalBtn').addEventListener('click', () => {
          const activeMgrId = getActiveManagerId();
          if (!isSuperAdmin()) {
            const empCount = getWorkspaceEmployeesCount(activeMgrId);
            const maxStaff = getManagerMaxStaff(activeMgrId);
            if (empCount >= maxStaff) {
              showToast(`تم الوصول للحد الأقصى للموظفين (${toEnDigits(String(maxStaff))})`, false);
              return;
            }
          }
          document.getElementById('addUserForm').reset();
          const roleSel = document.getElementById('newUserRole');
          if (roleSel) {
            const superAdm = isSuperAdmin();
            const empOpt = roleSel.querySelector('option[value="employee"]');
            if (empOpt) {
              empOpt.hidden = superAdm;
              empOpt.classList.toggle('hidden', superAdm);
            }
            roleSel.value = superAdm ? 'regional_manager' : 'employee';
            roleSel.disabled = !superAdm;
          }
          syncAddUserRoleFields();
          openModal('addUserModal');
        });
        document.getElementById('addUserForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          if (state.role !== 'admin') return;
          const superAdm = isSuperAdmin();
          const activeMgrId = getActiveManagerId();
          const fullName = document.getElementById('newUserFullName').value.trim();
          const username = document.getElementById('newUserUsername').value.trim();
          const password = document.getElementById('newUserPassword').value;
          const role = superAdm ? document.getElementById('newUserRole').value : 'employee';
          if (state.usersList.some(u => u.username.toLowerCase() === username.toLowerCase())) {
            showToast('اسم المستخدم مسجل مسبقاً!', false);
            return;
          }
          let managerId = activeMgrId;
          let regionName = (state.currentUser && state.currentUser.regionName) || '';
          let maxStaff = null;
          let campaignTitle = '';
          if (role === 'regional_manager') {
            if (!superAdm) { showToast('صلاحية إنشاء مدير منطقة متاحة للمشرف العام فقط', false); return; }
            regionName = document.getElementById('newUserRegionName').value.trim();
            maxStaff = parseInt(toEnDigits(document.getElementById('newUserMaxStaff').value).replace(/[^\d]/g, ''), 10) || 5;
            if (!regionName) {
              showToast('يرجى إدخال اسم المنطقة / الفرع', false);
              return;
            }
            managerId = 'mgr_' + Date.now().toString(36);
          } else if (role === 'employee') {
            if (superAdm) {
              managerId = document.getElementById('newUserAssignManagerId')?.value || 'main';
              const ws = getManagerWorkspace(managerId);
              regionName = (ws && ws.regionName) || '';
            } else {
              const empCount = getWorkspaceEmployeesCount(activeMgrId);
              const limit = getManagerMaxStaff(activeMgrId);
              if (empCount >= limit) {
                showToast(`تم الوصول للحد الأقصى للموظفين المسموح به (${toEnDigits(String(limit))})`, false);
                return;
              }
            }
          } else if (role === 'admin') {
            managerId = 'main';
            regionName = 'الإدارة العامة';
          }
          const passwordHash = await hashPassword(password);
          const newUser = {
            id: 'USR-' + Date.now(),
            username,
            passwordHash,
            fullName,
            role,
            managerId,
            regionName,
            maxStaff,
            campaignTitle,
            isActive: true,
            createdAt: nowDateTimeEn()
          };
          const duplicateGroup = superAdm && role === 'regional_manager'
            ? document.getElementById('newUserDuplicateGroup').value.trim() : '';
          if (duplicateGroup) {
            try {
              await saveManagerDuplicateGroup(newUser, duplicateGroup, document.getElementById('newUserGroupPassword').value, true);
            } catch (error) {
              showToast(error.message || 'تعذر حفظ مجموعة منع التكرار', false);
              return;
            }
          }
          state.usersList.push(newUser);
          if (role === 'regional_manager') {
            let ws = state.managerWorkspaces.find(w => w.managerId === managerId);
            if (!ws) {
              ws = { managerId, regionName, maxStaff, campaignTitle: '', isActive: true, updatedAt: nowDateTimeEn() };
              state.managerWorkspaces.push(ws);
            } else {
              ws.regionName = regionName;
              ws.maxStaff = maxStaff;
              ws.updatedAt = nowDateTimeEn();
            }
            syncRecordToCloud('manager_workspaces', ws, 'manager_id');
          }
          await syncRecordToCloud('app_users', newUser, 'id');
          const roleAr = role === 'admin' ? 'مشرف عام' : (role === 'regional_manager' ? 'مدير منطقة' : 'موظف');
          recordAuditLog('إدارة مستخدم', 'المستخدمين', newUser.id, `إضافة حساب ${roleAr}: ${fullName} (${username}) [${managerId}]`);
          persistAll();
          closeModal('addUserModal');
          renderUsersView();
          syncCreatorFilterDropdown();
          showToast('تم إنشاء حساب المستخدم بنجاح');
        });

        document.getElementById('changePasswordForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          if (state.role !== 'admin') return;
          const errEl = document.getElementById('editUserErrorMsg');
          errEl.classList.add('hidden');
          const uid = document.getElementById('chgPwdUserId').value;
          const fullName = document.getElementById('editUserFullName').value.trim();
          const username = document.getElementById('editUserUsername').value.trim();
          const role = document.getElementById('editUserRole').value;
          const newPwd = document.getElementById('chgPwdNewInput').value;
          const confirmPwd = document.getElementById('chgPwdConfirmInput').value;
          const account = state.usersList.find(x => x.id === uid);
          if (!account) return;
          const u = { ...account };

          if (!fullName || !username) {
            errEl.textContent = 'يرجى إدخال الاسم الكامل واسم المستخدم.';
            errEl.classList.remove('hidden');
            return;
          }
          if (state.usersList.some(x => x.id !== u.id && (x.username || '').toLowerCase() === username.toLowerCase())) {
            errEl.textContent = 'اسم المستخدم مستخدم بالفعل لحساب آخر.';
            errEl.classList.remove('hidden');
            return;
          }
          if (newPwd || confirmPwd) {
            if (newPwd.length < 4) {
              errEl.textContent = 'يجب أن لا تقل كلمة المرور الجديدة عن 4 أحرف.';
              errEl.classList.remove('hidden');
              return;
            }
            if (newPwd !== confirmPwd) {
              errEl.textContent = 'كلمة المرور الجديدة وحقل التأكيد غير متطابقين.';
              errEl.classList.remove('hidden');
              return;
            }
            u.passwordHash = await hashPassword(newPwd);
          }

          const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
          const prevRole = u.role;
          const group = isSuperAdmin() && role === 'regional_manager' ? document.getElementById('editUserDuplicateGroup').value.trim() : '';
          u.fullName = fullName;
          u.username = username;
          if (!isMainAdmin && isSuperAdmin()) u.role = role;
          if (isSuperAdmin() && u.role === 'regional_manager') {
            const existingMgrId = (prevRole === 'regional_manager' && u.managerId && u.managerId !== 'main') ? u.managerId : ('mgr_' + Date.now().toString(36));
            const newRegionName = document.getElementById('editUserRegionName').value.trim();
            const newMaxStaff = parseInt(toEnDigits(document.getElementById('editUserMaxStaff').value).replace(/[^\d]/g, ''), 10) || 5;
            if (!newRegionName) {
              errEl.textContent = 'يرجى إدخال اسم المنطقة / الفرع.';
              errEl.classList.remove('hidden');
              return;
            }
            u.managerId = existingMgrId;
            u.regionName = newRegionName;
            u.maxStaff = newMaxStaff;
          }

          if (isSuperAdmin() && group !== (account.duplicateGroup || '')) {
            try {
              await saveManagerDuplicateGroup(u, group, document.getElementById('editUserGroupPassword').value,
                prevRole !== 'regional_manager' && u.role === 'regional_manager');
            } catch (error) {
              errEl.textContent = error.message || 'تعذر حفظ مجموعة منع التكرار';
              errEl.classList.remove('hidden');
              return;
            }
          }

          if (isSuperAdmin() && u.role === 'regional_manager') {
            const { managerId: existingMgrId, regionName: newRegionName, maxStaff: newMaxStaff } = u;
            let ws = state.managerWorkspaces.find(w => w.managerId === existingMgrId);
            if (!ws) {
              ws = { managerId: existingMgrId, regionName: newRegionName, maxStaff: newMaxStaff, campaignTitle: u.campaignTitle || '', isActive: true, updatedAt: nowDateTimeEn() };
              state.managerWorkspaces.push(ws);
            } else {
              ws.regionName = newRegionName;
              ws.maxStaff = newMaxStaff;
              ws.updatedAt = nowDateTimeEn();
            }
            syncRecordToCloud('manager_workspaces', ws, 'manager_id');
          }

          Object.assign(account, u);
          if (state.currentUser && state.currentUser.id === u.id) {
            state.currentUser = { ...u };
            state.role = (u.role === 'admin' || u.role === 'regional_manager') ? 'admin' : 'employee';
            updateRoleUI();
          }

          await syncRecordToCloud('app_users', u, 'id');
          recordAuditLog('إدارة مستخدم', 'المستخدمين', u.id, `تعديل بيانات الحساب: ${u.fullName} (${u.username}) - الصلاحية: ${u.role === 'admin' ? 'مدير النظام' : 'موظف'}${newPwd ? ' (مع تحديث كلمة المرور)' : ''}`);
          persistAll();
          renderUsersView();
          syncCreatorFilterDropdown();
          closeModal('changePasswordModal');
          showToast('تم تحديث بيانات الحساب بنجاح');
        });

        document.getElementById('confirmDeleteExecuteBtn').addEventListener('click', () => {
          const action = state.pendingConfirmAction;
          closeModal('confirmDeleteModal');
          if (typeof action === 'function') action();
        });
        document.getElementById('confirmExportExecuteBtn').addEventListener('click', () => { const fn = state.pendingExportAction; closeModal('confirmExportModal'); if (typeof fn === 'function') fn(); });

        // Beneficiaries
        document.getElementById('benViewTableBtn').addEventListener('click', () => setBeneficiaryViewMode('table'));
        document.getElementById('benViewCardsBtn').addEventListener('click', () => setBeneficiaryViewMode('cards'));
        document.getElementById('benPrevPageBtn').addEventListener('click', () => {
          if (state.benCurrentPage > 1) { state.benCurrentPage--; renderBeneficiaries(); }
        });
        document.getElementById('benNextPageBtn').addEventListener('click', () => {
          state.benCurrentPage++; renderBeneficiaries();
        });
        document.getElementById('benImportFromSelfRegBtn').addEventListener('click', openSelfRegPicker);
        document.getElementById('selfRegPickerSearchForm').addEventListener('submit', e => {
          e.preventDefault();
          if (!canUseSelfRegPicker()) return;
          selfRegPickerSession.search = normAr(document.getElementById('selfRegPickerSearchInput').value);
          renderSelfRegPicker();
        });
        document.getElementById('selfRegPickerRows').addEventListener('change', e => {
          const key = e.target.dataset.selfregPick;
          if (!key || !canUseSelfRegPicker()) return;
          if (e.target.checked) selfRegPickerSession.selected.add(key);
          else selfRegPickerSession.selected.delete(key);
          updateSelfRegPickerCount();
        });
        document.getElementById('selfRegPickerConfirmBtn').addEventListener('click', saveSelfRegPickerSelection);
        document.getElementById('benSearchBtn').addEventListener('click', () => { state.benCurrentPage = 1; renderBeneficiaries(); });
        ['beneficiarySearchInput', 'benFilterFamilyMin', 'benFilterFamilyMax'].forEach(id => document.getElementById(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); state.benCurrentPage = 1; renderBeneficiaries(); } }));
        ['benFilterCampaign', 'benFilterHealth', 'benFilterEdu'].forEach(id => document.getElementById(id)?.addEventListener('change', () => { state.benCurrentPage = 1; renderBeneficiaries(); }));
        document.getElementById('resetBenFiltersBtn').addEventListener('click', () => {
          document.getElementById('beneficiarySearchInput').value = '';
          if (document.getElementById('benFilterCampaign')) document.getElementById('benFilterCampaign').value = 'all';
          document.getElementById('benFilterHealth').value = 'all';
          if (document.getElementById('benFilterEdu')) document.getElementById('benFilterEdu').value = 'all';
          document.getElementById('benFilterFamilyMin').value = '';
          document.getElementById('benFilterFamilyMax').value = '';
          state.benCurrentPage = 1;
          renderBeneficiaries();
          showToast('تمت إعادة ضبط البحث');
        });
        document.getElementById('resetAidFiltersBtn').addEventListener('click', () => {
          document.getElementById('aidSearchInput').value = '';
          document.getElementById('aidTypeFilter').value = 'all'; const asf = document.getElementById('aidSourceFilter'); if (asf) asf.value = 'all';
          renderAidView();
          showToast('تمت إعادة ضبط البحث والتصفية');
        });
        document.getElementById('resetWsFiltersBtn').addEventListener('click', () => {
          document.getElementById('wsSearchInput').value = '';
          renderWorkshops();
          showToast('تمت إعادة ضبط البحث والتصفية');
        });
        document.getElementById('resetNeedyFiltersBtn').addEventListener('click', () => {
          document.getElementById('needySearchInput').value = '';
          document.getElementById('needyDifficultyFilter').value = 'all';
          renderNeedyView();
          showToast('تمت إعادة ضبط البحث والتصفية');
        });
        document.getElementById('resetDonorFiltersBtn').addEventListener('click', () => {
          document.getElementById('donorSearchInput').value = '';
          document.getElementById('donorTypeFilter').value = 'all';
          renderDonorsView();
          showToast('تمت إعادة ضبط البحث والتصفية');
        });
        document.getElementById('benSelectAllHeader').addEventListener('change', (e) => { if (e.target.checked) state.displayedBeneficiaries.forEach(b => state.selectedBeneficiaryIds.add(selfRegPickerKey(b))); else state.displayedBeneficiaries.forEach(b => state.selectedBeneficiaryIds.delete(selfRegPickerKey(b))); renderBeneficiaries(); });
        document.getElementById('benClearSelectionBtn').addEventListener('click', () => { state.selectedBeneficiaryIds.clear(); renderBeneficiaries(); });
        document.getElementById('benSendToAidBtn').addEventListener('click', () => {
          const ids = selectedRegistrantIdsForWorkspace();
          if (!ids.length) return;
          openAidModal(ids);
        });
        document.getElementById('benSendToNeedyBtn')?.addEventListener('click', () => {
          const ids = selectedRegistrantIdsForWorkspace();
          if (!ids.length) return;
          state.needyPendingSendIds = ids;
          const count = document.getElementById('needyPendingCount');
          if (count) count.textContent = String(ids.length);
          openModal('needyDifficultyModal');
        });
        document.getElementById('needyConfirmSendBtn')?.addEventListener('click', async () => {
          const ids = [...new Set(state.needyPendingSendIds)];
          if (!ids.length) return;

          const difficultyLevel = document.getElementById('needySendDifficultySelect')?.value?.trim() || '';
          const managerId = getActiveManagerId();
          const addedDate = todayISO();
          const entriesById = new Map(state.needyFamilies.map(entry => [entry.nationalId, entry]));
          const writes = ids.map(nationalId => {
            let entry = entriesById.get(nationalId);
            if (!entry) {
              entry = { nationalId, addedDate };
              state.needyFamilies.push(entry);
            }
            entry.difficultyLevel = difficultyLevel;
            entry.addedDate ||= addedDate;
            entry.managerId = managerId;
            return syncRecordToCloud('needy_families', toCloudRow('needy_families', entry), 'national_id');
          });

          state.selectedBeneficiaryIds.clear();
          state.needyPendingSendIds = [];
          learnLookupValue('difficulty', difficultyLevel);
          recordAuditLog('إضافة', 'الحالات', ids.join(','), `إدراج (${ids.length}) أسرة في الحالات`);
          persistAll();
          closeModal('needyDifficultyModal');
          syncAddonsQuickInputs();
          renderBeneficiaries();
          renderNeedyView();
          const queued = await Promise.all(writes);
          if (queued.every(Boolean)) {
            showToast(`تم إرسال ${ids.length} أسرة إلى شاشة الحالات`);
          } else {
            showToast('تم تحديث الحالات محليًا وتعذرت جدولة بعض السجلات للمزامنة', false);
          }
        });
        document.getElementById('needyViewTableBtn').addEventListener('click', () => setNeedyViewMode('table'));
        document.getElementById('needyViewCardsBtn').addEventListener('click', () => setNeedyViewMode('cards'));
        document.getElementById('needyOpenPickerBtn').addEventListener('click', () => openNamesPicker('needy'));
        document.getElementById('needySearchBtn').addEventListener('click', renderNeedyView);
        document.getElementById('needySearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderNeedyView(); } });
        document.getElementById('needyDifficultyFilter').addEventListener('change', renderNeedyView);
        document.getElementById('needyTableBody').addEventListener('change', (e) => {
          const sel = e.target.closest('[data-needy-diff-id]');
          if (!sel) return;
          const nid = sel.dataset.needyDiffId;
          const entry = state.needyFamilies.find(n => n.nationalId === nid);
          if (!entry) return;
          const newDiff = sel.value;
          const oldDiff = entry.difficultyLevel || '';
          if (state.role !== 'admin') {
            sel.value = oldDiff;
            const b = state.beneficiaries.find(x => x.nationalId === nid);
            if (!b) return;
            const now = nowDateTimeEn();
            const actor = state.currentUser || { id: 'emp', fullName: 'موظف' };
            let req = state.pendingRequests.find(r => r.submittedById === actor.id && r.status === 'pending' && r.nationalId === nid);
            if (req) {
              req.newData = { ...(req.newData || b), difficultyLevel: newDiff };
              if (!req.oldData) req.oldData = { ...b, difficultyLevel: oldDiff };
              else if (req.oldData.difficultyLevel === undefined) req.oldData.difficultyLevel = oldDiff;
              req.submittedAt = now;
            } else {
              req = {
                id: 'REQ-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
                requestType: 'update',
                nationalId: nid,
                oldData: { ...b, difficultyLevel: oldDiff },
                newData: { ...b, difficultyLevel: newDiff },
                submittedById: actor.id,
                submittedByName: actor.fullName,
                submittedAt: now,
                status: 'pending',
                reviewedByName: '',
                reviewedAt: '',
                reviewNote: ''
              };
              state.pendingRequests.unshift(req);
            }
            syncRecordToCloud('pending_requests', {
              id: req.id, request_type: req.requestType, national_id: req.nationalId,
              old_data: req.oldData, new_data: req.newData,
              submitted_by_id: req.submittedById, submitted_by_name: req.submittedByName,
              submitted_at: req.submittedAt, status: 'pending'
            }, 'id');
            recordAuditLog('إضافة', 'الطلبات المعلقة', nid, `طلب تعديل درجة الصعوبة للمستفيد (${b.fullName}) إلى: ${newDiff || 'غير محدد'}`);
            persistAll();
            updatePendingBadges();
            if (state.currentTab === 'my-requests') renderMyRequestsView();
            showToast('تم إرسال طلب تعديل درجة الصعوبة للإدارة للمراجعة');
            return;
          }
          entry.difficultyLevel = newDiff;
          syncRecordToCloud('needy_families', {
            national_id: entry.nationalId, difficulty_level: entry.difficultyLevel,
            added_date: entry.addedDate, photos: entry.photos || []
          }, 'national_id');
          recordAuditLog('تعديل', 'الحالات', nid, `تحديث درجة الصعوبة إلى: ${newDiff || 'غير محدد'}`);
          persistAll();
          showToast('تم تحديث درجة الصعوبة');
          if (document.getElementById('needyDifficultyFilter').value !== 'all') renderNeedyView();
        });
        document.getElementById('needyExportExcelBtn').addEventListener('click', () => {
          if (!state.needyFamilies.length) { showToast('لا توجد أسر في القائمة!', false); return; }
          openExportConfirmModal('تأكيد تصدير الحالات', `سيتم تصدير كشف الحالات (${state.needyFamilies.length} أسرة) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => {
            const headers = [...BENEFICIARY_HEADERS, 'درجة الصعوبة'];
            const rows = state.needyFamilies.map(n => {
              const b = state.beneficiaries.find(x => x.nationalId === n.nationalId);
              return b ? [...beneficiaryToRow(b), n.difficultyLevel] : [n.nationalId, '', '', '', '', '', '', '', '', '', n.difficultyLevel];
            });
            downloadNativeExcel(headers, rows, `الحالات_${todayISO()}`, 'الحالات');
            showToast('تم تصدير كشف الحالات (.xlsx)');
          });
        });
        document.getElementById('needyPrintBtn').addEventListener('click', () => {
          const tblEl = document.getElementById('needyTableWrapper');
          if (!tblEl) return;
          const clone = tblEl.cloneNode(true);
          clone.querySelectorAll('th:last-child, td:last-child').forEach(el => el.remove());
          clone.querySelectorAll('select').forEach(sel => {
            const span = document.createElement('span');
            span.textContent = sel.value;
            sel.replaceWith(span);
          });
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>كشف الحالات</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:10px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;margin-top:8px;font-size:11px;}thead{display:table-header-group;}tr{page-break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;color:#0f172a;}th.text-center,td.text-center{text-align:center!important;}button{border:none;background:transparent;padding:0;color:inherit;font-weight:400;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - كشف الحالات</h1><p class="meta">تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p>${clone.innerHTML}<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=950,height=700');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); showToast('تم فتح نافذة الطباعة'); }
          else {
            triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `الحالات_${todayISO()}.html`);
            showToast('تم تنزيل نسخة جاهزة للطباعة');
          }
        });
        let trainingNominateIds = [];
        function openTrainingNominateModal(ids) {
          if (!ids || !ids.length) return;
          trainingNominateIds = [...ids];
          document.getElementById('trNomSelectedCount').textContent = toEnDigits(String(ids.length));
          document.getElementById('trNomApprovalHint').classList.toggle('hidden', state.role === 'admin');
          const sel = document.getElementById('trNomExistingWsSelect');
          sel.innerHTML = '<option value="__new__">+ إنشاء برنامج تدريب جديد</option>' +
            state.workshops.map(w => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.title)} (${toEnDigits(w.date || '')})</option>`).join('');
          sel.value = '__new__';
          document.getElementById('trNomNewWsFields').classList.remove('hidden');
          document.getElementById('trNomTitle').value = '';
          document.getElementById('trNomTrainer').value = '';
          document.getElementById('trNomDate').value = todayISO();
          document.getElementById('trNomLocation').value = '';
          if (document.getElementById('trNomDonorId')) document.getElementById('trNomDonorId').value = '';
          syncAddonsQuickInputs();
          openModal('trainingNominateModal');
        }
        document.getElementById('trNomExistingWsSelect').addEventListener('change', (e) => {
          document.getElementById('trNomNewWsFields').classList.toggle('hidden', e.target.value !== '__new__');
        });
        document.getElementById('trainingNominateForm').addEventListener('submit', (e) => {
          e.preventDefault();
          if (!trainingNominateIds.length) return;
          const wsVal = document.getElementById('trNomExistingWsSelect').value;
          const isNew = wsVal === '__new__';
          let payload = { nationalIds: [...trainingNominateIds] };
          if (isNew) {
            const title = document.getElementById('trNomTitle').value.trim();
            const trainer = document.getElementById('trNomTrainer').value.trim();
            const date = document.getElementById('trNomDate').value || todayISO();
            const location = document.getElementById('trNomLocation').value.trim() || 'قاعة الجمعية';
            if (!title || !trainer) { showToast('يرجى إدخال اسم التدريب واسم المدرب', false); return; }
            const donorRaw = (document.getElementById('trNomDonorId')?.value || '').trim();
            payload = { ...payload, existingWorkshopId: '', title, trainer, date, location, donorRaw };
          } else {
            const w = state.workshops.find(x => x.id === wsVal);
            if (!w) return;
            payload = { ...payload, existingWorkshopId: w.id, title: w.title, trainer: w.trainer, date: w.date, location: w.location || 'قاعة الجمعية' };
          }

          if (state.role !== 'admin') {
            const actor = state.currentUser || { id: 'emp', fullName: 'موظف' };
            const req = {
              id: 'REQ-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
              requestType: 'add_to_training',
              nationalId: trainingNominateIds.join(','),
              oldData: null,
              newData: payload,
              submittedById: actor.id,
              submittedByName: actor.fullName,
              submittedAt: nowDateTimeEn(),
              status: 'pending',
              reviewedByName: '',
              reviewedAt: '',
              reviewNote: ''
            };
            state.pendingRequests.unshift(req);
            recordAuditLog('إضافة', 'الطلبات المعلقة', payload.title, `ترشيح (${toEnDigits(String(trainingNominateIds.length))}) متدرب لتدريب (${payload.title}) بانتظار موافقة المدير`);
            state.selectedBeneficiaryIds.clear();
            state.selectedNeedyIds.clear();
            persistAll(); closeModal('trainingNominateModal'); renderBeneficiaries(); renderNeedyView(); updatePendingBadges();
            if (state.currentTab === 'my-requests') renderMyRequestsView();
            showToast('تم إرسال طلب الترشيح للتدريب إلى المدير للمراجعة');
            return;
          }

          if (payload.existingWorkshopId) {
            const w = state.workshops.find(x => x.id === payload.existingWorkshopId);
            if (w) {
              const set = new Set(w.attendeeIds || []);
              trainingNominateIds.forEach(nid => set.add(nid));
              w.attendeeIds = Array.from(set);
              w.attendeeCount = w.attendeeIds.length;
            }
          } else {
            state.workshops.push({
              id: 'WS-' + Date.now(),
              title: payload.title,
              trainer: payload.trainer,
              date: payload.date,
              location: payload.location,
              donorId: resolveOrAddDonor(payload.donorRaw),
              attendeeCount: trainingNominateIds.length,
              attendeeIds: [...trainingNominateIds]
            });
          }
          recordAuditLog('إضافة', 'التدريب', payload.title, `إدراج (${toEnDigits(String(trainingNominateIds.length))}) متدرب في تدريب: ${payload.title}`);
          ensureWorkshopInAddons(payload.trainer, payload.location, payload.title);
          state.selectedBeneficiaryIds.clear();
          state.selectedNeedyIds.clear();
          persistAll(); closeModal('trainingNominateModal'); renderBeneficiaries(); renderNeedyView(); renderWorkshops(); renderDashboard();
          showToast('تم إدراج المحددين في التدريب بنجاح');
        });

        document.getElementById('benExportSelectedBtn').addEventListener('click', () => {
          if (state.role !== 'admin') return;
          const list = state.beneficiaries.filter(b => state.selectedBeneficiaryIds.has(selfRegPickerKey(b)));
          if (!list.length) { showToast('لا توجد بيانات مستفيدين!', false); return; }
          openExportConfirmModal('تأكيد تصدير المحدد', `سيتم تصدير كشف المستفيدين المحددين (${list.length} مستفيد) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => exportBeneficiariesList(list, `كشف_مستفيدين_محددين_${todayISO()}`));
        });
        document.getElementById('benBulkDeleteBtn').addEventListener('click', () => {
          if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
          const selected = new Set(state.selectedBeneficiaryIds);
          const count = selected.size; if (!count) return;
          openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف ${toEnDigits(String(count))} مستفيداً من سجل المسجلين؟ (ستبقى سجلات المساعدات والتدريب السابقة محفوظة بالتاريخ)`, () => { deleteBeneficiariesByIds(selected); showToast(`تم حذف ${count} مستفيد بنجاح`); });
        });
        document.getElementById('exportBeneficiariesBtn').addEventListener('click', () => {
          if (state.role !== 'admin') return;
          if (!state.beneficiaries.length) { showToast('لا توجد بيانات مستفيدين!', false); return; }
          openExportConfirmModal('تأكيد تصدير سجل المستفيدين', `سيتم تصدير سجل المستفيدين الكامل (${state.beneficiaries.length} مستفيد) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => exportBeneficiariesList(state.beneficiaries, `كشف_المستفيدين_${todayISO()}`));
        });
        document.getElementById('benSendToTrainingBtn').addEventListener('click', () => {
          const ids = selectedRegistrantIdsForWorkspace();
          if (!ids.length) return;
          openTrainingNominateModal(ids);
        });
        document.getElementById('needySelectAllHeader').addEventListener('change', (e) => {
          if (e.target.checked) state.needyFamilies.forEach(n => state.selectedNeedyIds.add(n.nationalId));
          else state.selectedNeedyIds.clear();
          renderNeedyView();
        });
        document.getElementById('needyClearSelectionBtn').addEventListener('click', () => { state.selectedNeedyIds.clear(); renderNeedyView(); });
        document.getElementById('needySendToAidBtn').addEventListener('click', () => {
          const ids = Array.from(state.selectedNeedyIds);
          if (!ids.length) return;
          openAidModal(ids);
        });
        document.getElementById('needySendToTrainingBtn').addEventListener('click', () => {
          const ids = Array.from(state.selectedNeedyIds);
          if (!ids.length) return;
          openTrainingNominateModal(ids);
        });
        document.getElementById('benPrintBtn').addEventListener('click', () => {
          const search = toEnDigits(document.getElementById('beneficiarySearchInput').value || '').trim().toLowerCase();
          const filterHealth = document.getElementById('benFilterHealth').value;
          const filterEdu = (document.getElementById('benFilterEdu')?.value) || 'all';
          const minFam = parseInt(document.getElementById('benFilterFamilyMin').value, 10);
          const maxFam = parseInt(document.getElementById('benFilterFamilyMax').value, 10);
          const filtered = state.beneficiaries.filter(b => {
            const matchSearch = !search || b.nationalId.toLowerCase().includes(search) || b.fullName.toLowerCase().includes(search) ||
              (b.phone && b.phone.includes(search)) || (b.address && b.address.toLowerCase().includes(search)) ||
              (b.healthStatus && b.healthStatus.toLowerCase().includes(search)) || (b.education && b.education.toLowerCase().includes(search));
            if (!matchSearch) return false;
            if (filterHealth !== 'all') {
              if (filterHealth === 'custom') { if (!b.healthStatus || b.healthStatus === 'سليم') return false; }
              else if (!b.healthStatus || !b.healthStatus.includes(filterHealth)) return false;
            }
            if (filterEdu !== 'all') {
              if (filterEdu === 'custom') { if (STANDARD_EDUS.includes(b.education)) return false; }
              else if (!b.education || !b.education.includes(filterEdu)) return false;
            }
            const fCount = Number(b.familyCount) || 0;
            if (!isNaN(minFam) && fCount < minFam) return false;
            if (!isNaN(maxFam) && fCount > maxFam) return false;
            return true;
          });
          if (!filtered.length) { showToast('لا توجد سجلات للطباعة!', false); return; }
          const rowsHtml = filtered.map((b, idx) => `
            <tr>
              <td class="num-en text-center">${idx + 1}</td>
              <td class="num-en">${escapeHtml(b.nationalId)}</td>
              <td><strong>${escapeHtml(b.fullName)}</strong></td>
              <td class="num-en">${escapeHtml(b.phone || '-')}</td>
              <td class="num-en">${escapeHtml(b.dob || '-')}</td>
              <td>${escapeHtml(b.maritalStatus || '-')}</td>
              <td class="num-en">${escapeHtml(readFamilyCount(b) ?? '-')}</td>
              <td>${escapeHtml(b.education || '-')}</td>
              <td>${escapeHtml(b.address || '-')}</td>
              <td>${escapeHtml(b.healthStatus || 'سليم')}</td>
              <td>${escapeHtml(b.notes || '-')}</td>
            </tr>`).join('');
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>سجل المستفيدين الكامل</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:10px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:10.5px;}thead{display:table-header-group;}tr{page-break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:5px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;color:#0f172a;}th.text-center,td.text-center{text-align:center!important;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - كشف المستفيدين الشامل</h1><p class="meta">إجمالي السجلات: <span class="num-en">${toEnDigits(String(filtered.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><table><thead><tr><th class="text-center">#</th><th>رقم الهوية</th><th>الاسم الكامل</th><th>رقم الهاتف</th><th>تاريخ الميلاد</th><th>الحالة الاجتماعية</th><th>أفراد الأسرة</th><th>المستوى التعليمي</th><th>العنوان</th><th>الوضع الصحي</th><th>ملاحظات</th></tr></thead><tbody>${rowsHtml}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1050,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); showToast('تم فتح نافذة الطباعة الشاملة'); }
          else {
            triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `سجل_المستفيدين_الشامل_${todayISO()}.html`);
            showToast('تم تنزيل نسخة شاملة جاهزة للطباعة');
          }
        });

        document.getElementById('beneficiaryForm').addEventListener('submit', savePendingBeneficiaryRequest);

        // Aid
        document.getElementById('aidViewTableBtn').addEventListener('click', () => setAidViewMode('table'));
        document.getElementById('aidViewCardsBtn').addEventListener('click', () => setAidViewMode('cards'));
        document.getElementById('aidSearchBtn').addEventListener('click', renderAidView);
        document.getElementById('aidSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderAidView(); } });
        document.getElementById('aidTypeFilter').addEventListener('change', renderAidView);
        document.getElementById('aidForm').addEventListener('submit', saveAid);
        document.getElementById('aidOpenPickerBtn').addEventListener('click', () => openNamesPicker('aid'));
        document.getElementById('aidPrintBtn').addEventListener('click', () => printModalCard('aidViewModal', 'توثيق تسليم المساعدة'));
        document.getElementById('exportAidListBtn').addEventListener('click', () => {
          const list = getFilteredAidBatches();
          if (!list.length) { showToast('لا توجد بيانات مساعدات لتصديرها!', false); return; }
          openExportConfirmModal('تأكيد تصدير المساعدات', `سيتم تصدير كشف المساعدات المعروض (${list.length} سجل) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => {
            const headers = ['التاريخ', 'تفاصيل المساعدة', 'المسلم / الجهة', 'النوع', 'القيمة / الكمية', 'عدد المستفيدين', 'ملاحظات'];
            const rows = list.map(b => [toEnDigits(b.date || ''), b.description || '', b.staff || '', b.type || '', toEnDigits(b.amount || ''), toEnDigits(String(b.recipientIds.size)), b.notes || '']);
            downloadNativeExcel(headers, rows, `كشف_المساعدات_${todayISO()}`, 'سجل المساعدات');
            showToast('تم تصدير كشف المساعدات (.xlsx)');
          });
        });
        document.getElementById('printAidListBtn').addEventListener('click', () => {
          const list = getFilteredAidBatches();
          if (!list.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
          const rowsHtml = list.map((b, idx) => `<tr><td class="num-en text-center">${idx + 1}</td><td class="num-en">${escapeHtml(toEnDigits(b.date || '-'))}</td><td>${escapeHtml(b.description || '-')}</td><td>${escapeHtml(b.staff || '-')}</td><td>${escapeHtml(b.type || '-')}${b.amount ? ` (<span class="num-en">${escapeHtml(toEnDigits(b.amount))}</span>)` : ''}</td><td class="num-en text-center">${toEnDigits(String(b.recipientIds.size))}</td></tr>`).join('');
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>كشف سجل المساعدات</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:10px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:11.5px;}thead{display:table-header-group;}tr{page-break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th.text-center,td.text-center{text-align:center!important;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;color:#0f172a;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - كشف سجل المساعدات</h1><p class="meta">إجمالي السجلات: <span class="num-en">${toEnDigits(String(list.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><table><thead><tr><th class="text-center">#</th><th>التاريخ</th><th>تفاصيل المساعدة</th><th>المسلم / الجهة</th><th>النوع والقيمة</th><th class="text-center">المستفيدون</th></tr></thead><tbody>${rowsHtml}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1050,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); showToast('تم فتح نافذة الطباعة'); }
          else { triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `كشف_المساعدات_${todayISO()}.html`); showToast('تم تحميل ملف الطباعة لفتحه وطباعته'); }
        });

        // Donors
        document.getElementById('addDonorBtn').addEventListener('click', () => openDonorModal());
        document.getElementById('donorForm').addEventListener('submit', saveDonor);
        document.getElementById('donorSearchBtn').addEventListener('click', renderDonorsView);
        document.getElementById('donorSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderDonorsView(); } });
        document.getElementById('donorTypeFilter').addEventListener('change', renderDonorsView);
        document.getElementById('donorViewTableBtn').addEventListener('click', () => setDonorsViewMode('table'));
        document.getElementById('donorViewCardsBtn').addEventListener('click', () => setDonorsViewMode('cards'));
        document.getElementById('donorPrintBtn').addEventListener('click', () => printModalCard('donorViewModal', 'بطاقة بيانات المانح'));

        document.getElementById('exportDonorsBtn').addEventListener('click', () => {
          const list = getFilteredDonors();
          if (!list.length) { showToast('لا توجد بيانات مانحين لتصديرها!', false); return; }
          openExportConfirmModal('تأكيد تصدير المانحين', `سيتم تصدير كشف المانحين (${list.length} مانح) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => {
            const headers = ['الاسم / الجهة المانحة', 'النوع', 'رقم الهاتف', 'عدد المساهمات', 'العنوان', 'ملاحظات'];
            const rows = list.map(d => [d.name, d.type, toEnDigits(d.phone || ''), toEnDigits(String(getDonorActivityCount(d.id))), d.address, d.notes]);
            downloadNativeExcel(headers, rows, `كشف_المانحين_${todayISO()}`, 'المانحين');
            showToast('تم تصدير كشف المانحين (.xlsx)');
          });
        });
        document.getElementById('printDonorsBtn').addEventListener('click', () => {
          const list = getFilteredDonors();
          if (!list.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
          const rowsHtml = list.map((d, idx) => `<tr><td class="num-en text-center">${idx + 1}</td><td>${escapeHtml(d.name)}</td><td>${escapeHtml(d.type || '-')}</td><td class="num-en">${escapeHtml(toEnDigits(d.phone || '-'))}</td><td class="num-en text-center">${toEnDigits(String(getDonorActivityCount(d.id)))}</td><td>${escapeHtml(d.address || '-')}</td></tr>`).join('');
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>كشف المانحين</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:10px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:11.5px;}thead{display:table-header-group;}tr{page-break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th.text-center,td.text-center{text-align:center!important;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;color:#0f172a;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - كشف المانحين</h1><p class="meta">إجمالي السجلات: <span class="num-en">${toEnDigits(String(list.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><table><thead><tr><th class="text-center">#</th><th>الاسم / الجهة المانحة</th><th>النوع</th><th>رقم الهاتف</th><th class="text-center">عدد المساهمات</th><th>العنوان</th></tr></thead><tbody>${rowsHtml}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1050,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); }
          else { triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `كشف_المانحين_${todayISO()}.html`); showToast('تم تحميل ملف الطباعة لفتحه وطباعته'); }
        });

        document.getElementById('printApprovalsBtn').addEventListener('click', () => {
          const listEl = document.getElementById('approvalsListContainer');
          if (!listEl || !listEl.children.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
          const clone = listEl.cloneNode(true);
          clone.querySelectorAll('button').forEach(b => b.remove());
          const title = 'كشف طلبات الموظفين بانتظار الموافقة';
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>${title}</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 portrait;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:12px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}</style></head><body><h1>منصة التمكين المجتمعي - ${title}</h1><p class="meta">تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><div>${clone.innerHTML}</div><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1000,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); }
          else { triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `${title}_${todayISO()}.html`); showToast('تم تحميل ملف الطباعة لفتحه وطباعته'); }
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
        const announcementForm = document.getElementById('campaignLinkForm');
        announcementForm.addEventListener('submit', saveOwnerAnnouncement);
        announcementForm.addEventListener('input', () => { campaignEditor.dirty = true; });
        document.getElementById('aidSourceFilter')?.addEventListener('change', renderAidView);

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

        document.getElementById('printAdminActionsBtn').addEventListener('click', () => {
          const listEl = document.getElementById('adminActionsListContainer');
          if (!listEl || !listEl.children.length) { showToast('لا توجد حركات للطباعة!', false); return; }
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>حركات اليوم وتعديلات المديرين</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 portrait;margin:12mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:12px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:14px;}.rounded-2xl{border:1px solid #cbd5e1;border-radius:10px;padding:10px;margin-bottom:8px;page-break-inside:avoid;}.flex{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}.text-xs{font-size:11.5px;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}</style></head><body><h1>منصة التمكين المجتمعي - حركات اليوم وتعديلات المديرين</h1><p class="meta">تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p>${listEl.innerHTML}<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=950,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); }
          else { triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `حركات_اليوم_${todayISO()}.html`); showToast('تم تنزيل نسخة جاهزة للطباعة'); }
        });

        document.getElementById('printAuditBtn').addEventListener('click', () => {
          const tbody = document.getElementById('auditTableBody');
          if (!tbody || !tbody.children.length) { showToast('لا توجد حركات للطباعة!', false); return; }
          const printable = tbody.cloneNode(true);
          printable.querySelectorAll('.audit-entry-details').forEach(details => {
            details.parentElement.textContent = details.querySelector('.audit-summary-full').textContent;
          });
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>سجل الحركة</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}html,body{width:100%;margin:0;padding:0;color:#1e293b;direction:rtl;background:#fff;font-size:11px;}h1{text-align:center;font-size:16px;margin:0 0 4px;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:6px;margin:0 0 10px;}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:11px;}thead{display:table-header-group;}tr{page-break-inside:avoid;break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:5px 6px;line-height:1.3;text-align:right;vertical-align:middle;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;min-width:0!important;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;color:#0f172a;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - سجل الحركة</h1><p class="meta">إجمالي السجلات المعروضة: <span class="num-en">${toEnDigits(String(tbody.children.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><table><thead><tr><th>#</th><th>التاريخ والوقت</th><th>المنفذ</th><th>نوع الحركة</th><th>القسم</th><th>التفاصيل</th></tr></thead><tbody>${printable.innerHTML}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1050,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); }
          else { triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `سجل_الرقابة_${todayISO()}.html`); showToast('تم تحميل ملف الطباعة لفتحه وطباعته'); }
        });

        // Workshops
        document.getElementById('wsSearchBtn').addEventListener('click', renderWorkshops);
        document.getElementById('wsSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderWorkshops(); } });
        document.getElementById('wsViewTableBtn').addEventListener('click', () => setWorkshopViewMode('table'));
        document.getElementById('wsViewCardsBtn').addEventListener('click', () => setWorkshopViewMode('cards'));
        document.getElementById('wsOpenPickerBtn').addEventListener('click', () => openNamesPicker('workshop'));
        document.getElementById('workshopForm').addEventListener('submit', saveWorkshop);
        document.getElementById('wsPrintBtn').addEventListener('click', () => printModalCard('workshopViewModal', 'توثيق التدريب'));
        document.getElementById('exportWorkshopsListBtn').addEventListener('click', () => {
          const list = getFilteredWorkshops();
          if (!list.length) { showToast('لا توجد بيانات تدريب لتصديرها!', false); return; }
          openExportConfirmModal('تأكيد تصدير التدريب', `سيتم تصدير كشف التدريب المعروض (${list.length} تدريب) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => {
            const headers = ['التاريخ', 'اسم التدريب / النشاط', 'المدرب / الجهة', 'المكان', 'عدد الحضور'];
            const rows = list.map(w => {
              const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : (w.attendeeCount || 0);
              return [toEnDigits(w.date || ''), w.title || '', w.trainer || '', w.location || 'قاعة الجمعية', toEnDigits(String(count))];
            });
            downloadNativeExcel(headers, rows, `كشف_التدريب_${todayISO()}`, 'التدريب');
            showToast('تم تصدير كشف التدريب (.xlsx)');
          });
        });
        document.getElementById('printWorkshopsListBtn').addEventListener('click', () => {
          const list = getFilteredWorkshops();
          if (!list.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
          const rowsHtml = list.map((w, idx) => {
            const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : (w.attendeeCount || 0);
            return `<tr><td class="num-en text-center">${idx + 1}</td><td class="num-en">${escapeHtml(toEnDigits(w.date || '-'))}</td><td>${escapeHtml(w.title || '-')}</td><td>${escapeHtml(w.trainer || '-')}</td><td>${escapeHtml(w.location || 'قاعة الجمعية')}</td><td class="num-en text-center">${toEnDigits(String(count))}</td></tr>`;
          }).join('');
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>كشف التدريب</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:10px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:11.5px;}thead{display:table-header-group;}tr{page-break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th.text-center,td.text-center{text-align:center!important;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;color:#0f172a;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - كشف التدريب والتدريب</h1><p class="meta">إجمالي السجلات: <span class="num-en">${toEnDigits(String(list.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><table><thead><tr><th class="text-center">#</th><th>التاريخ</th><th>اسم التدريب / النشاط</th><th>المدرب / الجهة</th><th>المكان</th><th class="text-center">الحضور</th></tr></thead><tbody>${rowsHtml}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1050,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); showToast('تم فتح نافذة الطباعة'); }
          else { triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `كشف_التدريب_${todayISO()}.html`); showToast('تم تحميل ملف الطباعة لفتحه وطباعته'); }
        });

        // Shared Names Picker Card Events
        document.getElementById('pickerSearchBtn').addEventListener('click', renderPickerTable);
        document.getElementById('pickerSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderPickerTable(); } });
        document.getElementById('pickerToggleImportBtn').addEventListener('click', () => { if (state.role !== 'admin') { showToast('عذراً: استيراد إكسل متاح للمدير فقط', false); return; } document.getElementById('pickerImportBox').classList.toggle('hidden'); });
        document.getElementById('pickerChooseFileBtn').addEventListener('click', () => document.getElementById('pickerExcelFileInput').click());
        document.getElementById('pickerExcelFileInput').addEventListener('change', async (e) => {
          const f = e.target.files[0]; if (!f) return;
          try { openExcelMappingModal(await readSpreadsheetFileToRows(f), 'picker'); }
          catch (err) { showToast('تعذر قراءة ملف الإكسل', false); }
          finally { e.target.value = ''; }
        });
        document.getElementById('pickerApplyPasteBtn').addEventListener('click', () => {
          const text = document.getElementById('pickerPasteInput').value.trim();
          if (!text) { showToast('يرجى لصق البيانات أو اختيار ملف أولاً', false); return; }
          const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
          applyPickerExcelRows(rowsArrayToParsedBeneficiaries(lines.map(l => l.includes('\t') ? splitDelimitedLine(l, '\t') : l.includes(',') ? splitDelimitedLine(l, ',') : splitDelimitedLine(l, ';'))));
        });
        document.getElementById('pickerExportExcelBtn').addEventListener('click', () => {
          const ids = Array.from(state.pickerTempSet);
          const targetLabel = state.pickerTarget === 'workshop' ? 'تدريب العمل' : state.pickerTarget === 'aid' ? 'المساعدة' : 'الحالات';
          const msg = ids.length > 0 ? `سيتم تصدير كشف ${targetLabel} (${ids.length} اسم محدد) بصيغة Excel (.xlsx). هل تود المتابعة؟` : 'لم يتم تحديد أسماء؛ سيتم تصدير نموذج فارغ بمثال توضيحي بصيغة Excel (.xlsx). هل تود المتابعة؟';
          openExportConfirmModal('تأكيد تصدير الكشف', msg, () => {
            const rows = ids.length > 0
              ? ids.map(id => { const b = state.beneficiaries.find(x => x.nationalId === id); return b ? beneficiaryToRow(b) : [id, '', '', '', '', '', '', '', '', '']; })
              : [['401928374', 'مثال: محمد إبراهيم النجار', '0599123456', '1982-04-15', 'متزوج', 6, 'ثانوي', 'حي الزيتون', 'سليم', '']];
            downloadNativeExcel(BENEFICIARY_HEADERS, rows, `كشف_الاسماء_${todayISO()}`, 'الأسماء المختارة');
            showToast('تم تصدير كشف الإكسل (.xlsx) بنجاح');
          });
        });
        document.getElementById('pickerSelectAllBtn').addEventListener('click', () => { getPickerFilteredList().forEach(b => state.pickerTempSet.add(b.nationalId)); renderPickerTable(); });
        document.getElementById('pickerClearAllBtn').addEventListener('click', () => { state.pickerTempSet.clear(); renderPickerTable(); });
        document.getElementById('pickerConfirmBtn').addEventListener('click', () => {
          if (state.pickerTarget === 'workshop') {
            state.wsSelectedIds = new Set(state.pickerTempSet);
            document.getElementById('wsAttendeeCount').value = state.wsSelectedIds.size;
            document.getElementById('wsSelectedCountText').textContent = String(state.wsSelectedIds.size);
          } else if (state.pickerTarget === 'aid') {
            state.aidSelectedIds = new Set(state.pickerTempSet);
            document.getElementById('aidBeneficiaryCount').value = state.aidSelectedIds.size;
            document.getElementById('aidSelectedCountText').textContent = String(state.aidSelectedIds.size);
          } else {
            const ids = Array.from(state.pickerTempSet);
            if (!ids.length) { showToast('يرجى اختيار أسرة واحدة على الأقل', false); return; }
            closeModal('namesPickerModal');
            state.needyPendingSendIds = ids;
            const count = document.getElementById('needyPendingCount');
            if (count) count.textContent = String(ids.length);
            openModal('needyDifficultyModal');
            return;
          }
          closeModal('namesPickerModal');
        });

        document.getElementById('profPrintBtn').addEventListener('click', () => printModalCard('profileModal', 'بطاقة معلومات المستفيد'));
        document.getElementById('profOpenDbCardBtn').addEventListener('click', openBeneficiaryDbCard);
        // Bulk import modal
        document.getElementById('importTabAid').addEventListener('click', () => setImportMode('aid_sheet'));
        document.getElementById('importTabBen').addEventListener('click', () => setImportMode('beneficiary_sheet'));
        document.getElementById('bulkDownloadTemplateBtn').addEventListener('click', () => {
          openExportConfirmModal('تأكيد تنزيل نموذج الإكسل', 'سيتم تنزيل ملف نموذج استيراد المستفيدين المعتمد بصيغة Excel (.xlsx). هل تود المتابعة؟', () => {
            downloadNativeExcel(BENEFICIARY_HEADERS, [['401928374', 'محمد إبراهيم النجار', '0599123456', '1982-04-15', 'متزوج', 6, 'ثانوي', 'حي الزيتون', 'سليم', '']], 'نموذج_استيراد_المستفيدين', 'نموذج البيانات');
            showToast('تم تنزيل نموذج الإكسل المعتمد (.xlsx)');
          });
        });
        document.getElementById('bulkChooseFileBtn').addEventListener('click', () => document.getElementById('bulkCsvFileInput').click());
        document.getElementById('bulkCsvFileInput').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { openExcelMappingModal(await readSpreadsheetFileToRows(f), 'bulk'); } catch (err) { showToast('تعذر قراءة ملف الإكسل', false); } finally { e.target.value = ''; } });
        document.getElementById('excelMappingTableBody').addEventListener('change', (e) => {
          const sel = e.target.closest('[data-map-field]');
          if (!sel || !state.excelMappingContext) return;
          state.excelMappingContext.mapping[sel.dataset.mapField] = parseInt(sel.value, 10);
          renderExcelMappingPreview();
        });
        document.getElementById('confirmExcelMappingBtn').addEventListener('click', () => {
          const ctx = state.excelMappingContext;
          if (!ctx) return;
          if (ctx.mapping.nationalId < 0) { showToast('يرجى تحديد عمود «رقم الهوية» على الأقل قبل الاستيراد', false); return; }
          const parsed = buildParsedRowsFromMapping(ctx);
          if (!parsed.length) { showToast('لا توجد صفوف صالحة تحتوي على رقم هوية', false); return; }
          const target = ctx.target;
          state.excelMappingContext = null;
          closeModal('excelMappingModal');
          if (target === 'picker') {
            applyPickerExcelRows(parsed);
          } else {
            renderBulkPreview(parsed);
            executeBulkImport();
          }
        });
        document.getElementById('bulkPasteTextarea').addEventListener('input', parseBulkInput);
        document.getElementById('bulkConfirmBtn').addEventListener('click', executeBulkImport);

        // Reports
        document.getElementById('repModeTableBtn').addEventListener('click', () => setReportViewMode('table'));
        document.getElementById('repModeReportBtn').addEventListener('click', () => setReportViewMode('report'));
        document.getElementById('repPrevPageBtn').addEventListener('click', () => {
          if (state.repCurrentPage > 1) { state.repCurrentPage--; renderReportViews(state.filteredReportResults); }
        });
        document.getElementById('repNextPageBtn').addEventListener('click', () => {
          state.repCurrentPage++; renderReportViews(state.filteredReportResults);
        });
        document.getElementById('repDonorFilter').addEventListener('change', () => runAdvancedReport());

        // Self Registrations
        document.getElementById('selfRegSearchInput')?.addEventListener('input', (e) => {
          state.selfRegSearch = e.target.value || '';
          renderSelfRegistrationsView();
        });
        document.getElementById('selfRegSearchBtn')?.addEventListener('click', () => {
          state.selfRegSearch = document.getElementById('selfRegSearchInput')?.value || '';
          renderSelfRegistrationsView();
        });
        document.getElementById('resetSelfRegFiltersBtn')?.addEventListener('click', () => {
          const inp = document.getElementById('selfRegSearchInput');
          if (inp) inp.value = '';
          state.selfRegSearch = '';
          renderSelfRegistrationsView();
          showToast('تمت إعادة ضبط البحث والتصفية');
        });
        document.getElementById('selfRegModeTableBtn')?.addEventListener('click', () => setSelfRegViewMode('table'));
        document.getElementById('selfRegModeCardBtn')?.addEventListener('click', () => setSelfRegViewMode('cards'));
        document.getElementById('selfRegRefreshBtn')?.addEventListener('click', () => manualCloudSync(true));
        document.getElementById('exportSelfRegExcelBtn')?.addEventListener('click', () => {
          const list = getFilteredSelfRegistrations();
          if (!list.length) { showToast('لا توجد طلبات لتصديرها!', false); return; }
          openExportConfirmModal('تأكيد تصدير طلبات التسجيل الذاتي', `سيتم تصدير (${list.length} طلب) مع كافة تفاصيل الأسرة بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => exportSelfRegExcel(list));
        });
        document.getElementById('selfRegTableBody')?.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-selfreg-action]');
          if (!btn) return;
          const id = btn.dataset.selfregId;
          const action = btn.dataset.selfregAction;
          if (action === 'family') openSelfRegFamilyModal(id);
          else if (action === 'edit') openSelfRegEditModal(id);
        });
        document.getElementById('selfRegEditForm')?.addEventListener('submit', saveSelfRegEditForm);
        document.getElementById('selfRegEditWhatsapp')?.addEventListener('input', syncSelfRegWhatsappLink);
        document.getElementById('selfRegEditMaritalStatus')?.addEventListener('change', toggleSelfRegSpouseSection);
        document.querySelectorAll('input[name="selfRegHealthRadio"]').forEach(rad => rad.addEventListener('change', toggleSelfRegHealthDetails));
        document.getElementById('selfRegAddMemberBtn')?.addEventListener('click', () => addSelfRegMemberRow({}));
        document.getElementById('selfRegEditFamilyMembersList')?.addEventListener('click', (e) => {
          const row = e.target.closest('.selfreg-m-del')?.closest('.selfreg-member-row');
          if (!row) return;
          openConfirmModal('تحذير: تأكيد الحذف', 'هل تريد حذف هذا الفرد من بطاقة الأسرة؟ سيتم حفظ الحذف عند حفظ البطاقة.', () => {
            row.remove();
            const listEl = document.getElementById('selfRegEditFamilyMembersList');
            const hintEl = document.getElementById('selfRegNoMembersHint');
            if (listEl && hintEl) hintEl.classList.toggle('hidden', listEl.children.length > 0);
          });
        });
        document.getElementById('selfRegPrintBtn')?.addEventListener('click', () => {
          const modalEl = document.getElementById('selfRegEditModal');
          if (!modalEl) return;
          document.body.classList.add('printing-modal');
          modalEl.classList.add('print-target-modal');
          try { window.print(); } catch (e) {}
          setTimeout(() => {
            document.body.classList.remove('printing-modal');
            modalEl.classList.remove('print-target-modal');
          }, 500);
        });
        document.getElementById('printReportBtn').addEventListener('click', () => {
          const fullList = state.filteredReportResults || [];
          if (!fullList.length) {
            showToast('لا توجد نتائج للطباعة!', false); return;
          }
          const rowsHtml = fullList.map((b, idx) => {
            const userAids = state.aidRecords.filter(a => a.nationalId === b.nationalId).length;
            const userWs = state.workshops.filter(w => Array.isArray(w.attendeeIds) && w.attendeeIds.includes(b.nationalId)).length;
            return `<tr><td class="num-en text-center">${idx + 1}</td><td class="num-en">${escapeHtml(toEnDigits(b.nationalId))}</td><td>${escapeHtml(b.fullName)}</td><td class="num-en">${escapeHtml(toEnDigits(b.phone || '-'))}</td><td class="num-en text-center">${escapeHtml(b.familyCount || '-')}</td><td>${escapeHtml(b.education || '-')}</td><td>${escapeHtml(b.healthStatus || 'سليم')}</td><td class="num-en">${userAids} مساعدة</td><td class="num-en">${userWs} تدريب</td></tr>`;
          }).join('');
          const bodyHtml = `<table><thead><tr><th class="text-center">#</th><th>رقم الهوية</th><th>الاسم الكامل</th><th>الهاتف</th><th class="text-center">أفراد الأسرة</th><th>التعليم</th><th>الوضع الصحي</th><th>إجمالي المساعدات</th><th>برامج التدريب</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>تقرير المستفيدين</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:10px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;margin-top:8px;font-size:10.5px;}thead{display:table-header-group;}tr{page-break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th.text-center,td.text-center{text-align:center!important;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;color:#0f172a;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - تقرير المستفيدين</h1><p class="meta">إجمالي النتائج: <span class="num-en">${toEnDigits(String(fullList.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p>${bodyHtml}<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=950,height=750');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); showToast('تم فتح نافذة طباعة التقرير'); }
          else {
            triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `تقرير_المستفيدين_${todayISO()}.html`);
            showToast('تم تنزيل نسخة التقرير جاهزة للطباعة');
          }
        });
        ['repDateFrom', 'repDateTo'].forEach(id => document.getElementById(id).addEventListener('change', runAdvancedReport));
        document.getElementById('repFilterService').addEventListener('change', (e) => { highlightReportCard(e.target.value); runAdvancedReport(); });
        document.getElementById('repSearchBtn').addEventListener('click', () => runAdvancedReport());
        ['repFamilyMin', 'repFamilyMax', 'repCustomQuery'].forEach(id => document.getElementById(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runAdvancedReport(); } }));
        document.getElementById('resetReportFiltersBtn').addEventListener('click', () => {
          document.getElementById('repDateFrom').value = '';
          document.getElementById('repDateTo').value = '';
          document.getElementById('repFilterPresetTime').value = 'custom';
          document.getElementById('repFilterService').value = 'all';
          document.getElementById('repDonorFilter').value = 'all';
          document.getElementById('repFamilyMin').value = '';
          document.getElementById('repFamilyMax').value = '';
          document.getElementById('repCustomQuery').value = '';
          document.getElementById('repFilterPresetEduHealth').value = 'all';
          highlightReportCard('all');
          runAdvancedReport();
          showToast('تمت إعادة ضبط جميع الفلاتر');
        });
        document.getElementById('repFilterPresetTime').addEventListener('change', (e) => {
          const val = e.target.value, now = new Date(), today = todayISO(), fromEl = document.getElementById('repDateFrom'), toEl = document.getElementById('repDateTo');
          if (val === 'all') { fromEl.value = ''; toEl.value = ''; }
          else if (val === 'this_week') { const s = new Date(now); s.setDate(now.getDate() - now.getDay()); fromEl.value = s.toISOString().slice(0, 10); toEl.value = today; }
          else if (val === 'this_month') { fromEl.value = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10); toEl.value = today; }
          else if (val === 'last_month') { fromEl.value = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().slice(0, 10); toEl.value = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().slice(0, 10); }
          else if (val === 'last_3_months') { const s = new Date(now); s.setMonth(now.getMonth() - 3); fromEl.value = s.toISOString().slice(0, 10); toEl.value = today; }
          runAdvancedReport();
        });
        document.getElementById('repFilterPresetEduHealth').addEventListener('change', (e) => { document.getElementById('repCustomQuery').value = e.target.value === 'all' ? '' : e.target.value; runAdvancedReport(); });
        document.getElementById('exportReportExcelBtn').addEventListener('click', () => {
          if (!state.filteredReportResults.length) { showToast('لا توجد نتائج لتصديرها!', false); return; }
          openExportConfirmModal('تأكيد تصدير التقرير (Excel)', `سيتم تصدير نتائج التقرير المفلتر (${state.filteredReportResults.length} سجل) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => exportFilteredReport(false));
        });

        document.getElementById('exportBackupBtn').addEventListener('click', () => {
          openExportConfirmModal('تأكيد تصدير النسخة الاحتياطية', `سيتم تصدير نسخة احتياطية كاملة بصيغة JSON تشمل (${state.beneficiaries.length} مستفيد، ${state.aidRecords.length} مساعدة، ${state.workshops.length} تدريب). هل تود المتابعة؟`, exportBackup);
        });
        document.getElementById('importBackupBtn').addEventListener('click', () => document.getElementById('importJsonFile').click());
        document.getElementById('importJsonFile').addEventListener('change', importBackup);

        const backupTitleTrigger = document.getElementById('backupTitleSecretTrigger');
        const clearDatabaseWarning = document.getElementById('clearDatabaseWarning');
        let backupTitleClickCount = 0;
        let backupTitleClickTimer = null;
        const closeClearDatabaseWarning = () => closeModal('clearDatabaseWarning');
        backupTitleTrigger.addEventListener('click', () => {
          if (!state.currentUser || state.currentUser.role !== 'admin') return;
          backupTitleClickCount += 1;
          if (backupTitleClickTimer) clearTimeout(backupTitleClickTimer);
          backupTitleClickTimer = setTimeout(() => { backupTitleClickCount = 0; }, 1800);
          if (backupTitleClickCount >= 5) {
            backupTitleClickCount = 0;
            clearTimeout(backupTitleClickTimer);
            openModal('clearDatabaseWarning');
            document.getElementById('cancelClearDatabaseBtn').focus();
          }
        });
        document.getElementById('cancelClearDatabaseBtn').addEventListener('click', closeClearDatabaseWarning);
        clearDatabaseWarning.addEventListener('click', event => { if (event.target === clearDatabaseWarning) closeClearDatabaseWarning(); });
        document.getElementById('manualCloudSyncBtn').addEventListener('click', () => manualCloudSync(true));

        async function clearLocalCacheAndReload({ preserveAccount = true } = {}) {
          clearTimeout(stateSaveTimer);
          stateSavePending = queueChangesOnSave = false;
          await stateSaveRunning;
          const db = await openOfflineDB();
          const currentAccount = preserveAccount ? state.currentUser : null;
          await new Promise((resolve, reject) => {
            const tx = db.transaction(['app_data', 'sync_queue'], 'readwrite');
            const appData = tx.objectStore('app_data');
            appData.clear();
            tx.objectStore('sync_queue').clear();
            if (currentAccount) appData.put({ key: 'usersList', value: [currentAccount] });
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error || new Error('تعذر مسح الكاش المحلي'));
            tx.onabort = () => reject(tx.error || new Error('أُلغيت عملية مسح الكاش المحلي'));
          });
          Object.keys(localStorage).filter(key => key.startsWith(LS_PREFIX)).forEach(key => localStorage.removeItem(key));
          window.location.reload();
        }
        document.getElementById('clearLocalCacheBtn').addEventListener('click', event => {
          const button = event.currentTarget;
          if (!state.currentUser || state.currentUser.role !== 'admin') { showToast('هذا الإجراء متاح لمدير النظام فقط', false); return; }
          openConfirmModal('تحذير: تأكيد الحذف', 'سيتم حذف البيانات المحلية وأي تغييرات لم تُزامن بعد من هذا المتصفح. هل تريد المتابعة؟', async () => {
            button.disabled = true; button.textContent = 'جارٍ مسح الكاش المحلي...';
            try { await clearLocalCacheAndReload(); }
            catch (error) { button.disabled = false; button.textContent = 'مسح الكاش المحلي فقط'; showToast('تعذر مسح الكاش المحلي', false); }
          });
        });
        document.getElementById('clearCloudDatabaseBtn').addEventListener('click', event => {
          const button = event.currentTarget;
          if (!state.currentUser || state.currentUser.role !== 'admin') { showToast('هذا الإجراء متاح لمدير النظام فقط', false); return; }
          if (!navigator.onLine || !cloudClient) { showToast('يتطلب حذف قاعدة السحابة اتصالاً بالإنترنت', false); return; }
          openConfirmModal('تحذير: تأكيد الحذف', 'سيتم تنزيل نسخة احتياطية ثم حذف بيانات السحابة والبرنامج، مع الاحتفاظ بالحسابين الأساسيين. هل تريد المتابعة؟', async () => {
            button.disabled = true; button.textContent = 'جارٍ تجهيز النسخة الاحتياطية...';
            try {
              const synced = await syncFromCloud();
              if (!synced) throw new Error('تعذرت مزامنة البيانات قبل النسخ الاحتياطي');
              exportBackup();
              button.textContent = 'تم تنزيل النسخة؛ جارٍ حذف البيانات السحابية...';
              for (const table of SUPABASE_TABLES.filter(name => name !== 'app_users')) {
                const pk = CLOUD_TABLES[table].pk;
                const result = await cloudClient.from(table).delete().not(pk, 'is', null);
                if (result.error) throw result.error;
              }
              let users = await cloudClient.from('app_users').select('id,username');
              if (users.error) users = await cloudClient.from('app_users').select('*');
              if (users.error) throw users.error;
              let preserveAccount = true;
              for (const user of (users.data || [])) {
                const isDefault = user.username === 'admin' || user.username === 'employee' || user.id === 'USR-ADMIN-1' || user.id === 'USR-EMP-1';
                if (!isDefault) {
                  const removed = await cloudClient.from('app_users').delete().eq('id', user.id);
                  if (removed.error) throw removed.error;
                  if (user.id === state.currentUser?.id) preserveAccount = false;
                }
              }
              await clearLocalCacheAndReload({ preserveAccount });
            } catch (error) {
              console.error('Cloud database cleanup failed:', error);
              button.disabled = false;
              button.innerHTML = '<span class="block text-sm">نسخة احتياطية ثم حذف بيانات السحابة والبرنامج</span><span class="block text-[11px] text-rose-800 mt-1">يتطلب اتصالاً بالإنترنت وصلاحية المدير. سيُنزل نسخة كاملة أولاً، ثم تُحذف بيانات الجداول ويُحتفظ بحساب admin وemployee الأساسيين.</span>';
              showToast('تعذر إكمال حذف قاعدة السحابة؛ تحقق من صلاحيات Supabase واتصال الإنترنت', false);
            }
          });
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
        setSelfRegViewMode(mode, false);
        setReportViewMode(mode === 'cards' ? 'report' : 'table');
        if (render) renderActiveTab();
      }

      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      window.addEventListener('DOMContentLoaded', async () => {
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
      });
    })();
  
