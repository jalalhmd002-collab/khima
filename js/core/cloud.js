// Supabase cloud sync, realtime subscriptions, and offline queue reconciliation
if (typeof window.ENABLE_CLOUD_SYNC === 'undefined') {
  window.ENABLE_CLOUD_SYNC = true;
}
window.__tamkeenCore = window.__tamkeenCore || {};
window.__tamkeenCore.cloudHelpers = {
  isCloudSyncEnabled() {
    return window.ENABLE_CLOUD_SYNC === true;
  },
  cloudPick(obj, ...keys) {
    for (const key of keys) if (obj && obj[key] !== undefined) return obj[key];
    return undefined;
  },
  toIntOrNull(val) {
    if (val === '' || val === null || val === undefined) return null;
    const n = parseInt(window.__tamkeenCore.utils.toEnDigits(String(val)).trim(), 10);
    return Number.isFinite(n) ? n : null;
  },
  readFamilyCount(row) {
    const { toIntOrNull } = window.__tamkeenCore.cloudHelpers;
    return toIntOrNull(row?.familyCount) ?? toIntOrNull(row?.family_count) ??
      toIntOrNull(row?.family_size) ?? toIntOrNull(row?._raw?.family_size);
  }
};

window.__tamkeenCore.cloud = function createTamkeenCloud(deps) {
  'use strict';

  const {
    state, DEFAULT_LOOKUPS, WELCOME_CONFIG, AUDIT_LOG_LIMIT,
    toEnDigits, todayISO, nowDateTimeEn, normalizeCampaigns, normalizeChildrenArr,
    showToast, getActiveManagerId, isSuperAdmin, getSessionRole,
    updateRoleUI, switchTab, canVisitScreen, refreshAllViews, lockManagerApp,
    redactOtherPasswordHashes, rememberBellMessages, canViewBellMessage, scopeBellMessageQuery,
    idbGet, idbSet, idbQueueAll, idbEnqueue, idbDequeue,
    saveStateToIndexedDB, flushPendingStateSave, markQueuedSnapshotSynced,
    getLocalEditRevision, getAuthGeneration,
    getAnnouncementOwnerId, getAnnouncementRevision, queryOwnerAnnouncement,
    setOwnerAnnouncements, campaignEditor, loadCampaignLinks,
    loadCitizenNotifications, mergeCloudRegistrants, registrantInWorkspace,
    selfRegPickerKey, DUPLICATE_GROUP_MESSAGE, DUPLICATE_WORKSPACE_MESSAGE,
  } = deps;

  const { isCloudSyncEnabled, cloudPick, toIntOrNull, readFamilyCount } = window.__tamkeenCore.cloudHelpers;
  const { normalizeSpouses, normalizeFamilyMembers, normalizePersonHealth, computeFamilyCount } = window.__tamkeenCore.utils;

  const SUPABASE_URL = 'https://gpkxanlxqzeczqfsjuee.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_XBPTuhX4qA_o2GcC16S06g_jKZqF0EJ';
  const MANAGER_SCOPED_TABLES = new Set([
    'app_users', 'beneficiaries', 'aid_records', 'workshops', 'needy_families',
    'donors', 'aid_templates', 'trainers', 'pending_requests', 'self_registrations',
    'audit_logs', 'manager_workspaces', 'campaign_links'
  ]);
  const SUPABASE_TABLES = [
    'manager_workspaces', 'campaign_links', 'app_users', 'beneficiaries', 'aid_records',
    'workshops', 'needy_families', 'donors', 'aid_templates', 'trainers',
    'app_settings', 'pending_requests', 'self_registrations', 'audit_logs'
  ];
  const CLOUD_TABLES = {
    manager_workspaces: { stateKey: 'managerWorkspaces', pk: 'manager_id', columns: '*' },
    campaign_links: { stateKey: 'campaignLinks', pk: 'id', columns: 'id,manager_id,topic_title,description,external_link,is_active,created_at' },
    app_users: { stateKey: 'usersList', pk: 'id', columns: 'id,username,full_name,role,is_active,created_at,manager_id,max_staff,campaign_title,region_name,duplicate_group' },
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

  // Never attach the private header to the citizen site or the public login client.
  function sessionClient(token) {
    return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: token ? { 'x-tamkeen-session': token } : {} }
    });
  }
  let supabaseClient = null;
  try {
    if (typeof window.supabase?.createClient === 'function') supabaseClient = sessionClient(null);
  } catch (error) {
    console.warn('Supabase client initialization failed:', error);
  }
  let cloudClient = null;
  let cloudSyncRunning = null;
  let cloudDownload = null;
  let downloadTables = null;
  let syncIssue = '';
  let syncedOnce = false;
  let statusRevision = 0;
  let statusText = '';
  let cloudSyncInitialized = false;
  let initialCloudSyncPending = false;
  let initialCloudSyncTimer = null;
  let cloudSyncInterval = null;
  let lastCloudSyncAt = -Infinity;
  let cloudStateBaseline = null;
  let saveErrorRevision = 0;

  function familyCountCloudFields(row, column = 'family_count') {
    const count = readFamilyCount(row);
    const known = row._rawKeys?.filter(key => key === 'family_count' || key === 'family_size');
    return known?.length ? Object.fromEntries(known.map(key => [key, count])) : { [column]: count };
  }

  function lookupKey() {
    const id = getActiveManagerId();
    return id === 'main' ? 'custom_lookups' : 'custom_lookups:' + id;
  }

  const householdSnapshotKey = '_citizen_household_v1';
  const householdAliases = {
    gender: ['gender'],
    educationStatus: ['educationStatus', 'education_status'],
    educationLevel: ['educationLevel', 'education_level'],
    isSick: ['isSick', 'is_sick'],
    illnessName: ['illnessName', 'illness_name', 'healthDetails', 'health_details'],
    healthStatus: ['healthStatus', 'health_status'],
    isPregnant: ['isPregnant', 'is_pregnant'],
    isBreastfeeding: ['isBreastfeeding', 'is_breastfeeding', 'is_nursing'],
    altPhone: ['altPhone', 'alt_phone', 'whatsapp', 'whatsapp_number'],
    spouses: ['spouses']
  };

  function readHousehold(row) {
    const nested = row.citizenFamily ?? row.citizen_family;
    const family = nested && typeof nested === 'object' && !Array.isArray(nested) ? nested : {};
    const rawMembers = row.familyMembers ?? row.family_members ?? family.familyMembers ?? family.family_members;
    function snapshotFrom(raw) {
      if (typeof raw === 'string') {
        try { raw = JSON.parse(raw); } catch { return undefined; }
      }
      return Array.isArray(raw) ? raw.find(entry => entry && Object.hasOwn(entry, householdSnapshotKey))?.[householdSnapshotKey] : undefined;
    }
    const snapshot = snapshotFrom(rawMembers) ?? family[householdSnapshotKey] ??
      snapshotFrom(family.family_members ?? family.familyMembers);
    const sources = [snapshot, row, family].filter(source => source && typeof source === 'object' && !Array.isArray(source));
    const result = { ...family };
    delete result[householdSnapshotKey];
    delete result.family_members;
    for (const [field, aliases] of Object.entries(householdAliases)) {
      for (const source of sources) {
        const value = aliases.map(key => source[key]).find(value => value != null);
        if (value === undefined) continue;
        result[field] = value;
        break;
      }
    }
    const memberRows = rawMembers ?? snapshot?.family_members ?? snapshot?.familyMembers;
    if (memberRows != null) result.familyMembers = normalizeFamilyMembers(memberRows);
    if (result.spouses != null) result.spouses = normalizeSpouses(result.spouses);
    if (result.altPhone != null) result.whatsapp = result.altPhone;
    return result;
  }

  function toCloudRow(table, obj) {
    if (!obj) return null;
    const mgrId = cloudPick(obj, 'managerId', 'manager_id') || getActiveManagerId();
    if (table === 'app_settings') return { key: obj.key || lookupKey(), value: obj.value || obj };
    if (table === 'manager_workspaces') return { manager_id: cloudPick(obj, 'managerId', 'manager_id') || 'main', region_name: cloudPick(obj, 'regionName', 'region_name') || '', max_staff: toIntOrNull(cloudPick(obj, 'maxStaff', 'max_staff')) ?? 5, external_link: cloudPick(obj, 'externalLink', 'external_link') || '', is_active: cloudPick(obj, 'isActive', 'is_active') !== false, updated_at: cloudPick(obj, 'updatedAt', 'updated_at') || nowDateTimeEn() };
    if (table === 'campaign_links') return { id: obj.id, manager_id: mgrId, topic_title: cloudPick(obj, 'topicTitle', 'topic_title') || '', description: obj.description || '', external_link: mgrId === 'main' ? '' : cloudPick(obj, 'externalLink', 'external_link') || '', is_active: cloudPick(obj, 'isActive', 'is_active') === true, created_at: cloudPick(obj, 'createdAt', 'created_at') || nowDateTimeEn() };
    if (table === 'app_users') return { id: obj.id, username: obj.username, ...(cloudPick(obj, 'passwordHash', 'password_hash') ? { password_hash: cloudPick(obj, 'passwordHash', 'password_hash') } : {}), full_name: cloudPick(obj, 'fullName', 'full_name'), role: obj.role, manager_id: mgrId, region_name: cloudPick(obj, 'regionName', 'region_name') || '', max_staff: toIntOrNull(cloudPick(obj, 'maxStaff', 'max_staff')), campaign_title: cloudPick(obj, 'campaignTitle', 'campaign_title') || '', is_active: cloudPick(obj, 'isActive', 'is_active') !== false, created_at: cloudPick(obj, 'createdAt', 'created_at') || nowDateTimeEn() };
    if (table === 'beneficiaries') {
      const household = readHousehold(obj);
      const health = normalizePersonHealth(household);
      const spouses = normalizeSpouses(household.spouses, {
        spouseName: obj.spouseName ?? obj.citizenFamily?.spouseName,
        spouseNationalId: obj.spouseNationalId ?? obj.citizenFamily?.spouseNationalId,
        spouseDob: obj.spouseDob ?? obj.citizenFamily?.spouseDob,
        spousePhone: obj.spousePhone ?? obj.citizenFamily?.spousePhone
      });
      const familyMembers = household.familyMembers || [];
      const altPhone = household.altPhone ?? '';
      const gender = household.gender || '';
      const isPregnant = gender === 'أنثى' && Boolean(household.isPregnant);
      const isBreastfeeding = gender === 'أنثى' && Boolean(household.isBreastfeeding);
      const mergedCitizenFamily = {
        ...household,
        gender,
        altPhone,
        whatsapp: altPhone,
        isSick: health.isSick,
        illnessName: health.illnessName,
        healthDetails: health.illnessName,
        isPregnant,
        isBreastfeeding,
        spouses,
        spouseName: spouses[0]?.full_name || '',
        spouseNationalId: spouses[0]?.national_id || '',
        spouseDob: spouses[0]?.dob || '',
        familyMembers,
        beneficiaryStatus: obj.beneficiaryStatus || 'active',
        ...(obj.sourceRegistrationId ? { sourceRegistrationId: String(obj.sourceRegistrationId) } : {})
      };
      return {
        national_id: cloudPick(obj, 'nationalId', 'national_id'),
        full_name: cloudPick(obj, 'fullName', 'full_name'),
        phone: obj.phone || '',
        dob: obj.dob || '',
        marital_status: cloudPick(obj, 'maritalStatus', 'marital_status') || '',
        ...familyCountCloudFields(obj),
        education: household.educationLevel || household.educationStatus || obj.education || '',
        address: obj.address || '',
        health_status: health.healthStatus,
        notes: obj.notes || '',
        citizen_family: mergedCitizenFamily,
        ...(obj.sourceRegistrationId && obj._rawKeys?.includes('source_registration_id')
          ? { source_registration_id: String(obj.sourceRegistrationId) }
          : {}),
        manager_id: mgrId,
        created_by: cloudPick(obj, 'createdBy', 'created_by') || null,
        created_by_name: cloudPick(obj, 'createdByName', 'created_by_name') || '',
        created_at: cloudPick(obj, 'createdAt', 'created_at') || nowDateTimeEn(),
        updated_by: cloudPick(obj, 'updatedBy', 'updated_by') || null,
        updated_by_name: cloudPick(obj, 'updatedByName', 'updated_by_name') || '',
        updated_at: cloudPick(obj, 'updatedAt', 'updated_at') || nowDateTimeEn()
      };
    }
    if (table === 'aid_records') return { id: obj.id, national_id: cloudPick(obj, 'nationalId', 'national_id'), beneficiary_name: cloudPick(obj, 'beneficiaryName', 'beneficiary_name') || '', beneficiary_phone: cloudPick(obj, 'beneficiaryPhone', 'beneficiary_phone') || '', type: obj.type || '', date: obj.date || '', aid_name: cloudPick(obj, 'aidName', 'aid_name') || '', template_id: cloudPick(obj, 'templateId', 'template_id') || null, description: obj.description || '', amount: obj.amount || '', staff: obj.staff || '', donor_id: cloudPick(obj, 'donorId', 'donor_id') || null, notes: obj.notes || '', source_type: cloudPick(obj, 'sourceType', 'source_type') || 'direct', manager_id: mgrId };
    if (table === 'workshops') return { id: obj.id, title: obj.title || '', trainer: obj.trainer || '', date: obj.date || '', location: obj.location || '', donor_id: cloudPick(obj, 'donorId', 'donor_id') || null, attendee_count: toIntOrNull(cloudPick(obj, 'attendeeCount', 'attendee_count')) ?? 0, attendee_ids: cloudPick(obj, 'attendeeIds', 'attendee_ids') || [], manager_id: mgrId };
    if (table === 'needy_families') return { national_id: cloudPick(obj, 'nationalId', 'national_id'), difficulty_level: cloudPick(obj, 'difficultyLevel', 'difficulty_level') || '', added_date: cloudPick(obj, 'addedDate', 'added_date') || todayISO(), manager_id: mgrId };
    if (table === 'donors') return { id: obj.id, name: obj.name || '', type: obj.type || '', phone: obj.phone || '', address: obj.address || '', notes: obj.notes || '', manager_id: mgrId };
    if (table === 'aid_templates') return { id: obj.id, name: obj.name || '', date: obj.date || '', type: obj.type || '', amount: obj.amount || '', notes: obj.notes || '', manager_id: mgrId };
    if (table === 'trainers') return { id: obj.id, name: obj.name || '', specialty: obj.specialty || '', phone: obj.phone || '', notes: obj.notes || '', manager_id: mgrId };
    if (table === 'pending_requests') return { id: obj.id, request_type: cloudPick(obj, 'requestType', 'request_type'), national_id: cloudPick(obj, 'nationalId', 'national_id') || '', old_data: cloudPick(obj, 'oldData', 'old_data') ?? null, new_data: cloudPick(obj, 'newData', 'new_data') ?? null, submitted_by_id: cloudPick(obj, 'submittedById', 'submitted_by_id') || '', submitted_by_name: cloudPick(obj, 'submittedByName', 'submitted_by_name') || '', submitted_at: cloudPick(obj, 'submittedAt', 'submitted_at') || nowDateTimeEn(), status: obj.status || 'pending', reviewed_by_name: cloudPick(obj, 'reviewedByName', 'reviewed_by_name') || '', reviewed_at: cloudPick(obj, 'reviewedAt', 'reviewed_at') || '', review_note: cloudPick(obj, 'reviewNote', 'review_note') || '', manager_id: mgrId };
    if (table === 'self_registrations') {
      const health = normalizePersonHealth(obj);
      const spouses = normalizeSpouses(obj.spouses, obj);
      const familyMembers = normalizeFamilyMembers(cloudPick(obj, 'familyMembers', 'family_members'));
      const altPhone = cloudPick(obj, 'altPhone', 'alt_phone', 'whatsapp') || '';
      const gender = obj.gender || '';
      const firstSpouse = spouses[0] || {};
      const base = {
        id: (obj.id === '' || obj.id === undefined) ? null : obj.id,
        national_id: cloudPick(obj, 'nationalId', 'national_id') || '',
        full_name: cloudPick(obj, 'fullName', 'full_name') || '',
        gender,
        education_status: obj.educationStatus ?? obj.citizenFamily?.educationStatus,
        education_level: obj.educationLevel ?? obj.citizenFamily?.educationLevel,
        phone: obj.phone || '',
        alt_phone: altPhone,
        whatsapp: altPhone,
        dob: obj.dob || null,
        marital_status: cloudPick(obj, 'maritalStatus', 'marital_status') || '',
        ...familyCountCloudFields(obj, 'family_size'),
        manager_id: mgrId,
        address: obj.address || '',
        health_status: health.healthStatus,
        health_details: health.illnessName,
        is_sick: health.isSick,
        illness_name: health.illnessName,
        is_pregnant: gender === 'أنثى' ? Boolean(obj.isPregnant ?? obj.is_pregnant) : false,
        is_breastfeeding: gender === 'أنثى' ? Boolean(obj.isBreastfeeding ?? obj.is_breastfeeding) : false,
        notes: obj.notes || '',
        spouses,
        spouse_name: firstSpouse.full_name || cloudPick(obj, 'spouseName', 'spouse_name') || '',
        spouse_id: firstSpouse.national_id || cloudPick(obj, 'spouseNationalId', 'spouse_national_id', 'spouse_id') || '',
        spouse_dob: firstSpouse.dob || cloudPick(obj, 'spouseDob', 'spouse_dob') || null,
        family_members: familyMembers,
        request_type: cloudPick(obj, 'requestType', 'request_type') || 'new',
        status: obj.status || 'pending',
        updated_at: cloudPick(obj, 'updatedAt', 'updated_at')
      };
      const {id, national_id, manager_id, request_type, status, updated_at, ...details} = base;
      base.family_members = [...familyMembers, {
        [householdSnapshotKey]: { ...details,
          educationStatus: base.education_status, educationLevel: base.education_level }
      }];
      if (Array.isArray(obj._rawKeys) && obj._rawKeys.length) {
        const filtered = {};
        obj._rawKeys.forEach(k => {
          if (base[k] !== undefined) filtered[k] = base[k];
          else if (k === 'educationStatus') filtered[k] = base.education_status;
          else if (k === 'educationLevel') filtered[k] = base.education_level;
          else if (k === 'is_nursing') filtered[k] = base.is_breastfeeding;
          else if (k === 'citizen_family') filtered[k] = readHousehold(obj);
          else if (k === 'spouse_phone') filtered[k] = obj.spousePhone ?? obj._raw?.[k];
          else if (k === 'spouse_national_id') filtered[k] = base.spouse_id;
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
    if (table === 'beneficiaries') {
      const cf = readHousehold(row);
      const health = normalizePersonHealth({
        isSick: cf.isSick,
        illnessName: cf.illnessName,
        healthStatus: cf.healthStatus
      });
      const spouses = normalizeSpouses(cf.spouses, {
        spouseName: cf?.spouseName || cf?.spouse_name,
        spouseNationalId: cf?.spouseNationalId || cf?.spouse_national_id || cf?.spouse_id,
        spouseDob: cf?.spouseDob || cf?.spouse_dob
      });
      const familyMembers = cf.familyMembers || [];
      const gender = cf.gender || '';
      const altPhone = cf.altPhone ?? '';
      return {
        nationalId: row.national_id,
        beneficiaryStatus: row.beneficiary_status || cf.beneficiaryStatus || cf.beneficiary_status || 'active',
        fullName: row.full_name || '',
        gender,
        phone: row.phone || '',
        altPhone,
        whatsapp: altPhone,
        dob: row.dob || '',
        maritalStatus: row.marital_status || '',
        familyCount: row.family_count ?? row.familyCount ?? row.family_size ?? '',
        _rawKeys: Object.keys(row),
        education: cf.educationLevel || cf.educationStatus || row.education || '',
        educationStatus: cf.educationStatus,
        educationLevel: cf.educationLevel,
        address: row.address || '',
        isSick: health.isSick,
        illnessName: health.illnessName,
        healthStatus: health.healthStatus,
        healthDetails: health.illnessName,
        isPregnant: gender === 'أنثى' ? Boolean(cf.isPregnant) : false,
        isBreastfeeding: gender === 'أنثى' ? Boolean(cf.isBreastfeeding) : false,
        spouses,
        spouseName: spouses[0]?.full_name || cf?.spouseName || '',
        spouseNationalId: spouses[0]?.national_id || cf?.spouseNationalId || '',
        spouseDob: spouses[0]?.dob || cf?.spouseDob || '',
        familyMembers,
        notes: row.notes || '',
        campaigns: normalizeCampaigns(row.campaigns || row.campaign_title),
        selectedChildren: normalizeChildrenArr(row.selected_children),
        citizenFamily: cf,
        sourceRegistrationId: row.source_registration_id || cf.sourceRegistrationId || null,
        managerId: row.manager_id || 'main',
        createdBy: row.created_by || '',
        createdByName: row.created_by_name || '',
        createdAt: row.created_at || '',
        updatedBy: row.updated_by || '',
        updatedByName: row.updated_by_name || '',
        updatedAt: row.updated_at || ''
      };
    }
    if (table === 'aid_records') return { id: row.id, nationalId: row.national_id, beneficiaryName: row.beneficiary_name || '', beneficiaryPhone: row.beneficiary_phone || '', type: row.type || '', date: row.date || '', aidName: row.aid_name || '', templateId: row.template_id || '', description: row.description || '', amount: row.amount || '', staff: row.staff || '', donorId: row.donor_id || '', notes: row.notes || '', sourceType: row.source_type || 'direct', managerId: row.manager_id || 'main' };
    if (table === 'workshops') return { id: row.id, title: row.title || '', trainer: row.trainer || '', date: row.date || '', location: row.location || '', donorId: row.donor_id || '', attendeeCount: row.attendee_count || 0, attendeeIds: Array.isArray(row.attendee_ids) ? row.attendee_ids : [], managerId: row.manager_id || 'main' };
    if (table === 'needy_families') return { nationalId: row.national_id, difficultyLevel: row.difficulty_level || '', addedDate: row.added_date || '', managerId: row.manager_id || 'main' };
    if (table === 'donors') return { id: row.id, name: row.name || '', type: row.type || '', phone: row.phone || '', address: row.address || '', notes: row.notes || '', managerId: row.manager_id || 'main' };
    if (table === 'aid_templates') return { id: row.id, name: row.name || '', date: row.date || '', type: row.type || '', amount: row.amount || '', notes: row.notes || '', managerId: row.manager_id || 'main' };
    if (table === 'trainers') return { id: row.id, name: row.name || '', specialty: row.specialty || '', phone: row.phone || '', notes: row.notes || '', managerId: row.manager_id || 'main' };
    if (table === 'pending_requests') return { id: row.id, requestType: row.request_type, nationalId: row.national_id || '', oldData: row.old_data, newData: row.new_data, submittedById: row.submitted_by_id || '', submittedByName: row.submitted_by_name || '', submittedAt: row.submitted_at || '', status: row.status || 'pending', reviewedByName: row.reviewed_by_name || '', reviewedAt: row.reviewed_at || '', reviewNote: row.review_note || '', managerId: row.manager_id || 'main' };
    if (table === 'self_registrations') {
      const household = readHousehold(row);
      const members = household.familyMembers || [];
      const spouseObj = (row.spouse && typeof row.spouse === 'object') ? row.spouse : null;
      const legacySpouseName = row.spouse_name || row.spouseName || (spouseObj ? (spouseObj.name || spouseObj.full_name || '') : (typeof row.spouse === 'string' ? row.spouse : ''));
      const legacySpouseId = row.spouse_national_id || row.spouseNationalId || row.spouse_id || (spouseObj ? (spouseObj.national_id || spouseObj.nationalId || '') : '');
      const legacySpouseDob = row.spouse_dob || row.spouseDob || (spouseObj ? (spouseObj.dob || '') : '');
      const spouses = normalizeSpouses(household.spouses, {
        spouseName: legacySpouseName,
        spouseNationalId: legacySpouseId,
        spouseDob: legacySpouseDob,
        isSick: spouseObj?.is_sick ?? spouseObj?.isSick,
        illnessName: spouseObj?.illness_name ?? spouseObj?.illnessName,
        isPregnant: spouseObj?.is_pregnant ?? spouseObj?.isPregnant,
        isBreastfeeding: spouseObj?.is_breastfeeding ?? spouseObj?.isBreastfeeding
      });
      const health = normalizePersonHealth(household);
      const gender = household.gender || '';
      const altPhone = household.altPhone ?? '';
      return {
        id: row.id,
        nationalId: row.national_id || row.nationalId || '',
        fullName: row.full_name || row.fullName || '',
        gender,
        phone: row.phone || '',
        altPhone,
        whatsapp: altPhone,
        dob: row.dob || row.birth_date || '',
        maritalStatus: row.marital_status || row.maritalStatus || '',
        familyCount: row.family_count ?? row.familyCount ?? row.family_size ?? computeFamilyCount({ maritalStatus: row.marital_status || row.maritalStatus, spouses, familyMembers: members }),
        address: row.address || '',
        isSick: health.isSick,
        illnessName: health.illnessName,
        healthStatus: health.healthStatus,
        healthDetails: health.illnessName,
        isPregnant: gender === 'أنثى' ? Boolean(household.isPregnant) : false,
        isBreastfeeding: gender === 'أنثى' ? Boolean(household.isBreastfeeding) : false,
        notes: row.notes || '',
        spouses,
        spouseName: spouses[0]?.full_name || legacySpouseName,
        spouseNationalId: spouses[0]?.national_id || legacySpouseId,
        spouseDob: spouses[0]?.dob || legacySpouseDob,
        spousePhone: row.spouse_phone || row.spousePhone || (spouseObj ? (spouseObj.phone || '') : ''),
        familyMembers: members,
        citizenFamily: household,
        educationStatus: household.educationStatus,
        educationLevel: household.educationLevel,
        education: household.educationLevel || household.educationStatus || row.education || '',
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
    statusRevision++;
    statusText = text;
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

  function canSyncItem(item) {
    if (!state.currentUser || item.actorId !== state.currentUser.id || !Object.hasOwn(CLOUD_TABLES, item.table)) return false;
    if (item.table === 'app_settings' && item.pkValue !== lookupKey()) return false;
    if (!isSuperAdmin() && MANAGER_SCOPED_TABLES.has(item.table)) {
      const owner = cloudPick(item.record, 'managerId', 'manager_id') || item.managerId;
      if (String(owner || '') !== getActiveManagerId()) return false;
    }
    if (item.table === 'app_users') return false; // legacy account changes require fresh verification
    if (state.role === 'admin') return true;
    if (item.table === 'audit_logs') return cloudPick(item.record, 'actorId', 'actor_id') === state.currentUser.id;
    return item.table === 'pending_requests' && (item.actorId || cloudPick(item.record, 'submittedById', 'submitted_by_id')) === state.currentUser.id;
  }

  function unavailableState() {
    if (!isCloudSyncEnabled()) return 'المزامنة السحابية متوقفة';
    if (!navigator.onLine) return 'الجهاز غير متصل بالإنترنت';
    if (!supabaseClient) return 'تعذر تحميل مكتبة Supabase';
    if (!cloudClient) return 'يلزم تسجيل الدخول لبدء المزامنة';
    return '';
  }

  async function refreshCloudStatus() {
    const unavailable = unavailableState();
    if (unavailable) return cloudStatus(unavailable, 'amber');
    if (cloudSyncRunning || cloudDownload) return cloudStatus('جارٍ مزامنة البيانات', 'amber');
    if (syncIssue) return cloudStatus(syncIssue, 'rose');
    if (!syncedOnce) return cloudStatus('تم تسجيل الدخول، بانتظار المزامنة الأولى', 'amber');

    const revision = statusRevision;
    const generation = getAuthGeneration();
    try {
      const pending = (await idbQueueAll()).filter(canSyncItem).length;
      if (generation !== getAuthGeneration() || revision !== statusRevision) return;
      cloudStatus(pending ? `بانتظار رفع ${pending} تغيير` : 'متصل ومتزامن', pending ? 'amber' : 'green');
    } catch (error) {
      if (generation !== getAuthGeneration() || revision !== statusRevision) return;
      console.warn('Unable to read the local sync queue:', error);
      cloudStatus('تعذر قراءة قائمة المزامنة المحلية', 'rose');
    }
  }

  function syncFailure(context, error) {
    const code = String(error?.code || error?.status || '');
    const denied = isCloudPermissionError({error}) || code === '403';
    const network = !code && /fetch|network|load failed|connection/i.test(error?.message || '');
    const detail = denied ? 'رفض الوصول' : network
      ? (location.protocol === 'file:' ? 'تعذر الوصول من الملف المحلي. جرّب فتح التطبيق عبر localhost' : 'تعذر الوصول إلى Supabase')
      : 'تعذر إكمال الطلب';
    return `${context}: ${detail}${/^[A-Z0-9]{3,10}$/.test(code) ? ' (' + code + ')' : ''}`;
  }

  async function writeFamilyCountCompatible(table, rows, write) {
    const result = await write(rows);
    if (table !== 'beneficiaries' && table !== 'self_registrations') return result;
    if (!['42703', 'PGRST204'].includes(result.error?.code)) return result;

    const missing = /\bfamily_(?:count|size)\b/i.exec(result.error.message || '')?.[0].toLowerCase();
    const alternate = missing === 'family_count' ? 'family_size' : 'family_count';
    if (!missing || !rows.every(row => missing in row)) return result;

    return write(rows.map(row => {
      const { [missing]: count, ...compatible } = row;
      return { ...compatible, [alternate]: count };
    }));
  }

  function isCloudPermissionError({ error, status }) {
    return Boolean(error) && (String(error.status || status) === '401' || ['401', '42501'].includes(String(error.code)));
  }

  async function writeQueuedCitizenRecord(item, payload) {
    const { table, pk, pkValue } = item;
    const beneficiary = table === 'beneficiaries';
    const scope = query => query.eq('manager_id', payload.manager_id).eq(pk, pkValue);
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
        [DUPLICATE_GROUP_MESSAGE(), DUPLICATE_WORKSPACE_MESSAGE()].includes(inserted.error.message)) return inserted;
      const existing = await scope(cloudClient.from(table).select('created_at,created_by')).maybeSingle();
      if (existing.error) return existing;
      if (existing.data && timestamp(existing.data.created_at) === timestamp(payload.created_at) &&
        existing.data.created_by === payload.created_by) return { error: null };
      return { error: { code: '23505', message: DUPLICATE_WORKSPACE_MESSAGE() } };
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const latest = await scope(cloudClient.from(table).select(pk + ',updated_at')).maybeSingle();
      if (latest.error) {
        const code = String(latest.error.code);
        const message = latest.error.message || '';
        const columnError = ['42703', 'PGRST204'].includes(code) || /\bcolumn\b.*\b(?:does not exist|not found)\b|\b(?:could not find|unknown)\b.*\bcolumn\b/i.test(message);
        if (isCloudPermissionError(latest) ||
          !(String(latest.status) === '400' || ['400', 'PGRST116'].includes(code) || columnError)) return latest;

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
    }
    throw new Error('تغير سجل المواطن أثناء المزامنة. ستتم إعادة المحاولة.');
  }

  function reportSaveError(error, generation) {
    if (generation !== getAuthGeneration() || !error?.message) return;
    saveErrorRevision++;
    showToast(error.message, false);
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

  // A conflict on a global primary key must never reassign another region's record.
  async function writeWorkspaceRow(item, payload, generation) {
    if (item.table === 'audit_logs') {
      return cloudClient.from(item.table).upsert([payload], {onConflict: 'id', ignoreDuplicates: true});
    }
    if (item.table === 'needy_families') {
      return cloudClient.from(item.table).upsert([payload], {onConflict: 'manager_id,national_id'});
    }
    if (isSuperAdmin() || !MANAGER_SCOPED_TABLES.has(item.table)) {
      return cloudClient.from(item.table).upsert([payload], { onConflict: item.pk });
    }
    const inserted = await cloudClient.from(item.table).insert([payload]);
    if (inserted.error?.code !== '23505' || generation !== getAuthGeneration()) return inserted;
    const { [item.pk]: key, manager_id: owner, ...changes } = payload;
    const updated = await cloudClient.from(item.table).update(changes)
      .eq(item.pk, key).eq('manager_id', owner).select(item.pk).maybeSingle();
    return updated.error || updated.data ? updated : inserted;
  }

  async function processSyncQueue() {
    if (!isCloudSyncEnabled()) { await refreshCloudStatus(); return false; }
    if (!cloudClient || !navigator.onLine) { await refreshCloudStatus(); return false; }
    if (cloudSyncRunning) return cloudSyncRunning;
    const generation = getAuthGeneration();
    cloudSyncRunning = (async () => {
      cloudStatus('جارٍ رفع التغييرات', 'amber');
      try {
        const queue = await idbQueueAll();
        for (const item of queue) {
          if (generation !== getAuthGeneration()) return false;
          if (!canSyncItem(item)) continue;
          if (item.table === 'campaign_links') {
            const ownerId = getAnnouncementOwnerId();
            if (!ownerId || cloudPick(item.record, 'managerId', 'manager_id') !== ownerId) continue;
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
            } else if (MANAGER_SCOPED_TABLES.has(item.table) && item.managerId) {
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
            } else {
              result = await writeWorkspaceRow(item, payload, generation);
            }
            if (result.error && !isCloudPermissionError(result) && item.table === 'aid_records' && payload && 'source_type' in payload) {
              const fallbackPayload = { ...payload };
              delete fallbackPayload.source_type;
              if (generation !== getAuthGeneration()) return false;
              result = await writeWorkspaceRow(item, fallbackPayload, generation);
            }
          }
          if (result.error) {
            if (result.error.code === '23505' && [DUPLICATE_GROUP_MESSAGE(), DUPLICATE_WORKSPACE_MESSAGE()].includes(result.error.message)) {
              finalizeQueuedRegistration(item, false);
              await idbDequeue(item);
              showToast(result.error.message, false);
              continue;
            }
            // Preserve rejected writes locally. An expired session must not erase a pending change.
            if (isCloudPermissionError(result)) await verifySession(generation);
            throw result.error;
          }
          finalizeQueuedRegistration(item, true);
          await idbDequeue(item);
        }
        return true;
      } catch (error) {
        console.warn('Supabase queue sync failed:', error);
        reportSaveError(error, generation);
        if (generation === getAuthGeneration()) syncIssue = syncFailure('رفع التغييرات', error);
        return false;
      } finally {
        cloudSyncRunning = null;
        await refreshCloudStatus();
      }
    })();
    return cloudSyncRunning;
  }

  function processQueuedChangesInBackground() {
    if (!isCloudSyncEnabled()) return;
    if (!initialCloudSyncPending && navigator.onLine && cloudClient) void processSyncQueue();
  }

  async function syncRecordToCloud(table, record, pk) {
    if (!isCloudSyncEnabled()) {
      await refreshCloudStatus();
      return true;
    }
    if (!CLOUD_TABLES[table] || !record || (table === 'app_users' && record.localOnly)) return false;
    const key = pk || CLOUD_TABLES[table].pk;
    const row = toCloudRow(table, record);
    const value = row && row[key];
    if (value === undefined || value === null || value === '') return false;
    try {
      await idbEnqueue(table, 'upsert', key, value, record);
      refreshCloudStatus();
      processQueuedChangesInBackground();
      return true;
    } catch (error) {
      console.warn('Unable to enqueue cloud upsert:', error);
      return false;
    }
  }

  async function batchUpsertToCloud(table, records, pk) {
    if (!isCloudSyncEnabled()) {
      await refreshCloudStatus();
      return { ok: true, count: Array.isArray(records) ? records.length : 0, localOnly: true };
    }
    const generation = getAuthGeneration();
    const list = Array.isArray(records) ? records : [];
    const actorId = state.currentUser?.id;
    const owner = getActiveManagerId();
    if (state.role !== 'admin' || (!isSuperAdmin() && list.some(row =>
      String(cloudPick(row, 'managerId', 'manager_id') || getActiveManagerId()) !== getActiveManagerId()))) {
      return { ok: false, count: 0 };
    }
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
          if (value !== undefined && value !== null && value !== '') await idbEnqueue(table, 'upsert', key, value, record, cloudPick(record, 'managerId', 'manager_id') || owner, actorId);
        }
        refreshCloudStatus();
        return { ok: false, count: 0 };
      }
      if (!(await processSyncQueue())) {
        for (const record of list) {
          const row = toCloudRow(table, record), value = row && row[key];
          if (value !== undefined && value !== null && value !== '') await idbEnqueue(table, 'upsert', key, value, record, cloudPick(record, 'managerId', 'manager_id') || owner, actorId);
        }
        return { ok: false, count: 0 };
      }
      let uploaded = 0;
      for (let i = 0; i < list.length; i += 100) {
        const chunk = list.slice(i, i + 100);
        const rows = chunk.map(record => toCloudRow(table, record)).filter(row => row && row[key] !== undefined && row[key] !== null && row[key] !== '');
        if (!rows.length) continue;
        const groups = new Map();
        for (const row of rows) {
          const fields = Object.keys(row).sort().join(',');
          if (!groups.has(fields)) groups.set(fields, []);
          groups.get(fields).push(row);
        }
        for (const group of groups.values()) {
          if (generation !== getAuthGeneration()) return { ok: false, count: uploaded };
          const result = await writeFamilyCountCompatible(table, group, payload =>
            cloudClient.from(table).upsert(payload, { onConflict: conflictKey })
          );
          if (result.error) {
            reportSaveError(result.error, generation);
            for (const record of list.slice(i)) {
              const row = toCloudRow(table, record), value = row && row[key];
              if (value !== undefined && value !== null && value !== '') await idbEnqueue(table, 'upsert', key, value, record, cloudPick(record, 'managerId', 'manager_id') || owner, actorId);
            }
            refreshCloudStatus();
            return { ok: false, count: uploaded };
          }
          uploaded += group.length;
        }
      }
      refreshCloudStatus();
      return { ok: true, count: uploaded };
    } catch (error) {
      console.warn('Batch cloud upsert failed:', error);
      reportSaveError(error, generation);
      return { ok: false, count: 0 };
    }
  }

  async function deleteRecordFromCloud(table, pk, value, managerId) {
    if (!isCloudSyncEnabled()) {
      await refreshCloudStatus();
      return true;
    }
    if (!CLOUD_TABLES[table] || value === undefined || value === null) return false;
    try {
      await idbEnqueue(table, 'delete', pk || CLOUD_TABLES[table].pk, value, null, managerId);
      processQueuedChangesInBackground();
      refreshCloudStatus();
      return true;
    } catch (error) {
      console.warn('Unable to enqueue cloud delete:', error);
      return false;
    }
  }

  function cloudStateRows(snapshot) {
    const data = snapshot || state;
    const rows = {
      manager_workspaces: data.managerWorkspaces || [],
      campaign_links: data.campaignLinks || [],
      app_users: data.usersList.filter(user => !user.localOnly),
      beneficiaries: data.beneficiaries || [],
      aid_records: data.aidRecords || [],
      workshops: data.workshops || [],
      needy_families: data.needyFamilies || [],
      donors: data.donors || [],
      aid_templates: data.aidTemplates || [],
      trainers: data.trainers || [],
      pending_requests: data.pendingRequests || [],
      self_registrations: data.selfRegistrations || [],
      audit_logs: data.auditLogs || [],
      app_settings: [{ key: lookupKey(), value: data.customLookups || {} }]
    };
    rows.beneficiaries = rows.beneficiaries.map(({ isNewlyAdded, pendingDbUpdate, reviewedDbVersions, ...row }) => row);
    return snapshot ? rows : structuredClone(rows);
  }

  function cloudPkFor(table, row) {
    return CLOUD_TABLES[table].pk === 'key'
      ? row.key
      : cloudPick(row, CLOUD_TABLES[table].pk, ({ national_id: 'nationalId', id: 'id', manager_id: 'managerId' })[CLOUD_TABLES[table].pk]);
  }

  async function queueStateDiff(current, generation, fallbackBaseline, changedKeys = null, actorId = state.currentUser?.id) {
    if (!isCloudSyncEnabled()) {
      if (generation === getAuthGeneration()) cloudStateBaseline = current;
      await refreshCloudStatus();
      return;
    }
    const baseline = generation === getAuthGeneration() ? cloudStateBaseline || fallbackBaseline : fallbackBaseline;
    for (const table of SUPABASE_TABLES) {
      if (table === 'campaign_links' || table === 'app_users') continue;
      if (changedKeys && !changedKeys.has(CLOUD_TABLES[table].stateKey)) continue;
      const oldRows = baseline[table] || [], newRows = current[table] || [];
      const rowKey = row => ['beneficiaries', 'needy_families'].includes(table) ? selfRegPickerKey(row) : String(cloudPkFor(table, row));
      const oldMap = new Map(oldRows.map(row => [rowKey(row), row]));
      const newMap = new Map(newRows.map(row => [rowKey(row), row]));
      for (const [key, row] of newMap) {
        if (table === 'beneficiaries' && row.registrationPending && generation === getAuthGeneration()) {
          const live = registrantInWorkspace(row.nationalId, row.managerId || 'main');
          if (!live || live.createdAt !== row.createdAt) {
            newMap.delete(key);
            continue;
          }
          if (!live.registrationPending) delete row.registrationPending;
        }
        const before = oldMap.get(key);
        if (!before || JSON.stringify(before) !== JSON.stringify(row)) {
          await idbEnqueue(table, 'upsert', CLOUD_TABLES[table].pk, cloudPkFor(table, row), row, row.managerId || 'main', actorId);
        }
      }
      for (const [key, row] of oldMap) {
        if (table === 'audit_logs') break;
        if (table === 'pending_requests' && row.requestType === 'employee_note') continue;
        if (table === 'beneficiaries' && row.registrationPending) continue;
        if (!newMap.has(key)) await idbEnqueue(table, 'delete', CLOUD_TABLES[table].pk, cloudPkFor(table, row), null, row.managerId || 'main', actorId);
      }
      if (table === 'beneficiaries') current[table] = [...newMap.values()];
    }
    if (generation !== getAuthGeneration()) return;
    cloudStateBaseline = current;
    processQueuedChangesInBackground();
    refreshCloudStatus();
  }

  async function verifySession(generation) {
    if (!isCloudSyncEnabled()) return true;
    if (!cloudClient || generation !== getAuthGeneration()) return false;
    const {data, error} = await cloudClient.rpc('tamkeen_me');
    if (generation !== getAuthGeneration()) return false;
    if (error) {
      syncIssue = syncFailure('التحقق من الجلسة', error);
      return false;
    }
    if (!data || data.id !== state.currentUser?.id || data.role !== state.currentUser.role ||
        !data.is_active || data.manager_id !== getActiveManagerId()) {
      lockManagerApp();
      showToast('انتهت الجلسة أو تغيرت الصلاحيات. سجّل الدخول من جديد.', false);
      return false;
    }
    return true;
  }

  function syncFromCloud(onlyTables = SUPABASE_TABLES) {
    if (!syncedOnce || syncIssue) onlyTables = SUPABASE_TABLES;
    if (cloudDownload) {
      if (downloadTables === SUPABASE_TABLES || downloadTables === onlyTables) return cloudDownload;
      const generation = getAuthGeneration();
      return cloudDownload.then(() => generation === getAuthGeneration() && syncFromCloud(onlyTables));
    }
    const generation = getAuthGeneration();
    const attempt = Promise.resolve().then(() => downloadCloudState(onlyTables)).catch(error => {
      if (generation === getAuthGeneration()) syncIssue = syncFailure('المزامنة', error);
      console.warn('Supabase sync failed:', error);
      return false;
    }).finally(() => {
      if (cloudDownload === attempt) {
        cloudDownload = null;
        downloadTables = null;
        void refreshCloudStatus();
      }
    });
    cloudDownload = attempt;
    downloadTables = onlyTables;
    if (!unavailableState()) cloudStatus('جارٍ مزامنة البيانات', 'amber');
    return attempt;
  }

  async function downloadCloudState(onlyTables) {
    if (!isCloudSyncEnabled()) {
      await refreshCloudStatus();
      return false;
    }
    if (!cloudClient || !navigator.onLine) return false;
    syncIssue = '';
    lastCloudSyncAt = Date.now();
    const generation = getAuthGeneration();
    const syncUserId = state.currentUser?.id;
    const editRevision = getLocalEditRevision();
    await flushPendingStateSave();
    if (generation !== getAuthGeneration() || editRevision !== getLocalEditRevision()) return false;
    if (!await verifySession(generation)) return false;
    if (onlyTables === SUPABASE_TABLES) void loadCitizenNotifications();
    const queueOk = await processSyncQueue();
    if (!queueOk || generation !== getAuthGeneration() || editRevision !== getLocalEditRevision()) return false;
    let remoteSettingsExists = null;
    const announcementOwner = getAnnouncementOwnerId();
    const announcementSnapshot = getAnnouncementRevision();
    const staged = {};
    for (const table of onlyTables) {
      if (generation !== getAuthGeneration() || editRevision !== getLocalEditRevision()) return false;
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
          if (table === 'app_settings') q = q.eq('key', lookupKey());
          if (shouldFilterMgr) q = q.eq('manager_id', activeMgrId);
        }
        if (table === 'pending_requests') q = scopeBellMessageQuery(q, state.currentUser);
        if (table === 'audit_logs') q = q.order('created_at', { ascending: false }).limit(AUDIT_LOG_LIMIT);
        let response = await q;
        if (table === 'app_users' && response.error) throw response.error;
        const missingColumn = ['42703', 'PGRST204'].includes(response.error?.code);
        if (missingColumn && table !== 'app_users' && table !== 'campaign_links') {
          let fb = table === 'app_settings'
            ? cloudClient.from(table).select('*').eq('key', lookupKey())
            : cloudClient.from(table).select('*');
          if (shouldFilterMgr) fb = fb.eq('manager_id', activeMgrId);
          if (table === 'pending_requests') fb = scopeBellMessageQuery(fb, state.currentUser);
          if (table === 'audit_logs') fb = fb.order('id', { ascending: false }).limit(AUDIT_LOG_LIMIT);
          response = await fb;
        }
        if (response.error) throw response.error;
        if (table === 'app_users' && !response.data?.some(user => user.id === syncUserId)) {
          syncIssue = 'قراءة دليل الحسابات: الحساب الحالي غير ظاهر في نتائج Supabase';
          return false;
        }
        if (table === 'app_settings') remoteSettingsExists = (response.data || []).some(row => row.key === lookupKey());
        staged[table] = (response.data || []).map(row => fromCloudRow(table, row));
      } catch (error) {
        console.warn(`Supabase download failed for ${table}:`, error);
        if (generation !== getAuthGeneration()) return false;
        syncIssue = syncFailure(`قراءة ${table}`, error);
        if (table === 'campaign_links') continue;
        return false;
      }
    }
    if (generation !== getAuthGeneration() || editRevision !== getLocalEditRevision()) return false;
    if (!await verifySession(generation) || editRevision !== getLocalEditRevision()) return false;
    const account = staged.app_users?.find(user => user.id === syncUserId);
    if (account && (!account.isActive || account.role !== state.currentUser.role ||
        String(account.managerId || 'main') !== getActiveManagerId())) {
      lockManagerApp();
      return false;
    }
    if (staged.pending_requests) {
      void rememberBellMessages([...state.pendingRequests, ...staged.pending_requests]);
      staged.pending_requests = staged.pending_requests.filter(row => row.requestType !== 'employee_note')
        .concat([...state.bellMessages.values()].filter(canViewBellMessage));
    }
    for (const [table, rows] of Object.entries(staged)) {
      if (table === 'beneficiaries') continue;
      if (table === 'campaign_links') {
        if (announcementOwner === getAnnouncementOwnerId() && announcementSnapshot === getAnnouncementRevision() && !campaignEditor.busy) {
          setOwnerAnnouncements(announcementOwner, rows);
        }
        continue;
      }
      const spec = CLOUD_TABLES[table];
      if (table === 'app_settings') state.customLookups = rows.length ? { ...JSON.parse(JSON.stringify(DEFAULT_LOOKUPS)), ...rows[0] } : JSON.parse(JSON.stringify(DEFAULT_LOOKUPS));
      else if (table === 'app_users') {
        state.usersList = rows;
        redactOtherPasswordHashes();
      } else if (MANAGER_SCOPED_TABLES.has(table) && !isSuperAdmin()) {
        const activeMgrId = getActiveManagerId();
        state[spec.stateKey] = rows.filter(r => (r.managerId || 'main') === activeMgrId);
      } else state[spec.stateKey] = rows;
    }
    mergeCloudRegistrants(staged);
    cloudStateBaseline = cloudStateRows();
    markQueuedSnapshotSynced();
    if (isSuperAdmin() && remoteSettingsExists === false && onlyTables.includes('app_settings')) {
      await idbEnqueue('app_settings', 'upsert', 'key', lookupKey(), { key: lookupKey(), value: state.customLookups });
      if (!await processSyncQueue()) return false;
    }
    if (generation !== getAuthGeneration()) return false;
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
    if (generation !== getAuthGeneration()) return false;
    saveStateToIndexedDB();
    if (onlyTables.includes('app_settings') && !document.getElementById('welcomeModal')?.classList.contains('hidden')) {
      const msgEl = document.getElementById('welcomeMessageText');
      if (msgEl) msgEl.textContent = state.customLookups?.welcomeMessage || WELCOME_CONFIG.message;
    }
    refreshAllViews();
    if (!syncIssue && onlyTables === SUPABASE_TABLES) syncedOnce = true;
    return !syncIssue;
  }

  async function manualCloudSync(showMessage = true) {
    if (!isCloudSyncEnabled()) {
      cloudStatus('وضع محلي (المزامنة السحابية متوقفة مؤقتاً)', 'amber');
      if (showMessage) showToast('المزامنة السحابية متوقفة مؤقتاً — يعمل التطبيق على التخزين المحلي فقط');
      return false;
    }
    const unavailable = unavailableState();
    if (unavailable) {
      await refreshCloudStatus();
      if (showMessage) showToast(unavailable, false);
      return false;
    }
    if (showMessage) showToast(statusText || 'جارٍ مزامنة البيانات');
    const before = saveErrorRevision;
    const ok = await (initialCloudSyncPending ? startInitialCloudSync() : syncFromCloud());
    if (before !== saveErrorRevision) return false;
    if (showMessage) showToast(ok ? 'اكتملت مزامنة البيانات مع السحابة' : syncIssue || 'توقفت المزامنة قبل الاكتمال. أعد المحاولة.', ok);
    return ok;
  }

  // A Realtime socket does not forward the per-session REST header.
  let cloudListenersBound = false;
  async function initializeCloudSync() {
    cloudSyncInitialized = true;
    if (!isCloudSyncEnabled()) {
      if (!cloudStateBaseline) cloudStateBaseline = cloudStateRows();
      await refreshCloudStatus();
      return false;
    }
    let ok = false;
    if (cloudClient && navigator.onLine) {
      ok = await syncFromCloud();
      if (!ok && !cloudStateBaseline) cloudStateBaseline = cloudStateRows();
    } else if (!cloudStateBaseline) cloudStateBaseline = cloudStateRows();
    if (!cloudSyncInterval) {
      cloudSyncInterval = setInterval(() => {
        if (!initialCloudSyncPending && !document.hidden && navigator.onLine && cloudClient) manualCloudSync(false);
      }, 60000);
    }
    if (!cloudListenersBound) {
      cloudListenersBound = true;
      window.addEventListener('online', async () => {
        if (initialCloudSyncPending) return;
        await syncFromCloud();
      });
      document.addEventListener('visibilitychange', () => {
        if (!initialCloudSyncPending && !document.hidden && navigator.onLine && cloudClient && Date.now() - lastCloudSyncAt >= 60000) {
          manualCloudSync(false);
        }
      });
      window.addEventListener('offline', refreshCloudStatus);
    }
    refreshCloudStatus();
    return ok;
  }

  function clearInitialCloudSync() {
    clearTimeout(initialCloudSyncTimer);
    initialCloudSyncTimer = null;
    initialCloudSyncPending = false;
  }

  function startInitialCloudSync() {
    clearInitialCloudSync();
    if (!isCloudSyncEnabled()) {
      if (!cloudStateBaseline) cloudStateBaseline = cloudStateRows();
      void refreshCloudStatus();
      return Promise.resolve(false);
    }
    const sync = cloudSyncInitialized ? syncFromCloud() : initializeCloudSync();
    loadCampaignLinks().catch(error => console.warn('Initial campaign_links load failed:', error));
    return sync;
  }

  function resetCloudOnLock() {
    clearInitialCloudSync();
    cloudDownload = null;
    downloadTables = null;
    syncIssue = '';
    syncedOnce = false;
    cloudClient = null;
    cloudStateBaseline = null;
  }

  return {
    SUPABASE_TABLES,
    CLOUD_TABLES,
    supabaseClient, sessionClient,
    get cloudClient() { return isCloudSyncEnabled() ? cloudClient : null; },
    set cloudClient(v) { cloudClient = v; },
    isCloudSyncEnabled,
    get cloudSyncInitialized() { return cloudSyncInitialized; },
    get initialCloudSyncPending() { return initialCloudSyncPending; },
    set initialCloudSyncPending(v) { initialCloudSyncPending = v; },
    get initialCloudSyncTimer() { return initialCloudSyncTimer; },
    set initialCloudSyncTimer(v) { initialCloudSyncTimer = v; },
    get cloudStateBaseline() { return cloudStateBaseline; },
    set cloudStateBaseline(v) { cloudStateBaseline = v; },
    cloudPick,
    toIntOrNull,
    readFamilyCount,
    toCloudRow,
    fromCloudRow,
    cloudStatus,
    refreshCloudStatus,
    writeFamilyCountCompatible,
    processSyncQueue,
    syncRecordToCloud,
    batchUpsertToCloud,
    deleteRecordFromCloud,
    cloudStateRows,
    queueStateDiff,
    syncFromCloud,
    manualCloudSync,
    initializeCloudSync,
    clearInitialCloudSync,
    startInitialCloudSync,
    resetCloudOnLock,
  };
};
