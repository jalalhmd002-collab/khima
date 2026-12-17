// Supabase cloud sync, realtime subscriptions, and offline queue reconciliation
window.__tamkeenCore = window.__tamkeenCore || {};
window.__tamkeenCore.cloudHelpers = {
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
    getLocalEditRevision, getAuthGeneration, getDefaultPasswordHash,
    getAnnouncementOwnerId, getAnnouncementRevision, queryOwnerAnnouncement,
    setOwnerAnnouncements, campaignEditor, loadCampaignLinks,
    loadCitizenNotifications, mergeCloudRegistrants, registrantInWorkspace,
    selfRegPickerKey, DUPLICATE_GROUP_MESSAGE, DUPLICATE_WORKSPACE_MESSAGE,
  } = deps;

  const { cloudPick, toIntOrNull, readFamilyCount } = window.__tamkeenCore.cloudHelpers;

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
    app_users: { stateKey: 'usersList', pk: 'id', columns: '*' },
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

  const supabaseClient = (window.supabase && typeof window.supabase.createClient === 'function')
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;

  let cloudClient = null;
  let cloudSyncRunning = null;
  let cloudRealtimeChannel = null;
  let cloudRealtimeTimer = null;
  const cloudTablesChanged = new Set();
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

  function toCloudRow(table, obj) {
    if (!obj) return null;
    const mgrId = cloudPick(obj, 'managerId', 'manager_id') || getActiveManagerId();
    if (table === 'app_settings') return { key: obj.key || lookupKey(), value: obj.value || obj };
    if (table === 'manager_workspaces') return { manager_id: cloudPick(obj, 'managerId', 'manager_id') || 'main', region_name: cloudPick(obj, 'regionName', 'region_name') || '', max_staff: toIntOrNull(cloudPick(obj, 'maxStaff', 'max_staff')) ?? 5, external_link: cloudPick(obj, 'externalLink', 'external_link') || '', is_active: cloudPick(obj, 'isActive', 'is_active') !== false, updated_at: cloudPick(obj, 'updatedAt', 'updated_at') || nowDateTimeEn() };
    if (table === 'campaign_links') return { id: obj.id, manager_id: mgrId, topic_title: cloudPick(obj, 'topicTitle', 'topic_title') || '', description: obj.description || '', external_link: mgrId === 'main' ? '' : cloudPick(obj, 'externalLink', 'external_link') || '', is_active: cloudPick(obj, 'isActive', 'is_active') === true, created_at: cloudPick(obj, 'createdAt', 'created_at') || nowDateTimeEn() };
    if (table === 'app_users') return { id: obj.id, username: obj.username, ...(cloudPick(obj, 'passwordHash', 'password_hash') ? { password_hash: cloudPick(obj, 'passwordHash', 'password_hash') } : {}), full_name: cloudPick(obj, 'fullName', 'full_name'), role: obj.role, manager_id: mgrId, region_name: cloudPick(obj, 'regionName', 'region_name') || '', max_staff: toIntOrNull(cloudPick(obj, 'maxStaff', 'max_staff')), campaign_title: cloudPick(obj, 'campaignTitle', 'campaign_title') || '', is_active: cloudPick(obj, 'isActive', 'is_active') !== false, created_at: cloudPick(obj, 'createdAt', 'created_at') || nowDateTimeEn() };
    if (table === 'beneficiaries') return { national_id: cloudPick(obj, 'nationalId', 'national_id'), full_name: cloudPick(obj, 'fullName', 'full_name'), phone: obj.phone || '', dob: obj.dob || '', marital_status: cloudPick(obj, 'maritalStatus', 'marital_status') || '', ...familyCountCloudFields(obj), education: obj.education || '', address: obj.address || '', health_status: cloudPick(obj, 'healthStatus', 'health_status') || '', notes: obj.notes || '', ...(obj.citizenFamily ? { citizen_family: obj.citizenFamily } : {}), ...(obj.sourceRegistrationId ? { source_registration_id: String(obj.sourceRegistrationId) } : {}), manager_id: mgrId, created_by: cloudPick(obj, 'createdBy', 'created_by') || null, created_by_name: cloudPick(obj, 'createdByName', 'created_by_name') || '', created_at: cloudPick(obj, 'createdAt', 'created_at') || nowDateTimeEn(), updated_by: cloudPick(obj, 'updatedBy', 'updated_by') || null, updated_by_name: cloudPick(obj, 'updatedByName', 'updated_by_name') || '', updated_at: cloudPick(obj, 'updatedAt', 'updated_at') || nowDateTimeEn() };
    if (table === 'aid_records') return { id: obj.id, national_id: cloudPick(obj, 'nationalId', 'national_id'), beneficiary_name: cloudPick(obj, 'beneficiaryName', 'beneficiary_name') || '', beneficiary_phone: cloudPick(obj, 'beneficiaryPhone', 'beneficiary_phone') || '', type: obj.type || '', date: obj.date || '', aid_name: cloudPick(obj, 'aidName', 'aid_name') || '', template_id: cloudPick(obj, 'templateId', 'template_id') || null, description: obj.description || '', amount: obj.amount || '', staff: obj.staff || '', donor_id: cloudPick(obj, 'donorId', 'donor_id') || null, notes: obj.notes || '', source_type: cloudPick(obj, 'sourceType', 'source_type') || 'direct', manager_id: mgrId };
    if (table === 'workshops') return { id: obj.id, title: obj.title || '', trainer: obj.trainer || '', date: obj.date || '', location: obj.location || '', donor_id: cloudPick(obj, 'donorId', 'donor_id') || null, attendee_count: toIntOrNull(cloudPick(obj, 'attendeeCount', 'attendee_count')) ?? 0, attendee_ids: cloudPick(obj, 'attendeeIds', 'attendee_ids') || [], manager_id: mgrId };
    if (table === 'needy_families') return { national_id: cloudPick(obj, 'nationalId', 'national_id'), difficulty_level: cloudPick(obj, 'difficultyLevel', 'difficulty_level') || '', added_date: cloudPick(obj, 'addedDate', 'added_date') || todayISO(), manager_id: mgrId };
    if (table === 'donors') return { id: obj.id, name: obj.name || '', type: obj.type || '', phone: obj.phone || '', address: obj.address || '', notes: obj.notes || '', manager_id: mgrId };
    if (table === 'aid_templates') return { id: obj.id, name: obj.name || '', date: obj.date || '', type: obj.type || '', amount: obj.amount || '', notes: obj.notes || '', manager_id: mgrId };
    if (table === 'trainers') return { id: obj.id, name: obj.name || '', specialty: obj.specialty || '', phone: obj.phone || '', notes: obj.notes || '', manager_id: mgrId };
    if (table === 'pending_requests') return { id: obj.id, request_type: cloudPick(obj, 'requestType', 'request_type'), national_id: cloudPick(obj, 'nationalId', 'national_id') || '', old_data: cloudPick(obj, 'oldData', 'old_data') ?? null, new_data: cloudPick(obj, 'newData', 'new_data') ?? null, submitted_by_id: cloudPick(obj, 'submittedById', 'submitted_by_id') || '', submitted_by_name: cloudPick(obj, 'submittedByName', 'submitted_by_name') || '', submitted_at: cloudPick(obj, 'submittedAt', 'submitted_at') || nowDateTimeEn(), status: obj.status || 'pending', reviewed_by_name: cloudPick(obj, 'reviewedByName', 'reviewed_by_name') || '', reviewed_at: cloudPick(obj, 'reviewedAt', 'reviewed_at') || '', review_note: cloudPick(obj, 'reviewNote', 'review_note') || '', manager_id: mgrId };
    if (table === 'self_registrations') {
      const base = {
        id: (obj.id === '' || obj.id === undefined) ? null : obj.id,
        national_id: cloudPick(obj, 'nationalId', 'national_id') || '',
        full_name: cloudPick(obj, 'fullName', 'full_name') || '',
        phone: obj.phone || '',
        whatsapp: obj.whatsapp || '',
        dob: obj.dob || null,
        marital_status: cloudPick(obj, 'maritalStatus', 'marital_status') || '',
        ...familyCountCloudFields(obj, 'family_size'),
        manager_id: mgrId,
        address: obj.address || '',
        health_status: cloudPick(obj, 'healthStatus', 'health_status') || '',
        health_details: cloudPick(obj, 'healthDetails', 'health_details') || '',
        notes: obj.notes || '',
        spouse_name: cloudPick(obj, 'spouseName', 'spouse_name') || '',
        spouse_id: cloudPick(obj, 'spouseNationalId', 'spouse_national_id', 'spouse_id') || '',
        spouse_dob: cloudPick(obj, 'spouseDob', 'spouse_dob') || null,
        family_members: cloudPick(obj, 'familyMembers', 'family_members') || [],
        request_type: cloudPick(obj, 'requestType', 'request_type') || 'new',
        status: obj.status || 'pending',
        updated_at: cloudPick(obj, 'updatedAt', 'updated_at')
      };
      if (Array.isArray(obj._rawKeys) && obj._rawKeys.length) {
        const filtered = {};
        obj._rawKeys.forEach(k => {
          if (base[k] !== undefined) filtered[k] = base[k];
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
    if (table === 'beneficiaries') return { nationalId: row.national_id, fullName: row.full_name || '', phone: row.phone || '', dob: row.dob || '', maritalStatus: row.marital_status || '', familyCount: row.family_count ?? row.familyCount ?? row.family_size ?? '', _rawKeys: Object.keys(row), education: row.education || '', address: row.address || '', healthStatus: row.health_status || '', notes: row.notes || '', campaigns: normalizeCampaigns(row.campaigns || row.campaign_title), selectedChildren: normalizeChildrenArr(row.selected_children), citizenFamily: row.citizen_family || null, sourceRegistrationId: row.source_registration_id || null, managerId: row.manager_id || 'main', createdBy: row.created_by || '', createdByName: row.created_by_name || '', createdAt: row.created_at || '', updatedBy: row.updated_by || '', updatedByName: row.updated_by_name || '', updatedAt: row.updated_at || '' };
    if (table === 'aid_records') return { id: row.id, nationalId: row.national_id, beneficiaryName: row.beneficiary_name || '', beneficiaryPhone: row.beneficiary_phone || '', type: row.type || '', date: row.date || '', aidName: row.aid_name || '', templateId: row.template_id || '', description: row.description || '', amount: row.amount || '', staff: row.staff || '', donorId: row.donor_id || '', notes: row.notes || '', sourceType: row.source_type || 'direct', managerId: row.manager_id || 'main' };
    if (table === 'workshops') return { id: row.id, title: row.title || '', trainer: row.trainer || '', date: row.date || '', location: row.location || '', donorId: row.donor_id || '', attendeeCount: row.attendee_count || 0, attendeeIds: Array.isArray(row.attendee_ids) ? row.attendee_ids : [], managerId: row.manager_id || 'main' };
    if (table === 'needy_families') return { nationalId: row.national_id, difficultyLevel: row.difficulty_level || '', addedDate: row.added_date || '', managerId: row.manager_id || 'main' };
    if (table === 'donors') return { id: row.id, name: row.name || '', type: row.type || '', phone: row.phone || '', address: row.address || '', notes: row.notes || '', managerId: row.manager_id || 'main' };
    if (table === 'aid_templates') return { id: row.id, name: row.name || '', date: row.date || '', type: row.type || '', amount: row.amount || '', notes: row.notes || '', managerId: row.manager_id || 'main' };
    if (table === 'trainers') return { id: row.id, name: row.name || '', specialty: row.specialty || '', phone: row.phone || '', notes: row.notes || '', managerId: row.manager_id || 'main' };
    if (table === 'pending_requests') return { id: row.id, requestType: row.request_type, nationalId: row.national_id || '', oldData: row.old_data, newData: row.new_data, submittedById: row.submitted_by_id || '', submittedByName: row.submitted_by_name || '', submittedAt: row.submitted_at || '', status: row.status || 'pending', reviewedByName: row.reviewed_by_name || '', reviewedAt: row.reviewed_at || '', reviewNote: row.review_note || '', managerId: row.manager_id || 'main' };
    if (table === 'self_registrations') {
      let members = row.family_members ?? row.familyMembers ?? [];
      if (typeof members === 'string') { try { members = JSON.parse(members); } catch { members = []; } }
      if (!Array.isArray(members)) members = [];
      const spouseObj = (row.spouse && typeof row.spouse === 'object') ? row.spouse : null;
      return {
        id: row.id,
        nationalId: row.national_id || row.nationalId || '',
        fullName: row.full_name || row.fullName || '',
        phone: row.phone || '',
        whatsapp: row.whatsapp || row.whatsapp_number || '',
        dob: row.dob || row.birth_date || '',
        maritalStatus: row.marital_status || row.maritalStatus || '',
        familyCount: row.family_count ?? row.familyCount ?? row.family_size ?? '',
        address: row.address || '',
        healthStatus: row.health_status || row.healthStatus || '',
        healthDetails: row.health_details || row.healthDetails || '',
        notes: row.notes || '',
        spouseName: row.spouse_name || row.spouseName || (spouseObj ? (spouseObj.name || spouseObj.full_name || '') : (typeof row.spouse === 'string' ? row.spouse : '')),
        spouseNationalId: row.spouse_national_id || row.spouseNationalId || row.spouse_id || (spouseObj ? (spouseObj.national_id || spouseObj.nationalId || '') : ''),
        spouseDob: row.spouse_dob || row.spouseDob || (spouseObj ? (spouseObj.dob || '') : ''),
        spousePhone: row.spouse_phone || row.spousePhone || (spouseObj ? (spouseObj.phone || '') : ''),
        familyMembers: members,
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
    if (!state.currentUser) return false;
    if (item.table === 'app_settings' && item.pkValue !== lookupKey()) return false;
    if (!isSuperAdmin() && MANAGER_SCOPED_TABLES.has(item.table)) {
      const owner = cloudPick(item.record, 'managerId', 'manager_id') || item.managerId;
      if (String(owner || '') !== getActiveManagerId()) return false;
    }
    if (state.role === 'admin') return true;
    if (item.table === 'audit_logs') return cloudPick(item.record, 'actorId', 'actor_id') === state.currentUser.id;
    return item.table === 'pending_requests' && (item.actorId || cloudPick(item.record, 'submittedById', 'submitted_by_id')) === state.currentUser.id;
  }

  async function refreshCloudStatus() {
    let pending = 0;
    try { pending = (await idbQueueAll()).filter(canSyncItem).length; } catch {}
    if (!navigator.onLine || !cloudClient) cloudStatus('غير متصل بالإنترنت', 'rose');
    else if (cloudSyncRunning) cloudStatus('جاري المزامنة', 'green');
    else if (pending) cloudStatus(`معلق (${pending})`, 'amber');
    else cloudStatus('متصل ومتزامن', 'green');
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
    if (!cloudClient || !navigator.onLine) { await refreshCloudStatus(); return false; }
    if (cloudSyncRunning) return cloudSyncRunning;
    const generation = getAuthGeneration();
    const defaultPwdHash = getDefaultPasswordHash();
    cloudSyncRunning = (async () => {
      cloudStatus('جاري المزامنة', 'green');
      try {
        const queue = await idbQueueAll();
        for (const item of queue) {
          if (generation !== getAuthGeneration()) return false;
          if (!canSyncItem(item)) continue;
          if (item.table === 'campaign_links') {
            const ownerId = getAnnouncementOwnerId();
            if (!ownerId || cloudPick(item.record, 'managerId', 'manager_id') !== ownerId) continue;
          }
          if (item.table === 'app_users' && (item.record?.localOnly || item.operation === 'seed' ||
            [defaultPwdHash, '123456'].includes(cloudPick(item.record, 'passwordHash', 'password_hash')))) {
            await idbDequeue(item);
            continue;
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
            } else if (item.table === 'app_users' && !payload.password_hash) {
              delete payload.id;
              const update = cloudClient.from(item.table).update(payload).eq(item.pk, item.pkValue);
              if (!isSuperAdmin()) update.eq('manager_id', payload.manager_id);
              result = await update;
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
            if (isCloudPermissionError(result) || item.table === 'campaign_links') {
              reportSaveError(result.error, generation);
              console.warn(`Supabase sync skipped for ${item.table}:`, result.error.message || result.error);
              await idbDequeue(item);
              continue;
            }
            throw result.error;
          }
          finalizeQueuedRegistration(item, true);
          await idbDequeue(item);
        }
        return true;
      } catch (error) {
        console.warn('Supabase queue sync failed:', error);
        reportSaveError(error, generation);
        cloudStatus('معلق', 'rose');
        return false;
      } finally {
        cloudSyncRunning = null;
        await refreshCloudStatus();
      }
    })();
    return cloudSyncRunning;
  }

  function processQueuedChangesInBackground() {
    if (!initialCloudSyncPending && navigator.onLine && cloudClient) void processSyncQueue();
  }

  async function syncRecordToCloud(table, record, pk) {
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
    const generation = getAuthGeneration();
    const list = Array.isArray(records) ? records : [];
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
          if (value !== undefined && value !== null && value !== '') await idbEnqueue(table, 'upsert', key, value, record);
        }
        refreshCloudStatus();
        return { ok: false, count: 0 };
      }
      if (!(await processSyncQueue())) {
        for (const record of list) {
          const row = toCloudRow(table, record), value = row && row[key];
          if (value !== undefined && value !== null && value !== '') await idbEnqueue(table, 'upsert', key, value, record);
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
          const result = await writeFamilyCountCompatible(table, group, payload =>
            cloudClient.from(table).upsert(payload, { onConflict: conflictKey })
          );
          if (result.error) {
            reportSaveError(result.error, generation);
            for (const record of list.slice(i)) {
              const row = toCloudRow(table, record), value = row && row[key];
              if (value !== undefined && value !== null && value !== '') await idbEnqueue(table, 'upsert', key, value, record);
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

  async function queueStateDiff(current, generation, fallbackBaseline, changedKeys = null) {
    const baseline = generation === getAuthGeneration() ? cloudStateBaseline || fallbackBaseline : fallbackBaseline;
    for (const table of SUPABASE_TABLES) {
      if (table === 'campaign_links') continue;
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
        let before = oldMap.get(key);
        let after = row;
        if (table === 'app_users') {
          const { usesDefaultPassword: cachedDefault, ...account } = row;
          after = account;
          if (before) {
            const { usesDefaultPassword: previousDefault, ...previous } = before;
            if (!account.passwordHash) {
              previous.passwordHash = account.passwordHash;
              delete previous.password_hash;
            }
            before = previous;
          }
        }
        if (!before || JSON.stringify(before) !== JSON.stringify(after)) {
          await idbEnqueue(table, 'upsert', CLOUD_TABLES[table].pk, cloudPkFor(table, row), row);
        }
      }
      for (const [key, row] of oldMap) {
        if (table === 'audit_logs') break;
        if (table === 'pending_requests' && row.requestType === 'employee_note') continue;
        if (table === 'beneficiaries' && row.registrationPending) continue;
        if (!newMap.has(key)) await idbEnqueue(table, 'delete', CLOUD_TABLES[table].pk, cloudPkFor(table, row), null, row.managerId || 'main');
      }
      if (table === 'beneficiaries') current[table] = [...newMap.values()];
    }
    if (generation !== getAuthGeneration()) return;
    cloudStateBaseline = current;
    processQueuedChangesInBackground();
    refreshCloudStatus();
  }

  async function syncFromCloud(onlyTables = SUPABASE_TABLES) {
    if (!cloudClient || !navigator.onLine) return false;
    lastCloudSyncAt = Date.now();
    const generation = getAuthGeneration();
    const syncUserId = state.currentUser?.id;
    const editRevision = getLocalEditRevision();
    await flushPendingStateSave();
    if (generation !== getAuthGeneration() || editRevision !== getLocalEditRevision()) return false;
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
        if (table === 'app_users' && response.error?.code === '42501') continue;
        if (response.error && table !== 'app_users' && table !== 'campaign_links') {
          let fb = table === 'app_settings'
            ? cloudClient.from(table).select('*').eq('key', lookupKey())
            : cloudClient.from(table).select('*');
          if (shouldFilterMgr) fb = fb.eq('manager_id', activeMgrId);
          if (table === 'pending_requests') fb = scopeBellMessageQuery(fb, state.currentUser);
          if (table === 'audit_logs') fb = fb.order('id', { ascending: false }).limit(AUDIT_LOG_LIMIT);
          response = await fb;
        }
        if (response.error) throw response.error;
        if (table === 'app_users' && !response.data?.length) continue;
        if (table === 'app_settings') remoteSettingsExists = (response.data || []).some(row => row.key === lookupKey());
        staged[table] = (response.data || []).map(row => fromCloudRow(table, row));
      } catch (error) {
        if (table === 'app_users' && error?.code === '42501') continue;
        console.warn(`Supabase download failed for ${table}:`, error);
        if (table === 'campaign_links') continue;
        cloudStatus('مزامنة غير مكتملة', 'rose');
        return false;
      }
    }
    if (generation !== getAuthGeneration() || editRevision !== getLocalEditRevision()) return false;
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
        const cachedDefaults = state.usersList.filter(u => u.id === 'USR-ADMIN-1' || u.id === 'USR-EMP-1' || u.username === 'admin' || u.username === 'employee');
        const current = state.currentUser;
        const remoteCurrent = rows.find(user => user.id === current?.id);
        if (remoteCurrent && current.passwordHash) remoteCurrent.passwordHash = current.passwordHash;
        state.usersList = current && !remoteCurrent ? [...rows, current] : rows;
        for (const cached of cachedDefaults) {
          if (!state.usersList.some(u => u.id === cached.id || u.username === cached.username)) state.usersList.push(cached);
        }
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
    await refreshCloudStatus();
    return true;
  }

  async function manualCloudSync(showMessage = true) {
    if (!navigator.onLine || !cloudClient) {
      cloudStatus('غير متصل بالإنترنت', 'rose');
      if (showMessage) showToast('لا يوجد اتصال بالإنترنت؛ ستبقى البيانات محفوظة محلياً', false);
      return false;
    }
    cloudStatus('جاري المزامنة', 'green');
    const before = saveErrorRevision;
    const ok = await (initialCloudSyncPending ? startInitialCloudSync() : syncFromCloud());
    if (before !== saveErrorRevision) return false;
    if (showMessage) showToast(ok ? 'اكتملت مزامنة البيانات مع السحابة' : 'تعذرت المزامنة؛ بقيت التغييرات محفوظة في قائمة الانتظار', ok);
    return ok;
  }

  function startCloudRealtime() {
    if (!cloudClient || cloudRealtimeChannel) return;
    cloudRealtimeChannel = cloudClient.channel('tamkeen-realtime');
    const announcementOwner = getAnnouncementOwnerId();
    const onCloudChange = table => {
      cloudTablesChanged.add(table);
      if (cloudRealtimeTimer) clearTimeout(cloudRealtimeTimer);
      cloudRealtimeTimer = setTimeout(async () => {
        const changed = Array.from(cloudTablesChanged);
        cloudTablesChanged.clear();
        if (changed.length && navigator.onLine && !document.hidden) {
          await syncFromCloud(changed);
        }
      }, 300);
    };
    for (const table of SUPABASE_TABLES) {
      const filter = { event: '*', schema: 'public', table };
      if (table === 'campaign_links') {
        if (!announcementOwner) continue;
        filter.filter = `manager_id=eq.${announcementOwner}`;
      }
      cloudRealtimeChannel.on('postgres_changes', filter, () => onCloudChange(table));
    }
    cloudRealtimeChannel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_notifications' }, loadCitizenNotifications);
    cloudRealtimeChannel.subscribe(status => { if (status === 'SUBSCRIBED') refreshCloudStatus(); });
  }

  let cloudListenersBound = false;
  async function initializeCloudSync() {
    cloudSyncInitialized = true;
    let ok = false;
    if (cloudClient && navigator.onLine) {
      ok = await syncFromCloud();
      if (!ok && !cloudStateBaseline) cloudStateBaseline = cloudStateRows();
      startCloudRealtime();
    } else if (!cloudStateBaseline) cloudStateBaseline = cloudStateRows();
    if (!cloudSyncInterval) {
      cloudSyncInterval = setInterval(() => {
        if (!initialCloudSyncPending && !document.hidden && navigator.onLine && cloudClient) manualCloudSync(false);
      }, 180000);
    }
    if (!cloudListenersBound) {
      cloudListenersBound = true;
      window.addEventListener('online', async () => {
        if (initialCloudSyncPending) return;
        await syncFromCloud();
        startCloudRealtime();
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
    const sync = cloudSyncInitialized ? syncFromCloud() : initializeCloudSync();
    if (navigator.onLine) startCloudRealtime();
    loadCampaignLinks().catch(error => console.warn('Initial campaign_links load failed:', error));
    return sync;
  }

  function resetCloudOnLock() {
    if (cloudClient && cloudRealtimeChannel) void cloudClient.removeChannel(cloudRealtimeChannel);
    cloudRealtimeChannel = null;
    clearInitialCloudSync();
    clearTimeout(cloudRealtimeTimer);
    cloudTablesChanged.clear();
    cloudClient = null;
    cloudStateBaseline = null;
  }

  return {
    SUPABASE_TABLES,
    CLOUD_TABLES,
    supabaseClient,
    get cloudClient() { return cloudClient; },
    set cloudClient(v) { cloudClient = v; },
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
    startCloudRealtime,
    initializeCloudSync,
    clearInitialCloudSync,
    startInitialCloudSync,
    resetCloudOnLock,
  };
};
