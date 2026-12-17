// Main application coordinator: state, authentication, navigation, dashboard, and module wiring
(function () {
  'use strict';

  const coreUtils = window.__tamkeenCore?.utils;
  const createStorage = window.__tamkeenCore?.storage;
  const createCloud = window.__tamkeenCore?.cloud;

  async function initializeManager(modules) {
    const {
      initTamkeenPWA, initTamkeenTheme, ensureXlsxLoaded, ensureQrCodeLoaded,
      toEnDigits, normAr, escapeHtml, todayISO, formatIsoDate, nowDateTimeEn,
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
      'self-registrations': QATAR_TAB_THEME, records: QATAR_TAB_THEME,
      'my-requests': QATAR_TAB_THEME, users: QATAR_TAB_THEME, backup: QATAR_TAB_THEME
    };

    const STANDARD_EDUS = ['بكالوريوس', 'دبلوم', 'ثانوي', 'أساسي/إعدادي', 'ابتدائي', 'أمي', 'دراسات عليا'];
    const DEFAULT_LOOKUPS = {
      health: ['سليم', 'مرض مزمن', 'إعاقة حركية', 'إعاقة بصرية/سمعية', 'احتياج رعاية خاصة'],
      education: ['أمي', 'ابتدائي', 'أساسي/إعدادي', 'ثانوي', 'دبلوم', 'بكالوريوس', 'دراسات عليا'],
      aidType: ['عينية', 'مادية', 'طرد غذائي', 'كفالة يتيم', 'دواء وعلاج', 'كسوة'],
      marital: ['متزوج', 'أرمل', 'مطلق', 'أعزب', 'مهجور'],
      difficulty: ['شديدة الصعوبة', 'متوسطة الصعوبة', 'بسيطة / متابعة'],
      location: ['قاعة الجمعية الرئيسي', 'مختبر الحاسوب - قاعة الجمعية', 'المركز المجتمعي']
    };
    const WELCOME_CONFIG = {
      message: 'مرحباً بكم في منصة التمكين المجتمعي لإدارة المساعدات والتدريب والحالات الميدانية.',
      siteUrl: 'https://jalalhmd002-collab.github.io/mwaten/'
    };

    const state = {
      beneficiaries: [], aidRecords: [], pendingRequests: [],
      bellMessages: new Map(), selfRegistrations: [], selfRegViewMode: 'table',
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
      pendingExportAction: null, bulkImportMode: 'aid_sheet', parsedBulkRows: [],
      excelMappingContext: null, wsSelectedIds: new Set(), aidSelectedIds: new Set(),
      pickerTarget: 'workshop', pickerTempSet: new Set(), pickerInitialSelected: new Set(),
      toastTimer: null
    };

    const AUDIT_LOG_LIMIT = 500;
    const SESSION_STORAGE_KEY = 'tamkeen_manager_session';
    const AUTH_SESSION_KEY = 'browser_session';
    let currentSessionToken = null;
    let defaultPasswordHash;
    let pendingPasswordChange = null;
    let authGeneration = 0;
    const campaignEditor = { userId: null, managerId: null, dirty: false, busy: false };
    let announcementRevision = 0;
    let citizenNotifications = [];
    let renderedBellMessages = '';
    let clearedBellView = null;
    let selfRegCardSnapshot = null;
    let selfRegPickerSession = null;
    let welcomeAutoCloseTimer = null;
    let activeTabRenderFrame = null;

    const listFilters = {
      benPaginationBar: ['beneficiarySearchInput', 'benFilterCampaign', 'benFilterHealth', 'benFilterEdu', 'benFilterCreatedBy', 'benFilterFamilyMin', 'benFilterFamilyMax', 'beneficiariesUserFilter'],
      selfRegPaginationBar: ['selfRegSearchInput'],
      aidPaginationBar: ['aidSearchInput', 'aidTypeFilter', 'aidSourceFilter', 'aidUserFilter'],
      workshopPaginationBar: ['wsSearchInput', 'workshopsUserFilter'],
      needyPaginationBar: ['needySearchInput', 'needyDifficultyFilter', 'needyUserFilter'],
      donorPaginationBar: ['donorSearchInput', 'donorTypeFilter', 'donorsUserFilter'],
      approvalsPaginationBar: ['approvalsStatusFilter'],
      myRequestsPaginationBar: ['myReqStatusFilter'],
      adminActionsPaginationBar: ['adminActionsTimeFilter', 'adminActionsSearchInput'],
      auditPaginationBar: ['auditSearchInput', 'auditActionFilter'],
      repPaginationBar: ['repDateFrom', 'repDateTo', 'repFilterService', 'repDonorFilter', 'repFamilyMin', 'repFamilyMax', 'repCustomQuery', 'repFilterPresetTime', 'repFilterPresetEduHealth'],
      selfRegPickerPaginationBar: ['selfRegPickerSearchInput'],
      pickerPaginationBar: ['pickerSearchInput']
    };

    const pagination = createPaginationManager({
      pageSize: 12,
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
      if (!state.currentUser || isSuperAdmin()) return;
      for (const user of state.usersList) {
        if (user.id === state.currentUser.id) continue;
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
      return `<span class="super-admin-only inline-block rounded-full border border-sky-300 text-sky-700 px-2 py-0.5 text-xs font-semibold">المستخدم: <bdi>${escapeHtml(getManagerDisplayName(managerId))}</bdi></span>`;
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
      hashPassword,
      nowDateTimeEn,
      getAuthGeneration: () => authGeneration,
      cloudPick: window.__tamkeenCore.cloudHelpers.cloudPick,
      getActiveManagerId,
      mergeBellMessageRows,
      rememberBellMessages,
      getCloudStateBaseline: () => cloud?.cloudStateBaseline ?? null,
      getCloudStateRows: (snap) => cloud.cloudStateRows(snap),
      queueStateDiff: (cur, gen, fb, changed) => cloud.queueStateDiff(cur, gen, fb, changed),
      onDefaultHashReady: (hash) => { defaultPasswordHash = hash; },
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
        actorRole: actor.role === 'admin' ? 'مدير النظام' : 'موظف',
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

    function openModal(id) {
      mountModal(id);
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
          text: targetUrl, width: 156, height: 156,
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
    function openWelcomeModal() {
      if (welcomeAutoCloseTimer) { clearTimeout(welcomeAutoCloseTimer); welcomeAutoCloseTimer = null; }
      const msgEl = document.getElementById('welcomeMessageText');
      const urlEl = document.getElementById('welcomeSiteUrlLink');
      const copyBtnText = document.getElementById('welcomeCopyLinkBtnText');
      if (msgEl) msgEl.textContent = (state.customLookups && state.customLookups.welcomeMessage) ? state.customLookups.welcomeMessage : WELCOME_CONFIG.message;
      const targetUrl = getManagerPortalUrl();
      if (urlEl) urlEl.textContent = targetUrl;
      updateWelcomeShareHref();
      if (copyBtnText) copyBtnText.textContent = 'نسخ الرابط';
      openModal('welcomeModal');
      renderWelcomeQr();
      welcomeAutoCloseTimer = setTimeout(() => {
        welcomeAutoCloseTimer = null;
        closeModal('welcomeModal');
      }, 30000);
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
        const isReq = ['approvals', 'self-registrations'].includes(tabId);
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
      });
      const activeEmpBottom = document.getElementById(`nav-emp-bottom-${tabId}`);
      if (activeEmpBottom) {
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
        document.getElementById('benImportFromSelfRegBtn')?.classList.toggle('hidden', !canManageCitizenRequests());
        if (selfRegPickerSession && !canUseSelfRegPicker()) closeModal('selfRegPickerModal');
        const activeRoleText = document.getElementById('activeRoleText');
        if (activeRoleText) activeRoleText.textContent = state.currentUser ? state.currentUser.fullName : (isAdmin ? 'مدير النظام' : 'موظف');
        if (!superAdm) clearManagerFilters();
        document.getElementById('mobileMenuLogoutBtn')?.classList.toggle('hidden', !state.currentUser);
        const loginBtnTxt = document.getElementById('mobileMenuLoginBtnText');
        if (loginBtnTxt) loginBtnTxt.textContent = state.currentUser ? 'تبديل الحساب' : 'تسجيل الدخول';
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
        renderActiveTab();
        if (cloud.initialCloudSyncPending && cloud.initialCloudSyncTimer === null) {
          const generation = authGeneration;
          cloud.initialCloudSyncTimer = setTimeout(() => {
            if (generation !== authGeneration || !cloud.cloudClient) return;
            cloud.startInitialCloudSync().catch(error => console.warn('Background cloud initialization failed:', error));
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
        case 'backup': void cloud.refreshCloudStatus(); break;
      }
    }

    function refreshAllViews() {
      updatePendingBadges();
      scheduleActiveTabRender();
      const picker = document.getElementById('selfRegPickerModal');
      if (picker && !picker.classList.contains('hidden') && canUseSelfRegPicker()) renderSelfRegPicker();
    }

    // Auth & Sessions
    function getSessionRole(user) {
      const main = (user.managerId || 'main') === 'main';
      return (main ? user.role === 'admin' : user.role === 'regional_manager') ? 'admin' : 'employee';
    }
    function readBrowserSessionToken() {
      try { return localStorage.getItem(SESSION_STORAGE_KEY); } catch { return null; }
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
      } catch {}
    }

    async function handleLoginSubmit(e) {
      e.preventDefault();
      const submit = document.getElementById('loginSubmitBtn');
      if (submit.disabled || state.currentUser || pendingPasswordChange) return;
      submit.disabled = true;
      try { await verifyLogin(); }
      catch {
        const errEl = document.getElementById('loginErrorMsg');
        errEl.textContent = 'تعذر تسجيل الدخول. تأكد من فتح المنصة عبر اتصال آمن.';
        errEl.classList.remove('hidden');
      } finally { submit.disabled = false; }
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

      if (navigator.onLine && cloud.supabaseClient) {
        let result;
        try {
          result = await cloud.supabaseClient.rpc('verify_app_login', { p_username: username, p_password_hash: pwdHash });
        } catch (error) { result = { error }; }
        const { data, error, status } = result;
        if (!error) {
          if (data?.ok === true && data.user) {
            const profile = data.user;
            const user = cloud.fromCloudRow('app_users', {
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

      if (!localUser || pwdHash !== localUser.passwordHash) { showLoginError(); return; }
      if (localUser.isActive === false) { showLoginError(inactiveMessage); return; }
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
          const { data, error } = await cloud.supabaseClient.from('app_users').update({ password_hash: passwordHash })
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
      } catch {
        errorBox.textContent = 'تعذر تأكيد حفظ كلمة المرور الجديدة. أعد المحاولة أو ارجع إلى تسجيل الدخول.';
        errorBox.hidden = false;
      } finally {
        submit.disabled = cancel.disabled = false;
      }
    }

    async function completeUserLogin(userObj, { sessionToken = null } = {}) {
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
      cloud.cloudClient = userObj.localOnly ? null : cloud.supabaseClient;
      cloud.initialCloudSyncPending = Boolean(cloud.cloudClient);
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
      if (cloud.cloudClient && !cloud.cloudStateBaseline) {
        cloud.cloudStateBaseline = cloud.cloudStateRows();
        markQueuedSnapshotSynced();
      }
      showToast(`مرحباً بك، ${userObj.fullName}`);
    }

    function handleLogout() {
      try { localStorage.removeItem(SESSION_STORAGE_KEY); } catch {}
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
      cloud.resetCloudOnLock();
      closeAllHeaderMenus();
      closeGlobalActionMenu();
      if (activeTabRenderFrame !== null) cancelAnimationFrame(activeTabRenderFrame);
      activeTabRenderFrame = null;
      pagination.resetAllPages();
      document.querySelectorAll('.list-pagination').forEach(bar => { bar.hidden = true; });
      document.querySelectorAll('[data-modal]').forEach(modal => closeModal(modal.id));
      syncOpenModalClass();
      resetInitialPasswordForm();
      document.getElementById('loginForm').reset();
      document.getElementById('loginErrorMsg').classList.add('hidden');
      document.getElementById('loginUsername').focus();
    }

    // Dashboard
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

      fillSel('benFilterHealth', lk.health || [], ['<option value="all">كل الحالات الصحية</option>'], ['<option value="custom">حالات خاصة / مخصصة</option>']);
      fillSel('benFilterEdu', lk.education || [], ['<option value="all">كل المستويات التعليمية</option>'], ['<option value="custom">شهادات وتخصصات مخصصة</option>']);
      fillSel('benMaritalStatus', lk.marital || [], ['<option value="">-- غير محدد --</option>']);
      fillDatalist('aidTypesDatalist', DEFAULT_LOOKUPS.aidType, lk.aidType, getWorkspaceUniqueValues(state.aidRecords, a => a.type));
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
      setSelfRegViewMode(mode, false);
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
      campaignEditor, clearPersonSelections, closeAllHeaderMenus, closeModal,
      cloudPick: window.__tamkeenCore.cloudHelpers.cloudPick,
      deleteRecordFromCloud: (...args) => cloud.deleteRecordFromCloud(...args),
      batchUpsertToCloud: (...args) => cloud.batchUpsertToCloud(...args),
      syncRecordToCloud: (...args) => cloud.syncRecordToCloud(...args),
      syncFromCloud: (...args) => cloud.syncFromCloud(...args),
      manualCloudSync: (...args) => cloud.manualCloudSync(...args),
      processSyncQueue: () => cloud.processSyncQueue(),
      toCloudRow: (...args) => cloud.toCloudRow(...args),
      fromCloudRow: (...args) => cloud.fromCloudRow(...args),
      ensureXlsxLoaded, escapeHtml, fillDatalist, formatIsoDate,
      getActiveManagerId, getListPage, getManagerFilterValue, getResponsiveViewMode,
      getWorkspaceUniqueValues, hashPassword, idbEnqueue, isSuperAdmin, mountModal,
      normAr, normalizeCampaigns, normalizeChildrenArr, nowDateTimeEn,
      openConfirmModal, openModal, openOfflineDB, openPrintWindow, openWelcomeModal,
      persistAll, printModalCard, readFamilyCount: window.__tamkeenCore.cloudHelpers.readFamilyCount,
      recordAuditLog, refreshAllViews, registerModalBinder, rememberBellMessages,
      renderDashboard, renderManagerBadge, renderPagedMarkup, renderThreeDotsBtn,
      saveStateToIndexedDB, showToast, switchTab, syncAllDynamicDropdowns,
      toEnDigits, todayISO, triggerDownload, updateRoleUI,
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
      get selfRegPickerSession() { return selfRegPickerSession; },
      set selfRegPickerSession(v) { selfRegPickerSession = v; },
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
      get getFilteredSelfRegistrations() { return registrants.getFilteredSelfRegistrations; },
      get registrantInWorkspace() { return registrants.registrantInWorkspace; },
      get registrationConflictMessage() { return registrants.registrationConflictMessage; },
      get renderBeneficiaries() { return registrants.renderBeneficiaries; },
      get renderMyRequestsView() { return registrants.renderMyRequestsView; },
      get selectedRegistrantIdsForWorkspace() { return registrants.selectedRegistrantIdsForWorkspace; },
      get selfRegPickerKey() { return registrants.selfRegPickerKey; },
      get syncCreatorFilterDropdown() { return registrants.syncCreatorFilterDropdown; },
      get updatePendingBadges() { return registrants.updatePendingBadges; },
      get openBulkImportModal() { return registrantsImport.openBulkImportModal; },

      get ensureAidInAddons() { return operations.ensureAidInAddons; },
      get ensureWorkshopInAddons() { return operations.ensureWorkshopInAddons; },
      get getDonorActivityCount() { return operations.getDonorActivityCount; },
      get getDonorActivityCountsMap() { return operations.getDonorActivityCountsMap; },
      get getFilteredAidBatches() { return operations.getFilteredAidBatches; },
      get getFilteredDonors() { return operations.getFilteredDonors; },
      get getFilteredWorkshops() { return operations.getFilteredWorkshops; },
      get pickerWorkspace() { return operations.pickerWorkspace; },
      get renderAidView() { return operations.renderAidView; },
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
      canUseSelfRegPicker, canViewBellMessage, loadCitizenNotifications, mergeCloudRegistrants,
      registrantInWorkspace, renderApprovalsView, renderBeneficiaries, renderMyRequestsView,
      renderSelfRegPicker, renderSelfRegistrationsView, selfRegPickerKey,
      setBeneficiaryViewMode, setSelfRegViewMode, syncCreatorFilterDropdown, updatePendingBadges,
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
      getDefaultPasswordHash: () => defaultPasswordHash,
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
      document.getElementById('mobileMenuLoginBtn')?.addEventListener('click', () => { closeMobileHeaderDropdown(); handleLogout(); });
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

      document.getElementById('resetSelfRegFiltersBtn')?.addEventListener('click', () => {
        const inp = document.getElementById('selfRegSearchInput');
        if (inp) inp.value = '';
        renderSelfRegistrationsView();
        showToast('تمت إعادة ضبط البحث والتصفية');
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
    const checkBrowserSession = () => {
      if (currentSessionToken && readBrowserSessionToken() !== currentSessionToken) lockManagerApp();
    };
    window.addEventListener('storage', event => { if (event.key === SESSION_STORAGE_KEY || event.key === null) checkBrowserSession(); });
    window.addEventListener('pageshow', event => { if (event.persisted) checkBrowserSession(); });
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
    const requiredCore = ['utils', 'storage', 'cloud'];
    const requiredModules = ['modals', 'registrants', 'registrantsImport', 'operations', 'reports', 'admin'];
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
      }
      return;
    }
    managerStarted = true;
    void initializeManager(modules);
  }

  startManager();
  if (!managerStarted && document.readyState !== 'complete') {
    window.addEventListener('DOMContentLoaded', startManager, { once: true });
    window.addEventListener('load', startManager, { once: true });
  }
})();
