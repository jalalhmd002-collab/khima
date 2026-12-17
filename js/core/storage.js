// Local persistence (IndexedDB, localStorage fallback, and incremental dirty snapshots)
window.__tamkeenCore = window.__tamkeenCore || {};
window.__tamkeenCore.storage = function createTamkeenStorage(deps) {
  'use strict';

  const {
    state, DEFAULT_LOOKUPS,
    capAuditLogs, redactOtherPasswordHashes,
    hashPassword, nowDateTimeEn,
    getAuthGeneration,
    mergeBellMessageRows, rememberBellMessages,
    getCloudStateBaseline, getCloudStateRows, queueStateDiff,
    onDefaultHashReady,
  } = deps;

  const LS_PREFIX = 'tamkeen_offline_v1_';
  const IDB_NAME = 'TamkeenCommunityOfflineDB_v1';
  const IDB_VERSION = 2;
  const STATE_SAVE_VERSION_KEY = 'stateSaveVersion';
  const BULK_STATE_FALLBACK_KEY = 'app_data_bulkStateFallback';
  const BULK_STATE_FALLBACK_VERSION_KEY = 'app_data_bulkStateFallbackVersion';
  const BELL_MESSAGES_KEY = 'bellMessages';
  const MIRRORED_STATE_KEYS = new Set(['usersList', 'customLookups', 'managerWorkspaces', 'campaignLinks']);
  const STATE_DATA_KEYS = [
    'beneficiaries', 'aidRecords', 'workshops', 'aidTemplates', 'trainers',
    'needyFamilies', 'donors', 'customLookups', 'pendingRequests',
    'selfRegistrations', 'auditLogs', 'usersList', 'managerWorkspaces', 'campaignLinks'
  ];

  // Keep inactive regions in the device cache, outside the live UI and cloud diff.
  const inactiveRows = new Map();
  const regionalLookups = new Map();
  let lookupOwner = 'main';
  let mainLookups;
  function selectWorkspace(managerId, allRegions) {
    if (lookupOwner === 'main') mainLookups = state.customLookups;
    else regionalLookups.set(lookupOwner, state.customLookups);
    lookupOwner = managerId;
    state.customLookups = managerId === 'main' ? mainLookups
      : regionalLookups.get(managerId) || structuredClone(DEFAULT_LOOKUPS);
    for (const key of STATE_DATA_KEYS) {
      if (key === 'customLookups' || key === 'usersList') continue;
      const rows = state[key].concat(inactiveRows.get(key) || []);
      const visible = [], hidden = [];
      for (const row of rows) {
        (allRegions || String(row.managerId || 'main') === managerId ? visible : hidden).push(row);
      }
      inactiveRows.set(key, hidden);
      state[key] = visible;
    }
  }

  function cacheValue(key) {
    if (key === 'customLookups') {
      if (lookupOwner !== 'main') regionalLookups.set(lookupOwner, state.customLookups);
      return { ...(lookupOwner === 'main' ? state.customLookups : mainLookups),
        regionalLookups: Object.fromEntries(regionalLookups) };
    }
    return inactiveRows.get(key)?.length ? state[key].concat(inactiveRows.get(key)) : state[key];
  }

  let idbInstance = null;
  let syncQueueRevision = 0;
  let stateSaveTimer;
  let stateSavePending = false;
  let queueChangesOnSave = false;
  let stateSaveRunning = Promise.resolve();
  let localEditRevision = 0;
  let stateSaveVersion = 0;

  // Per-key serialized caches to avoid rewriting unchanged tables to IndexedDB or diffing unchanged tables.
  const lastSavedJson = new Map();
  const lastQueuedJson = new Map();

  function lsSetSafe(key, value) {
    try {
      localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function lsGetSafe(key) {
    try {
      const raw = localStorage.getItem(LS_PREFIX + key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function openOfflineDB() {
    if (idbInstance) return Promise.resolve(idbInstance);
    return new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('app_data')) db.createObjectStore('app_data', { keyPath: 'key' });
          if (!db.objectStoreNames.contains('auth_session')) db.createObjectStore('auth_session', { keyPath: 'key' });
          if (!db.objectStoreNames.contains('sync_queue')) db.createObjectStore('sync_queue', { keyPath: 'id' });
        };
        req.onsuccess = (e) => { idbInstance = e.target.result; resolve(idbInstance); };
        req.onerror = (e) => reject(e.target.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  async function idbGet(storeName, key, { mirror = true } = {}) {
    const fallback = () => mirror ? lsGetSafe(storeName + '_' + key) : null;
    try {
      const db = await openOfflineDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : fallback());
        req.onerror = () => resolve(fallback());
      });
    } catch {
      return fallback();
    }
  }

  async function idbSet(storeName, key, value, { mirror = true } = {}) {
    if (mirror) lsSetSafe(storeName + '_' + key, value);
    try {
      const db = await openOfflineDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put({ key, value });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      });
    } catch {
      return false;
    }
  }

  async function idbQueueAll() {
    const db = await openOfflineDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_queue', 'readonly');
      const req = tx.objectStore('sync_queue').getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => (a.queuedAt || 0) - (b.queuedAt || 0)));
      req.onerror = () => reject(req.error);
    });
  }

  async function idbEnqueue(table, operation, pk, pkValue, record = null, managerId = null) {
    const value = String(pkValue ?? '');
    const actorId = state.currentUser?.id;
    const workspace = table === 'app_settings' ? null
      : managerId || deps.cloudPick(record, 'managerId', 'manager_id') || deps.getActiveManagerId();
    if (record && workspace && !record.managerId && !record.manager_id) record = { ...record, managerId: workspace };
    const id = `${table}::${pk}::${workspace ? JSON.stringify([workspace, value]) : value}`;
    const db = await openOfflineDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_queue', 'readwrite');
      const store = tx.objectStore('sync_queue');
      const get = store.get(id);
      get.onsuccess = () => {
        if (operation === 'seed' && get.result) return;
        const pendingHash = table === 'app_users' && operation === 'upsert' &&
          deps.cloudPick(get.result?.record, 'passwordHash', 'password_hash');
        if (pendingHash && !deps.cloudPick(record, 'passwordHash', 'password_hash')) {
          record = { ...record, passwordHash: pendingHash };
        }
        store.put({
          id, table, operation, pk, pkValue, record, actorId, managerId: workspace, queuedAt: Date.now(),
          revision: String(performance.timeOrigin) + ':' + (++syncQueueRevision)
        });
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('تعذر حفظ المزامنة المعلقة'));
      tx.onabort = () => reject(tx.error || new Error('أُلغيت إضافة المزامنة'));
    });
  }

  async function idbDequeue(item) {
    const db = await openOfflineDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_queue', 'readwrite');
      const store = tx.objectStore('sync_queue');
      const get = store.get(item.id);
      get.onsuccess = () => {
        if (get.result?.queuedAt === item.queuedAt && get.result?.revision === item.revision) store.delete(item.id);
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function writeAppDataSnapshot(items, version) {
    if (!items.length) return;
    const db = await openOfflineDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('app_data', 'readwrite');
      const store = tx.objectStore('app_data');
      items.forEach(([key, value]) => store.put({ key, value }));
      store.put({ key: STATE_SAVE_VERSION_KEY, value: version });
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
  }

  function saveStateToIndexedDB({ queueChanges = false } = {}) {
    stateSavePending = true;
    queueChangesOnSave ||= queueChanges;
    clearTimeout(stateSaveTimer);
    stateSaveTimer = setTimeout(flushPendingStateSave, 350);
  }

  function flushPendingStateSave() {
    if (!stateSavePending) return stateSaveRunning;
    clearTimeout(stateSaveTimer);
    stateSavePending = false;
    const baseline = queueChangesOnSave ? getCloudStateBaseline() : null;
    queueChangesOnSave = false;
    const generation = getAuthGeneration();
    capAuditLogs();
    redactOtherPasswordHashes();

    const changedItems = [];
    const nextSavedJson = new Map();
    const changedQueueKeys = new Set();
    const nextQueuedJson = new Map();

    for (const key of STATE_DATA_KEYS) {
      const cached = cacheValue(key);
      const serialized = JSON.stringify(cached);
      if (serialized !== lastSavedJson.get(key)) {
        changedItems.push([key, structuredClone(cached)]);
        nextSavedJson.set(key, serialized);
      }
      if (baseline) {
        if (serialized !== lastQueuedJson.get(key)) {
          changedQueueKeys.add(key);
        }
        nextQueuedJson.set(key, serialized);
      }
    }

    const cloudSnapshot = baseline
      ? getCloudStateRows(Object.fromEntries(STATE_DATA_KEYS.map(key => [key, changedQueueKeys.has(key) ? structuredClone(state[key]) : state[key]])))
      : null;

    const version = changedItems.length ? (stateSaveVersion = Math.max(Date.now(), stateSaveVersion + 1)) : stateSaveVersion;
    stateSaveRunning = stateSaveRunning.then(async () => {
      if (changedItems.length) {
        try {
          await writeAppDataSnapshot(changedItems, version);
          for (const [key, value] of changedItems) {
            lastSavedJson.set(key, nextSavedJson.get(key));
            if (MIRRORED_STATE_KEYS.has(key)) lsSetSafe('app_data_' + key, value);
          }
          lsSetSafe('app_data_' + STATE_SAVE_VERSION_KEY, version);
        } catch (error) {
          console.warn('Unable to save state to IndexedDB:', error);
        }
      }
      if (generation === getAuthGeneration()) await rememberBellMessages(state.pendingRequests);
      if (cloudSnapshot) {
        await queueStateDiff(cloudSnapshot, generation, baseline, changedQueueKeys);
        for (const [key, val] of nextQueuedJson) lastQueuedJson.set(key, val);
      }
    }).catch(error => console.warn('Unable to finish saving local state:', error));
    return stateSaveRunning;
  }

  function markQueuedSnapshotSynced() {
    for (const key of STATE_DATA_KEYS) {
      lastQueuedJson.set(key, JSON.stringify(state[key]));
    }
  }

  async function loadStateFromIndexedDB() {
    const mirrorVersion = Number(lsGetSafe('app_data_' + STATE_SAVE_VERSION_KEY)) || 0;
    const databaseVersion = Number(await idbGet('app_data', STATE_SAVE_VERSION_KEY, { mirror: false })) || 0;
    const legacyKeys = new Set();
    try {
      const storedKeys = new Set(Object.keys(localStorage));
      for (const key of STATE_DATA_KEYS) {
        if (!MIRRORED_STATE_KEYS.has(key) && storedKeys.has(LS_PREFIX + 'app_data_' + key)) legacyKeys.add(key);
      }
    } catch { /* IndexedDB can still load without access to localStorage. */ }
    const fallbackVersion = lsGetSafe(BULK_STATE_FALLBACK_VERSION_KEY);
    const bulkFallback = fallbackVersion > databaseVersion ? lsGetSafe(BULK_STATE_FALLBACK_KEY) : null;
    const recoverLegacyMirror = legacyKeys.size > 0 && fallbackVersion === null && mirrorVersion > databaseVersion;
    stateSaveVersion = Math.max(mirrorVersion, databaseVersion, Number(fallbackVersion) || 0);
    const localRequests = legacyKeys.has('pendingRequests') ? lsGetSafe('app_data_pendingRequests') : null;
    const vals = await Promise.all([...STATE_DATA_KEYS, BELL_MESSAGES_KEY].map(async key => {
      if (key === 'usersList' || key === BELL_MESSAGES_KEY) return idbGet('app_data', key);
      if (bulkFallback?.version === fallbackVersion && bulkFallback.data) {
        if (Object.hasOwn(bulkFallback.data, key)) return bulkFallback.data[key];
        if (MIRRORED_STATE_KEYS.has(key)) return lsGetSafe('app_data_' + key) ?? idbGet('app_data', key);
      }
      const mirror = MIRRORED_STATE_KEYS.has(key);
      const legacyValue = () => key === 'pendingRequests' ? localRequests : lsGetSafe('app_data_' + key);
      if (recoverLegacyMirror && (mirror || legacyKeys.has(key))) {
        const value = legacyValue();
        if (value !== null) return value;
      }
      const value = await idbGet('app_data', key, { mirror });
      return value === null && legacyKeys.has(key) ? legacyValue() : value;
    }));
    if (legacyKeys.size || fallbackVersion !== null) {
      try {
        const items = STATE_DATA_KEYS.map((key, index) => [key, vals[index]])
          .filter(([key, value]) => key !== 'usersList' && value !== null);
        await writeAppDataSnapshot(items, stateSaveVersion);
        for (const key of legacyKeys) localStorage.removeItem(LS_PREFIX + 'app_data_' + key);
        localStorage.removeItem(LS_PREFIX + BULK_STATE_FALLBACK_KEY);
        localStorage.removeItem(LS_PREFIX + BULK_STATE_FALLBACK_VERSION_KEY);
      } catch (error) {
        console.warn('Unable to migrate the legacy local cache to IndexedDB:', error);
      }
    }
    const [ben, aid, ws, tpl, trn, needy, dnr, lkp, reqs, selfRegs, logs, usrs, mgrWs, campLinks, bellMessages] = vals;
    state.beneficiaries = Array.isArray(ben) ? ben : [];
    state.aidRecords = Array.isArray(aid) ? aid : [];
    state.workshops = Array.isArray(ws) ? ws : [];
    state.aidTemplates = Array.isArray(tpl) ? tpl : [];
    state.trainers = Array.isArray(trn) ? trn : [];
    state.needyFamilies = Array.isArray(needy) ? needy : [];
    state.donors = Array.isArray(dnr) ? dnr : [];
    state.customLookups = lkp && typeof lkp === 'object' ? lkp : JSON.parse(JSON.stringify(DEFAULT_LOOKUPS));
    for (const [id, data] of Object.entries(state.customLookups.regionalLookups || {})) regionalLookups.set(id, data);
    delete state.customLookups.regionalLookups;
    state.pendingRequests = Array.isArray(reqs) ? reqs : [];
    mergeBellMessageRows(state.bellMessages, bellMessages);
    mergeBellMessageRows(state.bellMessages, lsGetSafe('app_data_' + BELL_MESSAGES_KEY));
    await rememberBellMessages(Array.isArray(localRequests) ? state.pendingRequests.concat(localRequests) : state.pendingRequests);
    state.selfRegistrations = Array.isArray(selfRegs) ? selfRegs : [];
    state.auditLogs = Array.isArray(logs) ? logs : [];
    capAuditLogs();
    const defaultPwdHash = await hashPassword('123456');
    onDefaultHashReady?.(defaultPwdHash);
    state.usersList = Array.isArray(usrs) ? usrs : [];
    state.managerWorkspaces = Array.isArray(mgrWs) ? mgrWs : [];
    state.campaignLinks = Array.isArray(campLinks) ? campLinks : [];

    if (usrs === null && vals.every(value => value === null)) {
      state.usersList = [
        {
          id: 'USR-ADMIN-1',
          username: 'admin',
          passwordHash: defaultPwdHash,
          localOnly: true,
          fullName: 'المشرف العام',
          role: 'admin',
          managerId: 'main',
          regionName: 'الإدارة العامة',
          maxStaff: 100,
          isActive: true,
          createdAt: nowDateTimeEn()
        }
      ];
      await idbSet('app_data', 'usersList', state.usersList);
    }
    state.usersList.forEach(u => {
      if (!u.managerId) u.managerId = 'main';
    });
    if (!state.managerWorkspaces.some(w => w.managerId === 'main')) {
      state.managerWorkspaces.push({
        managerId: 'main',
        regionName: 'الإدارة العامة',
        maxStaff: 100,
        campaignTitle: '',
        campaignMode: 'full',
        isActive: true,
        updatedAt: nowDateTimeEn()
      });
    }

    for (const key of STATE_DATA_KEYS) {
      const json = JSON.stringify(state[key]);
      lastSavedJson.set(key, json);
      lastQueuedJson.set(key, json);
    }
  }

  return {
    LS_PREFIX,
    BELL_MESSAGES_KEY,
    lsSetSafe,
    lsGetSafe,
    openOfflineDB,
    idbGet,
    idbSet,
    idbQueueAll,
    idbEnqueue,
    idbDequeue,
    saveStateToIndexedDB,
    flushPendingStateSave,
    loadStateFromIndexedDB, selectWorkspace,
    markQueuedSnapshotSynced,
    get stateSaveTimer() { return stateSaveTimer; },
    get stateSavePending() { return stateSavePending; },
    set stateSavePending(v) { stateSavePending = v; },
    get queueChangesOnSave() { return queueChangesOnSave; },
    set queueChangesOnSave(v) { queueChangesOnSave = v; },
    get stateSaveRunning() { return stateSaveRunning; },
    get localEditRevision() { return localEditRevision; },
    bumpLocalEditRevision() { localEditRevision += 1; return localEditRevision; },
  };
};
