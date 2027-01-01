// Manager administration: users, announcements, audit logs, data export, and backups
window.__tamkeenModules = window.__tamkeenModules || {};
window.__tamkeenModules.admin = function createTamkeenAdmin(shared) {
  'use strict';

  const {
    state, DEFAULT_LOOKUPS, LS_PREFIX, bindLiveListSearch, campaignEditor,
    closeModal, ensureXlsxLoaded, escapeHtml, filterRegistrantImport, formatIsoDate, fromCloudRow,
    getActiveManagerId, getDonorActivityCount, getDonorActivityCountsMap, getFilteredAidBatches,
    getFilteredDonors, getFilteredWorkshops, getListPage, hashPassword, idbEnqueue, isSuperAdmin,
    mountModal, normAr, nowDateTimeEn, openConfirmModal, openModal, openOfflineDB, openPrintWindow,
    persistAll, processSyncQueue, readFamilyCount, recordAuditLog, refreshAllViews,
    registerModalBinder, registrationConflictMessage, renderThreeDotsBtn, saveStateToIndexedDB,
    selfRegPickerKey, showToast, syncAllDynamicDropdowns, syncCreatorFilterDropdown, syncFromCloud,
    syncRecordToCloud, toCloudRow, toEnDigits, todayISO, triggerDownload, buildPrintDocumentHtml,
    updateRoleUI,
  } = shared;

  // Users and regional managers
  async function saveManagerDuplicateGroup(user, group, password, create = false) {
    if (!isSuperAdmin() || !shared.cloudClient || !navigator.onLine) {
      throw new Error('يتطلب حفظ مجموعة منع التكرار اتصال المشرف العام بالسحابة');
    }
    if (!password) throw new Error('أدخل كلمة مرور المشرف العام لتأكيد المجموعة');
    const generation = shared.authGeneration;
    const username = state.currentUser.username;
    const passwordHash = await hashPassword(password);
    if (generation !== shared.authGeneration) throw new Error('تغيرت جلسة المستخدم');
    const { error } = await shared.cloudClient.rpc('save_registration_duplicate_group', {
      p_username: username,
      p_password_hash: passwordHash,
      p_user_id: user.id,
      p_group: group,
      p_new_account: create ? toCloudRow('app_users', user) : null
    });
    if (error) throw error;
    if (generation !== shared.authGeneration) throw new Error('تغيرت جلسة المستخدم');
    user.duplicateGroup = group;
  }

  function roleName(role, managerId = 'main') {
    if (role === 'employee') return 'موظف';
    if (role === 'regional_manager' || (role === 'admin' && managerId !== 'main')) return 'مدير منطقة';
    return role === 'admin' ? 'مشرف عام' : role;
  }

  function getManagerWorkspace(managerId = getActiveManagerId()) {
    return (state.managerWorkspaces || []).find(w => w.managerId === managerId) || null;
  }

  function getManagerMaxStaff(managerId = getActiveManagerId()) {
    const ws = getManagerWorkspace(managerId);
    if (ws && ws.maxStaff) return parseInt(ws.maxStaff, 10) || 5;
    const mgrUser = (state.usersList || []).find(u => u.role === 'regional_manager' && u.managerId === managerId);
    if (mgrUser && mgrUser.maxStaff) return parseInt(mgrUser.maxStaff, 10) || 5;
    if (state.currentUser && state.currentUser.managerId === managerId && state.currentUser.maxStaff) {
      return parseInt(state.currentUser.maxStaff, 10) || 5;
    }
    return 5;
  }

  function getWorkspaceEmployeesCount(mgrId = getActiveManagerId()) {
    return (state.usersList || []).filter(u => u.role === 'employee' && (u.managerId || 'main') === mgrId).length;
  }

  function renderUsersView() {
    if (state.currentTab !== 'users') return;
    const tbody = document.getElementById('usersTableBody');
    if (!tbody) return;
    const activeMgrId = getActiveManagerId();
    const superAdm = isSuperAdmin();
    const quotaBadge = document.getElementById('usersQuotaBadge');
    const addBtn = document.getElementById('openAddUserModalBtn');
    const empCount = getWorkspaceEmployeesCount(activeMgrId);
    const maxStaff = getManagerMaxStaff(activeMgrId);
    if (quotaBadge) {
      if (superAdm) {
        const regMgrCount = state.usersList.filter(u => roleName(u.role, u.managerId) === 'مدير منطقة').length;
        const totalAccounts = state.usersList.length;
        quotaBadge.textContent = `مديرو المناطق: ${toEnDigits(String(regMgrCount))} | الحسابات: ${toEnDigits(String(totalAccounts))}`;
        quotaBadge.classList.remove('hidden');
      } else {
        quotaBadge.textContent = `الموظفون: ${toEnDigits(String(empCount))} / ${toEnDigits(String(maxStaff))}`;
        quotaBadge.classList.remove('hidden');
      }
    }
    if (addBtn) {
      const atLimit = !superAdm && empCount >= maxStaff;
      addBtn.disabled = atLimit;
      addBtn.classList.toggle('opacity-50', atLimit);
      addBtn.classList.toggle('cursor-not-allowed', atLimit);
    }
    const visibleUsers = superAdm
      ? state.usersList
      : state.usersList.filter(u => canManageAccount(u, true));
    const { rows: pageList, startIndex: startIdx } = getListPage('usersPaginationBar', visibleUsers, renderUsersView);
    tbody.innerHTML = pageList.map((u, idx) => {
      const isSelf = state.currentUser && state.currentUser.id === u.id;
      const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
      const uMgrId = u.managerId || 'main';
      const ws = getManagerWorkspace(uMgrId);
      const regionLabel = u.regionName || (ws && ws.regionName) || (uMgrId === 'main' ? 'الإدارة العامة' : uMgrId);
      const roleLabel = roleName(u.role, uMgrId);
      const roleCls = u.role === 'admin' ? 'border-indigo-300 text-indigo-800' : (u.role === 'regional_manager' ? 'border-purple-300 text-purple-800' : 'border-sky-300 text-sky-800');
      const wsEmpCount = getWorkspaceEmployeesCount(uMgrId);
      const wsMaxStaff = getManagerMaxStaff(uMgrId);
      const mgrStaffInfo = u.role === 'regional_manager'
        ? ` (${toEnDigits(String(wsEmpCount))} / ${toEnDigits(String(wsMaxStaff))} موظفين)`
        : (u.role === 'admin' ? ` (${toEnDigits(String(wsEmpCount))} موظفين)` : '');
      const accountActions = [{ type: 'edit', label: 'تعديل الحساب', action: 'chg-user-pwd', id: u.id }];
      if (!isSelf && !isMainAdmin) {
        accountActions.push(
          { type: 'toggle', label: u.isActive ? 'إيقاف' : 'تفعيل', action: 'toggle-user-active', id: u.id },
          { type: 'delete', label: 'حذف', action: 'delete-user', id: u.id }
        );
      }
      const statusLabel = u.isActive ? 'نشط' : 'موقوف';
      return `
        <tr role="row" class="user-management-row hover:bg-slate-50">
          <td role="cell" class="p-3.5 text-center num-en text-slate-500 management-card-index">${startIdx + idx + 1}</td>
          <td role="cell" class="p-3.5 text-slate-900 font-bold user-name-cell" title="${escapeHtml(u.fullName)}">${escapeHtml(u.fullName)}</td>
          <td role="cell" class="p-3.5 text-slate-700 user-username-cell" title="${escapeHtml(u.username)}"><bdi class="num-en">${escapeHtml(u.username)}</bdi></td>
          <td role="cell" class="p-3.5"><span class="user-row-badge px-2 py-0.5 rounded-full border text-[11px] ${roleCls}" title="${roleLabel}">${roleLabel}</span></td>
          <td role="cell" class="p-3.5 text-slate-700 user-region-cell" title="${escapeHtml(regionLabel + mgrStaffInfo)}">${escapeHtml(regionLabel)}<span class="user-manager-staff num-en text-[11px] text-slate-500">${mgrStaffInfo}</span></td>
          <td role="cell" class="p-3.5"><span class="user-row-badge px-2 py-0.5 rounded-full border text-[11px] ${u.isActive ? 'border-emerald-300 text-emerald-800' : 'border-rose-300 text-rose-800'}" title="${statusLabel}">${statusLabel}</span></td>
          <td role="cell" class="p-3.5 text-center user-actions-cell">
            <div class="user-desktop-actions inline-flex flex-wrap items-center justify-center gap-1.5">
              <button type="button" data-action="chg-user-pwd" data-id="${escapeHtml(u.id)}" class="app-btn-sm border border-amber-400 text-amber-700">تعديل الحساب</button>
              ${(!isSelf && !isMainAdmin) ? `<button type="button" data-action="toggle-user-active" data-id="${escapeHtml(u.id)}" class="app-btn-sm border ${u.isActive ? 'border-amber-500 text-amber-700' : 'border-emerald-400 text-emerald-700'}">${u.isActive ? 'إيقاف' : 'تفعيل'}</button><button type="button" data-action="delete-user" data-id="${escapeHtml(u.id)}" class="app-btn-sm border border-rose-500 text-rose-700">حذف</button>` : ''}
            </div>
            <div class="user-mobile-actions">${renderThreeDotsBtn(accountActions)}</div>
          </td>
        </tr>`;
    }).join('');
  }

  function canManageAccount(user, editSelf = false) {
    if (!user || state.role !== 'admin') return false;
    if (user.id === state.currentUser?.id) return editSelf;
    if (isSuperAdmin()) return true;
    return user.role === 'employee' && user.managerId === getActiveManagerId();
  }

  // Account changes must be confirmed by PostgreSQL before updating the UI.
  // In particular, never store a new password verifier in the offline queue.
  const savingAccounts = new Set();
  async function writeAccount(id, user) {
    if (!shared.cloudClient || !navigator.onLine || state.role !== 'admin') {
      showToast('يلزم اتصال آمن بالخادم لإدارة الحسابات.', false);
      return false;
    }
    const generation = shared.authGeneration;
    if (savingAccounts.has(id)) return false;
    savingAccounts.add(id);
    try {
      const { data, error } = await shared.cloudClient.rpc('tamkeen_account', {
        p_id: id, p_data: user ? toCloudRow('app_users', user) : null
      });
      if (generation !== shared.authGeneration) return false;
      if (!error && data === true) return true;
      showToast(error?.message === 'Username unavailable' ? 'اسم المستخدم غير متاح.' :
        'تعذر حفظ الحساب. تحقق من الصلاحيات وبيانات الحساب والحد المسموح للموظفين.', false);
      return false;
    } catch {
      showToast('تعذر تأكيد حفظ الحساب على الخادم.', false);
      return false;
    } finally { savingAccounts.delete(id); }
  }

  async function handleUserAction(action, id) {
    const target = state.usersList.find(user => user.id === id);
    if (!canManageAccount(target, action === 'chg-user-pwd')) return;
    if (action === 'toggle-user-active' && (target.username === 'admin' || target.id === 'USR-ADMIN-1')) return;
    if (action === 'chg-user-pwd') {
      const u = state.usersList.find(x => x.id === id);
      if (!u) return;
      mountModal('changePasswordModal');
      const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
      document.getElementById('chgPwdUserId').value = u.id;
      document.getElementById('editUserFullName').value = u.fullName || '';
      document.getElementById('editUserUsername').value = u.username || '';
      const roleSel = document.getElementById('editUserRole');
      const superAdm = isSuperAdmin();
      const empOpt = roleSel.querySelector('option[value="employee"]');
      if (empOpt) {
        empOpt.hidden = superAdm && u.role !== 'employee';
        empOpt.classList.toggle('hidden', empOpt.hidden);
      }
      roleSel.value = u.role || 'employee';
      roleSel.disabled = isMainAdmin || !superAdm || u.id === state.currentUser.id;
      document.getElementById('editUserMainAdminNote').classList.toggle('hidden', !isMainAdmin);
      const mgrFields = document.getElementById('editUserManagerFields');
      const isRegMgr = roleSel.value === 'regional_manager';
      if (mgrFields) mgrFields.classList.toggle('hidden', !(isSuperAdmin() && isRegMgr));
      const groupInput = document.getElementById('editUserDuplicateGroup');
      groupInput.value = superAdm && u.role === 'regional_manager' ? u.duplicateGroup || '' : '';
      groupInput.dataset.original = groupInput.value;
      document.getElementById('editUserGroupPassword').value = '';
      document.getElementById('editUserGroupConfirmation').classList.add('hidden');
      if (isRegMgr) {
        const ws = getManagerWorkspace(u.managerId || 'main');
        document.getElementById('editUserRegionName').value = u.regionName || (ws && ws.regionName) || '';
        document.getElementById('editUserMaxStaff').value = toEnDigits(String(u.maxStaff || (ws && ws.maxStaff) || 5));
      }
      const pwdNewEl = document.getElementById('chgPwdNewInput');
      const pwdConfEl = document.getElementById('chgPwdConfirmInput');
      pwdNewEl.value = '';
      pwdConfEl.value = '';
      pwdNewEl.type = 'password';
      pwdConfEl.type = 'password';
      document.getElementById('editUserErrorMsg').classList.add('hidden');
      openModal('changePasswordModal');
    } else if (action === 'delete-user') {
      if (state.role !== 'admin') return;
      const u = state.usersList.find(x => x.id === id);
      if (!u) return;
      const isSelf = state.currentUser && state.currentUser.id === u.id;
      const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
      if (isSelf || isMainAdmin) { showToast('لا يمكن حذف حساب المدير الرئيسي أو الحساب الحالي', false); return; }
      if (u.duplicateGroup) { showToast('أزل مجموعة منع التكرار من الحساب قبل حذفه', false); return; }
      openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف حساب "${u.fullName}" (${u.username}) نهائياً؟`, async () => {
        if (!await writeAccount(id, null)) return;
        state.usersList = state.usersList.filter(x => x.id !== id);
        recordAuditLog('حذف', 'المستخدمين', u.id, `حذف حساب المستخدم: ${u.fullName} (${u.username})`);
        persistAll();
        renderUsersView();
        syncCreatorFilterDropdown();
        showToast('تم حذف الحساب بنجاح');
      });
    } else if (action === 'toggle-user-active') {
      const u = state.usersList.find(x => x.id === id);
      if (!u) return;
      if (!await writeAccount(id, { ...u, isActive: !u.isActive })) return;
      u.isActive = !u.isActive;
      recordAuditLog('إدارة مستخدم', 'المستخدمين', u.id, `${u.isActive ? 'تفعيل' : 'إيقاف'} حساب المستخدم: ${u.fullName}`);
      persistAll();
      renderUsersView();
      showToast(u.isActive ? 'تم تفعيل الحساب' : 'تم إيقاف الحساب');
    }
  }

  function syncAddUserRoleFields() {
    const roleVal = document.getElementById('newUserRole')?.value || 'employee';
    const superAdm = isSuperAdmin();
    const mgrFields = document.getElementById('newUserManagerFields');
    const assignWrap = document.getElementById('newUserAssignMgrWrap');
    const assignSel = document.getElementById('newUserAssignManagerId');
    if (mgrFields) mgrFields.classList.toggle('hidden', !(superAdm && roleVal === 'regional_manager'));
    document.getElementById('newUserGroupConfirmation')?.classList.toggle('hidden',
      !(superAdm && roleVal === 'regional_manager' && document.getElementById('newUserDuplicateGroup')?.value.trim()));
    if (assignWrap && assignSel) {
      const showAssign = superAdm && roleVal === 'employee';
      assignWrap.classList.toggle('hidden', !showAssign);
      if (showAssign) {
        const mgrs = state.managerWorkspaces.length ? state.managerWorkspaces : [{ managerId: 'main', regionName: 'الإدارة العامة' }];
        assignSel.innerHTML = mgrs.map(w => `<option value="${escapeHtml(w.managerId)}">${escapeHtml(w.regionName || w.managerId)} (${escapeHtml(w.managerId)})</option>`).join('');
      }
    }
  }

  function bindUserEvents() {
    document.getElementById('openAddUserModalBtn').addEventListener('click', () => {
      const activeMgrId = getActiveManagerId();
      if (state.role !== 'admin') return;
      if (!isSuperAdmin()) {
        const empCount = getWorkspaceEmployeesCount(activeMgrId);
        const maxStaff = getManagerMaxStaff(activeMgrId);
        if (empCount >= maxStaff) {
          showToast(`تم الوصول للحد الأقصى للموظفين (${toEnDigits(String(maxStaff))})`, false);
          return;
        }
      }
      mountModal('addUserModal');
      document.getElementById('addUserForm').reset();
      const roleSel = document.getElementById('newUserRole');
      if (roleSel) {
        const superAdm = isSuperAdmin();
        const empOpt = roleSel.querySelector('option[value="employee"]');
        if (empOpt) {
          empOpt.hidden = false;
          empOpt.classList.remove('hidden');
        }
        roleSel.value = superAdm ? 'regional_manager' : 'employee';
        roleSel.disabled = !superAdm;
      }
      syncAddUserRoleFields();
      openModal('addUserModal');
    });

    registerModalBinder('addUserModal', () => {
      document.getElementById('newUserMaxStaff')?.addEventListener('input', (e) => {
        const clean = toEnDigits(e.target.value).replace(/[^\d]/g, '');
        if (e.target.value !== clean) e.target.value = clean;
      });
      document.getElementById('newUserRole')?.addEventListener('change', syncAddUserRoleFields);
      document.getElementById('newUserDuplicateGroup')?.addEventListener('input', syncAddUserRoleFields);
      document.getElementById('addUserForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (state.role !== 'admin') return;
        const superAdm = isSuperAdmin();
        const activeMgrId = getActiveManagerId();
        const fullName = document.getElementById('newUserFullName').value.trim();
        const username = document.getElementById('newUserUsername').value.trim();
        const password = document.getElementById('newUserPassword').value;
        if (password.trim().length < 6 || password.trim() === '123456') { showToast('يجب ألا تقل كلمة المرور عن 6 أحرف، ولا يُسمح باستخدام 123456.', false); return; }
        const role = superAdm ? document.getElementById('newUserRole').value : 'employee';
        if (state.usersList.some(u => u.username.toLowerCase() === username.toLowerCase())) {
          showToast('اسم المستخدم مسجل مسبقاً!', false);
          return;
        }
        let managerId = activeMgrId;
        let regionName = (state.currentUser && state.currentUser.regionName) || '';
        let maxStaff = null;
        const campaignTitle = '';
        if (role === 'regional_manager') {
          if (!superAdm) { showToast('صلاحية إنشاء مدير منطقة متاحة للمشرف العام فقط', false); return; }
          regionName = document.getElementById('newUserRegionName').value.trim();
          maxStaff = parseInt(toEnDigits(document.getElementById('newUserMaxStaff').value).replace(/[^\d]/g, ''), 10) || 5;
          if (!regionName) { showToast('يرجى إدخال اسم المنطقة / الفرع', false); return; }
          managerId = 'mgr_' + Date.now().toString(36);
        } else if (role === 'employee') {
          if (superAdm) {
            managerId = document.getElementById('newUserAssignManagerId')?.value || 'main';
            const ws = getManagerWorkspace(managerId);
            regionName = (ws && ws.regionName) || '';
          } else {
            const empCount = getWorkspaceEmployeesCount(activeMgrId);
            const limit = getManagerMaxStaff(activeMgrId);
            if (empCount >= limit) {
              showToast(`تم الوصول للحد الأقصى للموظفين المسموح به (${toEnDigits(String(limit))})`, false);
              return;
            }
          }
        } else if (role === 'admin') {
          managerId = 'main';
          regionName = 'الإدارة العامة';
        }
        const generation = shared.authGeneration;
        const passwordHash = await hashPassword(password);
        if (generation !== shared.authGeneration) return;
        const newUser = {
          id: 'USR-' + Date.now(), username, passwordHash, fullName, role, managerId,
          regionName, maxStaff, campaignTitle, isActive: true, createdAt: nowDateTimeEn()
        };
        const duplicateGroup = superAdm && role === 'regional_manager'
          ? document.getElementById('newUserDuplicateGroup').value.trim() : '';
        if (duplicateGroup) {
          try {
            await saveManagerDuplicateGroup(newUser, duplicateGroup, document.getElementById('newUserGroupPassword').value, true);
          } catch (error) {
            showToast(error.message || 'تعذر حفظ مجموعة منع التكرار', false);
            return;
          }
        }
        if (!duplicateGroup && !await writeAccount(newUser.id, newUser)) return;
        delete newUser.passwordHash;
        state.usersList.push(newUser);
        if (role === 'regional_manager') {
          let ws = state.managerWorkspaces.find(w => w.managerId === managerId);
          if (!ws) {
            ws = { managerId, regionName, maxStaff, campaignTitle: '', isActive: true, updatedAt: nowDateTimeEn() };
            state.managerWorkspaces.push(ws);
          } else {
            ws.regionName = regionName;
            ws.maxStaff = maxStaff;
            ws.updatedAt = nowDateTimeEn();
          }
          syncRecordToCloud('manager_workspaces', ws, 'manager_id');
        }
        const roleAr = role === 'admin' ? 'مشرف عام' : (role === 'regional_manager' ? 'مدير منطقة' : 'موظف');
        recordAuditLog('إدارة مستخدم', 'المستخدمين', newUser.id, `إضافة حساب ${roleAr}: ${fullName} (${username}) [${managerId}]`);
        persistAll();
        closeModal('addUserModal');
        renderUsersView();
        syncCreatorFilterDropdown();
        showToast('تم إنشاء حساب المستخدم بنجاح');
      });
    });

    registerModalBinder('changePasswordModal', () => {
      document.getElementById('editUserMaxStaff')?.addEventListener('input', (e) => {
        const clean = toEnDigits(e.target.value).replace(/[^\d]/g, '');
        if (e.target.value !== clean) e.target.value = clean;
      });
      const syncEditGroupConfirmation = () => {
        const input = document.getElementById('editUserDuplicateGroup');
        const group = document.getElementById('editUserRole').value === 'regional_manager' ? input.value.trim() : '';
        document.getElementById('editUserGroupConfirmation').classList.toggle('hidden',
          !isSuperAdmin() || group === (input.dataset.original || ''));
      };
      document.getElementById('editUserDuplicateGroup')?.addEventListener('input', syncEditGroupConfirmation);
      document.getElementById('editUserRole')?.addEventListener('change', (e) => {
        document.getElementById('editUserManagerFields')?.classList.toggle('hidden', !(isSuperAdmin() && e.target.value === 'regional_manager'));
        syncEditGroupConfirmation();
      });
      document.getElementById('changePasswordForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (state.role !== 'admin') return;
        const errEl = document.getElementById('editUserErrorMsg');
        errEl.classList.add('hidden');
        const generation = shared.authGeneration;
        const uid = document.getElementById('chgPwdUserId').value;
        const fullName = document.getElementById('editUserFullName').value.trim();
        const username = document.getElementById('editUserUsername').value.trim();
        const role = document.getElementById('editUserRole').value;
        const newPwd = document.getElementById('chgPwdNewInput').value;
        const confirmPwd = document.getElementById('chgPwdConfirmInput').value;
        const account = state.usersList.find(x => x.id === uid);
        if (!canManageAccount(account, true)) return;
        const u = { ...account };

        if (!fullName || !username) {
          errEl.textContent = 'يرجى إدخال الاسم الكامل واسم المستخدم.';
          errEl.classList.remove('hidden');
          return;
        }
        if (state.usersList.some(x => x.id !== u.id && (x.username || '').toLowerCase() === username.toLowerCase())) {
          errEl.textContent = 'اسم المستخدم مستخدم بالفعل لحساب آخر.';
          errEl.classList.remove('hidden');
          return;
        }
        if (newPwd || confirmPwd) {
          if (newPwd.trim().length < 6 || newPwd.trim() === '123456') {
            errEl.textContent = 'يجب ألا تقل كلمة المرور الجديدة عن 6 أحرف، ولا يُسمح باستخدام 123456.';
            errEl.classList.remove('hidden');
            return;
          }
          if (newPwd !== confirmPwd) {
            errEl.textContent = 'كلمة المرور الجديدة وحقل التأكيد غير متطابقين.';
            errEl.classList.remove('hidden');
            return;
          }
          u.passwordHash = await hashPassword(newPwd);
          if (generation !== shared.authGeneration) return;
        }

        const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
        const prevRole = u.role;
        const group = isSuperAdmin() && role === 'regional_manager' ? document.getElementById('editUserDuplicateGroup').value.trim() : '';
        u.fullName = fullName;
        u.username = username;
        if (!isMainAdmin && isSuperAdmin() && u.id !== state.currentUser.id) u.role = role;
        if (isSuperAdmin() && u.role === 'admin' && prevRole !== 'admin') u.managerId = 'main';
        if (isSuperAdmin() && u.role === 'regional_manager') {
          const existingMgrId = (prevRole === 'regional_manager' && u.managerId && u.managerId !== 'main') ? u.managerId : ('mgr_' + Date.now().toString(36));
          const newRegionName = document.getElementById('editUserRegionName').value.trim();
          const newMaxStaff = parseInt(toEnDigits(document.getElementById('editUserMaxStaff').value).replace(/[^\d]/g, ''), 10) || 5;
          if (!newRegionName) {
            errEl.textContent = 'يرجى إدخال اسم المنطقة / الفرع.';
            errEl.classList.remove('hidden');
            return;
          }
          u.managerId = existingMgrId;
          u.regionName = newRegionName;
          u.maxStaff = newMaxStaff;
        }

        if (isSuperAdmin() && group !== (account.duplicateGroup || '')) {
          try {
            await saveManagerDuplicateGroup(u, group, document.getElementById('editUserGroupPassword').value,
              prevRole !== 'regional_manager' && u.role === 'regional_manager');
          } catch (error) {
            errEl.textContent = error.message || 'تعذر حفظ مجموعة منع التكرار';
            errEl.classList.remove('hidden');
            return;
          }
        }

        if (!await writeAccount(u.id, u)) return;
        delete u.passwordHash;
        if (newPwd && state.currentUser?.id === uid) {
          shared.lockManagerApp();
          showToast('تم تغيير كلمة المرور. سجّل الدخول من جديد.');
          return;
        }
        if (isSuperAdmin() && u.role === 'regional_manager') {
          const { managerId: existingMgrId, regionName: newRegionName, maxStaff: newMaxStaff } = u;
          let ws = state.managerWorkspaces.find(w => w.managerId === existingMgrId);
          if (!ws) {
            ws = { managerId: existingMgrId, regionName: newRegionName, maxStaff: newMaxStaff, campaignTitle: u.campaignTitle || '', isActive: true, updatedAt: nowDateTimeEn() };
            state.managerWorkspaces.push(ws);
          } else {
            ws.regionName = newRegionName;
            ws.maxStaff = newMaxStaff;
            ws.updatedAt = nowDateTimeEn();
          }
          syncRecordToCloud('manager_workspaces', ws, 'manager_id');
        }

        Object.assign(account, u);
        if (state.currentUser && state.currentUser.id === u.id) {
          state.currentUser = { ...u };
          state.role = (u.role === 'admin' || u.role === 'regional_manager') ? 'admin' : 'employee';
          updateRoleUI();
        }

        recordAuditLog('إدارة مستخدم', 'المستخدمين', u.id, `تعديل بيانات الحساب: ${u.fullName} (${u.username}) - الصلاحية: ${roleName(u.role, u.managerId)}${newPwd ? ' (مع تحديث كلمة المرور)' : ''}`);
        persistAll();
        renderUsersView();
        syncCreatorFilterDropdown();
        closeModal('changePasswordModal');
        showToast('تم تحديث بيانات الحساب بنجاح');
      });
    });
  }

  // Campaign announcements
  function getAnnouncementOwnerId() {
    const user = state.currentUser;
    if (!user) return null;
    const managerId = getActiveManagerId();
    if (managerId === 'main') return null;
    if (['admin','regional_manager'].includes(user.role) && managerId !== 'main') return managerId;
    return null;
  }

  function ownerAnnouncement(managerId) {
    return state.campaignLinks.filter(row => row.managerId === managerId && row.isActive)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.id).localeCompare(String(a.id)))[0];
  }

  function renderCampaignLinksView() {
    const card = document.getElementById('dashboardCampaignCard');
    if (!card) return;
    const message = document.getElementById('clTopicTitleInput');
    const link = document.getElementById('clExternalLinkInput');
    const ownerId = getAnnouncementOwnerId();
    const allowsLink = Boolean(ownerId && ownerId !== 'main');
    const userId = state.currentUser?.id ?? null;
    if (campaignEditor.userId !== userId || campaignEditor.managerId !== ownerId) {
      Object.assign(campaignEditor, { userId, managerId: ownerId, dirty: false, busy: false });
    }

    card.classList.toggle('hidden', !ownerId);
    card.closest('.dashboard-control-grid').classList.toggle('has-announcement-editor', Boolean(ownerId));
    const linkField = document.getElementById('clExternalLinkField');
    linkField.hidden = !allowsLink;
    linkField.closest('.dashboard-campaign-fields').classList.toggle('has-announcement-link', allowsLink);
    if (!campaignEditor.dirty && !campaignEditor.busy) {
      const item = ownerId ? ownerAnnouncement(ownerId) : null;
      message.value = item?.topicTitle || '';
      link.value = allowsLink ? item?.externalLink || '' : '';
    }
    if (!allowsLink) link.value = '';
    const disabled = !ownerId || campaignEditor.busy;
    message.disabled = document.getElementById('clPrimaryBtn').disabled = disabled;
    link.disabled = !allowsLink || disabled;
  }

  function setOwnerAnnouncements(ownerId, rows) {
    state.campaignLinks = state.campaignLinks.filter(row => row.managerId !== ownerId)
      .concat(rows.filter(row => row.managerId === ownerId));
  }

  function queryOwnerAnnouncement(ownerId) {
    const columns = ownerId === 'main' ? 'id,manager_id,topic_title,is_active,created_at' : shared.CLOUD_TABLES.campaign_links.columns;
    return shared.cloudClient.from('campaign_links').select(columns)
      .eq('manager_id', ownerId).eq('is_active', true)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1);
  }

  async function loadCampaignLinks() {
    const ownerId = getAnnouncementOwnerId();
    if (!ownerId || !shared.cloudClient || !navigator.onLine) return;
    const generation = shared.authGeneration;
    const revision = shared.announcementRevision;
    try {
      await processSyncQueue();
      if (generation !== shared.authGeneration || ownerId !== getAnnouncementOwnerId()) return;
      const { data, error } = await queryOwnerAnnouncement(ownerId);
      if (error) throw error;
      if (generation !== shared.authGeneration || ownerId !== getAnnouncementOwnerId() ||
        revision !== shared.announcementRevision || campaignEditor.busy) return;
      setOwnerAnnouncements(ownerId, (data || []).map(row => fromCloudRow('campaign_links', row)));
      saveStateToIndexedDB();
      if (generation === shared.authGeneration) renderCampaignLinksView();
    } catch (error) {
      console.warn('Unable to load the owner announcement:', error);
    }
  }

  async function saveOwnerAnnouncement(event) {
    event.preventDefault();
    const ownerId = getAnnouncementOwnerId();
    if (!ownerId || campaignEditor.busy) return;
    const message = document.getElementById('clTopicTitleInput').value.replace(/\s+/g, ' ').trim();
    const linkInput = document.getElementById('clExternalLinkInput');
    const externalLink = ownerId === 'main' ? '' : linkInput.value.trim();
    if (externalLink) {
      try {
        const url = new URL(externalLink);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported link');
      } catch {
        showToast('يرجى إدخال رابط يبدأ بـ http:// أو https://', false);
        linkInput.focus();
        return;
      }
    }
    const previous = ownerAnnouncement(ownerId);
    if (!previous && !message && !externalLink) return;
    const entry = {
      id: previous?.id ?? 'link_' + window.crypto.randomUUID(),
      managerId: ownerId,
      topicTitle: message,
      description: '',
      externalLink,
      isActive: true,
      createdAt: previous?.createdAt || new Date().toISOString()
    };
    const generation = shared.authGeneration;
    const online = Boolean(shared.cloudClient && navigator.onLine);
    campaignEditor.busy = true;
    renderCampaignLinksView();
    try {
      if (online) {
        const { manager_id, id, created_at, ...fields } = toCloudRow('campaign_links', entry);
        const query = shared.cloudClient.from('campaign_links');
        const { data, error } = previous
          ? await query.update(fields).eq('id', id).eq('manager_id', ownerId).select('id').maybeSingle()
          : await query.insert([{ id, manager_id, created_at, ...fields }]).select('id').maybeSingle();
        if (error || !data) throw error || new Error('Announcement save was not confirmed');
      } else {
        await idbEnqueue('campaign_links', 'upsert', 'id', entry.id, entry);
      }
      if (generation !== shared.authGeneration || ownerId !== getAnnouncementOwnerId()) return;
      shared.announcementRevision += 1;
      setOwnerAnnouncements(ownerId, [entry]);
      campaignEditor.dirty = false;
      saveStateToIndexedDB();
      if (generation === shared.authGeneration) {
        showToast(online ? 'تم حفظ إعلان المواطنين' : 'حُفظ الإعلان محليًا بانتظار المزامنة');
      }
    } catch (error) {
      if (generation === shared.authGeneration) showToast('تعذر حفظ إعلان المواطنين', false);
      console.warn('Unable to save the owner announcement:', error);
    } finally {
      if (generation === shared.authGeneration) {
        campaignEditor.busy = false;
        renderCampaignLinksView();
      }
    }
  }

  function bindAnnouncementEvents() {
    const announcementForm = document.getElementById('campaignLinkForm');
    if (!announcementForm) return;
    announcementForm.addEventListener('submit', saveOwnerAnnouncement);
    announcementForm.addEventListener('input', () => { campaignEditor.dirty = true; });
  }

  // Activity and audit logs
  function getChronologicalAuditLogs() {
    return state.auditLogs.map(log => {
      const timestamp = toEnDigits(log.createdAt).trim();
      const date = formatIsoDate(timestamp);
      const time = /[T\s](\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)$/i.exec(timestamp)?.[1];
      const instant = date && time ? Date.parse(date + 'T' + time) : NaN;
      return { ...log, createdAt: Number.isFinite(instant) ? nowDateTimeEn(new Date(instant)) : date };
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  function renderAdminActionsReportView() {
    if (state.currentTab !== 'records' || state.recordsSection !== 'admin-actions') return;
    const container = document.getElementById('adminActionsListContainer');
    const noMsg = document.getElementById('noAdminActionsMsg');
    if (!container || !noMsg) return;
    const timeF = (document.getElementById('adminActionsTimeFilter') && document.getElementById('adminActionsTimeFilter').value) || 'today';
    const q = normAr((document.getElementById('adminActionsSearchInput') && document.getElementById('adminActionsSearchInput').value) || '');
    const todayStr = nowDateTimeEn().slice(0, 10);
    const list = getChronologicalAuditLogs().filter(l => {
      if (!['admin','regional_manager','مدير النظام'].includes(l.actorRole)) return false;
      if (timeF === 'today' && (!l.createdAt || !l.createdAt.startsWith(todayStr))) return false;
      if (q) {
        const m = normAr(l.actorName).includes(q) || normAr(l.summary).includes(q) || normAr(l.entityType).includes(q) || normAr(l.actionType).includes(q);
        if (!m) return false;
      }
      return true;
    });
    const { rows: pageList } = getListPage('adminActionsPaginationBar', list, renderAdminActionsReportView);
    if (!list.length) {
      container.innerHTML = '';
      noMsg.classList.remove('hidden');
      return;
    }
    noMsg.classList.add('hidden');
    container.innerHTML = pageList.map(l => `
      <article class="records-activity-entry bg-white rounded-2xl border border-slate-200 border-t-4 border-t-indigo-500 shadow-sm">
        <div class="records-activity-main">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2 py-0.5 rounded-full border border-indigo-300 text-indigo-800 text-xs">${escapeHtml(l.actionType)}</span>
            <span class="text-xs text-slate-600">${escapeHtml(l.entityType)}</span>
          </div>
          <p class="records-activity-summary">${escapeHtml(l.summary)}</p>
        </div>
        <div class="records-activity-meta text-xs text-slate-600">
          <time class="num-en records-activity-time">${escapeHtml(l.createdAt || '—')}</time>
          <span>المدير: ${escapeHtml(l.actorName || '—')}</span>
        </div>
      </article>`).join('');
  }

  function renderAuditLogView() {
    if (state.currentTab !== 'records' || state.recordsSection !== 'audit') return;
    const tbody = document.getElementById('auditTableBody');
    const noMsg = document.getElementById('noAuditMsg');
    const q = normAr(document.getElementById('auditSearchInput').value || '');
    const actFilter = document.getElementById('auditActionFilter').value;
    const list = getChronologicalAuditLogs().filter(l => {
      if (actFilter !== 'all' && l.actionType !== actFilter) return false;
      if (!q) return true;
      return normAr(l.actorName).includes(q) || normAr(l.summary).includes(q) || normAr(l.entityId).includes(q);
    });
    const { rows: pageList, startIndex: startIdx } = getListPage('auditPaginationBar', list, renderAuditLogView);
    if (!list.length) {
      tbody.innerHTML = '';
      noMsg.classList.remove('hidden');
      return;
    }
    noMsg.classList.add('hidden');
    tbody.innerHTML = pageList.map((l, idx) => {
      const summary = String(l.summary ?? '').trim();
      const preview = summary.length > 100 ? summary.slice(0, 99).trimEnd() + '…' : summary;
      const summaryHtml = summary.length > 100
        ? `<span class="audit-summary-preview">${escapeHtml(preview)}</span>
            <details class="audit-entry-details">
              <summary>عرض التفاصيل</summary>
              <p class="audit-summary-full">${escapeHtml(summary)}</p>
            </details>`
        : escapeHtml(summary || '—');
      return `
      <tr class="hover:bg-slate-50">
        <td class="text-center num-en text-slate-500">${startIdx + idx + 1}</td>
        <td class="num-en text-slate-600"><span class="block whitespace-nowrap">${escapeHtml(l.createdAt.slice(0, 10) || "—")}</span><span class="block text-xs text-slate-500">${escapeHtml(l.createdAt.slice(11))}</span></td>
        <td class="text-slate-900">${escapeHtml(l.actorName)}<span class="block text-xs text-slate-500">${escapeHtml(roleName(l.actorRole, l.managerId))}</span></td>
        <td><span class="px-2 py-0.5 rounded-full border border-slate-300 text-slate-700 text-[11px]">${escapeHtml(l.actionType)}</span></td>
        <td class="text-slate-700">${escapeHtml(l.entityType)}</td>
        <td class="audit-log-summary text-slate-700">${summaryHtml}</td>
      </tr>`;
    }).join('');
  }

  function bindAuditEvents() {
    bindLiveListSearch(['adminActionsSearchInput'], renderAdminActionsReportView);
    bindLiveListSearch(['auditSearchInput'], renderAuditLogView);
    document.getElementById('adminActionsTimeFilter').addEventListener('change', renderAdminActionsReportView);
    document.getElementById('adminActionsSearchBtn').addEventListener('click', renderAdminActionsReportView);
    document.getElementById('adminActionsSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderAdminActionsReportView(); } });
    document.getElementById('auditSearchBtn').addEventListener('click', renderAuditLogView);
    document.getElementById('auditSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderAuditLogView(); } });
    document.getElementById('auditActionFilter').addEventListener('change', renderAuditLogView);
    document.getElementById('printAdminActionsBtn').addEventListener('click', () => {
      const listEl = document.getElementById('adminActionsListContainer');
      if (!listEl || !listEl.children.length) { showToast('لا توجد حركات للطباعة!', false); return; }
      const html = buildPrintDocumentHtml(
        'حركات اليوم وتعديلات المديرين',
        `تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span>`,
        listEl.innerHTML,
        {
          landscape: false,
          fontSize: '11.5px',
          extraCss: '.rounded-2xl{border:1px solid #cbd5e1;border-radius:10px;padding:10px;margin-bottom:8px;page-break-inside:avoid;}.flex{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}'
        }
      );
      openPrintWindow(html, `حركات_اليوم_${todayISO()}.html`, showToast, { width: 950, openMsg: '' });
    });
    document.getElementById('printAuditBtn').addEventListener('click', () => {
      const tbody = document.getElementById('auditTableBody');
      if (!tbody || !tbody.children.length) { showToast('لا توجد حركات للطباعة!', false); return; }
      const printable = tbody.cloneNode(true);
      printable.querySelectorAll('.audit-entry-details').forEach(details => {
        details.parentElement.textContent = details.querySelector('.audit-summary-full').textContent;
      });
      const html = buildPrintDocumentHtml(
        'سجل الحركة',
        `إجمالي السجلات المعروضة: <span class="num-en">${toEnDigits(String(tbody.children.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span>`,
        `<table><thead><tr><th>#</th><th>التاريخ والوقت</th><th>المنفذ</th><th>نوع الحركة</th><th>القسم</th><th>التفاصيل</th></tr></thead><tbody>${printable.innerHTML}</tbody></table>`,
        { landscape: true, fontSize: '11px' }
      );
      openPrintWindow(html, `سجل_الرقابة_${todayISO()}.html`, showToast, { openMsg: '' });
    });
  }

  // Excel and CSV import and export
  const BENEFICIARY_HEADERS = [
    'رقم الهوية', 'الاسم الكامل', 'رقم الهاتف', 'تاريخ الميلاد',
    'الحالة الاجتماعية', 'أفراد الأسرة', 'المستوى التعليمي',
    'العنوان', 'الوضع الصحي', 'ملاحظات'
  ];

  function beneficiaryToRow(b) {
    return [
      toEnDigits(b.nationalId || ''), b.fullName || '', toEnDigits(b.phone || ''), toEnDigits(b.dob || ''),
      b.maritalStatus || '', (b.familyCount ? b.familyCount : '-'), b.education || '',
      b.address || '', b.healthStatus || '', b.notes || ''
    ];
  }

  function openExportConfirmModal(title, msg, onConfirm) {
    if (state.role !== 'admin') return;
    mountModal('confirmExportModal');
    document.getElementById('confirmExportTitle').textContent = title || 'تأكيد تصدير البيانات';
    document.getElementById('confirmExportMsg').textContent = toEnDigits(msg || 'هل تريد تأكيد تصدير البيانات؟');
    state.pendingExportAction = onConfirm;
    openModal('confirmExportModal');
  }

  function downloadCsv(headers, rows, filename) {
    const csvCell = (val) => `"${toEnDigits(val ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.map(csvCell).join(','), ...rows.map(r => r.map(csvCell).join(','))];
    triggerDownload(new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), filename.endsWith('.csv') ? filename : `${filename}.csv`);
  }

  async function downloadNativeExcel(headers, rows, filename, sheetName = 'البيانات') {
    const cleanName = filename.replace(/\.(xlsx|xls)$/i, '');
    try {
      await ensureXlsxLoaded();
    } catch {
      /* Fallback cleanly to CSV when offline without cached XLSX */
    }
    if (typeof window.XLSX !== 'undefined') {
      const aoa = [headers, ...rows.map(r => r.map(v => toEnDigits(v ?? '')))];
      const ws = window.XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = headers.map((h, i) => ({ wch: Math.min(40, Math.max(String(h).length + 4, ...rows.map(r => String(r[i] ?? '').length + 2), 12)) }));
      const wb = window.XLSX.utils.book_new();
      wb.Workbook = { Views: [{ RTL: true }] };
      window.XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
      window.XLSX.writeFile(wb, `${cleanName}.xlsx`);
    } else {
      downloadCsv(headers, rows, cleanName);
    }
  }

  function bindDataExchangeEvents() {
    registerModalBinder('confirmExportModal', () => {
      document.getElementById('confirmExportExecuteBtn')?.addEventListener('click', () => {
        const fn = state.pendingExportAction;
        closeModal('confirmExportModal');
        if (typeof fn === 'function') fn();
      });
    });

    document.getElementById('needyExportExcelBtn').addEventListener('click', () => {
      const benById = new Map(state.beneficiaries.filter(b => b.beneficiaryStatus === 'active').map(b => [selfRegPickerKey(b), b]));
      const activeCases = state.needyFamilies.filter(n => benById.has(selfRegPickerKey(n)));
      if (!activeCases.length) { showToast('لا توجد أسر في القائمة!', false); return; }
      openExportConfirmModal('تأكيد تصدير الحالات', `سيتم تصدير كشف الحالات (${activeCases.length} أسرة) بصيغة Excel (.xlsx). هل تود المتابعة؟`, async () => {
        const headers = [...BENEFICIARY_HEADERS, 'درجة الصعوبة'];
        const rows = activeCases.map(n => {
          const b = benById.get(selfRegPickerKey(n));
          return b ? [...beneficiaryToRow(b), n.difficultyLevel] : [n.nationalId, '', '', '', '', '', '', '', '', '', n.difficultyLevel];
        });
        await downloadNativeExcel(headers, rows, `الحالات_${todayISO()}`, 'الحالات');
        showToast('تم تصدير كشف الحالات (.xlsx)');
      });
    });
    document.getElementById('exportAidListBtn').addEventListener('click', () => {
      const list = getFilteredAidBatches();
      if (!list.length) { showToast('لا توجد بيانات مساعدات لتصديرها!', false); return; }
      openExportConfirmModal('تأكيد تصدير المساعدات', `سيتم تصدير كشف المساعدات المعروض (${list.length} سجل) بصيغة Excel (.xlsx). هل تود المتابعة؟`, async () => {
        const headers = ['التاريخ', 'تفاصيل المساعدة', 'المسلم / الجهة', 'النوع', 'القيمة / الكمية', 'عدد المستفيدين', 'ملاحظات'];
        const rows = list.map(b => [toEnDigits(b.date || ''), b.description || '', b.staff || '', b.type || '', toEnDigits(b.amount || ''), toEnDigits(String(b.recipientIds.size)), b.notes || '']);
        await downloadNativeExcel(headers, rows, `كشف_المساعدات_${todayISO()}`, 'سجل المساعدات');
        showToast('تم تصدير كشف المساعدات (.xlsx)');
      });
    });
    document.getElementById('exportDonorsBtn').addEventListener('click', () => {
      const list = getFilteredDonors();
      if (!list.length) { showToast('لا توجد بيانات مانحين لتصديرها!', false); return; }
      openExportConfirmModal('تأكيد تصدير المانحين', `سيتم تصدير كشف المانحين (${list.length} مانح) بصيغة Excel (.xlsx). هل تود المتابعة؟`, async () => {
        const headers = ['الاسم / الجهة المانحة', 'النوع', 'رقم الهاتف', 'عدد المساهمات', 'العنوان', 'ملاحظات'];
        const countsMap = getDonorActivityCountsMap ? getDonorActivityCountsMap() : null;
        const rows = list.map(d => [d.name, d.type, toEnDigits(d.phone || ''), toEnDigits(String(countsMap ? (countsMap.get(d.id) || 0) : getDonorActivityCount(d.id))), d.address, d.notes]);
        await downloadNativeExcel(headers, rows, `كشف_المانحين_${todayISO()}`, 'المانحين');
        showToast('تم تصدير كشف المانحين (.xlsx)');
      });
    });
    document.getElementById('exportWorkshopsListBtn').addEventListener('click', () => {
      const list = getFilteredWorkshops();
      if (!list.length) { showToast('لا توجد بيانات تدريب لتصديرها!', false); return; }
      openExportConfirmModal('تأكيد تصدير التدريب', `سيتم تصدير كشف التدريب المعروض (${list.length} تدريب) بصيغة Excel (.xlsx). هل تود المتابعة؟`, async () => {
        const headers = ['التاريخ', 'اسم التدريب / النشاط', 'المدرب / الجهة', 'المكان', 'عدد الحضور'];
        const rows = list.map(w => {
          const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : (w.attendeeCount || 0);
          return [toEnDigits(w.date || ''), w.title || '', w.trainer || '', w.location || 'قاعة الجمعية', toEnDigits(String(count))];
        });
        await downloadNativeExcel(headers, rows, `كشف_التدريب_${todayISO()}`, 'التدريب');
        showToast('تم تصدير كشف التدريب (.xlsx)');
      });
    });
  }

  // Backup, restore and cleanup
  function omitBackupCredentials(key, value) {
    return /^(?:password|password_?hash|usesDefaultPassword|localOnly)$/i.test(key) ? undefined : value;
  }

  function parseBackup(text) {
    const template = document.createElement('template');
    return JSON.parse(text, (key, value) => {
      if (['__proto__', 'constructor', 'prototype', 'isNewlyAdded', 'pendingDbUpdate', 'reviewedDbVersions', 'registrationPending'].includes(key)) return undefined;
      value = omitBackupCredentials(key, value);
      if (typeof value !== 'string' || !value.includes('<')) return value;
      template.innerHTML = value;
      template.content.querySelectorAll('script, style, template, noscript, iframe, object, embed, svg, math')
        .forEach(node => node.remove());
      return template.content.textContent;
    });
  }

  function exportBackup() {
    if (!state.currentUser || state.role !== 'admin') return;
    const backup = {
      fileType: 'tamkeen_full_backup', exportedAt: new Date().toISOString(), version: '5.0',
      beneficiaries: state.beneficiaries, aidRecords: state.aidRecords, workshops: state.workshops,
      aidTemplates: state.aidTemplates, trainers: state.trainers, needyFamilies: state.needyFamilies,
      donors: state.donors, customLookups: state.customLookups, pendingRequests: state.pendingRequests,
      auditLogs: state.auditLogs, usersList: state.usersList
    };
    if (!isSuperAdmin()) {
      backup.managerId = getActiveManagerId();
      for (const key of Object.keys(backup)) {
        if (Array.isArray(backup[key])) backup[key] = backup[key].filter(row => row.managerId === backup.managerId);
      }
    }
    triggerDownload(new Blob([JSON.stringify(backup, omitBackupCredentials, 2)], { type: 'application/json;charset=utf-8' }), `النسخة_الاحتياطية_الأساسية_${todayISO()}.json`);
    showToast('تم تنزيل النسخة الاحتياطية الأساسية بنجاح');
  }

  function importBackup(e) {
    const file = e.target.files[0]; if (!file) return;
    if (!state.currentUser || state.role !== 'admin') return;
    const generation = shared.authGeneration;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        if (generation !== shared.authGeneration) return;
        const imported = parseBackup(evt.target.result);
        if (!Array.isArray(imported?.beneficiaries)) { showToast('تنسيق ملف النسخة الاحتياطية غير صالح', false); return; }
        if (!isSuperAdmin()) {
          const owner = getActiveManagerId();
          const otherRegion = Object.values(imported).some(rows => Array.isArray(rows) &&
            rows.some(row => !row || (row.managerId || row.manager_id || imported.managerId) !== owner));
          if (otherRegion || (imported.managerId && imported.managerId !== owner)) {
            showToast('يمكن استعادة نسخة تخص منطقتك فقط', false);
            return;
          }
        }
        const removesLookupItems = Object.keys(DEFAULT_LOOKUPS).some(key => {
          const incoming = imported.customLookups?.[key];
          const current = state.customLookups[key];
          return Array.isArray(incoming) && Array.isArray(current) && current.some(item => !incoming.includes(item));
        });
        const merge = async () => {
          if (generation !== shared.authGeneration || state.role !== 'admin') return;
          try {
            const candidates = imported.beneficiaries.filter(item => item && /^\d{5,18}$/.test(toEnDigits(item.nationalId).trim()))
              .map(item => ({
                ...item,
                nationalId: toEnDigits(item.nationalId).trim(),
                managerId: isSuperAdmin() ? item.managerId || 'main' : getActiveManagerId()
              }));
            const { accepted, conflict } = await filterRegistrantImport(candidates);
            if (generation !== shared.authGeneration) return;
            let added = 0, updated = 0;
            const benMap = new Map(state.beneficiaries.map(b => [selfRegPickerKey(b), b]));
            accepted.forEach(item => {
              const key = selfRegPickerKey(item);
              item.familyCount = readFamilyCount(item);
              if (benMap.has(key)) { Object.assign(benMap.get(key), item); updated++; }
              else {
                item.beneficiaryStatus ||= 'active';
                item.isNewlyAdded = true;
                item.registrationPending = true;
                item.createdAt ||= nowDateTimeEn();
                state.beneficiaries.push(item);
                benMap.set(key, item);
                void syncRecordToCloud('beneficiaries', item, 'national_id');
                added++;
              }
            });
            const mergeById = (targetKey, sourceArr, pkField = 'id') => {
              if (!Array.isArray(sourceArr)) return;
              const seen = new Set(state[targetKey].map(item => item[pkField]));
              for (const item of sourceArr) {
                if (item[pkField] && !seen.has(item[pkField])) {
                  state[targetKey].push(isSuperAdmin() ? item : { ...item, managerId: getActiveManagerId() });
                  seen.add(item[pkField]);
                }
              }
            };
            mergeById('aidRecords', imported.aidRecords);
            mergeById('workshops', imported.workshops);
            mergeById('aidTemplates', imported.aidTemplates);
            mergeById('trainers', imported.trainers);
            mergeById('needyFamilies', imported.needyFamilies, 'nationalId');
            mergeById('donors', imported.donors);
            mergeById('pendingRequests', imported.pendingRequests);
            if (isSuperAdmin()) mergeById('auditLogs', imported.auditLogs);
            if (imported.customLookups && typeof imported.customLookups === 'object') {
              Object.keys(DEFAULT_LOOKUPS).forEach(k => { if (Array.isArray(imported.customLookups[k])) state.customLookups[k] = imported.customLookups[k]; });
              if (typeof imported.customLookups.welcomeMessage === 'string') state.customLookups.welcomeMessage = imported.customLookups.welcomeMessage;
              syncAllDynamicDropdowns();
            }
            persistAll(); refreshAllViews();
            if (conflict) showToast(registrationConflictMessage(conflict), false);
            else showToast(`تم الدمج بنجاح: إضافة ${added} وتحديث ${updated} مستفيد.`);
          } catch {
            showToast('حدث خطأ أثناء دمج النسخة الاحتياطية', false);
          }
        };
        if (removesLookupItems) {
          openConfirmModal('تحذير: تأكيد الحذف', 'ستحلّ القوائم المستوردة محل بعض القوائم الحالية وقد تُحذف منها بنود. هل تريد المتابعة؟', merge);
        } else merge();
      } catch {
        showToast('حدث خطأ أثناء قراءة الملف', false);
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  }

  async function clearLocalCacheAndReload({ preserveAccount = true } = {}) {
    clearTimeout(shared.stateSaveTimer);
    shared.stateSavePending = shared.queueChangesOnSave = false;
    await shared.stateSaveRunning;
    const db = await openOfflineDB();
    const currentAccount = preserveAccount ? state.currentUser : null;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['app_data', 'sync_queue'], 'readwrite');
      const appData = tx.objectStore('app_data');
      appData.clear();
      tx.objectStore('sync_queue').clear();
      if (currentAccount) appData.put({ key: 'usersList', value: [currentAccount] });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('تعذر مسح الكاش المحلي'));
      tx.onabort = () => reject(tx.error || new Error('أُلغيت عملية مسح الكاش المحلي'));
    });
    Object.keys(localStorage).filter(key => key.startsWith(LS_PREFIX)).forEach(key => localStorage.removeItem(key));
    window.location.reload();
  }

  function bindBackupEvents() {
    document.getElementById('exportBackupBtn')?.addEventListener('click', () => {
      openExportConfirmModal('تأكيد تصدير النسخة الاحتياطية', `سيتم تصدير نسخة احتياطية كاملة بصيغة JSON تشمل (${state.beneficiaries.length} مستفيد، ${state.aidRecords.length} مساعدة، ${state.workshops.length} تدريب). هل تود المتابعة؟`, exportBackup);
    });
    document.getElementById('importBackupBtn')?.addEventListener('click', () => document.getElementById('importJsonFile')?.click());
    document.getElementById('importJsonFile')?.addEventListener('change', importBackup);

    const backupTitleTrigger = document.getElementById('backupTitleSecretTrigger');
    let backupTitleClickCount = 0;
    let backupTitleClickTimer = null;
    backupTitleTrigger?.addEventListener('click', () => {
      if (!isSuperAdmin()) return;
      backupTitleClickCount += 1;
      if (backupTitleClickTimer) clearTimeout(backupTitleClickTimer);
      backupTitleClickTimer = setTimeout(() => { backupTitleClickCount = 0; }, 1800);
      if (backupTitleClickCount >= 5) {
        backupTitleClickCount = 0;
        clearTimeout(backupTitleClickTimer);
        mountModal('clearDatabaseWarning');
        openModal('clearDatabaseWarning');
        document.getElementById('cancelClearDatabaseBtn')?.focus();
      }
    });

    registerModalBinder('clearDatabaseWarning', (modalEl) => {
      const closeClearDatabaseWarning = () => closeModal('clearDatabaseWarning');
      document.getElementById('cancelClearDatabaseBtn')?.addEventListener('click', closeClearDatabaseWarning);
      modalEl.addEventListener('click', event => { if (event.target === modalEl) closeClearDatabaseWarning(); });
      document.getElementById('clearLocalCacheBtn')?.addEventListener('click', event => {
        const button = event.currentTarget;
        if (!isSuperAdmin()) { showToast('هذا الإجراء متاح لمدير النظام فقط', false); return; }
        openConfirmModal('تحذير: تأكيد الحذف', 'سيتم حذف البيانات المحلية وأي تغييرات لم تُزامن بعد من هذا المتصفح. هل تريد المتابعة؟', async () => {
          button.disabled = true; button.textContent = 'جارٍ مسح الكاش المحلي...';
          try { await clearLocalCacheAndReload(); }
          catch { button.disabled = false; button.textContent = 'مسح الكاش المحلي فقط'; showToast('تعذر مسح الكاش المحلي', false); }
        });
      });
      document.getElementById('clearCloudDatabaseBtn')?.addEventListener('click', event => {
        const button = event.currentTarget;
        if (!isSuperAdmin()) { showToast('هذا الإجراء متاح لمدير النظام فقط', false); return; }
        if (!navigator.onLine || !shared.cloudClient) { showToast('يتطلب حذف قاعدة السحابة اتصالاً بالإنترنت', false); return; }
        openConfirmModal('تحذير: تأكيد الحذف', 'سيتم تنزيل نسخة احتياطية ثم حذف بيانات السحابة والبرنامج، مع الاحتفاظ بالحسابين الأساسيين. هل تريد المتابعة؟', async () => {
          button.disabled = true; button.textContent = 'جارٍ تجهيز النسخة الاحتياطية...';
          try {
            const synced = await syncFromCloud();
            if (!synced) throw new Error('تعذرت مزامنة البيانات قبل النسخ الاحتياطي');
            exportBackup();
            button.textContent = 'تم تنزيل النسخة؛ جارٍ حذف البيانات السحابية...';
            for (const table of shared.SUPABASE_TABLES.filter(name => name !== 'app_users')) {
              const pk = shared.CLOUD_TABLES[table].pk;
              const result = await shared.cloudClient.from(table).delete().not(pk, 'is', null);
              if (result.error) throw result.error;
            }
            let users = await shared.cloudClient.from('app_users').select('id,username');
            if (users.error) throw users.error;
            let preserveAccount = true;
            for (const user of (users.data || [])) {
              const isDefault = user.id === state.currentUser.id || user.username === 'admin' || user.username === 'employee' || user.id === 'USR-ADMIN-1' || user.id === 'USR-EMP-1';
              if (!isDefault) {
                const removed = await shared.cloudClient.rpc('tamkeen_account', {p_id: user.id, p_data: null});
                if (removed.error) throw removed.error;
                if (user.id === state.currentUser?.id) preserveAccount = false;
              }
            }
            await clearLocalCacheAndReload({ preserveAccount });
          } catch (error) {
            console.error('Cloud database cleanup failed:', error);
            button.disabled = false;
            button.innerHTML = '<span class="block text-sm">نسخة احتياطية ثم حذف بيانات السحابة والبرنامج</span><span class="block text-[11px] text-rose-800 mt-1">يتطلب اتصالاً بالإنترنت وصلاحية المدير. سيُنزل نسخة كاملة أولاً، ثم تُحذف بيانات الجداول ويُحتفظ بحساب admin وemployee الأساسيين.</span>';
            showToast('تعذر إكمال حذف قاعدة السحابة؛ تحقق من صلاحيات Supabase واتصال الإنترنت', false);
          }
        });
      });
    });
  }

  function bindAdminEvents() {
    bindUserEvents();
    bindAnnouncementEvents();
    bindAuditEvents();
    bindDataExchangeEvents();
    bindBackupEvents();
  }

  return {
    bindAdminEvents, handleUserAction, getAnnouncementOwnerId, ownerAnnouncement, loadCampaignLinks, queryOwnerAnnouncement,
    renderAdminActionsReportView, renderAuditLogView, renderCampaignLinksView, renderUsersView,
    adminData: { BENEFICIARY_HEADERS, beneficiaryToRow, downloadCsv, downloadNativeExcel, openExportConfirmModal, triggerDownload },
    setOwnerAnnouncements, triggerDownload,
  };
};
