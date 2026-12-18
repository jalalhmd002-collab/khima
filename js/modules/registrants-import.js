// Spreadsheet import, export, column mapping, and bulk beneficiary/aid sheet processing
window.__tamkeenModules = window.__tamkeenModules || {};
window.__tamkeenModules.registrantsImport = function createTamkeenRegistrantsImport(shared) {
  'use strict';

  const {
    state, batchUpsertToCloud, closeModal, ensureXlsxLoaded, escapeHtml,
    filterRegistrantImport, formatFamilyMemberText, formatIsoDate, fromCloudRow,
    getActiveManagerId, getFilteredBeneficiaries, getFilteredSelfRegistrations, mountModal, normAr,
    nowDateTimeEn, openModal, persistAll, readFamilyCount, recordAuditLog,
    refreshAllViews, registerModalBinder, registrantInWorkspace,
    registrationConflictMessage, renderBeneficiaries, renderDashboard,
    renderPagedMarkup, selfRegPickerKey, showToast, switchTab, toEnDigits,
    todayISO, checkRegistrantRows, DUPLICATE_GROUP_MESSAGE,
  } = shared;

  const citizenSpreadsheetColumns = Object.entries({
    nationalId: 'رقم الهوية', fullName: 'الاسم', requestType: 'نوع الطلب',
    phone: 'الهاتف', whatsapp: 'الواتساب', dob: 'تاريخ الميلاد',
    maritalStatus: 'الحالة الاجتماعية', spouse: 'بيانات الزوج/ة',
    familyCount: 'عدد أفراد الأسرة', familyMembers: 'أفراد الأسرة',
    address: 'العنوان', healthStatus: 'الوضع الصحي', notes: 'ملاحظات', createdAt: 'تاريخ التسجيل'
  });

  function exportSelfRegExcel(list) {
    const headers = citizenSpreadsheetColumns.map(([, label]) => label);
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
      const values = { ...r, requestType: reqTypeLabel, spouse: spouseStr, familyMembers: membersStr, healthStatus: healthFull };
      return citizenSpreadsheetColumns.map(([key]) => {
        const text = toEnDigits(values[key] ?? '');
        return key === 'familyCount' && /^\d{1,9}$/.test(text) ? Number(text) : text;
      });
    });
    const xlsx = window.XLSX;
    const sheet = xlsx.utils.aoa_to_sheet([headers, ...rows]);
    sheet['!cols'] = [16,32,14,17,17,16,21,55,18,65,40,32,42,26].map(wch => ({ wch }));
    sheet['!autofilter'] = { ref: sheet['!ref'] };
    const book = xlsx.utils.book_new();
    book.Workbook = { Views: [{ RTL: true }] };
    xlsx.utils.book_append_sheet(book, sheet, 'طلبات التسجيل الذاتي');
    xlsx.writeFile(book, `طلبات_التسجيل_الذاتي_${todayISO()}.xlsx`, { compression: true });
    showToast(`تم تجهيز ملف إكسل لعدد ${list.length} من طلبات التسجيل`);
  }

  function citizenImportDate(value) {
    const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(value);
    const iso = formatIsoDate(dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : value);
    const date = new Date(iso);
    return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : '';
  }

  function citizenImportFamilyCount(data, familyMembers) {
    const count = /^\d+(?:[.٫]0+)?$/.test(data.familyCount)
      ? Number(data.familyCount.replace('٫', '.')) : NaN;
    if (Number.isInteger(count) && count > 0 && count <= 2147483647) return count;
    const hasSpouse = ['متزوج/متزوجة', 'متزوج', 'متزوجة'].includes(data.maritalStatus) ||
      /(?:^|\|)\s*(?:الاسم|الهوية|الميلاد|الهاتف):\s*[^\s|]/.test(data.spouse);
    return 1 + Number(hasSpouse) + familyMembers.length;
  }

  function parseCitizenImportRows(sheet, managerId) {
    const [headers = [], ...body] = sheet;
    const columns = citizenSpreadsheetColumns;
    if (headers.length !== columns.length || columns.some(([, label], index) =>
      String(headers[index] ?? '').replace(/^\uFEFF/, '') !== label) ||
      body.some(row => row.slice(columns.length).some(cell => String(cell ?? '').trim()))) {
      throw new Error('تنسيق الملف لا يطابق كشف بيانات المواطنين. صدّر الكشف من هذه الشاشة وعدّل البيانات مع إبقاء أسماء الأعمدة وترتيبها كما هي.');
    }
    const records = new Map();
    let skipped = 0;
    for (const row of body) {
      if (!row.some(cell => String(cell ?? '').trim())) continue;
      const data = Object.fromEntries(columns.map(([key], index) => [key, toEnDigits(row[index] ?? '').trim()]));
      data.nationalId = data.nationalId.replace(/\s+/g, '');
      if (!/^\d{5,}$/.test(data.nationalId) || records.has(data.nationalId)) {
        skipped++;
        continue;
      }
      const parts = data.spouse.split(/\s*\|\s*/);
      const spouse = label => parts.find(part => part.startsWith(label))?.slice(label.length).trim() || '';
      const [healthStatus, ...healthDetails] = data.healthStatus.split(' - ');
      const created = data.createdAt;
      const createdDate = citizenImportDate(created);
      const createdTime = /^\d{4}-\d{2}-\d{2}[T ]/.test(created) ? Date.parse(created) : NaN;
      const familyMembers = data.familyMembers.split(/\s*\|\s*/).filter(value => value && value !== '-').map(value => {
        const formatted = /^(.*?) \((.+)\)$/.exec(value);
        if (!formatted) return { full_name: value };
        const details = formatted[2].split(' - ');
        const member = { full_name: formatted[1] };
        const other = [];
        for (const detail of details) {
          if (detail.startsWith('هوية:')) member.national_id = detail.slice(5).trim();
          else if (detail.startsWith('العمر:')) member.age = detail.slice(6).trim();
          else if (citizenImportDate(detail)) member.dob = citizenImportDate(detail);
          else other.push(detail);
        }
        if (other.length) member.relation = other.join(' - ');
        return member;
      });
      const now = new Date().toISOString();
      records.set(data.nationalId, {
        ...data, managerId, status: 'pending', requestType: data.requestType === 'تعديل' ? 'update' : 'new',
        dob: citizenImportDate(data.dob),
        spouseName: spouse('الاسم:'),
        spouseNationalId: spouse('الهوية:'),
        spouseDob: citizenImportDate(spouse('الميلاد:')),
        spousePhone: spouse('الهاتف:'),
        familyCount: citizenImportFamilyCount(data, familyMembers),
        familyMembers, healthStatus, healthDetails: healthDetails.join(' - '),
        createdAt: Number.isFinite(createdTime) ? new Date(createdTime).toISOString() : (createdDate || now),
        updatedAt: now
      });
    }
    return { rows: [...records.values()], skipped };
  }

  const citizenImportFields = Object.entries({
    fullName: 'full_name', phone: 'phone', whatsapp: 'whatsapp', dob: 'dob',
    maritalStatus: 'marital_status', familyCount: 'family_size', address: 'address',
    healthStatus: 'health_status', healthDetails: 'health_details', notes: 'notes',
    spouseName: 'spouse_name', spouseNationalId: 'spouse_id', spouseDob: 'spouse_dob',
    familyMembers: 'family_members'
  });

  function citizenImportInsert(row) {
    const fields = Object.fromEntries(citizenImportFields.map(([field, column]) => [column, row[field]]));
    return {
      ...fields, dob: row.dob || null, spouse_dob: row.spouseDob || null,
      manager_id: row.managerId, national_id: row.nationalId,
      request_type: row.requestType, status: 'pending',
      created_at: row.createdAt, updated_at: row.updatedAt
    };
  }

  async function saveCitizenImport(rows, write, { missing, isCurrent }) {
    while (isCurrent()) {
      const batch = rows.map(row => Object.fromEntries(
        Object.entries(row).filter(([key]) => !missing.has(key))
      ));
      const { data, error } = await write(batch);
      if (!error) return data;
      if (error.code !== 'PGRST204') throw error;
      const column = /could not find the ['"]([a-z_][a-z0-9_]*)['"] column of ['"]self_registrations['"]/i.exec(error.message)?.[1];
      if (!column || ['manager_id', 'national_id'].includes(column) ||
        !batch.some(row => Object.hasOwn(row, column))) throw error;
      missing.add(column);
    }
    return null;
  }

  function citizenImportValueIsEmpty(value) {
    return value == null || (typeof value === 'string' && !value.trim()) ||
      (Array.isArray(value) && !value.length);
  }

  async function fillMissingCitizenImportFields(client, current, incoming, context) {
    const existing = fromCloudRow('self_registrations', current);
    const patch = {};
    for (const [field, column] of citizenImportFields) {
      const value = incoming[field];
      if (citizenImportValueIsEmpty(value) || !citizenImportValueIsEmpty(existing[field])) continue;
      if (Object.hasOwn(current, column) && citizenImportValueIsEmpty(current[column])) {
        patch[column] = value;
      }
    }
    if (!Object.keys(patch).length) return null;
    const versioned = Object.hasOwn(current, 'updated_at');
    if (versioned) patch.updated_at = new Date().toISOString();
    return saveCitizenImport([patch], ([fields]) => {
      if (!Object.keys(fields).some(key => key !== 'updated_at')) return { data: null };
      let update = client.from('self_registrations').update(fields)
        .eq('manager_id', incoming.managerId).eq('national_id', incoming.nationalId);
      for (const key of Object.keys(fields)) {
        const previous = current[key];
        update = previous == null ? update.is(key, null) :
          Array.isArray(previous) ? update.filter(key, 'eq', JSON.stringify(previous)) : update.eq(key, previous);
      }
      return update.select('*').maybeSingle();
    }, context);
  }

  async function importSelfRegExcel(file) {
    if (!shared.canManageCitizenRequests()) return;
    const client = shared.cloudClient;
    if (!client || !navigator.onLine) { showToast('يلزم الاتصال بقاعدة البيانات لاستيراد بيانات المواطنين.', false); return; }
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) { showToast('اختر ملف إكسل أو CSV صالحاً.', false); return; }
    if (!/\.csv$/i.test(file.name)) {
      try { await ensureXlsxLoaded(); }
      catch { showToast('مكتبة إكسل غير متاحة حالياً. تأكد من الاتصال بالإنترنت وحاول مجدداً.', false); return; }
      if (!window.XLSX) { showToast('مكتبة إكسل غير متاحة حالياً. أعد تحميل الصفحة وحاول مجدداً.', false); return; }
    }
    const button = document.getElementById('importSelfRegExcelBtn');
    if (button.disabled) return;
    const generation = shared.authGeneration;
    const managerId = getActiveManagerId();
    const isCurrent = () => generation === shared.authGeneration && managerId === getActiveManagerId() && shared.canManageCitizenRequests();
    const context = { missing: new Set(), isCurrent };
    button.disabled = true;
    let imported = 0, updated = 0, skipped = 0;
    const acceptSavedRows = (data, action) => {
      const saved = data.map(row => fromCloudRow('self_registrations', row));
      const savedKeys = new Set(saved.map(selfRegPickerKey));
      state.selfRegistrations = [...saved, ...state.selfRegistrations.filter(row => !savedKeys.has(selfRegPickerKey(row)))];
      const baseline = shared.cloudStateBaseline?.self_registrations;
      if (baseline) shared.cloudStateBaseline.self_registrations = [...structuredClone(saved), ...baseline.filter(row => !savedKeys.has(selfRegPickerKey(row)))];
      recordAuditLog(action, 'self_registrations', managerId, `حفظ ${saved.length} سجل مواطن من إكسل`);
      refreshAllViews();
    };
    try {
      const parsed = parseCitizenImportRows(await readSpreadsheetFileToRows(file, { dateNF: 'yyyy-mm-dd', csvDelimiter: ',' }), managerId);
      const { rows } = parsed;
      skipped = parsed.skipped;
      if (!isCurrent()) return;
      if (!rows.length) { showToast('لا توجد صفوف صالحة للاستيراد.', false); return; }
      const existing = new Map();
      for (let start = 0; start < rows.length; start += 100) {
        const { data, error } = await client.from('self_registrations').select('*')
          .eq('manager_id', managerId).in('national_id', rows.slice(start, start + 100).map(row => row.nationalId));
        if (!isCurrent()) return;
        if (error) throw error;
        for (const row of data) existing.set(toEnDigits(row.national_id).trim(), row);
      }
      const candidates = rows.filter(row => !existing.has(row.nationalId) && row.fullName);
      const statuses = await checkRegistrantRows(candidates);
      if (!isCurrent()) return;
      const eligible = candidates.filter(row => statuses.get(selfRegPickerKey(row)) === 'new');
      skipped += rows.length - existing.size - eligible.length;
      for (const row of rows) {
        const current = existing.get(row.nationalId);
        if (!current) continue;
        const saved = await fillMissingCitizenImportFields(client, current, row, context);
        if (!isCurrent()) return;
        if (saved) {
          updated++;
          acceptSavedRows([saved], 'تعديل');
        } else skipped++;
      }
      for (let start = 0; start < eligible.length; start += 100) {
        if (!isCurrent()) return;
        const payload = eligible.slice(start, start + 100).map(citizenImportInsert);
        const data = await saveCitizenImport(payload,
          batch => client.from('self_registrations').insert(batch).select('*'), context);
        if (!isCurrent()) return;
        imported += data.length;
        acceptSavedRows(data, 'إضافة');
      }
      const groupConflict = [...statuses.values()].includes('duplicate_group');
      const omitted = context.missing.size ? ` لم تُحفظ الأعمدة غير المتاحة: ${[...context.missing].join('، ')}.` : '';
      showToast(`تمت إضافة ${imported} سجل جديد، واستكمال ${updated} سجل، وتجاوز ${skipped} صف بلا تغيير.${groupConflict ? ' ' + DUPLICATE_GROUP_MESSAGE : ''}${omitted}`, imported + updated > 0);
    } catch (error) {
      if (isCurrent()) {
        const reason = error?.message || 'تعذر حفظ البيانات في قاعدة البيانات.';
        showToast(`تمت إضافة ${imported} سجل واستكمال ${updated} سجل قبل توقف الاستيراد. ${reason}`, false);
      }
    } finally {
      button.disabled = false;
    }
  }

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

  async function readSpreadsheetFileToRows(file, { csvDelimiter, ...workbookOptions } = {}) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      await ensureXlsxLoaded();
      if (typeof window.XLSX !== 'undefined') {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('فشل قراءة الملف'));
          reader.onload = (evt) => {
            try {
              const wb = window.XLSX.read(new Uint8Array(evt.target.result), { type: 'array', ...workbookOptions });
              resolve(window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }));
            } catch (err) { reject(err); }
          };
          reader.readAsArrayBuffer(file);
        });
      }
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('فشل قراءة الملف'));
      reader.onload = (evt) => {
        const lines = String(evt.target.result).split(/\r?\n/);
        if (csvDelimiter) {
          const rows = [];
          let pending = [], inQuotes = false;
          for (const line of lines) {
            pending.push(line);
            if ((line.match(/"/g)?.length || 0) % 2) inQuotes = !inQuotes;
            if (!inQuotes) {
              rows.push(splitDelimitedLine(pending.join('\n'), csvDelimiter));
              pending = [];
            }
          }
          if (inQuotes) reject(new Error('الملف يحتوي على خلية CSV غير مكتملة.'));
          else resolve(rows);
          return;
        }
        resolve(lines.filter(l => l.trim()).map(l => l.includes('\t') ? splitDelimitedLine(l, '\t') : l.includes(',') ? splitDelimitedLine(l, ',') : l.includes(';') ? splitDelimitedLine(l, ';') : l.trim().split(/\s{2,}/)));
      };
      reader.readAsText(file);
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
    const normHeaders = firstRow.map(normAr);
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
    const existingBenIds = new Set(state.beneficiaries.map(b => b.nationalId));
    const existingNeedyIds = ctx.filterNewOnly ? new Set(state.needyFamilies.map(n => n.nationalId)) : null;
    dataRows.forEach(cols => {
      const getVal = (key) => {
        const cIdx = mapping[key];
        return (cIdx >= 0 && cIdx < cols.length) ? String(cols[cIdx] ?? '').trim() : '';
      };
      const rawId = toEnDigits(getVal('nationalId')).replace(/[^\d]/g, '');
      if (!rawId || rawId.length < 5) return;
      const famStr = toEnDigits(getVal('familyCount')).trim();
      const famNum = famStr ? parseInt(famStr, 10) : null;
      if (ctx.filterNewOnly && (existingBenIds.has(rawId) || existingNeedyIds.has(rawId))) return;
      parsed.push({
        nationalId: rawId, fullName: getVal('fullName'), phone: toEnDigits(getVal('phone')),
        dob: toEnDigits(getVal('dob')), maritalStatus: getVal('maritalStatus'),
        familyCount: (famNum && famNum > 0) ? famNum : null, education: getVal('education'),
        address: getVal('address'), healthStatus: getVal('healthStatus'), notes: getVal('notes'),
        customAidDesc: getVal('customAidDesc'), isExisting: existingBenIds.has(rawId)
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
    mountModal('excelMappingModal');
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
        nationalId: row.nationalId, managerId, fullName: row.fullName || '', phone: row.phone || '',
        dob: row.dob || '', maritalStatus: row.maritalStatus || '',
        familyCount: (row.familyCount && row.familyCount > 0) ? row.familyCount : '',
        education: row.education || '', address: row.address || '', healthStatus: row.healthStatus || '',
        notes: row.notes || '', isNewlyAdded: true, registrationPending: true,
        createdAt: nowDateTimeEn(), updatedAt: nowDateTimeEn()
      };
      state.beneficiaries.push(target);
      status = 'added';
    }
    return { target, status };
  }

  async function applyPickerExcelRows(parsedRows) {
    if (!parsedRows.length) { showToast('لم يتم العثور على أرقام هوية صالحة', false); return; }
    const generation = shared.authGeneration;
    const pickerTarget = state.pickerTarget;
    let checked;
    try {
      const managerId = shared.pickerWorkspace();
      checked = await filterRegistrantImport(parsedRows.map(row => ({ ...row, managerId })));
    } catch (error) {
      if (generation === shared.authGeneration) showToast(error?.message || 'تعذر فحص تكرار أرقام الهوية', false);
      return;
    }
    if (generation !== shared.authGeneration || pickerTarget !== state.pickerTarget) return;
    let linked = 0, added = 0;
    const benPayloads = [];
    checked.accepted.forEach(row => {
      const { target, status } = upsertBeneficiaryFromRow(row);
      if (status === 'added') added++; else linked++;
      if (status === 'added' || status === 'updated') benPayloads.push({ ...target });
      state.pickerTempSet.add(row.nationalId);
    });
    persistAll();
    if (benPayloads.length) batchUpsertToCloud('beneficiaries', benPayloads, 'national_id');
    shared.renderPickerTable();
    renderBeneficiaries();
    renderDashboard();
    document.getElementById('pickerImportStatus').textContent = `تم ربط ${linked} موجود مسبقاً وإضافة ${added} جديد للقاعدة.`;
    if (checked.conflict) showToast(registrationConflictMessage(checked.conflict), false);
    else showToast(`تم جلب ${linked} و إضافة ${added} اسم جديد`);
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
    shared.listPages.delete(document.getElementById('bulkPreviewPaginationBar'));
    const previewSec = document.getElementById('bulkPreviewSection'), confirmBtn = document.getElementById('bulkConfirmBtn');
    if (!rows.length) { previewSec.classList.add('hidden'); confirmBtn.disabled = true; return; }
    previewSec.classList.remove('hidden'); confirmBtn.disabled = false;
    document.getElementById('bulkStatsBadge').textContent = `تم تمييز ${rows.length} صف`;
    renderPagedMarkup('bulkPreviewPaginationBar', document.getElementById('bulkPreviewTableBody'), rows, page => page.map(r => `
      <tr class="hover:bg-slate-50">
        <td class="p-2 font-extrabold num-en">${escapeHtml(r.nationalId)}</td>
        <td class="p-2 font-semibold text-slate-800">${escapeHtml(r.fullName || '-')}</td>
        <td class="p-2 num-en">${escapeHtml(r.phone || '-')}</td>
        <td class="p-2 num-en">${escapeHtml(readFamilyCount(r) ?? '-')}</td>
        <td class="p-2">${escapeHtml(r.healthStatus || '-')}</td>
        <td class="p-2">${r.isExisting ? '<span class="bg-sky-100 text-sky-800 px-2 py-0.5 rounded font-bold">موجود (تحديث)</span>' : '<span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">جديد (إضافة)</span>'}</td>
      </tr>`).join(''));
  }

  function parseBulkInput() {
    const textEl = document.getElementById('bulkPasteTextarea');
    if (!textEl) return;
    const text = textEl.value.trim();
    if (!text) { renderBulkPreview([]); return; }
    const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
    renderBulkPreview(rowsArrayToParsedBeneficiaries(lines.map(l => l.includes('\t') ? splitDelimitedLine(l, '\t') : l.includes(',') ? splitDelimitedLine(l, ',') : l.includes(';') ? splitDelimitedLine(l, ';') : l.trim().split(/\s{2,}/))));
  }

  async function executeBulkImport() {
    if (state.role !== 'admin') return;
    if (!state.parsedBulkRows.length) return;
    const generation = shared.authGeneration;
    const rows = state.parsedBulkRows;
    const confirmButton = document.getElementById('bulkConfirmBtn');
    if (confirmButton.disabled) return;
    confirmButton.disabled = true;
    let checked;
    try {
      checked = await filterRegistrantImport(rows.map(row => ({ ...row, managerId: getActiveManagerId() })));
    } catch (error) {
      if (generation === shared.authGeneration) showToast(error?.message || 'تعذر فحص تكرار أرقام الهوية', false);
      return;
    } finally {
      if (generation === shared.authGeneration && state.parsedBulkRows === rows) confirmButton.disabled = false;
    }
    if (generation !== shared.authGeneration || state.parsedBulkRows !== rows) return;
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
    persistAll(); closeModal('bulkImportModal'); renderBeneficiaries(); shared.renderAidView(); renderDashboard(); shared.runAdvancedReport();
    if (checked.conflict) showToast(registrationConflictMessage(checked.conflict), false);
    else showToast(`تم الاستيراد: إضافة ${addedBen}، تحديث ${updatedBen}، وتسجيل ${addedAid} مساعدة.`);
    switchTab(state.bulkImportMode === 'aid_sheet' ? 'aid' : 'beneficiaries');
    if (benPayloads.length) batchUpsertToCloud('beneficiaries', benPayloads, 'national_id');
    if (aidPayloads.length) batchUpsertToCloud('aid_records', aidPayloads, 'id');
  }

  function openBulkImportModal(mode) {
    if (state.role !== 'admin') { showToast('عذراً: استيراد إكسل متاح للمدير فقط', false); return; }
    mountModal('bulkImportModal');
    setImportMode(mode === 'beneficiaries' ? 'beneficiary_sheet' : 'aid_sheet');
    const dateEl = document.getElementById('bulkAidDate');
    if (dateEl && !dateEl.value) dateEl.value = todayISO();
    document.getElementById('bulkPasteTextarea').value = '';
    document.getElementById('bulkPreviewSection').classList.add('hidden');
    document.getElementById('bulkConfirmBtn').disabled = true;
    openModal('bulkImportModal');
  }

  async function exportBeneficiariesList(list, filename) {
    if (!list.length) { showToast('لا توجد بيانات مستفيدين!', false); return; }
    await shared.adminData.downloadNativeExcel(shared.adminData.BENEFICIARY_HEADERS, list.map(shared.adminData.beneficiaryToRow), filename, 'سجل المستفيدين');
    showToast('تم تصدير كشف المستفيدين بصيغة Excel (.xlsx)');
  }

  function bindRegistrantImportEvents() {
    document.getElementById('benExportSelectedBtn').addEventListener('click', () => {
      if (state.role !== 'admin') return;
      const list = state.beneficiaries.filter(b => state.selectedBeneficiaryIds.has(selfRegPickerKey(b)));
      if (!list.length) { showToast('لا توجد بيانات مستفيدين!', false); return; }
      shared.adminData.openExportConfirmModal('تأكيد تصدير المحدد', `سيتم تصدير كشف المستفيدين المحددين (${list.length} مستفيد) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => exportBeneficiariesList(list, `كشف_مستفيدين_محددين_${todayISO()}`));
    });
    document.getElementById('exportBeneficiariesBtn').addEventListener('click', () => {
      if (state.role !== 'admin') return;
      const filtered = getFilteredBeneficiaries();
      const hasSelection = state.selectedBeneficiaryIds.size > 0;
      const list = hasSelection
        ? filtered.filter(b => state.selectedBeneficiaryIds.has(selfRegPickerKey(b)))
        : filtered;
      if (!list.length) { showToast('لا توجد بيانات مستفيدين للتصدير!', false); return; }
      const title = hasSelection ? 'تأكيد تصدير المحدد' : 'تأكيد تصدير سجل المسجلين';
      const message = hasSelection
        ? `سيتم تصدير السجلات المحددة (${list.length} مستفيد) بصيغة Excel (.xlsx). هل تود المتابعة؟`
        : `سيتم تصدير السجلات المطابقة للبحث والفلترة الحالية (${list.length} مستفيد) بصيغة Excel (.xlsx). هل تود المتابعة؟`;
      const filename = hasSelection ? `كشف_مستفيدين_محددين_${todayISO()}` : `كشف_المستفيدين_${todayISO()}`;
      shared.adminData.openExportConfirmModal(title, message, () => exportBeneficiariesList(list, filename));
    });

    const selfRegExcelInput = document.getElementById('selfRegExcelInput');
    document.getElementById('importSelfRegExcelBtn').addEventListener('click', () => {
      if (shared.canManageCitizenRequests()) selfRegExcelInput.click();
    });
    selfRegExcelInput.addEventListener('change', () => {
      const file = selfRegExcelInput.files[0];
      selfRegExcelInput.value = '';
      if (file) void importSelfRegExcel(file);
    });
    const exportButton = document.getElementById('exportSelfRegExcelBtn');
    exportButton?.addEventListener('click', () => {
      if (!shared.canManageCitizenRequests() || exportButton.disabled) return;
      const generation = shared.authGeneration;
      const manager = getActiveManagerId();
      const current = () => generation === shared.authGeneration && shared.canManageCitizenRequests()
        && manager === getActiveManagerId();
      const list = getFilteredSelfRegistrations().filter(row =>
        shared.isSuperAdmin() || String(row.managerId || 'main') === manager);
      if (!list.length) { showToast('لا توجد طلبات لتصديرها!', false); return; }
      shared.adminData.openExportConfirmModal('تصدير بيانات المواطنين',
        `سيشمل ملف إكسل جميع النتائج المطابقة للبحث من كل الصفحات وعددها ${list.length}، مع بيانات أفراد الأسرة. هل تريد المتابعة؟`, async () => {
          if (!current() || exportButton.disabled) return;
          exportButton.disabled = true;
          try {
            await ensureXlsxLoaded();
            if (current()) exportSelfRegExcel(list);
          } catch {
            if (current()) showToast(window.XLSX ? 'تعذّر إنشاء ملف إكسل. حاول مجددًا.' : 'تعذّر تحميل مكتبة إكسل. تحقق من اتصال الإنترنت وأعد المحاولة.', false);
          } finally {
            exportButton.disabled = false;
          }
        });
    });

    registerModalBinder('namesPickerModal', () => {
      document.getElementById('pickerToggleImportBtn')?.addEventListener('click', () => {
        if (state.role !== 'admin') { showToast('عذراً: استيراد إكسل متاح للمدير فقط', false); return; }
        document.getElementById('pickerImportBox').classList.toggle('hidden');
      });
      document.getElementById('pickerChooseFileBtn')?.addEventListener('click', () => document.getElementById('pickerExcelFileInput').click());
      document.getElementById('pickerExcelFileInput')?.addEventListener('change', async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { openExcelMappingModal(await readSpreadsheetFileToRows(f), 'picker'); }
        catch { showToast('تعذر قراءة ملف الإكسل', false); }
        finally { e.target.value = ''; }
      });
      document.getElementById('pickerApplyPasteBtn')?.addEventListener('click', () => {
        const text = document.getElementById('pickerPasteInput').value.trim();
        if (!text) { showToast('يرجى لصق البيانات أو اختيار ملف أولاً', false); return; }
        const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
        applyPickerExcelRows(rowsArrayToParsedBeneficiaries(lines.map(l => l.includes('\t') ? splitDelimitedLine(l, '\t') : l.includes(',') ? splitDelimitedLine(l, ',') : splitDelimitedLine(l, ';'))));
      });
      document.getElementById('pickerExportExcelBtn')?.addEventListener('click', () => {
        const ids = Array.from(state.pickerTempSet);
        const targetLabel = state.pickerTarget === 'workshop' ? 'تدريب العمل' : state.pickerTarget === 'aid' ? 'المساعدة' : 'الحالات';
        const msg = ids.length > 0 ? `سيتم تصدير كشف ${targetLabel} (${ids.length} اسم محدد) بصيغة Excel (.xlsx). هل تود المتابعة؟` : 'لم يتم تحديد أسماء؛ سيتم تصدير نموذج فارغ بمثال توضيحي بصيغة Excel (.xlsx). هل تود المتابعة؟';
        shared.adminData.openExportConfirmModal('تأكيد تصدير الكشف', msg, async () => {
          const rows = ids.length > 0
            ? ids.map(id => { const b = state.beneficiaries.find(x => x.nationalId === id); return b ? shared.adminData.beneficiaryToRow(b) : [id, '', '', '', '', '', '', '', '', '']; })
            : [['401928374', 'مثال: محمد إبراهيم النجار', '0599123456', '1982-04-15', 'متزوج', 6, 'ثانوي', 'حي الزيتون', 'سليم', '']];
          await shared.adminData.downloadNativeExcel(shared.adminData.BENEFICIARY_HEADERS, rows, `كشف_الاسماء_${todayISO()}`, 'الأسماء المختارة');
          showToast('تم تصدير كشف الإكسل (.xlsx) بنجاح');
        });
      });
    });

    registerModalBinder('bulkImportModal', () => {
      document.getElementById('importTabAid')?.addEventListener('click', () => setImportMode('aid_sheet'));
      document.getElementById('importTabBen')?.addEventListener('click', () => setImportMode('beneficiary_sheet'));
      document.getElementById('bulkDownloadTemplateBtn')?.addEventListener('click', () => {
        shared.adminData.openExportConfirmModal('تأكيد تنزيل نموذج الإكسل', 'سيتم تنزيل ملف نموذج استيراد المستفيدين المعتمد بصيغة Excel (.xlsx). هل تود المتابعة؟', async () => {
          await shared.adminData.downloadNativeExcel(shared.adminData.BENEFICIARY_HEADERS, [['401928374', 'محمد إبراهيم النجار', '0599123456', '1982-04-15', 'متزوج', 6, 'ثانوي', 'حي الزيتون', 'سليم', '']], 'نموذج_استيراد_المستفيدين', 'نموذج البيانات');
          showToast('تم تنزيل نموذج الإكسل المعتمد (.xlsx)');
        });
      });
      document.getElementById('bulkChooseFileBtn')?.addEventListener('click', () => document.getElementById('bulkCsvFileInput').click());
      document.getElementById('bulkCsvFileInput')?.addEventListener('change', async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { openExcelMappingModal(await readSpreadsheetFileToRows(f), 'bulk'); }
        catch { showToast('تعذر قراءة ملف الإكسل', false); }
        finally { e.target.value = ''; }
      });
      document.getElementById('bulkPasteTextarea')?.addEventListener('input', parseBulkInput);
      document.getElementById('bulkConfirmBtn')?.addEventListener('click', executeBulkImport);
    });

    registerModalBinder('excelMappingModal', () => {
      document.getElementById('excelMappingTableBody')?.addEventListener('change', (e) => {
        const sel = e.target.closest('[data-map-field]');
        if (!sel || !state.excelMappingContext) return;
        state.excelMappingContext.mapping[sel.dataset.mapField] = parseInt(sel.value, 10);
        renderExcelMappingPreview();
      });
      document.getElementById('confirmExcelMappingBtn')?.addEventListener('click', () => {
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
    });
  }

  return { openBulkImportModal, bindRegistrantImportEvents };
};
