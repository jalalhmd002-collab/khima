// Local bulk review. A suggested person is never the target of a write.
window.__tamkeenModules.bulkReview = function (shared, parseDate) {
  const { state, normAr, toEnDigits, isValidNationalID, isValidPhone, extractAllRecordNationalIds,
    selfRegPickerKey, getActiveManagerId, nowDateTimeEn, recordAuditLog, todayISO } = shared;
  const { educationStatuses, educationLevels, noSchool, normalizeMaritalOptionValue, spouseGender } = shared.familyRules;
  const matcher = window.__tamkeenModules.pickerMatching(shared);
  const text = v => String(v ?? '').trim();
  const digits = v => toEnDigits(text(v)).replace(/[\s-]/g, '');
  const validId = v => /^\d{9}$/.test(v) && isValidNationalID(v);
  const validPhone = v => /^\d{10}$/.test(v) && isValidPhone(v);
  const fail = msg => { throw new Error(msg); };

  function checkPerson(person, role) {
    const name = text(person.full_name ?? person.fullName);
    if (!name || !/\p{L}/u.test(name)) fail(role + ' · الاسم الكامل مطلوب');
    const id = digits(person.national_id ?? person.nationalId);
    if (!validId(id)) fail(role + ' · رقم الهوية غير صالح');
    const dob = parseDate(toEnDigits(person.dob));
    if (!dob || dob < '1920-01-01' || dob > todayISO()) fail(role + ' · تاريخ الميلاد غير صالح');
    if (!['ذكر','أنثى'].includes(person.gender)) fail(role + ' · الجنس مطلوب');
    const {educationStatus, educationLevel} = person;
    if (!educationStatuses.includes(educationStatus)) fail(role + ' · الحالة التعليمية غير صالحة');
    if (educationStatus !== noSchool && !educationLevels.includes(educationLevel))
      fail(role + ' · المستوى التعليمي مطلوب');
    return { full_name:name, national_id:id, dob, gender:person.gender, educationStatus,
      educationLevel:educationStatus === noSchool ? '' : educationLevel };
  }

  function health(person) {
    const status = text(person.healthStatus ?? person.health_status);
    const flag = person.isSick ?? person.is_sick;
    const sick = status ? /^مريض(?:\s*[-:–].*)?$/.test(status) : flag;
    if (status ? !sick && !['سليم','سليم والحمد لله'].includes(status) : typeof flag !== 'boolean')
      fail('الحالة الصحية مطلوبة (سليم أو مريض)');
    const disease = text(status.match(/^مريض\s*[-:–]\s*(.+)$/)?.[1] ||
      person.illnessName || person.illness_name || person.healthDetails);
    if (sick && (!disease || disease === '-')) fail('اسم المرض مطلوب');
    return { is_sick:sick, illness_name:sick ? disease : '', health_status:sick ? 'مريض - ' + disease : 'سليم' };
  }

  function relatives(raw, spouse, gender) {
    let list = raw ?? [];
    if (typeof list === 'string') {
      try { list = JSON.parse(list); } catch { fail('صيغة بيانات أفراد الأسرة غير صالحة'); }
    }
    if (!Array.isArray(list)) fail('بيانات أفراد الأسرة يجب أن تكون مصفوفة');
    return list.map((p,i) => {
      if (!p || typeof p !== 'object') fail('بيانات فرد غير صالحة');
      const role = (spouse ? 'الزوج/الزوجة ' : 'التابع ') + (i+1);
      const expected = spouse ? spouseGender(gender) : p.gender;
      if (spouse && p.gender && p.gender !== expected) fail('الجنس غير متوافق مع بيانات الزوج');
      const fields = checkPerson({ ...p, gender:expected },role);
      return { ...p, ...fields, ...health(p), ...(spouse ? {} : { relation:p.relation || 'ابن/تابع' }) };
    });
  }

  function prepare(raw, previous, managerId) {
    const cf = previous?.citizenFamily || {};
    const base = { ...cf, ...previous };
    const { customAidDesc, spouses:sp, familyMembers:members, ...values } = raw;
    const person = { ...base, ...values };
    const head = checkPerson({ ...person, national_id:raw.nationalId, full_name:person.fullName },'رب الأسرة');
    const phone = digits(person.phone), altPhone = digits(person.altPhone || person.whatsapp);
    if (!validPhone(phone) || (altPhone && !validPhone(altPhone))) fail('رقم الهاتف غير صالح');
    if (!text(person.address) || person.address === '-') fail('العنوان مطلوب');
    const maritalStatus = normalizeMaritalOptionValue(person.maritalStatus);
    if (!['متزوج/متزوجة','أعزب/عزباء','أرمل/أرملة','مطلق/مطلقة','مهجور/ة'].includes(maritalStatus))
      fail('الحالة الاجتماعية غير صالحة');
    if (previous && (sp || members)) fail('عدّل أفراد الأسرة من بطاقة الأسرة للحفاظ على هوياتهم');
    const spouses = relatives(sp ?? base.spouses,true,head.gender);
    const familyMembers = relatives(members ?? base.familyMembers,false,head.gender);
    if (maritalStatus === 'متزوج/متزوجة' ? !spouses.length || spouses.length > (head.gender === 'ذكر' ? 4 : 1)
        : spouses.length || base.spouseNationalId || base.spouseName) fail('راجع بيانات الزوج أو الزوجات والحالة الاجتماعية');
    const familyCount = 1 + spouses.length + familyMembers.length;
    if (person.familyCount != null && person.familyCount !== '' && Number(toEnDigits(person.familyCount)) !== familyCount)
      fail('عدد أفراد الأسرة لا يطابق البيانات المفصلة');
    if (raw.illnessName && !raw.healthStatus && !previous) fail('اختر الحالة الصحية مع اسم المرض');
    if (raw.illnessName && !raw.healthStatus) person.healthStatus = 'مريض';
    if (raw.illnessName && raw.healthStatus?.startsWith('مريض')) person.healthStatus = 'مريض';
    const h = health(person);
    if (raw.illnessName && !h.is_sick) fail('اسم المرض يتعارض مع الحالة الصحية');
    if (raw.educationLevel && head.educationStatus === noSchool) fail('المستوى يتعارض مع الحالة التعليمية');
    const family = { ...cf, gender:head.gender, educationStatus:head.educationStatus, educationLevel:head.educationLevel,
      altPhone, whatsapp:altPhone, isSick:h.is_sick, illnessName:h.illness_name, healthDetails:h.illness_name,
      spouses, familyMembers, spouseName:spouses[0]?.full_name || '', spouseNationalId:spouses[0]?.national_id || '',
      spouseDob:spouses[0]?.dob || '' };
    if (head.gender === 'ذكر' && (base.isPregnant || base.isBreastfeeding)) fail('راجع بيانات الأمومة في بطاقة الأسرة');
    return { ...previous, ...values, ...family, citizenFamily:family, managerId, phone, dob:head.dob,
      maritalStatus, familyCount, healthStatus:h.health_status, education:head.educationLevel || head.educationStatus,
      nationalId:previous?.nationalId ?? head.national_id };
  }

  function classify(inputs, aid) {
    const managerId = getActiveManagerId();
    const local = state.beneficiaries.filter(b => (b.managerId || 'main') === managerId);
    const byId = new Map(local.map(b => [digits(b.nationalId),b]));
    const owners = new Map();
    for (const record of [...state.beneficiaries,...state.selfRegistrations]) {
      for (const {id} of extractAllRecordNationalIds(record)) {
        if (!owners.has(id)) owners.set(id,[]);
        owners.get(id).push(record);
      }
    }
    const headCounts = new Map();
    for (const {raw} of inputs) {
      const id = digits(raw.nationalId);
      headCounts.set(id,(headCounts.get(id) || 0) + 1);
    }
    const claimed = new Map();
    const items = inputs.map(({raw,line}) => {
      const id = digits(raw.nationalId);
      const previous = byId.get(id);
      const item = { raw,line,previous,action:'skip',kind:'invalid' };
      try {
        if (!validId(id)) fail('رقم الهوية إلزامي ويجب أن يجتاز التحقق من 9 أرقام');
        if (headCounts.get(id) > 1) fail('رقم هوية مكرر في الملف');
        if (aid) {
          if (!previous) fail('غير مسجل في كشف المسجلين — أضفه أولاً من شاشة المسجلين');
          if (previous.beneficiaryStatus !== 'active') fail('السجل بتصنيف «خارجي» — اضغط «إدخال للمخيم» من شاشة المسجلين أولاً');
          item.data = previous;
          item.kind = 'exact';
          item.action = 'link';
          if (raw.fullName && normAr(raw.fullName) !== normAr(previous.fullName)) {
            item.kind = 'similar';
            item.action = 'skip';
            item.candidate = previous;
            item.blockUpdate = true;
            item.reason = 'نفس الهوية مع اختلاف الاسم عن كشف المسجلين · راجع قبل الربط';
          }
          return item;
        }
        const data = prepare({...raw,nationalId:id},previous,managerId);
        const ids = extractAllRecordNationalIds(data).map(p => p.id);
        if (new Set(ids).size !== ids.length) fail('تكرار الهوية داخل الأسرة');
        for (const memberId of ids) {
          if (owners.get(memberId)?.some(b => b !== previous && !(previous && state.selfRegistrations.includes(b) &&
              selfRegPickerKey(b) === selfRegPickerKey(previous)))) fail('الهوية مسجلة بالفعل ضمن أسرة أخرى أو طلب تسجيل');
        }
        item.data = data;
        item.kind = previous ? 'exact' : 'new';
        if (previous && raw.fullName && normAr(raw.fullName) !== normAr(previous.fullName)) {
          item.kind = 'similar';
          item.candidate = previous;
          item.reason = 'نفس الهوية مع اختلاف الاسم · راجع التصحيح';
          item.blockUpdate = local.some(b => b !== previous && normAr(b.fullName) === normAr(raw.fullName));
          if (item.blockUpdate) item.reason = 'الاسم مرتبط بهوية أخرى · التحديث محظور';
        }
        for (const memberId of ids) {
          const prior = claimed.get(memberId);
          if (prior) {
            prior.kind = item.kind = 'invalid';
            prior.error = item.error = 'رقم هوية مكرر في الملف · ' + memberId;
          } else claimed.set(memberId,item);
        }
      } catch (e) { item.error = e.message; }
      return item;
    });
    const fresh = items.filter(i => i.kind === 'new');
    const results = matcher.match(fresh.map(i => ({name:i.data.fullName,id:''})),local,1);
    fresh.forEach((item,index) => {
      const hit = results[index].matches[0];
      if (!hit) { item.action = 'add'; return; }
      item.kind = 'similar';
      item.candidate = hit.person;
      item.reason = hit.reason + ' (' + Math.round(hit.score*100) + '%) · اختلاف الهوية يمنع الدمج';
    });
    return items;
  }

  function syncLinks(row) {
    const {nationalId:id,fullName,phone,managerId} = row;
    for (const aid of state.aidRecords) {
      if (selfRegPickerKey(aid) !== selfRegPickerKey(row)) continue;
      aid.beneficiaryName = fullName;
      aid.beneficiaryPhone = phone;
    }
    for (const workshop of state.workshops) {
      if ((workshop.managerId || 'main') !== managerId) continue;
      const attendees = Array.isArray(workshop.attendees)
        ? workshop.attendees.filter(a => digits(a?.nationalId ?? a?.id) === id) : [];
      if (!attendees.length && !(Array.isArray(workshop.attendeeIds) && workshop.attendeeIds.some(v => digits(v) === id)) &&
          !Object.hasOwn(workshop.attendeeNames || {},id) && !Object.hasOwn(workshop.attendeePhones || {},id)) continue;
      for (const attendee of attendees) Object.assign(attendee,{fullName,phone});
      (workshop.attendeeNames ??= {})[id] = fullName;
      (workshop.attendeePhones ??= {})[id] = phone;
    }
  }

  function save(item) {
    const now = nowDateTimeEn(), actor = state.currentUser;
    const record = item.previous || { beneficiaryStatus:'active', createdAt:now, createdBy:actor.id,
      createdByName:actor.fullName, isNewlyAdded:true, registrationPending:true };
    Object.assign(record,item.data,{updatedAt:now,updatedBy:actor.id,updatedByName:actor.fullName});
    if (item.previous) syncLinks(record);
    else state.beneficiaries.push(record);
    recordAuditLog(item.previous ? 'تعديل' : 'إضافة','المستفيدين',record.nationalId,record.fullName + ' · استيراد إكسل');
    return record;
  }
  return { classify, save };
};
