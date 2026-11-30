// Manager field operations
window.__tamkeenModules = window.__tamkeenModules || {};
window.__tamkeenModules.operations = function createTamkeenOperations(shared) {
      'use strict';

      const {
        state, DEFAULT_LOOKUPS, WELCOME_CONFIG, bindLiveListSearch, clearPersonSelections, closeModal,
        deleteRecordFromCloud, escapeHtml, fillDatalist, formatIsoDate, getActiveManagerId, getListPage,
        getManagerFilterValue, getResponsiveViewMode, getWorkspaceUniqueValues, normAr, nowDateTimeEn, openConfirmModal, openModal,
        openWelcomeModal, persistAll, printModalCard, readFamilyCount, recordAuditLog, registrantInWorkspace,
        renderBeneficiaries, renderDashboard, renderManagerBadge, renderMyRequestsView, renderPagedMarkup, renderThreeDotsBtn,
        selectedRegistrantIdsForWorkspace, selfRegPickerKey, showToast, syncAllDynamicDropdowns,
        syncRecordToCloud, toCloudRow, toEnDigits, todayISO, updatePendingBadges,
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

      function getDonorActivityCount(donorId) {
        const aidKeys = new Set();
        state.aidRecords.filter(a => a.donorId === donorId).forEach(a => aidKeys.add(a.batchId || `${a.date}|${a.type}|${a.description}`));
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
        const tbody = document.getElementById('donorsTableBody');
        const cards = document.getElementById('donorsCardsContainer');
        const noMsg = document.getElementById('noDonorsMsg');
        const { rows: pageList, startIndex: startIdx } = getListPage('donorPaginationBar', list, renderDonorsView);
        if (!list.length) {
          tbody.innerHTML = ''; cards.innerHTML = ''; noMsg.classList.remove('hidden'); return;
        }
        noMsg.classList.add('hidden');

        const showTable = state.donorsViewMode === 'table';
        tbody.innerHTML = showTable ? pageList.map((d, idx) => {
          const contribCount = getDonorActivityCount(d.id);
          const actions = [];
          if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-donor', id: d.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-donor', id: d.id }); }
          return `
            <tr class="hover:bg-slate-50/70 transition">
              <td class="p-3.5 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
              <td class="p-3.5 text-slate-900"><div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="view-donor" data-id="${escapeHtml(d.id)}" class="text-purple-700 hover:text-purple-900 text-right">${escapeHtml(d.name)}</button>${renderManagerBadge(d.managerId)}</div></td>
              <td class="p-3.5 text-slate-700">${escapeHtml(d.type || '-')}</td>
              ${state.role === 'admin' ? `<td class="p-3.5 num-en text-slate-700">${escapeHtml(toEnDigits(d.phone || '-'))}</td>` : ''}
              <td class="p-3.5 text-slate-700"><span class="num-en">${toEnDigits(String(contribCount))}</span> مساهمة</td>
              <td class="p-3.5 text-center">${renderThreeDotsBtn(actions)}</td>
            </tr>`;
        }).join('') : '';

        cards.innerHTML = !showTable ? pageList.map(d => {
          const contribCount = getDonorActivityCount(d.id);
          const actions = [];
          if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-donor', id: d.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-donor', id: d.id }); }
          return `
            <div data-action="view-donor" data-id="${escapeHtml(d.id)}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-purple-500 shadow-sm p-3.5 flex flex-col justify-between hover:border-purple-400 transition">
              <div class="flex items-start justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5"><h4 class="text-slate-900 text-sm leading-snug">${escapeHtml(d.name)} <span class="text-xs text-slate-500">(${escapeHtml(d.type || '-')})</span></h4>${renderManagerBadge(d.managerId)}</div>
                ${renderThreeDotsBtn(actions)}
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 mt-2">
                ${state.role === 'admin' ? `<span>الهاتف: <span class="num-en">${escapeHtml(toEnDigits(d.phone || '-'))}</span></span>` : ''}
                <span>عدد المساهمات: <span class="num-en">${toEnDigits(String(contribCount))}</span></span>
              </div>
            </div>`;
        }).join('') : '';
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

      function getAidBatches(manager) {
        const map = new Map();
        state.aidRecords.forEach(a => {
          const managerId = String(a.managerId || 'main');
          if (manager && managerId !== manager) return;
          const src = a.sourceType || 'direct';
          const key = JSON.stringify([managerId, a.date, a.type, a.description, src]);
          if (!map.has(key)) {
            map.set(key, {
              id: a.id,
              managerId,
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
        const manager = getManagerFilterValue('aidUserFilter');
        return getAidBatches(manager).filter(b => {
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
                <td class="p-3.5 text-center">${renderThreeDotsBtn(actions)}</td>
              </tr>`;
          }).join('');
          updateNeedySelectionUI();
        } else {
          tblWrap.classList.add('hidden'); cards.classList.remove('hidden');
          tbody.replaceChildren();
          cards.innerHTML = pageList.map(b => {
            const actions = [];
            if (state.role === 'admin') { actions.push({ type: 'edit', label: 'تعديل', action: 'edit-aid', id: b.id }); actions.push({ type: 'delete', label: 'حذف', action: 'delete-aid', id: b.id }); }
            return `
              <div data-action="view-aid-card" data-id="${escapeHtml(b.id)}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-sky-500 shadow-sm p-3.5 flex flex-col justify-between hover:border-sky-400 transition">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="flex flex-wrap items-center gap-1.5"><h4 class="text-slate-800 text-sm leading-snug">${escapeHtml(b.aidName || b.description)}</h4>${renderAidSourceTag(b.sourceType)}${renderManagerBadge(b.managerId)}</div>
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
        renderPagedMarkup('aidRecipientsPaginationBar', listEl, recipients, (page, startIndex) => `
          <div class="max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table class="w-full text-right text-xs">
              <thead class="bg-sky-50 text-sky-900 font-bold border-b border-sky-100">
                <tr><th class="p-2.5 w-10 text-center">#</th><th class="p-2.5">الاسم الكامل</th><th class="p-2.5 text-center">رقم الهوية</th><th class="p-2.5 text-center">رقم الهاتف</th></tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${page.map((r, idx) => {
                  const b = registrantInWorkspace(r.nationalId, r.managerId || "main");
                  const phone = r.beneficiaryPhone ? toEnDigits(r.beneficiaryPhone) : (b && b.phone ? toEnDigits(b.phone) : '-');
                  return `
                  <tr class="hover:bg-slate-50">
                    <td class="p-2.5 text-center text-slate-500 font-bold num-en">${startIndex + idx + 1}</td>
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
          </div>`, id);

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

      function saveAid(e) {
        e.preventDefault();
        if (state.aidSelectedIds.size === 0) { showToast('يرجى اختيار مستفيد واحد على الأقل من زر إدارة واختيار الأسماء', false); return; }
        const editId = document.getElementById('aidEditId').value;
        const previous = state.role === 'admin' && state.aidRecords.find(a => a.id === editId);
        const removedCount = previous
          ? getAidBatchRecipients(previous).filter(row => !state.aidSelectedIds.has(row.nationalId)).length
          : 0;
        if (removedCount > 0) {
          openConfirmModal('تأكيد إزالة المستفيدين', `سيتم إزالة ${removedCount} مستفيد من سجل هذه المساعدة. هل تريد المتابعة؟`, () => saveAidChanges(editId));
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
        const fields = { type, date, aidName, templateId, description, amount, staff, donorId, notes, sourceType: orig?.sourceType || 'direct', managerId };
        const selectedToAdd = new Set(selectedList);
        const savedRows = [];
        if (orig) {
          const oldBatch = new Set(state.aidRecords.filter(row => sameAidBatch(row, orig)));
          state.aidRecords = state.aidRecords.filter(row => {
            if (!oldBatch.has(row)) return true;
            if (!state.aidSelectedIds.has(row.nationalId)) {
              deleteRecordFromCloud('aid_records', 'id', row.id);
              return false;
            }
            selectedToAdd.delete(row.nationalId);
            const beneficiary = registrantInWorkspace(row.nationalId, managerId);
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
          Array.from(selectedToAdd).forEach((nid, i) => {
            const b = registrantInWorkspace(nid, managerId);
            if (!b) return;
            const row = { ...fields, id: `AID-${Date.now()}-${i}`, nationalId: b.nationalId, beneficiaryName: b.fullName, beneficiaryPhone: toEnDigits(b.phone || '') };
            state.aidRecords.push(row);
            savedRows.push(row);
          });
          showToast(orig ? `تم تحديث المساعدة (${savedRows.length} مستفيد)` : `تم تسجيل المساعدة لـ ${savedRows.length} مستفيد بنجاح`);
        }
        recordAuditLog(editId === 'new' ? 'إضافة' : 'تعديل', 'المساعدات', description, `${editId === 'new' ? 'تسجيل' : 'تعديل'} مساعدة (${description}) لـ ${selectedList.length} مستفيد`);
        savedRows.forEach(row => syncRecordToCloud('aid_records', row, 'id'));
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

      // Training and workshops
      function setWorkshopViewMode(mode, render = true) {
        state.workshopViewMode = mode;
        const cardsBtn = document.getElementById('wsViewCardsBtn'), tableBtn = document.getElementById('wsViewTableBtn');
        if (mode === 'table') { tableBtn.className = 'app-btn-sm btn-active-amber'; cardsBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        else { cardsBtn.className = 'app-btn-sm btn-active-amber'; tableBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        if (render) renderWorkshops();
      }

      function getFilteredWorkshops() {
        const search = normAr(document.getElementById('wsSearchInput').value || '');
        const manager = getManagerFilterValue('workshopsUserFilter');
        return state.workshops.filter(w => {
          if (manager && String(w.managerId || 'main') !== manager) return false;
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
                <td class="p-3.5 text-center">${renderThreeDotsBtn(actions)}</td>
              </tr>`;
          }).join('');
        } else {
          tableWrapper.classList.add('hidden'); grid.classList.remove('hidden');
          tbody.replaceChildren();
          grid.innerHTML = pageList.map(w => {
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
                  <div class="flex flex-wrap items-center gap-1.5 mb-1.5"><h4 class="font-bold text-slate-800 text-sm leading-snug">${escapeHtml(w.title)}</h4>${renderManagerBadge(w.managerId)}</div>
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
        if (removedCount > 0) {
          openConfirmModal('تأكيد إزالة المشاركين', `سيتم إزالة ${removedCount} من المشاركين من سجل حضور هذا التدريب. هل تريد المتابعة؟`, () => saveWorkshopChanges(editId));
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
        renderPagedMarkup('workshopAttendeesPaginationBar', listEl, w.attendeeIds || [], (page, startIndex) => !page.length ?
          '<div class="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-400 text-xs text-center">لا توجد أسماء مرفقة لهذا التدريب.</div>' : `
            <div class="max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table class="w-full text-right text-xs">
                <thead class="bg-amber-50 text-amber-900 font-bold border-b border-amber-100"><tr><th class="p-2.5 w-10 text-center">#</th><th class="p-2.5">الاسم الكامل</th><th class="p-2.5 text-center">رقم الهوية</th><th class="p-2.5 text-center">رقم الهاتف</th></tr></thead>
                <tbody class="divide-y divide-slate-100">
                  ${page.map((attId, idx) => {
                    const b = registrantInWorkspace(attId, w.managerId || "main");
                    const attSnap = Array.isArray(w.attendees) ? w.attendees.find(a => a.nationalId === attId) : null;
                    const savedPhone = (attSnap && attSnap.phone) || (w.attendeePhones && w.attendeePhones[attId]) || '';
                    const phone = savedPhone ? toEnDigits(savedPhone) : (b && b.phone ? toEnDigits(b.phone) : '-');
                    const savedName = (attSnap && attSnap.fullName) || (w.attendeeNames && w.attendeeNames[attId]) || '';
                    const displayName = b ? escapeHtml(b.fullName) : `${savedName ? escapeHtml(savedName) : `مستفيد (${escapeHtml(attId)})`} <span class="text-[11px] text-rose-600">(محذوف من السجل)</span>`;
                    return `<tr class="hover:bg-slate-50"><td class="p-2.5 text-center text-slate-500 font-bold num-en">${startIndex + idx + 1}</td><td class="p-2.5 font-bold text-slate-800">${displayName}</td><td class="p-2.5 text-center"><button type="button" data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey({nationalId: attId, managerId: w.managerId}))}" class="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg font-extrabold text-xs num-en transition">${escapeHtml(attId)}</button></td><td class="p-2.5 text-center"><span class="inline-block px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg font-extrabold text-xs num-en">${escapeHtml(phone)}</span></td></tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>`, id);

        openModal('workshopViewModal');
      }

      // Names picker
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
        const { rows: pageList } = getListPage('pickerPaginationBar', list, renderPickerTable, state.pickerTarget);
        const tbody = document.getElementById('pickerTableBody');
        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="5" class="p-6 text-center text-slate-400">لا توجد أسماء مطابقة.</td></tr>';
        } else {
          tbody.innerHTML = pageList.map(b => {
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

      // Needy cases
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
        const manager = getManagerFilterValue('needyUserFilter');

        const beneficiaries = new Map(state.beneficiaries.map(row => [selfRegPickerKey(row), row]));
        const items = state.needyFamilies
          .map(n => {
            if (manager && String(n.managerId || 'main') !== manager) return null;
            const b = beneficiaries.get(selfRegPickerKey(n));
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
            if (state.role === 'admin') actions.push({ type: 'delete', label: 'إزالة من القائمة', action: 'delete-needy', id: nationalId });
            return `
              <tr class="hover:bg-slate-50 transition text-xs ${state.selectedNeedyIds.has(b.nationalId) ? 'bg-rose-50/50' : ''}">
                <td class="p-3.5 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
                <td class="p-3 text-center"><input type="checkbox" data-action="select-needy" data-id="${escapeHtml(b.nationalId)}" ${state.selectedNeedyIds.has(b.nationalId) ? 'checked' : ''} class="rounded text-rose-600 focus:ring-rose-500"></td>
                <td class="p-3.5"><span class="font-extrabold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200 num-en">${escapeHtml(b.nationalId)}</span></td>
                <td class="p-3.5 font-bold text-slate-900"><div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(b))}" class="text-rose-700 hover:underline text-right">${escapeHtml(b.fullName)}</button>${renderManagerBadge(managerId)}</div></td>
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
          tbody.replaceChildren();
          cards.innerHTML = pageList.map(({ nationalId, difficultyLevel, managerId, b }) => {
            const actions = [];
            if (state.role === 'admin') actions.push({ type: 'delete', label: 'إزالة من القائمة', action: 'delete-needy', id: nationalId });
            return `
              <div data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(b))}" class="cursor-pointer bg-white/90 rounded-2xl border border-slate-200/80 border-t-4 border-t-rose-500 shadow-sm p-4 flex flex-col justify-between space-y-2.5 text-xs">
                <div>
                  <div class="flex items-start justify-between gap-2 mb-2">
                    <div class="flex items-center gap-2">
                      <input type="checkbox" data-action="select-needy" data-id="${escapeHtml(b.nationalId)}" ${state.selectedNeedyIds.has(b.nationalId) ? 'checked' : ''} class="rounded text-rose-600 focus:ring-rose-500 mt-0.5">
                      <div class="flex flex-wrap items-center gap-1.5"><h4 class="text-slate-900 text-sm">${escapeHtml(b.fullName)} <span class="text-xs text-slate-600 num-en">(${escapeHtml(b.nationalId)})</span></h4>${renderManagerBadge(managerId)}</div>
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

      // Addons
      const LOOKUP_CAT_LABELS = {
        health: 'الحالة الصحية',
        education: 'المستوى التعليمي',
        aidType: 'نوع المساعدة',
        marital: 'الحالة الاجتماعية',
        difficulty: 'درجات الصعوبة',
        location: 'أماكن التدريب'
      };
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

      // Operational reports
      function setReportViewMode(mode, render = true) {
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
        if (render && state.currentTab === 'records' && state.recordsSection === 'reports') renderReportViews(state.filteredReportResults);
      }

      function highlightReportCard(cardKey) {
        state.activeReportCard = cardKey;
        document.querySelectorAll('.rep-kpi-card').forEach(btn => {
          const isMatch = btn.dataset.repCard === cardKey;
          btn.setAttribute('aria-pressed', String(isMatch));
        });
      }

      function runAdvancedReport() {
        if (state.currentTab !== 'records' || state.recordsSection !== 'reports') return;
        const dateFrom = document.getElementById('repDateFrom').value, dateTo = document.getElementById('repDateTo').value;
        const serviceFilter = document.getElementById('repFilterService').value;
        const donorFilter = (document.getElementById('repDonorFilter') && document.getElementById('repDonorFilter').value) || 'all';
        const minFam = parseInt(document.getElementById('repFamilyMin').value, 10), maxFam = parseInt(document.getElementById('repFamilyMax').value, 10);
        const customQuery = normAr(document.getElementById('repCustomQuery').value || '');
        const isDateInRange = (d) => (!d ? false : (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo));
        const aidById = new Map();
        const workshopsById = new Map();
        const indexRecord = (index, id, row) => {
          if (!index.has(id)) index.set(id, []);
          index.get(id).push(row);
        };
        for (const aid of state.aidRecords) indexRecord(aidById, aid.nationalId, aid);
        for (const workshop of state.workshops) {
          if (!Array.isArray(workshop.attendeeIds)) continue;
          for (const id of new Set(workshop.attendeeIds)) indexRecord(workshopsById, id, workshop);
        }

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
        document.getElementById('repCardAided').textContent = String(contextMatches.filter(b => aidById.get(b.nationalId)?.some(a => isDateInRange(a.date))).length);
        document.getElementById('repCardTrained').textContent = String(contextMatches.filter(b => workshopsById.get(b.nationalId)?.some(w => isDateInRange(w.date))).length);
        document.getElementById('repCardHealth').textContent = String(contextMatches.filter(b => b.healthStatus && b.healthStatus !== 'سليم').length);
        document.getElementById('repCardUnserved').textContent = String(contextMatches.filter(b => !aidById.has(b.nationalId) && !workshopsById.has(b.nationalId)).length);

        const results = contextMatches.filter(b => {
          const userAids = (aidById.get(b.nationalId) || []).filter(a => donorFilter === 'all' || a.donorId === donorFilter);
          const userWs = (workshopsById.get(b.nationalId) || []).filter(w => donorFilter === 'all' || w.donorId === donorFilter);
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
        const { rows: pageList, startIndex: startIdx } = getListPage('repPaginationBar', list, () => renderReportViews(list), state.activeReportCard);
        thead.innerHTML = '<tr><th class="p-3 w-10 text-center">#</th><th class="p-3">رقم الهوية</th><th class="p-3">الاسم الكامل</th><th class="p-3">الهاتف</th><th class="p-3">أفراد الأسرة</th><th class="p-3">التعليم</th><th class="p-3">الوضع الصحي</th><th class="p-3">إجمالي المساعدات</th><th class="p-3">برامج التدريب</th></tr>';
        if (list.length === 0) {
          reportCardsEl.innerHTML = '<div class="md:col-span-2 p-8 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200">لا توجد نتائج مطابقة.</div>';
          tbody.innerHTML = '<tr><td colspan="9" class="p-8 text-center text-slate-400 text-xs">لا يوجد مستفيدون يطابقون هذه الفلاتر المحددة.</td></tr>';
          return;
        }

        const showTable = state.reportViewMode === 'table';
        tbody.innerHTML = showTable ? pageList.map((b, idx) => {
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
        }).join('') : '';

        reportCardsEl.innerHTML = !showTable ? pageList.map(b => {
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
        }).join('') : '';

      }

      function exportFilteredReport(asCsv = false) {
        if (!state.filteredReportResults.length) { showToast('لا توجد نتائج لتصديرها!', false); return; }
        const headers = [...shared.adminData.BENEFICIARY_HEADERS, 'إجمالي المساعدات', 'برامج التدريب'];
        const rows = state.filteredReportResults.map(b => [...shared.adminData.beneficiaryToRow(b), state.aidRecords.filter(a => a.nationalId === b.nationalId).length, state.workshops.filter(w => Array.isArray(w.attendeeIds) && w.attendeeIds.includes(b.nationalId)).length]);
        const name = `تقرير_المستفيدين_المفلتر_${todayISO()}`;
        if (asCsv) shared.adminData.downloadCsv(headers, rows, name);
        else shared.adminData.downloadNativeExcel(headers, rows, name, 'التقرير المفلتر');
        showToast(`تم تصدير التقرير المفلتر إلى ${asCsv ? 'CSV' : 'Excel (.xlsx)'} بنجاح`);
      }

      function renderBeneficiaryOperationsHistory(id, managerId, nationalId, normalizeId) {
        const inWorkspace = row => (row.managerId || 'main') === managerId;
        const newestFirst = (a, b) => formatIsoDate(b.date).localeCompare(formatIsoDate(a.date));
        const aids = state.aidRecords.filter(row =>
          inWorkspace(row) && normalizeId(row.nationalId) === nationalId
        ).sort(newestFirst);
        const workshops = state.workshops.filter(row =>
          inWorkspace(row) && Array.isArray(row.attendeeIds) && row.attendeeIds.some(value => normalizeId(value) === nationalId)
        ).sort(newestFirst);
        renderPagedMarkup('profileAidPaginationBar', document.getElementById('profAidHistoryRows'), aids, page => page.length ? page.map(row => {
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
        }).join('') : '<tr><td colspan="4" class="p-2 text-center text-xs text-slate-500">لا توجد مساعدات مستلمة لهذا المستفيد.</td></tr>', id);
        renderPagedMarkup('profileTrainingPaginationBar', document.getElementById('profTrainingHistoryRows'), workshops, page => page.length ? page.map(row => `<tr>
          <td class="px-2 py-1.5 text-xs num-en whitespace-nowrap">${escapeHtml(formatIsoDate(row.date) || '—')}</td>
          <td class="px-2 py-1.5 text-xs">${escapeHtml(row.title || '—')}</td>
          <td class="px-2 py-1.5 text-xs">${escapeHtml(row.trainer || '—')}</td>
          <td class="px-2 py-1.5 text-xs">${escapeHtml(row.location || '—')}</td>
        </tr>`).join('') : '<tr><td colspan="4" class="p-2 text-center text-xs text-slate-500">لا توجد تدريبات أو ورش عمل مسجلة لهذا المستفيد.</td></tr>', id);
      }

      function handleOperationShortcuts(e) {
        const repCard = e.target.closest('[data-rep-card]');
        if (repCard) {
          const key = repCard.dataset.repCard;
          highlightReportCard(key);
          if (key !== 'addons_aid' && key !== 'addons_trainers') {
            document.getElementById('repFilterService').value = key === 'health' ? 'all' : key;
          }
          runAdvancedReport();
          return true;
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
          return true;
        }
        return false;
      }

      function handleOperationsSelectionChange(e) {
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
            if (state.role !== 'admin') { showToast('صلاحية الحذف متاحة لمدير النظام فقط!', false); return; }
            const d = state.donors.find(x => x.id === id);
            openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف بيانات المانح "${d ? d.name : ''}" نهائياً؟`, () => {
              state.donors = state.donors.filter(x => x.id !== id);
              deleteRecordFromCloud('donors', 'id', id);
              recordAuditLog('حذف', 'المانحين', id, `حذف سجل المانح: ${d ? d.name : id} - معرف: ${toEnDigits(id)}`);
              persistAll(); syncDonorDropdowns(); renderDonorsView(); showToast('تم حذف المانح');
            });
          },
        'edit-ws': id => openWorkshopModal(id),
        'delete-ws': id => requestDeleteWorkshop(id),
        'delete-needy': id => {
            if (state.role !== 'admin') { showToast('عذراً: الإزالة مسموحة لمدير النظام فقط', false); return; }
            const bNeedy = state.beneficiaries.find(x => x.nationalId === id);
            openConfirmModal('تحذير: تأكيد الحذف', 'هل تريد إزالة هذه الأسرة من قائمة الحالات (سيبقى سجلها محفوظاً في سجل المستفيدين)؟', () => {
              state.needyFamilies = state.needyFamilies.filter(n => n.nationalId !== id);
              deleteRecordFromCloud('needy_families', 'national_id', id);
              recordAuditLog('حذف', 'الحالات', id, `إزالة من قائمة الحالات: ${bNeedy ? bNeedy.fullName : id} - هوية رقم: ${toEnDigits(id)}`);
              persistAll(); renderNeedyView(); showToast('تمت الإزالة من قائمة الحالات');
            });
          },
        'edit-tpl': id => openAidTemplateModal(id),
        'delete-tpl': id => {
            if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
            openConfirmModal('تحذير: تأكيد الحذف', 'هل أنت متأكد من حذف هذا التصنيف؟', () => {
              state.aidTemplates = state.aidTemplates.filter(t => t.id !== id);
              persistAll(); renderAddons(); renderDashboard(); showToast('تم حذف التصنيف');
            });
          },
        'edit-trn': id => openTrainerModal(id),
        'edit-lkp': id => openLookupItemModal(id),
        'delete-lkp': id => {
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
          },
        'delete-trn': id => {
            if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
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

      function bindOperationsEvents() {
        for (const [button, bar] of [
          ['resetAidFiltersBtn', 'aidPaginationBar'],
          ['resetWsFiltersBtn', 'workshopPaginationBar'],
          ['resetNeedyFiltersBtn', 'needyPaginationBar'],
          ['resetDonorFiltersBtn', 'donorPaginationBar'],
          ['resetReportFiltersBtn', 'repPaginationBar'],
        ]) {
          document.getElementById(button)?.addEventListener('click', () => shared.listPages.delete(document.getElementById(bar)));
        }
        bindLiveListSearch(['aidSearchInput'], renderAidView);
        bindLiveListSearch(['wsSearchInput'], renderWorkshops);
        bindLiveListSearch(['needySearchInput'], renderNeedyView);
        bindLiveListSearch(['donorSearchInput'], renderDonorsView);
        document.getElementById('aidUserFilter').addEventListener('change', renderAidView);
        document.getElementById('workshopsUserFilter').addEventListener('change', renderWorkshops);
        document.getElementById('needyUserFilter').addEventListener('change', renderNeedyView);
        document.getElementById('donorsUserFilter').addEventListener('change', renderDonorsView);
        bindLiveListSearch(['repFamilyMin', 'repFamilyMax', 'repCustomQuery'], runAdvancedReport);
        bindLiveListSearch(['pickerSearchInput'], () => {
          if (!document.getElementById('namesPickerModal').classList.contains('hidden')) renderPickerTable();
        });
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
            shared.adminData.triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `${title.replace(/\s+/g, '_')}_${todayISO()}.html`);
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
        document.getElementById('resetAidFiltersBtn').addEventListener('click', () => {
          document.getElementById('aidSearchInput').value = '';
          document.getElementById('aidUserFilter').value = '';
          document.getElementById('aidTypeFilter').value = 'all'; const asf = document.getElementById('aidSourceFilter'); if (asf) asf.value = 'all';
          renderAidView();
          showToast('تمت إعادة ضبط البحث والتصفية');
        });
        document.getElementById('resetWsFiltersBtn').addEventListener('click', () => {
          document.getElementById('wsSearchInput').value = '';
          document.getElementById('workshopsUserFilter').value = '';
          renderWorkshops();
          showToast('تمت إعادة ضبط البحث والتصفية');
        });
        document.getElementById('resetNeedyFiltersBtn').addEventListener('click', () => {
          document.getElementById('needySearchInput').value = '';
          document.getElementById('needyUserFilter').value = '';
          document.getElementById('needyDifficultyFilter').value = 'all';
          renderNeedyView();
          showToast('تمت إعادة ضبط البحث والتصفية');
        });
        document.getElementById('resetDonorFiltersBtn').addEventListener('click', () => {
          document.getElementById('donorSearchInput').value = '';
          document.getElementById('donorsUserFilter').value = '';
          document.getElementById('donorTypeFilter').value = 'all';
          renderDonorsView();
          showToast('تمت إعادة ضبط البحث والتصفية');
        });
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
            shared.adminData.triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `الحالات_${todayISO()}.html`);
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
        document.getElementById('aidViewTableBtn').addEventListener('click', () => setAidViewMode('table'));
        document.getElementById('aidViewCardsBtn').addEventListener('click', () => setAidViewMode('cards'));
        document.getElementById('aidSearchBtn').addEventListener('click', renderAidView);
        document.getElementById('aidSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderAidView(); } });
        document.getElementById('aidTypeFilter').addEventListener('change', renderAidView);
        document.getElementById('aidForm').addEventListener('submit', saveAid);
        document.getElementById('aidOpenPickerBtn').addEventListener('click', () => openNamesPicker('aid'));
        document.getElementById('aidPrintBtn').addEventListener('click', () => printModalCard('aidViewModal', 'توثيق تسليم المساعدة'));
        document.getElementById('printAidListBtn').addEventListener('click', () => {
          const list = getFilteredAidBatches();
          if (!list.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
          const rowsHtml = list.map((b, idx) => `<tr><td class="num-en text-center">${idx + 1}</td><td class="num-en">${escapeHtml(toEnDigits(b.date || '-'))}</td><td>${escapeHtml(b.description || '-')}</td><td>${escapeHtml(b.staff || '-')}</td><td>${escapeHtml(b.type || '-')}${b.amount ? ` (<span class="num-en">${escapeHtml(toEnDigits(b.amount))}</span>)` : ''}</td><td class="num-en text-center">${toEnDigits(String(b.recipientIds.size))}</td></tr>`).join('');
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>كشف سجل المساعدات</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:10px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:11.5px;}thead{display:table-header-group;}tr{page-break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th.text-center,td.text-center{text-align:center!important;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;color:#0f172a;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - كشف سجل المساعدات</h1><p class="meta">إجمالي السجلات: <span class="num-en">${toEnDigits(String(list.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><table><thead><tr><th class="text-center">#</th><th>التاريخ</th><th>تفاصيل المساعدة</th><th>المسلم / الجهة</th><th>النوع والقيمة</th><th class="text-center">المستفيدون</th></tr></thead><tbody>${rowsHtml}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1050,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); showToast('تم فتح نافذة الطباعة'); }
          else { shared.adminData.triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `كشف_المساعدات_${todayISO()}.html`); showToast('تم تحميل ملف الطباعة لفتحه وطباعته'); }
        });
        document.getElementById('addDonorBtn').addEventListener('click', () => openDonorModal());
        document.getElementById('donorForm').addEventListener('submit', saveDonor);
        document.getElementById('donorSearchBtn').addEventListener('click', renderDonorsView);
        document.getElementById('donorSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderDonorsView(); } });
        document.getElementById('donorTypeFilter').addEventListener('change', renderDonorsView);
        document.getElementById('donorViewTableBtn').addEventListener('click', () => setDonorsViewMode('table'));
        document.getElementById('donorViewCardsBtn').addEventListener('click', () => setDonorsViewMode('cards'));
        document.getElementById('donorPrintBtn').addEventListener('click', () => printModalCard('donorViewModal', 'بطاقة بيانات المانح'));
        document.getElementById('printDonorsBtn').addEventListener('click', () => {
          const list = getFilteredDonors();
          if (!list.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
          const rowsHtml = list.map((d, idx) => `<tr><td class="num-en text-center">${idx + 1}</td><td>${escapeHtml(d.name)}</td><td>${escapeHtml(d.type || '-')}</td><td class="num-en">${escapeHtml(toEnDigits(d.phone || '-'))}</td><td class="num-en text-center">${toEnDigits(String(getDonorActivityCount(d.id)))}</td><td>${escapeHtml(d.address || '-')}</td></tr>`).join('');
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>كشف المانحين</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:10px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:11.5px;}thead{display:table-header-group;}tr{page-break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th.text-center,td.text-center{text-align:center!important;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;color:#0f172a;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - كشف المانحين</h1><p class="meta">إجمالي السجلات: <span class="num-en">${toEnDigits(String(list.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><table><thead><tr><th class="text-center">#</th><th>الاسم / الجهة المانحة</th><th>النوع</th><th>رقم الهاتف</th><th class="text-center">عدد المساهمات</th><th>العنوان</th></tr></thead><tbody>${rowsHtml}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1050,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); }
          else { shared.adminData.triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `كشف_المانحين_${todayISO()}.html`); showToast('تم تحميل ملف الطباعة لفتحه وطباعته'); }
        });
        document.getElementById('aidSourceFilter')?.addEventListener('change', renderAidView);
        document.getElementById('wsSearchBtn').addEventListener('click', renderWorkshops);
        document.getElementById('wsSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderWorkshops(); } });
        document.getElementById('wsViewTableBtn').addEventListener('click', () => setWorkshopViewMode('table'));
        document.getElementById('wsViewCardsBtn').addEventListener('click', () => setWorkshopViewMode('cards'));
        document.getElementById('wsOpenPickerBtn').addEventListener('click', () => openNamesPicker('workshop'));
        document.getElementById('workshopForm').addEventListener('submit', saveWorkshop);
        document.getElementById('wsPrintBtn').addEventListener('click', () => printModalCard('workshopViewModal', 'توثيق التدريب'));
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
          else { shared.adminData.triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `كشف_التدريب_${todayISO()}.html`); showToast('تم تحميل ملف الطباعة لفتحه وطباعته'); }
        });
        document.getElementById('pickerSearchBtn').addEventListener('click', renderPickerTable);
        document.getElementById('pickerSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderPickerTable(); } });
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
        document.getElementById('repModeTableBtn').addEventListener('click', () => setReportViewMode('table'));
        document.getElementById('repModeReportBtn').addEventListener('click', () => setReportViewMode('report'));
        document.getElementById('repDonorFilter').addEventListener('change', () => runAdvancedReport());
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
            shared.adminData.triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `تقرير_المستفيدين_${todayISO()}.html`);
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
          shared.adminData.openExportConfirmModal('تأكيد تصدير التقرير (Excel)', `سيتم تصدير نتائج التقرير المفلتر (${state.filteredReportResults.length} سجل) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => exportFilteredReport(false));
        });
      }

      const operationsModalMarkup = {
        aidModal: `<div id="aidModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="aidModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-sky-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="aidModalTitle" class="font-bold text-base">تسجيل مساعدة</h3>
        <button type="button" data-close-modal="aidModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <form id="aidForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <input type="hidden" id="aidEditId" value="new">
        <div class="bg-indigo-50/60 p-2.5 rounded-xl border border-indigo-200/80">
          <label class="app-label text-indigo-900">اسم المساعدة</label>
          <input type="text" id="aidTemplateQuickSelect" list="aidTemplatesDatalist" placeholder="اختر من الملحقات أو اكتب اسم المساعدة يدوياً..." class="app-input text-xs"><datalist id="aidTemplatesDatalist"></datalist>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="app-label">محتويات المساعدة *</label>
            <input type="text" id="aidDescription" required placeholder="مثلاً: سلة غذائية رمضانية..." class="app-input">
          </div>
          <div>
            <label class="app-label">اسم الموظف المسلم *</label>
            <input type="text" id="aidStaff" required placeholder="اسم الباحث" class="app-input">
          </div>
        </div>
        <div>
          <label class="app-label">الجهة المانحة / المتبرع (اختياري)</label>
          <input type="text" id="aidDonorId" list="donorsDatalist" placeholder="اختر المانح أو اكتب اسمه يدوياً..." class="app-input">
          <datalist id="donorsDatalist"></datalist>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="app-label">تاريخ التسليم *</label>
            <input type="hidden" id="aidDate" class="split-date-input" data-required="true" data-year-min="2015" data-year-max="2030">
          </div>
          <div>
            <label class="app-label">نوع المساعدة *</label>
            <input type="text" id="aidType" list="aidTypesDatalist" required placeholder="اختر أو اكتب نوع المساعدة..." class="app-input"><datalist id="aidTypesDatalist"></datalist>
          </div>
          <div>
            <label class="app-label">عدد المستفيدين</label>
            <input type="number" lang="en" id="aidBeneficiaryCount" min="0" readonly value="0" class="app-input num-en font-extrabold">
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="app-label">القيمة أو الكمية</label>
            <input type="text" id="aidAmount" placeholder="مثلاً: 500 شيكل" class="app-input">
          </div>
          <div>
            <label class="app-label">ملاحظات</label>
            <input type="text" id="aidNotes" placeholder="حالة الاستلام، جهة مانحة..." class="app-input">
          </div>
        </div>

        <!-- Dedicated Names Picker Card Trigger -->
        <div class="p-3 bg-sky-50/70 border border-sky-200 rounded-xl flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="font-bold text-slate-800 block">أسماء المستفيدين من المساعدة</span>
            <span class="text-[11px] text-slate-600">العدد المحدد: <strong id="aidSelectedCountText" class="text-sky-800 font-black num-en">0</strong></span>
          </div>
          <button type="button" id="aidOpenPickerBtn" class="app-btn border border-sky-500 text-sky-700 hover:border-sky-600 shadow-sm">
            إدارة واختيار الأسماء
          </button>
        </div>

        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="aidModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-sky-500 text-sky-700 hover:border-sky-600 shadow-sm">حفظ التوثيق</button>
        </div>
      </form>
    </div>
  </div>`,
        aidViewModal: `<div id="aidViewModal" class="fixed inset-0 z-[60] flex items-center justify-center hidden modal-backdrop" data-modal="aidViewModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-sky-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="font-bold text-base">توثيق تسليم المساعدة</h3>
        <button type="button" data-close-modal="aidViewModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-right min-h-0 flex-1">
        <div class="bg-sky-50/70 p-3.5 rounded-xl border border-sky-200 space-y-1">
          <h4 id="aidViewTitle" class="font-black text-sm sm:text-base text-slate-900">-</h4>
          <p id="aidViewStaffDate" class="text-xs text-sky-900 font-semibold">-</p>
        </div>

        <div class="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div><span class="text-slate-500">إجمالي المستفيدين:</span> <strong id="aidViewCount" class="font-bold num-en text-slate-800">0</strong></div>
          <div><span class="text-slate-500">النوع والقيمة:</span> <strong id="aidViewTypeAmount" class="font-bold text-slate-800">-</strong></div>
        </div>

        <div id="aidViewNotesWrap" class="hidden p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-700">
          <span class="font-bold text-slate-800">ملاحظات: </span><span id="aidViewNotes">-</span>
        </div>

        <div>
          <h4 class="font-bold text-slate-800 mb-2">المستفيدون الموثق استلامهم:</h4>
          <div id="aidViewRecipientsList"></div>
          <nav id="aidRecipientsPaginationBar" class="list-pagination no-print" aria-label="صفحات مستفيدي المساعدة" hidden></nav>
        </div>
      </div>

      <div class="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 no-print flex-wrap">
        <button type="button" id="aidPrintBtn" class="app-btn bg-white hover:bg-slate-50 text-slate-700 border border-slate-300"><svg class="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg><span>طباعة</span></button>
        <button type="button" data-close-modal="aidViewModal" class="app-btn bg-slate-200 hover:bg-slate-300 text-slate-800">إغلاق</button>
      </div>
    </div>
  </div>`,
        workshopModal: `<div id="workshopModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="workshopModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="workshopModalTitle" class="font-bold text-base">توثيق برنامج تدريب أو نشاط تدريبي</h3>
        <button type="button" data-close-modal="workshopModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <form id="workshopForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <input type="hidden" id="wsEditId" value="new">

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="app-label">اسم التدريب أو النشاط *</label><input type="text" id="wsTitle" required placeholder="مثلاً: دورة تمكين الحرف اليدوية" class="app-input"></div>
          <div><label class="app-label">اسم المدرب أو الجهة *</label><input type="text" id="wsTrainer" list="wsTrainersDatalist" required placeholder="أ. أحمد خليل" class="app-input"><datalist id="wsTrainersDatalist"></datalist><datalist id="wsLocationsDatalist"></datalist></div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label class="app-label">تاريخ التنفيذ *</label><input type="hidden" id="wsDate" class="split-date-input" data-required="true" data-year-min="2015" data-year-max="2030"></div>
          <div><label class="app-label">مكان الانعقاد</label><input type="text" id="wsLocation" list="wsLocationsDatalist" placeholder="قاعة الجمعية" class="app-input"></div>
          <div><label class="app-label">عدد الحضور</label><input type="number" lang="en" id="wsAttendeeCount" min="0" readonly value="0" class="app-input num-en font-extrabold"></div>
        </div>
        <div>
          <label class="app-label">الجهة المانحة / المتبرع (اختياري)</label>
          <input type="text" id="wsDonorId" list="donorsDatalist" placeholder="اختر المانح أو اكتب اسمه يدوياً..." class="app-input">
        </div>

        <!-- Dedicated Names Picker Card Trigger -->
        <div class="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="font-bold text-slate-800 block">أسماء المشاركين في التدريب</span>
            <span class="text-[11px] text-slate-600">العدد المحدد: <strong id="wsSelectedCountText" class="text-amber-800 font-black num-en">0</strong></span>
          </div>
          <button type="button" id="wsOpenPickerBtn" class="app-btn border border-amber-500 text-amber-700 hover:border-amber-600 shadow-sm">
            إدارة واختيار الأسماء
          </button>
        </div>

        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="workshopModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-amber-500 text-amber-700 hover:border-amber-600 shadow-sm">حفظ التوثيق</button>
        </div>
      </form>
    </div>
  </div>`,
        namesPickerModal: `<div id="namesPickerModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="namesPickerModal">
    <div id="namesPickerCard" class="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/95 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
        <div>
          <h3 id="pickerModalTitle" class="font-bold text-base">بطاقة اختيار وإدارة الأسماء</h3>
        </div>
        <button type="button" data-close-modal="namesPickerModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right flex-1 min-h-0">
        <!-- Toolbar: Search + Excel Import/Export -->
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
          <div class="flex-1 flex items-center gap-2">
            <input type="text" id="pickerSearchInput" placeholder="ابحث بالاسم أو رقم الهوية أو الهاتف..." class="app-input flex-1">
            <button type="button" id="pickerSearchBtn" class="app-btn border border-emerald-500 text-emerald-700 shrink-0">بحث</button>
          </div>
          <div class="admin-only flex flex-wrap items-center gap-2">
            <button type="button" id="pickerExportExcelBtn" class="app-btn bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300" title="تصدير إكسل (.xlsx)"><svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg><span>إكسل (.xlsx)</span></button>
            <button type="button" id="pickerToggleImportBtn" class="admin-only app-btn border border-emerald-500 text-emerald-700 hover:border-emerald-600 shadow-sm" title="استيراد إكسل"><svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg><span>إكسل</span></button>
          </div>
        </div>

        <!-- Expandable Excel Import Inside the Names Card -->
        <div id="pickerImportBox" class="admin-only hidden p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-slate-700">ارفع ملف (.xlsx / .csv) أو ألصق الأعمدة (حسب بطاقة المستفيد):</span>
            <div>
              <input type="file" id="pickerExcelFileInput" accept=".xlsx,.xls,.csv,.txt" class="hidden">
              <button type="button" id="pickerChooseFileBtn" class="app-btn-sm bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100">اختيار ملف إكسل</button>
            </div>
          </div>
          <textarea id="pickerPasteInput" rows="3" placeholder="رقم الهوية | الاسم الكامل | الهاتف | تاريخ الميلاد | الحالة الاجتماعية | أفراد الأسرة | التعليم | العنوان | الصحة | ملاحظات" class="app-input text-xs"></textarea>
          <div class="flex items-center justify-between gap-2">
            <span id="pickerImportStatus" class="text-[11px] text-slate-500">الأسماء الموجودة تُجلب تلقائياً دون تكرار وتُضاف الجديدة للقاعدة.</span>
            <button type="button" id="pickerApplyPasteBtn" class="app-btn-sm border border-emerald-500 text-emerald-700 hover:border-emerald-600">تطبيق الأسماء</button>
          </div>
        </div>

        <!-- Select All / Clear + Count -->
        <div class="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
          <div class="flex items-center gap-2">
            <button type="button" id="pickerSelectAllBtn" class="app-btn-sm bg-white border border-slate-300 text-slate-700 hover:bg-slate-100">تحديد الظاهرين</button>
            <button type="button" id="pickerClearAllBtn" class="app-btn-sm bg-white border border-slate-300 text-slate-700 hover:bg-slate-100">إلغاء التحديد</button>
          </div>
          <span class="font-bold text-slate-700">المحدد حالياً: <strong id="pickerSelectedBadge" class="text-emerald-700 font-black num-en">0</strong></span>
        </div>

        <!-- Spacious Clear Table of Names & National IDs -->
        <div class="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div class="overflow-x-auto max-h-72 overflow-y-auto max-w-full">
            <table class="w-full text-right text-xs">
              <thead class="bg-[#f8fafc] text-slate-700 font-bold border-b border-slate-200 sticky top-0 z-20">
                <tr>
                  <th class="p-2.5 w-10 text-center">اختيار</th>
                  <th class="p-2.5">الاسم الكامل</th>
                  <th class="p-2.5 text-center">رقم الهوية</th>
                  <th class="p-2.5 text-center">الهاتف</th>
                  <th class="p-2.5 text-center">الأسرة</th>
                </tr>
              </thead>
              <tbody id="pickerTableBody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
          <nav id="pickerPaginationBar" class="list-pagination no-print" aria-label="صفحات اختيار الأسماء" hidden></nav>
        </div>
      </div>

      <div class="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between flex-wrap">
        <button type="button" data-close-modal="namesPickerModal" class="app-btn bg-white border border-slate-300 text-slate-700 hover:bg-slate-100">إلغاء</button>
        <button type="button" id="pickerConfirmBtn" class="app-btn border border-emerald-500 text-emerald-700 hover:border-emerald-600 shadow-sm">
          اعتماد الأسماء المحددة (<span id="pickerConfirmCount" class="num-en">0</span>)
        </button>
      </div>
    </div>
  </div>`,
        workshopViewModal: `<div id="workshopViewModal" class="fixed inset-0 z-[60] flex items-center justify-center hidden modal-backdrop" data-modal="workshopViewModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="font-bold text-base">توثيق التدريب</h3>
        <button type="button" data-close-modal="workshopViewModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-right min-h-0 flex-1">
        <div class="bg-amber-50/70 p-3.5 rounded-xl border border-amber-200 space-y-1">
          <h4 id="wsViewTitle" class="font-black text-sm sm:text-base text-slate-900">-</h4>
          <p id="wsViewDateTrainer" class="text-xs text-amber-900 font-semibold">-</p>
        </div>

        <div class="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div><span class="text-slate-500">إجمالي الحضور:</span> <strong id="wsViewCount" class="font-bold num-en text-slate-800">0</strong></div>
          <div><span class="text-slate-500">المكان:</span> <strong id="wsViewLoc" class="font-bold text-slate-800">-</strong></div>
        </div>

        <div>
          <h4 class="font-bold text-slate-800 mb-2">المستفيدون الموثق حضورهم:</h4>
          <div id="wsViewAttendeesList"></div>
          <nav id="workshopAttendeesPaginationBar" class="list-pagination no-print" aria-label="صفحات المشاركين في التدريب" hidden></nav>
        </div>
      </div>

      <div class="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 no-print flex-wrap">
        <button type="button" id="wsPrintBtn" class="app-btn bg-white hover:bg-slate-50 text-slate-700 border border-slate-300"><svg class="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg><span>طباعة</span></button>
        <button type="button" data-close-modal="workshopViewModal" class="app-btn bg-slate-200 hover:bg-slate-300 text-slate-800">إغلاق</button>
      </div>
    </div>
  </div>`,
        aidTemplateModal: `<div id="aidTemplateModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="aidTemplateModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-indigo-600 modal-card max-w-lg max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="aidTemplateModalTitle" class="font-bold text-base">إضافة تصنيف مساعدة</h3>
        <button type="button" data-close-modal="aidTemplateModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <form id="aidTemplateForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <input type="hidden" id="tplEditId" value="new">
        <div><label class="app-label">اسم المساعدة *</label><input type="text" id="tplName" required placeholder="مثلاً: طرد غذائي شهري..." class="app-input"></div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label class="app-label">تاريخ الاعتماد *</label><input type="hidden" id="tplDate" class="split-date-input" data-required="true" data-year-min="2015" data-year-max="2030"></div>
          <div><label class="app-label">النوع *</label><select id="tplType" class="app-input"><option value="عينية">مساعدة عينية</option><option value="مادية">مساعدة مادية</option></select></div>
          <div><label class="app-label">القيمة / الكمية</label><input type="text" id="tplAmount" placeholder="مثلاً: 500 شيكل" class="app-input"></div>
        </div>
        <div><label class="app-label">الملحقات والملاحظات</label><textarea id="tplNotes" rows="2" placeholder="الجهة المانحة، المحتويات، الملحقات..." class="app-input"></textarea></div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="aidTemplateModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-indigo-500 text-indigo-700 hover:border-indigo-600 shadow-sm">حفظ التصنيف</button>
        </div>
      </form>
    </div>
  </div>`,
        trainerModal: `<div id="trainerModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="trainerModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-lg max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="trainerModalTitle" class="font-bold text-base">إضافة مدرب جديد</h3>
        <button type="button" data-close-modal="trainerModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <form id="trainerForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <input type="hidden" id="trnEditId" value="new">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="app-label">اسم المدرب *</label><input type="text" id="trnName" required placeholder="أ. أحمد خليل" class="app-input"></div>
          <div><label class="app-label">التخصص / المجال *</label><input type="text" id="trnSpecialty" required placeholder="مثلاً: مهارات حاسوب" class="app-input"></div>
        </div>
        <div><label class="app-label">رقم الهاتف</label><input type="tel" lang="en" id="trnPhone" placeholder="059xxxxxxx" class="app-input num-en"></div>
        <div><label class="app-label">الملحقات والملاحظات</label><textarea id="trnNotes" rows="2" placeholder="الجهة التابع لها، السيرة، الملحقات..." class="app-input"></textarea></div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="trainerModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-amber-500 text-amber-700 hover:border-amber-600 shadow-sm">حفظ المدرب</button>
        </div>
      </form>
    </div>
  </div>`,
        needyDifficultyModal: `<div id="needyDifficultyModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="needyDifficultyModal">
    <div class="bg-white rounded-2xl shadow-2xl w-full overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-rose-600 modal-card max-w-lg max-h-[85vh] flex flex-col">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="font-bold text-base">تصنيف درجة الصعوبة</h3>
        <button type="button" data-close-modal="needyDifficultyModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="p-4 space-y-3 text-xs text-right min-h-0 flex-1 overflow-y-auto">
        <p class="text-slate-600">سيتم إرسال (<strong id="needyPendingCount" class="text-rose-700 num-en">0</strong>) أسرة إلى شاشة الحالات.</p>
        <div>
          <label class="app-label">اختر درجة الصعوبة *</label>
          <input type="text" id="needySendDifficultySelect" list="difficultyDatalist" placeholder="اختر أو اكتب درجة الصعوبة..." class="app-input">
        </div>
      </div>
      <div class="bg-slate-50 px-4 py-3 border-t border-slate-200 flex items-center justify-end gap-2 flex-wrap">
        <button type="button" data-close-modal="needyDifficultyModal" class="app-btn text-slate-600 bg-white border border-slate-300 hover:bg-slate-100">إلغاء</button>
        <button type="button" id="needyConfirmSendBtn" class="app-btn border border-rose-500 text-rose-700 hover:border-rose-600 shadow-sm">تأكيد الإرسال</button>
      </div>
    </div>
  </div>`,
        lookupItemModal: `<div id="lookupItemModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="lookupItemModal">
    <div class="bg-white rounded-2xl shadow-xl w-full overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-teal-600 modal-card max-w-lg max-h-[85vh] flex flex-col">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="lookupModalTitle" class="font-bold text-base">إضافة بند جديد للقوائم</h3>
        <button type="button" data-close-modal="lookupItemModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <form id="lookupItemForm" class="p-4 sm:p-5 space-y-3 text-xs text-right min-h-0 flex-1 overflow-y-auto">
        <input type="hidden" id="lkpEditIndex" value="-1">
        <input type="hidden" id="lkpOrigCat" value="">
        <div>
          <label class="app-label">القائمة المستهدفة *</label>
          <select id="lkpCategory" required class="app-input">
            <option value="health">الحالة الصحية</option>
            <option value="education">المستوى التعليمي</option>
            <option value="aidType">نوع المساعدة</option>
            <option value="marital">الحالة الاجتماعية</option>
            <option value="difficulty">درجات الصعوبة</option>
            <option value="location">أماكن التدريب</option>
          </select>
        </div>
        <div>
          <label class="app-label">الاسم / القيمة الجديدة *</label>
          <input type="text" id="lkpValue" required placeholder="أدخل النص الذي سيظهر في القوائم..." class="app-input">
        </div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="lookupItemModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-teal-500 text-teal-700 hover:border-teal-600 shadow-sm">حفظ البند</button>
        </div>
      </form>
    </div>
  </div>`,
        donorModal: `<div id="donorModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="donorModal">
    <div class="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-purple-600 modal-card max-w-lg max-h-[85vh]">
      <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="donorModalTitle" class="text-base text-slate-900">إضافة مانح جديد</h3>
        <button type="button" data-close-modal="donorModal" class="text-slate-400 hover:text-slate-700 p-1"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>
      </div>
      <form id="donorForm" class="p-5 overflow-y-auto space-y-3 text-sm min-h-0 flex-1">
        <input type="hidden" id="donorEditId" value="new">
        <div>
          <label class="app-label">اسم المانح أو الجهة المانحة *</label>
          <input type="text" id="donorName" required class="app-input" placeholder="مثال: مؤسسة الرحمة الخيرية">
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="app-label">نوع المانح</label>
            <input type="text" id="donorType" class="app-input" placeholder="اكتب نوع المانح...">
          </div>
          <div>
            <label class="app-label">رقم الهاتف</label>
            <input type="text" id="donorPhone" class="app-input num-en" placeholder="0599000000">
          </div>
        </div>
        <div>
          <label class="app-label">العنوان / المقر</label>
          <input type="text" id="donorAddress" class="app-input" placeholder="المدينة أو الدولة">
        </div>
        <div>
          <label class="app-label">ملاحظات وتفاصيل الاتفاق</label>
          <textarea id="donorNotes" rows="2" class="app-input" placeholder="أي شروط أو تفاصيل إضافية..."></textarea>
        </div>

        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="donorModal" class="app-btn border border-slate-300 text-slate-600">إلغاء</button>
          <button type="submit" class="app-btn border border-purple-500 text-purple-700">حفظ المانح</button>
        </div>
      </form>
    </div>
  </div>`,
        donorViewModal: `<div id="donorViewModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="donorViewModal">
    <div class="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-purple-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between no-print">
        <h3 class="text-base text-slate-900">بطاقة بيانات المانح</h3>
        <button type="button" data-close-modal="donorViewModal" class="text-slate-400 hover:text-slate-700 p-1"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>
      </div>
      <div class="p-5 overflow-y-auto space-y-4 text-xs min-h-0 flex-1">
        <div class="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl border border-purple-200">
          <div>
            <h4 id="donorViewName" class="text-base text-slate-900">-</h4>
            <p id="donorViewTypeDate" class="text-slate-600 mt-0.5 num-en">-</p>
          </div>
          <span id="donorViewAmountBadge" class="px-3 py-1 rounded-lg border border-purple-200 text-slate-800 num-en">-</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-xl border border-slate-200">
          <div class="admin-only"><span class="text-slate-500 block">رقم الهاتف:</span> <span id="donorViewPhone" class="num-en text-slate-800">-</span></div>
          <div><span class="text-slate-500 block">نوع المانح:</span> <span id="donorViewType" class="text-slate-800">-</span></div>
          <div><span class="text-slate-500 block">العنوان / المقر:</span> <span id="donorViewAddress" class="text-slate-800">-</span></div>
        </div>
        <div id="donorViewNotesBox" class="hidden p-3 rounded-xl border border-slate-200 text-slate-700">
          <span class="block text-slate-500 mb-1">ملاحظات:</span>
          <p id="donorViewNotes" class="leading-relaxed"></p>
        </div>

        <div class="space-y-2 pt-2">
          <h4 class="text-slate-800">المساعدات المرتبطة بهذا المانح:</h4>
          <div id="donorViewAidsWrap" class="overflow-x-auto rounded-xl border border-slate-200 max-w-full">
            <table class="w-full text-right text-xs">
              <thead class="text-slate-600 border-b border-slate-200">
                <tr>
                  <th class="p-2.5">التاريخ</th>
                  <th class="p-2.5">النوع</th>
                  <th class="p-2.5">اسم / تفاصيل المساعدة</th>
                  <th class="p-2.5">القيمة / الكمية</th>
                  <th class="p-2.5">المستفيدون</th>
                </tr>
              </thead>
              <tbody id="donorViewAidsTableBody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
          <nav id="donorAidPaginationBar" class="list-pagination no-print" aria-label="صفحات مساهمات المانح في المساعدات" hidden></nav>
          <div id="donorViewNoAidsMsg" class="hidden text-center text-slate-400 py-2 text-xs">لا توجد مساعدات مرتبطة بهذا المانح بعد.</div>
        </div>
        <div class="space-y-2 pt-2">
          <h4 class="text-slate-800">التدريب المرتبطة بهذا المانح:</h4>
          <div id="donorViewWsWrap" class="overflow-x-auto rounded-xl border border-slate-200 max-w-full">
            <table class="w-full text-right text-xs">
              <thead class="text-slate-600 border-b border-slate-200">
                <tr>
                  <th class="p-2.5">التاريخ</th>
                  <th class="p-2.5">اسم التدريب</th>
                  <th class="p-2.5">المدرب</th>
                  <th class="p-2.5">الحضور</th>
                </tr>
              </thead>
              <tbody id="donorViewWsTableBody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
          <nav id="donorTrainingPaginationBar" class="list-pagination no-print" aria-label="صفحات مساهمات المانح في التدريب" hidden></nav>
          <div id="donorViewNoWsMsg" class="hidden text-center text-slate-400 py-2 text-xs">لا توجد تدريب مرتبطة بهذا المانح بعد.</div>
        </div>
      </div>
      <div class="p-3.5 border-t border-slate-200 flex items-center justify-between gap-2 no-print flex-wrap">
        <button type="button" id="donorPrintBtn" class="app-btn border border-slate-300 text-slate-700">طباعة</button>
        <button type="button" data-close-modal="donorViewModal" class="app-btn border border-slate-300 text-slate-700">إغلاق</button>
      </div>
    </div>
  </div>`,
        trainingNominateModal: `<div id="trainingNominateModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="trainingNominateModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-lg max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="text-base text-slate-900">إرسال / ترشيح للتدريب</h3>
        <button type="button" data-close-modal="trainingNominateModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <form id="trainingNominateForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <div class="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-slate-800">
          عدد الأفراد المحددين للإرسال: <strong id="trNomSelectedCount" class="text-amber-800 num-en">0</strong>
          <span id="trNomApprovalHint" class="hidden block text-[11px] text-amber-800 mt-0.5">ملاحظة: سيتم إرسال الترشيح كطلب موافقة للمدير.</span>
        </div>
        <div>
          <label class="app-label">اختر برنامج تدريب قائم أو أنشئ تدريباً جديداً *</label>
          <select id="trNomExistingWsSelect" class="app-input">
            <option value="__new__">+ إنشاء برنامج تدريب جديد</option>
          </select>
        </div>
        <div id="trNomNewWsFields" class="space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label class="app-label">اسم التدريب / البرنامج التدريبي *</label><input type="text" id="trNomTitle" placeholder="مثلاً: دورة مهارات مهنية" class="app-input"></div>
            <div><label class="app-label">اسم المدرب / الجهة *</label><input type="text" id="trNomTrainer" list="wsTrainersDatalist" placeholder="أ. أحمد خليل" class="app-input"></div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label class="app-label">تاريخ التنفيذ *</label><input type="hidden" id="trNomDate" class="split-date-input" data-year-min="2015" data-year-max="2030"></div>
            <div><label class="app-label">مكان الانعقاد</label><input type="text" id="trNomLocation" list="wsLocationsDatalist" placeholder="قاعة الجمعية" class="app-input"></div>
          </div>
          <div><label class="app-label">الجهة المانحة / المتبرع (اختياري)</label><input type="text" id="trNomDonorId" list="donorsDatalist" placeholder="اختر المانح أو اكتب اسمه يدوياً..." class="app-input"></div>
        </div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="trainingNominateModal" class="app-btn border border-slate-300 text-slate-600">إلغاء</button>
          <button type="submit" class="app-btn border border-amber-500 text-amber-700">تأكيد الإرسال للتدريب</button>
        </div>
      </form>
    </div>
  </div>`,
      };

      function mountOperationsModals() {
        for (const anchor of document.querySelectorAll('template[data-operations-mount]')) {
          anchor.innerHTML = operationsModalMarkup[anchor.dataset.operationsMount];
          anchor.replaceWith(anchor.content);
        }
      }

      mountOperationsModals();

      return {
        bindOperationsEvents, handleOperationShortcuts, handleOperationsAction, handleOperationsSelectionChange,
        renderBeneficiaryOperationsHistory, ensureAidInAddons, ensureWorkshopInAddons, getDonorActivityCount,
        getFilteredAidBatches, getFilteredDonors, getFilteredWorkshops, pickerWorkspace, renderAddons,
        renderAidView, renderDonorsView, renderNeedyView, renderPickerTable, renderWorkshops, resolveOrAddDonor,
        runAdvancedReport, setAidViewMode, setDonorsViewMode, setNeedyViewMode, setReportViewMode,
        setWorkshopViewMode, syncDonorDropdowns,
      };
};
