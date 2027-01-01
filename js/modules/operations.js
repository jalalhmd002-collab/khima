// Manager field operations: donors, aid distribution, workshops, needy cases, names picker, and addons
window.__tamkeenModules = window.__tamkeenModules || {};
window.__tamkeenModules.operations = function createTamkeenOperations(shared) {
  'use strict';

  const {
    state, DEFAULT_LOOKUPS, WELCOME_CONFIG, bindLiveListSearch, buildPrintDocumentHtml,
    clearPersonSelections, closeModal, deleteRecordFromCloud, escapeHtml, fillDatalist,
    formatIsoDate, getActiveManagerId, getListPage, getManagerFilterValue,
    getWorkspaceUniqueValues, mountModal, normAr, nowDateTimeEn, openConfirmModal,
    openModal, openPrintWindow, openWelcomeModal, persistAll, printModalCard,
    readFamilyCount, recordAuditLog, registerModalBinder, registrantInWorkspace,
    renderBeneficiaries, renderDashboard, renderManagerBadge, renderMyRequestsView,
    renderPagedMarkup, renderThreeDotsBtn, selectedRegistrantIdsForWorkspace,
    selfRegPickerKey, showToast, syncAllDynamicDropdowns, syncRecordToCloud, toCloudRow,
    toEnDigits, todayISO, updatePendingBadges,
  } = shared;

  // Donors
  function setDonorsViewMode(mode, render = true) {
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
    if (render) renderDonorsView();
  }

  function getDonorActivityCountsMap() {
    const aidBatchKeysByDonor = new Map();
    for (const a of state.aidRecords) {
      if (!a.donorId) continue;
      let set = aidBatchKeysByDonor.get(a.donorId);
      if (!set) { set = new Set(); aidBatchKeysByDonor.set(a.donorId, set); }
      set.add(getAidBatchKey(a));
    }
    const wsCountsByDonor = new Map();
    for (const w of state.workshops) {
      if (!w.donorId) continue;
      wsCountsByDonor.set(w.donorId, (wsCountsByDonor.get(w.donorId) || 0) + 1);
    }
    const counts = new Map();
    for (const [id, set] of aidBatchKeysByDonor) counts.set(id, set.size + (wsCountsByDonor.get(id) || 0));
    for (const [id, cnt] of wsCountsByDonor) if (!counts.has(id)) counts.set(id, cnt);
    return counts;
  }

  function getDonorActivityCount(donorId) {
    const aidKeys = new Set();
    state.aidRecords.filter(a => a.donorId === donorId).forEach(a => aidKeys.add(getAidBatchKey(a)));
    const wsCount = state.workshops.filter(w => w.donorId === donorId).length;
    return aidKeys.size + wsCount;
  }

  function getFilteredDonors() {
    const q = normAr(document.getElementById('donorSearchInput').value || '');
    const typeF = document.getElementById('donorTypeFilter').value;
    const manager = getManagerFilterValue('donorsUserFilter');
    return state.donors.filter(d => {
      if (manager && String(d.managerId || 'main') !== manager) return false;
      const matchType = typeF === 'all' || d.type === typeF;
      const matchQ = !q || normAr(d.name).includes(q) || normAr(d.type).includes(q) || normAr(d.phone).includes(q) || normAr(d.address).includes(q) || normAr(d.notes).includes(q);
      return matchType && matchQ;
    });
  }

  function renderDonorsView() {
    if (state.currentTab !== 'donors') return;
    const list = getFilteredDonors();
    const donorHeaderCount = document.getElementById('donorHeaderCountBadge');
    if (donorHeaderCount) donorHeaderCount.textContent = toEnDigits(String(state.donors.length));
    const tbody = document.getElementById('donorsTableBody');
    const cards = document.getElementById('donorsCardsContainer');
    const noMsg = document.getElementById('noDonorsMsg');
    const { rows: pageList, startIndex: startIdx } = getListPage('donorPaginationBar', list, renderDonorsView);
    if (!list.length) {
      tbody.innerHTML = ''; cards.innerHTML = ''; noMsg.classList.remove('hidden'); return;
    }
    noMsg.classList.add('hidden');

    const activityCounts = getDonorActivityCountsMap();
    const showTable = state.donorsViewMode === 'table';
    tbody.innerHTML = showTable ? pageList.map((d, idx) => {
      const contribCount = activityCounts.get(d.id) || 0;
      return `
        <tr class="hover:bg-slate-50/70 transition">
          <td class="p-3.5 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
          <td class="p-3.5 text-slate-900"><div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="view-donor" data-id="${escapeHtml(d.id)}" class="text-purple-700 hover:text-purple-900 text-right">${escapeHtml(d.name)}</button>${renderManagerBadge(d.managerId)}</div></td>
          <td class="p-3.5 text-slate-700">${escapeHtml(d.type || '-')}</td>
          ${state.role === 'admin' ? `<td class="p-3.5 num-en text-slate-700">${escapeHtml(toEnDigits(d.phone || '-'))}</td>` : ''}
          <td class="p-3.5 text-slate-700"><span class="num-en">${toEnDigits(String(contribCount))}</span> مساهمة</td>
        </tr>`;
    }).join('') : '';

    cards.innerHTML = !showTable ? pageList.map(d => {
      const contribCount = activityCounts.get(d.id) || 0;
      return `
        <div data-action="view-donor" data-id="${escapeHtml(d.id)}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-purple-500 shadow-sm p-3.5 flex flex-col justify-between hover:border-purple-400 transition">
          <div class="flex items-start justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5"><h4 class="text-slate-900 text-sm leading-snug">${escapeHtml(d.name)} <span class="text-xs text-slate-500">(${escapeHtml(d.type || '-')})</span></h4>${renderManagerBadge(d.managerId)}</div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 mt-2">
            ${state.role === 'admin' ? `<span>الهاتف: <span class="num-en">${escapeHtml(toEnDigits(d.phone || '-'))}</span></span>` : ''}
            <span>عدد المساهمات: <span class="num-en">${toEnDigits(String(contribCount))}</span></span>
          </div>
        </div>`;
    }).join('') : '';
  }

  function openDonorModal(editId = null) {
    mountModal('donorModal');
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
      managerId: state.donors.find(d => d.id === editId)?.managerId || getActiveManagerId(),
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
        requestType: 'add_donor', nationalId: payload.id, oldData: null, newData: payload,
        submittedById: actor.id, submittedByName: actor.fullName, submittedAt: nowDateTimeEn(),
        status: 'pending', reviewedByName: '', reviewedAt: '', reviewNote: ''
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
    syncRecordToCloud('donors', payload, 'id');
    learnLookupValue('donorType', payload.type);
    recordAuditLog(editId === 'new' ? 'إضافة' : 'تعديل', 'المانحين', payload.id, `${editId === 'new' ? 'إضافة' : 'تعديل'} مانح: ${name}`);
    persistAll(); syncAddonsQuickInputs(); syncDonorDropdowns(); closeModal('donorModal'); renderDonorsView();
  }

  function viewDonorDetails(id) {
    const d = state.donors.find(x => x.id === id);
    if (!d) return;
    mountModal('donorViewModal');
    state.viewingDonorId = id;
    resetModalActionsMenu('donor');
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
    state.aidRecords.filter(a => a.donorId === id).forEach((a, idx) => {
      const key = getAidBatchKey(a);
      if (!aidBatchesMap.has(key)) aidBatchesMap.set(key, { id: a.id, _order: idx, date: a.date, type: a.type, description: a.description, amount: a.amount, count: 0 });
      else aidBatchesMap.get(key)._order = Math.max(aidBatchesMap.get(key)._order, idx);
      aidBatchesMap.get(key).count += 1;
    });
    const linkedAids = Array.from(aidBatchesMap.values()).sort((a, b) => (b.date || '').localeCompare(a.date || '') || ((b._order || 0) - (a._order || 0)));
    aidsWrap.classList.toggle('hidden', !linkedAids.length);
    noAidsMsg.classList.toggle('hidden', Boolean(linkedAids.length));
    renderPagedMarkup('donorAidPaginationBar', aidsBody, linkedAids, page => page.map(a => `
        <tr data-action="view-aid-card" data-id="${escapeHtml(a.id)}" class="cursor-pointer hover:bg-purple-50/50 transition">
          <td class="p-2.5 num-en text-slate-600">${escapeHtml(toEnDigits(a.date || '-'))}</td>
          <td class="p-2.5 text-slate-800">${escapeHtml(a.type || '-')}</td>
          <td class="p-2.5 text-slate-800">${escapeHtml(a.description || '-')}</td>
          <td class="p-2.5 num-en text-slate-700">${state.role === 'admin' ? escapeHtml(toEnDigits(a.amount || '-')) : 'مخفي'}</td>
          <td class="p-2.5 num-en text-slate-700">${toEnDigits(String(a.count))} مستفيد</td>
        </tr>`).join(''), id);

    const wsWrap = document.getElementById('donorViewWsWrap'), wsBody = document.getElementById('donorViewWsTableBody'), noWsMsg = document.getElementById('donorViewNoWsMsg');
    const linkedWs = state.workshops.filter(w => w.donorId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    wsWrap.classList.toggle('hidden', !linkedWs.length);
    noWsMsg.classList.toggle('hidden', Boolean(linkedWs.length));
    renderPagedMarkup('donorTrainingPaginationBar', wsBody, linkedWs, page => page.map(w => `
        <tr data-action="view-ws" data-id="${escapeHtml(w.id)}" class="cursor-pointer hover:bg-purple-50/50 transition">
          <td class="p-2.5 num-en text-slate-600">${escapeHtml(toEnDigits(w.date || '-'))}</td>
          <td class="p-2.5 text-slate-800">${escapeHtml(w.title || '-')}</td>
          <td class="p-2.5 text-slate-700">${escapeHtml(w.trainer || '-')}</td>
          <td class="p-2.5 num-en text-slate-700">${toEnDigits(String(Array.isArray(w.attendeeIds) ? w.attendeeIds.length : (w.attendeeCount || 0)))} مشارك</td>
        </tr>`).join(''), id);

    openModal('donorViewModal');
  }

  // Aid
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

  function createAidBatchId() {
    return `BATCH-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function normalizeAidRecipientId(id) {
    return toEnDigits(String(id ?? '')).trim();
  }

  function getAidBatchKey(a) {
    if (!a) return '';
    const managerId = String(a.managerId || 'main');
    if (a.batchId) return `${managerId}||${a.batchId}`;
    const src = a.sourceType || 'direct';
    return JSON.stringify([managerId, a.date || '', a.type || '', a.description || '', src]);
  }

  function getAidBatches(manager) {
    const map = new Map();
    state.aidRecords.forEach((a, idx) => {
      const managerId = String(a.managerId || 'main');
      if (manager && managerId !== manager) return;
      const src = a.sourceType || 'direct';
      const key = getAidBatchKey(a);
      const normNid = normalizeAidRecipientId(a.nationalId);
      if (!map.has(key)) {
        map.set(key, {
          id: a.id, batchId: a.batchId || '', _order: idx, managerId, date: a.date, type: a.type, aidName: a.aidName || '',
          templateId: a.templateId || '', donorId: a.donorId || '', description: a.description,
          amount: a.amount || '', staff: a.staff || '', notes: a.notes || '', sourceType: src,
          sheetImg: a.sheetImg || null,
          sheetImgs: Array.isArray(a.sheetImgs) ? a.sheetImgs : (a.sheetImg ? [a.sheetImg] : []),
          recipientIds: new Set(normNid ? [normNid] : []), recipientNames: [a.beneficiaryName],
          recipientPhones: a.beneficiaryPhone ? [toEnDigits(a.beneficiaryPhone)] : [], recordIds: [a.id]
        });
      } else {
        const batch = map.get(key);
        batch._order = Math.max(batch._order, idx);
        if (normNid && !batch.recipientIds.has(normNid)) {
          batch.recipientIds.add(normNid);
          batch.recipientNames.push(a.beneficiaryName);
          if (a.beneficiaryPhone) batch.recipientPhones.push(toEnDigits(a.beneficiaryPhone));
        }
        batch.recordIds.push(a.id);
        if (!batch.sheetImgs && Array.isArray(a.sheetImgs) && a.sheetImgs.length) batch.sheetImgs = a.sheetImgs;
        if (!batch.sheetImg && a.sheetImg) batch.sheetImg = a.sheetImg;
      }
    });
    return Array.from(map.values());
  }

  function matchingResidents(search) {
    const matches = new Set();
    if (search) for (const person of state.beneficiaries) {
      if (normAr(shared.residentialRegion(person)).includes(search)) matches.add(selfRegPickerKey(person));
    }
    return (managerId, nationalId) => matches.has(selfRegPickerKey({managerId, nationalId}));
  }

  function matchingBeneficiaryPhones(search) {
    const matches = new Set();
    const digits = toEnDigits(search || '').replace(/[\s\-_./+()]/g, '');
    if (digits) for (const person of state.beneficiaries) {
      const phones = [person.phone, person.altPhone, person.whatsapp, person.citizenFamily?.altPhone, person.citizenFamily?.whatsapp];
      if (phones.some(p => p && toEnDigits(p).replace(/[\s\-_./+()]/g, '').includes(digits))) {
        matches.add(selfRegPickerKey(person));
      }
    }
    return (managerId, nationalId) => matches.has(selfRegPickerKey({managerId, nationalId}));
  }

  let aidDateRange = { from: '', to: '', preset: 'all' };

  function updateAidDateFilterLabel() {
    const labelEl = document.getElementById('aidDateFilterLabel');
    if (!labelEl) return;
    if (aidDateRange.preset === 'today') labelEl.textContent = 'اليوم';
    else if (aidDateRange.preset === 'week') labelEl.textContent = 'هذا الأسبوع';
    else if (aidDateRange.preset === 'month') labelEl.textContent = 'هذا الشهر';
    else if (aidDateRange.from && aidDateRange.to) labelEl.textContent = `${aidDateRange.from} → ${aidDateRange.to}`;
    else if (aidDateRange.from) labelEl.textContent = `من ${aidDateRange.from}`;
    else if (aidDateRange.to) labelEl.textContent = `إلى ${aidDateRange.to}`;
    else labelEl.textContent = 'فلتر التاريخ';
  }

  function closeAidDatePopover() {
    const pop = document.getElementById('aidDateFilterPopover');
    const btn = document.getElementById('aidDateFilterBtn');
    if (pop) pop.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function getFilteredAidBatches(allBatches = getAidBatches()) {
    const search = normAr(document.getElementById('aidSearchInput').value || '');
    const searchDigits = toEnDigits(search).replace(/[\s\-_./+()]/g, '');
    const typeFilter = document.getElementById('aidTypeFilter').value;
    const manager = getManagerFilterValue('aidUserFilter');
    const inRegion = matchingResidents(search);
    const hasPhone = matchingBeneficiaryPhones(search);
    const donorNamesById = new Map(state.donors.map(d => [d.id, normAr(d.name || '')]));
    return allBatches.filter(b => {
      if (manager && b.managerId !== manager) return false;
      const donorName = b.donorId ? (donorNamesById.get(b.donorId) || normAr(b.donorId)) : '';
      const match = !search ||
        normAr(b.description).includes(search) ||
        (b.aidName && normAr(b.aidName).includes(search)) ||
        (b.staff && normAr(b.staff).includes(search)) ||
        (b.date && normAr(b.date).includes(search)) ||
        (b.amount && normAr(b.amount).includes(search)) ||
        (b.notes && normAr(b.notes).includes(search)) ||
        (donorName && donorName.includes(search)) ||
        (searchDigits && (b.recipientPhones || []).some(p => p.replace(/[\s\-_./+()]/g, '').includes(searchDigits))) ||
        Array.from(b.recipientIds).some(id => normAr(id).includes(search) || inRegion(b.managerId, id) || hasPhone(b.managerId, id)) ||
        b.recipientNames.some(n => n && normAr(n).includes(search));
      if (!match) return false;
      if (typeFilter !== 'all' && b.type !== typeFilter) return false;
      if (aidDateRange.from && (!b.date || b.date < aidDateRange.from)) return false;
      if (aidDateRange.to && (!b.date || b.date > aidDateRange.to)) return false;
      return true;
    }).sort((a, b) => (b.date || '').localeCompare(a.date || '') || ((b._order || 0) - (a._order || 0)));
  }

  function syncAidTypeFilterOptions(allBatches = []) {
    const sel = document.getElementById('aidTypeFilter');
    if (!sel) return;
    const prev = sel.value || 'all';
    const seen = new Set();
    const types = [];
    const add = (raw) => {
      const val = String(raw || '').trim();
      if (!val) return;
      const key = normAr(val);
      if (seen.has(key)) return;
      seen.add(key);
      types.push(val);
    };
    (state.customLookups?.aidType || []).forEach(add);
    allBatches.forEach(b => add(b.type));
    const optionsHtml = `<option value="all">كل أنواع المساعدات</option>` +
      types.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    sel.innerHTML = optionsHtml;
    sel.value = types.includes(prev) ? prev : 'all';
  }

  function renderAidView() {
    if (state.currentTab !== 'aid') return;
    const allBatches = getAidBatches();
    syncAidTypeFilterOptions(allBatches);
    const batches = getFilteredAidBatches(allBatches);
    const cards = document.getElementById('aidCardsContainer'), tblWrap = document.getElementById('aidTableWrapper'), tbody = document.getElementById('aidTableBody'), noMsg = document.getElementById('noAidMsg');
    const aidHeaderCount = document.getElementById('aidHeaderCountBadge');
    if (aidHeaderCount) aidHeaderCount.textContent = toEnDigits(String(allBatches.length));
    const { rows: pageList, startIndex: startIdx } = getListPage('aidPaginationBar', batches, renderAidView);
    if (batches.length === 0) { cards.innerHTML = ''; tbody.innerHTML = ''; cards.classList.add('hidden'); tblWrap.classList.add('hidden'); noMsg.classList.remove('hidden'); return; }
    noMsg.classList.add('hidden');

    if (state.aidViewMode === 'table') {
      tblWrap.classList.remove('hidden'); cards.classList.add('hidden');
      cards.replaceChildren();
      tbody.innerHTML = pageList.map((b, idx) => {
        const badge = b.type === 'مادية' ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800';
        const actions = [];
        if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-aid', id: b.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-aid', id: b.id }); }
        return `
          <tr class="hover:bg-slate-50 transition text-xs">
            <td class="p-3.5 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
            <td class="p-3.5 text-slate-500 font-bold num-en whitespace-nowrap">${escapeHtml(b.date)}</td>
            <td class="p-3.5 font-bold text-slate-800">
              <div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="view-aid-card" data-id="${escapeHtml(b.id)}" class="text-sky-800 hover:underline text-right">${escapeHtml(b.aidName || b.description)}</button>${renderAidSourceTag(b.sourceType)}${renderManagerBadge(b.managerId)}</div>
              ${b.aidName && b.description && b.description !== b.aidName ? `<div class="text-[11px] font-normal text-slate-500 mt-0.5">${escapeHtml(b.description)}</div>` : ''}
            </td>
            <td class="p-3.5 text-slate-700">${escapeHtml(b.staff || '-')}</td>
            <td class="p-3.5"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badge}">${escapeHtml(b.type)}</span> <span class="text-slate-600 font-semibold num-en mr-1">${escapeHtml(b.amount || '')}</span></td>
            <td class="p-3.5 text-center"><span class="bg-sky-100 text-sky-900 px-2.5 py-0.5 rounded-full font-bold num-en">${b.recipientIds.size}</span></td>
          </tr>`;
      }).join('');
      updateNeedySelectionUI();
    } else {
      tblWrap.classList.add('hidden'); cards.classList.remove('hidden');
      tbody.replaceChildren();
      cards.innerHTML = pageList.map(b => {
        return `
          <div data-action="view-aid-card" data-id="${escapeHtml(b.id)}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-sky-500 shadow-sm p-3.5 flex flex-col justify-between hover:border-sky-400 transition">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="flex flex-wrap items-center gap-1.5"><h4 class="text-slate-800 text-sm leading-snug">${escapeHtml(b.aidName || b.description)}</h4>${renderManagerBadge(b.managerId)}</div>
                ${b.aidName && b.description && b.description !== b.aidName ? `<p class="text-[11px] text-slate-500 mt-0.5">${escapeHtml(b.description)}</p>` : ''}
              </div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 mt-2">
              <span>القيمة / الكمية <bdi class="num-en">${escapeHtml(b.amount || '—')}</bdi></span>
              <span class="num-en text-slate-500">${b.recipientIds.size} مستفيد · ${escapeHtml(b.date)}</span>
            </div>
          </div>`;
      }).join('');
      updateNeedySelectionUI();
    }
  }

  function sameAidBatch(a, b) {
    return Boolean(a && b) && getAidBatchKey(a) === getAidBatchKey(b);
  }

  function getAidBatchRecipients(a) {
    const matches = state.aidRecords.filter(x => sameAidBatch(x, a));
    const seen = new Set();
    const unique = [];
    matches.forEach(m => {
      const key = normalizeAidRecipientId(m.nationalId);
      if (key && !seen.has(key)) { seen.add(key); unique.push(m); }
    });
    return unique;
  }

  function viewAidCard(id) {
    const a = state.aidRecords.find(x => x.id === id); if (!a) return;
    mountModal('aidViewModal');
    state.viewingAidId = id;
    resetModalActionsMenu('aid');
    const recipients = getAidBatchRecipients(a);

    document.getElementById('aidViewTitle').textContent = toEnDigits(a.aidName || a.description);
    document.getElementById('aidViewStaffDate').textContent = `المسلم: ${a.staff || '-'} | التاريخ: ${toEnDigits(a.date)}`;
    document.getElementById('aidViewCount').textContent = `${recipients.length} مستفيد`;
    document.getElementById('aidViewTypeAmount').textContent = `${a.type}${a.amount ? ` (${toEnDigits(a.amount)})` : ''}`;

    const notesWrap = document.getElementById('aidViewNotesWrap');
    if (a.notes && a.notes.trim()) { notesWrap.classList.remove('hidden'); document.getElementById('aidViewNotes').textContent = toEnDigits(a.notes); }
    else notesWrap.classList.add('hidden');

    const listEl = document.getElementById('aidViewRecipientsList');
    renderPagedMarkup('aidRecipientsPaginationBar', listEl, recipients, (page, startIndex) => `
      <div class="max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table class="w-full text-right text-xs">
          <thead class="bg-sky-50 text-sky-900 font-bold border-b border-sky-100">
            <tr><th class="p-2.5 w-10 text-center">#</th><th class="p-2.5">الاسم الكامل</th><th class="p-2.5 text-center">رقم الهوية</th><th class="p-2.5 text-center">رقم الهاتف</th></tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${page.map((r, idx) => {
              const b = registrantInWorkspace(r.nationalId, r.managerId || 'main');
              const rKey = selfRegPickerKey(r);
              const phone = r.beneficiaryPhone ? toEnDigits(r.beneficiaryPhone) : (b && b.phone ? toEnDigits(b.phone) : '-');
              return `
              <tr class="hover:bg-slate-50">
                <td class="p-2.5 text-center text-slate-500 font-bold num-en">${startIndex + idx + 1}</td>
                <td class="p-2.5 font-bold"><div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="view-profile" data-id="${escapeHtml(rKey)}" class="record-name-link text-right hover:underline cursor-pointer">${escapeHtml(r.beneficiaryName)}</button>${renderAidSourceTag(r.sourceType || 'direct')}${!b ? '<span class="text-[11px] text-rose-600">(محذوف من السجل)</span>' : ''}</div></td>
                <td class="p-2.5 text-center">
                  <button type="button" data-action="view-profile" data-id="${escapeHtml(rKey)}" class="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-lg font-extrabold text-xs num-en cursor-pointer transition">${escapeHtml(r.nationalId)}</button>
                </td>
                <td class="p-2.5 text-center">
                  <span class="inline-block px-2.5 py-1 bg-sky-50 text-sky-900 border border-sky-200 rounded-lg font-extrabold text-xs num-en">${escapeHtml(phone)}</span>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`, id);

    openModal('aidViewModal');
  }

  function openAidModal(preselectedNationalId = null, editAidId = null) {
    if (editAidId && state.role !== 'admin') {
      showToast('عذراً: التعديل مسموح للمشرف ومدير المنطقة فقط', false);
      return;
    }
    mountModal('aidModal');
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
      batchRecipients.forEach(r => {
        const nid = normalizeAidRecipientId(r.nationalId);
        if (nid) state.aidSelectedIds.add(nid);
      });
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
      if (Array.isArray(preselectedNationalId)) preselectedNationalId.forEach(id => {
        const nid = normalizeAidRecipientId(id);
        if (nid) state.aidSelectedIds.add(nid);
      });
      else if (preselectedNationalId) {
        const nid = normalizeAidRecipientId(preselectedNationalId);
        if (nid) state.aidSelectedIds.add(nid);
      }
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

  function saveAid(e) {
    e.preventDefault();
    const uniqueSelectedIds = Array.from(new Set(
      Array.from(state.aidSelectedIds || []).map(normalizeAidRecipientId).filter(Boolean)
    ));
    state.aidSelectedIds = new Set(uniqueSelectedIds);
    if (uniqueSelectedIds.length === 0) { showToast('يرجى اختيار مستفيد واحد على الأقل من زر إدارة واختيار الأسماء', false); return; }
    const editId = (document.getElementById('aidEditId')?.value || 'new').trim() || 'new';
    if (editId !== 'new' && state.role !== 'admin') {
      showToast('عذراً: التعديل مسموح للمشرف ومدير المنطقة فقط', false);
      return;
    }
    const previous = editId !== 'new' && state.role === 'admin' ? state.aidRecords.find(a => a.id === editId) : null;
    if (editId !== 'new' && !previous) {
      showToast('تعذر العثور على دفعة المساعدة المطلوب تعديلها', false);
      return;
    }
    if (previous) {
      const removedCount = getAidBatchRecipients(previous)
        .filter(row => !state.aidSelectedIds.has(normalizeAidRecipientId(row.nationalId))).length;
      const confirmMsg = removedCount > 0
        ? `سيتم تحديث دفعة المساعدة وإزالة ${toEnDigits(String(removedCount))} مستفيد من سجلها (الإجمالي بعد التعديل: ${toEnDigits(String(uniqueSelectedIds.length))} مستفيد). هل تريد المتابعة؟`
        : `هل أنت متأكد من حفظ التعديلات على دفعة المساعدة (${toEnDigits(String(uniqueSelectedIds.length))} مستفيد)؟`;
      openConfirmModal('تأكيد تعديل دفعة المساعدة', confirmMsg, () => saveAidChanges(editId), 'نعم، احفظ', 'success');
      return;
    }
    saveAidChanges(editId);
  }

  function saveAidChanges(editId) {
    if (editId !== 'new' && state.role !== 'admin') {
      showToast('عذراً: التعديل مسموح للمشرف ومدير المنطقة فقط', false);
      return;
    }
    const type = document.getElementById('aidType').value, date = document.getElementById('aidDate').value;
    const description = document.getElementById('aidDescription').value.trim(), amount = toEnDigits(document.getElementById('aidAmount').value.trim());
    const staff = document.getElementById('aidStaff').value.trim(), notes = document.getElementById('aidNotes').value.trim();
    const donorRaw = (document.getElementById('aidDonorId') && document.getElementById('aidDonorId').value.trim()) || '';
    const donorId = state.role === 'admin' ? resolveOrAddDonor(donorRaw) : donorRaw;
    const tplSel = document.getElementById('aidTemplateQuickSelect');
    const aidName = (tplSel && tplSel.value ? tplSel.value.trim() : '');
    const tplObj = aidName ? state.aidTemplates.find(t => normAr(t.name || '') === normAr(aidName)) : null;
    const templateId = tplObj ? tplObj.id : '';

    const selectedList = Array.from(new Set(
      Array.from(state.aidSelectedIds || []).map(normalizeAidRecipientId).filter(Boolean)
    ));
    if (selectedList.length === 0) { showToast('يرجى اختيار مستفيد واحد على الأقل من زر إدارة واختيار الأسماء', false); return; }
    if (state.role !== 'admin') {
      const actor = state.currentUser || { id: 'emp', fullName: 'موظف' };
      const req = {
        id: 'REQ-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        requestType: 'add_to_aid', nationalId: selectedList.join(','), oldData: null,
        newData: { nationalIds: selectedList, type, date, aidName, templateId, description, amount, staff: staff || actor.fullName, donorId, notes },
        submittedById: actor.id, submittedByName: actor.fullName, submittedAt: nowDateTimeEn(),
        status: 'pending', reviewedByName: '', reviewedAt: '', reviewNote: ''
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
    if (editId !== 'new' && !orig) { showToast('تعذر العثور على دفعة المساعدة المطلوب تعديلها', false); return; }
    const managerId = orig ? orig.managerId || 'main' : getActiveManagerId();
    const batchId = orig ? (orig.batchId || createAidBatchId()) : createAidBatchId();
    const fields = { batchId, type, date, aidName, templateId, description, amount, staff, donorId, notes, sourceType: orig?.sourceType || 'direct', managerId };
    const selectedSet = new Set(selectedList);
    const selectedToAdd = new Set(selectedList);
    const keptNationalIds = new Set();
    const savedRows = [];
    if (orig) {
      const oldBatch = new Set(state.aidRecords.filter(row => sameAidBatch(row, orig)));
      state.aidRecords = state.aidRecords.filter(row => {
        if (!oldBatch.has(row)) return true;
        const normNid = normalizeAidRecipientId(row.nationalId);
        if (!selectedSet.has(normNid) || keptNationalIds.has(normNid)) {
          deleteRecordFromCloud('aid_records', 'id', row.id, row.managerId);
          return false;
        }
        keptNationalIds.add(normNid);
        selectedToAdd.delete(normNid);
        const beneficiary = registrantInWorkspace(normNid, managerId);
        Object.assign(row, fields);
        if (beneficiary) {
          row.beneficiaryName = beneficiary.fullName;
          row.beneficiaryPhone = toEnDigits(beneficiary.phone || '');
        }
        savedRows.push(row);
        return true;
      });
    }
    if (orig || editId === 'new') {
      const nowTs = Date.now();
      const emittedIds = new Set(keptNationalIds);
      Array.from(selectedToAdd).forEach((nid, i) => {
        const normNid = normalizeAidRecipientId(nid);
        if (!normNid || emittedIds.has(normNid)) return;
        const b = registrantInWorkspace(normNid, managerId);
        if (!b || b.beneficiaryStatus === 'archived') return;
        const bNid = normalizeAidRecipientId(b.nationalId);
        if (!bNid || emittedIds.has(bNid)) return;
        emittedIds.add(bNid);
        const row = { ...fields, id: `AID-${nowTs}-${i}-${Math.random().toString(36).slice(2, 5)}`, nationalId: b.nationalId, beneficiaryName: b.fullName, beneficiaryPhone: toEnDigits(b.phone || '') };
        state.aidRecords.push(row);
        savedRows.push(row);
      });
      showToast(orig ? `تم تحديث المساعدة (${savedRows.length} مستفيد)` : `تم تسجيل المساعدة لـ ${savedRows.length} مستفيد بنجاح`);
    }
    recordAuditLog(editId === 'new' ? 'إضافة' : 'تعديل', 'المساعدات', description, `${editId === 'new' ? 'تسجيل' : 'تعديل'} مساعدة (${description}) لـ ${savedRows.length} مستفيد`);
    savedRows.forEach(row => syncRecordToCloud('aid_records', row, 'id'));
    ensureAidInAddons(aidName, type, date, amount, notes);
    clearPersonSelections();
    persistAll(); closeModal('aidModal'); renderAidView(); renderDonorsView(); renderDashboard(); shared.runAdvancedReport();
  }

  function requestDeleteAid(id) {
    if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح للمشرف ومدير المنطقة فقط', false); return; }
    const a = state.aidRecords.find(x => x.id === id);
    if (!a) return;
    const count = getAidBatchRecipients(a).length;
    const titleLabel = a.aidName || a.description || 'المساعدة';
    openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف دفعة المساعدة "${titleLabel}" وجميع سجلاتها (${toEnDigits(String(count))} مستفيد)؟`, () => {
      if (state.role !== 'admin') return;
      const toDelete = state.aidRecords.filter(x => sameAidBatch(x, a));
      toDelete.forEach(r => deleteRecordFromCloud('aid_records', 'id', r.id, r.managerId));
      state.aidRecords = state.aidRecords.filter(x => !sameAidBatch(x, a));
      recordAuditLog('حذف', 'المساعدات', a.id, `حذف سجل المساعدة: ${titleLabel} (التاريخ: ${toEnDigits(a.date)}، عدد المستفيدين: ${toEnDigits(String(count))})`);
      closeModal('aidViewModal');
      persistAll(); showToast('تم حذف دفعة المساعدة بنجاح'); renderAidView(); renderDonorsView(); renderDashboard(); shared.runAdvancedReport();
    });
  }

  // Training and workshops
  function setWorkshopViewMode(mode, render = true) {
    state.workshopViewMode = mode;
    const cardsBtn = document.getElementById('wsViewCardsBtn'), tableBtn = document.getElementById('wsViewTableBtn');
    if (mode === 'table') { tableBtn.className = 'app-btn-sm btn-active-amber'; cardsBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
    else { cardsBtn.className = 'app-btn-sm btn-active-amber'; tableBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
    if (render) renderWorkshops();
  }

  function matchingBeneficiaryNames(search) {
    const matches = new Set();
    if (search) for (const person of state.beneficiaries) {
      if (normAr(person.fullName || '').includes(search)) matches.add(selfRegPickerKey(person));
    }
    return (managerId, nationalId) => matches.has(selfRegPickerKey({managerId, nationalId}));
  }

  let wsDateRange = { from: '', to: '', preset: 'all' };

  function updateWsDateFilterLabel() {
    const labelEl = document.getElementById('wsDateFilterLabel');
    if (!labelEl) return;
    if (wsDateRange.preset === 'today') labelEl.textContent = 'اليوم';
    else if (wsDateRange.preset === 'week') labelEl.textContent = 'هذا الأسبوع';
    else if (wsDateRange.preset === 'month') labelEl.textContent = 'هذا الشهر';
    else if (wsDateRange.from && wsDateRange.to) labelEl.textContent = `${wsDateRange.from} → ${wsDateRange.to}`;
    else if (wsDateRange.from) labelEl.textContent = `من ${wsDateRange.from}`;
    else if (wsDateRange.to) labelEl.textContent = `إلى ${wsDateRange.to}`;
    else labelEl.textContent = 'فلتر التاريخ';
  }

  function closeWsDatePopover() {
    const pop = document.getElementById('wsDateFilterPopover');
    const btn = document.getElementById('wsDateFilterBtn');
    if (pop) pop.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function getFilteredWorkshops() {
    const search = normAr(document.getElementById('wsSearchInput').value || '');
    const searchDigits = toEnDigits(search).replace(/[\s\-_./+()]/g, '');
    const manager = getManagerFilterValue('workshopsUserFilter');
    const inRegion = matchingResidents(search);
    const hasPhone = matchingBeneficiaryPhones(search);
    const hasName = matchingBeneficiaryNames(search);
    const donorNamesById = new Map(state.donors.map(d => [d.id, normAr(d.name || '')]));
    return state.workshops.filter(w => {
      if (manager && String(w.managerId || 'main') !== manager) return false;
      if (wsDateRange.from && (!w.date || w.date < wsDateRange.from)) return false;
      if (wsDateRange.to && (!w.date || w.date > wsDateRange.to)) return false;
      const donorName = w.donorId ? (donorNamesById.get(w.donorId) || normAr(w.donorId)) : '';
      const savedNamesMatch = Boolean(search) && (
        (w.attendeeNames && Object.values(w.attendeeNames).some(n => n && normAr(n).includes(search))) ||
        (Array.isArray(w.attendees) && w.attendees.some(a => a && a.fullName && normAr(a.fullName).includes(search)))
      );
      const savedPhonesMatch = Boolean(searchDigits) && (
        (w.attendeePhones && Object.values(w.attendeePhones).some(p => p && toEnDigits(p).replace(/[\s\-_./+()]/g, '').includes(searchDigits))) ||
        (Array.isArray(w.attendees) && w.attendees.some(a => a && a.phone && toEnDigits(a.phone).replace(/[\s\-_./+()]/g, '').includes(searchDigits)))
      );
      return !search ||
        (w.title && normAr(w.title).includes(search)) ||
        (w.trainer && normAr(w.trainer).includes(search)) ||
        (w.location && normAr(w.location).includes(search)) ||
        (w.date && normAr(w.date).includes(search)) ||
        (donorName && donorName.includes(search)) ||
        savedNamesMatch ||
        savedPhonesMatch ||
        (Array.isArray(w.attendeeIds) && w.attendeeIds.some(id =>
          normAr(id).includes(search) || inRegion(w.managerId, id) || hasName(w.managerId, id) || hasPhone(w.managerId, id)
        ));
    }).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }

  function renderWorkshops() {
    if (state.currentTab !== 'workshops') return;
    const filtered = getFilteredWorkshops();
    const wsHeaderCount = document.getElementById('wsHeaderCountBadge');
    if (wsHeaderCount) wsHeaderCount.textContent = toEnDigits(String(state.workshops.length));
    const grid = document.getElementById('workshopsGrid'), tableWrapper = document.getElementById('workshopsTableWrapper'), tbody = document.getElementById('workshopsTableBody'), noMsg = document.getElementById('noWorkshopsMsg');
    const { rows: pageList, startIndex: startIdx } = getListPage('workshopPaginationBar', filtered, renderWorkshops);
    if (filtered.length === 0) { grid.innerHTML = ''; tbody.innerHTML = ''; grid.classList.add('hidden'); tableWrapper.classList.add('hidden'); noMsg.classList.remove('hidden'); return; }
    noMsg.classList.add('hidden');

    if (state.workshopViewMode === 'table') {
      grid.classList.add('hidden'); tableWrapper.classList.remove('hidden');
      grid.replaceChildren();
      tbody.innerHTML = pageList.map((w, idx) => {
        const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : w.attendeeCount;
        const actions = [];
        if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-ws', id: w.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-ws', id: w.id }); }
        return `
          <tr class="hover:bg-slate-50 transition text-xs">
            <td class="p-3.5 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
            <td class="p-3.5 text-slate-500 font-bold num-en whitespace-nowrap">${escapeHtml(w.date)}</td>
            <td class="p-3.5 font-bold text-slate-800"><div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="view-ws" data-id="${escapeHtml(w.id)}" class="text-amber-800 hover:underline text-right">${escapeHtml(w.title)}</button>${renderManagerBadge(w.managerId)}</div></td>
            <td class="p-3.5 text-slate-700">${escapeHtml(w.trainer)}</td>
            <td class="p-3.5 text-slate-500">${escapeHtml(w.location || 'قاعة الجمعية')}</td>
            <td class="p-3.5 text-center"><span class="bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full font-bold num-en">${count}</span></td>
          </tr>`;
      }).join('');
    } else {
      tableWrapper.classList.add('hidden'); grid.classList.remove('hidden');
      tbody.replaceChildren();
      grid.innerHTML = pageList.map(w => {
        const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : w.attendeeCount;
        return `
          <div data-action="view-ws" data-id="${escapeHtml(w.id)}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-amber-500 shadow-sm p-4 flex flex-col justify-between hover:border-amber-400 transition">
            <div class="flex items-start justify-between gap-3">
              <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                <h4 class="font-bold text-slate-800 text-sm leading-snug">${escapeHtml(w.title)}</h4>
                ${renderManagerBadge(w.managerId)}
              </div>
              <div class="flex items-center gap-2 shrink-0 whitespace-nowrap">
                <span class="bg-amber-100 text-amber-900 text-[10px] font-black px-2.5 py-0.5 rounded-full num-en">${count} مشارك</span>
                <span class="text-xs font-semibold text-slate-500 num-en">${escapeHtml(w.date)}</span>
              </div>
            </div>
            <div class="record-meta">
              <span>المدرب <b>${escapeHtml(w.trainer || '—')}</b></span>
              <span>المكان <b>${escapeHtml(w.location || 'قاعة الجمعية')}</b></span>
            </div>
          </div>`;
      }).join('');
    }
  }

  function openWorkshopModal(editId = null) {
    if (editId && state.role !== 'admin') {
      showToast('عذراً: التعديل مسموح للمشرف ومدير المنطقة فقط', false);
      return;
    }
    mountModal('workshopModal');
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
      const wsDnr = w.donorId ? state.donors.find(x => x.id === w.donorId) : null;
      document.getElementById('wsDonorId').value = wsDnr ? wsDnr.name : (w.donorId || '');
      document.getElementById('wsTitle').value = w.title; document.getElementById('wsTrainer').value = w.trainer;
      document.getElementById('wsDate').value = w.date; document.getElementById('wsLocation').value = w.location || '';
      state.wsSelectedIds = new Set((w.attendeeIds || []).map(normalizeAidRecipientId).filter(Boolean));
    }
    document.getElementById('wsAttendeeCount').value = state.wsSelectedIds.size;
    document.getElementById('wsSelectedCountText').textContent = String(state.wsSelectedIds.size);
    syncAddonsQuickInputs();
    openModal('workshopModal');
  }

  function saveWorkshop(e) {
    e.preventDefault();
    const uniqueAttendeeIds = Array.from(new Set(
      Array.from(state.wsSelectedIds || []).map(normalizeAidRecipientId).filter(Boolean)
    ));
    state.wsSelectedIds = new Set(uniqueAttendeeIds);
    const editId = (document.getElementById('wsEditId')?.value || 'new').trim() || 'new';
    if (editId !== 'new' && state.role !== 'admin') {
      showToast('عذراً: التعديل مسموح للمشرف ومدير المنطقة فقط', false);
      return;
    }
    const workshop = editId !== 'new' && state.role === 'admin' ? state.workshops.find(w => w.id === editId) : null;
    if (editId !== 'new' && !workshop) {
      showToast('تعذر العثور على برنامج التدريب المطلوب تعديله', false);
      return;
    }
    if (workshop) {
      const removedCount = (workshop.attendeeIds || [])
        .map(normalizeAidRecipientId)
        .filter(id => id && !state.wsSelectedIds.has(id)).length;
      const confirmMsg = removedCount > 0
        ? `سيتم تحديث برنامج التدريب وإزالة ${toEnDigits(String(removedCount))} من المشاركين (الإجمالي بعد التعديل: ${toEnDigits(String(uniqueAttendeeIds.length))} مشارك). هل تريد المتابعة؟`
        : `هل أنت متأكد من حفظ التعديلات على برنامج التدريب (${toEnDigits(String(uniqueAttendeeIds.length))} مشارك)؟`;
      openConfirmModal('تأكيد تعديل برنامج التدريب', confirmMsg, () => saveWorkshopChanges(editId), 'نعم، احفظ', 'success');
      return;
    }
    saveWorkshopChanges(editId);
  }

  function saveWorkshopChanges(editId) {
    if (editId !== 'new' && state.role !== 'admin') {
      showToast('عذراً: التعديل مسموح للمشرف ومدير المنطقة فقط', false);
      return;
    }
    const title = document.getElementById('wsTitle').value.trim(), trainer = document.getElementById('wsTrainer').value.trim();
    const date = document.getElementById('wsDate').value, location = document.getElementById('wsLocation').value.trim() || 'قاعة الجمعية';
    const donorRaw = (document.getElementById('wsDonorId') && document.getElementById('wsDonorId').value.trim()) || '';
    const donorId = state.role === 'admin' ? resolveOrAddDonor(donorRaw) : '';
    const existingWs = editId !== 'new' ? state.workshops.find(w => w.id === editId) : null;
    const wsManagerId = existingWs?.managerId || getActiveManagerId();
    const existingAttendeeSet = new Set((existingWs?.attendeeIds || []).map(normalizeAidRecipientId).filter(Boolean));
    const rawAttendeeIds = Array.from(new Set(Array.from(state.wsSelectedIds || []).map(normalizeAidRecipientId).filter(Boolean)));
    const attendeeIds = rawAttendeeIds.filter(nid => {
      const b = registrantInWorkspace(nid, wsManagerId);
      return (b && b.beneficiaryStatus === 'active') || existingAttendeeSet.has(nid);
    });
    const skippedUnregistered = rawAttendeeIds.length - attendeeIds.length;
    state.wsSelectedIds = new Set(attendeeIds);
    const attendeeCount = attendeeIds.length;
    if (state.role !== 'admin') {
      const actor = state.currentUser || { id: 'emp', fullName: 'موظف' };
      const req = {
        id: 'REQ-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        requestType: 'add_to_training', nationalId: attendeeIds.join(','), oldData: null,
        newData: { nationalIds: attendeeIds, existingWorkshopId: '', title, trainer, date, location, donorRaw: (document.getElementById('wsDonorId')?.value || '').trim() },
        submittedById: actor.id, submittedByName: actor.fullName, submittedAt: nowDateTimeEn(),
        status: 'pending', reviewedByName: '', reviewedAt: '', reviewNote: ''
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
    attendeeIds.forEach(nid => {
      const b = registrantInWorkspace(nid, wsManagerId);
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
      showToast(`تمت إضافة التدريب بنجاح (${attendeeCount} مشارك)${skippedUnregistered > 0 ? ` · تم استبعاد ${skippedUnregistered} غير مسجل` : ''}`);
    } else {
      const idx = state.workshops.findIndex(w => w.id === editId);
      if (idx !== -1) {
        const prev = state.workshops[idx];
        savedWs = { ...prev, title, trainer, date, location, donorId, attendeeCount, attendeeIds, attendees, attendeeNames: { ...(prev.attendeeNames || {}), ...attendeeNames }, attendeePhones: { ...(prev.attendeePhones || {}), ...attendeePhones } };
        state.workshops[idx] = savedWs;
        showToast(`تم تعديل التدريب (${attendeeCount} مشارك)${skippedUnregistered > 0 ? ` · تم استبعاد ${skippedUnregistered} غير مسجل` : ''}`);
      }
    }
    if (state.role === 'admin' && savedWs) {
      syncRecordToCloud('workshops', { managerId: savedWs.managerId, id: savedWs.id, title: savedWs.title, trainer: savedWs.trainer, date: savedWs.date, location: savedWs.location, donor_id: savedWs.donorId, attendee_count: savedWs.attendeeCount, attendee_ids: savedWs.attendeeIds, attendance_img: savedWs.attendanceImg, photo_img: savedWs.photoImg, photos: savedWs.photos }, 'id');
      recordAuditLog(editId === 'new' ? 'إضافة' : 'تعديل', 'التدريب', savedWs.id, `${editId === 'new' ? 'إضافة' : 'تعديل'} تدريب: ${title}`);
    }
    ensureWorkshopInAddons(trainer, location, title);
    persistAll(); closeModal('workshopModal'); renderWorkshops(); renderDonorsView(); renderDashboard(); shared.runAdvancedReport();
  }

  function requestDeleteWorkshop(id) {
    if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح للمشرف ومدير المنطقة فقط', false); return; }
    const w = state.workshops.find(x => x.id === id);
    if (!w) return;
    openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف التدريب "${w.title || id}"؟`, () => {
      if (state.role !== 'admin') return;
      state.workshops = state.workshops.filter(x => x.id !== id);
      deleteRecordFromCloud('workshops', 'id', id, w.managerId);
      recordAuditLog('حذف', 'التدريب', id, `حذف التدريب: ${w.title || id} (رقم: ${toEnDigits(id)})`);
      closeModal('workshopViewModal');
      persistAll(); showToast('تم حذف التدريب'); renderWorkshops(); renderDonorsView(); renderDashboard(); shared.runAdvancedReport();
    });
  }

  function viewWorkshopDetails(id) {
    const w = state.workshops.find(x => x.id === id); if (!w) return;
    mountModal('workshopViewModal');
    state.viewingWorkshopId = id;
    resetModalActionsMenu('ws');
    const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : w.attendeeCount;
    document.getElementById('wsViewTitle').textContent = w.title;
    document.getElementById('wsViewDateTrainer').textContent = `المدرب: ${w.trainer} | التاريخ: ${toEnDigits(w.date)}`;
    document.getElementById('wsViewCount').textContent = `${count} مشارك`;
    document.getElementById('wsViewLoc').textContent = w.location || 'قاعة التدريب';

    const listEl = document.getElementById('wsViewAttendeesList');
    renderPagedMarkup('workshopAttendeesPaginationBar', listEl, w.attendeeIds || [], (page, startIndex) => !page.length ?
      '<div class="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-400 text-xs text-center">لا توجد أسماء مرفقة لهذا التدريب.</div>' : `
        <div class="max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table class="w-full text-right text-xs">
            <thead class="bg-amber-50 text-amber-900 font-bold border-b border-amber-100"><tr><th class="p-2.5 w-10 text-center">#</th><th class="p-2.5">الاسم الكامل</th><th class="p-2.5 text-center">رقم الهوية</th><th class="p-2.5 text-center">رقم الهاتف</th></tr></thead>
            <tbody class="divide-y divide-slate-100">
              ${page.map((attId, idx) => {
                const b = registrantInWorkspace(attId, w.managerId || 'main');
                const attSnap = Array.isArray(w.attendees) ? w.attendees.find(a => a.nationalId === attId) : null;
                const savedPhone = (attSnap && attSnap.phone) || (w.attendeePhones && w.attendeePhones[attId]) || '';
                const phone = savedPhone ? toEnDigits(savedPhone) : (b && b.phone ? toEnDigits(b.phone) : '-');
                const attKey = selfRegPickerKey({ nationalId: attId, managerId: w.managerId });
                const savedName = (attSnap && attSnap.fullName) || (w.attendeeNames && w.attendeeNames[attId]) || '';
                const nameText = b ? b.fullName : (savedName || `مستفيد (${attId})`);
                const deletedTag = b ? '' : ' <span class="text-[11px] text-rose-600">(محذوف من السجل)</span>';
                return `<tr class="hover:bg-slate-50"><td class="p-2.5 text-center text-slate-500 font-bold num-en">${startIndex + idx + 1}</td><td class="p-2.5 font-bold"><button type="button" data-action="view-profile" data-id="${escapeHtml(attKey)}" class="record-name-link text-right hover:underline cursor-pointer">${escapeHtml(nameText)}</button>${deletedTag}</td><td class="p-2.5 text-center"><button type="button" data-action="view-profile" data-id="${escapeHtml(attKey)}" class="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg font-extrabold text-xs num-en cursor-pointer transition">${escapeHtml(attId)}</button></td><td class="p-2.5 text-center"><span class="inline-block px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg font-extrabold text-xs num-en">${escapeHtml(phone)}</span></td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`, id);

    openModal('workshopViewModal');
  }

  // Names picker
  function openNamesPicker(target) {
    mountModal('namesPickerModal');
    state.pickerTarget = target;
    if (target === 'workshop') state.pickerTempSet = new Set(state.wsSelectedIds);
    else if (target === 'aid') state.pickerTempSet = new Set(state.aidSelectedIds);
    else state.pickerTempSet = new Set();
    state.pickerInitialSelected = new Set(state.pickerTempSet);

    const card = document.getElementById('namesPickerCard');
    card.classList.remove('border-t-amber-600', 'border-t-sky-600', 'border-t-rose-600');
    card.classList.add(target === 'workshop' ? 'border-t-amber-600' : target === 'aid' ? 'border-t-sky-600' : 'border-t-rose-600');
    document.getElementById('pickerModalTitle').textContent =
      target === 'workshop' ? 'التدريب' :
      target === 'aid' ? 'المساعدات' :
      'الحالات';
    document.getElementById('pickerSearchInput').value = '';
    excludedIds.clear();
    renderPickerTable();
    openModal('namesPickerModal');
  }

  const matcher = window.__tamkeenModules.pickerMatching(shared);
  const excludedIds = new Set();
  let visibleChoices = [];
  let currentPageChoices = [];
  let visibleExactChoices = [];

  function selectRecipient(id, checked) {
    const normId = normalizeAidRecipientId(id);
    if (!normId) return false;
    if (checked) {
      if (state.pickerTempSet.has(normId)) return false;
      excludedIds.delete(normId);
      state.pickerTempSet.add(normId);
      return true;
    } else {
      excludedIds.add(normId);
      state.pickerTempSet.delete(normId);
      return true;
    }
  }

  function pickerWorkspace() {
    if (state.pickerTarget === 'aid') {
      const editId = document.getElementById('aidEditId')?.value;
      return state.aidRecords.find(row => row.id === editId)?.managerId || getActiveManagerId();
    }
    if (state.pickerTarget === 'workshop') {
      const editId = document.getElementById('wsEditId')?.value;
      return state.workshops.find(row => row.id === editId)?.managerId || getActiveManagerId();
    }
    return getActiveManagerId();
  }

  function pickerPool() {
    const manager = pickerWorkspace();
    const cases = new Set(state.pickerTarget === 'needy' ? state.needyFamilies
      .filter(n => (n.managerId || 'main') === manager)
      .map(n => normalizeAidRecipientId(n.nationalId)).filter(Boolean) : []);
    return state.beneficiaries.filter(b => {
      if (!b || b.beneficiaryStatus === 'archived') return false;
      if ((b.managerId || 'main') !== manager) return false;
      const nid = normalizeAidRecipientId(b.nationalId);
      return Boolean(nid) && !cases.has(nid);
    });
  }

  function pickerResults(text, batch) {
    const pool = pickerPool();
    const rows = new Map();
    const summary = document.getElementById('pickerBatchSummary');
    const alerts = document.getElementById('pickerAlerts');
    const bannerEl = document.getElementById('pickerMatchAlertBanner');
    summary.replaceChildren();
    if (alerts) alerts.replaceChildren();
    if (bannerEl) bannerEl.classList.add('hidden');
    if (batch) {
      const entries = matcher.parse(text);
      const results = matcher.match(entries, pool, 3);
      // Keep ordinary partial searches usable when Enter is pressed or a single fragment is pasted.
      if (entries.length === 1 && !results[0].matches.length && !/[\n\t|،,؛;]/.test(text)) {
        for (const person of pool) {
          if (matcher.search(person,text)) rows.set(person.nationalId,{person, score:0});
        }
      }
      const counts = { exact:0, review:0, incomplete:0, none:0 };
      const alertItems = [];
      const seenBatchExactIds = new Set();
      for (const result of results) {
        counts[result.type]++;
        const exact = result.type === 'exact';
        if (result.type === 'none' || result.type === 'incomplete') {
          alertItems.push({
            text: result.raw,
            reason: result.type === 'none' ? 'unmatched' : 'incomplete',
            hasFuzzy: result.matches.length > 0
          });
        }
        for (const match of result.matches) {
          const id = normalizeAidRecipientId(match.person.nationalId);
          if (exact) {
            if (seenBatchExactIds.has(id)) {
              alertItems.push({
                text: `${match.person.fullName} (${id})`,
                reason: 'duplicate',
                hasFuzzy: false
              });
            } else {
              seenBatchExactIds.add(id);
              if (!excludedIds.has(id)) state.pickerTempSet.add(id);
            }
          }
          const previous = rows.get(id);
          const hints = previous?.hints || [];
          hints.push(escapeHtml(result.raw) + ' · ' + match.reason + ' (' + Math.round(match.score*100) + '%)');
          rows.set(id, { person:match.person, exact:exact || previous?.exact,
            score:Math.max(match.score, previous?.score || 0), hints });
        }
      }
      const summaryPills = [];
      summaryPills.push(`<span class="picker-badge-exact">تطابق تام: <span class="num-en mr-1">${counts.exact}</span></span>`);
      if (counts.review > 0) summaryPills.push(`<span class="picker-badge-fuzzy">مشابه: <span class="num-en mr-1">${counts.review}</span></span>`);
      summary.innerHTML = summaryPills.join(' ');
      if (bannerEl && alertItems.length) {
        const unmatchedCount = alertItems.filter(a => a.reason === 'unmatched').length;
        const incompleteCount = alertItems.filter(a => a.reason === 'incomplete').length;
        const duplicateCount = alertItems.filter(a => a.reason === 'duplicate').length;
        const titleEl = document.getElementById('pickerMatchAlertTitle');
        const countsEl = document.getElementById('pickerMatchAlertCounts');
        const listEl = document.getElementById('pickerMatchAlertList');
        if (titleEl) {
          titleEl.innerHTML = alertItems.length === 1
            ? 'تنبيه قبل الاعتماد: يوجد إدخال واحد يحتاج مراجعة'
            : `تنبيه قبل الاعتماد: يوجد <span class="num-en">${alertItems.length}</span> إدخالات تحتاج مراجعة`;
        }
        if (countsEl) {
          const parts = [];
          if (unmatchedCount > 0) parts.push(`<span class="picker-alert-chip picker-alert-chip-unmatched">غير مطابق: <span class="num-en">${unmatchedCount}</span></span>`);
          if (incompleteCount > 0) parts.push(`<span class="picker-alert-chip picker-alert-chip-incomplete">ناقص: <span class="num-en">${incompleteCount}</span></span>`);
          if (duplicateCount > 0) parts.push(`<span class="picker-alert-chip picker-alert-chip-duplicate">مكرر: <span class="num-en">${duplicateCount}</span></span>`);
          countsEl.innerHTML = parts.join('');
        }
        if (listEl) {
          listEl.innerHTML = alertItems.map(item => {
            const cls = item.reason === 'incomplete' ? 'picker-alert-chip-incomplete'
              : item.reason === 'duplicate' ? 'picker-alert-chip-duplicate' : 'picker-alert-chip-unmatched';
            const tag = item.reason === 'incomplete'
              ? (item.hasFuzzy ? 'ناقص · راجع المشابه' : 'ناقص')
              : item.reason === 'duplicate' ? 'مكرر · تم منع التكرار' : 'غير مطابق';
            return `<span class="picker-alert-chip ${cls}" title="${escapeHtml(item.text)}"><span>${escapeHtml(item.text)}</span><span class="picker-alert-tag">· ${tag}</span></span>`;
          }).join('');
        }
        bannerEl.classList.remove('hidden');
      }
    } else {
      for (const person of pool) {
        if (!text || matcher.search(person,text)) rows.set(person.nationalId,{person});
      }
    }
    const selected = item => Number(state.pickerTempSet.has(normalizeAidRecipientId(item.person.nationalId)));
    return [...rows.values()].sort((a,b) => Number(!!b.exact)-Number(!!a.exact) ||
      selected(b)-selected(a) || ((b.score || 0)-(a.score || 0)) ||
      String(a.person.fullName || '').localeCompare(String(b.person.fullName || ''),'ar'));
  }

  function updatePickerCountBadges() {
    const cnt = String(state.pickerTempSet.size);
    document.getElementById('pickerSelectedBadge').textContent = cnt;
    document.getElementById('pickerConfirmCount').textContent = cnt;
  }

  let batchMode = false;
  let lastPickerBatchKey = '';
  function renderPickerTable() {
    const input = document.getElementById('pickerSearchInput');
    const text = input.value.trim();
    if (!text) {
      batchMode = false;
      lastPickerBatchKey = '';
      excludedIds.clear();
    } else if (/[\n\t|،,؛;]/.test(input.value)) {
      batchMode = true;
    }
    if (batchMode && text !== lastPickerBatchKey) {
      lastPickerBatchKey = text;
    }
    input.style.height = 'auto';
    input.style.height = Math.min(120, Math.max(42,input.scrollHeight+2)) + 'px';
    document.getElementById('pickerClearSearchBtn').classList.toggle('hidden', !text);
    const list = pickerResults(text, batchMode);
    visibleChoices = list.map(item => normalizeAidRecipientId(item.person.nationalId)).filter(Boolean);
    visibleExactChoices = batchMode ? list.filter(item => item.exact).map(item => normalizeAidRecipientId(item.person.nationalId)).filter(Boolean) : [];
    const { rows: pageList } = getListPage('pickerPaginationBar', list, renderPickerTable, state.pickerTarget + batchMode);
    currentPageChoices = pageList.map(item => normalizeAidRecipientId(item.person.nationalId)).filter(Boolean);
    const all = document.getElementById('pickerSelectAllBtn');
    all.textContent = `تحديد ${toEnDigits(String(currentPageChoices.length))}`;
    all.disabled = !currentPageChoices.length;
    const everyBtn = document.getElementById('pickerSelectEveryBtn');
    if (everyBtn) everyBtn.disabled = !visibleChoices.length;
    const exactTotal = batchMode ? list.filter(item => item.exact).length : 0;
    const fuzzyTotal = batchMode ? list.length - exactTotal : 0;
    const tbody = document.getElementById('pickerTableBody');
    let lastGroup;
    let emptyMsg = 'لا توجد أسماء مطابقة.';
    if (!pageList.length && !text) {
      const manager = pickerWorkspace();
      const archivedCnt = state.beneficiaries.filter(b => b && b.beneficiaryStatus === 'archived' && (b.managerId || 'main') === manager).length;
      const otherMgrCnt = state.beneficiaries.filter(b => b && b.beneficiaryStatus !== 'archived' && (b.managerId || 'main') !== manager).length;
      if (archivedCnt > 0) {
        emptyMsg = `لا يوجد أسماء في قائمة مستفيدي المخيم ضمن هذه المساحة (يوجد <span class="num-en font-bold">${archivedCnt}</span> مسجل بتصنيف «خارجي» — اضغط «إدخال للمخيم» من شاشة المسجلين ليظهروا هنا).`;
      } else if (otherMgrCnt > 0) {
        emptyMsg = `لا يوجد مسجلون تابعون لمساحة العمل الحالية (يوجد <span class="num-en font-bold">${otherMgrCnt}</span> مسجل في مناطق أخرى).`;
      } else if (state.beneficiaries.length === 0) {
        emptyMsg = 'كشف المسجلين فارغ حالياً — أضف المستفيدين من شاشة «المسجلين» أولاً.';
      }
    }
    tbody.innerHTML = !pageList.length ? `<tr><td colspan="5" class="p-4 text-center text-slate-500">${emptyMsg}</td></tr>` :
      pageList.map(({person:b, exact, score, hints}) => {
        const groupKey = exact ? 'exact' : 'fuzzy';
        const groupLabel = exact
          ? `تطابق تام — تم التحديد تلقائياً (<span class="num-en">${exactTotal}</span>)`
          : `تطابق مشابه — للمراجعة اليدوية (<span class="num-en">${fuzzyTotal}</span>)`;
        const heading = batchMode && groupKey !== lastGroup
          ? `<tr class="picker-group-row ${exact ? 'picker-group-exact' : 'picker-group-fuzzy'}"><td colspan="5">${groupLabel}</td></tr>`
          : '';
        lastGroup = groupKey;
        const normNid = normalizeAidRecipientId(b.nationalId);
        const checked = state.pickerTempSet.has(normNid) ? 'checked' : '';
        const matchRowCls = batchMode ? (exact ? 'picker-row-exact' : 'picker-row-fuzzy') : '';
        let badgeHtml = '';
        if (batchMode && exact) {
          badgeHtml = '<span class="picker-badge-exact shrink-0">تطابق تام</span>';
        } else if (batchMode && score > 0) {
          const pct = Math.min(99, Math.round(score * 100));
          badgeHtml = `<span class="picker-badge-fuzzy shrink-0">تشابه <span class="num-en mr-0.5">${pct}%</span></span>`;
        }
        return heading + `
          <tr data-picker-row="${escapeHtml(b.nationalId)}" class="hover:bg-slate-50 cursor-pointer select-none ${matchRowCls} ${checked ? 'bg-emerald-50/40' : ''}">
            <td class="p-2.5 text-center"><input type="checkbox" data-picker-id="${escapeHtml(b.nationalId)}" ${checked} class="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"></td>
            <td class="p-2.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-bold record-name">${escapeHtml(b.fullName)}</span>
                ${badgeHtml}
              </div>
              ${hints ? '<div class="picker-match-hint">' + hints.join('<br>') + '</div>' : ''}
            </td>
            <td class="p-2.5 text-center"><span class="font-extrabold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200 num-en">${escapeHtml(b.nationalId)}</span></td>
            <td class="p-2.5 text-center text-slate-600 num-en">${escapeHtml(b.phone || '-')}</td>
            <td class="p-2.5 text-center text-slate-700 font-bold num-en">${escapeHtml(readFamilyCount(b) ?? '-')}</td>
          </tr>`;
      }).join('');
    updatePickerCountBadges();
  }

  // Needy cases
  function difficultyBadge(level) {
    const tone = level === 'شديدة الصعوبة' ? 'high' : level === 'متوسطة الصعوبة' ? 'medium' :
      level === 'بسيطة / متابعة' ? 'low' : 'other';
    return `<span class="difficulty-badge" data-tone="${tone}">${escapeHtml(level || 'غير محدد')}</span>`;
  }

  let visibleNeedyIds = [];

  function activeNeedyIds() {
    const manager = getActiveManagerId();
    const active = new Set(state.beneficiaries.filter(b => b.beneficiaryStatus === 'active' &&
      (b.managerId || 'main') === manager).map(b => b.nationalId));
    return state.needyFamilies.filter(n => (n.managerId || 'main') === manager && active.has(n.nationalId)).map(n => n.nationalId);
  }

  function updateNeedySelectionUI() {
    const bar = document.getElementById('needySelectionBar');
    const cntEl = document.getElementById('needySelectedCount');
    const cnt = state.selectedNeedyIds.size;
    if (cntEl) cntEl.textContent = toEnDigits(String(cnt));
    if (bar) bar.classList.toggle('hidden', cnt === 0);
    const headerCb = document.getElementById('needySelectAllHeader');
    if (headerCb) {
      const targetIds = state.currentTab === 'needy' ? visibleNeedyIds : activeNeedyIds();
      headerCb.checked = targetIds.length > 0 && targetIds.every(id => state.selectedNeedyIds.has(id));
    }
  }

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
    const searchDigits = toEnDigits(search).replace(/[\s\-_./+()]/g, '');
    const diffFilter = document.getElementById('needyDifficultyFilter').value;
    const manager = getManagerFilterValue('needyUserFilter');

    const beneficiaries = new Map(state.beneficiaries.filter(b => b.beneficiaryStatus === 'active').map(row => [selfRegPickerKey(row), row]));
    const cases = state.needyFamilies
      .map(n => {
        const b = beneficiaries.get(selfRegPickerKey(n));
        return b ? { ...n, b } : null;
      })
      .filter(Boolean);
    const scoped = cases.filter(n => !manager || String(n.managerId || 'main') === manager);
    const region = shared.syncRegions('needyRegionFilter', scoped.map(item => item.b));
    const items = scoped.filter(item => {
        const b = item.b;
        if (region && shared.regionKey(b) !== region) return false;
        const phones = [b.phone, b.altPhone, b.whatsapp, b.citizenFamily?.altPhone, b.citizenFamily?.whatsapp];
        const matchSearch = !search ||
          normAr(b.nationalId).includes(search) ||
          normAr(b.fullName).includes(search) ||
          (b.phone && normAr(b.phone).includes(search)) ||
          (searchDigits && phones.some(p => p && toEnDigits(p).replace(/[\s\-_./+()]/g, '').includes(searchDigits))) ||
          normAr(shared.residentialRegion(b)).includes(search) ||
          (b.address && normAr(b.address).includes(search)) ||
          (b.maritalStatus && normAr(b.maritalStatus).includes(search)) ||
          (b.healthStatus && normAr(b.healthStatus).includes(search));
        if (!matchSearch) return false;
        if (diffFilter !== 'all' && item.difficultyLevel !== diffFilter) return false;
        return true;
      }).sort((a, b) => (b.addedDate || '').localeCompare(a.addedDate || ''));

    const tblWrap = document.getElementById('needyTableWrapper'), tbody = document.getElementById('needyTableBody');
    visibleNeedyIds = items.map(item => item.b.nationalId);
    const needyHeaderCount = document.getElementById('needyHeaderCountBadge');
    if (needyHeaderCount) needyHeaderCount.textContent = toEnDigits(String(cases.length));
    const cards = document.getElementById('needyCardsContainer'), noMsg = document.getElementById('noNeedyMsg');
    const { rows: pageList, startIndex: startIdx } = getListPage('needyPaginationBar', items, renderNeedyView);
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
      cards.replaceChildren();
      tbody.innerHTML = pageList.map(({ nationalId, difficultyLevel, managerId, b }, idx) => {
        const actions = [];
        if (state.role === 'admin') actions.push({ type: 'delete', label: 'إزالة من القائمة', action: 'delete-needy', id: selfRegPickerKey(b) });
        const bKey = selfRegPickerKey(b);
        return `
          <tr class="hover:bg-slate-50 transition text-xs ${state.selectedNeedyIds.has(b.nationalId) ? 'bg-rose-50/50' : ''}">
            <td class="p-3.5 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
            <td class="p-3 text-center"><input type="checkbox" data-action="select-needy" data-id="${escapeHtml(b.nationalId)}" ${state.selectedNeedyIds.has(b.nationalId) ? 'checked' : ''} class="rounded text-rose-600 focus:ring-rose-500"></td>
            <td class="p-3.5"><button type="button" data-action="view-profile" data-from-case="true" data-id="${escapeHtml(bKey)}" class="font-extrabold text-slate-800 bg-slate-100 hover:bg-slate-200 px-2.5 py-0.5 rounded-md border border-slate-200 num-en cursor-pointer transition">${escapeHtml(b.nationalId)}</button></td>
            <td class="p-3.5 font-bold text-slate-900"><div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="view-profile" data-from-case="true" data-id="${escapeHtml(bKey)}" class="record-name-link text-rose-700 hover:underline cursor-pointer text-right">${escapeHtml(b.fullName)}</button>${renderManagerBadge(managerId)}</div></td>
            <td class="p-3.5 text-slate-600 num-en">${escapeHtml(b.phone || '-')}</td>
            <td class="p-3.5 font-bold text-slate-700"><span class="num-en">${escapeHtml(readFamilyCount(b) ?? '-')}</span> أفراد</td>
            <td class="p-3.5 text-slate-600">${escapeHtml(b.healthStatus || 'سليم')} (${escapeHtml(b.maritalStatus || '-')})</td>
            <td class="p-3.5 text-slate-500">${escapeHtml([shared.residentialRegion(b), b.address].filter(Boolean).join(' · ') || '-')}</td>
            <td class="p-2.5">
              <select data-needy-diff-id="${escapeHtml(bKey)}" aria-label="درجة الصعوبة" class="app-input text-xs py-1 px-2 min-h-[34px] w-36">
                <option value="">-- غير محدد --</option>
                ${diffOptions.map(opt => `<option value="${escapeHtml(opt)}" ${opt === difficultyLevel ? 'selected' : ''}>${escapeHtml(opt)}</option>`).join('')}
              </select>
            </td>
          </tr>`;
      }).join('');
    } else {
      tblWrap.classList.add('hidden'); cards.classList.remove('hidden');
      tbody.replaceChildren();
      cards.innerHTML = pageList.map(({ nationalId, difficultyLevel, managerId, b }) => {
        const bKey = selfRegPickerKey(b);
        return `
          <div data-action="view-profile" data-from-case="true" data-id="${escapeHtml(bKey)}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-rose-500 shadow-sm p-4 flex flex-col justify-between space-y-2.5 text-xs ${state.selectedNeedyIds.has(b.nationalId) ? 'ring-2 ring-rose-500 bg-rose-50/20' : ''}">
            <div>
              <div class="flex items-start justify-between gap-2 mb-2">
                <div class="flex items-center gap-2">
                  <input type="checkbox" data-action="select-needy" data-id="${escapeHtml(b.nationalId)}" ${state.selectedNeedyIds.has(b.nationalId) ? 'checked' : ''} class="rounded text-rose-600 focus:ring-rose-500 mt-0.5">
                  <div class="flex flex-wrap items-center gap-1.5"><h4 class="text-slate-900 text-sm"><span class="record-name-link">${escapeHtml(b.fullName)}</span> <span class="text-xs text-slate-600 num-en">(${escapeHtml(b.nationalId)})</span></h4>${renderManagerBadge(managerId)}</div>
                </div>
              </div>
              <div class="record-meta">
                ${difficultyBadge(difficultyLevel)}
                <bdi class="num-en">${escapeHtml(b.phone || '—')}</bdi>
                <span>${escapeHtml(readFamilyCount(b) ?? '—')} أفراد</span>
                <span>${escapeHtml(b.maritalStatus || '—')}</span>
                <span>${escapeHtml(b.healthStatus || 'سليم')}</span>
              </div>
              <p class="record-address">${escapeHtml([shared.residentialRegion(b), b.address].filter(Boolean).join(' · ') || '—')}</p>
            </div>
          </div>`;
      }).join('');
    }
    updateNeedySelectionUI();
  }

  // Addons
  const LOOKUP_CAT_LABELS = {
    health: 'الحالة الصحية', education: 'المستوى التعليمي', aidType: 'نوع المساعدة',
    marital: 'الحالة الاجتماعية', difficulty: 'درجات الصعوبة', location: 'أماكن التدريب'
  };

  function setAddonsSubTab(sub, lookupCat = null) {
    state.addonsSubTab = sub;
    document.getElementById('addonsSubLookupsBtn').classList.toggle('btn-active-teal', sub === 'lookups');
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
      lkpFilter.classList.remove('hidden');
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
    mountModal('lookupItemModal');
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
    const clean = (val || '').trim().replace(/\s+/g, ' ');
    if (!clean) return false;
    if (!state.customLookups || typeof state.customLookups !== 'object') state.customLookups = {};
    if (!Array.isArray(state.customLookups[category])) {
      state.customLookups[category] = Array.isArray(DEFAULT_LOOKUPS[category]) ? [...DEFAULT_LOOKUPS[category]] : [];
    }
    if (!state.customLookups[category].some(x => normAr(x || '') === normAr(clean))) {
      state.customLookups[category].push(clean);
      return true;
    }
    return false;
  }

  function extractIllnessValues() {
    const vals = [];
    const collect = (person) => {
      if (!person || typeof person !== 'object') return;
      const direct = (person.illnessName || person.illness_name || person.healthDetails || '').trim();
      if (direct && direct !== '-') vals.push(direct);
      const hs = String(person.healthStatus || person.health_status || '').trim();
      const m = hs.match(/^مريض\s*[-:–]\s*(.+)$/);
      if (m && m[1].trim() && m[1].trim() !== '-') vals.push(m[1].trim());
    };
    const scanRecord = (rec) => {
      if (!rec) return;
      collect(rec);
      const cf = rec.citizenFamily || {};
      collect(cf);
      (Array.isArray(rec.spouses) ? rec.spouses : (Array.isArray(cf.spouses) ? cf.spouses : [])).forEach(collect);
      (Array.isArray(rec.familyMembers) ? rec.familyMembers : (Array.isArray(cf.familyMembers) ? cf.familyMembers : [])).forEach(collect);
    };
    (state.beneficiaries || []).forEach(scanRecord);
    (state.selfRegistrations || []).forEach(scanRecord);
    return vals;
  }

  function extractRegionValues() {
    const vals = [];
    for (const row of [...(state.beneficiaries || []), ...(state.selfRegistrations || [])]) {
      const r = shared.residentialRegion(row);
      if (r) vals.push(r);
    }
    return vals;
  }

  function syncAddonsQuickInputs() {
    const lk = state.customLookups || DEFAULT_LOOKUPS;
    const listOf = (key) => Array.isArray(lk[key]) ? lk[key] : (DEFAULT_LOOKUPS[key] || []);
    fillDatalist('aidTemplatesDatalist', getWorkspaceUniqueValues(state.aidTemplates, t => t.name), getWorkspaceUniqueValues(state.aidRecords, a => a.aidName || a.description));
    fillDatalist('donorTypesDatalist', listOf('donorType'), getWorkspaceUniqueValues(state.donors, d => d.type));
    fillDatalist('wsTrainersDatalist', getWorkspaceUniqueValues(state.trainers, tr => tr.name), getWorkspaceUniqueValues(state.workshops, w => w.trainer));
    fillDatalist('wsTitlesDatalist', listOf('workshopTitle'), getWorkspaceUniqueValues(state.workshops, w => w.title));
    fillDatalist('wsLocationsDatalist', listOf('location'), getWorkspaceUniqueValues(state.workshops, w => w.location));
    fillDatalist('healthDatalist', listOf('health'), getWorkspaceUniqueValues(state.beneficiaries, b => b.healthStatus));
    fillDatalist('maritalDatalist', listOf('marital'), getWorkspaceUniqueValues(state.beneficiaries, b => b.maritalStatus));
    fillDatalist('difficultyDatalist', listOf('difficulty'), getWorkspaceUniqueValues(state.needyFamilies, n => n.difficultyLevel));
    const regions = [...listOf('region'), ...extractRegionValues()];
    fillDatalist('benRegions', regions);
    fillDatalist('selfRegEditRegions', regions);
    fillDatalist('illnessDatalist', listOf('illness'), extractIllnessValues());
    syncAllDynamicDropdowns();
  }

  function resolveOrAddDonor(inputVal, managerId = getActiveManagerId()) {
    if (state.role !== 'admin') return '';
    const clean = (inputVal || '').trim();
    if (!clean) return '';
    const existing = state.donors.find(d => (d.managerId || 'main') === managerId && (d.id === clean || (d.name || '').trim().toLowerCase() === clean.toLowerCase()));
    if (existing) return existing.id;
    const newDonor = { managerId, id: 'DNR-' + Date.now() + '-' + Math.floor(Math.random() * 100), name: clean, type: 'متبرع', phone: '', address: '', notes: '' };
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

  function openAidTemplateModal(editId = null) {
    mountModal('aidTemplateModal');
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
    mountModal('trainerModal');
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

  function ensureAidInAddons(name, type, date, amount, notes) {
    let changed = false;
    const cleanName = (name || '').trim();
    const cleanType = (type || '').trim();
    if (cleanName && !state.aidTemplates.some(t => normAr(t.name || '') === normAr(cleanName))) {
      state.aidTemplates.push({
        id: 'TPL-' + Date.now() + '-' + Math.floor(Math.random() * 100),
        name: cleanName, date: date || todayISO(), type: cleanType || 'عينية', amount: amount || '', notes: notes || ''
      });
      changed = true;
    }
    if (cleanType) {
      if (!state.customLookups.aidType) state.customLookups.aidType = [];
      if (!state.customLookups.aidType.some(v => normAr(v || '') === normAr(cleanType))) {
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
    const cleanTitle = (specialty || '').trim();
    if (cleanTrainer && !state.trainers.some(tr => normAr(tr.name || '') === normAr(cleanTrainer))) {
      state.trainers.push({
        id: 'TRN-' + Date.now() + '-' + Math.floor(Math.random() * 100),
        name: cleanTrainer, specialty: cleanTitle || 'تدريب', phone: '', notes: ''
      });
      changed = true;
    }
    if (cleanLoc && learnLookupValue('location', cleanLoc)) changed = true;
    if (cleanTitle && learnLookupValue('workshopTitle', cleanTitle)) changed = true;
    if (changed) { syncAddonsQuickInputs(); renderAddons(); }
  }

  // Unified inline dropdown management (auto-save, edit with record sync, delete with usage guard)
  const LOOKUP_BY_LIST = {
    aidTypesDatalist: 'aidType',
    donorTypesDatalist: 'donorType',
    wsTitlesDatalist: 'workshopTitle',
    wsLocationsDatalist: 'location',
    benRegions: 'region',
    selfRegEditRegions: 'region',
    illnessDatalist: 'illness',
    difficultyDatalist: 'difficulty'
  };
  const MANAGED_DROPDOWN_LISTS = new Set([
    'aidTemplatesDatalist', 'donorsDatalist', 'wsTrainersDatalist',
    ...Object.keys(LOOKUP_BY_LIST)
  ]);

  function personMatchesIllness(person, targetNorm) {
    if (!person || typeof person !== 'object') return false;
    const direct = person.illnessName || person.illness_name || person.healthDetails || '';
    if (direct && normAr(direct) === targetNorm) return true;
    const hs = String(person.healthStatus || person.health_status || '').trim();
    const m = hs.match(/^مريض\s*[-:–]\s*(.+)$/);
    return Boolean(m && normAr(m[1]) === targetNorm);
  }

  function renamePersonIllness(person, targetNorm, nextVal) {
    if (!personMatchesIllness(person, targetNorm)) return false;
    if (person.illnessName && normAr(person.illnessName) === targetNorm) person.illnessName = nextVal;
    if (person.illness_name && normAr(person.illness_name) === targetNorm) person.illness_name = nextVal;
    if (person.healthDetails && normAr(person.healthDetails) === targetNorm) person.healthDetails = nextVal;
    for (const key of ['healthStatus', 'health_status']) {
      const hs = String(person[key] || '').trim();
      const m = hs.match(/^مريض\s*[-:–]\s*(.+)$/);
      if (m && normAr(m[1]) === targetNorm) person[key] = `مريض - ${nextVal}`;
    }
    return true;
  }

  function recordMatchesIllness(rec, targetNorm) {
    if (!rec) return false;
    const cf = rec.citizenFamily || {};
    if (personMatchesIllness(rec, targetNorm) || personMatchesIllness(cf, targetNorm)) return true;
    const spouses = Array.isArray(rec.spouses) ? rec.spouses : (Array.isArray(cf.spouses) ? cf.spouses : []);
    const members = Array.isArray(rec.familyMembers) ? rec.familyMembers : (Array.isArray(cf.familyMembers) ? cf.familyMembers : []);
    return spouses.some(p => personMatchesIllness(p, targetNorm)) || members.some(p => personMatchesIllness(p, targetNorm));
  }

  function renameRecordIllness(rec, targetNorm, nextVal) {
    if (!rec) return false;
    let touched = false;
    if (renamePersonIllness(rec, targetNorm, nextVal)) touched = true;
    const cf = rec.citizenFamily;
    if (cf && renamePersonIllness(cf, targetNorm, nextVal)) touched = true;
    for (const list of [rec.spouses, cf?.spouses, rec.familyMembers, cf?.familyMembers]) {
      if (!Array.isArray(list)) continue;
      for (const p of list) if (renamePersonIllness(p, targetNorm, nextVal)) touched = true;
    }
    return touched;
  }

  const dropdownManager = {
    isManaged(source) {
      return MANAGED_DROPDOWN_LISTS.has(source);
    },
    refresh() {
      syncAddonsQuickInputs();
      syncDonorDropdowns();
    },
    ensureValue(source, rawValue, { persist = true } = {}) {
      if (!MANAGED_DROPDOWN_LISTS.has(source) || state.role !== 'admin') return false;
      const clean = String(rawValue || '').trim().replace(/\s+/g, ' ');
      if (!clean) return false;
      let changed = false;
      if (source === 'aidTemplatesDatalist') {
        if (!state.aidTemplates.some(t => normAr(t.name || '') === normAr(clean))) {
          state.aidTemplates.push({
            id: 'TPL-' + Date.now() + '-' + Math.floor(Math.random() * 100),
            managerId: getActiveManagerId(), name: clean, date: todayISO(), type: 'عينية', amount: '', notes: ''
          });
          changed = true;
        }
      } else if (source === 'donorsDatalist') {
        const managerId = getActiveManagerId();
        if (!state.donors.some(d => (d.managerId || 'main') === managerId && normAr(d.name || '') === normAr(clean))) {
          resolveOrAddDonor(clean, managerId);
          changed = true;
        }
      } else if (source === 'wsTrainersDatalist') {
        if (!state.trainers.some(tr => normAr(tr.name || '') === normAr(clean))) {
          state.trainers.push({
            id: 'TRN-' + Date.now() + '-' + Math.floor(Math.random() * 100),
            managerId: getActiveManagerId(), name: clean, specialty: 'تدريب', phone: '', notes: ''
          });
          changed = true;
        }
      } else if (LOOKUP_BY_LIST[source]) {
        changed = learnLookupValue(LOOKUP_BY_LIST[source], clean);
      }
      if (changed) {
        syncAddonsQuickInputs();
        syncDonorDropdowns();
        if (persist) persistAll();
      }
      return changed;
    },
    countUsage(source, value) {
      const targetNorm = normAr(value || '');
      if (!targetNorm) return 0;
      if (source === 'aidTemplatesDatalist') {
        return state.aidRecords.filter(a => normAr(a.aidName || '') === targetNorm || (!a.aidName && normAr(a.description || '') === targetNorm)).length;
      }
      if (source === 'aidTypesDatalist') {
        return state.aidRecords.filter(a => normAr(a.type || '') === targetNorm).length;
      }
      if (source === 'donorsDatalist') {
        const donorIds = new Set(state.donors.filter(d => normAr(d.name || '') === targetNorm).map(d => d.id));
        const aidUses = state.aidRecords.filter(a => donorIds.has(a.donorId) || normAr(a.donorId || '') === targetNorm).length;
        const wsUses = state.workshops.filter(w => donorIds.has(w.donorId) || normAr(w.donorId || '') === targetNorm).length;
        return aidUses + wsUses;
      }
      if (source === 'donorTypesDatalist') {
        return state.donors.filter(d => normAr(d.type || '') === targetNorm).length;
      }
      if (source === 'wsTrainersDatalist') {
        return state.workshops.filter(w => normAr(w.trainer || '') === targetNorm).length;
      }
      if (source === 'wsTitlesDatalist') {
        return state.workshops.filter(w => normAr(w.title || '') === targetNorm).length;
      }
      if (source === 'wsLocationsDatalist') {
        return state.workshops.filter(w => normAr(w.location || '') === targetNorm).length;
      }
      if (source === 'benRegions' || source === 'selfRegEditRegions') {
        const benUses = (state.beneficiaries || []).filter(b => normAr(shared.residentialRegion(b)) === targetNorm).length;
        const srUses = (state.selfRegistrations || []).filter(s => normAr(shared.residentialRegion(s)) === targetNorm).length;
        return benUses + srUses;
      }
      if (source === 'illnessDatalist') {
        const benUses = (state.beneficiaries || []).filter(b => recordMatchesIllness(b, targetNorm)).length;
        const srUses = (state.selfRegistrations || []).filter(s => recordMatchesIllness(s, targetNorm)).length;
        return benUses + srUses;
      }
      if (source === 'difficultyDatalist') {
        return state.needyFamilies.filter(n => normAr(n.difficultyLevel || '') === targetNorm).length;
      }
      return 0;
    },
    renameOption(source, oldValue, newValue) {
      if (!MANAGED_DROPDOWN_LISTS.has(source) || state.role !== 'admin') return { ok: false };
      const cleanOld = String(oldValue || '').trim();
      const cleanNew = String(newValue || '').trim().replace(/\s+/g, ' ');
      const oldNorm = normAr(cleanOld);
      const newNorm = normAr(cleanNew);
      if (!cleanNew || !oldNorm) return { ok: false };
      if (cleanOld === cleanNew) return { ok: true, value: cleanNew, updatedCount: 0 };

      // Check duplicate against other existing options in this datalist
      const dl = document.getElementById(source);
      const existingValues = Array.from(dl?.options || [], o => o.value);
      if (oldNorm !== newNorm && existingValues.some(v => normAr(v) === newNorm)) {
        showToast('هذا الخيار موجود بالفعل في القائمة', false);
        return { ok: false };
      }

      let updatedCount = 0;
      if (source === 'aidTemplatesDatalist') {
        state.aidTemplates.forEach(t => { if (normAr(t.name || '') === oldNorm) t.name = cleanNew; });
        state.aidRecords.forEach(a => {
          if (normAr(a.aidName || '') === oldNorm) { a.aidName = cleanNew; updatedCount++; }
          else if (!a.aidName && normAr(a.description || '') === oldNorm) { a.description = cleanNew; updatedCount++; }
        });
      } else if (source === 'donorsDatalist') {
        const matchedIds = new Set();
        state.donors.forEach(d => {
          if (normAr(d.name || '') === oldNorm) {
            d.name = cleanNew;
            matchedIds.add(d.id);
            syncRecordToCloud('donors', d, 'id');
          }
        });
        updatedCount = state.aidRecords.filter(a => matchedIds.has(a.donorId)).length +
          state.workshops.filter(w => matchedIds.has(w.donorId)).length;
      } else if (source === 'wsTrainersDatalist') {
        state.trainers.forEach(tr => { if (normAr(tr.name || '') === oldNorm) tr.name = cleanNew; });
        state.workshops.forEach(w => { if (normAr(w.trainer || '') === oldNorm) { w.trainer = cleanNew; updatedCount++; } });
      } else if (LOOKUP_BY_LIST[source]) {
        const cat = LOOKUP_BY_LIST[source];
        if (!Array.isArray(state.customLookups[cat])) {
          state.customLookups[cat] = Array.isArray(DEFAULT_LOOKUPS[cat]) ? [...DEFAULT_LOOKUPS[cat]] : [];
        }
        let replacedInLookup = false;
        state.customLookups[cat] = state.customLookups[cat].map(v => {
          if (normAr(v || '') === oldNorm) { replacedInLookup = true; return cleanNew; }
          return v;
        });
        if (!replacedInLookup && !state.customLookups[cat].some(v => normAr(v || '') === newNorm)) {
          state.customLookups[cat].push(cleanNew);
        }
        if (cat === 'aidType') {
          state.aidRecords.forEach(a => { if (normAr(a.type || '') === oldNorm) { a.type = cleanNew; updatedCount++; } });
          state.aidTemplates.forEach(t => { if (normAr(t.type || '') === oldNorm) t.type = cleanNew; });
        } else if (cat === 'donorType') {
          state.donors.forEach(d => { if (normAr(d.type || '') === oldNorm) { d.type = cleanNew; updatedCount++; } });
        } else if (cat === 'workshopTitle') {
          state.workshops.forEach(w => { if (normAr(w.title || '') === oldNorm) { w.title = cleanNew; updatedCount++; } });
        } else if (cat === 'location') {
          state.workshops.forEach(w => { if (normAr(w.location || '') === oldNorm) { w.location = cleanNew; updatedCount++; } });
        } else if (cat === 'region') {
          (state.beneficiaries || []).forEach(b => {
            if (normAr(shared.residentialRegion(b)) === oldNorm) {
              b.region = cleanNew;
              if (b.citizenFamily && typeof b.citizenFamily === 'object') b.citizenFamily.region = cleanNew;
              updatedCount++;
            }
          });
          (state.selfRegistrations || []).forEach(s => {
            if (normAr(shared.residentialRegion(s)) === oldNorm) { s.region = cleanNew; updatedCount++; }
          });
        } else if (cat === 'illness') {
          (state.beneficiaries || []).forEach(b => { if (renameRecordIllness(b, oldNorm, cleanNew)) updatedCount++; });
          (state.selfRegistrations || []).forEach(s => { if (renameRecordIllness(s, oldNorm, cleanNew)) updatedCount++; });
        } else if (cat === 'difficulty') {
          state.needyFamilies.forEach(n => { if (normAr(n.difficultyLevel || '') === oldNorm) { n.difficultyLevel = cleanNew; updatedCount++; } });
        }
      }

      recordAuditLog('تعديل', 'القوائم المنسدلة', source, `تعديل خيار «${cleanOld}» إلى «${cleanNew}»${updatedCount ? ` (تحديث ${toEnDigits(String(updatedCount))} سجل)` : ''}`);
      persistAll();
      syncAddonsQuickInputs();
      syncDonorDropdowns();
      renderBeneficiaries(); renderAidView(); renderWorkshops(); renderNeedyView(); renderDonorsView(); renderDashboard(); shared.runAdvancedReport();
      showToast(updatedCount > 0
        ? `تم تعديل «${cleanOld}» إلى «${cleanNew}» وتحديث ${toEnDigits(String(updatedCount))} سجل مرتبط`
        : `تم تعديل الخيار إلى «${cleanNew}» بنجاح`);
      return { ok: true, value: cleanNew, updatedCount };
    },
    deleteOption(source, value, onAfterDelete) {
      if (!MANAGED_DROPDOWN_LISTS.has(source) || state.role !== 'admin') return false;
      const clean = String(value || '').trim();
      const targetNorm = normAr(clean);
      if (!targetNorm) return false;
      const usageCount = this.countUsage(source, clean);
      if (usageCount > 0) {
        showToast(`لا يمكن حذف «${clean}» لأنه مستخدم في ${toEnDigits(String(usageCount))} سجل محفوظ. يمكنك تعديله بدلاً من الحذف.`, false);
        return false;
      }
      openConfirmModal('تأكيد حذف الخيار', `هل أنت متأكد من حذف «${clean}» من القائمة؟`, () => {
        if (state.role !== 'admin') return;
        const recheck = this.countUsage(source, clean);
        if (recheck > 0) {
          showToast(`لا يمكن حذف «${clean}» لأنه مستخدم في ${toEnDigits(String(recheck))} سجل محفوظ.`, false);
          return;
        }
        if (source === 'aidTemplatesDatalist') {
          state.aidTemplates = state.aidTemplates.filter(t => normAr(t.name || '') !== targetNorm);
        } else if (source === 'donorsDatalist') {
          const toRemove = state.donors.filter(d => normAr(d.name || '') === targetNorm);
          toRemove.forEach(d => deleteRecordFromCloud('donors', 'id', d.id, d.managerId));
          state.donors = state.donors.filter(d => normAr(d.name || '') !== targetNorm);
        } else if (source === 'wsTrainersDatalist') {
          state.trainers = state.trainers.filter(tr => normAr(tr.name || '') !== targetNorm);
        } else if (LOOKUP_BY_LIST[source]) {
          const cat = LOOKUP_BY_LIST[source];
          if (!Array.isArray(state.customLookups[cat])) {
            state.customLookups[cat] = Array.isArray(DEFAULT_LOOKUPS[cat]) ? [...DEFAULT_LOOKUPS[cat]] : [];
          }
          state.customLookups[cat] = state.customLookups[cat].filter(v => normAr(v || '') !== targetNorm);
        }
        recordAuditLog('حذف', 'القوائم المنسدلة', source, `حذف خيار غير مستخدم: «${clean}»`);
        persistAll();
        syncAddonsQuickInputs();
        syncDonorDropdowns();
        renderDonorsView(); renderNeedyView(); renderDashboard();
        if (typeof onAfterDelete === 'function') onAfterDelete();
        showToast(`تم حذف «${clean}» من القائمة`);
      });
      return true;
    }
  };

  function renderBeneficiaryOperationsHistory(id, managerId, nationalId, normalizeId) {
    const inWorkspace = row => (row.managerId || 'main') === managerId;
    const newestFirst = (a, b) => formatIsoDate(b.date).localeCompare(formatIsoDate(a.date));
    const aids = state.aidRecords.filter(row => inWorkspace(row) && normalizeId(row.nationalId) === nationalId).sort(newestFirst);
    const workshops = state.workshops.filter(row => inWorkspace(row) && Array.isArray(row.attendeeIds) && row.attendeeIds.some(value => normalizeId(value) === nationalId)).sort(newestFirst);
    renderPagedMarkup('profileAidPaginationBar', document.getElementById('profAidHistoryRows'), aids, page => page.length ? page.map(row => {
      const aidName = String(row.aidName || '').trim();
      const description = String(row.description || '').trim();
      const amount = String(row.amount ?? '').trim();
      return `<tr>
        <td class="px-2 py-1.5 text-xs num-en whitespace-nowrap">${escapeHtml(formatIsoDate(row.date) || '—')}</td>
        <td class="px-2 py-1.5 text-xs">${escapeHtml([aidName, description !== aidName && description, row.type, amount].filter(Boolean).join(' · ') || '—')}</td>
      </tr>`;
    }).join('') : '<tr><td colspan="2" class="p-2 text-center text-xs text-slate-500">لا توجد مساعدات مستلمة لهذا المستفيد.</td></tr>', id);
    renderPagedMarkup('profileTrainingPaginationBar', document.getElementById('profTrainingHistoryRows'), workshops, page => page.length ? page.map(row => `<tr>
      <td class="px-2 py-1.5 text-xs num-en whitespace-nowrap">${escapeHtml(formatIsoDate(row.date) || '—')}</td>
      <td class="px-2 py-1.5 text-xs">${escapeHtml(row.title || '—')}</td>
      <td class="px-2 py-1.5 text-xs">${escapeHtml(row.trainer || '—')}</td>
    </tr>`).join('') : '<tr><td colspan="3" class="p-2 text-center text-xs text-slate-500">لا توجد تدريبات أو ورش عمل مسجلة لهذا المستفيد.</td></tr>', id);
  }

  function handleOperationShortcuts(e) {
    const repCard = e.target.closest('[data-rep-card]');
    if (repCard) {
      const key = repCard.dataset.repCard;
      shared.highlightReportCard(key);
      if (key !== 'addons_aid' && key !== 'addons_trainers') {
        document.getElementById('repFilterService').value = key === 'health' ? 'all' : key;
      }
      shared.runAdvancedReport();
      return true;
    }
    const pickerRow = e.target.closest('[data-picker-row]');
    if (pickerRow && !e.target.closest('[data-picker-id]')) {
      const nid = pickerRow.dataset.pickerRow;
      selectRecipient(nid, !state.pickerTempSet.has(nid));
      renderPickerTable();
      return true;
    }
    return false;
  }

  function handleOperationsSelectionChange(e) {
    const needyCb = e.target.closest('[data-action="select-needy"]');
    if (needyCb) {
      if (needyCb.checked) state.selectedNeedyIds.add(needyCb.dataset.id);
      else state.selectedNeedyIds.delete(needyCb.dataset.id);
      const rowEl = needyCb.closest('tr');
      if (rowEl) rowEl.classList.toggle('bg-rose-50/50', needyCb.checked);
      const cardEl = needyCb.closest('[data-action="view-profile"]');
      if (cardEl) {
        cardEl.classList.toggle('ring-2', needyCb.checked);
        cardEl.classList.toggle('ring-rose-500', needyCb.checked);
        cardEl.classList.toggle('bg-rose-50/20', needyCb.checked);
      }
      updateNeedySelectionUI();
      return;
    }
    const pickerCb = e.target.closest('[data-picker-id]');
    if (pickerCb) {
      selectRecipient(pickerCb.dataset.pickerId, pickerCb.checked);
      renderPickerTable();
    }
  }

  const operationsActions = {
    'open-aid-modal': () => openAidModal(),
    'open-workshop-modal': () => openWorkshopModal(),
    'view-aid-card': id => viewAidCard(id),
    'edit-aid': id => openAidModal(null, id),
    'delete-aid': id => requestDeleteAid(id),
    'view-ws': id => viewWorkshopDetails(id),
    'view-donor': id => viewDonorDetails(id),
    'edit-donor': id => openDonorModal(id),
    'delete-donor': id => {
      if (state.role !== 'admin') { showToast('صلاحية الحذف متاحة للمشرف ومدير المنطقة فقط!', false); return; }
      const d = state.donors.find(x => x.id === id);
      if (!d) return;
      openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف بيانات المانح "${d ? d.name : ''}" نهائياً؟`, () => {
        state.donors = state.donors.filter(x => x.id !== id);
        deleteRecordFromCloud('donors', 'id', id, d.managerId);
        recordAuditLog('حذف', 'المانحين', id, `حذف سجل المانح: ${d ? d.name : id} - معرف: ${toEnDigits(id)}`);
        persistAll(); syncDonorDropdowns(); renderDonorsView(); showToast('تم حذف المانح');
      });
    },
    'edit-ws': id => openWorkshopModal(id),
    'delete-ws': id => requestDeleteWorkshop(id),
    'delete-needy': id => {
      if (state.role !== 'admin') { showToast('عذراً: الإزالة مسموحة للمشرف ومدير المنطقة فقط', false); return; }
      const bNeedy = state.beneficiaries.find(x => selfRegPickerKey(x) === id);
      if (!bNeedy) return;
      openConfirmModal('إزالة من الحالات', 'هل تريد إزالة هذه الأسرة من قائمة الحالات (سيبقى سجلها محفوظاً في سجل المستفيدين)؟', () => {
        if (state.role !== 'admin' || !state.needyFamilies.some(n => selfRegPickerKey(n) === id)) return;
        state.needyFamilies = state.needyFamilies.filter(n => selfRegPickerKey(n) !== id);
        state.selectedNeedyIds.delete(bNeedy.nationalId);
        if (state.viewingProfileId === id) closeModal('profileModal');
        deleteRecordFromCloud('needy_families', 'national_id', bNeedy.nationalId, bNeedy.managerId);
        recordAuditLog('حذف', 'الحالات', id, `إزالة من قائمة الحالات: ${bNeedy.fullName} - هوية رقم: ${toEnDigits(bNeedy.nationalId)}`);
        persistAll(); renderNeedyView(); showToast('تمت الإزالة من قائمة الحالات');
      }, 'إزالة من الحالات');
    },
    'edit-tpl': id => openAidTemplateModal(id),
    'delete-tpl': id => {
      if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح للمشرف ومدير المنطقة فقط', false); return; }
      openConfirmModal('تحذير: تأكيد الحذف', 'هل أنت متأكد من حذف هذا التصنيف؟', () => {
        state.aidTemplates = state.aidTemplates.filter(t => t.id !== id);
        persistAll(); renderAddons(); renderDashboard(); showToast('تم حذف التصنيف');
      });
    },
    'edit-trn': id => openTrainerModal(id),
    'edit-lkp': id => openLookupItemModal(id),
    'delete-lkp': id => {
      if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح للمشرف ومدير المنطقة فقط', false); return; }
      const [cat, idxStr] = id.split('::');
      const idx = parseInt(idxStr, 10);
      const value = state.customLookups[cat]?.[idx];
      if (value === undefined) return;
      openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف «${value}» من القوائم المنسدلة؟`, () => {
        if (state.customLookups[cat]?.[idx] !== value) { showToast('تغيّر البند أثناء الانتظار. أعد اختياره.', false); return; }
        state.customLookups[cat].splice(idx, 1);
        persistAll(); syncAllDynamicDropdowns(); renderAddons(); showToast('تم حذف البند وتحديث القوائم');
      });
    },
    'delete-trn': id => {
      if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح للمشرف ومدير المنطقة فقط', false); return; }
      openConfirmModal('تحذير: تأكيد الحذف', 'هل أنت متأكد من حذف بيانات هذا المدرب؟', () => {
        state.trainers = state.trainers.filter(tr => tr.id !== id);
        persistAll(); renderAddons(); renderDashboard(); showToast('تم حذف المدرب');
      });
    },
  };

  function handleOperationsAction(action, id) {
    if (!Object.hasOwn(operationsActions, action)) return false;
    operationsActions[action](id);
    return true;
  }

  function resetModalActionsMenu(prefix) {
    const isAdmin = state.role === 'admin';
    document.getElementById(`${prefix}MenuEditBtn`)?.classList.toggle('hidden', !isAdmin);
    document.getElementById(`${prefix}MenuDeleteBtn`)?.classList.toggle('hidden', !isAdmin);
  }

  function bindOperationsEvents() {
    for (const [button, bar] of [
      ['resetAidFiltersBtn', 'aidPaginationBar'],
      ['resetWsFiltersBtn', 'workshopPaginationBar'],
      ['resetNeedyFiltersBtn', 'needyPaginationBar'],
      ['resetDonorFiltersBtn', 'donorPaginationBar'],
    ]) {
      document.getElementById(button)?.addEventListener('click', () => shared.listPages.delete(document.getElementById(bar)));
    }
    bindLiveListSearch(['aidSearchInput'], renderAidView);
    bindLiveListSearch(['wsSearchInput'], renderWorkshops);
    bindLiveListSearch(['needySearchInput'], renderNeedyView);
    bindLiveListSearch(['donorSearchInput'], renderDonorsView);
    document.getElementById('aidUserFilter').addEventListener('change', renderAidView);
    document.getElementById('workshopsUserFilter').addEventListener('change', renderWorkshops);
    document.getElementById('needyRegionFilter').addEventListener('change', renderNeedyView);
    document.getElementById('needyUserFilter').addEventListener('change', renderNeedyView);
    document.getElementById('donorsUserFilter').addEventListener('change', renderDonorsView);

    const category = document.getElementById('addonsLookupCatFilter');
    for (const [value, label] of Object.entries(LOOKUP_CAT_LABELS)) category.add(new Option(label, value));
    document.getElementById('addonsSubLookupsBtn').addEventListener('click', () => setAddonsSubTab('lookups'));
    bindLiveListSearch(['addonsSearchInput'], renderAddons);
    document.getElementById('addonsSubAidBtn')?.addEventListener('click', () => setAddonsSubTab('aid'));
    document.getElementById('addonsSubTrainersBtn')?.addEventListener('click', () => setAddonsSubTab('trainers'));
    document.querySelectorAll('[data-addons-lkp]').forEach(btn => btn.addEventListener('click', () => setAddonsSubTab('lookups', btn.dataset.addonsLkp)));
    document.querySelectorAll('[data-add-lkp-cat]').forEach(btn => btn.addEventListener('click', () => openLookupItemModal(null, btn.dataset.addLkpCat)));
    document.getElementById('addonsLookupCatFilter')?.addEventListener('change', renderAddons);
    document.getElementById('addonsAddAidBtn')?.addEventListener('click', () => openAidTemplateModal());
    document.getElementById('addonsAddTrainerBtn')?.addEventListener('click', () => openTrainerModal());
    document.getElementById('saveWelcomeMsgAddonBtn')?.addEventListener('click', () => {
      if (state.role !== 'admin') return;
      const val = document.getElementById('addonsWelcomeMessageInput').value.trim();
      if (!state.customLookups || typeof state.customLookups !== 'object') state.customLookups = {};
      state.customLookups.welcomeMessage = val || WELCOME_CONFIG.message;
      persistAll();
      showToast('تم حفظ نص رسالة الترحيب بنجاح');
    });
    document.getElementById('previewWelcomeFromAddonsBtn')?.addEventListener('click', () => {
      if (state.role !== 'admin') return;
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
      const html = buildPrintDocumentHtml(title, `تاريخ الطباعة: ${todayISO()}`, clone.innerHTML, { landscape: false, fontSize: '11.5px' });
      openPrintWindow(html, `${title.replace(/\s+/g, '_')}_${todayISO()}.html`, showToast, { width: 900, height: 700 });
    });
    document.getElementById('addonsSearchBtn')?.addEventListener('click', renderAddons);
    document.getElementById('addonsSearchInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderAddons(); } });
    document.getElementById('addonsTypeFilter')?.addEventListener('change', renderAddons);

    document.getElementById('resetAidFiltersBtn').addEventListener('click', () => {
      document.getElementById('aidSearchInput').value = '';
      document.getElementById('aidUserFilter').value = '';
      document.getElementById('aidTypeFilter').value = 'all';
      aidDateRange = { from: '', to: '', preset: 'all' };
      const df = document.getElementById('aidDateFrom'); if (df) df.value = '';
      const dt = document.getElementById('aidDateTo'); if (dt) dt.value = '';
      updateAidDateFilterLabel();
      closeAidDatePopover();
      renderAidView();
      showToast('تم مسح البحث والفلاتر');
    });
    document.getElementById('resetWsFiltersBtn').addEventListener('click', () => {
      document.getElementById('wsSearchInput').value = '';
      document.getElementById('workshopsUserFilter').value = '';
      wsDateRange = { from: '', to: '', preset: 'all' };
      const df = document.getElementById('wsDateFrom'); if (df) df.value = '';
      const dt = document.getElementById('wsDateTo'); if (dt) dt.value = '';
      updateWsDateFilterLabel();
      closeWsDatePopover();
      renderWorkshops();
      showToast('تم مسح البحث والفلاتر');
    });
    document.getElementById('resetNeedyFiltersBtn').addEventListener('click', () => {
      document.getElementById('needySearchInput').value = '';
      document.getElementById('needyRegionFilter').value = '';
      document.getElementById('needyUserFilter').value = '';
      document.getElementById('needyDifficultyFilter').value = 'all';
      renderNeedyView();
      if (state.currentTab === 'needy') showToast('تم مسح البحث والفلاتر');
    });
    document.getElementById('resetDonorFiltersBtn').addEventListener('click', () => {
      document.getElementById('donorSearchInput').value = '';
      document.getElementById('donorsUserFilter').value = '';
      document.getElementById('donorTypeFilter').value = 'all';
      renderDonorsView();
      showToast('تم مسح البحث والفلاتر');
    });

    document.getElementById('benSendToAidBtn').addEventListener('click', () => {
      const ids = selectedRegistrantIdsForWorkspace();
      if (ids.length) openAidModal(ids);
    });
    document.getElementById('benSendToNeedyBtn')?.addEventListener('click', () => {
      const ids = selectedRegistrantIdsForWorkspace();
      if (!ids.length) return;
      mountModal('needyDifficultyModal');
      state.needyPendingSendIds = ids;
      const count = document.getElementById('needyPendingCount');
      if (count) count.textContent = String(ids.length);
      openModal('needyDifficultyModal');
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
      const entry = state.needyFamilies.find(n => selfRegPickerKey(n) === sel.dataset.needyDiffId);
      if (!entry) return;
      const nid = entry.nationalId;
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
            requestType: 'update', nationalId: nid,
            oldData: { ...b, difficultyLevel: oldDiff }, newData: { ...b, difficultyLevel: newDiff },
            submittedById: actor.id, submittedByName: actor.fullName, submittedAt: now,
            status: 'pending', reviewedByName: '', reviewedAt: '', reviewNote: ''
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
        persistAll(); updatePendingBadges();
        if (state.currentTab === 'my-requests') renderMyRequestsView();
        showToast('تم إرسال طلب تعديل درجة الصعوبة للإدارة للمراجعة');
        return;
      }
      entry.difficultyLevel = newDiff;
      syncRecordToCloud('needy_families', {
        managerId: entry.managerId, national_id: entry.nationalId, difficulty_level: entry.difficultyLevel,
        added_date: entry.addedDate, photos: entry.photos || []
      }, 'national_id');
      recordAuditLog('تعديل', 'الحالات', nid, `تحديث درجة الصعوبة إلى: ${newDiff || 'غير محدد'}`);
      persistAll();
      showToast('تم تحديث درجة الصعوبة');
      if (document.getElementById('needyDifficultyFilter').value !== 'all') renderNeedyView();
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
      const html = buildPrintDocumentHtml('كشف الحالات', `تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span>`, clone.innerHTML, { landscape: true, fontSize: '11px' });
      openPrintWindow(html, `الحالات_${todayISO()}.html`, showToast, { width: 950, height: 700, downloadMsg: 'تم تنزيل نسخة جاهزة للطباعة' });
    });

    let trainingNominateIds = [];
    function openTrainingNominateModal(ids) {
      if (!ids || !ids.length) return;
      mountModal('trainingNominateModal');
      trainingNominateIds = [...ids];
      document.getElementById('trNomSelectedCount').textContent = toEnDigits(String(ids.length));
      document.getElementById('trNomApprovalHint').classList.toggle('hidden', state.role === 'admin');
      const sel = document.getElementById('trNomExistingWsSelect');
      sel.innerHTML = '<option value="__new__">+ إنشاء برنامج تدريب جديد</option>' +
        state.workshops.map(w => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.title)} (${toEnDigits(w.date || '')})</option>`).join('');
      sel.value = '__new__';
      document.getElementById('trNomNewWsFields').disabled = false;
      document.getElementById('trNomNewWsFields').classList.remove('hidden');
      document.getElementById('trNomTitle').value = '';
      document.getElementById('trNomTrainer').value = '';
      document.getElementById('trNomDate').value = todayISO();
      document.getElementById('trNomLocation').value = '';
      if (document.getElementById('trNomDonorId')) document.getElementById('trNomDonorId').value = '';
      syncAddonsQuickInputs();
      openModal('trainingNominateModal');
    }

    document.getElementById('benSendToTrainingBtn').addEventListener('click', () => {
      const ids = selectedRegistrantIdsForWorkspace();
      if (ids.length) openTrainingNominateModal(ids);
    });
    document.getElementById('needySelectAllHeader').addEventListener('change', (e) => {
      const targetIds = visibleNeedyIds.length ? visibleNeedyIds : activeNeedyIds();
      if (e.target.checked) targetIds.forEach(id => state.selectedNeedyIds.add(id));
      else targetIds.forEach(id => state.selectedNeedyIds.delete(id));
      renderNeedyView();
    });
    document.getElementById('needyClearSelectionBtn').addEventListener('click', () => { state.selectedNeedyIds.clear(); renderNeedyView(); });
    document.getElementById('needySendToAidBtn').addEventListener('click', () => {
      const ids = activeNeedyIds().filter(id => state.selectedNeedyIds.has(id));
      if (ids.length) openAidModal(ids);
    });
    document.getElementById('needySendToTrainingBtn').addEventListener('click', () => {
      const ids = activeNeedyIds().filter(id => state.selectedNeedyIds.has(id));
      if (ids.length) openTrainingNominateModal(ids);
    });

    document.getElementById('aidViewTableBtn').addEventListener('click', () => setAidViewMode('table'));
    document.getElementById('aidViewCardsBtn').addEventListener('click', () => setAidViewMode('cards'));
    document.getElementById('aidSearchBtn').addEventListener('click', renderAidView);
    document.getElementById('aidSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderAidView(); } });
    document.getElementById('aidTypeFilter').addEventListener('change', renderAidView);
    const aidDateBtn = document.getElementById('aidDateFilterBtn');
    const aidDatePop = document.getElementById('aidDateFilterPopover');
    const aidDateFromEl = document.getElementById('aidDateFrom');
    const aidDateToEl = document.getElementById('aidDateTo');
    if (aidDatePop && aidDatePop.parentElement !== document.body) {
      document.body.appendChild(aidDatePop);
    }
    const positionAidDatePopover = () => {
      if (!aidDateBtn || !aidDatePop || aidDatePop.classList.contains('hidden')) return;
      const rect = aidDateBtn.getBoundingClientRect();
      const pad = 8;
      const gap = 6;
      const popW = Math.min(288, window.innerWidth - pad * 2);
      aidDatePop.style.width = `${popW}px`;
      let left = rect.left;
      if (left + popW > window.innerWidth - pad) left = window.innerWidth - popW - pad;
      if (left < pad) left = pad;
      aidDatePop.style.left = `${Math.round(left)}px`;
      const popH = aidDatePop.offsetHeight || 200;
      const top = (rect.bottom + gap + popH > window.innerHeight - pad && rect.top - gap - popH >= pad)
        ? rect.top - gap - popH
        : rect.bottom + gap;
      aidDatePop.style.top = `${Math.round(top)}px`;
    };
    aidDateBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeWsDatePopover();
      const willOpen = aidDatePop.classList.contains('hidden');
      aidDatePop.classList.toggle('hidden', !willOpen);
      aidDateBtn.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) {
        aidDateFromEl.value = aidDateRange.from;
        aidDateToEl.value = aidDateRange.to;
        positionAidDatePopover();
        requestAnimationFrame(positionAidDatePopover);
      }
    });
    window.addEventListener('resize', positionAidDatePopover);
    window.addEventListener('scroll', () => {
      if (aidDatePop && !aidDatePop.classList.contains('hidden')) positionAidDatePopover();
    }, true);
    aidDatePop?.addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('click', (e) => {
      if (!aidDatePop || aidDatePop.classList.contains('hidden')) return;
      if (!e.target.closest('#aidDateFilterWrap') && !e.target.closest('#aidDateFilterPopover')) closeAidDatePopover();
    });
    document.querySelectorAll('[data-aid-date-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.aidDatePreset;
        const now = new Date();
        const today = todayISO();
        if (preset === 'all') {
          aidDateRange = { from: '', to: '', preset: 'all' };
        } else if (preset === 'today') {
          aidDateRange = { from: today, to: today, preset: 'today' };
        } else if (preset === 'week') {
          const s = new Date(now);
          s.setDate(now.getDate() - now.getDay());
          aidDateRange = { from: s.toISOString().slice(0, 10), to: today, preset: 'week' };
        } else if (preset === 'month') {
          const s = new Date(now.getFullYear(), now.getMonth(), 1);
          aidDateRange = { from: s.toISOString().slice(0, 10), to: today, preset: 'month' };
        }
        aidDateFromEl.value = aidDateRange.from;
        aidDateToEl.value = aidDateRange.to;
        updateAidDateFilterLabel();
        closeAidDatePopover();
        renderAidView();
      });
    });
    document.getElementById('aidDateApplyBtn')?.addEventListener('click', () => {
      const from = formatIsoDate(toEnDigits(aidDateFromEl.value.trim()));
      const to = formatIsoDate(toEnDigits(aidDateToEl.value.trim()));
      if ((aidDateFromEl.value.trim() && !from) || (aidDateToEl.value.trim() && !to)) {
        showToast('أدخل التاريخ بصيغة YYYY-MM-DD', false);
        return;
      }
      aidDateRange = { from, to, preset: (!from && !to) ? 'all' : 'custom' };
      aidDateFromEl.value = from;
      aidDateToEl.value = to;
      updateAidDateFilterLabel();
      closeAidDatePopover();
      renderAidView();
    });
    document.getElementById('aidDateClearBtn')?.addEventListener('click', () => {
      aidDateRange = { from: '', to: '', preset: 'all' };
      aidDateFromEl.value = '';
      aidDateToEl.value = '';
      updateAidDateFilterLabel();
      closeAidDatePopover();
      renderAidView();
    });
    document.getElementById('printAidListBtn').addEventListener('click', () => {
      const list = getFilteredAidBatches();
      if (!list.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
      const rowsHtml = list.map((b, idx) => `<tr><td class="num-en text-center">${idx + 1}</td><td class="num-en">${escapeHtml(toEnDigits(b.date || '-'))}</td><td>${escapeHtml(b.description || '-')}</td><td>${escapeHtml(b.staff || '-')}</td><td>${escapeHtml(b.type || '-')}${b.amount ? ` (<span class="num-en">${escapeHtml(toEnDigits(b.amount))}</span>)` : ''}</td><td class="num-en text-center">${toEnDigits(String(b.recipientIds.size))}</td></tr>`).join('');
      const html = buildPrintDocumentHtml(
        'كشف سجل المساعدات',
        `إجمالي السجلات: <span class="num-en">${toEnDigits(String(list.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span>`,
        `<table><thead><tr><th class="text-center">#</th><th>التاريخ</th><th>تفاصيل المساعدة</th><th>المسلم / الجهة</th><th>النوع والقيمة</th><th class="text-center">المستفيدون</th></tr></thead><tbody>${rowsHtml}</tbody></table>`,
        { landscape: true, fontSize: '11.5px' }
      );
      openPrintWindow(html, `كشف_المساعدات_${todayISO()}.html`, showToast);
    });

    document.getElementById('addDonorBtn').addEventListener('click', () => openDonorModal());
    document.getElementById('donorSearchBtn').addEventListener('click', renderDonorsView);
    document.getElementById('donorSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderDonorsView(); } });
    document.getElementById('donorTypeFilter').addEventListener('change', renderDonorsView);
    document.getElementById('donorViewTableBtn').addEventListener('click', () => setDonorsViewMode('table'));
    document.getElementById('donorViewCardsBtn').addEventListener('click', () => setDonorsViewMode('cards'));
    document.getElementById('printDonorsBtn').addEventListener('click', () => {
      const list = getFilteredDonors();
      if (!list.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
      const counts = getDonorActivityCountsMap();
      const rowsHtml = list.map((d, idx) => `<tr><td class="num-en text-center">${idx + 1}</td><td>${escapeHtml(d.name)}</td><td>${escapeHtml(d.type || '-')}</td><td class="num-en">${escapeHtml(toEnDigits(d.phone || '-'))}</td><td class="num-en text-center">${toEnDigits(String(counts.get(d.id) || 0))}</td><td>${escapeHtml(d.address || '-')}</td></tr>`).join('');
      const html = buildPrintDocumentHtml(
        'كشف المانحين',
        `إجمالي السجلات: <span class="num-en">${toEnDigits(String(list.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span>`,
        `<table><thead><tr><th class="text-center">#</th><th>الاسم / الجهة المانحة</th><th>النوع</th><th>رقم الهاتف</th><th class="text-center">عدد المساهمات</th><th>العنوان</th></tr></thead><tbody>${rowsHtml}</tbody></table>`,
        { landscape: true, fontSize: '11.5px' }
      );
      openPrintWindow(html, `كشف_المانحين_${todayISO()}.html`, showToast, { openMsg: '' });
    });

    document.getElementById('wsSearchBtn').addEventListener('click', renderWorkshops);
    document.getElementById('wsSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderWorkshops(); } });
    const wsDateBtn = document.getElementById('wsDateFilterBtn');
    const wsDatePop = document.getElementById('wsDateFilterPopover');
    const wsDateFromEl = document.getElementById('wsDateFrom');
    const wsDateToEl = document.getElementById('wsDateTo');
    if (wsDatePop && wsDatePop.parentElement !== document.body) {
      document.body.appendChild(wsDatePop);
    }
    const positionWsDatePopover = () => {
      if (!wsDateBtn || !wsDatePop || wsDatePop.classList.contains('hidden')) return;
      const rect = wsDateBtn.getBoundingClientRect();
      const pad = 8;
      const gap = 6;
      const popW = Math.min(288, window.innerWidth - pad * 2);
      wsDatePop.style.width = `${popW}px`;
      let left = rect.left;
      if (left + popW > window.innerWidth - pad) left = window.innerWidth - popW - pad;
      if (left < pad) left = pad;
      wsDatePop.style.left = `${Math.round(left)}px`;
      const popH = wsDatePop.offsetHeight || 200;
      const top = (rect.bottom + gap + popH > window.innerHeight - pad && rect.top - gap - popH >= pad)
        ? rect.top - gap - popH
        : rect.bottom + gap;
      wsDatePop.style.top = `${Math.round(top)}px`;
    };
    wsDateBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAidDatePopover();
      const willOpen = wsDatePop.classList.contains('hidden');
      wsDatePop.classList.toggle('hidden', !willOpen);
      wsDateBtn.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) {
        wsDateFromEl.value = wsDateRange.from;
        wsDateToEl.value = wsDateRange.to;
        positionWsDatePopover();
        requestAnimationFrame(positionWsDatePopover);
      }
    });
    window.addEventListener('resize', positionWsDatePopover);
    window.addEventListener('scroll', () => {
      if (wsDatePop && !wsDatePop.classList.contains('hidden')) positionWsDatePopover();
    }, true);
    wsDatePop?.addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('click', (e) => {
      if (!wsDatePop || wsDatePop.classList.contains('hidden')) return;
      if (!e.target.closest('#wsDateFilterWrap') && !e.target.closest('#wsDateFilterPopover')) closeWsDatePopover();
    });
    document.querySelectorAll('[data-ws-date-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.wsDatePreset;
        const now = new Date();
        const today = todayISO();
        if (preset === 'all') {
          wsDateRange = { from: '', to: '', preset: 'all' };
        } else if (preset === 'today') {
          wsDateRange = { from: today, to: today, preset: 'today' };
        } else if (preset === 'week') {
          const s = new Date(now);
          s.setDate(now.getDate() - now.getDay());
          wsDateRange = { from: s.toISOString().slice(0, 10), to: today, preset: 'week' };
        } else if (preset === 'month') {
          const s = new Date(now.getFullYear(), now.getMonth(), 1);
          wsDateRange = { from: s.toISOString().slice(0, 10), to: today, preset: 'month' };
        }
        wsDateFromEl.value = wsDateRange.from;
        wsDateToEl.value = wsDateRange.to;
        updateWsDateFilterLabel();
        closeWsDatePopover();
        renderWorkshops();
      });
    });
    document.getElementById('wsDateApplyBtn')?.addEventListener('click', () => {
      const from = formatIsoDate(toEnDigits(wsDateFromEl.value.trim()));
      const to = formatIsoDate(toEnDigits(wsDateToEl.value.trim()));
      if ((wsDateFromEl.value.trim() && !from) || (wsDateToEl.value.trim() && !to)) {
        showToast('أدخل التاريخ بصيغة YYYY-MM-DD', false);
        return;
      }
      wsDateRange = { from, to, preset: (!from && !to) ? 'all' : 'custom' };
      wsDateFromEl.value = from;
      wsDateToEl.value = to;
      updateWsDateFilterLabel();
      closeWsDatePopover();
      renderWorkshops();
    });
    document.getElementById('wsDateClearBtn')?.addEventListener('click', () => {
      wsDateRange = { from: '', to: '', preset: 'all' };
      wsDateFromEl.value = '';
      wsDateToEl.value = '';
      updateWsDateFilterLabel();
      closeWsDatePopover();
      renderWorkshops();
    });
    document.getElementById('wsViewTableBtn').addEventListener('click', () => setWorkshopViewMode('table'));
    document.getElementById('wsViewCardsBtn').addEventListener('click', () => setWorkshopViewMode('cards'));
    document.getElementById('printWorkshopsListBtn').addEventListener('click', () => {
      const list = getFilteredWorkshops();
      if (!list.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
      const rowsHtml = list.map((w, idx) => {
        const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : (w.attendeeCount || 0);
        return `<tr><td class="num-en text-center">${idx + 1}</td><td class="num-en">${escapeHtml(toEnDigits(w.date || '-'))}</td><td>${escapeHtml(w.title || '-')}</td><td>${escapeHtml(w.trainer || '-')}</td><td>${escapeHtml(w.location || 'قاعة الجمعية')}</td><td class="num-en text-center">${toEnDigits(String(count))}</td></tr>`;
      }).join('');
      const html = buildPrintDocumentHtml(
        'كشف التدريب',
        `إجمالي السجلات: <span class="num-en">${toEnDigits(String(list.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span>`,
        `<table><thead><tr><th class="text-center">#</th><th>التاريخ</th><th>اسم التدريب / النشاط</th><th>المدرب / الجهة</th><th>المكان</th><th class="text-center">الحضور</th></tr></thead><tbody>${rowsHtml}</tbody></table>`,
        { landscape: true, fontSize: '11.5px', heading: 'منصة التمكين المجتمعي - كشف التدريب' }
      );
      openPrintWindow(html, `كشف_التدريب_${todayISO()}.html`, showToast);
    });

    // Lazy modal event binders
    registerModalBinder('lookupItemModal', () => {
      document.getElementById('lookupItemForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (state.role !== 'admin') return;
        const cat = document.getElementById('lkpCategory').value;
        const val = document.getElementById('lkpValue').value.trim();
        const editIdx = parseInt(document.getElementById('lkpEditIndex').value, 10);
        const origCat = document.getElementById('lkpOrigCat').value;
        if (!val) return;
        const oldVal = state.customLookups[origCat]?.[editIdx];
        const save = () => {
          if (oldVal !== undefined && state.customLookups[origCat]?.[editIdx] !== oldVal) { showToast('تغيّر البند أثناء الانتظار. أعد فتحه للتعديل.', false); return; }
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
            renderBeneficiaries(); renderAidView(); renderWorkshops(); renderNeedyView(); renderDonorsView(); renderDashboard(); shared.runAdvancedReport();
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
    });

    registerModalBinder('aidTemplateModal', () => {
      document.getElementById('aidTemplateForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (state.role !== 'admin') return;
        const editId = document.getElementById('tplEditId').value;
        const payload = {
          name: document.getElementById('tplName').value.trim(),
          date: document.getElementById('tplDate').value,
          type: document.getElementById('tplType').value,
          amount: toEnDigits(document.getElementById('tplAmount').value.trim()),
          notes: document.getElementById('tplNotes').value.trim()
        };
        if (editId === 'new') { state.aidTemplates.push({ id: 'TPL-' + Date.now(), ...payload }); showToast('تمت إضافة تصنيف المساعدة'); }
        else {
          const idx = state.aidTemplates.findIndex(t => t.id === editId);
          if (idx !== -1) {
            const oldName = state.aidTemplates[idx].name;
            state.aidTemplates[idx] = { ...state.aidTemplates[idx], ...payload };
            if (oldName && oldName !== payload.name) { state.aidRecords.forEach(a => { if (a.description === oldName) a.description = payload.name; }); renderAidView(); shared.runAdvancedReport(); }
            showToast('تم تعديل التصنيف وتحديث السجلات');
          }
        }
        persistAll(); closeModal('aidTemplateModal'); renderAddons(); renderDashboard();
      });
    });

    registerModalBinder('trainerModal', () => {
      document.getElementById('trainerForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (state.role !== 'admin') return;
        const editId = document.getElementById('trnEditId').value;
        const payload = {
          name: document.getElementById('trnName').value.trim(),
          specialty: document.getElementById('trnSpecialty').value.trim(),
          phone: toEnDigits(document.getElementById('trnPhone').value.trim()),
          notes: document.getElementById('trnNotes').value.trim()
        };
        if (editId === 'new') { state.trainers.push({ id: 'TRN-' + Date.now(), ...payload }); showToast('تمت إضافة المدرب'); }
        else {
          const idx = state.trainers.findIndex(tr => tr.id === editId);
          if (idx !== -1) {
            const oldName = state.trainers[idx].name;
            state.trainers[idx] = { ...state.trainers[idx], ...payload };
            if (oldName && oldName !== payload.name) { state.workshops.forEach(w => { if (w.trainer === oldName) w.trainer = payload.name; }); renderWorkshops(); }
            showToast('تم تعديل بيانات المدرب وتحديث الورش');
          }
        }
        persistAll(); closeModal('trainerModal'); renderAddons(); renderDashboard();
      });
    });

    registerModalBinder('needyDifficultyModal', () => {
      document.getElementById('needyConfirmSendBtn')?.addEventListener('click', async () => {
        const managerId = getActiveManagerId();
        const ids = Array.from(new Set((state.needyPendingSendIds || []).map(normalizeAidRecipientId).filter(Boolean)))
          .filter(nid => {
            const b = registrantInWorkspace(nid, managerId);
            return b && b.beneficiaryStatus === 'active';
          });
        if (!ids.length) { showToast('يُسمح بإدراج مستفيدي المخيم فقط من كشف المسجلين', false); return; }
        const difficultyField = document.getElementById('needySendDifficultySelect');
        const difficultyLevel = difficultyField.value.trim();
        if (!difficultyLevel) {
          difficultyField.focus();
          return showToast('اختر درجة الصعوبة أولاً', false);
        }
        const addedDate = todayISO();
        if (state.role !== 'admin') {
          const actor = state.currentUser;
          if (!actor) return;
          const request = {
            id: 'REQ-' + crypto.randomUUID(), managerId, requestType: 'add_to_needy',
            nationalId: ids.join(','), oldData: null, newData: { nationalIds: ids, difficultyLevel },
            submittedById: actor.id, submittedByName: actor.fullName, submittedAt: nowDateTimeEn(),
            status: 'pending', reviewedByName: '', reviewedAt: '', reviewNote: ''
          };
          state.pendingRequests.unshift(request);
          recordAuditLog('إضافة', 'الطلبات المعلقة', request.id, 'طلب إدراج أسر في الحالات');
          state.needyPendingSendIds = [];
          state.selectedBeneficiaryIds.clear();
          persistAll();
          closeModal('needyDifficultyModal');
          renderBeneficiaries();
          updatePendingBadges();
          showToast('تم إرسال طلب إدراج الأسر إلى المدير للمراجعة');
          return;
        }
        const entriesById = new Map(state.needyFamilies.filter(entry =>
          (entry.managerId || 'main') === managerId).map(entry => [normalizeAidRecipientId(entry.nationalId), entry]));
        const writes = ids.map(nationalId => {
          let entry = entriesById.get(nationalId);
          if (!entry) { entry = { nationalId, addedDate }; state.needyFamilies.push(entry); entriesById.set(nationalId, entry); }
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
        if (queued.every(Boolean)) showToast(`تم إرسال ${ids.length} أسرة إلى شاشة الحالات`);
        else showToast('تم تحديث الحالات محليًا وتعذرت جدولة بعض السجلات للمزامنة', false);
      });
    });

    registerModalBinder('trainingNominateModal', () => {
      document.getElementById('trNomExistingWsSelect')?.addEventListener('change', (e) => {
        const fields = document.getElementById('trNomNewWsFields');
        fields.disabled = e.target.value !== '__new__';
        fields.classList.toggle('hidden', fields.disabled);
      });
      document.getElementById('trainingNominateForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const nomManagerId = getActiveManagerId();
        const uniqueNomIds = Array.from(new Set((trainingNominateIds || []).map(normalizeAidRecipientId).filter(Boolean)))
          .filter(nid => {
            const b = registrantInWorkspace(nid, nomManagerId);
            return b && b.beneficiaryStatus === 'active';
          });
        if (!uniqueNomIds.length) { showToast('يُسمح بترشيح مستفيدي المخيم فقط من كشف المسجلين', false); return; }
        const wsVal = document.getElementById('trNomExistingWsSelect').value;
        const isNew = wsVal === '__new__';
        let payload = { nationalIds: [...uniqueNomIds] };
        if (isNew) {
          const title = document.getElementById('trNomTitle').value.trim();
          const trainer = document.getElementById('trNomTrainer').value.trim();
          const date = document.getElementById('trNomDate').value;
          if (!date) return showToast('أكمل تاريخ تنفيذ التدريب', false);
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
            requestType: 'add_to_training', nationalId: uniqueNomIds.join(','), oldData: null, newData: payload,
            submittedById: actor.id, submittedByName: actor.fullName, submittedAt: nowDateTimeEn(),
            status: 'pending', reviewedByName: '', reviewedAt: '', reviewNote: ''
          };
          state.pendingRequests.unshift(req);
          recordAuditLog('إضافة', 'الطلبات المعلقة', payload.title, `ترشيح (${toEnDigits(String(uniqueNomIds.length))}) متدرب لتدريب (${payload.title}) بانتظار موافقة المدير`);
          state.selectedBeneficiaryIds.clear(); state.selectedNeedyIds.clear();
          persistAll(); closeModal('trainingNominateModal'); renderBeneficiaries(); renderNeedyView(); updatePendingBadges();
          if (state.currentTab === 'my-requests') renderMyRequestsView();
          showToast('تم إرسال طلب الترشيح للتدريب إلى المدير للمراجعة');
          return;
        }

        if (payload.existingWorkshopId) {
          const w = state.workshops.find(x => x.id === payload.existingWorkshopId);
          if (w) {
            const set = new Set((w.attendeeIds || []).map(normalizeAidRecipientId).filter(Boolean));
            uniqueNomIds.forEach(nid => set.add(nid));
            w.attendeeIds = Array.from(set);
            w.attendeeCount = w.attendeeIds.length;
          }
        } else {
          state.workshops.push({
            id: 'WS-' + Date.now(), title: payload.title, trainer: payload.trainer, date: payload.date,
            location: payload.location, donorId: resolveOrAddDonor(payload.donorRaw),
            attendeeCount: uniqueNomIds.length, attendeeIds: [...uniqueNomIds]
          });
        }
        recordAuditLog('إضافة', 'التدريب', payload.title, `إدراج (${toEnDigits(String(trainingNominateIds.length))}) متدرب في تدريب: ${payload.title}`);
        ensureWorkshopInAddons(payload.trainer, payload.location, payload.title);
        state.selectedBeneficiaryIds.clear(); state.selectedNeedyIds.clear();
        persistAll(); closeModal('trainingNominateModal'); renderBeneficiaries(); renderNeedyView(); renderWorkshops(); renderDashboard();
        showToast('تم إدراج المحددين في التدريب بنجاح');
      });
    });

    registerModalBinder('aidModal', () => {
      document.getElementById('aidTemplateQuickSelect')?.addEventListener('change', (e) => {
        const val = normAr(e.target.value || '');
        if (!val) return;
        const t = state.aidTemplates.find(x => normAr(x.name || '') === val);
        if (!t) return;
        const isEditing = (document.getElementById('aidEditId')?.value || 'new') !== 'new';
        const typeEl = document.getElementById('aidType');
        const amountEl = document.getElementById('aidAmount');
        const dateEl = document.getElementById('aidDate');
        const notesEl = document.getElementById('aidNotes');
        if (!isEditing || !typeEl.value.trim()) typeEl.value = t.type || typeEl.value;
        if (!isEditing || !amountEl.value.trim()) amountEl.value = t.amount || '';
        if (!isEditing || !dateEl.value.trim()) dateEl.value = t.date || todayISO();
        if (!isEditing || !notesEl.value.trim()) notesEl.value = t.notes || '';
      });
      document.getElementById('aidForm')?.addEventListener('submit', saveAid);
      document.getElementById('aidOpenPickerBtn')?.addEventListener('click', () => openNamesPicker('aid'));
    });

    const bindRecordActions = (prefix, modalId, { getActiveId, onPrint, onEdit, onDelete }) => {
      document.getElementById(`${prefix}MenuPrintBtn`)?.addEventListener('click', () => {
        onPrint();
      });
      document.getElementById(`${prefix}MenuEditBtn`)?.addEventListener('click', () => {
        if (state.role !== 'admin') return;
        const activeId = getActiveId();
        if (!activeId) return;
        closeModal(modalId);
        onEdit(activeId);
        const [editor, restore] = {
          aid: ['aidModal', viewAidCard],
          ws: ['workshopModal', viewWorkshopDetails],
          donor: ['donorModal', viewDonorDetails]
        }[prefix];
        shared.returnOnBack(editor, () => restore(activeId));
      });
      document.getElementById(`${prefix}MenuDeleteBtn`)?.addEventListener('click', () => {
        if (state.role !== 'admin') return;
        const activeId = getActiveId();
        if (!activeId) return;
        onDelete(activeId);
      });
    };

    registerModalBinder('aidViewModal', () => {
      bindRecordActions('aid', 'aidViewModal', {
        getActiveId: () => state.viewingAidId,
        onPrint: () => printModalCard('aidViewModal', 'توثيق تسليم المساعدة'),
        onEdit: (id) => openAidModal(null, id),
        onDelete: (id) => requestDeleteAid(id),
      });
    });

    registerModalBinder('donorModal', () => {
      document.getElementById('donorForm')?.addEventListener('submit', saveDonor);
    });

    registerModalBinder('donorViewModal', () => {
      bindRecordActions('donor', 'donorViewModal', {
        getActiveId: () => state.viewingDonorId,
        onPrint: () => printModalCard('donorViewModal', 'بطاقة بيانات المانح'),
        onEdit: (id) => openDonorModal(id),
        onDelete: (id) => {
          closeModal('donorViewModal');
          handleOperationsAction('delete-donor', id);
        },
      });
    });

    registerModalBinder('workshopModal', () => {
      document.getElementById('wsOpenPickerBtn')?.addEventListener('click', () => openNamesPicker('workshop'));
      document.getElementById('workshopForm')?.addEventListener('submit', saveWorkshop);
    });

    registerModalBinder('workshopViewModal', () => {
      bindRecordActions('ws', 'workshopViewModal', {
        getActiveId: () => state.viewingWorkshopId,
        onPrint: () => printModalCard('workshopViewModal', 'توثيق التدريب'),
        onEdit: (id) => openWorkshopModal(id),
        onDelete: (id) => requestDeleteWorkshop(id),
      });
    });

    registerModalBinder('namesPickerModal', () => {
      const input = document.getElementById('pickerSearchInput');
      function runSearch(force) {
        const raw = input.value || '';
        batchMode = Boolean(force && raw.trim()) || /[\n\t|،,؛;]/.test(raw);
        renderPickerTable();
      }
      input.addEventListener('input', e => runSearch(e.inputType === 'insertFromPaste'));
      input.addEventListener('paste', () => {
        setTimeout(() => {
          excludedIds.clear();
          lastPickerBatchKey = '';
          runSearch(true);
        }, 0);
      });
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          runSearch(true);
        }
      });
      document.getElementById('pickerSearchBtn').addEventListener('click', () => runSearch(true));
      document.getElementById('pickerClearSearchBtn').addEventListener('click', () => {
        input.value = '';
        input.style.height = '';
        batchMode = false;
        lastPickerBatchKey = '';
        excludedIds.clear();
        renderPickerTable();
        input.focus();
      });
      document.getElementById('pickerSelectAllBtn').addEventListener('click', () => {
        currentPageChoices.forEach(id => {
          excludedIds.delete(id);
          selectRecipient(id, true);
        });
        renderPickerTable();
      });
      document.getElementById('pickerSelectEveryBtn')?.addEventListener('click', () => {
        visibleChoices.forEach(id => {
          excludedIds.delete(id);
          selectRecipient(id, true);
        });
        renderPickerTable();
      });
      document.getElementById('pickerClearAllBtn').addEventListener('click', () => {
        Array.from(state.pickerTempSet).forEach(id => selectRecipient(id, false));
        if (batchMode) visibleExactChoices.forEach(id => excludedIds.add(id));
        renderPickerTable();
      });
      document.getElementById('pickerConfirmBtn')?.addEventListener('click', () => {
        const eligible = new Set(pickerPool().map(b => normalizeAidRecipientId(b.nationalId)).filter(Boolean));
        const initial = new Set(Array.from(state.pickerInitialSelected || []).map(normalizeAidRecipientId).filter(Boolean));
        for (const id of state.pickerTempSet) {
          const normId = normalizeAidRecipientId(id);
          if (!eligible.has(normId) && !initial.has(normId)) {
            selectRecipient(normId,false);
            renderPickerTable();
            showToast('تغيرت أهلية أحد الأسماء. راجع التحديد مجدداً.', false);
            return;
          }
        }
        if (state.pickerTarget === 'workshop') {
          state.wsSelectedIds = new Set(Array.from(state.pickerTempSet).map(normalizeAidRecipientId).filter(Boolean));
          document.getElementById('wsAttendeeCount').value = state.wsSelectedIds.size;
          document.getElementById('wsSelectedCountText').textContent = String(state.wsSelectedIds.size);
        } else if (state.pickerTarget === 'aid') {
          state.aidSelectedIds = new Set(Array.from(state.pickerTempSet).map(normalizeAidRecipientId).filter(Boolean));
          document.getElementById('aidBeneficiaryCount').value = state.aidSelectedIds.size;
          document.getElementById('aidSelectedCountText').textContent = String(state.aidSelectedIds.size);
        } else {
          const ids = Array.from(new Set(Array.from(state.pickerTempSet).map(normalizeAidRecipientId).filter(Boolean)));
          if (!ids.length) { showToast('يرجى اختيار أسرة واحدة على الأقل', false); return; }
          closeModal('namesPickerModal');
          mountModal('needyDifficultyModal');
          state.needyPendingSendIds = ids;
          const count = document.getElementById('needyPendingCount');
          if (count) count.textContent = String(ids.length);
          openModal('needyDifficultyModal');
          shared.returnOnBack('needyDifficultyModal', () => {
            state.needyPendingSendIds = [];
            renderPickerTable();
            openModal('namesPickerModal');
          });
          return;
        }
        closeModal('namesPickerModal');
      });
    });
  }

  return {
    bindOperationsEvents, handleOperationShortcuts, handleOperationsAction, handleOperationsSelectionChange,
    difficultyBadge, dropdownManager, renderBeneficiaryOperationsHistory, ensureAidInAddons, ensureWorkshopInAddons, getDonorActivityCount,
    getDonorActivityCountsMap, getFilteredAidBatches, getFilteredDonors, getFilteredWorkshops,
    pickerWorkspace, pickerPool, selectRecipient, isPickerExcluded: id => excludedIds.has(id), renderAddons, renderAidView, renderDonorsView, renderNeedyView,
    renderPickerTable, renderWorkshops, resolveOrAddDonor, setAidViewMode, setDonorsViewMode,
    setNeedyViewMode, setWorkshopViewMode, syncAddonsQuickInputs, syncDonorDropdowns,
  };
};
