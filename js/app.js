// Main application coordinator: state, authentication, navigation, dashboard, and module wiring
(function () {
  'use strict';

  const coreUtils = window.__tamkeenCore?.utils;
  const createStorage = window.__tamkeenCore?.storage;
  const createCloud = window.__tamkeenCore?.cloud;

  async function initializeManager(modules) {
    const {
      initTamkeenPWA, initTamkeenTheme, ensureXlsxLoaded, ensureQrCodeLoaded,
      toEnDigits, cleanDigits, isValidNationalID, isValidPhone,
      normalizePersonHealth, normalizeSpouses, normalizeFamilyMembers,
      computeFamilyCount, extractAllRecordNationalIds,
      normAr, escapeHtml, todayISO, formatIsoDate, nowDateTimeEn,
      calculateAge, hashPassword, normalizeCampaigns, normalizeChildrenArr,
      triggerDownload, buildPrintDocumentHtml, openPrintWindow,
      createPaginationManager, createPwaInstallManager,
      renderThreeDotsBtn, closeGlobalActionMenu, openGlobalActionMenu,
      initSplitDateDropdowns, getResponsiveViewMode, setToolDrawerExpanded, resetToolDrawers,
    } = coreUtils;

    initTamkeenPWA();
    initTamkeenTheme();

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
      records: QATAR_TAB_THEME,
      'my-requests': QATAR_TAB_THEME, users: QATAR_TAB_THEME, backup: QATAR_TAB_THEME
    };

    const STANDARD_EDUS = ['بكالوريوس', 'دبلوم', 'ثانوي', 'أساسي/إعدادي', 'ابتدائي', 'أمي', 'دراسات عليا'];
    const DEFAULT_LOOKUPS = {
      health: ['سليم', 'مرض مزمن', 'إعاقة حركية', 'إعاقة بصرية/سمعية', 'احتياج رعاية خاصة'],
      education: ['أمي', 'ابتدائي', 'أساسي/إعدادي', 'ثانوي', 'دبلوم', 'بكالوريوس', 'دراسات عليا'],
      aidType: ['عينية', 'مادية', 'طرد غذائي', 'كفالة يتيم', 'دواء وعلاج', 'كسوة'],
      marital: ['متزوج', 'أرمل', 'مطلق', 'أعزب', 'مهجور'],
      difficulty: ['شديدة الصعوبة', 'متوسطة الصعوبة', 'بسيطة / متابعة'],
      location: ['قاعة الجمعية الرئيسي', 'مختبر الحاسوب - قاعة الجمعية', 'المركز المجتمعي'],
      donorType: ['مؤسسة خيرية', 'متبرع فردي', 'جمعية أهلية'],
      workshopTitle: [],
      region: [],
      illness: []
    };
    const WELCOME_CONFIG = {
      message: 'مرحباً بكم في منصة التمكين المجتمعي لإدارة المساعدات والتدريب والحالات الميدانية.',
      siteUrl: 'https://jalalhmd002-collab.github.io/mwaten/'
    };

    const state = {
      beneficiaries: [], aidRecords: [], pendingRequests: [],
      bellMessages: new Map(), selfRegistrations: [],
      auditLogs: [], usersList: [], managerWorkspaces: [], campaignLinks: [],
      currentUser: null, syncQueueCount: 0, isSyncing: false,
      workshops: [], aidTemplates: [], trainers: [], needyFamilies: [], donors: [],
      donorsViewMode: 'table', viewingDonorId: null, needyViewMode: 'table',
      needyPendingSendIds: [], customLookups: JSON.parse(JSON.stringify(DEFAULT_LOOKUPS)),
      addonsSubTab: 'aid', role: null, currentTab: 'dashboard', recordsSection: 'admin-actions',
      benViewMode: 'table', aidViewMode: 'table', workshopViewMode: 'table', reportViewMode: 'table',
      activeReportCard: 'all', selectedBeneficiaryIds: new Set(), selectedNeedyIds: new Set(),
      displayedBeneficiaries: [], filteredReportResults: [], viewingProfileId: null,
      viewingAidId: null, viewingWorkshopId: null, pendingConfirmAction: null,
      pendingExportAction: null,
      excelMappingContext: null, wsSelectedIds: new Set(), aidSelectedIds: new Set(),
      pickerTarget: 'workshop', pickerTempSet: new Set(), pickerInitialSelected: new Set(),
      toastTimer: null
    };

    const AUDIT_LOG_LIMIT = 500;
    const SESSION_STORAGE_KEY = 'tamkeen_manager_session_v1';
    let pendingPasswordChange = null;
    let authGeneration = 0;
    const campaignEditor = { userId: null, managerId: null, dirty: false, busy: false };
    let announcementRevision = 0;
    let citizenNotifications = [];
    let renderedBellMessages = '';
    let clearedBellView = null;
    let selfRegCardSnapshot = null;
    let activeTabRenderFrame = null;

    const listFilters = {
      benPaginationBar: ['benRegionFilter', 'beneficiarySearchInput', 'benFilterCampaign', 'benFilterHealth', 'benFilterEdu', 'benFilterCreatedBy', 'benFilterFamilyMin', 'benFilterFamilyMax', 'beneficiariesUserFilter'],
      aidPaginationBar: ['aidSearchInput', 'aidTypeFilter', 'aidSourceFilter', 'aidUserFilter'],
      workshopPaginationBar: ['wsSearchInput', 'workshopsUserFilter'],
      needyPaginationBar: ['needyRegionFilter', 'needySearchInput', 'needyDifficultyFilter', 'needyUserFilter'],
      donorPaginationBar: ['donorSearchInput', 'donorTypeFilter', 'donorsUserFilter'],
      approvalsPaginationBar: ['approvalsStatusFilter'],
      myRequestsPaginationBar: ['myReqStatusFilter'],
      adminActionsPaginationBar: ['adminActionsTimeFilter', 'adminActionsSearchInput'],
      auditPaginationBar: ['auditSearchInput', 'auditActionFilter'],
      repPaginationBar: ['repDateFrom', 'repDateTo', 'repFilterService', 'repDonorFilter', 'repFamilyMin', 'repFamilyMax', 'repCustomQuery', 'repFilterPresetTime', 'repFilterPresetEduHealth'],
      pickerPaginationBar: ['pickerSearchInput']
    };

    const pagination = createPaginationManager({
      pageSize: 50,
      listFilters,
      getAuthGeneration: () => authGeneration
    });
    const { getListPage, bindLiveListSearch, renderPagedMarkup } = pagination;

    function showToast(msg, isSuccess = true) {
      const toast = document.getElementById('toast');
      document.getElementById('toastMsg').textContent = isSuccess ? toEnDigits(msg) : msg;
      document.getElementById('toastIcon').textContent = isSuccess ? '✓' : '✕';
      document.getElementById('toastIcon').className = isSuccess ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold';
      toast.className = `fixed top-4 left-1/2 -translate-x-1/2 z-[10001] bg-white border border-slate-200 border-t-4 text-xs px-4 py-2.5 rounded-2xl shadow-xl transition duration-300 flex items-center gap-2 ${isSuccess ? 'border-t-emerald-600 text-slate-900' : 'border-t-rose-600 text-rose-800'}`;
      if (state.toastTimer) clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => toast.classList.add('hidden'), 3800);
    }

    const pwaInstall = createPwaInstallManager({ showToast });
    const { updatePwaInstallVisibility, triggerPwaInstallFlow, initPwaInstallListeners } = pwaInstall;
    initPwaInstallListeners();

    function capAuditLogs() {
      if (state.auditLogs.length <= AUDIT_LOG_LIMIT) return;
      state.auditLogs.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
      state.auditLogs.length = AUDIT_LOG_LIMIT;
    }

    function redactOtherPasswordHashes() {
      for (const user of state.usersList) {
        user.passwordHash = '';
        delete user.password_hash;
      }
    }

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
      return `<span class="super-admin-only manager-user-badge inline-block rounded-full border border-sky-300 text-sky-700 px-2 py-0.5 text-xs font-semibold">المستخدم: <bdi>${escapeHtml(getManagerDisplayName(managerId))}</bdi></span>`;
    }
    function getManagerFilterValue(id) {
      if (!isSuperAdmin()) return '';
      const select = document.getElementById(id);
      const users = new Map([['main', getManagerDisplayName('main')]]);
      for (const user of state.usersList) {
        if (user.isActive === false) continue;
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
    function canManageCitizenRequests() {
      return state.role === 'admin';
    }
    function stampWorkspaceManagerId() {
      const mgrId = getActiveManagerId();
      ['beneficiaries', 'aidRecords', 'workshops', 'needyFamilies', 'donors', 'aidTemplates', 'trainers', 'pendingRequests', 'auditLogs', 'campaignLinks'].forEach(key => {
        (state[key] || []).forEach(item => {
          if (item && typeof item === 'object' && !item.managerId) item.managerId = mgrId;
        });
      });
    }

    // Storage & Cloud initialization (cross-referenced via late-bound getters)
    let cloud;
    const storage = createStorage({
      state,
      DEFAULT_LOOKUPS,
      capAuditLogs,
      redactOtherPasswordHashes,
      nowDateTimeEn,
      getAuthGeneration: () => authGeneration,
      cloudPick: window.__tamkeenCore.cloudHelpers.cloudPick,
      getActiveManagerId,
      mergeBellMessageRows,
      rememberBellMessages,
      getCloudStateBaseline: () => cloud?.cloudStateBaseline ?? null,
      getCloudStateRows: (snap) => cloud.cloudStateRows(snap),
      queueStateDiff: (...args) => cloud.queueStateDiff(...args),
    });

    const {
      LS_PREFIX, BELL_MESSAGES_KEY, lsSetSafe, lsGetSafe, openOfflineDB, idbGet, idbSet,
      idbEnqueue, saveStateToIndexedDB, flushPendingStateSave, loadStateFromIndexedDB, markQueuedSnapshotSynced
    } = storage;

    function persistAll() {
      stampWorkspaceManagerId();
      storage.bumpLocalEditRevision();
      saveStateToIndexedDB({ queueChanges: cloud.cloudSyncInitialized || cloud.cloudStateBaseline !== null });
      return true;
    }

    function recordAuditLog(actionType, entityType, entityId, summary) {
      const actor = state.currentUser || { id: 'system', fullName: 'النظام', role: state.role };
      state.auditLogs.unshift({
        id: 'AUD-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        actionType, entityType, entityId: String(entityId || ''),
        summary: toEnDigits(summary), actorId: actor.id, actorName: actor.fullName,
        actorRole: actor.role,
        createdAt: nowDateTimeEn()
      });
      capAuditLogs();
      persistAll();
    }

    // Navigation & Modals
    const modalsMgr = modules.modals({
      initSplitDateDropdowns,
      syncAllDynamicDropdowns: () => syncAllDynamicDropdowns(),
      syncAddonsQuickInputs: () => syncAddonsQuickInputs?.(),
      updateRoleUI: (root) => updateRoleUI(root)
    });
    const { mountModal, mountInlinePanels, registerModalBinder } = modalsMgr;

    function syncOpenModalClass() {
      const authenticated = document.body.hasAttribute('data-authenticated');
      const selector = authenticated ? '.modal-backdrop:not(.hidden, [hidden])' : '#loginScreen:not(.hidden, [hidden])';
      const isOpen = Array.from(document.querySelectorAll(selector)).some(el => !el.closest('.hidden, [hidden]'));
      document.documentElement.classList.toggle('has-open-modal', isOpen);
    }

    const modalHistory = new Map();
    const tabHistory = [];
    let choices;
    function returnOnBack(id, restore) {
      if (modalHistory.has(id)) modalHistory.set(id, restore);
    }
    function openModal(id) {
      mountModal(id);
      const el = document.getElementById(id);
      if (!el) return;
      modalHistory.delete(id);
      modalHistory.set(id, null);
      choices?.prepare(el);
      el.classList.remove('hidden');
      syncOpenModalClass();
      el.querySelectorAll('.overflow-y-auto, .overflow-auto').forEach(container => { container.scrollTop = 0; });
    }

    function closeModal(id) {
      modalHistory.delete(id);
      if (id === 'customSelectModal') choices?.clear();
      const el = document.getElementById(id);
      if (el) {
        el.classList.add('hidden');
        el.querySelectorAll('.list-pagination').forEach(bar => {
          bar.hidden = true;
          pagination.listPages.delete(bar);
        });
      }
      syncOpenModalClass();
      if (id === 'addUserModal') { const p = document.getElementById('newUserGroupPassword'); if (p) p.value = ''; }
      if (id === 'changePasswordModal') { const p = document.getElementById('editUserGroupPassword'); if (p) p.value = ''; }
      if (id === 'confirmDeleteModal') state.pendingConfirmAction = null;
      if (id === 'confirmExportModal') state.pendingExportAction = null;
      if (id === 'profileModal') state.viewingProfileId = null;
      if (id === 'selfRegEditModal') selfRegCardSnapshot = null;
      if (id === 'aidViewModal') state.viewingAidId = null;
      if (id === 'workshopViewModal') state.viewingWorkshopId = null;
      if (id === 'excelMappingModal') state.excelMappingContext = null;
    }

    const CONFIRM_MODAL_THEMES = {
      danger: {
        btn: 'app-btn border border-rose-600 text-rose-700',
        cardBorder: 'border-t-rose-600',
        icon: 'w-12 h-12 mx-auto bg-rose-100 text-rose-600 rounded-full flex items-center justify-center'
      },
      warning: {
        btn: 'app-btn border border-amber-500 text-amber-800 bg-amber-50 hover:bg-amber-100',
        cardBorder: 'border-t-amber-500',
        icon: 'w-12 h-12 mx-auto bg-amber-100 text-amber-700 rounded-full flex items-center justify-center'
      },
      success: {
        btn: 'app-btn border border-emerald-600 text-emerald-800 bg-emerald-50 hover:bg-emerald-100',
        cardBorder: 'border-t-emerald-600',
        icon: 'w-12 h-12 mx-auto bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center'
      }
    };

    function openConfirmModal(title, msg, onConfirm, confirmLabel = 'نعم، احذف', tone = 'danger') {
      const theme = CONFIRM_MODAL_THEMES[tone] || CONFIRM_MODAL_THEMES.danger;
      const modalEl = document.getElementById('confirmDeleteModal');
      const cardEl = modalEl?.querySelector('.modal-card');
      const iconEl = cardEl?.querySelector('.rounded-full');
      const btnEl = document.getElementById('confirmDeleteExecuteBtn');
      if (btnEl) {
        btnEl.textContent = confirmLabel;
        btnEl.className = theme.btn;
      }
      if (cardEl) {
        cardEl.classList.remove('border-t-rose-600', 'border-t-amber-500', 'border-t-emerald-600');
        cardEl.classList.add(theme.cardBorder);
      }
      if (iconEl) iconEl.className = theme.icon;
      document.getElementById('confirmDeleteTitle').textContent = title || 'تحذير: تأكيد الحذف';
      document.getElementById('confirmDeleteMsg').textContent = toEnDigits(msg || 'هل أنت متأكد؟');
      state.pendingConfirmAction = onConfirm;
      openModal('confirmDeleteModal');
      document.querySelector('#confirmDeleteModal [data-close-modal]')?.focus({ preventScroll: true });
    }

    // Welcome QR (lazy loads qrcode.min.js only when opened)
    function getManagerPortalUrl() {
      const base = WELCOME_CONFIG.siteUrl || 'https://jalalhmd002-collab.github.io/mwaten/';
      return `${base}?m=${encodeURIComponent(getActiveManagerId())}`;
    }
    function updateWelcomeShareHref() {
      const waBtn = document.getElementById('welcomeWhatsappShareBtn');
      if (waBtn) {
        waBtn.href = 'https://wa.me/?text=' + encodeURIComponent(
          'بوابة التسجيل الذاتي وتحديث بيانات الأسر - منصة التمكين المجتمعي:\n' + getManagerPortalUrl());
      }
    }
    function drawQrIntoBox(qrEl, targetUrl) {
      qrEl.innerHTML = '';
      try {
        new window.QRCode(qrEl, {
          text: targetUrl, width: 320, height: 320,
          colorDark: '#0f172a', colorLight: '#ffffff',
          correctLevel: window.QRCode.CorrectLevel.M
        });
      } catch {
        qrEl.innerHTML = '<span class="text-xs text-slate-500">تعذر توليد الباركود</span>';
      }
    }
    function renderWelcomeQr() {
      const qrEl = document.getElementById('welcomeQrContainer');
      if (!qrEl) return;
      const targetUrl = getManagerPortalUrl();
      if (typeof window.QRCode !== 'undefined') {
        drawQrIntoBox(qrEl, targetUrl);
        return;
      }
      qrEl.innerHTML = '<span class="text-xs text-slate-500">جارٍ تجهيز الباركود...</span>';
      ensureQrCodeLoaded().then(() => {
        if (!document.getElementById('welcomeModal')?.classList.contains('hidden')) {
          drawQrIntoBox(qrEl, getManagerPortalUrl());
        }
      }).catch(() => {
        qrEl.innerHTML = '<span class="text-xs text-slate-500">تعذر تحميل مكتبة الباركود</span>';
      });
    }
    function renderWelcomeDetails() {
      const id = getActiveManagerId();
      const workspace = state.managerWorkspaces.find(w => String(w.managerId) === id);
      const region = workspace?.regionName?.trim() || state.currentUser?.regionName?.trim();
      document.getElementById('welcomeRegion').textContent = id === 'main' ? 'الإدارة العامة' : region || 'بوابة تسجيل المواطنين';
      const item = id !== 'main' && admin.ownerAnnouncement(id);
      const message = item?.topicTitle?.trim() || '';
      const box = document.getElementById('welcomeAnnouncement');
      const link = document.getElementById('welcomeAnnouncementLink');
      document.getElementById('welcomeAnnouncementText').textContent = message;
      box.hidden = !message;
      link.hidden = true;
      link.removeAttribute('href');
      if (message && item.externalLink) {
        try {
          const url = new URL(item.externalLink);
          if (['http:', 'https:'].includes(url.protocol)) {
            link.href = url.href;
            link.hidden = false;
          }
        } catch { /* Keep the text when an old link is invalid. */ }
      }
    }

    function openWelcomeModal() {
      if (!state.currentUser) return;
      renderWelcomeDetails();
      document.getElementById('welcomeCopyLinkBtnText').textContent = 'نسخ الرابط';
      updateWelcomeShareHref();
      openModal('welcomeModal');
      renderWelcomeQr();
      const generation = authGeneration;
      void loadCampaignLinks().then(() => {
        if (generation === authGeneration && !document.getElementById('welcomeModal').classList.contains('hidden')) {
          renderWelcomeDetails();
        }
      });
    }

    // Bell archive helpers
    function mergeBellMessageRows(messages, rows) {
      let changed = false;
      if (!Array.isArray(rows)) return changed;
      for (const row of rows) {
        if (row?.requestType !== 'employee_note' || row.id == null || typeof row.newData?.noteContent !== 'string') continue;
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
      if (user?.role === 'employee') {
        return query.or(`request_type.neq.employee_note,submitted_by_id.eq.${JSON.stringify(String(user.id))}`);
      }
      if (isSuperAdmin()) return query.or('request_type.neq.employee_note,manager_id.eq.main,manager_id.is.null');
      if (canManageCitizenRequests()) return query;
      return query.neq('request_type', 'employee_note');
    }

    // Screen Navigation & Roles
    const ACTIVE_SCREEN_STORAGE_KEY = 'tamkeen_manager_active_screen_v1';

    function canVisitScreen(tabId) {
      if (!state.currentUser) return false;
      if (tabId === 'addons') return false;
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
          userId: state.currentUser.id, managerId: getActiveManagerId(),
          tabId: state.currentTab, recordsSection: state.recordsSection
        }));
      } catch {}
    }

    function restoredScreen() {
      try {
        const saved = JSON.parse(localStorage.getItem(ACTIVE_SCREEN_STORAGE_KEY));
        if (saved?.userId === state.currentUser?.id && saved.managerId === getActiveManagerId() && canVisitScreen(saved.tabId)) {
          if (saved.tabId === 'records' && Object.hasOwn(recordsSectionRenderers, saved.recordsSection)) return saved.recordsSection;
          return saved.tabId;
        }
      } catch {}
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

    function switchTab(tabId, fromBack = false) {
      if (tabId === 'campaign-links' || tabId === 'addons') tabId = 'dashboard';
      const legacySection = Object.hasOwn(recordsSectionRenderers, tabId) ? tabId : null;
      if (legacySection) tabId = 'records';
      if (!canVisitScreen(tabId)) tabId = 'dashboard';
      const tabChanged = state.currentTab !== tabId;
      if (tabChanged && !fromBack) {
        if (tabId === 'dashboard') tabHistory.length = 0;
        else {
          tabHistory.push(state.currentTab);
          if (tabHistory.length > 40) tabHistory.shift();
        }
      }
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
      if (activeTab && tabChanged && getResponsiveViewMode() === 'cards') resetToolDrawers(activeTab, true);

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

      const svcBtn = document.getElementById('navDropdownServicesBtn');
      const reqBtn = document.getElementById('navDropdownRequestsBtn');
      if (svcBtn) {
        const isSvc = ['beneficiaries', 'aid', 'workshops', 'needy', 'donors'].includes(tabId);
        svcBtn.classList.toggle('border-rose-900', isSvc); svcBtn.classList.toggle('text-rose-900', isSvc);
        svcBtn.classList.toggle('font-bold', isSvc); svcBtn.classList.toggle('border-transparent', !isSvc); svcBtn.classList.toggle('text-slate-700', !isSvc);
      }
      if (reqBtn) {
        const isReq = tabId === 'approvals';
        reqBtn.classList.toggle('border-rose-900', isReq); reqBtn.classList.toggle('text-rose-900', isReq);
        reqBtn.classList.toggle('font-bold', isReq); reqBtn.classList.toggle('border-transparent', !isReq); reqBtn.classList.toggle('text-slate-700', !isReq);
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
        btn.removeAttribute('aria-current');
      });
      const activeEmpBottom = document.getElementById(`nav-emp-bottom-${tabId}`);
      if (activeEmpBottom) {
        activeEmpBottom.setAttribute('aria-current', 'page');
        activeEmpBottom.classList.remove('border-transparent', 'text-slate-600');
        activeEmpBottom.classList.add(theme.mobileText, theme.desktopActive.split(' ')[0]);
      }

      if (tabId === 'records') showRecordsSection(legacySection || state.recordsSection);
      else scheduleActiveTabRender();
    }

    function updateRoleUI(root = document) {
      const isAdmin = state.role === 'admin';
      const superAdm = isSuperAdmin();
      if (root === document) {
        for (const id of ['exportSelfRegExcelBtn','exportDonorsBtn','exportAidListBtn','exportWorkshopsListBtn','needyExportExcelBtn','exportBeneficiariesBtn','benExportSelectedBtn','importSelfRegExcelBtn']) {
          document.getElementById(id)?.classList.toggle('hidden', !isAdmin);
        }
        const activeRoleText = document.getElementById('activeRoleText');
        if (activeRoleText) activeRoleText.textContent = state.currentUser ? state.currentUser.fullName : (isAdmin ? 'مدير النظام' : 'موظف');
        if (!superAdm) clearManagerFilters();
        document.getElementById('mobileMenuLogoutBtn')?.classList.toggle('hidden', !state.currentUser);
        document.getElementById('employeeBottomNav').classList.toggle('manager-nav', isAdmin);
        document.body.classList.add('pb-24', 'md:pb-6');
      }
      root.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hidden', !isAdmin));
      root.querySelectorAll('.super-admin-only').forEach(el => el.classList.toggle('hidden', !superAdm));
      root.querySelectorAll('.employee-only').forEach(el => el.classList.toggle('hidden', isAdmin));
      if (root === document) updatePendingBadges();
    }

    function scheduleActiveTabRender() {
      if (activeTabRenderFrame !== null) return;
      activeTabRenderFrame = requestAnimationFrame(() => {
        activeTabRenderFrame = null;
        if (!document.body.hasAttribute('data-authenticated')) return;
        if (cloud.initialCloudSyncPending && cloud.initialCloudSyncTimer === null) {
          const generation = authGeneration;
          cloud.initialCloudSyncTimer = setTimeout(() => {
            if (generation !== authGeneration || !cloud.cloudClient) return;
            cloud.startInitialCloudSync().catch(error => console.warn('Background cloud initialization failed:', error));
          }, 0);
        }
        renderActiveTab();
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
        case 'approvals': renderApprovalsView(); break;
        case 'records': recordsSectionRenderers[state.recordsSection]?.(); break;
        case 'my-requests': renderMyRequestsView(); break;
        case 'users': renderUsersView(); break;
        case 'backup': void cloud.refreshCloudStatus(); break;
      }
    }

    function refreshAllViews() {
      updatePendingBadges();
      scheduleActiveTabRender();
    }

    // Auth & Sessions
    function getSessionRole(user) {
      const main = (user.managerId || 'main') === 'main';
      return user.role === 'admin' || (!main && user.role === 'regional_manager') ? 'admin' : 'employee';
    }
    // The only authority for identity is the server. Cached profiles are display data.
    let sessionDeadline;
    let activeToken;
    function clearSavedLogin(token) {
      try {
        const raw = localStorage.getItem(SESSION_STORAGE_KEY);
        if (raw && JSON.parse(raw)?.token === token) localStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {}
    }
    window.addEventListener('storage', event => {
      if (activeToken && event.key === SESSION_STORAGE_KEY && event.oldValue) {
        try {
          if (JSON.parse(event.oldValue).token === activeToken) lockManagerApp();
        } catch {}
      }
    });
    async function openVerifiedSession(session) {
      if (!session || !/^[a-f0-9]{64}$/.test(session.token) ||
          !(Date.parse(session.expires_at) > Date.now()) || !cloud.supabaseClient) return false;
      const client = cloud.sessionClient(session.token);
      let result = await client.rpc('tamkeen_me');
      if (result.error && (!result.error.code || /^(?:5\d{2}|PGRST00[0-3])$/.test(result.error.code)) && navigator.onLine) {
        result = await client.rpc('tamkeen_me');
      }
      const { data, error } = result;
      if (error) throw error;
      if (!data?.id || !data.is_active || !data.manager_id || state.currentUser) return false;
      const account = cloud.fromCloudRow('app_users', data);
      try { sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session)); } catch {}
      await completeUserLogin(account, client);
      if (state.currentUser?.id !== account.id) return false;
      activeToken = session.token;
      clearTimeout(sessionDeadline);
      sessionDeadline = setTimeout(lockManagerApp, Math.max(0, Date.parse(session.expires_at) - Date.now()));
      return true;
    }

    let sessionRestoreInProgress = false;
    async function restoreSession() {
      if (sessionRestoreInProgress || state.currentUser) return;
      sessionRestoreInProgress = true;
      const errorBox = document.getElementById('loginErrorMsg');
      try {
        // Access to browser storage can differ between file URLs and HTTP origins.
        const readSession = storageName => {
          try { return JSON.parse(window[storageName].getItem(SESSION_STORAGE_KEY) || 'null'); }
          catch { return null; }
        };
        const session = readSession('sessionStorage') || readSession('localStorage');
        if (!cloud.isCloudSyncEnabled()) {
          if (session?.localOffline && session.user) await completeUserLogin(session.user, null);
          return;
        }
        if (!cloud.supabaseClient) throw new Error('تعذر تحميل مكتبة Supabase. تحقق من الاتصال ثم أعد تحميل الصفحة.');
        if (!session || session.localOffline) return;
        if (!navigator.onLine) throw new Error('الجهاز غير متصل بالإنترنت. ستتم إعادة محاولة استعادة الجلسة عند عودة الاتصال.');
        if (await openVerifiedSession(session)) {
          errorBox.classList.add('hidden');
        } else {
          try { sessionStorage.removeItem(SESSION_STORAGE_KEY); } catch {}
          clearSavedLogin(session.token);
          throw new Error('انتهت الجلسة أو لم تعد صالحة. سجّل الدخول من جديد.');
        }
      } catch (error) {
        if (state.currentUser) return;
        const network = error?.code === '' || /fetch|network|load failed/i.test(error?.message || '');
        errorBox.textContent = network
          ? (location.protocol === 'file:'
            ? 'تعذر التحقق من الجلسة من الملف المحلي. افتح التطبيق عبر localhost وأعد المحاولة.'
            : 'تعذر الاتصال بخدمة التحقق من الجلسة. أعد المحاولة عند عودة الاتصال.')
          : error instanceof Error ? error.message
          : `تعذر التحقق من الجلسة${/^[A-Z0-9]{3,10}$/.test(error?.code || '') ? ' (' + error.code + ')' : ''}.`;
        errorBox.classList.remove('hidden');
      } finally {
        sessionRestoreInProgress = false;
        void cloud.refreshCloudStatus();
      }
    }

    const rememberBtn = document.getElementById('rememberLogin');
    function setRememberLogin(enabled) {
      rememberBtn.setAttribute('aria-pressed', String(enabled));
      document.getElementById('rememberLoginMark').textContent = enabled ? '✓' : '○';
      rememberBtn.classList.toggle('bg-rose-100', enabled);
    }

    async function signIn(username, password, replacement = null, remember = false, fromBrowser = false) {
      if (!cloud.isCloudSyncEnabled()) {
        const existing = state.usersList.find(u => String(u.username || '').trim().toLowerCase() === username.toLowerCase());
        const localUser = existing ? { ...existing, isActive: true } : {
          id: 'local-admin',
          username,
          fullName: username === 'admin' ? 'المدير العام (وضع محلي)' : `${username} (وضع محلي)`,
          role: 'admin',
          managerId: 'main',
          isActive: true,
          localOnly: true
        };
        await completeUserLogin(localUser, null);
        const localSession = { localOffline: true, user: localUser, createdAt: Date.now() };
        try {
          sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(localSession));
          if (remember) localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(localSession));
          else localStorage.removeItem(SESSION_STORAGE_KEY);
        } catch {}
        return;
      }
      if (!navigator.onLine) throw new Error('يلزم الاتصال بالإنترنت للتحقق من الحساب.');
      if (!cloud.supabaseClient) throw new Error('تعذر تحميل مكتبة Supabase. أعد تحميل الصفحة.');
      const { data, error } = await cloud.supabaseClient.rpc('tamkeen_login', {
        p_username: username, p_password: password, p_replacement: replacement
      });
      if (error) throw new Error(location.protocol === 'file:' && !error.code
        ? 'تعذر الوصول إلى خدمة تسجيل الدخول من الملف المحلي. جرّب فتح التطبيق عبر localhost.'
        : 'تعذر الاتصال بخدمة تسجيل الدخول الآمنة.');
      if (data?.reason === 'change_required') {
        pendingPasswordChange = { username, remember };
        document.getElementById('loginForm').reset();
        document.getElementById('loginForm').hidden = true;
        document.getElementById('initialPasswordForm').hidden = false;
        document.getElementById('initialNewPassword').focus();
        return;
      }
      if (data?.reason === 'rate_limited') throw new Error('تجاوزت عدد المحاولات المسموح به. حاول بعد 15 دقيقة.');
      if (!data?.ok) throw new Error('تحقق من اسم المستخدم وكلمة المرور وحالة الحساب.');
      const session = { token: data.token, expires_at: data.expires_at };
      if (!await openVerifiedSession(session)) {
        throw new Error('تعذر التحقق من جلسة الحساب.');
      }
      try {
        if (remember) localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
        else localStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        if (remember) showToast('تعذّر حفظ الجلسة على هذا الجهاز.', false);
      }
      if (remember && !fromBrowser && window.PasswordCredential && navigator.credentials?.store) {
        try {
          const credential = new PasswordCredential({ id: username, password: replacement || password });
          await navigator.credentials.store(credential);
        } catch {
          showToast('تعذّر حفظ كلمة المرور في المتصفح.', false);
        }
      }
    }

    async function handleLoginSubmit(e) {
      e.preventDefault();
      const submit = document.getElementById('loginSubmitBtn');
      if (submit.disabled || state.currentUser || pendingPasswordChange) return;
      const errEl = document.getElementById('loginErrorMsg');
      errEl.classList.add('hidden');
      const nameField = document.getElementById('loginUsername');
      const passwordField = document.getElementById('loginPassword');
      const username = nameField.value.trim();
      const remember = rememberBtn.getAttribute('aria-pressed') === 'true';
      submit.disabled = rememberBtn.disabled = true;
      try {
        if (!username) throw new Error('أدخل اسم المستخدم.');
        if (passwordField.value) {
          await signIn(username, passwordField.value, null, remember);
        } else {
          let saved;
          if (window.PasswordCredential && navigator.credentials?.get) {
            try {
              saved = await navigator.credentials.get({ password: true, mediation: 'required' });
            } catch { /* Manual login remains available. */ }
          }
          if (nameField.value.trim() !== username || passwordField.value || state.currentUser) return;
          if (saved?.type !== 'password' || !saved.password || saved.id.trim().toLowerCase() !== username.toLowerCase()) {
            passwordField.focus();
            throw new Error('لم يتم اختيار بيانات محفوظة لهذا الحساب. أدخل كلمة المرور.');
          }
          await signIn(username, saved.password, null, remember, true);
        }
      } catch (error) {
        errEl.textContent = error.message;
        errEl.classList.remove('hidden');
      } finally { submit.disabled = rememberBtn.disabled = false; }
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
      const { username, remember } = pendingPasswordChange;
      const password = document.getElementById('initialNewPassword').value;
      const errorBox = document.getElementById('initialPasswordError');
      if (password.trim().length < 6 || password.trim() === '123456' || password !== document.getElementById('initialConfirmPassword').value) {
        errorBox.textContent = 'أدخل كلمة مرور مطابقة في الحقلين بطول 6 أحرف على الأقل، وتجنب 123456.';
        errorBox.hidden = false;
        return;
      }
      const cancel = document.getElementById('initialPasswordCancelBtn');
      submit.disabled = cancel.disabled = true;
      errorBox.hidden = true;
      try {
        await signIn(username, '123456', password, remember);
      } catch {
        errorBox.textContent = 'تعذر تأكيد حفظ كلمة المرور الجديدة. أعد المحاولة أو ارجع إلى تسجيل الدخول.';
        errorBox.hidden = false;
      } finally {
        submit.disabled = cancel.disabled = false;
      }
    }

    async function completeUserLogin(userObj, client) {
      const generation = ++authGeneration;
      cloud.clearInitialCloudSync();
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
      if (userObj.role !== 'employee' && getSessionRole(userObj) !== 'admin') {
        lockManagerApp();
        showToast('تعذر تحديد منطقة الحساب. راجع المشرف العام.', false);
        return;
      }
      state.currentUser = userObj;
      storage.selectWorkspace(getActiveManagerId(), isSuperAdmin());
      for (const selection of [state.selectedBeneficiaryIds, state.selectedNeedyIds, state.wsSelectedIds,
        state.aidSelectedIds, state.pickerTempSet, state.pickerInitialSelected]) selection.clear();
      state.displayedBeneficiaries = [];
      state.filteredReportResults = [];
      state.needyPendingSendIds = [];
      state.excelMappingContext = null;
      state.role = getSessionRole(userObj);
      cloud.cloudClient = client;
      cloud.initialCloudSyncPending = Boolean(cloud.cloudClient);
      void cloud.refreshCloudStatus();
      const accountIndex = state.usersList.findIndex(user => user.id === userObj.id);
      if (accountIndex < 0) state.usersList.push(userObj);
      else state.usersList[accountIndex] = userObj;
      redactOtherPasswordHashes();
      await idbSet('app_data', 'usersList', state.usersList);
      if (generation !== authGeneration) return;
      document.getElementById('loginForm').reset();
      syncAllDynamicDropdowns();
      document.body.setAttribute('data-authenticated', '');
      syncOpenModalClass();
      updateRoleUI();
      applyResponsiveViewModes(false);
      state.recordsSection = 'admin-actions';
      switchTab(restoredScreen());
      window.scrollTo(0, 0);
      if (cloud.cloudClient && !cloud.cloudStateBaseline) {
        cloud.cloudStateBaseline = cloud.cloudStateRows();
        markQueuedSnapshotSynced();
      }
      showToast(`مرحباً بك، ${userObj.fullName}`);
    }

    function handleLogout() {
      const client = cloud.cloudClient;
      if (client && cloud.isCloudSyncEnabled()) void Promise.resolve(client.rpc('tamkeen_logout')).catch(() => {});
      try {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
        localStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {}
      lockManagerApp();
    }

    function lockManagerApp() {
      void flushPendingStateSave();
      ++authGeneration;
      clearTimeout(sessionDeadline);
      if (activeToken) clearSavedLogin(activeToken);
      activeToken = null;
      try { sessionStorage.removeItem(SESSION_STORAGE_KEY); } catch {}
      document.body.removeAttribute('data-authenticated');
      state.currentUser = null;
      state.role = null;
      clearManagerFilters();
      cloud.resetCloudOnLock();
      closeAllHeaderMenus();
      closeGlobalActionMenu();
      if (activeTabRenderFrame !== null) cancelAnimationFrame(activeTabRenderFrame);
      activeTabRenderFrame = null;
      tabHistory.length = 0;
      state.currentTab = 'dashboard';
      pagination.resetAllPages();
      syncRegions('benRegionFilter', []);
      syncRegions('needyRegionFilter', []);
      document.getElementById('regionDistribution').replaceChildren();
      document.querySelectorAll('.list-pagination').forEach(bar => { bar.hidden = true; });
      document.querySelectorAll('[data-modal]').forEach(modal => closeModal(modal.id));
      syncOpenModalClass();
      resetInitialPasswordForm();
      document.getElementById('loginForm').reset();
      document.getElementById('loginErrorMsg').classList.add('hidden');
      document.getElementById('loginUsername').focus();
    }

    // Residence is household data. Workspace ownership is always checked separately.
    function residentialRegion(row) {
      return String(row.region ?? row.citizenFamily?.region ?? '').trim().replace(/\s+/g, ' ');
    }
    function regionKey(row) {
      return normAr(residentialRegion(row)) || '__unknown__';
    }
    function syncRegions(id, rows) {
      const select = document.getElementById(id);
      const previous = select.value;
      const labels = new Map();
      for (const row of rows) {
        const key = regionKey(row);
        if (!labels.has(key)) labels.set(key, residentialRegion(row) || 'غير محددة');
      }
      const choices = Array.from(labels).sort((a,b) => a[1].localeCompare(b[1], 'ar'));
      if (select.options.length !== choices.length + 1 || choices.some(([key,label], i) =>
        select.options[i+1].value !== key || select.options[i+1].text !== label)) {
        select.replaceChildren(new Option('كل مناطق السكن', ''), ...choices.map(([key,label]) => new Option(label,key)));
      }
      select.value = labels.has(previous) ? previous : '';
      const chip = document.querySelector(`[data-clear-region="${id}"]`);
      chip.hidden = !select.value;
      chip.textContent = select.value ? 'منطقة السكن: ' + labels.get(previous) + ' ×' : '';
      chip.setAttribute('aria-label', 'إلغاء تصفية منطقة السكن ' + (labels.get(previous) || ''));
      return select.value;
    }

    function renderRegionDistribution() {
      const target = document.getElementById('regionDistribution');
      const includeCases = canVisitScreen('needy');
      const cases = new Set(state.needyFamilies.map(selfRegPickerKey));
      const groups = new Map();
      for (const b of state.beneficiaries) {
        if (!isSuperAdmin() && (b.managerId || 'main') !== getActiveManagerId()) continue;
        const key = regionKey(b);
        if (!groups.has(key)) groups.set(key, { name: residentialRegion(b) || 'غير محددة', count: 0, cases: 0 });
        const group = groups.get(key);
        group.count++;
        if (b.beneficiaryStatus === 'active' && cases.has(selfRegPickerKey(b))) group.cases++;
      }
      target.innerHTML = Array.from(groups).sort((a,b) => b[1].count - a[1].count || a[1].name.localeCompare(b[1].name,'ar'))
        .map(([key,g]) => `<article data-region="${escapeHtml(key)}">
          <button type="button" data-region-tab="beneficiaries" ${canVisitScreen('beneficiaries') ? '' : 'disabled'}>
            <strong>${escapeHtml(g.name)}</strong><span>المسجلون <b>${g.count}</b></span>
          </button>
          ${includeCases ? `<button type="button" data-region-tab="needy" aria-label="حالات ${escapeHtml(g.name)}" ${g.cases ? '' : 'disabled'}>الحالات <b>${g.cases}</b></button>` : ''}
        </article>`).join('') || '<p>لا توجد أسر مسجلة.</p>';
    }

    // Dashboard
    function renderDashboard() {
      if (state.currentTab !== 'dashboard') return;
      renderRegionDistribution();
      document.getElementById('statTotalBeneficiaries').textContent = String(state.beneficiaries.filter(b => b.beneficiaryStatus === 'active').length);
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
              <div><p class="font-bold record-name">${escapeHtml(item.beneficiaryName)}</p><p class="text-[11px] text-slate-500">${escapeHtml(item.description)}</p></div>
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
      modalEl.querySelectorAll('.list-pagination').forEach(bar => pagination.listPages.get(bar)?.expandForPrint?.(bodyClone));
      bodyClone.querySelectorAll('.no-print').forEach(el => el.remove());
      bodyClone.querySelectorAll('select').forEach(sel => {
        const span = document.createElement('span');
        span.textContent = sel.value || '-';
        sel.replaceWith(span);
      });

      const printHtml = buildPrintDocumentHtml(
        docTitle,
        `${escapeHtml(docTitle)} | تاريخ الطباعة: ${todayISO()}`,
        bodyClone.innerHTML,
        {
          landscape: false,
          heading: 'منصة التمكين المجتمعي - الجمعية الخيرية',
          fontSize: '12px',
          extraCss: 'h3,h4{margin:10px 0 6px;font-size:14px;color:#0f172a;page-break-after:avoid;break-after:avoid;}p{margin:4px 0;}.flex{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}.rounded-xl{border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;margin-bottom:10px;}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;}.grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr));}.col-span-2{grid-column:span 2 / span 2;}.block{display:block;color:#64748b;font-size:11px;}table{margin-top:6px;margin-bottom:12px;font-size:11.5px;page-break-inside:avoid;break-inside:avoid;}th,td{padding:7px 9px;white-space:nowrap;}'
        }
      );

      const win = window.open('', '_blank', 'width=900,height=700');
      if (win) {
        win.document.open(); win.document.write(printHtml); win.document.close(); win.focus();
        showToast('تم فتح نافذة الطباعة');
      } else {
        document.body.classList.add('printing-modal');
        modalEl.classList.add('print-target-modal');
        try { window.print(); } catch {}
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
      syncDonorDropdowns?.();
      const lk = state.customLookups || DEFAULT_LOOKUPS;
      const fillSel = (id, items, extraBefore = [], extraAfter = []) => {
        const el = document.getElementById(id);
        if (!el) return;
        const prev = el.value;
        const opts = [...extraBefore, ...items.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`), ...extraAfter];
        el.innerHTML = opts.join('');
        if (prev && Array.from(el.options).some(o => o.value === prev)) el.value = prev;
      };

      const aidTypes = Array.isArray(lk.aidType) ? lk.aidType : DEFAULT_LOOKUPS.aidType;
      const difficulties = Array.isArray(lk.difficulty) ? lk.difficulty : DEFAULT_LOOKUPS.difficulty;
      const healthList = Array.isArray(lk.health) ? lk.health : DEFAULT_LOOKUPS.health;
      const eduList = Array.isArray(lk.education) ? lk.education : DEFAULT_LOOKUPS.education;
      const maritalList = Array.isArray(lk.marital) ? lk.marital : DEFAULT_LOOKUPS.marital;
      fillSel('benFilterEdu', eduList, ['<option value="all">كل المستويات التعليمية</option>'], ['<option value="custom">شهادات وتخصصات مخصصة</option>']);
      fillDatalist('aidTypesDatalist', aidTypes, getWorkspaceUniqueValues(state.aidRecords, a => a.type));
      fillSel('bulkAidType', aidTypes, ['<option value="">-- غير محدد --</option>']);
      fillSel('tplType', aidTypes, ['<option value="">-- غير محدد --</option>']);
      fillSel('addonsTypeFilter', aidTypes, ['<option value="all">كل التصنيفات</option>']);
      fillSel('needyDifficultyFilter', difficulties, ['<option value="all">كل درجات الصعوبة</option>']);

      const repPreset = document.getElementById('repFilterPresetEduHealth');
      if (repPreset) {
        const prev = repPreset.value;
        repPreset.innerHTML = `<option value="all">خيارات شائعة (كل البنود)...</option>
          <optgroup label="الوضع الصحي">${healthList.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('')}</optgroup>
          <optgroup label="الحالة الاجتماعية">${maritalList.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('')}</optgroup>
          <optgroup label="المستوى التعليمي">${eduList.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('')}</optgroup>`;
        if (prev && Array.from(repPreset.options).some(o => o.value === prev)) repPreset.value = prev;
      }
    }

    // Header menus & responsive drawers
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

    function applyResponsiveViewModes(render = true) {
      const mode = getResponsiveViewMode();
      resetToolDrawers(document, mode === 'cards');
      setBeneficiaryViewMode(mode, false);
      setAidViewMode(mode, false);
      setWorkshopViewMode(mode, false);
      setNeedyViewMode(mode, false);
      setDonorsViewMode(mode, false);
      setReportViewMode(mode === 'cards' ? 'report' : 'table', false);
      if (render) renderActiveTab();
    }

    function updateSyncIndicatorUI() {
      const loginNet = document.getElementById('loginNetBadge');
      if (loginNet) loginNet.textContent = navigator.onLine ? 'مزامنة سحابية عند توفر الاتصال' : 'بدون إنترنت - حفظ محلي';
      cloud?.refreshCloudStatus();
    }

    // Wire Feature Modules
    let registrants, registrantsImport, operations, reports, admin;

    const moduleShared = {
      state, STANDARD_EDUS, DEFAULT_LOOKUPS, WELCOME_CONFIG, LS_PREFIX,
      get CLOUD_TABLES() { return cloud.CLOUD_TABLES; },
      get SUPABASE_TABLES() { return cloud.SUPABASE_TABLES; },
      get listPages() { return pagination.listPages; },
      bindLiveListSearch, buildPrintDocumentHtml, calculateAge, canManageCitizenRequests,
      campaignEditor, clearPersonSelections, closeAllHeaderMenus, closeModal, returnOnBack, lockManagerApp,
      cloudPick: window.__tamkeenCore.cloudHelpers.cloudPick,
      deleteRecordFromCloud: (...args) => cloud.deleteRecordFromCloud(...args),
      batchUpsertToCloud: (...args) => cloud.batchUpsertToCloud(...args),
      syncRecordToCloud: (...args) => cloud.syncRecordToCloud(...args),
      syncFromCloud: (...args) => cloud.syncFromCloud(...args),
      manualCloudSync: (...args) => cloud.manualCloudSync(...args),
      processSyncQueue: () => cloud.processSyncQueue(),
      toCloudRow: (...args) => cloud.toCloudRow(...args),
      fromCloudRow: (...args) => cloud.fromCloudRow(...args),
      ensureXlsxLoaded, escapeHtml, fillDatalist, formatIsoDate, residentialRegion, regionKey, syncRegions,
      getActiveManagerId, getListPage, getManagerFilterValue, getResponsiveViewMode,
      getWorkspaceUniqueValues, hashPassword, idbEnqueue, isSuperAdmin, mountModal,
      normAr, normalizeCampaigns, normalizeChildrenArr, nowDateTimeEn,
      openConfirmModal, openModal, openOfflineDB, openPrintWindow, openWelcomeModal,
      persistAll, printModalCard, readFamilyCount: window.__tamkeenCore.cloudHelpers.readFamilyCount,
      recordAuditLog, refreshAllViews, registerModalBinder, rememberBellMessages,
      renderDashboard, renderManagerBadge, renderPagedMarkup, renderThreeDotsBtn,
      saveStateToIndexedDB, flushPendingStateSave, showToast, switchTab, syncAllDynamicDropdowns,
      toEnDigits, cleanDigits, isValidNationalID, isValidPhone,
      normalizePersonHealth, normalizeSpouses, normalizeFamilyMembers,
      computeFamilyCount, extractAllRecordNationalIds,
      todayISO, triggerDownload, updateRoleUI,
      get authGeneration() { return authGeneration; },
      get announcementRevision() { return announcementRevision; },
      set announcementRevision(v) { announcementRevision = v; },
      get citizenNotifications() { return citizenNotifications; },
      set citizenNotifications(v) { citizenNotifications = v; },
      get clearedBellView() { return clearedBellView; },
      set clearedBellView(v) { clearedBellView = v; },
      get renderedBellMessages() { return renderedBellMessages; },
      set renderedBellMessages(v) { renderedBellMessages = v; },
      get selfRegCardSnapshot() { return selfRegCardSnapshot; },
      set selfRegCardSnapshot(v) { selfRegCardSnapshot = v; },
      get cloudClient() { return cloud.cloudClient; },
      get cloudStateBaseline() { return cloud.cloudStateBaseline; },
      get stateSaveTimer() { return storage.stateSaveTimer; },
      get stateSavePending() { return storage.stateSavePending; },
      set stateSavePending(v) { storage.stateSavePending = v; },
      get queueChangesOnSave() { return storage.queueChangesOnSave; },
      set queueChangesOnSave(v) { storage.queueChangesOnSave = v; },
      get stateSaveRunning() { return storage.stateSaveRunning; },

      // Cross-module late-bound references
      get adminData() { return admin.adminData; },
      get DUPLICATE_GROUP_MESSAGE() { return registrants.DUPLICATE_GROUP_MESSAGE; },
      get DUPLICATE_WORKSPACE_MESSAGE() { return registrants.DUPLICATE_WORKSPACE_MESSAGE; },
      get checkRegistrantRows() { return registrants.checkRegistrantRows; },
      get filterRegistrantImport() { return registrants.filterRegistrantImport; },
      get formatFamilyMemberText() { return registrants.formatFamilyMemberText; },
      get getFilteredBeneficiaries() { return registrants.getFilteredBeneficiaries; },
      get getFilteredSelfRegistrations() { return registrants.getFilteredSelfRegistrations; },
      get registrantInWorkspace() { return registrants.registrantInWorkspace; },
      get registrationConflictMessage() { return registrants.registrationConflictMessage; },
      get renderBeneficiaries() { return registrants.renderBeneficiaries; },
      get renderMyRequestsView() { return registrants.renderMyRequestsView; },
      get selectedRegistrantIdsForWorkspace() { return registrants.selectedRegistrantIdsForWorkspace; },
      get familyRules() { return registrants.familyRules; },
      get selfRegPickerKey() { return registrants.selfRegPickerKey; },
      get syncCreatorFilterDropdown() { return registrants.syncCreatorFilterDropdown; },
      get updatePendingBadges() { return registrants.updatePendingBadges; },
      get openBulkImportModal() { return registrantsImport.openBulkImportModal; },
      get downloadBeneficiariesTemplate() { return registrantsImport.downloadBeneficiariesTemplate; },
      get importBeneficiariesExcelFile() { return registrantsImport.importBeneficiariesExcelFile; },

      get prepareChoices() { return (root) => choices?.prepare(root); },
      get dropdownManager() { return operations.dropdownManager; },
      get ensureAidInAddons() { return operations.ensureAidInAddons; },
      get ensureWorkshopInAddons() { return operations.ensureWorkshopInAddons; },
      get getDonorActivityCount() { return operations.getDonorActivityCount; },
      get getDonorActivityCountsMap() { return operations.getDonorActivityCountsMap; },
      get getFilteredAidBatches() { return operations.getFilteredAidBatches; },
      get getFilteredDonors() { return operations.getFilteredDonors; },
      get getFilteredWorkshops() { return operations.getFilteredWorkshops; },
      get selectRecipient() { return operations.selectRecipient; },
      get isPickerExcluded() { return operations.isPickerExcluded; },
      get pickerPool() { return operations.pickerPool; },
      get pickerWorkspace() { return operations.pickerWorkspace; },
      get renderAidView() { return operations.renderAidView; },
      get difficultyBadge() { return operations.difficultyBadge; },
      get removeCase() { return id => operations.handleOperationsAction('delete-needy', id); },
      get renderBeneficiaryOperationsHistory() { return operations.renderBeneficiaryOperationsHistory; },
      get renderNeedyView() { return operations.renderNeedyView; },
      get renderPickerTable() { return operations.renderPickerTable; },
      get renderWorkshops() { return operations.renderWorkshops; },
      get resolveOrAddDonor() { return operations.resolveOrAddDonor; },
      get syncAddonsQuickInputs() { return operations.syncAddonsQuickInputs; },
      get syncDonorDropdowns() { return operations.syncDonorDropdowns; },

      get highlightReportCard() { return reports.highlightReportCard; },
      get runAdvancedReport() { return reports.runAdvancedReport; },
    };

    registrants = modules.registrants(moduleShared);
    registrantsImport = modules.registrantsImport(moduleShared);
    operations = modules.operations(moduleShared);
    reports = modules.reports(moduleShared);
    admin = modules.admin(moduleShared);

    const {
      bindRegistrantEvents, handleRegistrantAction, handleRegistrantNotifications,
      handleRegistrantSelectionChange, DUPLICATE_GROUP_MESSAGE, DUPLICATE_WORKSPACE_MESSAGE,
      canViewBellMessage, loadCitizenNotifications, mergeCloudRegistrants,
      registrantInWorkspace, renderApprovalsView, renderBeneficiaries, renderMyRequestsView,
      selfRegPickerKey,
      setBeneficiaryViewMode, syncCreatorFilterDropdown, updatePendingBadges,
    } = registrants;
    const { bindRegistrantImportEvents } = registrantsImport;
    const {
      bindOperationsEvents, handleOperationShortcuts, handleOperationsAction,
      handleOperationsSelectionChange, renderAddons, renderAidView, renderDonorsView,
      renderNeedyView, renderWorkshops, setAidViewMode, setDonorsViewMode,
      setNeedyViewMode, setWorkshopViewMode, syncAddonsQuickInputs, syncDonorDropdowns,
    } = operations;
    const { bindReportsEvents, runAdvancedReport, setReportViewMode } = reports;
    const {
      bindAdminEvents, handleUserAction, getAnnouncementOwnerId, loadCampaignLinks,
      queryOwnerAnnouncement, renderAdminActionsReportView, renderAuditLogView,
      renderCampaignLinksView, renderUsersView, setOwnerAnnouncements,
    } = admin;

    cloud = createCloud({
      state, DEFAULT_LOOKUPS, WELCOME_CONFIG, AUDIT_LOG_LIMIT,
      toEnDigits, todayISO, nowDateTimeEn, normalizeCampaigns, normalizeChildrenArr,
      showToast, getActiveManagerId, isSuperAdmin, getSessionRole,
      updateRoleUI, switchTab, canVisitScreen, refreshAllViews, lockManagerApp,
      redactOtherPasswordHashes, rememberBellMessages, canViewBellMessage, scopeBellMessageQuery,
      idbGet, idbSet, idbQueueAll: storage.idbQueueAll, idbEnqueue, idbDequeue: storage.idbDequeue,
      saveStateToIndexedDB, flushPendingStateSave, markQueuedSnapshotSynced,
      getLocalEditRevision: () => storage.localEditRevision,
      getAuthGeneration: () => authGeneration,
      getAnnouncementOwnerId,
      getAnnouncementRevision: () => announcementRevision,
      queryOwnerAnnouncement, setOwnerAnnouncements, campaignEditor, loadCampaignLinks,
      loadCitizenNotifications, mergeCloudRegistrants, registrantInWorkspace, selfRegPickerKey,
      DUPLICATE_GROUP_MESSAGE: () => DUPLICATE_GROUP_MESSAGE,
      DUPLICATE_WORKSPACE_MESSAGE: () => DUPLICATE_WORKSPACE_MESSAGE,
    });

    const recordsSectionRenderers = {
      'admin-actions': renderAdminActionsReportView,
      reports: runAdvancedReport,
      audit: renderAuditLogView
    };

    function bindEvents() {
      resetHeaderNavigation();
      desktopSidebar.addEventListener('change', resetHeaderNavigation);
      document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
        if (typeof window.__tamkeenToggleTheme === 'function') {
          const mode = window.__tamkeenToggleTheme();
          showToast(mode === 'dark' ? 'تم تفعيل الوضع السكني الداكن' : 'تم تفعيل الوضع الفاتح');
        }
      });

      document.getElementById('headerPwaInstallBtn')?.addEventListener('click', triggerPwaInstallFlow);
      document.getElementById('mobileMenuInstallBtn')?.addEventListener('click', () => {
        closeMobileHeaderDropdown();
        triggerPwaInstallFlow();
      });
      document.getElementById('pwaBannerInstallActionBtn')?.addEventListener('click', triggerPwaInstallFlow);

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
        if (tabBtn) { switchTab(tabBtn.dataset.tab); return; }
        const togglePwdBtn = e.target.closest('[data-toggle-pwd]');
        if (togglePwdBtn) {
          const targetInput = document.getElementById(togglePwdBtn.dataset.togglePwd);
          if (targetInput) targetInput.type = targetInput.type === 'password' ? 'text' : 'password';
          return;
        }
        const closeBtn = e.target.closest('[data-close-modal]');
        if (closeBtn) { closeModal(closeBtn.dataset.closeModal); return; }
        if (e.target.classList.contains('modal-backdrop') && (e.target.dataset.modal === 'customSelectModal' || e.target.dataset.modal === 'welcomeModal')) {
          closeModal(e.target.dataset.modal);
          return;
        }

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

      choices = window.__tamkeenCore.createChoices({
        state, normAr, getActiveManagerId, openModal, closeModal, showToast,
        dropdownManager: operations.dropdownManager
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !e.defaultPrevented) dismissLayer();
      });
      window.addEventListener('scroll', closeGlobalActionMenu, true);

      document.getElementById('loginForm').addEventListener('submit', handleLoginSubmit);
      rememberBtn.addEventListener('click', () => setRememberLogin(rememberBtn.getAttribute('aria-pressed') !== 'true'));
      document.getElementById('loginForm').addEventListener('reset', () => setRememberLogin(false));
      document.getElementById('initialPasswordForm').addEventListener('submit', handleInitialPasswordSubmit);
      document.getElementById('initialPasswordCancelBtn').addEventListener('click', resetInitialPasswordForm);
      document.getElementById('headerLogoutBtn')?.addEventListener('click', handleLogout);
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
      for (const chip of document.querySelectorAll('[data-clear-region]')) {
        chip.addEventListener('click', () => {
          const select = document.getElementById(chip.dataset.clearRegion);
          select.value = '';
          select.dispatchEvent(new Event('change'));
        });
      }
      document.getElementById('regionDistribution').addEventListener('click', event => {
        const button = event.target.closest('[data-region-tab]');
        if (!button || button.disabled) return;
        const tab = button.dataset.regionTab;
        if (!canVisitScreen(tab)) return;
        const key = button.closest('[data-region]').dataset.region;
        const registry = tab === 'beneficiaries';
        document.getElementById(registry ? 'resetBenFiltersBtn' : 'resetNeedyFiltersBtn').click();
        if (registry) document.querySelector('[data-registry-filter="all"]').click();
        switchTab(tab);
        const select = document.getElementById(registry ? 'benRegionFilter' : 'needyRegionFilter');
        select.value = key;
        select.dispatchEvent(new Event('change'));
      });
      document.getElementById('resetBenFiltersBtn').addEventListener('click', () => {
        document.getElementById('benRegionFilter').value = '';
        document.getElementById('benFilterCreatedBy').value = 'all';
        document.getElementById('beneficiarySearchInput').value = '';
        if (document.getElementById('benFilterCampaign')) document.getElementById('benFilterCampaign').value = 'all';
        document.getElementById('benFilterHealth').value = 'all';
        if (document.getElementById('benFilterEdu')) document.getElementById('benFilterEdu').value = 'all';
        document.getElementById('benFilterFamilyMin').value = '';
        document.getElementById('benFilterFamilyMax').value = '';
        document.getElementById('beneficiariesUserFilter').value = '';
        renderBeneficiaries();
        if (state.currentTab === 'beneficiaries') showToast('تم مسح البحث والفلاتر');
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
        } catch {}
        if (!copied) {
          try {
            const ta = document.createElement('textarea');
            ta.value = targetUrl; ta.setAttribute('readonly', '');
            ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            copied = document.execCommand('copy');
            document.body.removeChild(ta);
          } catch {}
        }
        const copyBtnText = document.getElementById('welcomeCopyLinkBtnText');
        if (copyBtnText) {
          copyBtnText.textContent = 'تم نسخ الرابط ✓';
          if (welcomeCopyResetTimer) clearTimeout(welcomeCopyResetTimer);
          welcomeCopyResetTimer = setTimeout(() => { copyBtnText.textContent = 'نسخ الرابط'; }, 2500);
        }
        showToast('تم نسخ الرابط ✓');
      });

      document.getElementById('printDashboardBtn').addEventListener('click', () => {
        const dashEl = document.getElementById('tab-dashboard');
        if (!dashEl) return;
        const clone = dashEl.cloneNode(true);
        clone.querySelectorAll('.no-print, button[data-tab], #dashboardPendingAlert').forEach(el => el.remove());
        const html = buildPrintDocumentHtml(
          'لوحة التحكم',
          `تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span>`,
          clone.innerHTML,
          {
            landscape: false,
            heading: 'منصة التمكين المجتمعي - ملخص لوحة التحكم',
            fontSize: '11.5px',
            extraCss: '.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:14px;}.rounded-2xl,.rounded-xl{border:1px solid #cbd5e1;border-radius:10px;padding:10px;}.space-y-2>*+*{margin-top:6px;}.flex{display:flex;align-items:center;justify-content:space-between;gap:8px;}.text-2xl{font-size:20px;}.text-xs{font-size:11.5px;}'
          }
        );
        openPrintWindow(html, `لوحة_التحكم_${todayISO()}.html`, showToast, { width: 950, openMsg: '' });
      });

      document.getElementById('manualCloudSyncBtn').addEventListener('click', () => cloud.manualCloudSync(true));
      document.getElementById('syncStatusIndicator')?.addEventListener('click', () => cloud.manualCloudSync(true));

      bindRegistrantEvents();
      bindRegistrantImportEvents();
      bindOperationsEvents();
      bindReportsEvents();
      bindAdminEvents();
    }

    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    syncOpenModalClass();
    window.scrollTo(0, 0);
    updatePwaInstallVisibility();

    function dismissLayer() {
      if (document.querySelector('#globalActionMenu:not(.hidden)')) { closeGlobalActionMenu(); return true; }
      const id = Array.from(modalHistory.keys()).reverse().find(key => {
        const el = document.getElementById(key);
        return el && !el.hidden && !el.classList.contains('hidden');
      });
      if (id) {
        if (id === 'customSelectModal' && choices?.cancelEdit()) return true;
        const restore = modalHistory.get(id);
        closeModal(id);
        restore?.();
        return true;
      }
      if (document.querySelector('#headerNavDropdown:not(.hidden), #navDropdownServicesMenu:not(.hidden), #navDropdownRequestsMenu:not(.hidden), #citizenBellMenu:not(.hidden)')) {
        closeAllHeaderMenus();
        return true;
      }
      return false;
    }
    const backGuardState = { appBackGuard: true };
    const showExitConfirmationOnBack = () => {
      history.pushState(backGuardState, '', location.href);
      if (dismissLayer()) return;
      if (state.currentUser) {
        const expanded = document.querySelector('.tab-content:not(.hidden) [data-toggle-drawer][aria-expanded="true"]');
        if (expanded && getResponsiveViewMode() === 'cards' && expanded.getClientRects().length) {
          expanded.click();
          return;
        }
        while (tabHistory.length) {
          const previous = tabHistory.pop();
          if (previous !== state.currentTab && canVisitScreen(previous)) return switchTab(previous, true);
        }
        if (state.currentTab !== 'dashboard') return switchTab('dashboard', true);
      }
      openModal('exitConfirmModal');
    };
    if (!history.state?.appBackGuard) history.pushState(backGuardState, '', location.href);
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
      if (registrants.mergeCitizenRecords(state.selfRegistrations)) {
        persistAll();
        await flushPendingStateSave();
      }
    } catch {
      const errorBox = document.getElementById('loginErrorMsg');
      errorBox.textContent = 'تعذر تهيئة تسجيل الدخول. افتح المنصة عبر اتصال آمن ومتصفح يدعم التشفير.';
      errorBox.classList.remove('hidden');
      return;
    }
    state.workshops.forEach(w => { if (Array.isArray(w.attendeeIds)) w.attendeeCount = w.attendeeIds.length; });

    mountInlinePanels();
    window.__tamkeenInitSplitDates = initSplitDateDropdowns;
    initSplitDateDropdowns();

    bindEvents();
    document.addEventListener('visibilitychange', () => { if (document.hidden) void flushPendingStateSave(); });
    window.addEventListener('pagehide', () => { void flushPendingStateSave(); });
    window.addEventListener('pageshow', event => {
      if (event.persisted && state.currentUser && cloud.isCloudSyncEnabled()) void cloud.manualCloudSync(false);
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
    window.addEventListener('online', () => { if (!state.currentUser) void restoreSession(); });
    await restoreSession();
    // Temporary local development shortcut. Remove this block after editing.
    const localPreview = location.protocol === 'file:' ||
      ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    if (localPreview && !cloud.isCloudSyncEnabled()) {
      const submit = document.getElementById('loginSubmitBtn');
      const shortcut = document.createElement('button');
      shortcut.type = 'button';
      shortcut.className = 'app-btn w-full border border-rose-900 bg-rose-50 text-rose-900';
      shortcut.textContent = 'دخول مباشر للمدير (مؤقت)';
      shortcut.addEventListener('click', async () => {
        if (submit.disabled || state.currentUser || pendingPasswordChange || cloud.isCloudSyncEnabled()) return;
        const errorBox = document.getElementById('loginErrorMsg');
        errorBox.classList.add('hidden');
        shortcut.disabled = submit.disabled = rememberBtn.disabled = true;
        try {
          await signIn('admin', '');
        } catch (error) {
          errorBox.textContent = error.message;
          errorBox.classList.remove('hidden');
        } finally {
          shortcut.disabled = submit.disabled = rememberBtn.disabled = false;
        }
      });
      document.getElementById('loginForm').append(shortcut);
    }
    document.getElementById('loginSubmitBtn').disabled = false;
    if (!state.currentUser) document.getElementById('loginUsername').focus();
  }

  function finishStartup() {
    const screen = document.getElementById('managerStartup');
    if (screen) screen.hidden = true;
  }

  let managerStarted = false;
  function startManager() {
    if (managerStarted || document.readyState === 'loading') return;
    const modules = window.__tamkeenModules;
    const requiredCore = ['utils', 'storage', 'cloud'];
    const requiredModules = ['modals', 'registrants', 'pickerMatching', 'bulkReview', 'registrantsImport', 'operations', 'reports', 'admin'];
    const missing = [
      ...requiredCore.filter(name => !window.__tamkeenCore?.[name]),
      ...requiredModules.filter(name => typeof modules?.[name] !== 'function')
    ];
    if (missing.length) {
      if (document.readyState === 'complete') {
        const errorBox = document.getElementById('loginErrorMsg');
        errorBox.textContent = 'تعذر تحميل ملفات المنصة. يرجى إعادة تحميل الصفحة.';
        errorBox.classList.remove('hidden');
        console.error('Tamkeen modules failed to load:', missing.join(', '));
        finishStartup();
      }
      return;
    }
    managerStarted = true;
    void initializeManager(modules).catch(error => {
      console.error('Unable to start Manager:', error);
      const errorBox = document.getElementById('loginErrorMsg');
      errorBox.textContent = 'تعذر فتح التطبيق. يرجى إعادة تحميل الصفحة.';
      errorBox.classList.remove('hidden');
    }).finally(finishStartup);
  }

  startManager();
  if (!managerStarted && document.readyState !== 'complete') {
    window.addEventListener('DOMContentLoaded', startManager, { once: true });
    window.addEventListener('load', startManager, { once: true });
  }
})();
