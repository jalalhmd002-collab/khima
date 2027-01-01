// Manager registrants, citizen data, notifications, and staff requests
window.__tamkeenModules = window.__tamkeenModules || {};
window.__tamkeenModules.registrants = function createTamkeenRegistrants(shared) {
  'use strict';

  const {
    state, STANDARD_EDUS, bindLiveListSearch, buildPrintDocumentHtml, calculateAge,
    canManageCitizenRequests, closeAllHeaderMenus, closeModal, cloudPick,
    deleteRecordFromCloud, escapeHtml, formatIsoDate, fromCloudRow,
    getActiveManagerId, getListPage, getManagerFilterValue, isSuperAdmin,
    manualCloudSync, mountModal, normAr, normalizeCampaigns, normalizeChildrenArr,
    nowDateTimeEn, openConfirmModal, openModal, openPrintWindow, persistAll,
    printModalCard, readFamilyCount, recordAuditLog, refreshAllViews,
    registerModalBinder, rememberBellMessages, renderDashboard, renderManagerBadge,
    renderPagedMarkup, renderThreeDotsBtn, saveStateToIndexedDB, showToast,
    switchTab, syncFromCloud, syncRecordToCloud, toEnDigits, todayISO,
    cleanDigits, isValidNationalID, isValidPhone, normalizePersonHealth,
    normalizeSpouses, normalizeFamilyMembers, computeFamilyCount, extractAllRecordNationalIds,
  } = shared;

  // Duplicate prevention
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
    if (!shared.cloudClient || !navigator.onLine) return statuses;
    for (let start = 0; start < input.length; start += 100) {
      const batch = input.slice(start, start + 100);
      const { data, error } = await shared.cloudClient.rpc('check_registration_duplicates', {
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

  // Global key-field uniqueness check across heads, spouses, and dependents
  function findDuplicateNationalIdInSystem(candidateId, { excludeBenKey = '', excludeSelfRegId = '' } = {}) {
    const clean = cleanDigits(candidateId);
    if (!clean) return null;
    for (const b of (state.beneficiaries || [])) {
      if (excludeBenKey && selfRegPickerKey(b) === excludeBenKey) continue;
      if (excludeSelfRegId && b.sourceRegistrationId && String(b.sourceRegistrationId) === String(excludeSelfRegId)) continue;
      for (const item of extractAllRecordNationalIds(b)) {
        if (item.id === clean) {
          return { source: 'سجل المسجلين', holder: b.fullName || b.nationalId, role: item.role, name: item.name };
        }
      }
    }
    for (const r of (state.selfRegistrations || [])) {
      if (excludeSelfRegId && String(r.id) === String(excludeSelfRegId)) continue;
      if (excludeBenKey && selfRegPickerKey(r) === excludeBenKey) continue;
      for (const item of extractAllRecordNationalIds(r)) {
        if (item.id === clean) {
          return { source: 'بيانات المواطنين', holder: r.fullName || r.nationalId, role: item.role, name: item.name };
        }
      }
    }
    return null;
  }

  // Database versions
  const registrantFields = {
    fullName: 'الاسم الكامل', gender: 'الجنس', phone: 'الهاتف', altPhone: 'الهاتف البديل',
    dob: 'تاريخ الميلاد', maritalStatus: 'الحالة الاجتماعية',
    familyCount: 'عدد أفراد الأسرة', education: 'التعليم', region: 'المنطقة', address: 'العنوان',
    healthStatus: 'الوضع الصحي', illnessName: 'اسم المرض', notes: 'الملاحظات'
  };

  const registrantFamilyFields = {
    educationStatus: 'الحالة التعليمية', educationLevel: 'المستوى التعليمي',
    altPhone: 'الهاتف البديل', whatsapp: 'الهاتف البديل', gender: 'الجنس',
    isSick: 'الحالة الصحية', illnessName: 'اسم المرض', healthDetails: 'اسم المرض',
    isPregnant: 'حامل', isBreastfeeding: 'مرضعة',
    spouses: 'بيانات الزوجات / الزوج',
    spouseName: 'اسم الزوج أو الزوجة',
    spouseNationalId: 'هوية الزوج أو الزوجة', spouseDob: 'ميلاد الزوج أو الزوجة', spousePhone: 'هاتف الزوج أو الزوجة',
    familyMembers: 'أفراد الأسرة', selectedChildren: 'الأبناء المختارون'
  };

  function registrantDbFields(row, source) {
    const fields = {};
    const family = row.citizenFamily || (source === 'self_registrations' ? row : {});
    const aliases = {
      fullName: ['full_name'], gender: ['gender'], dob: ['birth_date'], maritalStatus: ['marital_status'], familyCount: ['family_count', 'family_size'],
      healthStatus: ['health_status'], isSick: ['is_sick'], illnessName: ['illness_name', 'health_details', 'healthDetails'],
      healthDetails: ['health_details', 'illness_name'], isPregnant: ['is_pregnant'], isBreastfeeding: ['is_breastfeeding', 'is_nursing'],
      spouses: ['spouses'], spouseName: ['spouse_name'],
      spouseNationalId: ['spouse_national_id', 'spouse_id'], spouseDob: ['spouse_dob'], spousePhone: ['spouse_phone'],
      familyMembers: ['family_members'], selectedChildren: ['selected_children'],
      altPhone: ['alt_phone', 'whatsapp', 'whatsapp_number'], whatsapp: ['whatsapp_number', 'alt_phone', 'altPhone']
    };
    for (const [data, keys] of [[row, registrantFields], [family, registrantFamilyFields]]) {
      for (const key of Object.keys(keys)) {
        const columns = [key, ...(aliases[key] || [])];
        const fromRemoteRow = data === row && source && row._rawKeys?.length;
        if (fromRemoteRow && !columns.some(column => row._rawKeys.includes(column) || Object.hasOwn(family, column)) &&
          !(key.startsWith('spouse') && row._rawKeys.includes('spouse'))) continue;
        const value = cloudPick(data, ...columns);
        if (value === undefined) continue;
        fields[key] = key === 'familyCount' ? (readFamilyCount(data) ?? '') :
          key === 'spouses' ? normalizeSpouses(value) :
          key === 'familyMembers' ? normalizeFamilyMembers(value) :
          key === 'selectedChildren' ? normalizeChildrenArr(value) :
          ['isSick', 'isPregnant', 'isBreastfeeding'].includes(key) ? Boolean(value) :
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

  // Keep the source snapshots for the original form and update comparisons.
  function mergeCitizenRecords(records) {
    let changed = false;
    const registry = new Map();
    for (const row of state.beneficiaries) {
      if (!row.beneficiaryStatus) {
        row.beneficiaryStatus = 'active';
        changed = true;
      }
      registry.set(selfRegPickerKey(row), row);
    }
    for (const record of [...records].sort(newestDbRegistrationFirst)) {
      const key = selfRegPickerKey(record);
      if (!key || registry.has(key)) continue;
      const { id, status, _rawKeys, ...fields } = record;
      const snapshot = registrantDbFields(record, 'self_registrations');
      const row = {
        ...structuredClone(fields), ...snapshot, sourceRegistrationId: id, beneficiaryStatus: 'archived',
        citizenFamily: Object.fromEntries(Object.entries(snapshot).filter(([name]) => Object.hasOwn(registrantFamilyFields, name))),
        reviewedDbVersions: { self_registrations: { updatedAt: record.updatedAt || '', key: registrantValueKey(snapshot) } }
      };
      state.beneficiaries.push(row);
      registry.set(key, row);
      changed = true;
    }
    return changed;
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
          if (incoming.beneficiaryStatus) local.beneficiaryStatus = incoming.beneficiaryStatus;
          stageRegistrantDbUpdate(local, incoming, 'beneficiaries');
        } else {
          state.beneficiaries.push(incoming);
          registry.set(selfRegPickerKey(incoming), incoming);
        }
      }
    }
    if (staged.beneficiaries || staged.self_registrations) {
      const registrations = getSelfRegPickerRecords(newestDbRegistrationFirst);
      mergeCitizenRecords(registrations.values());
      for (const row of state.beneficiaries.filter(visible)) {
        const registration = registrations.get(selfRegPickerKey(row));
        if (registration) stageRegistrantDbUpdate(row, registration, 'self_registrations');
      }
    }
  }

  // Citizen notifications and staff messages
  function clearBellView() {
    const knownIds = rows => new Set(rows.map(row => String(row.id)));
    shared.clearedBellView = {
      userId: state.currentUser.id, managerId: getActiveManagerId(), openedAt: Date.now(),
      messages: knownIds([...state.bellMessages.values(), ...state.pendingRequests.filter(row => row.requestType === 'employee_note')]),
      registrations: knownIds(state.selfRegistrations),
      notices: knownIds(shared.citizenNotifications)
    };
    shared.renderedBellMessages = '';
    document.getElementById('citizenBellList').replaceChildren();
    document.getElementById('citizenBellNoticeList').replaceChildren();
    ['bellMessagesPaginationBar', 'bellNoticesPaginationBar'].forEach(id => {
      const bar = document.getElementById(id);
      bar.hidden = true;
      shared.listPages.delete(bar);
    });
    document.getElementById('citizenBellNotices').classList.add('hidden');
    const badge = document.getElementById('citizenBellBadge');
    badge.textContent = '0';
    badge.classList.add('hidden');
    document.getElementById('citizenBellBtn').setAttribute('aria-label', 'الرسائل والإشعارات (0)');
  }

  function isNewBellItem(clearedView, kind, id, time) {
    return !clearedView || (!clearedView[kind].has(String(id)) && Date.parse(time) >= clearedView.openedAt);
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
    const messages = threads.flatMap((thread, key) => thread.map((row, index) => ({ key, row, index })));
    const { rows: page } = getListPage('bellMessagesPaginationBar', messages, () => renderBellMessages(list, clearedView));
    const pageThreads = new Map();
    for (const item of page) {
      if (!pageThreads.has(item.key)) pageThreads.set(item.key, []);
      pageThreads.get(item.key).push(item);
    }
    const emptyList = clearedView ? '' : '<li class="p-2 text-xs text-slate-500">لا توجد رسائل</li>';
    const html = page.length ? [...pageThreads.values()].map(thread => `<li><ul class="space-y-1.5">
      ${thread.map(({ row, index }) => {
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
    if (shared.renderedBellMessages === viewKey) return;
    const openForm = list.querySelector('form:not([hidden])');
    const draft = openForm?.querySelector('textarea');
    const focused = document.activeElement === draft;
    const scrollTop = menu.scrollTop;
    shared.renderedBellMessages = viewKey;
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
      id: 'MSG-' + (crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2)),
      requestType: 'employee_note', nationalId: '',
      submittedById: employeeId, submittedByName: employeeName, managerId,
      submittedAt: new Date().toISOString(), status: 'pending', newData: data
    };
  }

  async function loadCitizenNotifications() {
    renderCitizenNotifications();
    if (!canManageCitizenRequests() || !shared.cloudClient || !navigator.onLine) return;
    const user = state.currentUser;
    try {
      const managerId = isSuperAdmin() ? null : getActiveManagerId();
      const fetchNotices = sort => {
        const columns = 'id,manager_id,national_id,citizen_name,message';
        const query = shared.cloudClient.from('admin_notifications')
          .select(sort === 'created_at' ? columns + ',created_at' : columns)
          .order(sort, { ascending: false }).limit(40);
        return managerId === null ? query : query.eq('manager_id', managerId);
      };
      let response = await fetchNotices('created_at');
      if (response.error && /\bcreated_at\b/i.test(response.error.message) &&
        (response.status === 400 || ['42703', 'PGRST204'].includes(response.error.code))) {
        response = await fetchNotices('id');
      }
      const { data, error } = response;
      if (error) throw error;
      if (state.currentUser?.id !== user.id || !canManageCitizenRequests()) return;
      shared.citizenNotifications = (data || []).filter(row => /^(حدّث المواطن بياناته مباشرة|قام المواطن بتحديث بياناته الأسرية)/.test(row.message));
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
    const clearedView = shared.clearedBellView?.userId === state.currentUser?.id &&
      shared.clearedBellView?.managerId === getActiveManagerId() ? shared.clearedBellView : null;
    if (canOpenBell) {
      renderBellMessages(messages, clearedView);
    } else {
      messages.replaceChildren();
      shared.renderedBellMessages = '';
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
      ...registrations.map(r => ({ name: r.fullName, nationalId: r.nationalId, time: r.createdAt, requestId: r.id, message: 'تسجيل مواطن' })),
      ...shared.citizenNotifications.filter(r =>
        inWorkspace(r.manager_id) && isNewBellItem(clearedView, 'notices', r.id, r.created_at)
      ).map(r => ({ name: r.citizen_name, nationalId: r.national_id, time: r.created_at, message: r.message }))
    ].sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));
    const { rows: page } = getListPage('bellNoticesPaginationBar', items, renderCitizenNotifications);
    if (clearedView && !items.length) {
      notices.classList.add('hidden');
      list.replaceChildren();
      return;
    }
    list.innerHTML = page.length ? page.map(item => {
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

  // Citizen data and family card
  function formatSpouseSummaryText(s) {
    if (!s || typeof s !== 'object') return '';
    const health = normalizePersonHealth(s);
    const flags = [
      health.isSick ? `مريض: ${health.illnessName || 'غير محدد'}` : 'سليم',
      s.is_pregnant ? 'حامل' : '',
      s.is_breastfeeding ? 'مرضعة' : ''
    ].filter(Boolean).join('، ');
    const parts = [
      s.full_name ? `الاسم: ${s.full_name}` : '',
      s.national_id ? `الهوية: ${toEnDigits(s.national_id)}` : '',
      s.dob ? `الميلاد: ${formatIsoDate(s.dob) || toEnDigits(s.dob)}` : '',
      flags ? `الحالة: ${flags}` : ''
    ].filter(Boolean);
    return parts.join(' - ');
  }

  function formatFamilyMemberText(m) {
    if (!m || typeof m !== 'object') return String(m || '');
    const name = m.full_name || m.fullName || m.name || '-';
    const rel = m.relation || m.relationship || m.kinship || '';
    const nid = m.national_id || m.nationalId || '';
    const dobOrAge = m.dob || m.birth_date || (m.age !== undefined && m.age !== '' ? `العمر: ${m.age}` : '');
    const health = normalizePersonHealth(m);
    const healthText = health.isSick ? `مريض (${health.illnessName || 'غير محدد'})` : 'سليم';
    const parts = [rel, m.gender, dobOrAge, nid ? `هوية: ${nid}` : '', healthText,
      m.educationStatus || m.educationLevel ? educationText(m) : ''].filter(Boolean);
    return parts.length ? `${name} (${parts.join(' - ')})` : name;
  }

  function registrantHealth(row) {
    const family = row.citizenFamily || {};
    return normalizePersonHealth({
      isSick: row.isSick ?? row.is_sick ?? family.isSick ?? family.is_sick,
      illnessName: row.illnessName || row.illness_name || row.healthDetails || row.health_details ||
        family.illnessName || family.illness_name || family.healthDetails || family.health_details,
      healthStatus: row.healthStatus || row.health_status || family.healthStatus || family.health_status
    });
  }

  function matchesFamilySearch(row, search) {
    const r = { ...row.citizenFamily, ...row };
    const spouses = normalizeSpouses(r.spouses, r).map(formatSpouseSummaryText);
    const members = Array.isArray(r.familyMembers) ? r.familyMembers.map(formatFamilyMemberText) : [];
    return normAr([r.nationalId, r.fullName, r.gender, r.phone, r.altPhone, r.whatsapp, shared.residentialRegion(row), r.address,
      r.education, r.healthStatus, registrantHealth(row).illnessName, r.spouseName, r.spouseNationalId,
      r.spousePhone, r.notes, ...spouses, ...members].join(' ')).includes(search);
  }

  function getFilteredSelfRegistrations() {
    const search = normAr(document.getElementById('beneficiarySearchInput')?.value || '');
    return state.selfRegistrations.filter(row => !search || matchesFamilySearch(row, search));
  }

  const noSchool = 'لم يدرس أبداً / دون سن الدراسة';
  const educationStatuses = ['يدرس حالياً', 'أنهى الدراسة / متخرج', 'لا يدرس / منقطع', noSchool];
  const educationLevels = ['حضانة', 'روضة / تمهيدي', 'ابتدائي / أساسي', 'إعدادي', 'ثانوي (توجيهي)',
    'دبلوم متوسط', 'بكالوريوس (جامعي)', 'دراسات عليا (ماجستير / دكتوراه)'];

  function educationText(person) {
    const status = person.educationStatus;
    if (status === noSchool) return status;
    return [status, person.educationLevel].filter(Boolean).join(' · ') || person.education || 'غير محدد';
  }

  function spouseGender(gender) {
    return gender === 'أنثى' ? 'ذكر' : gender === 'ذكر' ? 'أنثى' : '';
  }

  function renderFamilyModal(r, beneficiary = null) {
    mountModal('selfRegFamilyModal');
    document.getElementById('registrantDbUpdateReview')?.remove();
    const cf = (r.citizenFamily && typeof r.citizenFamily === 'object') ? r.citizenFamily : {};
    const gender = r.gender || cf.gender || '';
    const head = { ...cf, ...r };
    document.getElementById('selfRegHeadDetails').innerHTML = `
      <strong>رب الأسرة: ${escapeHtml(head.fullName || '-')}</strong>
      <div class="flex flex-wrap gap-3">
        <span>الجنس: ${escapeHtml(gender || 'غير محدد')}</span>
        <span>الحالة الصحية: ${escapeHtml(normalizePersonHealth(head).healthStatus)}</span>
        <span>التعليم: ${escapeHtml(educationText(head))}</span>
        ${gender === 'أنثى' && head.isPregnant ? '<span>حامل</span>' : ''}
        ${gender === 'أنثى' && head.isBreastfeeding ? '<span>مرضعة</span>' : ''}
        ${head.altPhone ? `<span>الهاتف البديل: ${escapeHtml(head.altPhone)}</span>` : ''}
      </div>`;
    const spouses = normalizeSpouses(r.spouses ?? cf.spouses, {
      spouseName: r.spouseName ?? cf.spouseName,
      spouseNationalId: r.spouseNationalId ?? cf.spouseNationalId,
      spouseDob: r.spouseDob ?? cf.spouseDob
    });
    const members = normalizeFamilyMembers(r.familyMembers ?? cf.familyMembers);
    const autoCount = computeFamilyCount({ maritalStatus: r.maritalStatus, spouses, familyMembers: members });
    const storedCount = readFamilyCount(r);
    const displayCount = (spouses.length || members.length) ? autoCount : (storedCount ?? autoCount);

    document.getElementById('selfRegFamilyTitle').textContent = `أفراد الأسرة والأبناء — ${r.fullName || ''}`;
    document.getElementById('selfRegFamilySubtitle').textContent = `${toEnDigits(r.nationalId || '-')} | عدد أفراد الأسرة: ${toEnDigits(String(displayCount))}`;

    const spouseBox = document.getElementById('selfRegSpouseBox');
    const spouseBoxTitle = document.getElementById('selfRegSpouseBoxTitle');
    const spouseDetails = document.getElementById('selfRegSpouseDetails');
    if (spouses.length) {
      spouseBox.classList.remove('hidden');
      if (spouseBoxTitle) {
        spouseBoxTitle.textContent = gender === 'أنثى' ? 'بيانات الزوج:' : (spouses.length > 1 ? `بيانات الزوجات (${spouses.length}):` : 'بيانات الزوجة:');
      }
      spouseDetails.innerHTML = spouses.map((sp, idx) => {
        const health = normalizePersonHealth(sp);
        const label = gender === 'أنثى' ? 'الزوج' : (spouses.length > 1 ? `الزوجة (${idx + 1})` : 'الزوجة');
        const healthBadge = health.isSick
          ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">مريض: ${escapeHtml(health.illnessName || 'غير محدد')}</span>`
          : `<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">سليم</span>`;
        const matBadges = [
          sp.is_pregnant ? '<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-pink-100 text-pink-800 font-bold">حامل</span>' : '',
          sp.is_breastfeeding ? '<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-fuchsia-100 text-fuchsia-800 font-bold">مرضعة</span>' : ''
        ].filter(Boolean).join(' ');
        return `<div class="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-slate-900">${escapeHtml(label)}: ${escapeHtml(sp.full_name || '-')}</span>
            <div class="flex flex-wrap items-center gap-1">${healthBadge} ${matBadges}</div>
          </div>
          <div class="text-[11px] text-slate-600 flex flex-wrap gap-3">
            <span>الهوية: <strong class="num-en">${escapeHtml(toEnDigits(sp.national_id || '-'))}</strong></span>
            <span>تاريخ الميلاد: <strong class="num-en">${escapeHtml(formatIsoDate(sp.dob) || '-')}</strong></span>
            <span>الجنس: ${escapeHtml(sp.gender || spouseGender(gender) || 'غير محدد')}</span>
            <span>التعليم: ${escapeHtml(educationText(sp))}</span>
          </div>
        </div>`;
      }).join('');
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
    renderPagedMarkup('familyPaginationBar', listEl, members, (page, startIndex) => !page.length ?
      '<div class="p-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-slate-200">لا توجد بيانات للأبناء أو أفراد الأسرة في هذا السجل.</div>' : `<div class="max-w-full overflow-x-auto border border-slate-200 rounded-xl"><table class="w-full text-right text-xs"><thead class="bg-slate-50 text-slate-700 font-bold border-b border-slate-200"><tr><th class="p-2.5">#</th><th class="p-2.5">الاسم</th><th class="p-2.5">رقم الهوية</th><th class="p-2.5">تاريخ الميلاد</th><th class="p-2.5">الجنس</th><th class="p-2.5">الحالة الصحية</th><th class="p-2.5">التعليم</th></tr></thead><tbody class="divide-y divide-slate-100">${page.map((m, idx) => {
        const health = normalizePersonHealth(m);
        const healthCell = health.isSick
          ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">مريض: ${escapeHtml(health.illnessName || 'غير محدد')}</span>`
          : `<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">سليم</span>`;
        return `<tr><td class="p-2.5 num-en text-slate-500">${startIndex + idx + 1}</td><td class="p-2.5 font-semibold text-slate-900">${escapeHtml(m.full_name || '-')}</td><td class="p-2.5 num-en text-slate-700">${escapeHtml(toEnDigits(m.national_id || '-'))}</td><td class="p-2.5 num-en text-slate-700">${escapeHtml(formatIsoDate(m.dob) || '-')}</td><td class="p-2.5">${escapeHtml(m.gender || "غير محدد")}</td><td class="p-2.5">${healthCell}</td><td class="p-2.5">${escapeHtml(educationText(m))}</td></tr>`;
      }).join('')}</tbody></table></div>`, selfRegPickerKey(r));
    if (beneficiary?.pendingDbUpdate && canApproveRegistrantUpdate(beneficiary)) {
      listEl.before(renderRegistrantDbUpdateReview(beneficiary));
    }
    openModal('selfRegFamilyModal');
  }

  // Unified Family Card Editor Controller (shared between beneficiaryModal and selfRegEditModal)
  let familyRadioSeq = 0;

  function normalizeMaritalOptionValue(raw) {
    const val = String(raw || '').trim();
    if (val === 'متزوج' || val === 'متزوجة') return 'متزوج/متزوجة';
    if (val === 'أعزب' || val === 'عزباء') return 'أعزب/عزباء';
    if (val === 'أرمل' || val === 'أرملة') return 'أرمل/أرملة';
    if (val === 'مطلق' || val === 'مطلقة') return 'مطلق/مطلقة';
    if (val === 'مهجور' || val === 'مهجورة') return 'مهجور/ة';
    return val;
  }

  function mountEducation(container, person) {
    const options = values => values.map(value => `<option>${value}</option>`).join('');
    container.innerHTML = `
      <label class="app-label min-w-0">الحالة التعليمية *
        <select class="app-input family-education-status" required>
          <option value="">اختر الحالة</option>${options(educationStatuses)}
        </select>
      </label>
      <label class="app-label min-w-0">المستوى التعليمي *
        <select class="app-input family-education-level">
          <option value="">اختر المستوى</option>${options(educationLevels)}
        </select>
      </label>`;
    const status = container.querySelector('.family-education-status');
    const level = container.querySelector('.family-education-level');
    status.value = person.educationStatus || '';
    level.value = person.educationLevel || '';
    function syncLevel() {
      const show = Boolean(status.value && status.value !== noSchool);
      level.parentElement.classList.toggle('hidden', !show);
      level.disabled = !show;
      level.required = show;
      if (!show) level.value = '';
    }
    status.addEventListener('change', syncLevel);
    syncLevel();
  }

  function readEducation(container, label, fail) {
    const status = container.querySelector('.family-education-status');
    const level = container.querySelector('.family-education-level');
    if (fail && !status.value) return fail(`اختر الحالة التعليمية لـ ${label}`, status);
    if (fail && level.required && !level.value) return fail(`اختر المستوى التعليمي لـ ${label}`, level);
    return { educationStatus: status.value, educationLevel: level.disabled ? '' : level.value };
  }

  function createFamilyFormController(cfg) {
    const headEducation = () => document.getElementById(cfg.headEducationId);
    const getEl = id => document.getElementById(id);
    const getGender = () => document.querySelector(`input[name="${cfg.genderName}"]:checked`)?.value || 'ذكر';
    const isMarried = () => (getEl(cfg.maritalId)?.value || '').includes('متزوج');
    let excludeContext = {};

    function setExcludeContext(ctx) {
      excludeContext = ctx || {};
    }

    function updateNationalIdBadge(inputEl, hintEl) {
      if (!inputEl || !hintEl) return;
      const clean = cleanDigits(inputEl.value).slice(0, 9);
      if (inputEl.value !== clean) inputEl.value = clean;
      if (!clean) {
        hintEl.classList.add('hidden');
        inputEl.classList.remove('border-rose-500', 'border-emerald-500');
        return;
      }
      if (clean.length < 9) {
        hintEl.textContent = 'رقم الهوية يجب أن يتكون من 9 أرقام';
        hintEl.className = 'text-[11px] font-bold mt-1 block text-amber-600';
        inputEl.classList.remove('border-rose-500', 'border-emerald-500');
        return;
      }
      if (!isValidNationalID(clean)) {
        hintEl.textContent = 'رقم الهوية غير صحيح حسب معادلة التحقق الحسابية';
        hintEl.className = 'text-[11px] font-bold mt-1 block text-rose-600';
        inputEl.classList.add('border-rose-500');
        inputEl.classList.remove('border-emerald-500');
        return;
      }
      const dup = findDuplicateNationalIdInSystem(clean, excludeContext);
      if (dup) {
        hintEl.textContent = `مكرر: مسجل مسبقاً في ${dup.source} (${dup.holder})`;
        hintEl.className = 'text-[11px] font-bold mt-1 block text-rose-600';
        inputEl.classList.add('border-rose-500');
        inputEl.classList.remove('border-emerald-500');
        return;
      }
      hintEl.textContent = '✓ رقم هوية صحيح ومتاح';
      hintEl.className = 'text-[11px] font-bold mt-1 block text-emerald-600';
      inputEl.classList.remove('border-rose-500');
      inputEl.classList.add('border-emerald-500');
    }

    function readCurrentSpousesFromDom() {
      const container = getEl(cfg.spousesContainerId);
      if (!container) return [];
      return Array.from(container.querySelectorAll('.selfreg-spouse-card')).map(card => {
        const sick = card.querySelector('.family-s-health[value="sick"]')?.checked || false;
        return {
          ...readEducation(card),
          full_name: card.querySelector('.family-s-name')?.value.trim() || '',
          national_id: cleanDigits(card.querySelector('.family-s-nid')?.value || ''),
          dob: formatIsoDate(card.querySelector('.family-s-dob')?.value || ''),
          is_sick: sick,
          illness_name: sick ? (card.querySelector('.family-s-illness')?.value.trim() || '') : '',
          is_pregnant: card.querySelector('.family-s-pregnant')?.checked || false,
          is_breastfeeding: card.querySelector('.family-s-breastfeeding')?.checked || false
        };
      });
    }

    function syncFamilyCount() {
      const countInput = getEl(cfg.familyCountId);
      const hintEl = getEl(cfg.familyFormulaHintId);
      const container = getEl(cfg.spousesContainerId);
      const listEl = getEl(cfg.membersListId);
      const spouseCount = isMarried() && container ? container.querySelectorAll('.selfreg-spouse-card').length : 0;
      const memberCount = listEl ? listEl.querySelectorAll('.selfreg-member-row').length : 0;
      const total = 1 + spouseCount + memberCount;
      if (countInput) countInput.value = String(total);
      if (hintEl) {
        const partnerLabel = getGender() === 'أنثى' ? 'زوج' : (spouseCount > 1 ? 'زوجات' : 'زوجة');
        const parts = ['1 رب أسرة'];
        if (spouseCount > 0) parts.push(`${spouseCount} ${partnerLabel}`);
        if (memberCount > 0) parts.push(`${memberCount} ${memberCount === 1 ? 'ابن/فرد' : 'أبناء/أفراد'}`);
        hintEl.textContent = `الحساب التلقائي: ${parts.join(' + ')} = ${total} ${total === 1 ? 'فرد' : 'أفراد'}`;
      }
    }

    function syncHeadHealthAndGender() {
      const gender = getGender();
      const headSick = document.querySelector(`input[name="${cfg.headHealthName}"]:checked`)?.value === 'sick';
      const illnessWrap = getEl(cfg.headIllnessWrapId);
      if (illnessWrap) illnessWrap.classList.toggle('hidden', !headSick);
      const matWrap = getEl(cfg.headMaternityWrapId);
      if (matWrap) {
        matWrap.classList.toggle('hidden', gender !== 'أنثى');
        if (gender !== 'أنثى') {
          const p = getEl(cfg.headPregnantId);
          const b = getEl(cfg.headBreastfeedingId);
          if (p) p.checked = false;
          if (b) b.checked = false;
        }
      }
    }

    function buildSpouseCard(sp = {}, index = 0, isFemaleHead = false, totalCount = 1) {
      const radioName = `${cfg.prefix}_sp_health_${++familyRadioSeq}`;
      const health = normalizePersonHealth(sp);
      const title = isFemaleHead ? 'بيانات الزوج' : (totalCount > 1 ? `بيانات الزوجة (${index + 1})` : 'بيانات الزوجة');
      const card = document.createElement('div');
      card.className = 'selfreg-spouse-card p-3.5 rounded-xl border border-slate-200 bg-white space-y-3';
      card.innerHTML = `
        <div class="flex items-center justify-between border-b border-slate-100 pb-1.5">
          <span class="font-extrabold text-xs text-sky-800">${escapeHtml(title)}</span>
        </div>
        <div>
          <label class="app-label">${isFemaleHead ? 'اسم الزوج الرباعي *' : 'اسم الزوجة الرباعي *'}</label>
          <input type="text" class="app-input family-s-name font-semibold" value="${escapeHtml(sp.full_name || '')}" placeholder="الاسم الرباعي">
          <div class="family-inline-health">
            <span class="text-[11px] text-slate-500 font-bold">الحالة الصحية:</span>
            <label class="family-health-pill">
              <input type="radio" name="${radioName}" value="healthy" class="family-s-health" ${!health.isSick ? 'checked' : ''}>
              <span>سليم</span>
            </label>
            <label class="family-health-pill">
              <input type="radio" name="${radioName}" value="sick" class="family-s-health" ${health.isSick ? 'checked' : ''}>
              <span>مريض</span>
            </label>
          </div>
          <div class="family-s-illness-wrap ${health.isSick ? '' : 'hidden'} mt-2">
            <label class="app-label text-rose-700">اسم المرض / الحالة الصحية *</label>
            <input type="text" class="app-input family-s-illness border-rose-300" list="illnessDatalist" value="${escapeHtml(health.illnessName || '')}" placeholder="اكتب اسم المرض...">
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label class="app-label">رقم الهوية (9 أرقام صحيحة) *</label>
            <input type="text" inputmode="numeric" maxlength="9" class="app-input num-en font-bold family-s-nid" value="${escapeHtml(cleanDigits(sp.national_id || ''))}" placeholder="9 أرقام">
            <span class="family-s-nid-hint hidden text-[11px] font-bold mt-1 block"></span>
          </div>
          <div>
            <label class="app-label">تاريخ الميلاد *</label>
            <input type="hidden" class="split-date-input family-s-dob" data-year-min="1920" data-year-max="2026" value="${escapeHtml(formatIsoDate(sp.dob || ''))}">
          </div>
        </div>
        ${!isFemaleHead ? `
        <div class="flex flex-wrap items-center gap-2 pt-1">
          <label class="family-maternity-pill">
            <input type="checkbox" class="family-s-pregnant" ${sp.is_pregnant ? 'checked' : ''}>
            <span>حامل</span>
          </label>
          <label class="family-maternity-pill">
            <input type="checkbox" class="family-s-breastfeeding" ${sp.is_breastfeeding ? 'checked' : ''}>
            <span>مرضعة</span>
          </label>
        </div>` : ''}
      `;
      card.insertAdjacentHTML('beforeend', '<div class="grid grid-cols-2 gap-3"></div>');
      mountEducation(card.lastElementChild, sp);
      card.querySelectorAll('.family-s-health').forEach(rad => {
        rad.addEventListener('change', () => {
          const sick = card.querySelector('.family-s-health[value="sick"]')?.checked || false;
          const wrap = card.querySelector('.family-s-illness-wrap');
          if (wrap) wrap.classList.toggle('hidden', !sick);
          if (!sick) {
            const inp = card.querySelector('.family-s-illness');
            if (inp) inp.value = '';
          }
        });
      });
      const nidInput = card.querySelector('.family-s-nid');
      const nidHint = card.querySelector('.family-s-nid-hint');
      nidInput?.addEventListener('input', () => updateNationalIdBadge(nidInput, nidHint));
      return card;
    }

    function syncSpousesUI(presetSpouses = null) {
      const container = getEl(cfg.spousesContainerId);
      const wifeCountWrap = getEl(cfg.wifeCountWrapId);
      const wifeCountSel = getEl(cfg.wifeCountId);
      if (!container) return;

      const married = isMarried();
      const gender = getGender();
      const isFemaleHead = gender === 'أنثى';

      if (!married) {
        wifeCountWrap?.classList.add('hidden');
        container.classList.add('hidden');
        container.innerHTML = '';
        syncFamilyCount();
        return;
      }

      const existing = Array.isArray(presetSpouses) ? presetSpouses : readCurrentSpousesFromDom();
      let count = 1;
      if (isFemaleHead) {
        wifeCountWrap?.classList.add('hidden');
        count = 1;
      } else {
        wifeCountWrap?.classList.remove('hidden');
        if (Array.isArray(presetSpouses) && presetSpouses.length >= 1) {
          count = Math.min(4, Math.max(1, presetSpouses.length));
          if (wifeCountSel) wifeCountSel.value = String(count);
        } else {
          count = Math.min(4, Math.max(1, parseInt(wifeCountSel?.value || '1', 10) || 1));
        }
      }

      container.classList.remove('hidden');
      container.innerHTML = '';
      for (let i = 0; i < count; i++) {
        const card = buildSpouseCard(existing[i] || {}, i, isFemaleHead, count);
        container.appendChild(card);
        if (typeof window.__tamkeenInitSplitDates === 'function') window.__tamkeenInitSplitDates(card);
        shared.prepareChoices?.(card);
      }
      syncFamilyCount();
    }

    function addMemberRow(member = {}) {
      const listEl = getEl(cfg.membersListId);
      const hintEl = getEl(cfg.noMembersHintId);
      if (!listEl) return;
      const radioName = `${cfg.prefix}_mb_health_${++familyRadioSeq}`;
      const health = normalizePersonHealth(member);
      const row = document.createElement('div');
      row.className = 'selfreg-member-row p-3.5 rounded-xl border border-slate-200 bg-white space-y-3';
      row.innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div class="flex-1">
            <label class="app-label">اسم الابن / الفرد الكامل *</label>
            <input type="text" class="app-input family-m-name font-semibold" value="${escapeHtml(member.full_name || member.fullName || member.name || '')}" placeholder="الاسم الكامل">
            <div class="family-inline-health">
              <span class="text-[11px] text-slate-500 font-bold">الحالة الصحية:</span>
              <label class="family-health-pill">
                <input type="radio" name="${radioName}" value="healthy" class="family-m-health" ${!health.isSick ? 'checked' : ''}>
                <span>سليم</span>
              </label>
              <label class="family-health-pill">
                <input type="radio" name="${radioName}" value="sick" class="family-m-health" ${health.isSick ? 'checked' : ''}>
                <span>مريض</span>
              </label>
            </div>
            <div class="family-m-illness-wrap ${health.isSick ? '' : 'hidden'} mt-2">
              <label class="app-label text-rose-700">اسم المرض / الحالة الصحية *</label>
              <input type="text" class="app-input family-m-illness border-rose-300" list="illnessDatalist" value="${escapeHtml(health.illnessName || '')}" placeholder="اكتب اسم المرض...">
            </div>
          </div>
          <button type="button" class="family-m-del selfreg-m-del app-btn-sm border border-rose-400 text-rose-700 shrink-0 mt-5">حذف</button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label class="app-label">رقم الهوية (9 أرقام صحيحة) *</label>
            <input type="text" inputmode="numeric" maxlength="9" class="app-input num-en font-bold family-m-nid" value="${escapeHtml(cleanDigits(member.national_id || member.nationalId || ''))}" placeholder="9 أرقام">
            <span class="family-m-nid-hint hidden text-[11px] font-bold mt-1 block"></span>
          </div>
          <div>
            <label class="app-label">تاريخ الميلاد *</label>
            <input type="hidden" class="split-date-input family-m-dob" data-year-min="1920" data-year-max="2026" value="${escapeHtml(formatIsoDate(member.dob || member.birth_date || ''))}">
          </div>
        </div>
      `;
      row.insertAdjacentHTML('beforeend', `
        <label class="app-label block">الجنس *
          <select class="app-input family-m-gender" required>
            <option value="">اختر الجنس</option><option>ذكر</option><option>أنثى</option>
          </select>
        </label>
        <div class="grid grid-cols-2 gap-3"></div>`);
      row.querySelector('.family-m-gender').value = member.gender || '';
      mountEducation(row.lastElementChild, member);
      row.querySelectorAll('.family-m-health').forEach(rad => {
        rad.addEventListener('change', () => {
          const sick = row.querySelector('.family-m-health[value="sick"]')?.checked || false;
          const wrap = row.querySelector('.family-m-illness-wrap');
          if (wrap) wrap.classList.toggle('hidden', !sick);
          if (!sick) {
            const inp = row.querySelector('.family-m-illness');
            if (inp) inp.value = '';
          }
        });
      });
      const nidInput = row.querySelector('.family-m-nid');
      const nidHint = row.querySelector('.family-m-nid-hint');
      nidInput?.addEventListener('input', () => updateNationalIdBadge(nidInput, nidHint));

      listEl.appendChild(row);
      if (typeof window.__tamkeenInitSplitDates === 'function') window.__tamkeenInitSplitDates(row);
      shared.prepareChoices?.(row);
      if (hintEl) hintEl.classList.add('hidden');
      syncFamilyCount();
    }

    function populate(record = {}) {
      const cf = (record.citizenFamily && typeof record.citizenFamily === 'object') ? record.citizenFamily : {};
      const gender = record.gender || cf.gender || 'ذكر';
      mountEducation(headEducation(), { ...cf, ...record });
      document.querySelectorAll(`input[name="${cfg.genderName}"]`).forEach(r => { r.checked = (r.value === gender); });

      const nidEl = getEl(cfg.nationalIdId);
      if (nidEl) nidEl.value = cleanDigits(record.nationalId || '');
      const nidHint = getEl(cfg.nationalIdHintId);
      if (nidHint) nidHint.classList.add('hidden');
      nidEl?.classList.remove('border-rose-500', 'border-emerald-500');

      const nameEl = getEl(cfg.fullNameId);
      if (nameEl) nameEl.value = record.fullName || '';

      const health = normalizePersonHealth({
        isSick: record.isSick ?? cf.isSick,
        illnessName: record.illnessName ?? record.healthDetails ?? cf.illnessName ?? cf.healthDetails,
        healthStatus: record.healthStatus
      });
      document.querySelectorAll(`input[name="${cfg.headHealthName}"]`).forEach(r => {
        r.checked = health.isSick ? (r.value === 'sick') : (r.value === 'healthy');
      });
      const headIllnessEl = getEl(cfg.headIllnessNameId);
      if (headIllnessEl) headIllnessEl.value = health.illnessName || '';

      const headPreg = getEl(cfg.headPregnantId);
      const headBreast = getEl(cfg.headBreastfeedingId);
      if (headPreg) headPreg.checked = gender === 'أنثى' && Boolean(record.isPregnant ?? cf.isPregnant);
      if (headBreast) headBreast.checked = gender === 'أنثى' && Boolean(record.isBreastfeeding ?? cf.isBreastfeeding);
      syncHeadHealthAndGender();

      const dobEl = getEl(cfg.dobId);
      if (dobEl) dobEl.value = formatIsoDate(record.dob || '');
      const phoneEl = getEl(cfg.phoneId);
      if (phoneEl) phoneEl.value = cleanDigits(record.phone || '');
      const altPhoneEl = getEl(cfg.altPhoneId);
      if (altPhoneEl) altPhoneEl.value = cleanDigits(record.altPhone || record.whatsapp || cf.altPhone || cf.whatsapp || '');
      const addrEl = getEl(cfg.addressId);
      if (addrEl) addrEl.value = record.address || '';
      getEl(cfg.regionId).value = shared.residentialRegion(record);
      shared.fillDatalist(cfg.regionId + 's', visibleRegistrantRows().map(shared.residentialRegion));
      const notesEl = getEl(cfg.notesId);
      if (notesEl) notesEl.value = record.notes || '';

      const mSel = getEl(cfg.maritalId);
      const mappedMarital = normalizeMaritalOptionValue(record.maritalStatus || '');
      if (mSel) {
        if (mappedMarital && !Array.from(mSel.options).some(o => o.value === mappedMarital)) {
          const opt = document.createElement('option');
          opt.value = mappedMarital; opt.textContent = mappedMarital;
          mSel.appendChild(opt);
        }
        mSel.value = mappedMarital;
      }

      const spouses = normalizeSpouses(record.spouses ?? cf.spouses, {
        spouseName: record.spouseName ?? cf.spouseName,
        spouseNationalId: record.spouseNationalId ?? cf.spouseNationalId,
        spouseDob: record.spouseDob ?? cf.spouseDob
      });
      syncSpousesUI(spouses);

      const listEl = getEl(cfg.membersListId);
      const hintEl = getEl(cfg.noMembersHintId);
      if (listEl) listEl.innerHTML = '';
      const members = normalizeFamilyMembers(record.familyMembers ?? cf.familyMembers);
      if (members.length) {
        members.forEach(m => addMemberRow(m));
        hintEl?.classList.add('hidden');
      } else {
        hintEl?.classList.remove('hidden');
      }
      syncFamilyCount();
    }

    function collectAndValidate(ctx = {}) {
      setExcludeContext(ctx);
      const fail = (msg, el) => {
        showToast(msg, false);
        if (el && typeof el.focus === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
        return null;
      };

      const nidEl = getEl(cfg.nationalIdId);
      const nationalId = cleanDigits(nidEl?.value || '');
      if (!isValidNationalID(nationalId)) {
        return fail('رقم هوية رب الأسرة غير صحيح (يجب أن يكون 9 أرقام صحيحة وفق المعادلة الحسابية)', nidEl);
      }

      const gender = getGender();
      if (!['ذكر', 'أنثى'].includes(gender)) return fail('اختر جنس رب الأسرة');
      const education = readEducation(headEducation(), 'رب الأسرة', fail);
      if (!education) return null;

      const nameEl = getEl(cfg.fullNameId);
      const fullName = (nameEl?.value || '').trim();
      if (!fullName) return fail('أدخل الاسم الرباعي الكامل لرب الأسرة', nameEl);

      const headSick = document.querySelector(`input[name="${cfg.headHealthName}"]:checked`)?.value === 'sick';
      const headIllnessEl = getEl(cfg.headIllnessNameId);
      const illnessName = headSick ? (headIllnessEl?.value || '').trim() : '';
      if (headSick && !illnessName) return fail('أدخل اسم المرض لرب الأسرة', headIllnessEl);

      const isPregnant = gender === 'أنثى' ? Boolean(getEl(cfg.headPregnantId)?.checked) : false;
      const isBreastfeeding = gender === 'أنثى' ? Boolean(getEl(cfg.headBreastfeedingId)?.checked) : false;

      const dobEl = getEl(cfg.dobId);
      const dob = formatIsoDate(dobEl?.value || '');
      if (!dob) return fail('أدخل تاريخ ميلاد رب الأسرة بالكامل', dobEl?.nextElementSibling?.querySelector('select'));

      const phoneEl = getEl(cfg.phoneId);
      const phone = cleanDigits(phoneEl?.value || '');
      if (!isValidPhone(phone)) return fail('رقم الهاتف الأساسي إلزامي ويجب أن يتكون من 10 أرقام ويبدأ بالرقم 0', phoneEl);

      const altPhoneEl = getEl(cfg.altPhoneId);
      const altPhone = cleanDigits(altPhoneEl?.value || '');
      if (altPhone && !isValidPhone(altPhone)) return fail('الهاتف البديل يجب أن يتكون من 10 أرقام ويبدأ بالرقم 0 (أو اتركه فارغاً)', altPhoneEl);

      const addrEl = getEl(cfg.addressId);
      const address = (addrEl?.value || '').trim();
      if (!address) return fail('أدخل العنوان بالتفصيل', addrEl);

      const maritalEl = getEl(cfg.maritalId);
      const maritalStatus = (maritalEl?.value || '').trim();
      if (!maritalStatus) return fail('اختر الحالة الاجتماعية', maritalEl);

      const seenIds = new Map([[nationalId, 'رب الأسرة']]);
      const checkUnique = (id, label, inputEl) => {
        if (seenIds.has(id)) {
          return fail(`لا يجوز تكرار رقم الهوية (${id}): مكرر بين ${seenIds.get(id)} و ${label}`, inputEl);
        }
        const sysDup = findDuplicateNationalIdInSystem(id, ctx);
        if (sysDup) {
          return fail(`رقم الهوية (${id}) الخاص بـ ${label} مسجل مسبقاً في ${sysDup.source} (${sysDup.holder})`, inputEl);
        }
        seenIds.set(id, label);
        return true;
      };
      const headSysDup = findDuplicateNationalIdInSystem(nationalId, ctx);
      if (headSysDup) {
        return fail(`رقم هوية رب الأسرة (${nationalId}) مسجل مسبقاً في ${headSysDup.source} (${headSysDup.holder})`, nidEl);
      }

      const spouses = [];
      if (isMarried()) {
        const cards = Array.from(getEl(cfg.spousesContainerId)?.querySelectorAll('.selfreg-spouse-card') || []);
        if (!cards.length) return fail(gender === 'أنثى' ? 'أدخل بيانات الزوج' : 'أدخل بيانات الزوجة');
        for (let i = 0; i < cards.length; i++) {
          const card = cards[i];
          const label = gender === 'أنثى' ? 'الزوج' : (cards.length > 1 ? `الزوجة (${i + 1})` : 'الزوجة');
          const sNameEl = card.querySelector('.family-s-name');
          const sName = (sNameEl?.value || '').trim();
          if (!sName) return fail(`أدخل الاسم الرباعي لـ ${label}`, sNameEl);

          const sSick = card.querySelector('.family-s-health[value="sick"]')?.checked || false;
          const sIllEl = card.querySelector('.family-s-illness');
          const sIllness = sSick ? (sIllEl?.value || '').trim() : '';
          if (sSick && !sIllness) return fail(`أدخل اسم المرض لـ ${label}`, sIllEl);

          const sNidEl = card.querySelector('.family-s-nid');
          const sNid = cleanDigits(sNidEl?.value || '');
          if (!isValidNationalID(sNid)) return fail(`رقم هوية ${label} غير صحيح (9 أرقام وفق المعادلة الحسابية)`, sNidEl);
          if (!checkUnique(sNid, label, sNidEl)) return null;

          const sDobEl = card.querySelector('.family-s-dob');
          const sDob = formatIsoDate(sDobEl?.value || '');
          if (!sDob) return fail(`أدخل تاريخ ميلاد ${label}`, sDobEl?.nextElementSibling?.querySelector('select'));

          const spouseEducation = readEducation(card, label, fail);
          if (!spouseEducation) return null;
          spouses.push({
            gender: spouseGender(gender),
            ...spouseEducation,
            full_name: sName,
            national_id: sNid,
            dob: sDob,
            is_sick: sSick,
            illness_name: sIllness,
            is_pregnant: gender === 'أنثى' ? false : Boolean(card.querySelector('.family-s-pregnant')?.checked),
            is_breastfeeding: gender === 'أنثى' ? false : Boolean(card.querySelector('.family-s-breastfeeding')?.checked)
          });
        }
      }

      const familyMembers = [];
      const memberRows = Array.from(getEl(cfg.membersListId)?.querySelectorAll('.selfreg-member-row') || []);
      for (let i = 0; i < memberRows.length; i++) {
        const row = memberRows[i];
        const label = `الابن / الفرد (${i + 1})`;
        const mNameEl = row.querySelector('.family-m-name');
        const mName = (mNameEl?.value || '').trim();
        if (!mName) return fail(`أدخل الاسم الكامل لـ ${label}`, mNameEl);

        const mSick = row.querySelector('.family-m-health[value="sick"]')?.checked || false;
        const mIllEl = row.querySelector('.family-m-illness');
        const mIllness = mSick ? (mIllEl?.value || '').trim() : '';
        if (mSick && !mIllness) return fail(`أدخل اسم المرض لـ ${label}`, mIllEl);

        const mNidEl = row.querySelector('.family-m-nid');
        const mNid = cleanDigits(mNidEl?.value || '');
        if (!isValidNationalID(mNid)) return fail(`رقم هوية ${label} غير صحيح (9 أرقام وفق المعادلة الحسابية)`, mNidEl);
        if (!checkUnique(mNid, label, mNidEl)) return null;

        const mDobEl = row.querySelector('.family-m-dob');
        const mDob = formatIsoDate(mDobEl?.value || '');
        if (!mDob) return fail(`أدخل تاريخ ميلاد ${label}`, mDobEl?.nextElementSibling?.querySelector('select'));

        const memberGender = row.querySelector('.family-m-gender');
        if (!memberGender.value) return fail(`اختر جنس ${label}`, memberGender);
        const memberEducation = readEducation(row, label, fail);
        if (!memberEducation) return null;
        familyMembers.push({
          gender: memberGender.value,
          ...memberEducation,
          full_name: mName,
          national_id: mNid,
          dob: mDob,
          relation: 'ابن/تابع',
          is_sick: mSick,
          illness_name: mIllness,
          health_status: mSick ? `مريض - ${mIllness}` : 'سليم'
        });
      }

      const familyCount = computeFamilyCount({ maritalStatus, spouses, familyMembers });
      const countInput = getEl(cfg.familyCountId);
      if (countInput) countInput.value = String(familyCount);

      const healthStatus = headSick ? `مريض - ${illnessName}` : 'سليم';
      const notes = (getEl(cfg.notesId)?.value || '').trim();

      return {
        nationalId,
        fullName,
        gender,
        ...education,
        phone,
        altPhone,
        whatsapp: altPhone,
        dob,
        maritalStatus,
        familyCount,
        address,
        region: shared.residentialRegion({ region: getEl(cfg.regionId).value }),
        isSick: headSick,
        illnessName,
        healthStatus,
        healthDetails: illnessName,
        isPregnant,
        isBreastfeeding,
        spouses,
        spouseName: spouses[0]?.full_name || '',
        spouseNationalId: spouses[0]?.national_id || '',
        spouseDob: spouses[0]?.dob || '',
        familyMembers,
        notes
      };
    }

    function bindEvents() {
      document.querySelectorAll(`input[name="${cfg.genderName}"]`).forEach(rad => {
        rad.addEventListener('change', () => {
          syncHeadHealthAndGender();
          syncSpousesUI();
        });
      });
      document.querySelectorAll(`input[name="${cfg.headHealthName}"]`).forEach(rad => {
        rad.addEventListener('change', () => {
          syncHeadHealthAndGender();
          if (rad.value === 'healthy' && rad.checked) {
            const inp = getEl(cfg.headIllnessNameId);
            if (inp) inp.value = '';
          }
        });
      });
      getEl(cfg.maritalId)?.addEventListener('change', () => syncSpousesUI());
      getEl(cfg.wifeCountId)?.addEventListener('change', () => syncSpousesUI());
      getEl(cfg.addMemberBtnId)?.addEventListener('click', () => addMemberRow({}));
      getEl(cfg.nationalIdId)?.addEventListener('input', () => {
        updateNationalIdBadge(getEl(cfg.nationalIdId), getEl(cfg.nationalIdHintId));
      });
      [cfg.phoneId, cfg.altPhoneId].forEach(pid => {
        getEl(pid)?.addEventListener('input', e => {
          e.target.value = cleanDigits(e.target.value).slice(0, 10);
        });
      });
      getEl(cfg.membersListId)?.addEventListener('click', e => {
        const row = e.target.closest('.family-m-del')?.closest('.selfreg-member-row');
        if (!row) return;
        const doRemove = () => {
          row.remove();
          const listEl = getEl(cfg.membersListId);
          const hintEl = getEl(cfg.noMembersHintId);
          if (listEl && hintEl) hintEl.classList.toggle('hidden', listEl.children.length > 0);
          syncFamilyCount();
        };
        if (cfg.confirmDeleteMember) {
          openConfirmModal('تحذير: تأكيد الحذف', 'هل تريد حذف هذا الفرد من بطاقة الأسرة؟ سيتم إعادة حساب عدد الأفراد تلقائياً.', doRemove);
        } else {
          doRemove();
        }
      });
    }

    return { populate, collectAndValidate, bindEvents, setExcludeContext, syncFamilyCount };
  }

  const beneficiaryFormCtrl = createFamilyFormController({
    prefix: 'ben',
    nationalIdId: 'benNationalId',
    nationalIdHintId: 'benNationalIdHint',
    genderName: 'benGender',
    headEducationId: 'benHeadEducation',
    fullNameId: 'benFullName',
    headHealthName: 'benHeadHealth',
    headIllnessWrapId: 'benHeadIllnessWrap',
    headIllnessNameId: 'benHeadIllnessName',
    headMaternityWrapId: 'benHeadMaternityWrap',
    headPregnantId: 'benHeadPregnant',
    headBreastfeedingId: 'benHeadBreastfeeding',
    dobId: 'benDob',
    phoneId: 'benPhone',
    altPhoneId: 'benAltPhone',
    regionId: 'benRegion', addressId: 'benAddress',
    maritalId: 'benMaritalStatus',
    wifeCountWrapId: 'benWifeCountWrap',
    wifeCountId: 'benWifeCount',
    spousesContainerId: 'benSpousesContainer',
    familyCountId: 'benFamilyCount',
    familyFormulaHintId: 'benFamilyFormulaHint',
    addMemberBtnId: 'benAddMemberBtn',
    membersListId: 'benMembersList',
    noMembersHintId: 'benNoMembersHint',
    notesId: 'benNotes',
    confirmDeleteMember: false
  });

  const selfRegFormCtrl = createFamilyFormController({
    prefix: 'sr',
    nationalIdId: 'selfRegEditNationalId',
    nationalIdHintId: 'selfRegNationalIdHint',
    genderName: 'selfRegGender',
    headEducationId: 'selfRegHeadEducation',
    fullNameId: 'selfRegEditFullName',
    headHealthName: 'selfRegHeadHealth',
    headIllnessWrapId: 'selfRegHeadIllnessWrap',
    headIllnessNameId: 'selfRegHeadIllnessName',
    headMaternityWrapId: 'selfRegHeadMaternityWrap',
    headPregnantId: 'selfRegHeadPregnant',
    headBreastfeedingId: 'selfRegHeadBreastfeeding',
    dobId: 'selfRegEditDob',
    phoneId: 'selfRegEditPhone',
    altPhoneId: 'selfRegEditAltPhone',
    regionId: 'selfRegEditRegion', addressId: 'selfRegEditAddress',
    maritalId: 'selfRegEditMaritalStatus',
    wifeCountWrapId: 'selfRegWifeCountWrap',
    wifeCountId: 'selfRegWifeCount',
    spousesContainerId: 'selfRegSpousesContainer',
    familyCountId: 'selfRegEditFamilyCount',
    familyFormulaHintId: 'selfRegFamilyFormulaHint',
    addMemberBtnId: 'selfRegAddMemberBtn',
    membersListId: 'selfRegEditFamilyMembersList',
    noMembersHintId: 'selfRegNoMembersHint',
    notesId: 'selfRegEditNotes',
    confirmDeleteMember: true
  });

  function renderSelfRegEditFields(r) {
    document.getElementById('selfRegEditId').value = String(r.id);
    const typeBadge = document.getElementById('selfRegCardTypeBadge');
    if (typeBadge) typeBadge.classList.toggle('hidden', (r.requestType || r.request_type) !== 'update');
    selfRegFormCtrl.setExcludeContext({ excludeSelfRegId: String(r.id) });
    selfRegFormCtrl.populate(r);
  }

  function setSelfRegReadOnly(readOnly) {
    const form = document.getElementById('selfRegEditForm');
    form.dataset.readOnly = String(readOnly);
    form.querySelectorAll('input, select, textarea, button').forEach(control => {
      control.disabled = readOnly || (control.matches('.family-education-level') && !control.required);
    });
    const saveButton = document.getElementById('selfRegSaveChangesBtn');
    saveButton.hidden = readOnly;
    saveButton.disabled = readOnly;
  }

  function openSelfRegEditModal(id, { readOnly = false } = {}) {
    const r = state.selfRegistrations.find(row => String(row.id) === String(id));
    if (!r) return;
    mountModal('selfRegEditModal');
    shared.selfRegCardSnapshot = structuredClone(r);
    renderSelfRegEditFields(shared.selfRegCardSnapshot);
    setSelfRegReadOnly(readOnly || state.role !== 'admin');
    openModal('selfRegEditModal');
    const overlay = document.getElementById('selfRegEditModal');
    overlay.scrollTop = 0;
    overlay.querySelector('[data-close-modal]').focus({ preventScroll: true });
  }

  async function saveSelfRegEditForm(e) {
    e.preventDefault();
    if (state.role !== 'admin') return;
    const form = document.getElementById('selfRegEditForm');
    const saveBtn = document.getElementById('selfRegSaveChangesBtn');
    if (!shared.selfRegCardSnapshot || form.dataset.readOnly === 'true' || saveBtn.disabled) return;
    const id = document.getElementById('selfRegEditId').value;
    const current = state.selfRegistrations.find(row => String(row.id) === id);
    if (!current) return;

    const extracted = selfRegFormCtrl.collectAndValidate({ excludeSelfRegId: String(id) });
    if (!extracted) return;

    const r = { ...current, ...extracted, updatedAt: nowDateTimeEn() };

    const snapshot = shared.selfRegCardSnapshot;
    saveBtn.disabled = true;
    try {
      if (!await syncRecordToCloud('self_registrations', r, 'id')) {
        showToast('تعذر جدولة حفظ بطاقة الأسرة. يرجى المحاولة مرة أخرى.', false);
        return;
      }
      const index = state.selfRegistrations.findIndex(row => String(row.id) === id);
      if (index !== -1) state.selfRegistrations[index] = r;
      recordAuditLog('update', 'self_registrations', r.id, `تعديل بطاقة طلب التسجيل الذاتي: ${r.fullName} (${r.nationalId})`);
      persistAll();
      if (shared.selfRegCardSnapshot === snapshot) closeModal('selfRegEditModal');
      refreshAllViews();
      showToast('تم حفظ تعديلات بطاقة الأسرة بنجاح');
    } finally {
      if (shared.selfRegCardSnapshot === snapshot) saveBtn.disabled = false;
    }
  }

  // Staff requests
  const FIELD_LABELS_AR = {
    nationalId: 'رقم الهوية', fullName: 'الاسم الكامل', phone: 'رقم الهاتف', dob: 'تاريخ الميلاد',
    maritalStatus: 'الحالة الاجتماعية', familyCount: 'أفراد الأسرة', education: 'المستوى التعليمي',
    region: 'المنطقة', address: 'العنوان', healthStatus: 'الوضع الصحي', notes: 'ملاحظات', photoImg: 'الصورة الشخصية',
    gender: 'الجنس', educationStatus: 'الحالة التعليمية', educationLevel: 'المستوى التعليمي',
    difficultyLevel: 'درجة الصعوبة'
  };

  function renderApprovalsView() {
    if (state.currentTab !== 'approvals') return;
    const container = document.getElementById('approvalsListContainer');
    const noMsg = document.getElementById('noApprovalsMsg');
    const filter = document.getElementById('approvalsStatusFilter').value;
    const list = state.pendingRequests.filter(r => r.requestType !== 'employee_note' && (filter === 'all' || r.status === filter));
    noMsg.classList.toggle('hidden', list.length > 0);
    const REQ_TYPE_META = {
      create: { label: 'إضافة مستفيد جديد', cls: 'border-emerald-300 text-emerald-800' },
      update: { label: 'تعديل بيانات مستفيد / حالة', cls: 'border-sky-300 text-sky-800' },
      add_to_needy: { label: 'إدراج أفراد في الحالات', cls: 'border-rose-300 text-rose-800' },
      add_to_aid: { label: 'ترشيح / إدراج في المساعدات', cls: 'border-sky-300 text-sky-800' },
      add_to_training: { label: 'ترشيح / إدراج في التدريب', cls: 'border-amber-300 text-amber-800' },
      add_donor: { label: 'إضافة مانح', cls: 'border-purple-300 text-purple-800' }
    };
    const benNameById = new Map(state.beneficiaries.map(x => [x.nationalId, x.fullName]));
    const formatIdList = ids => ids.map(nid => {
      const name = benNameById.get(nid);
      return name ? `${name} (${nid})` : nid;
    });

    renderPagedMarkup('approvalsPaginationBar', container, list, page => page.map(req => {
      const meta = REQ_TYPE_META[req.requestType] || REQ_TYPE_META.update;
      const statusLabel = req.status === 'pending' ? 'قيد المراجعة' : (req.status === 'approved' ? 'معتمد' : 'مرفوض');
      const statusCls = req.status === 'pending' ? 'border-amber-400 text-amber-800' : (req.status === 'approved' ? 'border-emerald-400 text-emerald-800' : 'border-rose-400 text-rose-800');
      const oldD = req.oldData || {}, newD = req.newData || {};
      let titleLine = '', diffHtml = '';

      if (req.requestType === 'add_donor') {
        titleLine = escapeHtml(newD.name || 'مانح جديد');
        diffHtml = `<div class="p-3 rounded-xl border border-purple-200 bg-purple-50/40 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div><span class="text-slate-500 block">الاسم:</span><span>${escapeHtml(newD.name || '-')}</span></div>
          <div><span class="text-slate-500 block">النوع:</span><span>${escapeHtml(newD.type || '-')}</span></div>
          <div><span class="text-slate-500 block">الهاتف:</span><span class="num-en">${escapeHtml(newD.phone || '-')}</span></div>
          <div><span class="text-slate-500 block">العنوان:</span><span>${escapeHtml([newD.region,newD.address].filter(Boolean).join(" · ") || '-')}</span></div>
        </div>`;
      } else if (req.requestType === 'add_to_needy') {
        const ids = Array.isArray(newD.nationalIds) ? newD.nationalIds : [];
        titleLine = `إدراج (${toEnDigits(String(ids.length))}) أسرة في الحالات — ${escapeHtml(newD.difficultyLevel || 'غير محدد')}`;
        diffHtml = `<div class="p-3 rounded-xl border border-rose-200 bg-rose-50/40 space-y-1.5 text-xs">
          <div><span class="text-slate-500">درجة الصعوبة المقترحة:</span> <strong class="text-rose-800">${escapeHtml(newD.difficultyLevel || 'غير محدد')}</strong></div>
          <div><span class="text-slate-500">الأفراد المحددين:</span> <span class="text-slate-800 num-en">${escapeHtml(formatIdList(ids).join('، ') || '-')}</span></div>
        </div>`;
      } else if (req.requestType === 'add_to_aid') {
        const ids = Array.isArray(newD.nationalIds) ? newD.nationalIds : [];
        titleLine = `ترشيح (${toEnDigits(String(ids.length))}) مستفيد لمساعدة: ${escapeHtml(newD.description || '-')}`;
        diffHtml = `<div class="p-3 rounded-xl border border-sky-200 bg-sky-50/40 space-y-1.5 text-xs">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div><span class="text-slate-500 block">التفاصيل:</span><span>${escapeHtml(newD.description || '-')}</span></div>
            <div><span class="text-slate-500 block">النوع:</span><span>${escapeHtml(newD.type || '-')}</span></div>
            <div><span class="text-slate-500 block">القيمة / الكمية:</span><span class="num-en">${escapeHtml(newD.amount || '-')}</span></div>
            <div><span class="text-slate-500 block">التاريخ:</span><span class="num-en">${escapeHtml(newD.date || '-')}</span></div>
          </div>
          <div><span class="text-slate-500">المرشحون (${toEnDigits(String(ids.length))}):</span> <span class="text-slate-800 num-en">${escapeHtml(formatIdList(ids).join('، ') || '-')}</span></div>
        </div>`;
      } else if (req.requestType === 'add_to_training') {
        const ids = Array.isArray(newD.nationalIds) ? newD.nationalIds : [];
        titleLine = `ترشيح (${toEnDigits(String(ids.length))}) متدرب لتدريب: ${escapeHtml(newD.title || '-')}`;
        diffHtml = `<div class="p-3 rounded-xl border border-amber-200 bg-amber-50/40 space-y-1.5 text-xs">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div><span class="text-slate-500 block">التدريب:</span><span>${escapeHtml(newD.title || '-')}</span></div>
            <div><span class="text-slate-500 block">المدرب:</span><span>${escapeHtml(newD.trainer || '-')}</span></div>
            <div><span class="text-slate-500 block">التاريخ:</span><span class="num-en">${escapeHtml(newD.date || '-')}</span></div>
            <div><span class="text-slate-500 block">الوضع:</span><span>${newD.existingWorkshopId ? 'إلحاق بتدريب قائم' : 'برنامج تدريب جديد'}</span></div>
          </div>
          <div><span class="text-slate-500">المرشحون (${toEnDigits(String(ids.length))}):</span> <span class="text-slate-800 num-en">${escapeHtml(formatIdList(ids).join('، ') || '-')}</span></div>
        </div>`;
      } else {
        const isCreate = req.requestType === 'create';
        const keys = ['fullName', 'phone', 'dob', 'maritalStatus', 'familyCount', 'gender', 'educationStatus', 'educationLevel', 'region', 'address', 'healthStatus', 'notes', 'difficultyLevel'].filter(k => k !== 'difficultyLevel' || oldD.difficultyLevel !== undefined || newD.difficultyLevel !== undefined);
        titleLine = `${escapeHtml(newD.fullName || req.nationalId)} <span class="num-en text-slate-500">(${escapeHtml(req.nationalId)})</span>`;
        if (isCreate) {
          diffHtml = `<div class="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
            <div><span class="text-slate-400 block">رقم الهوية:</span><span class="num-en">${escapeHtml(newD.nationalId || '')}</span></div>
            ${keys.map(k => `<div><span class="text-slate-400 block">${escapeHtml(FIELD_LABELS_AR[k])}:</span><span class="${k === 'phone' || k === 'dob' || k === 'familyCount' ? 'num-en' : ''}">${escapeHtml(String(newD[k] || '-'))}</span></div>`).join('')}
          </div>`;
        } else {
          diffHtml = `<div class="max-w-full overflow-x-auto rounded-xl border border-slate-200">
            <table class="w-full text-right text-xs">
              <thead class="text-slate-700 border-b border-slate-200">
                <tr><th class="p-2">الحقل</th><th class="p-2">البيانات القديمة</th><th class="p-2">البيانات الجديدة المقترحة</th></tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${keys.map(k => {
                  const ov = String(oldD[k] ?? ''), nv = String(newD[k] ?? ''), changed = ov !== nv;
                  return `<tr class="${changed ? 'bg-amber-50/70' : ''}">
                    <td class="p-2 text-slate-600">${escapeHtml(FIELD_LABELS_AR[k])}</td>
                    <td class="p-2 text-slate-500 ${k === 'phone' || k === 'dob' || k === 'familyCount' ? 'num-en' : ''}">${escapeHtml(ov || '-')}</td>
                    <td class="p-2 ${changed ? 'text-emerald-800' : 'text-slate-700'} ${k === 'phone' || k === 'dob' || k === 'familyCount' ? 'num-en' : ''}">${escapeHtml(nv || '-')} ${changed ? '<span class="text-[10px] text-amber-700">(تعديل)</span>' : ''}</td>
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
    }).join(''));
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
      const generation = shared.authGeneration;
      try {
        const status = (await checkRegistrantRows([target])).get(selfRegPickerKey(target));
        if (generation !== shared.authGeneration || req.status !== 'pending') return;
        if (status !== 'new') { showToast(registrationConflictMessage(status), false); return; }
      } catch {
        if (generation === shared.authGeneration) showToast('تعذر فحص تكرار رقم الهوية', false);
        return;
      }
    }

    if (['add_to_aid', 'add_to_training', 'add_to_needy'].includes(req.requestType) &&
        (!Array.isArray(nd.nationalIds) || nd.nationalIds.some(id => registrantInWorkspace(id, managerId)?.beneficiaryStatus !== 'active'))) {
      showToast('تعذر الاعتماد. تأكد أن جميع الأسماء ضمن قائمة مستفيدي المخيم.', false);
      return;
    }

    if (req.requestType === 'add_donor') {
      if (nd && nd.name && !state.donors.some(d => d.id === nd.id)) {
        state.donors.push({ ...nd, managerId });
        shared.syncDonorDropdowns();
      }
      recordAuditLog('اعتماد طلب', 'المانحين', nd.id || req.id, `اعتماد إضافة المانح (${nd.name || '-'}) المرسل من ${req.submittedByName}`);
    } else if (req.requestType === 'add_to_needy') {
      const ids = Array.from(new Set((Array.isArray(nd.nationalIds) ? nd.nationalIds : []).map(x => toEnDigits(String(x ?? '')).trim()).filter(Boolean)))
        .filter(nid => { const b = registrantInWorkspace(nid, managerId); return b && b.beneficiaryStatus === 'active'; });
      const level = nd.difficultyLevel || '';
      const existing = new Set(state.needyFamilies.filter(n => (n.managerId || 'main') === managerId).map(n => toEnDigits(String(n.nationalId || '')).trim()));
      ids.forEach(nid => {
        if (!existing.has(nid)) {
          state.needyFamilies.push({ managerId, nationalId: nid, difficultyLevel: level, addedDate: todayISO() });
          existing.add(nid);
        } else {
          const found = state.needyFamilies.find(n => toEnDigits(String(n.nationalId || '')).trim() === nid && (n.managerId || 'main') === managerId);
          if (found && level) found.difficultyLevel = level;
        }
      });
      recordAuditLog('اعتماد طلب', 'الحالات', ids.join(','), `اعتماد إدراج (${toEnDigits(String(ids.length))}) أسرة في الحالات المرسل من ${req.submittedByName}`);
    } else if (req.requestType === 'add_to_aid') {
      const ids = Array.from(new Set((Array.isArray(nd.nationalIds) ? nd.nationalIds : []).map(x => toEnDigits(String(x ?? '')).trim()).filter(Boolean)));
      const batchId = `BATCH-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nowTs = Date.now();
      const addedNids = new Set();
      ids.forEach((nid, i) => {
        const b = registrantInWorkspace(nid, managerId);
        if (!b || b.beneficiaryStatus !== 'active') return;
        const bNid = toEnDigits(String(b.nationalId || '')).trim();
        if (!bNid || addedNids.has(bNid)) return;
        addedNids.add(bNid);
        state.aidRecords.push({
          id: `AID-${nowTs}-${i}-${Math.random().toString(36).slice(2, 5)}`, batchId, managerId, nationalId: b.nationalId, beneficiaryName: b.fullName,
          beneficiaryPhone: toEnDigits(b.phone || ''), type: nd.type || 'عينية', date: nd.date || todayISO(),
          aidName: nd.aidName || '', templateId: nd.templateId || '', description: nd.description || '',
          amount: nd.amount || '', staff: nd.staff || req.submittedByName,
          donorId: shared.resolveOrAddDonor(nd.donorId || '', managerId), notes: nd.notes || ''
        });
      });
      shared.ensureAidInAddons(nd.aidName, nd.type, nd.date, nd.amount, nd.notes);
      recordAuditLog('اعتماد طلب', 'المساعدات', nd.description || '', `اعتماد ترشيح (${toEnDigits(String(addedNids.size))}) مستفيد لمساعدة (${nd.description || '-'}) المرسل من ${req.submittedByName}`);
    } else if (req.requestType === 'add_to_training') {
      const ids = Array.from(new Set((Array.isArray(nd.nationalIds) ? nd.nationalIds : []).map(x => toEnDigits(String(x ?? '')).trim()).filter(Boolean)))
        .filter(nid => { const b = registrantInWorkspace(nid, managerId); return b && b.beneficiaryStatus === 'active'; });
      if (nd.existingWorkshopId) {
        const w = state.workshops.find(x => x.id === nd.existingWorkshopId && (x.managerId || 'main') === managerId);
        if (w) {
          const set = new Set((w.attendeeIds || []).map(x => toEnDigits(String(x ?? '')).trim()).filter(Boolean));
          ids.forEach(nid => set.add(nid));
          w.attendeeIds = Array.from(set);
          w.attendeeCount = w.attendeeIds.length;
        }
      } else if (ids.length) {
        state.workshops.push({
          id: 'WS-' + Date.now(), managerId, title: nd.title || 'برنامج تدريب', trainer: nd.trainer || '-',
          date: nd.date || todayISO(), location: nd.location || 'قاعة الجمعية',
          donorId: shared.resolveOrAddDonor(nd.donorRaw || '', managerId), attendeeCount: ids.length, attendeeIds: [...ids]
        });
      }
      shared.ensureWorkshopInAddons(nd.trainer, nd.location, nd.title);
      recordAuditLog('اعتماد طلب', 'التدريب', nd.title || '', `اعتماد ترشيح (${toEnDigits(String(ids.length))}) متدرب لتدريب (${nd.title || '-'}) المرسل من ${req.submittedByName}`);
    } else {
      const existingIdx = state.beneficiaries.indexOf(registrantInWorkspace(req.nationalId, managerId));
      if (existingIdx === -1) {
        state.beneficiaries.push({
          ...nd, ...target, beneficiaryStatus: 'active', isNewlyAdded: true, registrationPending: true,
          createdBy: req.submittedById, createdByName: req.submittedByName, createdAt: req.submittedAt,
          updatedBy: state.currentUser.id, updatedByName: state.currentUser.fullName, updatedAt: now
        });
        void syncRecordToCloud('beneficiaries', state.beneficiaries.at(-1), 'national_id');
      } else {
        const prev = state.beneficiaries[existingIdx];
        state.beneficiaries[existingIdx] = {
          ...prev, ...nd, ...target, createdBy: prev.createdBy || req.submittedById, createdByName: prev.createdByName || req.submittedByName,
          createdAt: prev.createdAt || req.submittedAt, updatedBy: req.submittedById || state.currentUser.id,
          updatedByName: req.submittedByName || state.currentUser.fullName, updatedAt: now
        };
        state.aidRecords.forEach(a => { if (selfRegPickerKey(a) === selfRegPickerKey(target)) a.beneficiaryName = nd.fullName; });
      }
      if (nd.difficultyLevel !== undefined) {
        const needyEntry = state.needyFamilies.find(n => n.nationalId === req.nationalId && (n.managerId || 'main') === managerId);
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
    syncRecordToCloud('pending_requests', { id: req.id, status: 'rejected', reviewed_by_name: req.reviewedByName, reviewed_at: req.reviewedAt }, 'id');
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
    const { rows: pageList } = getListPage('myRequestsPaginationBar', list, renderMyRequestsView);
    if (!list.length) {
      container.innerHTML = '';
      noMsg.classList.remove('hidden');
      return;
    }
    noMsg.classList.add('hidden');
    container.innerHTML = pageList.map(req => {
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
              req.requestType === 'add_donor' ? 'طلب إضافة مانح' : 'طلب تعديل بيانات'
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
    if (!noteContent) { showToast('يرجى كتابة نص الرسالة قبل الإرسال', false); return false; }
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
    if (curTitle || curContent) openModal('empNoteCloseConfirmModal');
    else closeModal('empNoteModal');
  }

  function openPendingRequestForEdit(reqId) {
    const req = state.pendingRequests.find(r => r.id === reqId && r.requestType !== 'employee_note' && r.status === 'pending');
    if (!req || req.submittedById !== state.currentUser?.id || state.role !== 'employee') return;
    showBeneficiaryForm(req.newData || {}, req);
  }

  function openBeneficiaryEditor(key = '') {
    if (!canManageCitizenRequests()) return;
    const record = key && state.beneficiaries.find(row => selfRegPickerKey(row) === key);
    if (key && !record) return;
    showBeneficiaryForm(record || {}, null, key);
  }

  function showBeneficiaryForm(d, req, key = '') {
    mountModal('beneficiaryModal');
    document.getElementById('beneficiaryForm').dataset.recordKey = key;
    document.getElementById('beneficiaryForm').reset();
    const nidInput = document.getElementById('benNationalId');
    const benNeedyWrap = document.getElementById('benNeedyDifficultyWrap'), benNeedySel = document.getElementById('benNeedyDifficultySelect');
    if (benNeedyWrap) benNeedyWrap.classList.add('hidden');

    document.getElementById('beneficiaryModalTitle').textContent = req ? 'تعديل الطلب المعلق' : key ? 'تعديل مستفيد' : 'إضافة مستفيد جديد';
    document.getElementById('benEditingRequestId').value = req?.id || '';
    document.getElementById('benOpenBulkImportBtn').classList.toggle('hidden', Boolean(key || req) || state.role !== 'admin');
    document.getElementById('benDownloadTemplateBtn')?.classList.toggle('hidden', Boolean(key || req) || state.role !== 'admin');
    nidInput.readOnly = req ? req.requestType !== 'create' : Boolean(key);

    beneficiaryFormCtrl.setExcludeContext({ excludeBenKey: key });
    beneficiaryFormCtrl.populate({ ...d, nationalId: d.nationalId || req?.nationalId || '' });

    const linkedCase = key && state.needyFamilies.find(row => selfRegPickerKey(row) === key);
    if ((linkedCase || d.difficultyLevel !== undefined) && benNeedyWrap && benNeedySel) {
      benNeedySel.value = linkedCase ? linkedCase.difficultyLevel || '' : d.difficultyLevel || '';
      benNeedyWrap.classList.remove('hidden');
    }
    openModal('beneficiaryModal');
  }

  function requestDeleteMyPendingRequest(reqId) {
    const req = state.pendingRequests.find(r => r.id === reqId && r.requestType !== 'employee_note' && r.status === 'pending');
    if (!req || req.submittedById !== state.currentUser?.id || state.role !== 'employee') return;
    const label = (req.newData && req.newData.fullName) || req.nationalId;
    openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف الطلب المعلق الخاص بـ "${label}" نهائياً من قائمة الانتظار؟`, () => {
      state.pendingRequests = state.pendingRequests.filter(r => r.id !== reqId);
      deleteRecordFromCloud('pending_requests', 'id', reqId);
      recordAuditLog('حذف', 'الطلبات المعلقة', req.nationalId, `إلغاء طلب معلق للمستفيد (${label}) بواسطة الموظف`);
      persistAll(); updatePendingBadges(); renderMyRequestsView();
      showToast('تم حذف الطلب المعلق نهائياً');
    });
  }

  // Registry and transfer from citizen data
  function syncCreatorFilterDropdown() {
    if (state.currentTab !== 'beneficiaries') return;
    const sel = document.getElementById('benFilterCreatedBy');
    if (!sel) return;
    const prev = sel.value || 'all';
    const namesSet = new Set();
    state.beneficiaries.forEach(b => { if (b.createdByName) namesSet.add(b.createdByName); });
    state.usersList.forEach(u => { if (u.fullName && (isSuperAdmin() || u.managerId === getActiveManagerId())) namesSet.add(u.fullName); });
    const names = Array.from(namesSet).sort((a, b) => a.localeCompare(b, 'ar'));
    sel.innerHTML = '<option value="all">كل المدخلين (الموظفين)</option>' +
      names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    sel.value = (prev === 'all' || names.includes(prev)) ? prev : 'all';
  }

  function setBeneficiaryViewMode(mode, render = true) {
    state.benViewMode = mode;
    const tblBtn = document.getElementById('benViewTableBtn'), crdBtn = document.getElementById('benViewCardsBtn');
    if (mode === 'table') { tblBtn.className = 'app-btn-sm btn-active-teal'; crdBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
    else { crdBtn.className = 'app-btn-sm btn-active-teal'; tblBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
    if (render) renderBeneficiaries();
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

  function registrantIdBadge(row, classes, clickable = false) {
    const id = escapeHtml(row.nationalId);
    const openTag = (extraClass, extraAttrs = '') => clickable
      ? `<button type="button" data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(row))}" class="${classes} ${extraClass}"${extraAttrs}>`
      : `<span class="${classes} ${extraClass}"${extraAttrs}>`;
    const closeTag = clickable ? '</button>' : '</span>';
    if (row.pendingDbUpdate) return `${openTag('text-orange-500 font-bold', ' style="color:#f97316" title="يوجد تحديث في قاعدة البيانات"')}${id}${closeTag}`;
    if (row.isNewlyAdded) return `${openTag('text-emerald-500 font-bold', ' style="color:#22c55e" title="أضيف حديثًا إلى السجل"')}${id}${closeTag} <span class="text-xs font-bold text-emerald-700">جديد</span>`;
    return `${openTag('text-slate-800 font-extrabold')}${id}${closeTag}`;
  }

  function visibleRegistrantRows() {
    if (!state.currentUser) return [];
    const managerId = getActiveManagerId();
    return isSuperAdmin() ? state.beneficiaries : state.beneficiaries.filter(row => (row.managerId || 'main') === managerId);
  }

  function updateRegistrantCount(rows = visibleRegistrantRows()) {
    const counter = document.getElementById('mobileMenuRegistrantsCount');
    const count = String(rows.length);
    if (counter && counter.textContent !== count) counter.textContent = count;
  }

  let registryFilter = 'active';
  let lastFilteredBeneficiaries = [];
  function statusBadge(row) {
    const active = row.beneficiaryStatus === 'active';
    return `<span class="registry-status whitespace-nowrap ${active ? 'active' : ''}">${active ? 'المخيم' : 'خارجي'}</span>`;
  }
  function statusToggleButton(row) {
    const active = row.beneficiaryStatus === 'active';
    return `<button type="button" class="registry-toggle whitespace-nowrap" data-action="toggle-beneficiary" data-id="${escapeHtml(selfRegPickerKey(row))}">${active ? 'نقل للخارجي' : 'إدخال للمخيم'}</button>`;
  }
  function statusControls(row) {
    const badge = statusBadge(row);
    if (state.role !== 'admin') return badge;
    return badge + statusToggleButton(row);
  }

  function getFilteredBeneficiaries(visibleRegistrants = visibleRegistrantRows(), countFor) {
    const search = normAr(document.getElementById('beneficiarySearchInput')?.value || '');
    const filterCampaign = (document.getElementById('benFilterCampaign')?.value) || 'all';
    const region = document.getElementById('benRegionFilter').value;
    const filterHealth = document.getElementById('benFilterHealth')?.value || 'all';
    const filterEdu = (document.getElementById('benFilterEdu')?.value) || 'all';
    const filterCreator = (document.getElementById('benFilterCreatedBy')?.value) || 'all';
    const manager = getManagerFilterValue('beneficiariesUserFilter');
    const minFam = parseInt(document.getElementById('benFilterFamilyMin')?.value, 10);
    const maxFam = parseInt(document.getElementById('benFilterFamilyMax')?.value, 10);

    if (!countFor) {
      const registrations = getSelfRegPickerRecords();
      countFor = beneficiary => readFamilyCount(beneficiary) ??
        (beneficiary.pendingDbUpdate ? null : readFamilyCount(registrations.get(selfRegPickerKey(beneficiary))));
    }
    return visibleRegistrants.filter(b => {
      if (registryFilter !== 'all' && b.beneficiaryStatus !== registryFilter) return false;
      if (manager && String(b.managerId || 'main') !== manager) return false;
      if (region && shared.regionKey(b) !== region) return false;
      if (search && !matchesFamilySearch(b, search)) return false;
      if (filterCampaign !== 'all') {
        const cList = normalizeCampaigns(b.campaigns || b.campaignTitle);
        if (!cList.includes(filterCampaign)) return false;
      }
      if (filterHealth !== 'all' && registrantHealth(b).isSick !== (filterHealth === 'sick')) return false;
      if (state.role === 'admin' && filterCreator !== 'all' && b.createdByName !== filterCreator) return false;
      if (filterEdu !== 'all') {
        if (filterEdu === 'custom') { if (STANDARD_EDUS.includes(b.education)) return false; }
        else if (!b.education || !b.education.includes(filterEdu)) return false;
      }
      const fCount = countFor(b) ?? 0;
      if (!isNaN(minFam) && fCount < minFam) return false;
      if (!isNaN(maxFam) && fCount > maxFam) return false;
      return true;
    }).sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  }

  function renderBeneficiaries() {
    const visibleRegistrants = visibleRegistrantRows();
    updateRegistrantCount(visibleRegistrants);
    if (state.currentTab !== 'beneficiaries') return;
    const manager = getManagerFilterValue('beneficiariesUserFilter');
    const scoped = visibleRegistrants.filter(b => !manager || String(b.managerId || 'main') === manager);
    shared.syncRegions('benRegionFilter', scoped);
    for (const btn of document.querySelectorAll('[data-registry-filter]')) {
      const filter = btn.dataset.registryFilter;
      btn.setAttribute('aria-pressed', String(filter === registryFilter));
      btn.querySelector('b').textContent = scoped.filter(b => filter === 'all' || b.beneficiaryStatus === filter).length;
    }
    const registrations = getSelfRegPickerRecords();
    const countFor = beneficiary => readFamilyCount(beneficiary) ??
      (beneficiary.pendingDbUpdate ? null : readFamilyCount(registrations.get(selfRegPickerKey(beneficiary))));
    const filtered = getFilteredBeneficiaries(visibleRegistrants, countFor);
    lastFilteredBeneficiaries = filtered;

    const { rows: displayList, startIndex: startIdx } = getListPage('benPaginationBar', filtered, renderBeneficiaries);
    state.displayedBeneficiaries = displayList;

    const tblWrap = document.getElementById('beneficiariesTableWrapper'), tbody = document.getElementById('beneficiariesTableBody');
    const cards = document.getElementById('beneficiariesCardContainer'), noMsg = document.getElementById('noBeneficiariesMsg');

    if (displayList.length === 0) {
      tbody.innerHTML = ''; cards.innerHTML = ''; tblWrap.classList.add('hidden'); cards.classList.add('hidden'); noMsg.classList.remove('hidden');
    } else {
      noMsg.classList.add('hidden');
      if (state.benViewMode === 'table') {
        tblWrap.classList.remove('hidden'); cards.classList.add('hidden'); cards.replaceChildren();
        tbody.innerHTML = displayList.map((b, idx) => {
          const key = selfRegPickerKey(b);
          const isSel = state.selectedBeneficiaryIds.has(key);
          return `
            <tr class="hover:bg-slate-50 transition ${isSel ? 'is-selected-row bg-teal-50/50' : ''}">
              <td class="p-3.5 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
              <td class="p-3 text-center"><input type="checkbox" data-action="select-ben" data-id="${escapeHtml(key)}" ${isSel ? 'checked' : ''} class="rounded text-teal-600 focus:ring-teal-500"></td>
              <td class="p-3.5">${registrantIdBadge(b, 'bg-slate-100 hover:bg-slate-200 px-2.5 py-0.5 rounded-md border border-slate-200 text-xs num-en cursor-pointer transition', true)}</td>
              <td class="p-3.5 font-bold text-slate-800"><div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="view-profile" data-id="${escapeHtml(key)}" class="record-name-link text-teal-700 hover:text-teal-900 hover:underline cursor-pointer text-right">${escapeHtml(b.fullName)}</button>${renderManagerBadge(b.managerId)}</div></td>
              <td class="p-3.5 text-slate-600 num-en">${escapeHtml(b.phone || '-')}</td>
              <td class="p-3.5 text-slate-700"><span class="num-en font-bold">${countFor(b) ?? '-'}</span> أفراد</td>
              <td class="p-3.5 text-center whitespace-nowrap">${statusBadge(b)}</td>
            </tr>`;
        }).join('');
      } else {
        tblWrap.classList.add('hidden'); cards.classList.remove('hidden'); tbody.replaceChildren();
        cards.innerHTML = displayList.map(b => {
          const key = selfRegPickerKey(b);
          const isSel = state.selectedBeneficiaryIds.has(key);
          return `
            <div data-action="view-profile" data-id="${escapeHtml(key)}" class="cursor-pointer bg-white/90 p-4 rounded-2xl border border-slate-200/80 border-t-4 border-t-teal-500 shadow-sm space-y-2.5 ${isSel ? 'ring-2 ring-teal-500 bg-teal-50/20' : ''}">
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-start gap-2 min-w-0 flex-1">
                  <input type="checkbox" data-action="select-ben" data-id="${escapeHtml(key)}" ${isSel ? 'checked' : ''} class="rounded text-teal-600 focus:ring-teal-500 mt-1 shrink-0">
                  <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                    <h4 class="text-slate-800 text-sm"><span class="record-name-link">${escapeHtml(b.fullName)}</span> ${registrantIdBadge(b, 'text-xs num-en')}</h4>
                    ${renderManagerBadge(b.managerId)}
                  </div>
                </div>
                <div class="shrink-0">${statusBadge(b)}</div>
              </div>
              <div class="record-meta">
                <bdi class="num-en">${escapeHtml(b.phone || '—')}</bdi>
                <span>${escapeHtml(countFor(b) ?? '—')} أفراد</span>
                <span>${escapeHtml(shared.residentialRegion(b) || '—')}</span>
              </div>
            </div>`;
        }).join('');
      }
    }
    updateSelectionUI();
  }

  function updateSelectionUI() {
    const bar = document.getElementById('benSelectionBar'), count = state.selectedBeneficiaryIds.size;
    const oldSelCount = document.getElementById('benSelectedCount');
    if (oldSelCount) oldSelCount.textContent = String(count);
    const barCount = document.getElementById('benBarSelectedCount');
    if (barCount) barCount.textContent = toEnDigits(String(count));
    const pageBtn = document.getElementById('benSelectPageBtn');
    const pageLen = state.displayedBeneficiaries.length;
    if (pageBtn) {
      pageBtn.textContent = `تحديد ${toEnDigits(String(pageLen))}`;
      pageBtn.disabled = pageLen === 0;
    }
    const allFilteredBtn = document.getElementById('benSelectAllFilteredBtn');
    if (allFilteredBtn) allFilteredBtn.disabled = lastFilteredBeneficiaries.length === 0;
    const barClearBtn = document.getElementById('benBarClearSelectionBtn');
    if (barClearBtn) barClearBtn.disabled = count === 0;
    bar.classList.toggle('hidden', count === 0);
    const headerCb = document.getElementById('benSelectAllHeader');
    if (headerCb) headerCb.checked = state.displayedBeneficiaries.length > 0 && state.displayedBeneficiaries.every(b => state.selectedBeneficiaryIds.has(selfRegPickerKey(b)));
  }

  async function saveBeneficiaryForm(e) {
    e.preventDefault();
    const requestId = document.getElementById('benEditingRequestId').value;
    const req = state.pendingRequests.find(r => r.id === requestId && r.requestType !== 'employee_note' && r.status === 'pending');
    const direct = canManageCitizenRequests() && !requestId;
    if (!direct && (!req || req.submittedById !== state.currentUser?.id || state.role !== 'employee')) return;
    const form = e.currentTarget;
    const key = form.dataset.recordKey;
    const editing = direct && key && state.beneficiaries.find(row => selfRegPickerKey(row) === key);
    if (direct && key && !editing) return;

    const isNew = direct ? !editing : req.requestType === 'create';
    const managerId = editing ? editing.managerId || 'main' : req?.managerId || getActiveManagerId();
    const extracted = beneficiaryFormCtrl.collectAndValidate({ excludeBenKey: isNew ? '' : key });
    if (!extracted) return;

    const nationalId = extracted.nationalId;
    if (!isNew && nationalId !== String(editing ? editing.nationalId : req.nationalId)) return;
    if (isNew) {
      const generation = shared.authGeneration;
      const target = { nationalId, managerId };
      try {
        const status = (await checkRegistrantRows([target])).get(selfRegPickerKey(target));
        if (generation !== shared.authGeneration || (!direct && req.status !== 'pending') || !form.closest('#beneficiaryModal:not(.hidden)') || form.dataset.recordKey !== key) return;
        if (status !== 'new') { showToast(registrationConflictMessage(status), false); return; }
      } catch {
        if (generation === shared.authGeneration) showToast('تعذر فحص تكرار رقم الهوية', false);
        return;
      }
    }

    const previous = isNew ? null : registrantInWorkspace(nationalId, managerId);
    const needyEntry = state.needyFamilies.find(n => selfRegPickerKey(n) === selfRegPickerKey({ nationalId, managerId }));
    const difficultyInput = document.getElementById('benNeedyDifficultySelect');
    const hasDifficulty = needyEntry && difficultyInput && !document.getElementById('benNeedyDifficultyWrap').classList.contains('hidden');
    const fullName = extracted.fullName;

    const citizenFamily = {
      ...(previous?.citizenFamily && typeof previous.citizenFamily === 'object' ? previous.citizenFamily : {}),
      gender: extracted.gender,
      educationStatus: extracted.educationStatus,
      educationLevel: extracted.educationLevel,
      altPhone: extracted.altPhone,
      whatsapp: extracted.altPhone,
      isSick: extracted.isSick,
      illnessName: extracted.illnessName,
      healthDetails: extracted.illnessName,
      isPregnant: extracted.isPregnant,
      isBreastfeeding: extracted.isBreastfeeding,
      spouses: extracted.spouses,
      spouseName: extracted.spouseName,
      spouseNationalId: extracted.spouseNationalId,
      spouseDob: extracted.spouseDob,
      familyMembers: extracted.familyMembers
    };

    const data = {
      ...extracted,
      education: extracted.educationLevel || extracted.educationStatus,
      citizenFamily,
      ...(hasDifficulty ? { difficultyLevel: difficultyInput.value } : {})
    };
    if (direct) {
      const now = nowDateTimeEn();
      const actor = state.currentUser;
      const row = previous || { managerId, nationalId, beneficiaryStatus: 'active', createdAt: now, createdBy: actor.id,
        createdByName: actor.fullName, isNewlyAdded: true, registrationPending: true };
      Object.assign(row, data, { managerId, updatedAt: now, updatedBy: actor.id, updatedByName: actor.fullName });
      if (isNew) {
        if (registrantInWorkspace(nationalId, managerId)) return;
        state.beneficiaries.push(row);
      } else {
        for (const aid of state.aidRecords.filter(a => selfRegPickerKey(a) === key)) {
          aid.beneficiaryName = fullName;
          aid.beneficiaryPhone = data.phone;
        }
      }
      if (hasDifficulty) {
        needyEntry.difficultyLevel = data.difficultyLevel;
        shared.dropdownManager?.ensureValue('difficultyDatalist', data.difficultyLevel, { persist: false });
      }
      if (data.region) shared.dropdownManager?.ensureValue('benRegions', data.region, { persist: false });
      if (data.illnessName) shared.dropdownManager?.ensureValue('illnessDatalist', data.illnessName, { persist: false });
      for (const p of [...(data.spouses || []), ...(data.familyMembers || [])]) {
        if (p?.illness_name) shared.dropdownManager?.ensureValue('illnessDatalist', p.illness_name, { persist: false });
      }
      shared.dropdownManager?.refresh?.();
      void syncRecordToCloud('beneficiaries', row, 'national_id');
      recordAuditLog(isNew ? 'إضافة' : 'تعديل', 'المستفيدين', nationalId, fullName);
      persistAll();
      closeModal('beneficiaryModal');
      syncCreatorFilterDropdown();
      renderBeneficiaries();
      if (hasDifficulty) shared.renderNeedyView();
      showToast(isNew ? 'تمت إضافة المستفيد بنجاح' : 'تم تعديل بيانات المستفيد بنجاح');
      return;
    }
    req.nationalId = nationalId;
    req.newData = data;
    if (previous) req.oldData = { ...previous, ...(hasDifficulty ? { difficultyLevel: needyEntry.difficultyLevel || '' } : {}) };
    req.submittedAt = nowDateTimeEn();
    syncRecordToCloud('pending_requests', {
      id: req.id, request_type: req.requestType, national_id: nationalId,
      old_data: req.oldData, new_data: req.newData,
      submitted_by_id: req.submittedById, submitted_by_name: req.submittedByName,
      submitted_at: req.submittedAt, status: 'pending'
    }, 'id');
    recordAuditLog('تعديل', 'الطلبات المعلقة', nationalId, `تحديث الطلب المعلق للمستفيد (${fullName})`);
    persistAll(); closeModal('beneficiaryModal'); updatePendingBadges();
    if (state.currentTab === 'my-requests') renderMyRequestsView();
    showToast('تم تحديث الطلب المعلق بنجاح');
  }

  function deleteBeneficiariesByIds(idsSet) {
    const deletedList = state.beneficiaries.filter(row => idsSet.has(selfRegPickerKey(row)));
    const deletedByKey = new Map(deletedList.map(d => [selfRegPickerKey(d), d]));

    state.aidRecords.forEach(a => {
      const del = deletedByKey.get(selfRegPickerKey(a));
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
    state.selfRegistrations = state.selfRegistrations.filter(row => !idsSet.has(selfRegPickerKey(row)));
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
    persistAll(); syncCreatorFilterDropdown(); renderBeneficiaries(); shared.renderAidView(); shared.renderWorkshops(); shared.renderNeedyView(); renderDashboard(); shared.runAdvancedReport();
  }

  function requestDeleteBeneficiary(id) {
    if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح للمشرف ومدير المنطقة فقط', false); return; }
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
    if (rows.some(row => row.beneficiaryStatus !== 'active')) {
      showToast('اختر من مستفيدي المخيم فقط لهذه العملية', false);
      return [];
    }
    return rows.map(row => row.nationalId);
  }

  // Beneficiary profile
  function viewBeneficiaryProfile(id, fromCase = false) {
    const normalizeId = value => toEnDigits(value).trim();
    const b = visibleRegistrantRows().find(row => selfRegPickerKey(row) === id);
    if (!b) { showToast('سجل المستفيد غير موجود أو تم حذفه', false); return; }
    mountModal('profileModal');
    const nationalId = normalizeId(b.nationalId);
    state.viewingProfileId = id;
    closeProfileActionsMenu();
    const detailsDrawer = document.getElementById('profDetailsDrawer');
    const detailsToggle = document.getElementById('profDetailsToggleBtn');
    if (detailsDrawer) detailsDrawer.classList.add('hidden');
    if (detailsToggle) detailsToggle.setAttribute('aria-expanded', 'false');
    document.getElementById('profOpenDbCardBtn').textContent = 'عرض الأسرة';
    const isAdmin = state.role === 'admin';
    syncProfileStatusButton(b);
    document.getElementById('profMenuEditBtn')?.classList.toggle('hidden', !isAdmin);
    const caseEntry = state.needyFamilies.find(n => selfRegPickerKey(n) === id);
    const remove = document.getElementById('profMenuDeleteBtn');
    remove.classList.toggle('hidden', !isAdmin || (fromCase && !caseEntry));
    remove.dataset.caseOnly = String(fromCase);
    remove.textContent = fromCase ? 'إزالة من الحالات' : 'حذف';
    document.getElementById('profMarital').textContent = b.maritalStatus || '—';
    document.getElementById('profAddress').textContent = b.address || '—';
    document.getElementById('profRegion').textContent = shared.residentialRegion(b) || '—';
    document.getElementById('profDifficultyWrap').classList.toggle('hidden', !caseEntry);
    document.getElementById('profDifficulty').innerHTML = caseEntry ? shared.difficultyBadge(caseEntry.difficultyLevel) : '';
    const dob = formatIsoDate(b.dob);
    const cf = (b.citizenFamily && typeof b.citizenFamily === 'object') ? b.citizenFamily : {};
    const gender = b.gender || cf.gender || '-';
    const altPhone = b.altPhone || b.whatsapp || cf.altPhone || cf.whatsapp || '';
    const health = normalizePersonHealth({
      isSick: b.isSick ?? cf.isSick,
      illnessName: b.illnessName ?? b.healthDetails ?? cf.illnessName ?? cf.healthDetails,
      healthStatus: b.healthStatus
    });
    const maternity = gender === 'أنثى' ? [
      (b.isPregnant ?? cf.isPregnant) ? 'حامل' : '',
      (b.isBreastfeeding ?? cf.isBreastfeeding) ? 'مرضعة' : ''
    ].filter(Boolean) : [];
    const healthSummary = [health.healthStatus, ...maternity].filter(Boolean).join(' · ');

    document.getElementById('profName').textContent = b.fullName || '-';
    document.getElementById('profId').textContent = toEnDigits(b.nationalId);
    document.getElementById('profPhone').textContent = toEnDigits(b.phone || '-');
    const altEl = document.getElementById('profAltPhone');
    if (altEl) altEl.textContent = altPhone ? toEnDigits(altPhone) : '-';
    const genderEl = document.getElementById('profGender');
    if (genderEl) genderEl.textContent = gender;
    document.getElementById('profEducation').textContent = educationText({ ...cf, ...b });
    const healthEl = document.getElementById('profHealthSummary');
    if (healthEl) healthEl.textContent = healthSummary || 'سليم';
    document.getElementById('profDob').textContent = dob || '-';
    document.getElementById('profAge').textContent = toEnDigits(calculateAge(dob || toEnDigits(b.dob)));
    document.getElementById('profFamilyCount').textContent = toEnDigits(b.familyCount || b.family_size || '-');
    const notes = b.notes?.trim() || '';
    document.getElementById('profNotesBox').classList.toggle('hidden', !notes);
    document.getElementById('profNotes').textContent = toEnDigits(notes);

    const managerId = b.managerId || getActiveManagerId();
    shared.renderBeneficiaryOperationsHistory(id, managerId, nationalId, normalizeId);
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
        beneficiary[key] = structuredClone(value);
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
      if (!shared.cloudStateBaseline) void syncRecordToCloud('beneficiaries', beneficiary, 'national_id');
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
    const fromCase = document.getElementById('profMenuDeleteBtn').dataset.caseOnly === 'true';
    const beneficiary = visibleRegistrantRows().find(row => selfRegPickerKey(row) === id);
    if (!beneficiary) return;
    const nationalId = toEnDigits(beneficiary.nationalId).trim();
    const managerId = beneficiary.managerId || getActiveManagerId();
    const findRegistration = rows => rows.filter(row =>
      toEnDigits(row.nationalId).trim() === nationalId && (row.managerId || 'main') === managerId
    ).sort(newestDbRegistrationFirst)[0];

    let registration = findRegistration(state.selfRegistrations);
    if (!registration && shared.cloudClient && navigator.onLine) {
      const button = document.getElementById('profOpenDbCardBtn');
      button.disabled = true;
      try {
        const query = shared.cloudClient.from('self_registrations').select('*').eq('national_id', nationalId);
        const { data, error } = await (managerId === 'main'
          ? query.or('manager_id.eq.main,manager_id.is.null')
          : query.eq('manager_id', managerId));
        if (state.viewingProfileId !== id) return;
        if (error) throw error;
        registration = findRegistration([...state.selfRegistrations, ...(data || []).map(row => fromCloudRow('self_registrations', row))]);
        if (registration && !state.selfRegistrations.some(row => String(row.id) === String(registration.id))) {
          state.selfRegistrations.push(registration);
          const baseline = shared.cloudStateBaseline?.self_registrations;
          if (baseline && !baseline.some(row => String(row.id) === String(registration.id))) {
            baseline.push(structuredClone(registration));
          }
        }
      } catch {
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
      shared.returnOnBack('selfRegFamilyModal', () => viewBeneficiaryProfile(id, fromCase));
      return;
    }
    if (!registration) { showToast('لم تُعثر على بطاقة أسرة لهذا المستفيد', false); return; }
    closeModal('profileModal');
    openSelfRegEditModal(registration.id, { readOnly: true });
    shared.returnOnBack('selfRegEditModal', () => viewBeneficiaryProfile(id, fromCase));
  }

  function closeProfileActionsMenu() {
    const menu = document.getElementById('profActionsMenu');
    const btn = document.getElementById('profActionsBtn');
    if (menu) menu.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function syncProfileStatusButton(row) {
    const btn = document.getElementById('profToggleStatusBtn');
    if (!btn) return;
    if (!row || state.role !== 'admin') {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    const active = row.beneficiaryStatus === 'active';
    btn.dataset.id = selfRegPickerKey(row);
    btn.textContent = active ? 'نقل للخارجي' : 'إدخال للمخيم';
    btn.className = active
      ? 'w-full text-right px-3 py-2 rounded-xl font-bold text-amber-800 hover:bg-amber-50 transition whitespace-nowrap'
      : 'w-full text-right px-3 py-2 rounded-xl font-bold text-emerald-700 hover:bg-emerald-50 transition whitespace-nowrap';
  }

  const registrantActions = {
    'toggle-beneficiary': key => {
      if (state.role !== 'admin') return;
      const row = visibleRegistrantRows().find(b => selfRegPickerKey(b) === key);
      if (!row) return;
      const activate = row.beneficiaryStatus !== 'active';
      const title = activate ? 'تأكيد الإدخال للمخيم' : 'تأكيد النقل للخارجي';
      const label = row.fullName || row.nationalId;
      const msg = activate
        ? `هل أنت متأكد من إدخال المستفيد «${label}» (هوية: ${toEnDigits(row.nationalId)}) إلى قائمة مستفيدي المخيم؟`
        : `هل أنت متأكد من نقل المستفيد «${label}» (هوية: ${toEnDigits(row.nationalId)}) من قائمة مستفيدي المخيم إلى تصنيف «خارجي»؟`;
      const confirmLabel = activate ? 'نعم، أدخل' : 'نعم، انقل';
      const confirmTone = activate ? 'success' : 'warning';
      openConfirmModal(title, msg, () => {
        if (state.role !== 'admin') return;
        const currentRow = visibleRegistrantRows().find(b => selfRegPickerKey(b) === key);
        if (!currentRow) return;
        currentRow.beneficiaryStatus = activate ? 'active' : 'archived';
        currentRow.updatedAt = nowDateTimeEn();
        currentRow.updatedBy = state.currentUser.id;
        currentRow.updatedByName = state.currentUser.fullName;
        state.selectedBeneficiaryIds.delete(key);
        if (getActiveManagerId() === (currentRow.managerId || 'main')) state.selectedNeedyIds.delete(currentRow.nationalId);
        recordAuditLog(activate ? 'إدخال للمخيم' : 'نقل للخارجي', 'المسجلين', currentRow.nationalId, currentRow.fullName);
        persistAll();
        void shared.flushPendingStateSave();
        renderBeneficiaries();
        refreshAllViews();
        if (state.viewingProfileId === key) syncProfileStatusButton(currentRow);
        showToast(activate ? 'تم إدخال المستفيد إلى قائمة مستفيدي المخيم' : 'تم نقل المستفيد إلى تصنيف «خارجي»');
      }, confirmLabel, confirmTone);
    },
    'selfreg-read': (id) => openSelfRegEditModal(id, { readOnly: true }),
    'selfreg-edit': (id) => openSelfRegEditModal(id),
    'selfreg-delete': (id) => {
      if (state.role !== 'admin') return;
      const matchesId = row => String(row.id) === id;
      const request = state.selfRegistrations.find(matchesId);
      if (!request) return;
      const label = request.fullName || request.nationalId || id;
      openConfirmModal('تحذير: تأكيد الحذف', `هل تريد حذف طلب «${label}» نهائياً؟`, async () => {
        if (state.role !== 'admin' || !state.selfRegistrations.some(matchesId)) return;
        if (!await deleteRecordFromCloud('self_registrations', 'id', id, request.managerId)) {
          showToast('تعذر جدولة حذف الطلب. يرجى المحاولة مرة أخرى.', false);
          return;
        }
        if (!state.selfRegistrations.some(matchesId)) return;
        state.selfRegistrations = state.selfRegistrations.filter(row => !matchesId(row));
        recordAuditLog('حذف', 'self_registrations', id, `حذف طلب التسجيل الذاتي: ${label}`);
        renderBeneficiaries();
        updatePendingBadges();
        showToast('تم حذف الطلب من القائمة وجدولة مزامنته');
      });
    },
    'view-profile': (id, el) => viewBeneficiaryProfile(id, el?.dataset.fromCase === 'true'),
    'edit-ben': id => openBeneficiaryEditor(id),
    'delete-ben': (id) => requestDeleteBeneficiary(id),
    'approve-request': (id) => approvePendingRequest(id),
    'edit-my-request': (id) => openPendingRequestForEdit(id),
    'delete-my-request': (id) => requestDeleteMyPendingRequest(id),
    'reject-request': (id) => rejectPendingRequest(id),
  };

  function handleRegistrantAction(action, id, actionEl) {
    if (!Object.hasOwn(registrantActions, action)) return false;
    registrantActions[action](id, actionEl);
    return true;
  }

  function handleRegistrantNotifications(e) {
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
      return true;
    }
    const citizenRequest = e.target.closest('[data-citizen-request]');
    if (citizenRequest && canManageCitizenRequests()) {
      closeAllHeaderMenus();
      const source = state.selfRegistrations.find(row => String(row.id) === citizenRequest.dataset.citizenRequest);
      if (source) viewBeneficiaryProfile(selfRegPickerKey(source));
      return true;
    }
    return false;
  }

  function handleRegistrantSelectionChange(e) {
    const cb = e.target.closest('[data-action="select-ben"]');
    if (cb) {
      if (cb.checked) state.selectedBeneficiaryIds.add(cb.dataset.id);
      else state.selectedBeneficiaryIds.delete(cb.dataset.id);
      updateSelectionUI();
      return true;
    }
    return false;
  }

  function bindRegistrantEvents() {
    for (const [button, bar] of [
      ['resetBenFiltersBtn', 'benPaginationBar'],
    ]) {
      document.getElementById(button)?.addEventListener('click', () => shared.listPages.delete(document.getElementById(bar)));
    }
    bindLiveListSearch(['beneficiarySearchInput', 'benFilterFamilyMin', 'benFilterFamilyMax'], renderBeneficiaries);
    document.getElementById('beneficiariesUserFilter').addEventListener('change', renderBeneficiaries);
    document.getElementById('approvalsStatusFilter').addEventListener('change', renderApprovalsView);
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
      if (!noteContent) { input.focus(); return; }
      const senderRole = actor.role === 'employee' ? 'employee' : 'manager';
      const managerUserId = root.newData?.managerUserId || (senderRole === 'manager' ? actor.id : '');
      form.hidden = true;
      form.reset();
      appendBellMessage(createBellMessage(root.submittedById, root.submittedByName, root.managerId || 'main', {
        threadId, noteContent, managerUserId, senderRole, senderName: actor.fullName
      }));
    });

    document.getElementById('openEmpNoteModalBtn').addEventListener('click', openEmpNoteModal);
    document.getElementById('empNoteForm').addEventListener('submit', (e) => { e.preventDefault(); saveEmpNote(); });
    document.getElementById('empNoteCloseBtn').addEventListener('click', requestCloseEmpNoteModal);
    document.getElementById('empNoteCloseXBtn').addEventListener('click', requestCloseEmpNoteModal);
    document.getElementById('empNoteConfirmSaveBtn').addEventListener('click', () => { saveEmpNote(); });
    document.getElementById('empNoteConfirmDiscardBtn').addEventListener('click', () => {
      closeModal('empNoteCloseConfirmModal');
      closeModal('empNoteModal');
    });

    document.getElementById('benFilterCreatedBy').addEventListener('change', renderBeneficiaries);
    document.getElementById('benViewTableBtn').addEventListener('click', () => setBeneficiaryViewMode('table'));
    document.getElementById('benViewCardsBtn').addEventListener('click', () => setBeneficiaryViewMode('cards'));
    for (const btn of document.querySelectorAll('[data-registry-filter]')) {
      btn.addEventListener('click', () => {
        registryFilter = btn.dataset.registryFilter;
        state.selectedBeneficiaryIds.clear();
        shared.listPages.delete(document.getElementById('benPaginationBar'));
        renderBeneficiaries();
      });
    }
    document.getElementById('benSearchBtn')?.addEventListener('click', renderBeneficiaries);
    ['beneficiarySearchInput', 'benFilterFamilyMin', 'benFilterFamilyMax'].forEach(id => document.getElementById(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderBeneficiaries(); } }));
    ['benRegionFilter', 'benFilterCampaign', 'benFilterHealth', 'benFilterEdu'].forEach(id => document.getElementById(id)?.addEventListener('change', renderBeneficiaries));
    document.getElementById('benSelectAllHeader').addEventListener('change', (e) => {
      if (e.target.checked) state.displayedBeneficiaries.forEach(b => state.selectedBeneficiaryIds.add(selfRegPickerKey(b)));
      else state.displayedBeneficiaries.forEach(b => state.selectedBeneficiaryIds.delete(selfRegPickerKey(b)));
      renderBeneficiaries();
    });
    document.getElementById('benClearSelectionBtn')?.addEventListener('click', () => { state.selectedBeneficiaryIds.clear(); renderBeneficiaries(); });
    document.getElementById('benBarClearSelectionBtn')?.addEventListener('click', () => { state.selectedBeneficiaryIds.clear(); renderBeneficiaries(); });
    document.getElementById('benSelectPageBtn')?.addEventListener('click', () => {
      state.displayedBeneficiaries.forEach(b => state.selectedBeneficiaryIds.add(selfRegPickerKey(b)));
      renderBeneficiaries();
    });
    const selectAllFiltered = () => {
      lastFilteredBeneficiaries.forEach(b => state.selectedBeneficiaryIds.add(selfRegPickerKey(b)));
      renderBeneficiaries();
    };
    document.getElementById('benSelectAllFilteredBtn')?.addEventListener('click', selectAllFiltered);
    document.getElementById('benBulkSelectAllBtn')?.addEventListener('click', selectAllFiltered);
    document.getElementById('benBulkDeleteBtn').addEventListener('click', () => {
      if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح للمشرف ومدير المنطقة فقط', false); return; }
      const selected = new Set(state.selectedBeneficiaryIds);
      const count = selected.size; if (!count) return;
      openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف ${toEnDigits(String(count))} مستفيداً من سجل المسجلين؟ (ستبقى سجلات المساعدات والتدريب السابقة محفوظة بالتاريخ)`, () => {
        deleteBeneficiariesByIds(selected); showToast(`تم حذف ${count} مستفيد بنجاح`);
      });
    });

    document.getElementById('benPrintBtn').addEventListener('click', () => {
      const filtered = getFilteredBeneficiaries();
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
          <td>${escapeHtml([shared.residentialRegion(b), b.address].filter(Boolean).join(' · ') || '-')}</td>
          <td>${escapeHtml(b.healthStatus || 'سليم')}</td>
          <td>${escapeHtml(b.notes || '-')}</td>
        </tr>`).join('');
      const html = buildPrintDocumentHtml(
        'سجل المسجلين',
        `إجمالي السجلات: <span class="num-en">${toEnDigits(String(filtered.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span>`,
        `<table><thead><tr><th class="text-center">#</th><th>رقم الهوية</th><th>الاسم الكامل</th><th>رقم الهاتف</th><th>تاريخ الميلاد</th><th>الحالة الاجتماعية</th><th>أفراد الأسرة</th><th>المستوى التعليمي</th><th>العنوان</th><th>الوضع الصحي</th><th>ملاحظات</th></tr></thead><tbody>${rowsHtml}</tbody></table>`,
        { landscape: true, fontSize: '10.5px', heading: 'منصة التمكين المجتمعي - كشف المسجلين' }
      );
      openPrintWindow(html, `سجل_المستفيدين_الشامل_${todayISO()}.html`, showToast, {
        openMsg: 'تم فتح نافذة الطباعة الشاملة', downloadMsg: 'تم تنزيل نسخة شاملة جاهزة للطباعة'
      });
    });

    document.getElementById('printApprovalsBtn').addEventListener('click', () => {
      const listEl = document.getElementById('approvalsListContainer');
      if (!listEl || !listEl.children.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
      const clone = listEl.cloneNode(true);
      shared.listPages.get(document.getElementById('approvalsPaginationBar'))?.expandForPrint?.(clone);
      clone.querySelectorAll('button').forEach(b => b.remove());
      const title = 'كشف طلبات الموظفين بانتظار الموافقة';
      const html = buildPrintDocumentHtml(
        title,
        `تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span>`,
        `<div>${clone.innerHTML}</div>`,
        { landscape: false, fontSize: '11.5px' }
      );
      openPrintWindow(html, `${title}_${todayISO()}.html`, showToast, { width: 1000, openMsg: '' });
    });

    // Lazy modal binders
    document.getElementById('addBeneficiaryBtn').addEventListener('click', () => openBeneficiaryEditor());
    registerModalBinder('beneficiaryModal', () => {
      document.getElementById('benOpenBulkImportBtn').addEventListener('click', () => {
        if (state.role !== 'admin' || document.getElementById('beneficiaryForm').dataset.recordKey ||
            document.getElementById('benEditingRequestId').value) return;
        document.getElementById('benExcelFileInput')?.click();
      });
      document.getElementById('benExcelFileInput')?.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f || state.role !== 'admin') return;
        await shared.importBeneficiariesExcelFile(f);
      });
      document.getElementById('benDownloadTemplateBtn')?.addEventListener('click', () => {
        if (state.role !== 'admin' || document.getElementById('beneficiaryForm').dataset.recordKey ||
            document.getElementById('benEditingRequestId').value) return;
        shared.downloadBeneficiariesTemplate();
      });
      document.getElementById('beneficiaryForm')?.addEventListener('submit', saveBeneficiaryForm);
      beneficiaryFormCtrl.bindEvents();
    });

    registerModalBinder('profileModal', () => {
      document.getElementById('profDetailsToggleBtn')?.addEventListener('click', () => {
        const drawer = document.getElementById('profDetailsDrawer');
        const btn = document.getElementById('profDetailsToggleBtn');
        if (!drawer || !btn) return;
        const expanded = drawer.classList.toggle('hidden') === false;
        btn.setAttribute('aria-expanded', String(expanded));
      });
      const actionsBtn = document.getElementById('profActionsBtn');
      const actionsMenu = document.getElementById('profActionsMenu');
      if (actionsMenu && actionsMenu.parentElement !== document.body) {
        document.body.appendChild(actionsMenu);
      }
      const positionProfileActionsMenu = () => {
        if (!actionsBtn || !actionsMenu || actionsMenu.classList.contains('hidden')) return;
        const rect = actionsBtn.getBoundingClientRect();
        const pad = 8;
        const gap = 6;
        const menuW = actionsMenu.offsetWidth || 192;
        const menuH = actionsMenu.offsetHeight || 200;
        let left = rect.right - menuW;
        if (left < pad) left = pad;
        if (left + menuW > window.innerWidth - pad) left = window.innerWidth - menuW - pad;
        const top = (rect.top - gap - menuH >= pad)
          ? rect.top - gap - menuH
          : Math.min(rect.bottom + gap, window.innerHeight - menuH - pad);
        actionsMenu.style.left = `${Math.round(left)}px`;
        actionsMenu.style.top = `${Math.round(top)}px`;
      };
      actionsBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = actionsMenu.classList.contains('hidden');
        actionsMenu.classList.toggle('hidden', !willOpen);
        actionsBtn.setAttribute('aria-expanded', String(willOpen));
        if (willOpen) {
          positionProfileActionsMenu();
          requestAnimationFrame(positionProfileActionsMenu);
        }
      });
      actionsMenu?.addEventListener('click', () => closeProfileActionsMenu());
      document.addEventListener('click', (e) => {
        if (!actionsMenu || actionsMenu.classList.contains('hidden')) return;
        if (!e.target.closest('#profActionsWrap') && !e.target.closest('#profActionsMenu')) closeProfileActionsMenu();
      });
      window.addEventListener('resize', positionProfileActionsMenu);
      window.addEventListener('scroll', () => {
        if (actionsMenu && !actionsMenu.classList.contains('hidden')) positionProfileActionsMenu();
      }, true);
      document.getElementById('profMenuPrintBtn')?.addEventListener('click', () => {
        printModalCard('profileModal', 'بطاقة معلومات المستفيد');
      });
      document.getElementById('profMenuEditBtn')?.addEventListener('click', () => {
        if (state.role !== 'admin') return;
        const id = state.viewingProfileId;
        if (!id) return;
        const fromCase = document.getElementById('profMenuDeleteBtn').dataset.caseOnly === 'true';
        closeModal('profileModal');
        openBeneficiaryEditor(id);
        shared.returnOnBack('beneficiaryModal', () => viewBeneficiaryProfile(id, fromCase));
      });
      document.getElementById('profMenuDeleteBtn')?.addEventListener('click', e => {
        const id = state.viewingProfileId;
        if (!id || state.role !== 'admin') return;
        if (e.currentTarget.dataset.caseOnly === 'true') shared.removeCase(id);
        else requestDeleteBeneficiary(id);
      });
      document.getElementById('profOpenDbCardBtn')?.addEventListener('click', openBeneficiaryDbCard);
    });

    registerModalBinder('selfRegEditModal', () => {
      document.getElementById('selfRegEditForm')?.addEventListener('submit', saveSelfRegEditForm);
      selfRegFormCtrl.bindEvents();
      document.getElementById('selfRegPrintBtn')?.addEventListener('click', () => {
        const modalEl = document.getElementById('selfRegEditModal');
        if (!modalEl) return;
        document.body.classList.add('printing-modal');
        modalEl.classList.add('print-target-modal');
        try { window.print(); } catch {}
        setTimeout(() => {
          document.body.classList.remove('printing-modal');
          modalEl.classList.remove('print-target-modal');
        }, 500);
      });
    });
  }

  return {
    familyRules: { educationStatuses, educationLevels, noSchool, normalizeMaritalOptionValue, spouseGender },
    bindRegistrantEvents, handleRegistrantAction, handleRegistrantNotifications,
    handleRegistrantSelectionChange, DUPLICATE_GROUP_MESSAGE, DUPLICATE_WORKSPACE_MESSAGE,
    canViewBellMessage, checkRegistrantRows, filterRegistrantImport,
    formatFamilyMemberText, getFilteredBeneficiaries, getFilteredSelfRegistrations, loadCitizenNotifications,
    mergeCloudRegistrants, registrantInWorkspace, registrationConflictMessage,
    renderApprovalsView, renderBeneficiaries, renderMyRequestsView,
    mergeCitizenRecords, selectedRegistrantIdsForWorkspace, selfRegPickerKey,
    setBeneficiaryViewMode, syncCreatorFilterDropdown, updatePendingBadges,
  };
};
