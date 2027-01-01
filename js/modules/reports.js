// Operational reports, KPI summary cards, and report export/print
window.__tamkeenModules = window.__tamkeenModules || {};
window.__tamkeenModules.reports = function createTamkeenReports(shared) {
  'use strict';

  const {
    state, bindLiveListSearch, buildPrintDocumentHtml, escapeHtml, getListPage,
    getResponsiveViewMode, normAr, openPrintWindow, renderThreeDotsBtn,
    selfRegPickerKey, showToast, toEnDigits, todayISO,
  } = shared;

  function buildCountsByBeneficiary() {
    const aidCountById = new Map();
    for (const a of state.aidRecords) {
      aidCountById.set(a.nationalId, (aidCountById.get(a.nationalId) || 0) + 1);
    }
    const wsCountById = new Map();
    for (const w of state.workshops) {
      if (!Array.isArray(w.attendeeIds)) continue;
      for (const nid of w.attendeeIds) {
        wsCountById.set(nid, (wsCountById.get(nid) || 0) + 1);
      }
    }
    return { aidCountById, wsCountById };
  }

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

  function datesComplete() {
    return ['repDateFrom','repDateTo'].every(id =>
      !document.getElementById(id).nextElementSibling.classList.contains('date-incomplete'));
  }

  function runAdvancedReport() {
    if (state.currentTab !== 'records' || state.recordsSection !== 'reports') return;
    if (!datesComplete()) return;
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
      if (b.beneficiaryStatus !== 'active') return false;
      const fCount = Number(b.familyCount) || 0;
      if (!isNaN(minFam) && fCount < minFam) return false;
      if (!isNaN(maxFam) && fCount > maxFam) return false;
      if (customQuery) {
        const match = normAr(b.healthStatus).includes(customQuery) || normAr(b.education).includes(customQuery) ||
          normAr(b.maritalStatus).includes(customQuery) || normAr(b.fullName).includes(customQuery) || normAr(shared.residentialRegion(b)).includes(customQuery) || normAr(b.address).includes(customQuery) || normAr(b.notes).includes(customQuery);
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

    const { aidCountById, wsCountById } = buildCountsByBeneficiary();
    const showTable = state.reportViewMode === 'table';
    tbody.innerHTML = showTable ? pageList.map((b, idx) => {
      const userAids = aidCountById.get(b.nationalId) || 0;
      const userWs = wsCountById.get(b.nationalId) || 0;
      const badge = (!b.healthStatus || b.healthStatus === 'سليم') ? 'bg-slate-100 text-slate-600' : 'bg-rose-100 text-rose-700';
      const key = selfRegPickerKey(b);
      return `
        <tr class="hover:bg-slate-50 transition text-xs">
          <td class="p-3 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
          <td class="p-3"><button type="button" data-action="view-profile" data-id="${escapeHtml(key)}" class="font-extrabold text-slate-800 bg-slate-100 hover:bg-slate-200 px-2.5 py-0.5 rounded-md border border-slate-200 text-xs num-en cursor-pointer transition">${escapeHtml(b.nationalId)}</button></td>
          <td class="p-3 font-bold text-slate-900"><button type="button" data-action="view-profile" data-id="${escapeHtml(key)}" class="record-name-link text-indigo-700 hover:underline cursor-pointer text-right">${escapeHtml(b.fullName)}</button></td>
          <td class="p-3 text-slate-600 num-en">${escapeHtml(b.phone || '-')}</td>
          <td class="p-3 font-semibold text-slate-700"><span class="num-en">${escapeHtml(b.familyCount || '-')}</span></td>
          <td class="p-3 text-slate-600">${escapeHtml(b.education || '-')}</td>
          <td class="p-3"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badge}">${escapeHtml(b.healthStatus || 'سليم')}</span></td>
          <td class="p-3 font-bold text-sky-700"><span class="num-en">${userAids}</span> مساعدة</td>
          <td class="p-3 font-bold text-amber-700"><span class="num-en">${userWs}</span> تدريب</td>
        </tr>`;
    }).join('') : '';

    reportCardsEl.innerHTML = !showTable ? pageList.map(b => {
      const aidCount = aidCountById.get(b.nationalId) || 0;
      const trainingCount = wsCountById.get(b.nationalId) || 0;
      const key = selfRegPickerKey(b);
      const actions = [];
      if (state.role === 'admin') actions.push({ type: 'delete', label: 'حذف', action: 'delete-ben', id: key });
      return `
        <article data-action="view-profile" data-id="${escapeHtml(key)}" class="report-beneficiary-card cursor-pointer bg-white rounded-2xl border border-slate-200 border-t-4 border-t-indigo-500 shadow-sm">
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

  async function exportFilteredReport(asCsv = false) {
    if (!state.filteredReportResults.length) { showToast('لا توجد نتائج لتصديرها!', false); return; }
    const { aidCountById, wsCountById } = buildCountsByBeneficiary();
    const headers = [...shared.adminData.BENEFICIARY_HEADERS, 'إجمالي المساعدات', 'برامج التدريب'];
    const rows = state.filteredReportResults.map(b => [
      ...shared.adminData.beneficiaryToRow(b),
      aidCountById.get(b.nationalId) || 0,
      wsCountById.get(b.nationalId) || 0
    ]);
    const name = `تقرير_المستفيدين_المفلتر_${todayISO()}`;
    if (asCsv) shared.adminData.downloadCsv(headers, rows, name);
    else await shared.adminData.downloadNativeExcel(headers, rows, name, 'التقرير المفلتر');
    showToast(`تم تصدير التقرير المفلتر إلى ${asCsv ? 'CSV' : 'Excel (.xlsx)'} بنجاح`);
  }

  function bindReportsEvents() {
    document.getElementById('resetReportFiltersBtn')?.addEventListener('click', () => {
      shared.listPages.delete(document.getElementById('repPaginationBar'));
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
      showToast('تم مسح جميع الفلاتر');
    });
    bindLiveListSearch(['repFamilyMin', 'repFamilyMax', 'repCustomQuery'], runAdvancedReport);
    document.getElementById('repModeTableBtn')?.addEventListener('click', () => setReportViewMode('table'));
    document.getElementById('repModeReportBtn')?.addEventListener('click', () => setReportViewMode('report'));
    document.getElementById('repDonorFilter')?.addEventListener('change', runAdvancedReport);
    document.getElementById('printReportBtn')?.addEventListener('click', () => {
      if (!datesComplete()) return showToast('أكمل التاريخ أو امسح جميع أجزائه', false);
      const fullList = state.filteredReportResults || [];
      if (!fullList.length) { showToast('لا توجد نتائج للطباعة!', false); return; }
      const { aidCountById, wsCountById } = buildCountsByBeneficiary();
      const rowsHtml = fullList.map((b, idx) => {
        const userAids = aidCountById.get(b.nationalId) || 0;
        const userWs = wsCountById.get(b.nationalId) || 0;
        return `<tr><td class="num-en text-center">${idx + 1}</td><td class="num-en">${escapeHtml(toEnDigits(b.nationalId))}</td><td>${escapeHtml(b.fullName)}</td><td class="num-en">${escapeHtml(toEnDigits(b.phone || '-'))}</td><td class="num-en text-center">${escapeHtml(b.familyCount || '-')}</td><td>${escapeHtml(b.education || '-')}</td><td>${escapeHtml(b.healthStatus || 'سليم')}</td><td class="num-en">${userAids} مساعدة</td><td class="num-en">${userWs} تدريب</td></tr>`;
      }).join('');
      const bodyHtml = `<table><thead><tr><th class="text-center">#</th><th>رقم الهوية</th><th>الاسم الكامل</th><th>الهاتف</th><th class="text-center">أفراد الأسرة</th><th>التعليم</th><th>الوضع الصحي</th><th>إجمالي المساعدات</th><th>برامج التدريب</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
      const html = buildPrintDocumentHtml(
        'تقرير المستفيدين',
        `إجمالي النتائج: <span class="num-en">${toEnDigits(String(fullList.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span>`,
        bodyHtml,
        { landscape: true, fontSize: '10.5px' }
      );
      openPrintWindow(html, `تقرير_المستفيدين_${todayISO()}.html`, showToast, {
        width: 950, height: 750,
        openMsg: 'تم فتح نافذة طباعة التقرير',
        downloadMsg: 'تم تنزيل نسخة التقرير جاهزة للطباعة'
      });
    });
    ['repDateFrom', 'repDateTo'].forEach(id => document.getElementById(id)?.addEventListener('change', runAdvancedReport));
    document.getElementById('repFilterService')?.addEventListener('change', (e) => { highlightReportCard(e.target.value); runAdvancedReport(); });
    document.getElementById('repSearchBtn')?.addEventListener('click', runAdvancedReport);
    ['repFamilyMin', 'repFamilyMax', 'repCustomQuery'].forEach(id => document.getElementById(id)?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runAdvancedReport(); } }));
    document.getElementById('repFilterPresetTime')?.addEventListener('change', (e) => {
      const val = e.target.value, now = new Date(), today = todayISO(), fromEl = document.getElementById('repDateFrom'), toEl = document.getElementById('repDateTo');
      if (val === 'all') { fromEl.value = ''; toEl.value = ''; }
      else if (val === 'this_week') { const s = new Date(now); s.setDate(now.getDate() - now.getDay()); fromEl.value = s.toISOString().slice(0, 10); toEl.value = today; }
      else if (val === 'this_month') { fromEl.value = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10); toEl.value = today; }
      else if (val === 'last_month') { fromEl.value = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().slice(0, 10); toEl.value = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().slice(0, 10); }
      else if (val === 'last_3_months') { const s = new Date(now); s.setMonth(now.getMonth() - 3); fromEl.value = s.toISOString().slice(0, 10); toEl.value = today; }
      runAdvancedReport();
    });
    document.getElementById('repFilterPresetEduHealth')?.addEventListener('change', (e) => { document.getElementById('repCustomQuery').value = e.target.value === 'all' ? '' : e.target.value; runAdvancedReport(); });
    document.getElementById('exportReportExcelBtn')?.addEventListener('click', () => {
      if (!datesComplete()) return showToast('أكمل التاريخ أو امسح جميع أجزائه', false);
      if (!state.filteredReportResults.length) { showToast('لا توجد نتائج لتصديرها!', false); return; }
      shared.adminData.openExportConfirmModal('تأكيد تصدير التقرير (Excel)', `سيتم تصدير نتائج التقرير المفلتر (${state.filteredReportResults.length} سجل) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => exportFilteredReport(false));
    });
  }

  return {
    bindReportsEvents,
    highlightReportCard,
    runAdvancedReport,
    setReportViewMode,
  };
};
