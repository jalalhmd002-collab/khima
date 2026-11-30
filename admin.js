// Manager administration
window.__tamkeenModules = window.__tamkeenModules || {};
window.__tamkeenModules.admin = function createTamkeenAdmin(shared) {
      'use strict';

      const {
        state, CLOUD_TABLES, DEFAULT_LOOKUPS, LS_PREFIX, SUPABASE_TABLES, bindLiveListSearch, campaignEditor,
        closeModal, escapeHtml, filterRegistrantImport, formatIsoDate, fromCloudRow, getActiveManagerId,
        getDonorActivityCount, getFilteredAidBatches, getFilteredDonors, getFilteredWorkshops, getListPage,
        hashPassword, idbEnqueue, isSuperAdmin, normAr, nowDateTimeEn, openConfirmModal, openModal, openOfflineDB,
        persistAll, processSyncQueue, readFamilyCount, recordAuditLog, refreshAllViews,
        registrationConflictMessage, renderThreeDotsBtn, saveStateToIndexedDB, selfRegPickerKey, showToast,
        syncAllDynamicDropdowns, syncCreatorFilterDropdown, syncFromCloud, syncRecordToCloud, toCloudRow,
        toEnDigits, todayISO, updateRoleUI,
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
        return managerId === 'main' ? 100 : 5;
      }

      function getWorkspaceEmployeesCount(mgrId = getActiveManagerId()) {
        return state.usersList.filter(u => u.role === 'employee' && (u.managerId || 'main') === mgrId).length;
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
            const regMgrCount = state.usersList.filter(u => u.role === 'regional_manager').length;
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
          : state.usersList.filter(u => (u.managerId || 'main') === activeMgrId && u.role !== 'admin');
        const { rows: pageList, startIndex: startIdx } = getListPage('usersPaginationBar', visibleUsers, renderUsersView);
        tbody.innerHTML = pageList.map((u, idx) => {
          const isSelf = state.currentUser && state.currentUser.id === u.id;
          const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
          const uMgrId = u.managerId || 'main';
          const ws = getManagerWorkspace(uMgrId);
          const regionLabel = u.regionName || (ws && ws.regionName) || (uMgrId === 'main' ? 'الإدارة العامة' : uMgrId);
          const roleLabel = u.role === 'admin' ? 'مشرف عام' : (u.role === 'regional_manager' ? 'مدير منطقة' : 'موظف');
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

      function handleUserAction(action, id) {
        if (action === 'chg-user-pwd') {
          const u = state.usersList.find(x => x.id === id);
          if (!u) return;
          const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
          document.getElementById('chgPwdUserId').value = u.id;
          document.getElementById('editUserFullName').value = u.fullName || '';
          document.getElementById('editUserUsername').value = u.username || '';
          const roleSel = document.getElementById('editUserRole');
          const superAdm = isSuperAdmin();
          const empOpt = roleSel.querySelector('option[value="employee"]');
          if (empOpt) {
            empOpt.hidden = superAdm;
            empOpt.classList.toggle('hidden', superAdm);
          }
          roleSel.value = (superAdm && u.role === 'employee') ? 'regional_manager' : (u.role || 'employee');
          roleSel.disabled = isMainAdmin || !superAdm;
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
          requestAnimationFrame(() => { pwdNewEl.value = ''; pwdConfEl.value = ''; });
          setTimeout(() => { pwdNewEl.value = ''; pwdConfEl.value = ''; }, 60);
        } else if (action === 'delete-user') {
          if (state.role !== 'admin') return;
          const u = state.usersList.find(x => x.id === id);
          if (!u) return;
          const isSelf = state.currentUser && state.currentUser.id === u.id;
          const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
          if (isSelf || isMainAdmin) { showToast('لا يمكن حذف حساب المدير الرئيسي أو الحساب الحالي', false); return; }
          if (u.duplicateGroup) { showToast('أزل مجموعة منع التكرار من الحساب قبل حذفه', false); return; }
          openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف حساب "${u.fullName}" (${u.username}) نهائياً؟`, () => {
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
          u.isActive = !u.isActive;
          syncRecordToCloud('app_users', u, 'id');
          recordAuditLog('إدارة مستخدم', 'المستخدمين', u.id, `${u.isActive ? 'تفعيل' : 'إيقاف'} حساب المستخدم: ${u.fullName}`);
          persistAll();
          renderUsersView();
          showToast(u.isActive ? 'تم تفعيل الحساب' : 'تم إيقاف الحساب');
        }
      }

      function bindUserEvents() {
        function syncAddUserRoleFields() {
          const roleVal = document.getElementById('newUserRole')?.value || 'employee';
          const superAdm = isSuperAdmin();
          const mgrFields = document.getElementById('newUserManagerFields');
          const assignWrap = document.getElementById('newUserAssignMgrWrap');
          const assignSel = document.getElementById('newUserAssignManagerId');
          if (mgrFields) mgrFields.classList.toggle('hidden', !(superAdm && roleVal === 'regional_manager'));
          document.getElementById('newUserGroupConfirmation').classList.toggle('hidden',
            !(superAdm && roleVal === 'regional_manager' && document.getElementById('newUserDuplicateGroup').value.trim()));
          if (assignWrap && assignSel) {
            const showAssign = superAdm && roleVal === 'employee';
            assignWrap.classList.toggle('hidden', !showAssign);
            if (showAssign) {
              const mgrs = state.managerWorkspaces.length ? state.managerWorkspaces : [{ managerId: 'main', regionName: 'الإدارة العامة' }];
              assignSel.innerHTML = mgrs.map(w => `<option value="${escapeHtml(w.managerId)}">${escapeHtml(w.regionName || w.managerId)} (${escapeHtml(w.managerId)})</option>`).join('');
            }
          }
        }
        ['newUserMaxStaff', 'editUserMaxStaff'].forEach(id => {
          document.getElementById(id)?.addEventListener('input', (e) => {
            const clean = toEnDigits(e.target.value).replace(/[^\d]/g, '');
            if (e.target.value !== clean) e.target.value = clean;
          });
        });
        document.getElementById('newUserRole')?.addEventListener('change', syncAddUserRoleFields);
        document.getElementById('newUserDuplicateGroup').addEventListener('input', syncAddUserRoleFields);
        const syncEditGroupConfirmation = () => {
          const input = document.getElementById('editUserDuplicateGroup');
          const group = document.getElementById('editUserRole').value === 'regional_manager' ? input.value.trim() : '';
          document.getElementById('editUserGroupConfirmation').classList.toggle('hidden',
            !isSuperAdmin() || group === (input.dataset.original || ''));
        };
        document.getElementById('editUserDuplicateGroup').addEventListener('input', syncEditGroupConfirmation);
        document.getElementById('editUserRole')?.addEventListener('change', (e) => {
          document.getElementById('editUserManagerFields')?.classList.toggle('hidden', !(isSuperAdmin() && e.target.value === 'regional_manager'));
          syncEditGroupConfirmation();
        });
        document.getElementById('openAddUserModalBtn').addEventListener('click', () => {
          const activeMgrId = getActiveManagerId();
          if (!isSuperAdmin()) {
            const empCount = getWorkspaceEmployeesCount(activeMgrId);
            const maxStaff = getManagerMaxStaff(activeMgrId);
            if (empCount >= maxStaff) {
              showToast(`تم الوصول للحد الأقصى للموظفين (${toEnDigits(String(maxStaff))})`, false);
              return;
            }
          }
          document.getElementById('addUserForm').reset();
          const roleSel = document.getElementById('newUserRole');
          if (roleSel) {
            const superAdm = isSuperAdmin();
            const empOpt = roleSel.querySelector('option[value="employee"]');
            if (empOpt) {
              empOpt.hidden = superAdm;
              empOpt.classList.toggle('hidden', superAdm);
            }
            roleSel.value = superAdm ? 'regional_manager' : 'employee';
            roleSel.disabled = !superAdm;
          }
          syncAddUserRoleFields();
          openModal('addUserModal');
        });
        document.getElementById('addUserForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          if (state.role !== 'admin') return;
          const superAdm = isSuperAdmin();
          const activeMgrId = getActiveManagerId();
          const fullName = document.getElementById('newUserFullName').value.trim();
          const username = document.getElementById('newUserUsername').value.trim();
          const password = document.getElementById('newUserPassword').value;
          const role = superAdm ? document.getElementById('newUserRole').value : 'employee';
          if (state.usersList.some(u => u.username.toLowerCase() === username.toLowerCase())) {
            showToast('اسم المستخدم مسجل مسبقاً!', false);
            return;
          }
          let managerId = activeMgrId;
          let regionName = (state.currentUser && state.currentUser.regionName) || '';
          let maxStaff = null;
          let campaignTitle = '';
          if (role === 'regional_manager') {
            if (!superAdm) { showToast('صلاحية إنشاء مدير منطقة متاحة للمشرف العام فقط', false); return; }
            regionName = document.getElementById('newUserRegionName').value.trim();
            maxStaff = parseInt(toEnDigits(document.getElementById('newUserMaxStaff').value).replace(/[^\d]/g, ''), 10) || 5;
            if (!regionName) {
              showToast('يرجى إدخال اسم المنطقة / الفرع', false);
              return;
            }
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
          const passwordHash = await hashPassword(password);
          const newUser = {
            id: 'USR-' + Date.now(),
            username,
            passwordHash,
            fullName,
            role,
            managerId,
            regionName,
            maxStaff,
            campaignTitle,
            isActive: true,
            createdAt: nowDateTimeEn()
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
          await syncRecordToCloud('app_users', newUser, 'id');
          const roleAr = role === 'admin' ? 'مشرف عام' : (role === 'regional_manager' ? 'مدير منطقة' : 'موظف');
          recordAuditLog('إدارة مستخدم', 'المستخدمين', newUser.id, `إضافة حساب ${roleAr}: ${fullName} (${username}) [${managerId}]`);
          persistAll();
          closeModal('addUserModal');
          renderUsersView();
          syncCreatorFilterDropdown();
          showToast('تم إنشاء حساب المستخدم بنجاح');
        });
        document.getElementById('changePasswordForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          if (state.role !== 'admin') return;
          const errEl = document.getElementById('editUserErrorMsg');
          errEl.classList.add('hidden');
          const uid = document.getElementById('chgPwdUserId').value;
          const fullName = document.getElementById('editUserFullName').value.trim();
          const username = document.getElementById('editUserUsername').value.trim();
          const role = document.getElementById('editUserRole').value;
          const newPwd = document.getElementById('chgPwdNewInput').value;
          const confirmPwd = document.getElementById('chgPwdConfirmInput').value;
          const account = state.usersList.find(x => x.id === uid);
          if (!account) return;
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
            if (newPwd.length < 4) {
              errEl.textContent = 'يجب أن لا تقل كلمة المرور الجديدة عن 4 أحرف.';
              errEl.classList.remove('hidden');
              return;
            }
            if (newPwd !== confirmPwd) {
              errEl.textContent = 'كلمة المرور الجديدة وحقل التأكيد غير متطابقين.';
              errEl.classList.remove('hidden');
              return;
            }
            u.passwordHash = await hashPassword(newPwd);
          }

          const isMainAdmin = u.username === 'admin' || u.id === 'USR-ADMIN-1';
          const prevRole = u.role;
          const group = isSuperAdmin() && role === 'regional_manager' ? document.getElementById('editUserDuplicateGroup').value.trim() : '';
          u.fullName = fullName;
          u.username = username;
          if (!isMainAdmin && isSuperAdmin()) u.role = role;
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

          await syncRecordToCloud('app_users', u, 'id');
          recordAuditLog('إدارة مستخدم', 'المستخدمين', u.id, `تعديل بيانات الحساب: ${u.fullName} (${u.username}) - الصلاحية: ${u.role === 'admin' ? 'مدير النظام' : 'موظف'}${newPwd ? ' (مع تحديث كلمة المرور)' : ''}`);
          persistAll();
          renderUsersView();
          syncCreatorFilterDropdown();
          closeModal('changePasswordModal');
          showToast('تم تحديث بيانات الحساب بنجاح');
        });
      }

      // Campaign announcements
      function getAnnouncementOwnerId() {
        const user = state.currentUser;
        if (!user) return null;
        const managerId = getActiveManagerId();
        if (user.role === 'admin' && managerId === 'main') return managerId;
        if (user.role === 'regional_manager' && managerId !== 'main') return managerId;
        return null;
      }

      function ownerAnnouncement(managerId) {
        return state.campaignLinks.filter(row => row.managerId === managerId && row.isActive)
          .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.id).localeCompare(String(a.id)))[0];
      }

      function renderCampaignLinksView() {
        const card = document.getElementById('dashboardCampaignCard');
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
        const columns = ownerId === 'main' ? 'id,manager_id,topic_title,is_active,created_at' : CLOUD_TABLES.campaign_links.columns;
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
          if (l.actorRole !== 'مدير النظام') return false;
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
            <td class="text-slate-900">${escapeHtml(l.actorName)}<span class="block text-xs text-slate-500">${escapeHtml(l.actorRole)}</span></td>
            <td><span class="px-2 py-0.5 rounded-full border border-slate-300 text-slate-700 text-[11px]">${escapeHtml(l.actionType)}</span></td>
            <td class="text-slate-700">${escapeHtml(l.entityType)}</td>
            <td class="audit-log-summary text-slate-700">${summaryHtml}</td>
          </tr>`;
        }).join('');
      }

      function bindAuditEvents() {
        bindLiveListSearch(['adminActionsSearchInput'], renderAdminActionsReportView);
        bindLiveListSearch(['auditSearchInput'], renderAuditLogView);
        document.getElementById('adminActionsTimeFilter').addEventListener('change', () => { renderAdminActionsReportView(); });
        document.getElementById('adminActionsSearchBtn').addEventListener('click', () => { renderAdminActionsReportView(); });
        document.getElementById('adminActionsSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderAdminActionsReportView(); } });
        document.getElementById('auditSearchBtn').addEventListener('click', () => { renderAuditLogView(); });
        document.getElementById('auditSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderAuditLogView(); } });
        document.getElementById('auditActionFilter').addEventListener('change', () => { renderAuditLogView(); });
        document.getElementById('printAdminActionsBtn').addEventListener('click', () => {
          const listEl = document.getElementById('adminActionsListContainer');
          if (!listEl || !listEl.children.length) { showToast('لا توجد حركات للطباعة!', false); return; }
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>حركات اليوم وتعديلات المديرين</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 portrait;margin:12mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:12px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:14px;}.rounded-2xl{border:1px solid #cbd5e1;border-radius:10px;padding:10px;margin-bottom:8px;page-break-inside:avoid;}.flex{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}.text-xs{font-size:11.5px;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}</style></head><body><h1>منصة التمكين المجتمعي - حركات اليوم وتعديلات المديرين</h1><p class="meta">تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p>${listEl.innerHTML}<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=950,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); }
          else { triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `حركات_اليوم_${todayISO()}.html`); showToast('تم تنزيل نسخة جاهزة للطباعة'); }
        });
        document.getElementById('printAuditBtn').addEventListener('click', () => {
          const tbody = document.getElementById('auditTableBody');
          if (!tbody || !tbody.children.length) { showToast('لا توجد حركات للطباعة!', false); return; }
          const printable = tbody.cloneNode(true);
          printable.querySelectorAll('.audit-entry-details').forEach(details => {
            details.parentElement.textContent = details.querySelector('.audit-summary-full').textContent;
          });
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>سجل الحركة</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}html,body{width:100%;margin:0;padding:0;color:#1e293b;direction:rtl;background:#fff;font-size:11px;}h1{text-align:center;font-size:16px;margin:0 0 4px;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:6px;margin:0 0 10px;}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:11px;}thead{display:table-header-group;}tr{page-break-inside:avoid;break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:5px 6px;line-height:1.3;text-align:right;vertical-align:middle;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;min-width:0!important;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;color:#0f172a;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - سجل الحركة</h1><p class="meta">إجمالي السجلات المعروضة: <span class="num-en">${toEnDigits(String(tbody.children.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><table><thead><tr><th>#</th><th>التاريخ والوقت</th><th>المنفذ</th><th>نوع الحركة</th><th>القسم</th><th>التفاصيل</th></tr></thead><tbody>${printable.innerHTML}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1050,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); }
          else { triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `سجل_الرقابة_${todayISO()}.html`); showToast('تم تحميل ملف الطباعة لفتحه وطباعته'); }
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
        document.getElementById('confirmExportTitle').textContent = title || 'تأكيد تصدير البيانات';
        document.getElementById('confirmExportMsg').textContent = toEnDigits(msg || 'هل تريد تأكيد تصدير البيانات؟');
        state.pendingExportAction = onConfirm;
        openModal('confirmExportModal');
      }

      function triggerDownload(blob, filename) {
        const url = URL.createObjectURL(blob), link = document.createElement('a');
        link.href = url; link.download = filename; document.body.appendChild(link); link.click(); document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      function downloadCsv(headers, rows, filename) {
        const csvCell = (val) => `"${toEnDigits(val ?? '').replace(/"/g, '""')}"`;
        const lines = [headers.map(csvCell).join(','), ...rows.map(r => r.map(csvCell).join(','))];
        triggerDownload(new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), filename.endsWith('.csv') ? filename : `${filename}.csv`);
      }

      function downloadNativeExcel(headers, rows, filename, sheetName = 'البيانات') {
        const cleanName = filename.replace(/\.(xlsx|xls)$/i, '');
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
        document.getElementById('confirmExportExecuteBtn').addEventListener('click', () => { const fn = state.pendingExportAction; closeModal('confirmExportModal'); if (typeof fn === 'function') fn(); });
        document.getElementById('needyExportExcelBtn').addEventListener('click', () => {
          if (!state.needyFamilies.length) { showToast('لا توجد أسر في القائمة!', false); return; }
          openExportConfirmModal('تأكيد تصدير الحالات', `سيتم تصدير كشف الحالات (${state.needyFamilies.length} أسرة) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => {
            const headers = [...BENEFICIARY_HEADERS, 'درجة الصعوبة'];
            const rows = state.needyFamilies.map(n => {
              const b = state.beneficiaries.find(x => x.nationalId === n.nationalId);
              return b ? [...beneficiaryToRow(b), n.difficultyLevel] : [n.nationalId, '', '', '', '', '', '', '', '', '', n.difficultyLevel];
            });
            downloadNativeExcel(headers, rows, `الحالات_${todayISO()}`, 'الحالات');
            showToast('تم تصدير كشف الحالات (.xlsx)');
          });
        });
        document.getElementById('exportAidListBtn').addEventListener('click', () => {
          const list = getFilteredAidBatches();
          if (!list.length) { showToast('لا توجد بيانات مساعدات لتصديرها!', false); return; }
          openExportConfirmModal('تأكيد تصدير المساعدات', `سيتم تصدير كشف المساعدات المعروض (${list.length} سجل) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => {
            const headers = ['التاريخ', 'تفاصيل المساعدة', 'المسلم / الجهة', 'النوع', 'القيمة / الكمية', 'عدد المستفيدين', 'ملاحظات'];
            const rows = list.map(b => [toEnDigits(b.date || ''), b.description || '', b.staff || '', b.type || '', toEnDigits(b.amount || ''), toEnDigits(String(b.recipientIds.size)), b.notes || '']);
            downloadNativeExcel(headers, rows, `كشف_المساعدات_${todayISO()}`, 'سجل المساعدات');
            showToast('تم تصدير كشف المساعدات (.xlsx)');
          });
        });
        document.getElementById('exportDonorsBtn').addEventListener('click', () => {
          const list = getFilteredDonors();
          if (!list.length) { showToast('لا توجد بيانات مانحين لتصديرها!', false); return; }
          openExportConfirmModal('تأكيد تصدير المانحين', `سيتم تصدير كشف المانحين (${list.length} مانح) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => {
            const headers = ['الاسم / الجهة المانحة', 'النوع', 'رقم الهاتف', 'عدد المساهمات', 'العنوان', 'ملاحظات'];
            const rows = list.map(d => [d.name, d.type, toEnDigits(d.phone || ''), toEnDigits(String(getDonorActivityCount(d.id))), d.address, d.notes]);
            downloadNativeExcel(headers, rows, `كشف_المانحين_${todayISO()}`, 'المانحين');
            showToast('تم تصدير كشف المانحين (.xlsx)');
          });
        });
        document.getElementById('exportWorkshopsListBtn').addEventListener('click', () => {
          const list = getFilteredWorkshops();
          if (!list.length) { showToast('لا توجد بيانات تدريب لتصديرها!', false); return; }
          openExportConfirmModal('تأكيد تصدير التدريب', `سيتم تصدير كشف التدريب المعروض (${list.length} تدريب) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => {
            const headers = ['التاريخ', 'اسم التدريب / النشاط', 'المدرب / الجهة', 'المكان', 'عدد الحضور'];
            const rows = list.map(w => {
              const count = Array.isArray(w.attendeeIds) ? w.attendeeIds.length : (w.attendeeCount || 0);
              return [toEnDigits(w.date || ''), w.title || '', w.trainer || '', w.location || 'قاعة الجمعية', toEnDigits(String(count))];
            });
            downloadNativeExcel(headers, rows, `كشف_التدريب_${todayISO()}`, 'التدريب');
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
        const backup = { fileType: 'tamkeen_full_backup', exportedAt: new Date().toISOString(), version: '5.0', beneficiaries: state.beneficiaries, aidRecords: state.aidRecords, workshops: state.workshops, aidTemplates: state.aidTemplates, trainers: state.trainers, needyFamilies: state.needyFamilies, donors: state.donors, customLookups: state.customLookups, pendingRequests: state.pendingRequests, auditLogs: state.auditLogs, usersList: state.usersList };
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
            const removesLookupItems = Object.keys(DEFAULT_LOOKUPS).some(key => {
              const incoming = imported.customLookups?.[key];
              const current = state.customLookups[key];
              return Array.isArray(incoming) && Array.isArray(current) && current.some(item => !incoming.includes(item));
            });
            const merge = async () => {
              if (generation !== shared.authGeneration || state.role !== 'admin') return;
              try {
                const candidates = imported.beneficiaries.filter(item => item && /^\d{5,18}$/.test(toEnDigits(item.nationalId).trim()))
                  .map(item => ({ ...item, nationalId: toEnDigits(item.nationalId).trim(),
                    managerId: isSuperAdmin() ? item.managerId || 'main' : getActiveManagerId() }));
                const { accepted, conflict } = await filterRegistrantImport(candidates);
                if (generation !== shared.authGeneration) return;
                let added = 0, updated = 0;
                const benMap = new Map(state.beneficiaries.map(b => [selfRegPickerKey(b), b]));
                accepted.forEach(item => {
                  const key = selfRegPickerKey(item);
                  item.familyCount = readFamilyCount(item);
                  if (benMap.has(key)) { Object.assign(benMap.get(key), item); updated++; }
                  else {
                    item.isNewlyAdded = true;
                    item.registrationPending = true;
                    item.createdAt ||= nowDateTimeEn();
                    state.beneficiaries.push(item);
                    benMap.set(key, item);
                    void syncRecordToCloud('beneficiaries', item, 'national_id');
                    added++;
                  }
                });
                if (Array.isArray(imported.aidRecords)) { const s = new Set(state.aidRecords.map(a => a.id)); imported.aidRecords.forEach(a => { if (a.id && !s.has(a.id)) { state.aidRecords.push(a); s.add(a.id); } }); }
                if (Array.isArray(imported.workshops)) { const s = new Set(state.workshops.map(w => w.id)); imported.workshops.forEach(w => { if (w.id && !s.has(w.id)) { state.workshops.push(w); s.add(w.id); } }); }
                if (Array.isArray(imported.aidTemplates)) { const s = new Set(state.aidTemplates.map(t => t.id)); imported.aidTemplates.forEach(t => { if (t.id && !s.has(t.id)) { state.aidTemplates.push(t); s.add(t.id); } }); }
                if (Array.isArray(imported.trainers)) { const s = new Set(state.trainers.map(t => t.id)); imported.trainers.forEach(t => { if (t.id && !s.has(t.id)) { state.trainers.push(t); s.add(t.id); } }); }
                if (Array.isArray(imported.needyFamilies)) { const s = new Set(state.needyFamilies.map(n => n.nationalId)); imported.needyFamilies.forEach(n => { if (n.nationalId && !s.has(n.nationalId)) { state.needyFamilies.push(n); s.add(n.nationalId); } }); }
                if (Array.isArray(imported.donors)) { const s = new Set(state.donors.map(d => d.id)); imported.donors.forEach(d => { if (d.id && !s.has(d.id)) { state.donors.push(d); s.add(d.id); } }); }
                if (Array.isArray(imported.pendingRequests)) { const s = new Set(state.pendingRequests.map(r => r.id)); imported.pendingRequests.forEach(r => { if (r.id && !s.has(r.id)) { state.pendingRequests.push(r); s.add(r.id); } }); }
                if (Array.isArray(imported.auditLogs)) { const s = new Set(state.auditLogs.map(l => l.id)); imported.auditLogs.forEach(l => { if (l.id && !s.has(l.id)) { state.auditLogs.push(l); s.add(l.id); } }); }
                if (imported.customLookups && typeof imported.customLookups === 'object') { Object.keys(DEFAULT_LOOKUPS).forEach(k => { if (Array.isArray(imported.customLookups[k])) state.customLookups[k] = imported.customLookups[k]; }); if (typeof imported.customLookups.welcomeMessage === 'string') state.customLookups.welcomeMessage = imported.customLookups.welcomeMessage; syncAllDynamicDropdowns(); }
                persistAll(); refreshAllViews();
                if (conflict) showToast(registrationConflictMessage(conflict), false);
                else showToast(`تم الدمج بنجاح: إضافة ${added} وتحديث ${updated} مستفيد.`);
              } catch (error) { showToast('حدث خطأ أثناء دمج النسخة الاحتياطية', false); }
            };
            if (removesLookupItems) {
              openConfirmModal('تحذير: تأكيد الحذف', 'ستحلّ القوائم المستوردة محل بعض القوائم الحالية وقد تُحذف منها بنود. هل تريد المتابعة؟', merge);
            } else merge();
          } catch (err) { showToast('حدث خطأ أثناء قراءة الملف', false); }
          finally { e.target.value = ''; }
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
        document.getElementById('exportBackupBtn').addEventListener('click', () => {
          openExportConfirmModal('تأكيد تصدير النسخة الاحتياطية', `سيتم تصدير نسخة احتياطية كاملة بصيغة JSON تشمل (${state.beneficiaries.length} مستفيد، ${state.aidRecords.length} مساعدة، ${state.workshops.length} تدريب). هل تود المتابعة؟`, exportBackup);
        });
        document.getElementById('importBackupBtn').addEventListener('click', () => document.getElementById('importJsonFile').click());
        document.getElementById('importJsonFile').addEventListener('change', importBackup);
        const backupTitleTrigger = document.getElementById('backupTitleSecretTrigger');
        const clearDatabaseWarning = document.getElementById('clearDatabaseWarning');
        let backupTitleClickCount = 0;
        let backupTitleClickTimer = null;
        const closeClearDatabaseWarning = () => closeModal('clearDatabaseWarning');
        backupTitleTrigger.addEventListener('click', () => {
          if (!state.currentUser || state.currentUser.role !== 'admin') return;
          backupTitleClickCount += 1;
          if (backupTitleClickTimer) clearTimeout(backupTitleClickTimer);
          backupTitleClickTimer = setTimeout(() => { backupTitleClickCount = 0; }, 1800);
          if (backupTitleClickCount >= 5) {
            backupTitleClickCount = 0;
            clearTimeout(backupTitleClickTimer);
            openModal('clearDatabaseWarning');
            document.getElementById('cancelClearDatabaseBtn').focus();
          }
        });
        document.getElementById('cancelClearDatabaseBtn').addEventListener('click', closeClearDatabaseWarning);
        clearDatabaseWarning.addEventListener('click', event => { if (event.target === clearDatabaseWarning) closeClearDatabaseWarning(); });
        document.getElementById('clearLocalCacheBtn').addEventListener('click', event => {
          const button = event.currentTarget;
          if (!state.currentUser || state.currentUser.role !== 'admin') { showToast('هذا الإجراء متاح لمدير النظام فقط', false); return; }
          openConfirmModal('تحذير: تأكيد الحذف', 'سيتم حذف البيانات المحلية وأي تغييرات لم تُزامن بعد من هذا المتصفح. هل تريد المتابعة؟', async () => {
            button.disabled = true; button.textContent = 'جارٍ مسح الكاش المحلي...';
            try { await clearLocalCacheAndReload(); }
            catch (error) { button.disabled = false; button.textContent = 'مسح الكاش المحلي فقط'; showToast('تعذر مسح الكاش المحلي', false); }
          });
        });
        document.getElementById('clearCloudDatabaseBtn').addEventListener('click', event => {
          const button = event.currentTarget;
          if (!state.currentUser || state.currentUser.role !== 'admin') { showToast('هذا الإجراء متاح لمدير النظام فقط', false); return; }
          if (!navigator.onLine || !shared.cloudClient) { showToast('يتطلب حذف قاعدة السحابة اتصالاً بالإنترنت', false); return; }
          openConfirmModal('تحذير: تأكيد الحذف', 'سيتم تنزيل نسخة احتياطية ثم حذف بيانات السحابة والبرنامج، مع الاحتفاظ بالحسابين الأساسيين. هل تريد المتابعة؟', async () => {
            button.disabled = true; button.textContent = 'جارٍ تجهيز النسخة الاحتياطية...';
            try {
              const synced = await syncFromCloud();
              if (!synced) throw new Error('تعذرت مزامنة البيانات قبل النسخ الاحتياطي');
              exportBackup();
              button.textContent = 'تم تنزيل النسخة؛ جارٍ حذف البيانات السحابية...';
              for (const table of SUPABASE_TABLES.filter(name => name !== 'app_users')) {
                const pk = CLOUD_TABLES[table].pk;
                const result = await shared.cloudClient.from(table).delete().not(pk, 'is', null);
                if (result.error) throw result.error;
              }
              let users = await shared.cloudClient.from('app_users').select('id,username');
              if (users.error) users = await shared.cloudClient.from('app_users').select('*');
              if (users.error) throw users.error;
              let preserveAccount = true;
              for (const user of (users.data || [])) {
                const isDefault = user.username === 'admin' || user.username === 'employee' || user.id === 'USR-ADMIN-1' || user.id === 'USR-EMP-1';
                if (!isDefault) {
                  const removed = await shared.cloudClient.from('app_users').delete().eq('id', user.id);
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
      }

      function bindAdminEvents() {
        bindUserEvents();
        bindAnnouncementEvents();
        bindAuditEvents();
        bindDataExchangeEvents();
        bindBackupEvents();
      }

      const adminModalMarkup = {
        dashboardCampaignCard: `<section id="dashboardCampaignCard" class="hidden no-print bg-white rounded-2xl border border-slate-200/80 border-t-4 border-t-rose-900 shadow-sm" aria-labelledby="dashboardCampaignTitle">
        <form id="campaignLinkForm" class="dashboard-campaign-form">
          <h3 id="dashboardCampaignTitle" class="font-bold text-slate-900">إعلان للمواطنين</h3>
          <div class="dashboard-campaign-fields">
            <label for="clTopicTitleInput"><span class="app-label">نص الإعلان (اختياري)</span>
              <input type="text" id="clTopicTitleInput" class="app-input">
            </label>
            <label id="clExternalLinkField" for="clExternalLinkInput" hidden><span class="app-label">الرابط (اختياري)</span>
              <input type="url" id="clExternalLinkInput" class="app-input num-en" dir="ltr" placeholder="https://" disabled>
            </label>
          </div>
          <div class="dashboard-campaign-actions">
            <small class="text-slate-600">اترك النص فارغًا لإخفاء الإعلان.</small>
            <button type="submit" id="clPrimaryBtn" class="app-btn-sm border border-rose-800 text-rose-900">حفظ</button>
          </div>
        </form>
      </section>`,
        clearDatabaseWarning: `<div id="clearDatabaseWarning" class="hidden fixed inset-0 z-[10020] modal-backdrop flex items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="clearDatabaseTitle">
      <div class="w-full bg-white rounded-2xl border border-rose-200 border-t-4 border-t-rose-600 shadow-2xl p-5 space-y-4 animate-fadeIn modal-card max-w-lg max-h-[85vh] overflow-hidden flex flex-col">
        <div class="flex items-start gap-3">
          <div class="w-11 h-11 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center shrink-0">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>
          </div>
          <div><h2 id="clearDatabaseTitle" class="text-base text-rose-800">تنظيف البيانات وقاعدة البرنامج</h2><p class="text-xs text-slate-600 mt-1">اختر الإجراء المطلوب. حذف بيانات السحابة لا يمكن التراجع عنه.</p></div>
        </div>
        <div class="grid grid-cols-1 gap-2 min-h-0 flex-1 overflow-y-auto">
          <button type="button" id="clearLocalCacheBtn" class="text-right p-3 rounded-xl border border-amber-300 bg-amber-50/60 text-amber-900">
            <span class="block text-sm">مسح الكاش المحلي فقط</span><span class="block text-[11px] text-amber-800 mt-1">يمسح IndexedDB وLocalStorage من هذا المتصفح فقط، ولا يحذف شيئاً من Supabase.</span>
          </button>
          <button type="button" id="clearCloudDatabaseBtn" class="text-right p-3 rounded-xl border border-rose-300 bg-rose-50/60 text-rose-900">
            <span class="block text-sm">نسخة احتياطية ثم حذف بيانات السحابة والبرنامج</span><span class="block text-[11px] text-rose-800 mt-1">يتطلب اتصالاً بالإنترنت وصلاحية المدير. سيُنزل نسخة كاملة أولاً، ثم تُحذف بيانات الجداول ويُحتفظ بحساب admin وemployee الأساسيين.</span>
          </button>
        </div>
        <div class="flex justify-end pt-1 flex-wrap"><button type="button" id="cancelClearDatabaseBtn" class="app-btn border border-slate-300 text-slate-700">إلغاء</button></div>
      </div>
    </div>`,
        backupCopies: `<section class="backup-panel admin-only hidden bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm" aria-labelledby="backupCopiesHeading">
          <h3 id="backupCopiesHeading" class="text-sm font-bold text-slate-900">النسخ الاحتياطية</h3>
          <input type="file" id="importJsonFile" accept=".json" class="hidden">
          <div class="backup-actions">
            <button type="button" id="exportBackupBtn" class="admin-only app-btn border border-rose-800 text-rose-900">تنزيل نسخة احتياطية</button>
            <button type="button" id="importBackupBtn" class="admin-only app-btn border border-rose-300 text-rose-900">استيراد ودمج نسخة</button>
          </div>
        </section>`,
        confirmExportModal: `<div id="confirmExportModal" class="fixed inset-0 z-[9999] flex items-center justify-center hidden modal-backdrop" data-modal="confirmExportModal">
    <div class="bg-white rounded-2xl shadow-2xl w-full overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-emerald-600 modal-card max-w-lg max-h-[85vh] flex flex-col">
      <div class="p-5 text-center space-y-3 min-h-0 flex-1 overflow-y-auto">
        <div class="w-12 h-12 mx-auto text-emerald-600 rounded-full flex items-center justify-center border border-emerald-200">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
        </div>
        <h3 id="confirmExportTitle" class="text-base font-bold text-slate-800">تأكيد تصدير البيانات</h3>
        <p id="confirmExportMsg" class="text-xs text-slate-600 leading-relaxed"></p>
      </div>
      <div class="px-4 py-3 border-t border-slate-200 flex items-center justify-end gap-2 flex-wrap">
        <button type="button" data-close-modal="confirmExportModal" class="app-btn text-slate-600 border border-slate-300">إلغاء</button>
        <button type="button" id="confirmExportExecuteBtn" class="app-btn text-emerald-700 border border-emerald-500">تأكيد التصدير</button>
      </div>
    </div>
  </div>`,
        addUserModal: `<div id="addUserModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="addUserModal">
    <div class="bg-white rounded-2xl shadow-xl w-full overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-indigo-600 modal-card max-w-lg max-h-[85vh] flex flex-col">
      <div class="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="text-base text-slate-900">إضافة مستخدم جديد</h3>
        <button type="button" data-close-modal="addUserModal" class="text-slate-400 hover:text-slate-700 p-1"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>
      </div>
      <form id="addUserForm" autocomplete="off" class="p-4 sm:p-5 space-y-3 text-xs text-right min-h-0 flex-1 overflow-y-auto">
        <div>
          <label class="app-label">الاسم الكامل *</label>
          <input type="text" id="newUserFullName" required placeholder="مثال: أحمد محمد" class="app-input">
        </div>
        <div>
          <label class="app-label">اسم المستخدم (للدخول) *</label>
          <input type="text" id="newUserUsername" required autocomplete="off" placeholder="مثال: ahmad_field" class="app-input num-en">
        </div>
        <div>
          <label class="app-label">كلمة المرور *</label>
          <input type="password" id="newUserPassword" required minlength="4" autocomplete="new-password" placeholder="••••••••" class="app-input num-en">
        </div>
        <div>
          <label class="app-label">نوع الصلاحية *</label>
          <select id="newUserRole" class="app-input">
            <option value="employee">موظف</option>
            <option value="regional_manager" class="super-admin-only">مدير منطقة (مساحة عمل مستقلة)</option>
            <option value="admin" class="super-admin-only">مشرف عام</option>
          </select>
        </div>
        <div id="newUserManagerFields" class="hidden space-y-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="app-label">اسم المنطقة / الفرع *</label>
              <input type="text" id="newUserRegionName" placeholder="مثال: دير البلح" class="app-input">
            </div>
            <div>
              <label class="app-label">الحد الأقصى للموظفين *</label>
              <input type="text" inputmode="numeric" id="newUserMaxStaff" value="5" placeholder="5" class="app-input num-en text-center">
            </div>
          </div>
          <div>
            <label for="newUserDuplicateGroup" class="app-label">مجموعة منع التكرار</label>
            <input type="text" id="newUserDuplicateGroup" list="duplicateGroupOptions" maxlength="80" placeholder="بدون تقييد (مستقل)" class="app-input">
            <datalist id="duplicateGroupOptions"><option value="مجموعة 1"><option value="مجموعة 2"><option value="مجموعة 3"></datalist>
          </div>
          <div id="newUserGroupConfirmation" class="hidden">
            <label for="newUserGroupPassword" class="app-label">كلمة مرور المشرف العام لتأكيد المجموعة</label>
            <input type="password" id="newUserGroupPassword" autocomplete="current-password" class="app-input">
          </div>
        </div>
        <div id="newUserAssignMgrWrap" class="hidden">
          <label class="app-label">تعيين تحت منطقة / فرع</label>
          <select id="newUserAssignManagerId" class="app-input"></select>
        </div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="addUserModal" class="app-btn border border-slate-300 text-slate-600">إلغاء</button>
          <button type="submit" class="app-btn border border-indigo-500 text-indigo-700">إنشاء الحساب</button>
        </div>
      </form>
    </div>
  </div>`,
        changePasswordModal: `<div id="changePasswordModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="changePasswordModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-lg max-h-[85vh]">
      <div class="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="text-base text-slate-900">تعديل بيانات الحساب</h3>
        <button type="button" data-close-modal="changePasswordModal" class="text-slate-400 hover:text-slate-700 p-1"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>
      </div>
      <form id="changePasswordForm" autocomplete="off" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <input type="hidden" id="chgPwdUserId">
        <div>
          <label class="app-label">الاسم الكامل *</label>
          <input type="text" id="editUserFullName" required placeholder="الاسم الكامل" class="app-input">
        </div>
        <div>
          <label class="app-label">اسم المستخدم (للدخول) *</label>
          <input type="text" id="editUserUsername" required autocomplete="off" placeholder="اسم المستخدم" class="app-input num-en">
        </div>
        <div>
          <label class="app-label">نوع الصلاحية *</label>
          <select id="editUserRole" class="app-input">
            <option value="employee">موظف</option>
            <option value="regional_manager" class="super-admin-only">مدير منطقة (مساحة عمل مستقلة)</option>
            <option value="admin" class="super-admin-only">مشرف عام</option>
          </select>
          <p id="editUserMainAdminNote" class="hidden text-[11px] text-slate-500 mt-1">لا يمكن تغيير صلاحية حساب المشرف العام.</p>
        </div>
        <div id="editUserManagerFields" class="hidden space-y-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="app-label">اسم المنطقة / الفرع *</label>
              <input type="text" id="editUserRegionName" placeholder="مثال: دير البلح" class="app-input">
            </div>
            <div>
              <label class="app-label">الحد الأقصى للموظفين *</label>
              <input type="text" inputmode="numeric" id="editUserMaxStaff" value="5" placeholder="5" class="app-input num-en text-center">
            </div>
          </div>
          <div>
            <label for="editUserDuplicateGroup" class="app-label">مجموعة منع التكرار</label>
            <input type="text" id="editUserDuplicateGroup" list="duplicateGroupOptions" maxlength="80" placeholder="بدون تقييد (مستقل)" class="app-input">
          </div>
        </div>
        <div id="editUserGroupConfirmation" class="hidden">
          <label for="editUserGroupPassword" class="app-label">كلمة مرور المشرف العام لتأكيد تغيير المجموعة</label>
          <input type="password" id="editUserGroupPassword" autocomplete="current-password" class="app-input">
        </div>
        <div>
          <label class="app-label">كلمة المرور الجديدة (اختياري — تُترك فارغة للإبقاء على الحالية)</label>
          <div class="relative">
            <input type="password" id="chgPwdNewInput" minlength="4" autocomplete="new-password" placeholder="••••••••" class="app-input num-en pl-9">
            <button type="button" data-toggle-pwd="chgPwdNewInput" title="إظهار / إخفاء كلمة المرور" class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 !border-0">
              <svg class="w-4 h-4 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
            </button>
          </div>
        </div>
        <div>
          <label class="app-label">تأكيد كلمة المرور الجديدة</label>
          <div class="relative">
            <input type="password" id="chgPwdConfirmInput" minlength="4" autocomplete="new-password" placeholder="••••••••" class="app-input num-en pl-9">
            <button type="button" data-toggle-pwd="chgPwdConfirmInput" title="إظهار / إخفاء تأكيد كلمة المرور" class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 !border-0">
              <svg class="w-4 h-4 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
            </button>
          </div>
        </div>
        <div id="editUserErrorMsg" class="hidden p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs"></div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="changePasswordModal" class="app-btn border border-slate-300 text-slate-600">إلغاء</button>
          <button type="submit" class="app-btn border border-amber-500 text-amber-700">حفظ التعديلات</button>
        </div>
      </form>
    </div>
  </div>`,
      };

      function mountAdminModals() {
        for (const anchor of document.querySelectorAll('template[data-admin-mount]')) {
          anchor.innerHTML = adminModalMarkup[anchor.dataset.adminMount];
          anchor.replaceWith(anchor.content);
        }
      }

      mountAdminModals();

      return {
        bindAdminEvents, handleUserAction, getAnnouncementOwnerId, loadCampaignLinks, queryOwnerAnnouncement,
        renderAdminActionsReportView, renderAuditLogView, renderCampaignLinksView, renderUsersView,
        adminData: { BENEFICIARY_HEADERS, beneficiaryToRow, downloadCsv, downloadNativeExcel, openExportConfirmModal, triggerDownload },
        setOwnerAnnouncements, triggerDownload,
      };
};
