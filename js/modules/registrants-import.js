// Spreadsheet import, export, column mapping, and bulk beneficiary/aid sheet processing
window.__tamkeenModules = window.__tamkeenModules || {};
window.__tamkeenModules.registrantsImport = function createTamkeenRegistrantsImport(shared) {
  'use strict';

  const {
    state, closeModal, ensureXlsxLoaded, escapeHtml,
    filterRegistrantImport, formatFamilyMemberText, formatIsoDate, fromCloudRow,
    getActiveManagerId, getFilteredBeneficiaries, getFilteredSelfRegistrations, mountModal, normAr,
    openModal, persistAll, recordAuditLog, refreshAllViews, registerModalBinder,
    registrationConflictMessage, selfRegPickerKey, showToast, switchTab, toEnDigits,
    todayISO, checkRegistrantRows, DUPLICATE_GROUP_MESSAGE,
    normalizeSpouses, normalizePersonHealth,
  } = shared;

  const citizenSpreadsheetColumns = Object.entries({
    nationalId: 'رقم الهوية', fullName: 'الاسم', gender: 'الجنس', requestType: 'نوع الطلب',
    phone: 'الهاتف', altPhone: 'الهاتف البديل', dob: 'تاريخ الميلاد',
    maritalStatus: 'الحالة الاجتماعية', spouse: 'بيانات الزوجات/الزوج',
    familyCount: 'عدد أفراد الأسرة', familyMembers: 'أفراد الأسرة',
    address: 'العنوان', healthStatus: 'الوضع الصحي', notes: 'ملاحظات', createdAt: 'تاريخ التسجيل'
  });

  function exportSelfRegExcel(list) {
    const headers = citizenSpreadsheetColumns.map(([, label]) => label);
    const rows = list.map(r => {
      const membersStr = Array.isArray(r.familyMembers) && r.familyMembers.length
        ? r.familyMembers.map(formatFamilyMemberText).join(' | ')
        : '';
      const spouses = normalizeSpouses(r.spouses, r);
      const spouseStr = spouses.map((sp, idx) => {
        const spHealth = normalizePersonHealth(sp);
        const flags = [
          spHealth.isSick ? `مريض: ${spHealth.illnessName || 'غير محدد'}` : 'سليم',
          sp.is_pregnant ? 'حامل' : '',
          sp.is_breastfeeding ? 'مرضعة' : ''
        ].filter(Boolean).join('، ');
        return [
          spouses.length > 1 ? `(${idx + 1})` : '',
          sp.full_name ? `الاسم: ${sp.full_name}` : '',
          sp.national_id ? `الهوية: ${toEnDigits(sp.national_id)}` : '',
          sp.dob ? `الميلاد: ${toEnDigits(sp.dob)}` : '',
          flags ? `الحالة: ${flags}` : ''
        ].filter(Boolean).join(' - ');
      }).join(' | ');
      const reqTypeLabel = (r.requestType || r.request_type) === 'update' ? 'تعديل' : 'جديد';
      const health = normalizePersonHealth(r);
      const maternity = r.gender === 'أنثى' ? [r.isPregnant ? 'حامل' : '', r.isBreastfeeding ? 'مرضعة' : ''].filter(Boolean).join('، ') : '';
      const healthFull = [health.healthStatus, maternity].filter(Boolean).join(' | ');
      const values = { ...r, altPhone: r.altPhone || r.whatsapp || '', requestType: reqTypeLabel, spouse: spouseStr, familyMembers: membersStr, healthStatus: healthFull };
      return citizenSpreadsheetColumns.map(([key]) => {
        const text = toEnDigits(values[key] ?? '');
        return key === 'familyCount' && /^\d{1,9}$/.test(text) ? Number(text) : text;
      });
    });
    const xlsx = window.XLSX;
    const sheet = xlsx.utils.aoa_to_sheet([headers, ...rows]);
    sheet['!cols'] = [16,32,10,14,17,17,16,21,65,18,65,40,36,42,26].map(wch => ({ wch }));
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
        ...data, whatsapp: data.altPhone || '', managerId, status: 'pending', requestType: data.requestType === 'تعديل' ? 'update' : 'new',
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
    { key: 'educationLevel', label: 'المستوى التعليمي', aliases: ['المستوى التعليمي', 'التعليم', 'المؤهل', 'الشهاده', 'التخصص', 'education'] },
    { key: 'address', label: 'العنوان / السكن', aliases: ['العنوان بالتفصيل', 'العنوان', 'مكان السكن', 'السكن', 'الحي', 'عنوان', 'address'] },
    { key: 'healthStatus', label: 'الوضع الصحي', aliases: ['الوضع الصحي', 'الحاله الصحيه', 'الصحه', 'صحي', 'health'] },
    { key: 'notes', label: 'ملاحظات', aliases: ['ملاحظات', 'ملاحظه', 'notes', 'note'] },
    { key:'gender', label:'الجنس', aliases:['النوع','gender','sex'] },
    { key:'educationStatus', label:'الحالة التعليمية', aliases:['حالة التعليم','education status','education_status'] },
    { key:'illnessName', label:'اسم المرض', aliases:['illness','disease'] },
    { key:'altPhone', label:'الهاتف البديل', aliases:['رقم الهاتف البديل','الجوال البديل','هاتف 2','جوال بديل','alt phone','secondary phone','whatsapp'] },
    { key:'region', label:'المنطقة', aliases:['منطقة','القطاع','area','district','zone'] },
    { key:'spouses', label:'الأزواج JSON', aliases:['بيانات الزوجات','بيانات الزوج','الزوجات'] },
    { key:'familyMembers', label:'التابعون JSON', aliases:['الأبناء','التابعون','family_members'] }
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

  const review = window.__tamkeenModules.bulkReview(shared,citizenImportDate);
  const headerKey = value => normAr(value).replace(/[\s_*()\-/]+/g,'');
  function autoDetectColumnMapping(rows) {
    if (!rows?.length) return null;
    const fields = IMPORT_FIELD_DEFS;
    const mapping = Object.fromEntries(fields.map(f => [f.key,-1]));
    const names = rows[0].map(headerKey);
    // Reserve exact aliases first so the alternate phone cannot take the primary phone column.
    for (const def of fields) {
      const aliases = [def.key,def.label,...def.aliases].map(headerKey);
      mapping[def.key] = names.findIndex((value,i) => value && aliases.includes(value) && !Object.values(mapping).includes(i));
    }
    const hasHeader = Object.values(mapping).some(i => i >= 0);
    if (hasHeader) {
      for (const def of fields) {
        if (mapping[def.key] >= 0) continue;
        const aliases = [def.label,...def.aliases].map(headerKey).filter(x => x.length >= 4);
        mapping[def.key] = names.findIndex((value,i) => !Object.values(mapping).includes(i) &&
          aliases.some(alias => value.includes(alias)));
      }
    }
    const width = rows.reduce((n,r) => Math.max(n,r.length),0);
    if (!hasHeader) {
      fields.forEach((f,i) => { if (i < width) mapping[f.key] = i; });
    }
    const headers = Array.from({length:width},(_,i) => (hasHeader && rows[0][i]) || 'عمود ' + colIdxToLetter(i));
    const dataRows = rows.map((cols,i) => ({cols,line:i+1})).filter(({cols,line}) =>
      !(hasHeader && line === 1) && cols.some(v => String(v ?? '').trim()));
    return {fields,mapping,headers,dataRows};
  }

  function decisions(ctx) {
    const active = ctx.items.filter(i => i.action !== 'skip');
    const added = active.filter(i => i.action === 'add').length;
    const updated = active.filter(i => i.action === 'update').length;
    const skipped = ctx.items.length - active.length;
    const summary = 'إضافة ' + added + ' · تحديث ' + updated + ' · تجاوز ' + skipped;
    return { active,summary };
  }

  function updateSummary(ctx) {
    const {active,summary} = decisions(ctx);
    document.getElementById('bulkDecisionSummary').textContent = summary;
    document.getElementById('confirmExcelMappingBtn').disabled = !active.length || !!ctx.saving;
  }

  function renderExcelMappingPreview() {
    const ctx = state.excelMappingContext;
    if (!ctx) return;
    if (ctx.target === 'picker') return renderRecipientPreview(ctx);
    const box = document.getElementById('bulkExcelPreview');
    const mapped = ctx.fields.filter(f => ctx.mapping[f.key] >= 0);
    const indexes = mapped.map(f => ctx.mapping[f.key]);
    document.getElementById('mapTotalRowsCount').textContent = ctx.dataRows.length;
    if (ctx.mapping.nationalId < 0 || new Set(indexes).size !== indexes.length) {
      ctx.items = [];
      box.textContent = 'حدّد عمود الهوية واستخدم كل عمود مرة واحدة فقط.';
      document.getElementById('confirmExcelMappingBtn').disabled = true;
      return;
    }
    ctx.inputs = ctx.dataRows.map(({cols,line}) => {
      const raw = {};
      for (const f of mapped) {
        const value = String(cols[ctx.mapping[f.key]] ?? '').trim();
        if (value) raw[f.key] = value;
      }
      return {raw,line};
    });
    ctx.items = review.classify(ctx.inputs);
    ctx.items.forEach((item,index) => {
      item.index = index;
    });
    const group = key => ctx.items.filter(i => i.kind === key);
    const exact = group('exact'), fresh = group('new'), similar = group('similar'), errors = group('invalid');
    const esc = v => escapeHtml(String(v ?? ''));
    const detail = source => `<dl class="bulk-fields">${mapped.map(f =>
      `<div><dt>${esc(f.label)}</dt><dd>${esc(source[f.key] || '—')}</dd></div>`).join('')}</dl>`;
    const compare = item => {
      const saved = item.previous || item.candidate;
      const fields = ctx.fields.filter(f => ['nationalId','fullName','phone','region'].includes(f.key) ||
        (item.raw[f.key] && String(saved[f.key] ?? '') !== item.raw[f.key]));
      return `<div class="bulk-compare"><b>الحقل</b><b>الملف</b><b>المسجل</b>${fields.map(f =>
        `<span>${esc(f.label)}</span><span>${esc(item.raw[f.key] || '—')}</span><span>${esc(saved[f.key] || '—')}</span>`).join('')}</div>`;
    };
    const action = (item,value,label) => `<label><input type="radio" name="review-${item.index}" data-row="${item.index}" value="${value}" ${item.action === value ? 'checked' : ''}> ${label}</label>`;
    box.innerHTML = `
      <div class="flex flex-wrap gap-2">
        <span class="qm-stat qm-stat-id">مطابق ${exact.length}</span>
        <span class="qm-stat qm-badge-partial">جديد ${fresh.length}</span>
        <span class="qm-stat qm-stat-name">للمراجعة ${similar.length}</span>
        <span class="qm-stat qm-stat-none">مرفوض ${errors.length}</span>
      </div>
      <p>الخلايا الفارغة تحفظ القيم السابقة. لا يمكن تغيير رقم الهوية.</p>
      ${errors.length ? `<details open><summary>أخطاء الصفوف (${errors.length})</summary><div class="bulk-scroll">${errors.map(i =>
        `<p>صف ${i.line} · ${esc(i.raw.nationalId || 'بلا هوية')}${i.raw.fullName ? ' · ' + esc(i.raw.fullName) : ''} · ${esc(i.error)}</p>`).join('')}</div></details>` : ''}
      ${exact.length ? `<label class="block"><input type="checkbox" id="bulkUpdateExact"> تحديث جميع الهويات المطابقة</label>
        <details><summary>عرض المطابقين (${exact.length})</summary><div class="bulk-scroll">${exact.map(item =>
          `<article><label><input type="checkbox" data-update="${item.index}"> تحديث صف ${item.line}</label>${compare(item)}</article>`).join('')}</div></details>` : ''}
      <details open><summary>سجلات جديدة · عرض ${Math.min(50,fresh.length)} من ${fresh.length}</summary>
        <div class="bulk-scroll">${fresh.slice(0,50).map(item => `<article>صف ${item.line}${detail(item.raw)}</article>`).join('')}</div></details>
      <details open><summary>مراجعة التشابه والتعارض (${similar.length})</summary>
        <div class="bulk-scroll">${similar.map(item => `<article><b>صف ${item.line} · ${esc(item.reason)}</b>
          ${compare(item)}<div class="flex gap-3 flex-wrap">${action(item,'skip','تجاهل')}
          ${!item.previous ? action(item,'add','إضافة كجديد') : item.blockUpdate ? '' : action(item,'update','تحديث الموجود بنفس الهوية')}</div></article>`).join('')}</div></details>
      <strong class="block p-2 bg-slate-50" id="bulkDecisionSummary" aria-live="polite"></strong>`;
    updateSummary(ctx);
  }

  function changeDecision(event) {
    const ctx = state.excelMappingContext;
    if (!ctx || ctx.target !== 'bulk' || ctx.saving) return;
    const el = event.target;
    if (el.dataset.row != null) {
      ctx.items[el.dataset.row].action = el.value;
    } else {
      const all = document.getElementById('bulkUpdateExact');
      const boxes = [...document.querySelectorAll('#bulkExcelPreview [data-update]')];
      for (const check of boxes) {
        if (el === all) check.checked = all.checked;
        ctx.items[check.dataset.update].action = check.checked ? 'update' : 'skip';
      }
      all.checked = boxes.every(c => c.checked);
      all.indeterminate = !all.checked && boxes.some(c => c.checked);
    }
    updateSummary(ctx);
  }

  function openExcelMappingModal(rawRows, target) {
    const picker = target === 'picker';
    const detected = picker ? recipientColumns(rawRows) : autoDetectColumnMapping(rawRows);
    if (!detected || detected.dataRows.length === 0) {
      showToast('الملف فارغ أو لا يحتوي على صفوف بيانات صالحة', false);
      return;
    }
    mountModal('excelMappingModal');
    state.excelMappingContext = picker
      ? { ...detected, target, selection:state.pickerTempSet, generation:shared.authGeneration }
      : { ...detected, target, managerId:getActiveManagerId(), generation:shared.authGeneration };
    document.getElementById('pickerExcelPreview').classList.toggle('hidden', !picker);
    document.getElementById('bulkExcelPreview').classList.toggle('hidden', picker);
    document.getElementById('mappingCountLabel').firstChild.nodeValue = picker ? 'صفوف المطابقة فقط ' : 'صفوف الملف ';
    document.getElementById('confirmExcelMappingBtn').disabled = false;
    document.getElementById('confirmExcelMappingBtn').textContent = picker ? 'اعتماد التحديد فقط' : 'تأكيد واستيراد البيانات';
    const tbody = document.getElementById('excelMappingTableBody');
    const fields = picker ? recipientFields : detected.fields;
    tbody.innerHTML = fields.map(def => {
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

  const matcher = window.__tamkeenModules.pickerMatching(shared);
  const recipientFields = IMPORT_FIELD_DEFS.slice(0,2).map(field => ({
    ...field, label:field.label.replace(' *','')
  }));

  function recipientColumns(rows) {
    const dataRows = rows.filter(row => row.some(cell => String(cell ?? '').trim()));
    if (!dataRows.length) return null;
    const mapping = { nationalId:-1, fullName:-1 };
    for (const field of recipientFields) {
      mapping[field.key] = dataRows[0].findIndex(cell => field.aliases.includes(normAr(cell)));
    }
    const hasHeader = Object.values(mapping).some(i => i >= 0);
    const labels = hasHeader ? dataRows.shift() : [];
    const width = dataRows.reduce((n,row) => Math.max(n,row.length),labels.length);
    const headers = Array.from({length:width}, (_,i) => labels[i] || 'عمود ' + colIdxToLetter(i));
    if (!hasHeader) {
      const sample = dataRows[0];
      mapping.nationalId = sample.findIndex(v => /^\d{9}$/.test(toEnDigits(v).replace(/[\s-]/g,'')));
      mapping.fullName = sample.findIndex(v => /\p{L}/u.test(String(v)));
      if (width === 1 && mapping.nationalId < 0 && mapping.fullName < 0) mapping.nationalId = 0;
    }
    return { headers, dataRows, mapping };
  }

  function renderRecipientPreview(ctx) {
    const confirm = document.getElementById('confirmExcelMappingBtn');
    const sameColumn = ctx.mapping.nationalId >= 0 && ctx.mapping.nationalId === ctx.mapping.fullName;
    confirm.disabled = sameColumn || (ctx.mapping.nationalId < 0 && ctx.mapping.fullName < 0);
    if (confirm.disabled) {
      document.getElementById('pickerExcelPreview').textContent = sameColumn
        ? 'اختر عمودين مختلفين للاسم والهوية.' : 'اختر عمود الاسم أو رقم الهوية للمطابقة.';
      return;
    }
    const entries = ctx.dataRows
      .map((row,index) => {
        const id = String(row[ctx.mapping.nationalId] ?? '').trim();
        const name = String(row[ctx.mapping.fullName] ?? '').trim();
        return { id, name, raw:'سطر ' + (index+1) + ' · ' + [name,id].filter(Boolean).join(' — ') };
      })
      .filter(e => e.id || e.name);
    const results = matcher.match(entries, shared.pickerPool(), 5);
    document.getElementById('mapTotalRowsCount').textContent = entries.length;
    ctx.allowed = new Set();
    const exactItems = [];
    const reviewItems = [];
    const unmatchedItems = [];
    const seenExactIds = new Set();
    let duplicateCount = 0;

    for (const result of results) {
      if (result.type === 'exact' && result.matches.length) {
        const id = toEnDigits(String(result.matches[0].person.nationalId || '')).trim();
        if (seenExactIds.has(id)) {
          duplicateCount++;
          unmatchedItems.push({ ...result, isDuplicate: true, duplicateLabel: `${result.matches[0].person.fullName} (${id})` });
        } else {
          seenExactIds.add(id);
          exactItems.push(result);
        }
      } else if (result.matches.length) {
        reviewItems.push(result);
      } else {
        unmatchedItems.push(result);
      }
    }

    ctx.previewCounts = {
      exact: exactItems.length,
      review: reviewItems.length,
      unmatched: unmatchedItems.filter(i => !i.isDuplicate).length,
      duplicate: duplicateCount
    };

    const summaryBar = `<div class="flex flex-wrap items-center gap-1.5 mb-2">
      <span class="picker-badge-exact">تطابق تام: <span class="num-en mr-1">${exactItems.length}</span></span>
      ${reviewItems.length ? `<span class="picker-badge-fuzzy">للمراجعة: <span class="num-en mr-1">${reviewItems.length}</span></span>` : ''}
      ${ctx.previewCounts.unmatched ? `<span class="picker-alert-chip picker-alert-chip-unmatched">غير مطابق/ناقص: <span class="num-en">${ctx.previewCounts.unmatched}</span></span>` : ''}
      ${duplicateCount ? `<span class="picker-alert-chip picker-alert-chip-duplicate">مكرر بالملف: <span class="num-en">${duplicateCount}</span></span>` : ''}
    </div>`;

    const sections = [
      ['تطابق تام — محدد تلقائياً', exactItems, 'picker-group-exact', 'exact'],
      ['تطابق مشابه — للمراجعة اليدوية', reviewItems, 'picker-group-fuzzy', 'fuzzy'],
      ['غير مطابق أو ناقص أو مكرر (تم التخطي)', unmatchedItems, '', 'none']
    ];
    const preview = document.getElementById('pickerExcelPreview');
    preview.innerHTML = '<p class="text-slate-600 mb-2">للاختيار من المسجلين فقط. لن تُضاف أو تُعدّل أي سجلات. راجع الهوية قبل اعتماد التشابه.</p>' +
      summaryBar +
      sections.filter(([,items]) => items.length > 0).map(([label,items,headerCls,kind]) => {
        const rows = items.map(result => {
          if (result.isDuplicate) {
            return `<div class="p-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>${escapeHtml(result.raw)}</span>
              <span class="picker-alert-chip picker-alert-chip-duplicate">مكرر · ${escapeHtml(result.duplicateLabel)}</span>
            </div>`;
          }
          const options = result.matches.map(({person,score,reason}) => {
            const id = toEnDigits(String(person.nationalId || '')).trim();
            ctx.allowed.add(id);
            const checked = kind === 'exact' && !shared.isPickerExcluded(id);
            const pct = Math.min(99, Math.round(score * 100));
            const badge = kind === 'exact'
              ? '<span class="picker-badge-exact">تطابق تام</span>'
              : `<span class="picker-badge-fuzzy">تشابه <span class="num-en mr-0.5">${pct}%</span></span>`;
            return `<label class="flex items-center gap-2 p-2 cursor-pointer ${kind === 'exact' ? 'picker-row-exact' : 'picker-row-fuzzy'}">
              <input type="checkbox" data-recipient-id="${escapeHtml(id)}" ${checked ? 'checked' : ''}>
              <span><span class="font-bold">${escapeHtml(person.fullName)}</span> ${badge} · <span class="num-en">${escapeHtml(id)}</span> · <span class="num-en">${escapeHtml(person.phone || '')}</span>
              <small class="block picker-match-hint">${escapeHtml(reason)} · ${Math.round(score*100)}%</small></span></label>`;
          }).join('');
          const unmatchedTag = kind === 'none'
            ? `<span class="picker-alert-chip ${result.type === 'incomplete' ? 'picker-alert-chip-incomplete' : 'picker-alert-chip-unmatched'}">${result.type === 'incomplete' ? 'ناقص' : 'غير مطابق'}</span>`
            : '';
          return `<div class="p-2 border-b border-slate-200">${escapeHtml(result.raw)} ${unmatchedTag}${options}</div>`;
        }).join('');
        return `<section class="mb-2 border border-slate-200 rounded-xl overflow-hidden"><h4 class="p-2 font-bold ${headerCls ? headerCls : 'bg-slate-50 text-slate-700'}">${label} (<span class="num-en">${items.length}</span>)</h4>${rows}</section>`;
      }).join('');
  }

  function confirmRecipientSelection(ctx) {
    if (state.role !== 'admin' || ctx.selection !== state.pickerTempSet ||
        ctx.generation !== shared.authGeneration || document.getElementById('namesPickerModal').classList.contains('hidden')) return;
    const eligible = new Set(shared.pickerPool().map(person => toEnDigits(String(person.nationalId || '')).trim()));
    const ids = new Set();
    document.querySelectorAll('#pickerExcelPreview [data-recipient-id]:checked').forEach(box => {
      const id = toEnDigits(String(box.dataset.recipientId || '')).trim();
      if (ctx.allowed.has(id) && eligible.has(id)) ids.add(id);
    });
    if (!ids.size) return showToast('اختر اسماً مسجلاً ومؤهلاً من نتائج المطابقة', false);
    ids.forEach(id => shared.selectRecipient(id,true));
    const skippedUnmatched = ctx.previewCounts?.unmatched || 0;
    const skippedDuplicate = ctx.previewCounts?.duplicate || 0;
    state.excelMappingContext = null;
    closeModal('excelMappingModal');
    document.getElementById('pickerSearchInput').value = '';
    shared.renderPickerTable();
    const parts = [`تم اعتماد ${toEnDigits(String(ids.size))} من المسجلين دون تعديل السجلات`];
    if (skippedUnmatched > 0) parts.push(`تخطي ${toEnDigits(String(skippedUnmatched))} غير مطابق`);
    if (skippedDuplicate > 0) parts.push(`منع ${toEnDigits(String(skippedDuplicate))} مكرر`);
    showToast(parts.join(' · '));
  }

  function parseBulkInput() {
    document.getElementById('bulkConfirmBtn').disabled = !document.getElementById('bulkPasteTextarea').value.trim();
  }

  function reviewPaste() {
    const text = document.getElementById('bulkPasteTextarea').value;
    const rows = text.split(/\r?\n/).map(line => {
      if (line.includes('\t')) return line.split('\t');
      if (line.includes('|')) return line.split('|');
      const sep = [';',','].find(char => line.includes(char));
      return sep ? splitDelimitedLine(line,sep) : line.trim().split(/\s{2,}/);
    });
    openExcelMappingModal(rows,'bulk');
  }

  async function executeBulkImport(ctx) {
    const current = () => state.role === 'admin' && ctx.generation === shared.authGeneration &&
      ctx.managerId === getActiveManagerId() && ctx === state.excelMappingContext &&
      !document.getElementById('excelMappingModal').classList.contains('hidden');
    if (!current() || ctx.saving) return;
    const {active,summary} = decisions(ctx);
    if (!active.length) return;
    const items = ctx.items;
    ctx.saving = true;
    updateSummary(ctx);
    try {
      const checked = await filterRegistrantImport(active.map(i => i.data));
      if (!current() || items !== ctx.items) return;
      if (checked.accepted.length !== active.length) return showToast(registrationConflictMessage(checked.conflict),false);
      // Recheck the entire sheet, including overlapping household IDs, before the first write.
      const fresh = review.classify(ctx.inputs);
      for (const item of active) {
        const next = fresh[item.index];
        const allowed = next.kind !== 'invalid' && !next.blockUpdate &&
          (item.action === 'add' ? !next.previous : item.action === 'update' && !!next.previous);
        if (!allowed || next.previous !== item.previous || next.kind !== item.kind ||
            JSON.stringify(next.data) !== JSON.stringify(item.data)) {
          renderExcelMappingPreview();
          return showToast('تغيّرت البيانات. راجع المعاينة المحدثة قبل الحفظ.',false);
        }
      }
      for (const item of active) review.save(item);
      recordAuditLog('استيراد','المستفيدين','Excel',summary);
      persistAll();
      state.excelMappingContext = null;
      closeModal('excelMappingModal');
      closeModal('bulkImportModal');
      shared.listPages.delete(document.getElementById('benPaginationBar'));
      shared.syncCreatorFilterDropdown();
      switchTab('beneficiaries');
      refreshAllViews();
      showToast('تم الاستيراد · ' + summary);
    } catch (error) {
      if (current()) showToast(error.message || 'تعذر الاستيراد',false);
    } finally {
      ctx.saving = false;
      if (current() && ctx.items.length) updateSummary(ctx);
    }
  }

  function downloadBeneficiariesTemplate() {
    shared.adminData.openExportConfirmModal('تأكيد تنزيل نموذج الإكسل', 'سيتم تنزيل ملف نموذج استيراد المستفيدين المعتمد بصيغة Excel (.xlsx). هل تود المتابعة؟', async () => {
      const example = {nationalId:'100000009',fullName:'مثال محمد علي حسن',phone:'0590000000',
        dob:'1982-04-15',maritalStatus:'أعزب',familyCount:'1',educationLevel:'ثانوي (توجيهي)',
        address:'عنوان تجريبي',healthStatus:'سليم',gender:'ذكر',educationStatus:'أنهى الدراسة / متخرج'};
      const fields = IMPORT_FIELD_DEFS;
      await shared.adminData.downloadNativeExcel(fields.map(f => f.label),[fields.map(f => example[f.key] || '')],
        'نموذج_استيراد_المستفيدين','نموذج البيانات');
      showToast('تم تنزيل نموذج الإكسل المعتمد (.xlsx)');
    });
  }

  async function importBeneficiariesExcelFile(file) {
    if (!file || state.role !== 'admin') return;
    const generation = shared.authGeneration;
    try {
      const rows = await readSpreadsheetFileToRows(file, { dateNF: 'yyyy-mm-dd' });
      if (generation === shared.authGeneration && state.role === 'admin') {
        openExcelMappingModal(rows, 'bulk');
      }
    } catch {
      showToast('تعذر قراءة ملف الإكسل', false);
    }
  }

  function openBulkImportModal() {
    if (state.role !== 'admin') { showToast('عذراً: استيراد إكسل متاح للمدير فقط', false); return; }
    mountModal('bulkImportModal');
    document.getElementById('bulkPasteTextarea').value = '';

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
    document.getElementById('importSelfRegExcelBtn')?.addEventListener('click', () => {
      if (shared.canManageCitizenRequests()) selfRegExcelInput.click();
    });
    selfRegExcelInput?.addEventListener('change', () => {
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
        document.getElementById('pickerExcelFileInput').click();
      });
      document.getElementById('pickerExcelFileInput').addEventListener('change', async e => {
        const file = e.target.files[0];
        if (!file || state.role !== 'admin') return;
        const selection = state.pickerTempSet, generation = shared.authGeneration;
        try {
          const rows = await readSpreadsheetFileToRows(file);
          if (generation === shared.authGeneration && selection === state.pickerTempSet &&
              !document.getElementById('namesPickerModal').classList.contains('hidden')) openExcelMappingModal(rows,'picker');
        } catch { showToast('تعذر قراءة ملف الإكسل', false); }
        finally { e.target.value = ''; }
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
      document.getElementById('bulkDownloadTemplateBtn')?.addEventListener('click', downloadBeneficiariesTemplate);
      document.getElementById('bulkChooseFileBtn')?.addEventListener('click', () => document.getElementById('bulkCsvFileInput').click());
      document.getElementById('bulkCsvFileInput')?.addEventListener('change', async (e) => {
        const f = e.target.files[0]; if (!f) return;
        const generation = shared.authGeneration;
        try {
          const rows = await readSpreadsheetFileToRows(f,{dateNF:'yyyy-mm-dd'});
          if (generation === shared.authGeneration && state.role === 'admin' &&
              !document.getElementById('bulkImportModal').classList.contains('hidden')) openExcelMappingModal(rows,'bulk');
        }
        catch { showToast('تعذر قراءة ملف الإكسل', false); }
        finally { e.target.value = ''; }
      });
      document.getElementById('bulkPasteTextarea')?.addEventListener('input', parseBulkInput);
      document.getElementById('bulkConfirmBtn')?.addEventListener('click', reviewPaste);
    });

    registerModalBinder('excelMappingModal', () => {
      document.getElementById('bulkExcelPreview').addEventListener('change',changeDecision);
      document.getElementById('pickerExcelPreview').addEventListener('change', e => {
        const id = e.target.dataset.recipientId;
        if (!id) return;
        for (const box of e.currentTarget.querySelectorAll('[data-recipient-id]')) {
          if (box.dataset.recipientId === id) box.checked = e.target.checked;
        }
      });
      document.getElementById('excelMappingTableBody')?.addEventListener('change', (e) => {
        const sel = e.target.closest('[data-map-field]');
        if (!sel || !state.excelMappingContext) return;
        state.excelMappingContext.mapping[sel.dataset.mapField] = parseInt(sel.value, 10);
        renderExcelMappingPreview();
      });
      document.getElementById('confirmExcelMappingBtn')?.addEventListener('click', () => {
        const ctx = state.excelMappingContext;
        if (!ctx) return;
        if (ctx.target === 'picker') return confirmRecipientSelection(ctx);
        if (ctx.target === 'bulk') executeBulkImport(ctx);
      });
    });
  }

  return { openBulkImportModal, downloadBeneficiariesTemplate, importBeneficiariesExcelFile, bindRegistrantImportEvents };
};
