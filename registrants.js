// Manager registrants, citizen data and staff requests
window.__tamkeenModules = window.__tamkeenModules || {};
window.__tamkeenModules.registrants = function createTamkeenRegistrants(shared) {
      'use strict';

      const {
        state, STANDARD_EDUS, batchUpsertToCloud, bindLiveListSearch, calculateAge, canManageCitizenRequests,
        closeAllHeaderMenus, closeModal, cloudPick, deleteRecordFromCloud, escapeHtml, formatIsoDate, fromCloudRow,
        getActiveManagerId, getListPage, getManagerFilterValue, isSuperAdmin, manualCloudSync, normAr, normalizeCampaigns,
        normalizeChildrenArr, nowDateTimeEn, openConfirmModal, openModal, persistAll, printModalCard,
        readFamilyCount, recordAuditLog, refreshAllViews, rememberBellMessages, renderDashboard, renderManagerBadge, renderPagedMarkup,
        renderThreeDotsBtn, saveStateToIndexedDB, showToast, switchTab, syncFromCloud, syncRecordToCloud,
        toEnDigits, todayISO,
      } = shared;

      // Duplicate prevention
      const DUPLICATE_GROUP_MESSAGE = 'رقم الهوية مسجل مسبقاً ضمن نفس مجموعة منع التكرار';

      const DUPLICATE_WORKSPACE_MESSAGE = 'رقم الهوية مسجل مسبقاً في نفس المنطقة';

      function registrantInWorkspace(nationalId, managerId = getActiveManagerId()) {
        const key = selfRegPickerKey({ nationalId, managerId });
        return state.beneficiaries.find(row => selfRegPickerKey(row) === key);
      }

      async function checkRegistrantRows(rows) {
        const statuses = new Map();
        const input = [...new Map(rows.map(row => [selfRegPickerKey(row), row])).values()];
        const groups = new Map(state.usersList.filter(user => user.role === 'regional_manager')
          .map(user => [user.managerId, user.duplicateGroup || '']));
        const byId = new Map();
        for (const row of [...state.beneficiaries, ...state.selfRegistrations]) {
          const nationalId = toEnDigits(row.nationalId).trim();
          if (!byId.has(nationalId)) byId.set(nationalId, []);
          byId.get(nationalId).push(row);
        }
        for (const row of input) {
          const nationalId = toEnDigits(row.nationalId).trim();
          const managerId = row.managerId || 'main';
          const group = groups.get(managerId);
          const local = byId.get(nationalId) || [];
          let status = 'new';
          if (group && local.some(other => other.managerId !== managerId && groups.get(other.managerId) === group)) {
            status = 'duplicate_group';
          } else if (local.some(other => (other.managerId || 'main') === managerId &&
            !(row.sourceRegistrationId && String(other.id) === String(row.sourceRegistrationId)))) {
            status = 'registration_here';
          }
          statuses.set(selfRegPickerKey(row), status);
        }
        if (!shared.cloudClient || !navigator.onLine) return statuses;
        for (let start = 0; start < input.length; start += 100) {
          const batch = input.slice(start, start + 100);
          const { data, error } = await shared.cloudClient.rpc('check_registration_duplicates', {
            p_records: batch.map(row => ({
              national_id: toEnDigits(row.nationalId).trim(),
              manager_id: row.managerId || 'main',
              source_registration_id: row.sourceRegistrationId ? String(row.sourceRegistrationId) : null
            }))
          });
          if (error || !Array.isArray(data) || data.length !== batch.length) throw error || new Error('تعذر فحص أرقام الهوية');
          batch.forEach((row, index) => {
            const key = selfRegPickerKey(row);
            if (data[index] === 'duplicate_group' || statuses.get(key) === 'new') statuses.set(key, data[index]);
          });
        }
        return statuses;
      }

      function registrationConflictMessage(status) {
        if (status === 'duplicate_group') return DUPLICATE_GROUP_MESSAGE;
        if (status === 'invalid') return 'رقم الهوية غير صالح';
        return DUPLICATE_WORKSPACE_MESSAGE;
      }

      async function filterRegistrantImport(rows) {
        const existingKeys = new Set(state.beneficiaries.map(selfRegPickerKey));
        const candidates = rows.filter(row => !existingKeys.has(selfRegPickerKey(row)));
        const statuses = await checkRegistrantRows(candidates);
        const groups = new Map(state.usersList.filter(user => user.role === 'regional_manager')
          .map(user => [user.managerId, user.duplicateGroup || '']));
        const seen = new Map();
        let conflict = null;
        const accepted = rows.filter(row => {
          const group = groups.get(row.managerId);
          const groupKey = group && JSON.stringify([group, row.nationalId]);
          const priorManager = groupKey && seen.get(groupKey);
          const status = priorManager && priorManager !== row.managerId ? 'duplicate_group' :
            statuses.get(selfRegPickerKey(row)) || 'new';
          if (status !== 'new') {
            if (!conflict || status === 'duplicate_group') conflict = status;
            return false;
          }
          if (groupKey) seen.set(groupKey, row.managerId);
          return true;
        });
        return { accepted, conflict };
      }

      // Database versions
      const registrantFields = {
        fullName: 'الاسم الكامل', phone: 'الهاتف', dob: 'تاريخ الميلاد', maritalStatus: 'الحالة الاجتماعية',
        familyCount: 'عدد أفراد الأسرة', education: 'التعليم', address: 'العنوان', healthStatus: 'الوضع الصحي', notes: 'الملاحظات'
      };

      const registrantFamilyFields = {
        whatsapp: 'واتساب', healthDetails: 'التفاصيل الصحية', spouseName: 'اسم الزوج أو الزوجة',
        spouseNationalId: 'هوية الزوج أو الزوجة', spouseDob: 'ميلاد الزوج أو الزوجة', spousePhone: 'هاتف الزوج أو الزوجة',
        familyMembers: 'أفراد الأسرة', selectedChildren: 'الأبناء المختارون'
      };

      function registrantDbFields(row, source) {
        const fields = {};
        const family = source === 'self_registrations' ? row : (row.citizenFamily || {});
        const aliases = {
          fullName: ['full_name'], dob: ['birth_date'], maritalStatus: ['marital_status'], familyCount: ['family_count', 'family_size'],
          healthStatus: ['health_status'], healthDetails: ['health_details'], spouseName: ['spouse_name'],
          spouseNationalId: ['spouse_national_id', 'spouse_id'], spouseDob: ['spouse_dob'], spousePhone: ['spouse_phone'],
          familyMembers: ['family_members'], selectedChildren: ['selected_children'], whatsapp: ['whatsapp_number']
        };
        for (const [data, keys] of [[row, registrantFields], [family, registrantFamilyFields]]) {
          for (const key of Object.keys(keys)) {
            const columns = [key, ...(aliases[key] || [])];
            const fromRemoteRow = data === row && source && row._rawKeys?.length;
            if (fromRemoteRow && !columns.some(column => row._rawKeys.includes(column)) &&
                !(key.startsWith('spouse') && row._rawKeys.includes('spouse'))) continue;
            const value = cloudPick(data, ...columns);
            if (value === undefined) continue;
            fields[key] = key === 'familyCount' ? (readFamilyCount(data) ?? '') :
              ['familyMembers', 'selectedChildren'].includes(key) ? normalizeChildrenArr(value) :
              (key === 'dob' || key === 'spouseDob') ? formatIsoDate(value) || toEnDigits(value).trim() : toEnDigits(value).trim();
          }
        }
        if (source !== 'self_registrations' && !('selectedChildren' in fields) &&
            (row.selectedChildren?.length || row._rawKeys?.includes('selected_children'))) {
          fields.selectedChildren = row.selectedChildren;
        }
        return fields;
      }

      function registrantFieldValue(fields, key) {
        return fields[key] ?? (key === 'familyMembers' || key === 'selectedChildren' ? [] : '');
      }

      function registrantValueKey(value) {
        return JSON.stringify(value, (_, part) => part && typeof part === 'object' && !Array.isArray(part)
          ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => a.localeCompare(b))) : part);
      }

      function registrantVersionTime(version) {
        return Date.parse(String(version || '').replace(' ', 'T')) || 0;
      }

      function stageRegistrantDbUpdate(beneficiary, row, source) {
        const fields = registrantDbFields(row, source);
        const updatedAt = row.updatedAt || '';
        const version = { updatedAt, key: registrantValueKey(fields) };
        const reviewed = beneficiary.reviewedDbVersions?.[source];
        const pending = beneficiary.pendingDbUpdate?.[source];
        const previous = pending || reviewed;
        const incomingTime = registrantVersionTime(updatedAt);
        const previousTime = registrantVersionTime(previous?.updatedAt);
        if (previous && ((incomingTime && previousTime && incomingTime < previousTime) ||
            (previousTime === incomingTime && previous.key === version.key))) return false;
        const local = registrantDbFields(beneficiary);
        const differs = Object.entries(fields).some(([key, value]) =>
          registrantValueKey(value) !== registrantValueKey(registrantFieldValue(local, key)));
        if (pending || differs || incomingTime > registrantVersionTime(beneficiary.updatedAt || beneficiary.createdAt)) {
          beneficiary.pendingDbUpdate = { ...beneficiary.pendingDbUpdate, [source]: { ...version, fields } };
        } else {
          beneficiary.reviewedDbVersions = { ...beneficiary.reviewedDbVersions, [source]: version };
        }
        return true;
      }

      function mergeCloudRegistrants(staged) {
        const visible = row => isSuperAdmin() || (row.managerId || 'main') === getActiveManagerId();
        if (staged.beneficiaries) {
          state.beneficiaries = state.beneficiaries.filter(visible);
          const registry = new Map(state.beneficiaries.map(row => [selfRegPickerKey(row), row]));
          for (const incoming of staged.beneficiaries.filter(visible)) {
            const local = registry.get(selfRegPickerKey(incoming));
            if (local) {
              local._rawKeys = incoming._rawKeys;
              stageRegistrantDbUpdate(local, incoming, 'beneficiaries');
            } else {
              state.beneficiaries.push(incoming);
              registry.set(selfRegPickerKey(incoming), incoming);
            }
          }
        }
        if (staged.beneficiaries || staged.self_registrations) {
          const registrations = getSelfRegPickerRecords(newestDbRegistrationFirst);
          for (const row of state.beneficiaries.filter(visible)) {
            const registration = registrations.get(selfRegPickerKey(row));
            if (registration) stageRegistrantDbUpdate(row, registration, 'self_registrations');
          }
        }
      }

      // Citizen notifications and staff messages
      function clearBellView() {
        const knownIds = rows => new Set(rows.map(row => String(row.id)));
        shared.clearedBellView = {
          userId: state.currentUser.id,
          managerId: getActiveManagerId(),
          openedAt: Date.now(),
          messages: knownIds([...state.bellMessages.values(), ...state.pendingRequests.filter(row => row.requestType === 'employee_note')]),
          registrations: knownIds(state.selfRegistrations),
          notices: knownIds(shared.citizenNotifications)
        };
        shared.renderedBellMessages = '';
        document.getElementById('citizenBellList').replaceChildren();
        document.getElementById('citizenBellNoticeList').replaceChildren();
        ['bellMessagesPaginationBar', 'bellNoticesPaginationBar'].forEach(id => {
          const bar = document.getElementById(id);
          bar.hidden = true;
          shared.listPages.delete(bar);
        });
        document.getElementById('citizenBellNotices').classList.add('hidden');
        const badge = document.getElementById('citizenBellBadge');
        badge.textContent = '0';
        badge.classList.add('hidden');
        document.getElementById('citizenBellBtn').setAttribute('aria-label', 'الرسائل والإشعارات (0)');
      }

      function isNewBellItem(clearedView, kind, id, time) {
        // A refresh on open can return old items not yet cached on this device.
        return !clearedView || (!clearedView[kind].has(String(id)) && Date.parse(time) >= clearedView.openedAt);
      }

      function canViewBellMessage(row) {
        const user = state.currentUser;
        if (row.requestType !== 'employee_note' || !user || (row.managerId || 'main') !== getActiveManagerId()) return false;
        if (user.role === 'employee') return row.submittedById === user.id;
        return canManageCitizenRequests() && (!row.newData?.managerUserId || row.newData.managerUserId === user.id);
      }

      function bellTimestamp(value) {
        const time = Date.parse(value);
        return Number.isFinite(time) ? nowDateTimeEn(new Date(time)) : '—';
      }

      function renderBellMessages(list, clearedView) {
        void rememberBellMessages(state.pendingRequests);
        const rows = [...state.bellMessages.values()].filter(row =>
          canViewBellMessage(row) && isNewBellItem(clearedView, 'messages', row.id, row.submittedAt)
        );
        const count = rows.length;
        const badge = document.getElementById('citizenBellBadge');
        badge.textContent = String(count);
        badge.classList.toggle('hidden', count === 0);
        document.getElementById('citizenBellBtn').setAttribute('aria-label', `الرسائل والإشعارات (${count})`);
        const menu = document.getElementById('citizenBellMenu');
        if (menu.classList.contains('hidden')) return;
        const byThread = new Map();
        for (const row of rows) {
          const threadId = String(row.newData?.threadId || row.id);
          if (!byThread.has(threadId)) byThread.set(threadId, []);
          byThread.get(threadId).push(row);
        }
        const sortByTime = (a, b) => (Date.parse(a.submittedAt) || 0) - (Date.parse(b.submittedAt) || 0);
        const threads = [...byThread.values()];
        for (const thread of threads) {
          thread.sort((a, b) => Number(Boolean(a.newData?.threadId)) - Number(Boolean(b.newData?.threadId)) || sortByTime(a, b));
        }
        threads.sort((a, b) => sortByTime(b.at(-1), a.at(-1)));
        const messages = threads.flatMap((thread, key) => thread.map((row, index) => ({ key, row, index })));
        const { rows: page } = getListPage('bellMessagesPaginationBar', messages, () => renderBellMessages(list, clearedView));
        const pageThreads = new Map();
        for (const item of page) {
          if (!pageThreads.has(item.key)) pageThreads.set(item.key, []);
          pageThreads.get(item.key).push(item);
        }
        const emptyList = clearedView ? '' : '<li class="p-2 text-xs text-slate-500">لا توجد رسائل</li>';
        const html = page.length ? [...pageThreads.values()].map(thread => `<li><ul class="space-y-1.5">
          ${thread.map(({ row, index }) => {
            const data = row.newData || {};
            const sender = data.senderRole === 'manager' ? 'المدير' : 'الموظف';
            const name = data.senderName || row.submittedByName;
            const id = escapeHtml(String(row.id));
            return `<li class="p-2 rounded-lg border border-slate-200 text-xs text-slate-700 ${index ? 'ms-3' : ''}">
              <div class="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                <span class="font-bold break-words min-w-0">${escapeHtml(name ? sender + ' · ' + name : sender)}</span>
                <time class="text-slate-500 num-en">${escapeHtml(bellTimestamp(row.submittedAt))}</time>
              </div>
              ${data.noteTitle ? `<p class="font-bold mt-1 break-words">${escapeHtml(data.noteTitle)}</p>` : ''}
              <p class="mt-1 whitespace-pre-wrap break-words">${escapeHtml(data.noteContent || '')}</p>
              <button type="button" data-bell-reply-toggle aria-expanded="false" class="mt-1 font-bold text-teal-700">رد</button>
              <form hidden data-bell-reply-form="${id}" class="mt-1">
                <textarea required rows="2" aria-label="نص الرد" placeholder="اكتب ردك" class="app-input text-xs w-full"></textarea>
                <button type="submit" class="app-btn-sm mt-1 border border-teal-600 text-teal-700">إرسال</button>
              </form>
            </li>`;
          }).join('')}
        </ul></li>`).join('') : emptyList;

        const viewKey = JSON.stringify([state.currentUser?.id, html]);
        if (shared.renderedBellMessages === viewKey) return;
        const openForm = list.querySelector('form:not([hidden])');
        const draft = openForm?.querySelector('textarea');
        const focused = document.activeElement === draft;
        const scrollTop = menu.scrollTop;
        shared.renderedBellMessages = viewKey;
        list.innerHTML = html;
        if (openForm && draft) {
          const nextForm = list.querySelector(`form[data-bell-reply-form="${CSS.escape(openForm.dataset.bellReplyForm)}"]`);
          if (nextForm) {
            nextForm.hidden = false;
            nextForm.previousElementSibling.setAttribute('aria-expanded', 'true');
            const input = nextForm.querySelector('textarea');
            input.value = draft.value;
            if (focused) {
              input.focus({ preventScroll: true });
              input.setSelectionRange(draft.selectionStart, draft.selectionEnd);
            }
          }
        }
        menu.scrollTop = scrollTop;
      }

      function appendBellMessage(message) {
        state.pendingRequests.unshift(message);
        void rememberBellMessages([message]);
        void syncRecordToCloud('pending_requests', message, 'id');
        persistAll();
        renderCitizenNotifications();
      }

      function createBellMessage(employeeId, employeeName, managerId, data) {
        return {
          id: 'MSG-' + (crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2)), requestType: 'employee_note', nationalId: '',
          submittedById: employeeId, submittedByName: employeeName, managerId,
          submittedAt: new Date().toISOString(), status: 'pending', newData: data
        };
      }

      async function loadCitizenNotifications() {
        renderCitizenNotifications();
        if (!canManageCitizenRequests() || !shared.cloudClient || !navigator.onLine) return;
        const user = state.currentUser;
        try {
          const managerId = isSuperAdmin() ? null : getActiveManagerId();
          const fetchNotices = sort => {
            const columns = 'id,manager_id,national_id,citizen_name,message';
            const query = shared.cloudClient.from('admin_notifications')
              .select(sort === 'created_at' ? columns + ',created_at' : columns)
              .order(sort, { ascending: false }).limit(40);
            return managerId === null ? query : query.eq('manager_id', managerId);
          };
          let response = await fetchNotices('created_at');
          if (response.error && /\bcreated_at\b/i.test(response.error.message) &&
              (response.status === 400 || ['42703', 'PGRST204'].includes(response.error.code))) {
            response = await fetchNotices('id');
          }
          const { data, error } = response;
          if (error) throw error;
          if (state.currentUser?.id !== user.id || !canManageCitizenRequests()) return;
          shared.citizenNotifications = (data || []).filter(row => /^(حدّث المواطن بياناته مباشرة|قام المواطن بتحديث بياناته الأسرية)/.test(row.message));
          renderCitizenNotifications();
        } catch (error) {
          console.warn('Unable to load citizen notifications:', error);
        }
      }

      function renderCitizenNotifications() {
        const bell = document.getElementById('citizenBell');
        if (!bell) return;
        const canManage = canManageCitizenRequests();
        const canOpenBell = canManage || state.currentUser?.role === 'employee';
        bell.classList.toggle('hidden', !canOpenBell);
        const messages = document.getElementById('citizenBellList');
        const clearedView = shared.clearedBellView?.userId === state.currentUser?.id &&
          shared.clearedBellView?.managerId === getActiveManagerId() ? shared.clearedBellView : null;
        if (canOpenBell) {
          renderBellMessages(messages, clearedView);
        } else {
          messages.replaceChildren();
          shared.renderedBellMessages = '';
          document.getElementById('citizenBellMenu').classList.add('hidden');
          document.getElementById('citizenBellBtn').setAttribute('aria-expanded', 'false');
        }
        const notices = document.getElementById('citizenBellNotices');
        const list = document.getElementById('citizenBellNoticeList');
        notices.classList.toggle('hidden', !canManage);
        if (!canManage) {
          list.replaceChildren();
          return;
        }
        if (document.getElementById('citizenBellMenu').classList.contains('hidden')) return;
        const inWorkspace = managerId => isSuperAdmin() || (managerId || 'main') === getActiveManagerId();
        const registrations = state.selfRegistrations.filter(r =>
          inWorkspace(r.managerId) && isNewBellItem(clearedView, 'registrations', r.id, r.createdAt)
        );
        const items = [
          ...registrations.map(r => ({ name: r.fullName, nationalId: r.nationalId, time: r.createdAt, requestId: r.id,
            message: 'طلب تسجيل مواطن' })),
          ...shared.citizenNotifications.filter(r =>
            inWorkspace(r.manager_id) && isNewBellItem(clearedView, 'notices', r.id, r.created_at)
          ).map(r => ({ name: r.citizen_name, nationalId: r.national_id, time: r.created_at, message: r.message }))
        ].sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));
        const { rows: page } = getListPage('bellNoticesPaginationBar', items, renderCitizenNotifications);
        if (clearedView && !items.length) {
          notices.classList.add('hidden');
          list.replaceChildren();
          return;
        }
        list.innerHTML = page.length ? page.map(item => {
          const timestamp = Date.parse(item.time);
          const displayedTime = Number.isFinite(timestamp) ? nowDateTimeEn(new Date(timestamp)) : '—';
          const summary = `<span class="block font-bold">${escapeHtml(item.name || '—')} <bdi class="num-en">${escapeHtml(item.nationalId || '—')}</bdi></span>
            <span class="block">${escapeHtml(item.message)}</span><span class="block text-slate-500 num-en">${escapeHtml(displayedTime)}</span>`;
          return item.requestId == null
            ? `<li class="p-2.5 text-xs text-slate-700">${summary}</li>`
            : `<li><button type="button" data-citizen-request="${escapeHtml(String(item.requestId))}" class="block w-full p-2.5 text-start text-xs text-slate-700 hover:bg-rose-50">${summary}</button></li>`;
        }).join('') : '<li class="p-2.5 text-xs text-slate-500">لا توجد إشعارات</li>';
      }

      function updatePendingBadges() {
        updateRegistrantCount();
        renderCitizenNotifications();
        const pendingCount = state.pendingRequests.filter(r => r.requestType !== 'employee_note' && r.status === 'pending').length;
        ['mobileMenuPendingBadge', 'desktopPendingBadge'].forEach(id => {
          const el = document.getElementById(id);
          if (!el) return;
          el.textContent = toEnDigits(String(pendingCount));
          el.classList.toggle('hidden', pendingCount === 0);
        });
        const dashAlert = document.getElementById('dashboardPendingAlert');
        const dashCount = document.getElementById('dashboardPendingCount');
        if (dashAlert && dashCount) {
          dashCount.textContent = toEnDigits(String(pendingCount));
          dashAlert.classList.toggle('hidden', state.role !== 'admin' || pendingCount === 0);
        }

        const selfRegCount = state.selfRegistrations.length;
        ['mobileMenuSelfRegBadge', 'desktopSelfRegBadge'].forEach(id => {
          const el = document.getElementById(id);
          if (!el) return;
          el.textContent = toEnDigits(String(selfRegCount));
          el.classList.toggle('hidden', selfRegCount === 0);
        });
        const combinedBadge = document.getElementById('combinedRequestsBadge');
        if (combinedBadge) {
          const combinedCount = (state.role === 'admin' ? pendingCount : 0) + selfRegCount;
          combinedBadge.textContent = toEnDigits(String(combinedCount));
          combinedBadge.classList.toggle('hidden', combinedCount === 0);
        }

        if (state.currentUser) {
          const myPending = state.pendingRequests.filter(r => r.requestType !== 'employee_note' && r.submittedById === state.currentUser.id && r.status === 'pending').length;
          ['mobileMenuMyPendingBadge', 'desktopMyPendingBadge'].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            el.textContent = toEnDigits(String(myPending));
            el.classList.toggle('hidden', myPending === 0);
          });
        }
      }

      // Citizen data and family card
      function formatFamilyMemberText(m) {
        if (!m || typeof m !== 'object') return String(m || '');
        const name = m.full_name || m.fullName || m.name || '-';
        const rel = m.relation || m.relationship || m.kinship || '';
        const nid = m.national_id || m.nationalId || '';
        const dobOrAge = m.dob || m.birth_date || (m.age !== undefined && m.age !== '' ? `العمر: ${m.age}` : '');
        const health = m.health_status || m.healthStatus || m.health || '';
        const parts = [rel, dobOrAge, nid ? `هوية: ${nid}` : '', health].filter(Boolean);
        return parts.length ? `${name} (${parts.join(' - ')})` : name;
      }

      function getFilteredSelfRegistrations() {
        const list = state.selfRegistrations || [];
        const q = normAr(document.getElementById('selfRegSearchInput')?.value || '');
        return list.filter(r => {
          if (!q) return true;
          const membersText = Array.isArray(r.familyMembers) ? r.familyMembers.map(formatFamilyMemberText).join(' ') : '';
          const haystack = normAr([
            r.nationalId, r.fullName, r.phone, r.whatsapp, r.address,
            r.spouseName, r.spouseNationalId, r.spousePhone, r.notes, membersText
          ].join(' '));
          return haystack.includes(q);
        });
      }

      function setSelfRegViewMode(mode, render = true) {
        state.selfRegViewMode = mode === 'cards' ? 'cards' : 'table';
        const tblBtn = document.getElementById('selfRegModeTableBtn');
        const cardBtn = document.getElementById('selfRegModeCardBtn');
        const tblWrap = document.getElementById('selfRegTableWrapper');
        const cardWrap = document.getElementById('selfRegCardsContainer');
        if (tblBtn && cardBtn) {
          if (state.selfRegViewMode === 'cards') {
            cardBtn.className = 'app-btn-sm btn-active-emerald';
            tblBtn.className = 'app-btn-sm border border-transparent text-slate-600';
          } else {
            tblBtn.className = 'app-btn-sm btn-active-emerald';
            cardBtn.className = 'app-btn-sm border border-transparent text-slate-600';
          }
        }
        if (!render) return;
        const hasRows = (getFilteredSelfRegistrations().length > 0);
        if (tblWrap) tblWrap.classList.toggle('hidden', !hasRows || state.selfRegViewMode !== 'table');
        if (cardWrap) cardWrap.classList.toggle('hidden', !hasRows || state.selfRegViewMode !== 'cards');
      }

      function renderSelfRegistrationsView() {
        if (state.currentTab !== 'self-registrations') return;
        const tbody = document.getElementById('selfRegTableBody');
        const cardsEl = document.getElementById('selfRegCardsContainer');
        const wrapper = document.getElementById('selfRegTableWrapper');
        const noMsg = document.getElementById('noSelfRegMsg');
        if (!tbody || !wrapper || !noMsg) return;

        const filtered = getFilteredSelfRegistrations();
        const { rows: pageList } = getListPage('selfRegPaginationBar', filtered, renderSelfRegistrationsView);
        if (!filtered.length) {
          tbody.innerHTML = '';
          if (cardsEl) cardsEl.innerHTML = '';
          wrapper.classList.add('hidden');
          if (cardsEl) cardsEl.classList.add('hidden');
          noMsg.classList.remove('hidden');
          return;
        }
        noMsg.classList.add('hidden');
        wrapper.classList.toggle('hidden', state.selfRegViewMode !== 'table');
        if (cardsEl) cardsEl.classList.toggle('hidden', state.selfRegViewMode !== 'cards');

        const buildMenuAttr = r => {
          const ridStr = String(r.id ?? '');
          const actions = [
            { action: 'selfreg-read', id: ridStr, label: 'عرض للقراءة', type: 'view' },
            { action: 'selfreg-edit', id: ridStr, label: 'تعديل', type: 'edit' }
          ];
          if (state.role === 'admin') actions.push({ action: 'selfreg-delete', id: ridStr, label: 'حذف', type: 'delete' });
          return encodeURIComponent(JSON.stringify(actions));
        };

        const dotsSvg = '<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M10 6a1.75 1.75 0 110-3.5 1.75 1.75 0 010 3.5zm0 5.75a1.75 1.75 0 110-3.5 1.75 1.75 0 010 3.5zm0 5.75a1.75 1.75 0 110-3.5 1.75 1.75 0 010 3.5z"/></svg>';

        const showTable = state.selfRegViewMode === 'table';
        tbody.innerHTML = showTable ? pageList.map(r => {
          const menuData = buildMenuAttr(r);

          return `<tr class="hover:bg-slate-50/70 transition-colors">
            <td class="p-3.5 font-semibold text-slate-900"><div><span>${escapeHtml(r.fullName || '-')}</span></div></td>
            <td class="p-3.5 font-bold num-en text-slate-900">${escapeHtml(toEnDigits(r.nationalId || '-'))}</td>
            <td class="p-3.5 num-en text-slate-700">${escapeHtml(formatIsoDate(r.dob) || '-')}</td>
            <td class="p-3.5 num-en text-slate-800">${escapeHtml(toEnDigits(r.phone || '-'))}</td>
            <td class="p-3.5 text-center">
              <button type="button" data-menu-actions="${menuData}" aria-label="خيارات الطلب" class="inline-flex items-center justify-center p-2.5 rounded-xl text-slate-600 hover:bg-slate-100 transition">${dotsSvg}</button>
            </td>
          </tr>`;
        }).join('') : '';

        if (cardsEl) {
          cardsEl.innerHTML = !showTable ? pageList.map(r => {
            const menuData = buildMenuAttr(r);

            return `<div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-bold text-base text-slate-900">${escapeHtml(r.fullName || '-')}</span>
                </div>
                <div class="text-sm text-slate-700 space-y-1">
                  <div><span class="text-slate-500">رقم الهوية:</span> <span class="font-bold num-en text-slate-900">${escapeHtml(toEnDigits(r.nationalId || '-'))}</span></div>
                  <div><span class="text-slate-500">تاريخ الميلاد:</span> <span class="num-en text-slate-800">${escapeHtml(formatIsoDate(r.dob) || '-')}</span></div>
                  <div><span class="text-slate-500">رقم الهاتف:</span> <span class="num-en text-slate-800">${escapeHtml(toEnDigits(r.phone || '-'))}</span></div>
                </div>
              </div>
              <div class="shrink-0 flex items-start justify-end pl-1">
                <button type="button" data-menu-actions="${menuData}" aria-label="خيارات الطلب" class="inline-flex items-center justify-center p-2.5 -m-1 rounded-xl text-slate-600 hover:bg-slate-100 transition">${dotsSvg}</button>
              </div>
            </div>`;
          }).join('') : '';
        }
      }

      function openSelfRegFamilyModal(id) {
        const r = (state.selfRegistrations || []).find(x => String(x.id) === String(id));
        if (!r) return;
        renderFamilyModal(r);
      }

      function renderFamilyModal(r, beneficiary = null) {
        document.getElementById('registrantDbUpdateReview')?.remove();
        document.getElementById('selfRegFamilyTitle').textContent = `أفراد الأسرة والأبناء — ${r.fullName || ''}`;
        document.getElementById('selfRegFamilySubtitle').textContent = `رقم الهوية: ${toEnDigits(r.nationalId || '-')} | عدد أفراد الأسرة المسجل: ${toEnDigits(String(r.familyCount || 0))}`;

        const spouseBox = document.getElementById('selfRegSpouseBox');
        const spouseDetails = document.getElementById('selfRegSpouseDetails');
        const spouseParts = [
          r.spouseName ? `الاسم: ${r.spouseName}` : '',
          r.spouseNationalId ? `رقم الهوية: ${toEnDigits(r.spouseNationalId)}` : '',
          r.spousePhone ? `الهاتف: ${toEnDigits(r.spousePhone)}` : ''
        ].filter(Boolean);
        if (spouseParts.length) {
          spouseBox.classList.remove('hidden');
          spouseDetails.textContent = spouseParts.join(' | ');
        } else {
          spouseBox.classList.add('hidden');
        }

        const listEl = document.getElementById('selfRegFamilyList');
        const selKidsBox = document.getElementById('selfRegSelectedChildrenBox');
        const selKidsList = document.getElementById('selfRegSelectedChildrenList');
        const selKids = normalizeChildrenArr(r.selectedChildren);
        if (selKidsBox && selKidsList) {
          if (selKids.length) {
            selKidsBox.classList.remove('hidden');
            selKidsList.innerHTML = selKids.map(c => {
              const nm = c.full_name || c.fullName || c.name || '-';
              const idStr = toEnDigits(c.national_id || c.nationalId || '');
              const dobStr = toEnDigits(c.dob || c.birth_date || '');
              return `<span class="px-2.5 py-1 rounded-lg border border-emerald-400 bg-white text-emerald-900 font-semibold">${escapeHtml(nm)}${idStr ? ` (<span class="num-en">${escapeHtml(idStr)}</span>)` : ''}${dobStr ? ` · <span class="num-en">${escapeHtml(dobStr)}</span>` : ''}</span>`;
            }).join('');
          } else {
            selKidsBox.classList.add('hidden');
            selKidsList.innerHTML = '';
          }
        }
        const members = Array.isArray(r.familyMembers) ? r.familyMembers : [];
        renderPagedMarkup('familyPaginationBar', listEl, members, (page, startIndex) => !page.length ?
          '<div class="p-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-slate-200">لا توجد بيانات لأفراد الأسرة أو الأبناء في هذا الطلب.</div>' : `<div class="max-w-full overflow-x-auto border border-slate-200 rounded-xl"><table class="w-full text-right text-xs"><thead class="bg-slate-50 text-slate-700 font-bold border-b border-slate-200"><tr><th class="p-2.5">#</th><th class="p-2.5">الاسم</th><th class="p-2.5">صلة القرابة</th><th class="p-2.5">رقم الهوية</th><th class="p-2.5">تاريخ الميلاد / العمر</th><th class="p-2.5">الوضع الصحي / ملاحظات</th></tr></thead><tbody class="divide-y divide-slate-100">${page.map((m, idx) => {
            const obj = (m && typeof m === 'object') ? m : { name: String(m || '') };
            const name = obj.full_name || obj.fullName || obj.name || '-';
            const rel = obj.relation || obj.relationship || obj.kinship || '-';
            const nid = toEnDigits(obj.national_id || obj.nationalId || '-');
            const dobAge = toEnDigits(obj.dob || obj.birth_date || (obj.age !== undefined && obj.age !== '' ? `${obj.age} سنة` : '-'));
            const health = obj.health_status || obj.healthStatus || obj.health || obj.notes || '-';
            return `<tr><td class="p-2.5 num-en text-slate-500">${startIndex + idx + 1}</td><td class="p-2.5 font-semibold text-slate-900">${escapeHtml(name)}</td><td class="p-2.5 text-slate-700">${escapeHtml(rel)}</td><td class="p-2.5 num-en text-slate-700">${escapeHtml(nid)}</td><td class="p-2.5 num-en text-slate-700">${escapeHtml(dobAge)}</td><td class="p-2.5 text-slate-600">${escapeHtml(health)}</td></tr>`;
          }).join('')}</tbody></table></div>`, selfRegPickerKey(r));
        if (beneficiary?.pendingDbUpdate && canApproveRegistrantUpdate(beneficiary)) {
          listEl.before(renderRegistrantDbUpdateReview(beneficiary));
        }
        openModal('selfRegFamilyModal');
      }

      function syncSelfRegWhatsappLink() {
        const link = document.getElementById('selfRegWhatsappLink');
        const input = document.getElementById('selfRegEditWhatsapp');
        if (!link || !input) return;
        let digits = toEnDigits(input.value || '').replace(/[^\d]/g, '');
        if (digits.startsWith('05') && digits.length === 10) digits = '970' + digits.slice(1);
        else if (digits.startsWith('00')) digits = digits.slice(2);
        if (digits.length >= 7) {
          link.href = `https://wa.me/${digits}`;
          link.classList.remove('hidden');
        } else {
          link.href = '#';
          link.classList.add('hidden');
        }
      }

      function toggleSelfRegSpouseSection() {
        const sel = document.getElementById('selfRegEditMaritalStatus');
        const sec = document.getElementById('selfRegEditSpouseSection');
        if (!sel || !sec) return;
        const val = (sel.value || '').trim();
        const isMarried = val.includes('متزوج');
        sec.classList.toggle('hidden', !isMarried);
      }

      function toggleSelfRegHealthDetails() {
        const checked = document.querySelector('input[name="selfRegHealthRadio"]:checked');
        const wrap = document.getElementById('selfRegEditHealthDetailsWrap');
        if (!wrap) return;
        wrap.classList.toggle('hidden', !checked || checked.value === 'سليم');
      }

      function addSelfRegMemberRow(member = {}) {
        const listEl = document.getElementById('selfRegEditFamilyMembersList');
        const hintEl = document.getElementById('selfRegNoMembersHint');
        if (!listEl) return;
        const row = document.createElement('div');
        row.className = 'selfreg-member-row p-3.5 rounded-xl border border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-12 gap-3 items-end';
        const nameVal = member.full_name || member.fullName || member.name || '';
        const nidVal = toEnDigits(member.national_id || member.nationalId || '');
        const dobVal = formatIsoDate(member.dob || member.birth_date);
        row.innerHTML = `
          <div class="sm:col-span-4">
            <label class="app-label">الاسم الكامل</label>
            <input type="text" class="app-input selfreg-m-name" value="${escapeHtml(nameVal)}" placeholder="اسم الفرد">
          </div>
          <div class="sm:col-span-3">
            <label class="app-label">رقم الهوية (9 أرقام)</label>
            <input type="text" inputmode="numeric" maxlength="15" class="app-input num-en selfreg-m-nid" value="${escapeHtml(nidVal)}" placeholder="400000000">
          </div>
          <div class="sm:col-span-4">
            <label class="app-label">تاريخ الميلاد</label>
            <input type="hidden" class="split-date-input selfreg-m-dob" data-year-min="1930" data-year-max="2026" value="${escapeHtml(dobVal)}">
          </div>
          <div class="sm:col-span-1 flex justify-end">
            <button type="button" class="selfreg-m-del app-btn-sm border border-rose-400 text-rose-700 w-full sm:w-auto">حذف</button>
          </div>
        `;
        listEl.appendChild(row);
        if (typeof window.__tamkeenInitSplitDates === 'function') window.__tamkeenInitSplitDates(row);
        if (hintEl) hintEl.classList.add('hidden');
      }

      function renderSelfRegEditFields(r) {
        document.getElementById('selfRegEditId').value = String(r.id);
        const typeBadge = document.getElementById('selfRegCardTypeBadge');
        if (typeBadge) typeBadge.classList.toggle('hidden', (r.requestType || r.request_type) !== 'update');

        document.getElementById('selfRegEditNationalId').value = toEnDigits(r.nationalId || '');
        document.getElementById('selfRegEditFullName').value = r.fullName || '';
        document.getElementById('selfRegEditDob').value = formatIsoDate(r.dob);
        document.getElementById('selfRegEditPhone').value = toEnDigits(r.phone || '');
        document.getElementById('selfRegEditWhatsapp').value = toEnDigits(r.whatsapp || '');
        syncSelfRegWhatsappLink();

        const mSel = document.getElementById('selfRegEditMaritalStatus');
        const rawMarital = (r.maritalStatus || '').trim();
        let mappedMarital = rawMarital;
        if (rawMarital === 'متزوج' || rawMarital === 'متزوجة') mappedMarital = 'متزوج/متزوجة';
        else if (rawMarital === 'أعزب' || rawMarital === 'عزباء') mappedMarital = 'أعزب/عزباء';
        else if (rawMarital === 'أرمل' || rawMarital === 'أرملة') mappedMarital = 'أرمل/أرملة';
        else if (rawMarital === 'مطلق' || rawMarital === 'مطلقة') mappedMarital = 'مطلق/مطلقة';
        else if (rawMarital === 'مهجور' || rawMarital === 'مهجورة') mappedMarital = 'مهجور/ة';
        if (mappedMarital && !Array.from(mSel.options).some(o => o.value === mappedMarital)) {
          const opt = document.createElement('option');
          opt.value = mappedMarital; opt.textContent = mappedMarital;
          mSel.appendChild(opt);
        }
        mSel.value = mappedMarital;
        toggleSelfRegSpouseSection();

        document.getElementById('selfRegEditSpouseName').value = r.spouseName || '';
        document.getElementById('selfRegEditSpouseNationalId').value = toEnDigits(r.spouseNationalId || '');
        document.getElementById('selfRegEditSpouseDob').value = formatIsoDate(r.spouseDob);
        document.getElementById('selfRegEditSpousePhone').value = toEnDigits(r.spousePhone || '');
        document.getElementById('selfRegEditFamilyCount').value = r.familyCount !== '' && r.familyCount != null ? toEnDigits(String(r.familyCount)) : '';

        const listEl = document.getElementById('selfRegEditFamilyMembersList');
        const hintEl = document.getElementById('selfRegNoMembersHint');
        listEl.innerHTML = '';
        const members = Array.isArray(r.familyMembers) ? r.familyMembers : [];
        if (members.length) {
          members.forEach(m => addSelfRegMemberRow(m));
          if (hintEl) hintEl.classList.add('hidden');
        } else {
          if (hintEl) hintEl.classList.remove('hidden');
        }

        const rawHealth = (r.healthStatus || '').trim();
        const isHealthy = !rawHealth || rawHealth === 'سليم' || rawHealth === 'سليم والحمد لله';
        const radios = document.querySelectorAll('input[name="selfRegHealthRadio"]');
        radios.forEach(rad => { rad.checked = isHealthy ? (rad.value === 'سليم') : (rad.value !== 'سليم'); });
        document.getElementById('selfRegEditHealthDetails').value = r.healthDetails || (!isHealthy ? rawHealth : '');
        toggleSelfRegHealthDetails();

        document.getElementById('selfRegEditAddress').value = r.address || '';
        document.getElementById('selfRegEditNotes').value = r.notes || '';

      }

      function setSelfRegReadOnly(readOnly) {
        const form = document.getElementById('selfRegEditForm');
        form.dataset.readOnly = String(readOnly);
        form.querySelectorAll('input, select, textarea, button').forEach(control => {
          control.disabled = readOnly;
        });
        const saveButton = document.getElementById('selfRegSaveChangesBtn');
        saveButton.hidden = readOnly;
        saveButton.disabled = readOnly;
      }

      function openSelfRegEditModal(id, { readOnly = false } = {}) {
        const r = state.selfRegistrations.find(row => String(row.id) === String(id));
        if (!r) return;
        shared.selfRegCardSnapshot = structuredClone(r);
        renderSelfRegEditFields(shared.selfRegCardSnapshot);
        setSelfRegReadOnly(readOnly);
        openModal('selfRegEditModal');
        const overlay = document.getElementById('selfRegEditModal');
        overlay.scrollTop = 0;
        overlay.querySelector('[data-close-modal]').focus({ preventScroll: true });
      }

      async function saveSelfRegEditForm(e) {
        e.preventDefault();
        const form = document.getElementById('selfRegEditForm');
        const saveBtn = document.getElementById('selfRegSaveChangesBtn');
        if (!shared.selfRegCardSnapshot || form.dataset.readOnly === 'true' || saveBtn.disabled || !form.reportValidity()) return;
        const id = document.getElementById('selfRegEditId').value;
        const current = state.selfRegistrations.find(row => String(row.id) === id);
        if (!current) return;
        const r = { ...current };

        r.nationalId = toEnDigits(document.getElementById('selfRegEditNationalId').value).trim();
        r.fullName = document.getElementById('selfRegEditFullName').value.trim();
        r.dob = formatIsoDate(document.getElementById('selfRegEditDob').value);
        r.phone = toEnDigits(document.getElementById('selfRegEditPhone').value).trim();
        r.whatsapp = toEnDigits(document.getElementById('selfRegEditWhatsapp').value).trim();
        r.maritalStatus = document.getElementById('selfRegEditMaritalStatus').value.trim();
        r.spouseName = document.getElementById('selfRegEditSpouseName').value.trim();
        r.spouseNationalId = toEnDigits(document.getElementById('selfRegEditSpouseNationalId').value).trim();
        r.spouseDob = formatIsoDate(document.getElementById('selfRegEditSpouseDob').value);
        r.spousePhone = toEnDigits(document.getElementById('selfRegEditSpousePhone').value).trim();

        const fcRaw = document.getElementById('selfRegEditFamilyCount').value.trim();
        r.familyCount = fcRaw !== '' ? parseInt(toEnDigits(fcRaw), 10) : '';

        const memberRows = Array.from(document.querySelectorAll('#selfRegEditFamilyMembersList .selfreg-member-row'));
        r.familyMembers = memberRows.map(row => ({
          full_name: row.querySelector('.selfreg-m-name')?.value.trim() || '',
          national_id: toEnDigits(row.querySelector('.selfreg-m-nid')?.value || '').trim(),
          dob: formatIsoDate(row.querySelector('.selfreg-m-dob')?.value)
        })).filter(m => m.full_name || m.national_id || m.dob);

        const healthChecked = document.querySelector('input[name="selfRegHealthRadio"]:checked');
        r.healthStatus = healthChecked ? healthChecked.value : 'سليم';
        r.healthDetails = r.healthStatus === 'سليم' ? '' : (document.getElementById('selfRegEditHealthDetails').value.trim());
        r.address = document.getElementById('selfRegEditAddress').value.trim();
        r.notes = document.getElementById('selfRegEditNotes').value.trim();
        r.updatedAt = nowDateTimeEn();

        const snapshot = shared.selfRegCardSnapshot;
        saveBtn.disabled = true;
        try {
          if (!await syncRecordToCloud('self_registrations', r, 'id')) {
            showToast('تعذر جدولة حفظ بطاقة الأسرة. يرجى المحاولة مرة أخرى.', false);
            return;
          }
          const index = state.selfRegistrations.findIndex(row => String(row.id) === id);
          if (index !== -1) state.selfRegistrations[index] = r;
          recordAuditLog('update', 'self_registrations', r.id, `تعديل بطاقة طلب التسجيل الذاتي: ${r.fullName} (${r.nationalId})`);
          if (shared.selfRegCardSnapshot === snapshot) closeModal('selfRegEditModal');
          refreshAllViews();
          showToast('تم حفظ تعديلات بطاقة الأسرة وجدولة مزامنتها');
        } finally {
          if (shared.selfRegCardSnapshot === snapshot) saveBtn.disabled = false;
        }
      }

      // Staff requests
      const FIELD_LABELS_AR = {
        nationalId: 'رقم الهوية', fullName: 'الاسم الكامل', phone: 'رقم الهاتف', dob: 'تاريخ الميلاد',
        maritalStatus: 'الحالة الاجتماعية', familyCount: 'أفراد الأسرة', education: 'المستوى التعليمي',
        address: 'العنوان', healthStatus: 'الوضع الصحي', notes: 'ملاحظات', photoImg: 'الصورة الشخصية',
        difficultyLevel: 'درجة الصعوبة'
      };

      function renderApprovalsView() {
        if (state.currentTab !== 'approvals') return;
        const container = document.getElementById('approvalsListContainer');
        const noMsg = document.getElementById('noApprovalsMsg');
        const filter = document.getElementById('approvalsStatusFilter').value;
        const list = state.pendingRequests.filter(r => r.requestType !== 'employee_note' && (filter === 'all' || r.status === filter));
        noMsg.classList.toggle('hidden', list.length > 0);
        const REQ_TYPE_META = {
          create: { label: 'إضافة مستفيد جديد', cls: 'border-emerald-300 text-emerald-800' },
          update: { label: 'تعديل بيانات مستفيد / حالة', cls: 'border-sky-300 text-sky-800' },
          add_to_needy: { label: 'إدراج أفراد في الحالات', cls: 'border-rose-300 text-rose-800' },
          add_to_aid: { label: 'ترشيح / إدراج في المساعدات', cls: 'border-sky-300 text-sky-800' },
          add_to_training: { label: 'ترشيح / إدراج في التدريب', cls: 'border-amber-300 text-amber-800' },
          add_donor: { label: 'إضافة مانح', cls: 'border-purple-300 text-purple-800' }
        };
        renderPagedMarkup('approvalsPaginationBar', container, list, page => page.map(req => {
          const meta = REQ_TYPE_META[req.requestType] || REQ_TYPE_META.update;
          const statusLabel = req.status === 'pending' ? 'قيد المراجعة' : (req.status === 'approved' ? 'معتمد' : 'مرفوض');
          const statusCls = req.status === 'pending' ? 'border-amber-400 text-amber-800' : (req.status === 'approved' ? 'border-emerald-400 text-emerald-800' : 'border-rose-400 text-rose-800');
          const oldD = req.oldData || {};
          const newD = req.newData || {};
          let titleLine = '';
          let diffHtml = '';

          if (req.requestType === 'add_donor') {
            titleLine = escapeHtml(newD.name || 'مانح جديد');
            diffHtml = `<div class="p-3 rounded-xl border border-purple-200 bg-purple-50/40 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div><span class="text-slate-500 block">الاسم:</span><span>${escapeHtml(newD.name || '-')}</span></div>
              <div><span class="text-slate-500 block">النوع:</span><span>${escapeHtml(newD.type || '-')}</span></div>
              <div><span class="text-slate-500 block">الهاتف:</span><span class="num-en">${escapeHtml(newD.phone || '-')}</span></div>
              <div><span class="text-slate-500 block">العنوان:</span><span>${escapeHtml(newD.address || '-')}</span></div>
            </div>`;
          } else if (req.requestType === 'add_to_needy') {
            const ids = Array.isArray(newD.nationalIds) ? newD.nationalIds : [];
            const names = ids.map(nid => {
              const b = state.beneficiaries.find(x => x.nationalId === nid);
              return b ? `${b.fullName} (${nid})` : nid;
            });
            titleLine = `إدراج (${toEnDigits(String(ids.length))}) أسرة في الحالات — ${escapeHtml(newD.difficultyLevel || 'غير محدد')}`;
            diffHtml = `<div class="p-3 rounded-xl border border-rose-200 bg-rose-50/40 space-y-1.5 text-xs">
              <div><span class="text-slate-500">درجة الصعوبة المقترحة:</span> <strong class="text-rose-800">${escapeHtml(newD.difficultyLevel || 'غير محدد')}</strong></div>
              <div><span class="text-slate-500">الأفراد المحددين:</span> <span class="text-slate-800 num-en">${escapeHtml(names.join('، ') || '-')}</span></div>
            </div>`;
          } else if (req.requestType === 'add_to_aid') {
            const ids = Array.isArray(newD.nationalIds) ? newD.nationalIds : [];
            const names = ids.map(nid => {
              const b = state.beneficiaries.find(x => x.nationalId === nid);
              return b ? `${b.fullName} (${nid})` : nid;
            });
            titleLine = `ترشيح (${toEnDigits(String(ids.length))}) مستفيد لمساعدة: ${escapeHtml(newD.description || '-')}`;
            diffHtml = `<div class="p-3 rounded-xl border border-sky-200 bg-sky-50/40 space-y-1.5 text-xs">
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div><span class="text-slate-500 block">التفاصيل:</span><span>${escapeHtml(newD.description || '-')}</span></div>
                <div><span class="text-slate-500 block">النوع:</span><span>${escapeHtml(newD.type || '-')}</span></div>
                <div><span class="text-slate-500 block">القيمة / الكمية:</span><span class="num-en">${escapeHtml(newD.amount || '-')}</span></div>
                <div><span class="text-slate-500 block">التاريخ:</span><span class="num-en">${escapeHtml(newD.date || '-')}</span></div>
              </div>
              <div><span class="text-slate-500">المرشحون (${toEnDigits(String(ids.length))}):</span> <span class="text-slate-800 num-en">${escapeHtml(names.join('، ') || '-')}</span></div>
            </div>`;
          } else if (req.requestType === 'add_to_training') {
            const ids = Array.isArray(newD.nationalIds) ? newD.nationalIds : [];
            const names = ids.map(nid => {
              const b = state.beneficiaries.find(x => x.nationalId === nid);
              return b ? `${b.fullName} (${nid})` : nid;
            });
            titleLine = `ترشيح (${toEnDigits(String(ids.length))}) متدرب لتدريب: ${escapeHtml(newD.title || '-')}`;
            diffHtml = `<div class="p-3 rounded-xl border border-amber-200 bg-amber-50/40 space-y-1.5 text-xs">
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div><span class="text-slate-500 block">التدريب:</span><span>${escapeHtml(newD.title || '-')}</span></div>
                <div><span class="text-slate-500 block">المدرب:</span><span>${escapeHtml(newD.trainer || '-')}</span></div>
                <div><span class="text-slate-500 block">التاريخ:</span><span class="num-en">${escapeHtml(newD.date || '-')}</span></div>
                <div><span class="text-slate-500 block">الوضع:</span><span>${newD.existingWorkshopId ? 'إلحاق بتدريب قائم' : 'برنامج تدريب جديد'}</span></div>
              </div>
              <div><span class="text-slate-500">المرشحون (${toEnDigits(String(ids.length))}):</span> <span class="text-slate-800 num-en">${escapeHtml(names.join('، ') || '-')}</span></div>
            </div>`;
          } else {
            const isCreate = req.requestType === 'create';
            const keys = ['fullName', 'phone', 'dob', 'maritalStatus', 'familyCount', 'education', 'address', 'healthStatus', 'notes', 'difficultyLevel'].filter(k => k !== 'difficultyLevel' || oldD.difficultyLevel !== undefined || newD.difficultyLevel !== undefined);
            titleLine = `${escapeHtml(newD.fullName || req.nationalId)} <span class="num-en text-slate-500">(${escapeHtml(req.nationalId)})</span>`;
            if (isCreate) {
              diffHtml = `<div class="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                <div><span class="text-slate-400 block">رقم الهوية:</span><span class="num-en">${escapeHtml(newD.nationalId || '')}</span></div>
                ${keys.map(k => `<div><span class="text-slate-400 block">${escapeHtml(FIELD_LABELS_AR[k])}:</span><span class="${k==='phone'||k==='dob'||k==='familyCount'?'num-en':''}">${escapeHtml(String(newD[k] || '-'))}</span></div>`).join('')}
              </div>`;
            } else {
              diffHtml = `<div class="max-w-full overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full text-right text-xs">
                  <thead class="text-slate-700 border-b border-slate-200">
                    <tr><th class="p-2">الحقل</th><th class="p-2">البيانات القديمة</th><th class="p-2">البيانات الجديدة المقترحة</th></tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    ${keys.map(k => {
                      const ov = String(oldD[k] ?? '');
                      const nv = String(newD[k] ?? '');
                      const changed = ov !== nv;
                      return `<tr class="${changed ? 'bg-amber-50/70' : ''}">
                        <td class="p-2 text-slate-600">${escapeHtml(FIELD_LABELS_AR[k])}</td>
                        <td class="p-2 text-slate-500 ${k==='phone'||k==='dob'||k==='familyCount'?'num-en':''}">${escapeHtml(ov || '-')}</td>
                        <td class="p-2 ${changed ? 'text-emerald-800' : 'text-slate-700'} ${k==='phone'||k==='dob'||k==='familyCount'?'num-en':''}">${escapeHtml(nv || '-')} ${changed ? '<span class="text-[10px] text-amber-700">(تعديل)</span>' : ''}</td>
                      </tr>`;
                    }).join('')}
                  </tbody>
                </table>
              </div>`;
            }
          }

          return `
            <div class="bg-white p-4 rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 shadow-sm space-y-3 text-xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="space-y-0.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full border text-[11px] ${meta.cls}">${meta.label}</span>
                    <span class="text-slate-900 text-sm">${titleLine}</span>
                  </div>
                  <p class="text-[11px] text-slate-500 num-en">أُرسل بواسطة: ${escapeHtml(req.submittedByName)} | التاريخ: ${escapeHtml(req.submittedAt)}</p>
                </div>
                <span class="px-2.5 py-1 rounded-full border text-[11px] ${statusCls}">${statusLabel}</span>
              </div>
              ${diffHtml}
              ${req.status === 'pending' ? `
                <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                  <button type="button" data-action="reject-request" data-id="${escapeHtml(req.id)}" class="app-btn-sm border border-rose-500 text-rose-700">رفض الطلب</button>
                  <button type="button" data-action="approve-request" data-id="${escapeHtml(req.id)}" class="app-btn-sm border border-emerald-600 text-emerald-700">اعتماد وموافقة</button>
                </div>` : `
                <p class="text-[11px] text-slate-500 num-en">تمت المراجعة بواسطة: ${escapeHtml(req.reviewedByName || '-')} | ${escapeHtml(req.reviewedAt || '-')}</p>
              `}
            </div>`;
        }).join(''));
      }

      async function approvePendingRequest(reqId) {
        if (state.role !== 'admin') return;
        const req = state.pendingRequests.find(r => r.id === reqId && r.requestType !== 'employee_note');
        if (!req || req.status !== 'pending') return;
        const now = nowDateTimeEn();
        const nd = req.newData || {};
        const managerId = req.managerId || getActiveManagerId();
        const target = { nationalId: req.nationalId, managerId };
        if (req.requestType === 'create' || (req.requestType === 'update' && !registrantInWorkspace(req.nationalId, managerId))) {
          const generation = shared.authGeneration;
          try {
            const status = (await checkRegistrantRows([target])).get(selfRegPickerKey(target));
            if (generation !== shared.authGeneration || req.status !== 'pending') return;
            if (status !== 'new') { showToast(registrationConflictMessage(status), false); return; }
          } catch {
            if (generation === shared.authGeneration) showToast('تعذر فحص تكرار رقم الهوية', false);
            return;
          }
        }

        if (req.requestType === 'add_donor') {
          if (nd && nd.name && !state.donors.some(d => d.id === nd.id)) {
            state.donors.push(nd);
            shared.syncDonorDropdowns();
          }
          recordAuditLog('اعتماد طلب', 'المانحين', nd.id || req.id, `اعتماد إضافة المانح (${nd.name || '-'}) المرسل من ${req.submittedByName}`);
        } else if (req.requestType === 'add_to_needy') {
          const ids = Array.isArray(nd.nationalIds) ? nd.nationalIds : [];
          const level = nd.difficultyLevel || '';
          const existing = new Set(state.needyFamilies.map(n => n.nationalId));
          ids.forEach(nid => {
            if (!existing.has(nid)) {
              state.needyFamilies.push({ nationalId: nid, difficultyLevel: level, addedDate: todayISO() });
              existing.add(nid);
            } else {
              const found = state.needyFamilies.find(n => n.nationalId === nid);
              if (found && level) found.difficultyLevel = level;
            }
          });
          recordAuditLog('اعتماد طلب', 'الحالات', ids.join(','), `اعتماد إدراج (${toEnDigits(String(ids.length))}) أسرة في الحالات المرسل من ${req.submittedByName}`);
        } else if (req.requestType === 'add_to_aid') {
          const ids = Array.isArray(nd.nationalIds) ? nd.nationalIds : [];
          ids.forEach((nid, i) => {
            const b = state.beneficiaries.find(x => x.nationalId === nid);
            if (!b) return;
            state.aidRecords.push({
              id: `AID-${Date.now()}-${i}`,
              nationalId: b.nationalId,
              beneficiaryName: b.fullName,
              beneficiaryPhone: toEnDigits(b.phone || ''),
              type: nd.type || 'عينية',
              date: nd.date || todayISO(),
              aidName: nd.aidName || '',
              templateId: nd.templateId || '',
              description: nd.description || '',
              amount: nd.amount || '',
              staff: nd.staff || req.submittedByName,
              donorId: shared.resolveOrAddDonor(nd.donorId || ''),
              notes: nd.notes || ''
            });
          });
          shared.ensureAidInAddons(nd.aidName, nd.type, nd.date, nd.amount, nd.notes);
          recordAuditLog('اعتماد طلب', 'المساعدات', nd.description || '', `اعتماد ترشيح (${toEnDigits(String(ids.length))}) مستفيد لمساعدة (${nd.description || '-'}) المرسل من ${req.submittedByName}`);
        } else if (req.requestType === 'add_to_training') {
          const ids = Array.isArray(nd.nationalIds) ? nd.nationalIds : [];
          if (nd.existingWorkshopId) {
            const w = state.workshops.find(x => x.id === nd.existingWorkshopId);
            if (w) {
              const set = new Set(w.attendeeIds || []);
              ids.forEach(nid => set.add(nid));
              w.attendeeIds = Array.from(set);
              w.attendeeCount = w.attendeeIds.length;
            }
          } else {
            state.workshops.push({
              id: 'WS-' + Date.now(),
              title: nd.title || 'برنامج تدريب',
              trainer: nd.trainer || '-',
              date: nd.date || todayISO(),
              location: nd.location || 'قاعة الجمعية',
              donorId: shared.resolveOrAddDonor(nd.donorRaw || ''),
              attendeeCount: ids.length,
              attendeeIds: [...ids]
            });
          }
          shared.ensureWorkshopInAddons(nd.trainer, nd.location, nd.title);
          recordAuditLog('اعتماد طلب', 'التدريب', nd.title || '', `اعتماد ترشيح (${toEnDigits(String(ids.length))}) متدرب لتدريب (${nd.title || '-'}) المرسل من ${req.submittedByName}`);
        } else {
          const existingIdx = state.beneficiaries.indexOf(registrantInWorkspace(req.nationalId, managerId));
          if (existingIdx === -1) {
            state.beneficiaries.push({
              ...nd,
              ...target,
              isNewlyAdded: true,
              registrationPending: true,
              createdBy: req.submittedById,
              createdByName: req.submittedByName,
              createdAt: req.submittedAt,
              updatedBy: state.currentUser.id,
              updatedByName: state.currentUser.fullName,
              updatedAt: now
            });
            void syncRecordToCloud('beneficiaries', state.beneficiaries.at(-1), 'national_id');
          } else {
            const prev = state.beneficiaries[existingIdx];
            state.beneficiaries[existingIdx] = {
              ...prev,
              ...nd,
              createdBy: prev.createdBy || req.submittedById,
              createdByName: prev.createdByName || req.submittedByName,
              createdAt: prev.createdAt || req.submittedAt,
              updatedBy: req.submittedById || state.currentUser.id,
              updatedByName: req.submittedByName || state.currentUser.fullName,
              updatedAt: now
            };
            state.aidRecords.forEach(a => { if (selfRegPickerKey(a) === selfRegPickerKey(target)) a.beneficiaryName = nd.fullName; });
          }
          if (nd.difficultyLevel !== undefined) {
            const needyEntry = state.needyFamilies.find(n => n.nationalId === req.nationalId);
            if (needyEntry) needyEntry.difficultyLevel = nd.difficultyLevel;
          }
          recordAuditLog('اعتماد طلب', 'المسجلين', req.nationalId, `اعتماد طلب ${req.requestType === 'create' ? 'إضافة' : 'تعديل'} للمستفيد ${nd.fullName || req.nationalId} المرسل من ${req.submittedByName}`);
        }

        req.status = 'approved';
        req.reviewedByName = state.currentUser.fullName;
        req.reviewedAt = now;
        persistAll();
        refreshAllViews();
        showToast('تم اعتماد الطلب ودمج البيانات في السجل الرسمي بنجاح');
      }

      function rejectPendingRequest(reqId) {
        if (state.role !== 'admin') return;
        const req = state.pendingRequests.find(r => r.id === reqId && r.requestType !== 'employee_note');
        if (!req || req.status !== 'pending') return;
        const now = nowDateTimeEn();
        req.status = 'rejected';
        req.reviewedByName = state.currentUser.fullName;
        req.reviewedAt = now;
        syncRecordToCloud('pending_requests', {
          id: req.id, status: 'rejected', reviewed_by_name: req.reviewedByName, reviewed_at: req.reviewedAt
        }, 'id');
        recordAuditLog('رفض طلب', 'الطلبات المعلقة', req.nationalId, `رفض طلب ${req.requestType === 'create' ? 'إضافة' : 'تعديل'} المرسل من ${req.submittedByName}`);
        persistAll();
        refreshAllViews();
        showToast('تم رفض الطلب');
      }

      function renderMyRequestsView() {
        if (state.currentTab !== 'my-requests') return;
        const container = document.getElementById('myRequestsListContainer');
        const noMsg = document.getElementById('noMyRequestsMsg');
        const filter = document.getElementById('myReqStatusFilter').value;
        const myId = state.currentUser ? state.currentUser.id : '';
        const list = state.pendingRequests.filter(r => r.requestType !== 'employee_note' && r.submittedById === myId && (filter === 'all' || r.status === filter));
        const { rows: pageList } = getListPage('myRequestsPaginationBar', list, renderMyRequestsView);
        if (!list.length) {
          container.innerHTML = '';
          noMsg.classList.remove('hidden');
          return;
        }
        noMsg.classList.add('hidden');
        container.innerHTML = pageList.map(req => {
          const statusLabel = req.status === 'pending' ? 'قيد المراجعة' : (req.status === 'approved' ? 'مقبول' : 'مرفوض');
          const statusCls = req.status === 'pending' ? 'border-amber-400 text-amber-800' : (req.status === 'approved' ? 'border-emerald-400 text-emerald-800' : 'border-rose-400 text-rose-800');
          return `
            <div class="bg-white p-4 rounded-2xl border border-slate-200 border-t-4 border-t-sky-500 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <h4 class="text-sm text-slate-900">${
                  req.requestType === 'create' ? 'طلب إضافة مستفيد' :
                  req.requestType === 'add_to_needy' ? 'طلب إدراج في الحالات' :
                  req.requestType === 'add_to_aid' ? 'طلب ترشيح لمساعدة' :
                  req.requestType === 'add_to_training' ? 'طلب ترشيح لتدريب' :
                  req.requestType === 'add_donor' ? 'طلب إضافة مانح' :
                  'طلب تعديل بيانات'
                }: ${escapeHtml((req.newData && (req.newData.name || req.newData.noteTitle || req.newData.noteContent || req.newData.fullName || req.newData.description || req.newData.title || req.newData.difficultyLevel)) || req.nationalId)}</h4>
                <p class="text-[11px] text-slate-500 num-en mt-0.5">تاريخ الإرسال: ${escapeHtml(req.submittedAt)}${req.reviewedAt ? ` | تمت المراجعة: ${escapeHtml(req.reviewedAt)}` : ''}</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                ${req.status === 'pending' ? `
                  ${(req.requestType === 'create' || req.requestType === 'update') ? `<button type="button" data-action="edit-my-request" data-id="${escapeHtml(req.id)}" class="app-btn-sm border border-sky-500 text-sky-700">تعديل</button>` : ''}
                  <button type="button" data-action="delete-my-request" data-id="${escapeHtml(req.id)}" class="app-btn-sm border border-rose-500 text-rose-700">حذف / إلغاء</button>
                ` : ''}
                <span class="px-3 py-1 rounded-full border text-xs ${statusCls}">${statusLabel}</span>
              </div>
            </div>`;
        }).join('');
      }

      function openEmpNoteModal() {
        if (state.currentUser?.role !== 'employee') return;
        document.getElementById('empNoteForm').reset();
        openModal('empNoteModal');
      }

      function saveEmpNote() {
        const actor = state.currentUser;
        if (actor?.role !== 'employee') return false;
        const noteTitle = document.getElementById('empNoteTitle').value.trim();
        const noteContent = document.getElementById('empNoteContent').value.trim();
        if (!noteContent) {
          showToast('يرجى كتابة نص الرسالة قبل الإرسال', false);
          return false;
        }
        const managerId = getActiveManagerId();
        const manager = state.usersList.find(user => user.isActive !== false &&
          (user.managerId || 'main') === managerId &&
          user.role === (managerId === 'main' ? 'admin' : 'regional_manager'));
        appendBellMessage(createBellMessage(actor.id, actor.fullName, managerId, {
          noteTitle, noteContent, managerUserId: manager?.id || ''
        }));
        closeModal('empNoteCloseConfirmModal');
        closeModal('empNoteModal');
        showToast('تم إرسال الرسالة للإدارة');
        return true;
      }

      function requestCloseEmpNoteModal() {
        const curTitle = document.getElementById('empNoteTitle').value.trim();
        const curContent = document.getElementById('empNoteContent').value.trim();
        if (curTitle || curContent) {
          openModal('empNoteCloseConfirmModal');
        } else {
          closeModal('empNoteModal');
        }
      }

      function openPendingRequestForEdit(reqId) {
        const req = state.pendingRequests.find(r => r.id === reqId && r.requestType !== 'employee_note' && r.status === 'pending');
        if (!req) return;
        const d = req.newData || {};
        document.getElementById('beneficiaryForm').reset();

        const nidInput = document.getElementById('benNationalId');
                const benNeedyWrap = document.getElementById('benNeedyDifficultyWrap'), benNeedySel = document.getElementById('benNeedyDifficultySelect');
        if (benNeedyWrap) benNeedyWrap.classList.add('hidden');

        document.getElementById('beneficiaryModalTitle').textContent = 'تعديل الطلب المعلق';
        document.getElementById('benEditingRequestId').value = req.id;
        nidInput.value = d.nationalId || req.nationalId || '';
        nidInput.readOnly = req.requestType !== 'create';
        document.getElementById('benFullName').value = d.fullName || '';
        document.getElementById('benPhone').value = d.phone || '';
        document.getElementById('benDob').value = d.dob || '';
        document.getElementById('benMaritalStatus').value = d.maritalStatus || '';
        document.getElementById('benFamilyCount').value = d.familyCount || '';
        document.getElementById('benAddress').value = d.address || '';
        document.getElementById('benNotes').value = d.notes || '';

        if (d.difficultyLevel !== undefined && benNeedyWrap && benNeedySel) {
          benNeedySel.value = d.difficultyLevel || '';
          benNeedyWrap.classList.remove('hidden');
        }

        document.getElementById('benHealthStatus').value = (d.healthStatus && d.healthStatus !== '-') ? d.healthStatus : '';

        openModal('beneficiaryModal');
      }

      function requestDeleteMyPendingRequest(reqId) {
        const req = state.pendingRequests.find(r => r.id === reqId && r.requestType !== 'employee_note' && r.status === 'pending');
        if (!req) return;
        const label = (req.newData && req.newData.fullName) || req.nationalId;
        openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف الطلب المعلق الخاص بـ "${label}" نهائياً من قائمة الانتظار؟`, () => {
          state.pendingRequests = state.pendingRequests.filter(r => r.id !== reqId);
          deleteRecordFromCloud('pending_requests', 'id', reqId);
          recordAuditLog('حذف', 'الطلبات المعلقة', req.nationalId, `إلغاء طلب معلق للمستفيد (${label}) بواسطة الموظف`);
          persistAll();
          updatePendingBadges();
          renderMyRequestsView();
          showToast('تم حذف الطلب المعلق نهائياً');
        });
      }

      // Registry and transfer from citizen data
      function syncCreatorFilterDropdown() {
        if (state.currentTab !== 'beneficiaries') return;
        const sel = document.getElementById('benFilterCreatedBy');
        if (!sel) return;
        const prev = sel.value || 'all';
        const namesSet = new Set();
        state.beneficiaries.forEach(b => { if (b.createdByName) namesSet.add(b.createdByName); });
        state.usersList.forEach(u => { if (u.fullName) namesSet.add(u.fullName); });
        const names = Array.from(namesSet).sort((a, b) => a.localeCompare(b, 'ar'));
        sel.innerHTML = '<option value="all">كل المدخلين (الموظفين)</option>' +
          names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
        sel.value = (prev === 'all' || names.includes(prev)) ? prev : 'all';
      }

      function setBeneficiaryViewMode(mode, render = true) {
        state.benViewMode = mode;
        const tblBtn = document.getElementById('benViewTableBtn'), crdBtn = document.getElementById('benViewCardsBtn');
        if (mode === 'table') { tblBtn.className = 'app-btn-sm btn-active-teal'; crdBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        else { crdBtn.className = 'app-btn-sm btn-active-teal'; tblBtn.className = 'app-btn-sm border border-transparent text-slate-600'; }
        if (render) renderBeneficiaries();
      }

      function canUseSelfRegPicker() {
        return shared.selfRegPickerSession && canManageCitizenRequests() &&
          shared.selfRegPickerSession.userId === state.currentUser.id &&
          shared.selfRegPickerSession.managerId === getActiveManagerId();
      }

      function newestSelfRegistrationFirst(a, b) {
        return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) ||
          String(b.id).localeCompare(String(a.id), 'en', { numeric: true });
      }

      function newestDbRegistrationFirst(a, b) {
        return registrantVersionTime(b.updatedAt || b.createdAt) - registrantVersionTime(a.updatedAt || a.createdAt) ||
          newestSelfRegistrationFirst(a, b);
      }

      function selfRegPickerKey(row) {
        const nationalId = toEnDigits(row.nationalId).trim();
        return nationalId ? JSON.stringify([row.managerId || 'main', nationalId]) : '';
      }

      function getSelfRegPickerRecords(compare = newestSelfRegistrationFirst) {
        const records = new Map();
        for (const row of state.selfRegistrations) {
          const managerId = row.managerId || 'main';
          if (!isSuperAdmin() && managerId !== getActiveManagerId()) continue;
          const key = selfRegPickerKey(row);
          if (!key) continue;
          const previous = records.get(key);
          if (!previous || compare(row, previous) < 0) records.set(key, row);
        }
        return records;
      }

      function unregisteredPickerRecords() {
        const records = getSelfRegPickerRecords();
        for (const row of state.beneficiaries) records.delete(selfRegPickerKey(row));
        return records;
      }

      function updateSelfRegPickerCount() {
        const { selected, refreshing, saving, pageKeys, matchingKeys } = shared.selfRegPickerSession;
        const busy = refreshing || saving;
        const header = document.getElementById('selfRegPickerSelectPage');
        const pageCount = pageKeys.filter(key => selected.has(key)).length;
        header.checked = pageCount > 0 && pageCount === pageKeys.length;
        header.indeterminate = pageCount > 0 && pageCount < pageKeys.length;
        header.disabled = busy || !pageKeys.length;
        const all = document.getElementById('selfRegPickerSelectAll');
        all.disabled = busy || !matchingKeys.length;
        all.textContent = matchingKeys.length && matchingKeys.every(key => selected.has(key))
          ? 'إلغاء تحديد الكل' : 'تحديد الكل';
        for (const box of document.querySelectorAll('#selfRegPickerRows [data-selfreg-pick]')) {
          box.checked = selected.has(box.dataset.selfregPick);
          box.disabled = busy;
        }
        document.getElementById('selfRegPickerCount').textContent = String(selected.size);
        document.getElementById('selfRegPickerConfirmBtn').disabled = !selected.size || busy;
      }

      function toggleSelfRegPickerSelection(pageOnly, checked) {
        const session = shared.selfRegPickerSession;
        if (!canUseSelfRegPicker() || session.refreshing || session.saving) return;
        // Apply a pending live search before selecting across pages.
        if (session.search !== normAr(document.getElementById('selfRegPickerSearchInput').value)) renderSelfRegPicker();
        const keys = pageOnly ? session.pageKeys : session.matchingKeys;
        const select = pageOnly ? checked : !keys.every(key => session.selected.has(key));
        for (const key of keys) {
          if (select) session.selected.add(key);
          else session.selected.delete(key);
        }
        updateSelfRegPickerCount();
      }

      function renderSelfRegPicker() {
        const session = shared.selfRegPickerSession;
        const records = unregisteredPickerRecords();
        for (const key of session.selected) {
          if (!records.has(key)) session.selected.delete(key);
        }
        const search = normAr(document.getElementById('selfRegPickerSearchInput').value);
        const rows = [...records].filter(([, row]) => [row.fullName, row.nationalId, row.phone]
          .some(value => normAr(value).includes(search)));
        rows.sort(([, a], [, b]) => newestSelfRegistrationFirst(a, b));
        const status = document.getElementById('selfRegPickerStatus');
        status.textContent = session.refreshing ? 'جاري تحديث قاعدة البيانات…' : session.refreshFailed ? 'تعذر التحديث. تظهر البيانات المحفوظة على هذا الجهاز.' : '';
        status.classList.toggle('hidden', !status.textContent);
        const { rows: pageList } = getListPage('selfRegPickerPaginationBar', rows, renderSelfRegPicker);
        session.search = search;
        session.matchingKeys = rows.map(([key]) => key);
        session.pageKeys = pageList.map(([key]) => key);
        document.getElementById('selfRegPickerTotal').textContent = String(rows.length);
        document.getElementById('selfRegPickerRows').innerHTML = pageList.length ? pageList.map(([key, row]) => `
          <tr>
            <td class="p-2 text-center"><input type="checkbox" data-selfreg-pick="${escapeHtml(key)}" aria-label="اختيار ${escapeHtml(row.fullName || row.nationalId)}"></td>
            <td class="p-2 font-bold break-words">
              ${escapeHtml(row.fullName || '—')}
            </td>
            <td class="p-2 num-en whitespace-nowrap">${escapeHtml(row.nationalId)}</td>
            <td class="p-2 num-en whitespace-nowrap">${escapeHtml(row.phone || '—')}</td>
            <td class="p-2 text-center num-en">${escapeHtml(readFamilyCount(row) ?? '—')}</td>
          </tr>`).join('') : '<tr><td colspan="5" class="p-3 text-center text-slate-500">لا توجد نتائج</td></tr>';
        updateSelfRegPickerCount();
      }

      async function openSelfRegPicker() {
        if (!canManageCitizenRequests()) return;
        const session = {
          userId: state.currentUser.id, managerId: getActiveManagerId(),
          selected: new Set(), refreshing: Boolean(shared.cloudClient && navigator.onLine),
          saving: false, refreshFailed: false
        };
        shared.selfRegPickerSession = session;
        shared.listPages.delete(document.getElementById('selfRegPickerPaginationBar'));
        const searchInput = document.getElementById('selfRegPickerSearchInput');
        searchInput.value = '';
        renderSelfRegPicker();
        openModal('selfRegPickerModal');
        searchInput.focus();
        if (!session.refreshing) return;
        try {
          session.refreshFailed = !await syncFromCloud(['self_registrations', 'beneficiaries']);
        } catch (error) {
          session.refreshFailed = true;
          console.warn('Unable to refresh self registrations:', error);
        } finally {
          session.refreshing = false;
          if (shared.selfRegPickerSession === session && canUseSelfRegPicker()) renderSelfRegPicker();
        }
      }

      async function saveSelfRegPickerSelection() {
        if (!canUseSelfRegPicker()) return;
        const session = shared.selfRegPickerSession;
        if (!session.selected.size || session.refreshing || session.saving) return;
        session.saving = true;
        updateSelfRegPickerCount();

        const records = unregisteredPickerRecords();
        let selection;
        try {
          selection = await filterRegistrantImport([...session.selected].map(key => records.get(key)).filter(Boolean)
            .map(row => ({ ...row, sourceRegistrationId: row.id })));
        } catch (error) {
          session.saving = false;
          if (shared.selfRegPickerSession === session) {
            updateSelfRegPickerCount();
            showToast('تعذر التحقق من تكرار أرقام الهوية في السحابة', false);
          }
          return;
        }
        if (shared.selfRegPickerSession !== session || !canUseSelfRegPicker()) return;
        const registered = new Set(state.beneficiaries.map(selfRegPickerKey));
        const writes = [];
        for (const row of selection.accepted) {
          const key = selfRegPickerKey(row);
          const nationalId = toEnDigits(row.nationalId).trim();
          const managerId = row.managerId || 'main';
          if (registered.has(key)) continue;

          const beneficiary = {
            nationalId,
            fullName: row.fullName || '',
            phone: toEnDigits(row.phone).trim(),
            dob: formatIsoDate(row.dob),
            maritalStatus: row.maritalStatus || '',
            familyCount: readFamilyCount(row) ?? '',
            address: row.address || '',
            healthStatus: row.healthStatus || '',
            notes: row.notes || '',
            managerId,
            sourceRegistrationId: row.id,
            isNewlyAdded: true,
            registrationPending: true,
            createdAt: nowDateTimeEn(),
            updatedAt: nowDateTimeEn()
          };
          const fields = registrantDbFields(row, 'self_registrations');
          beneficiary.citizenFamily = Object.fromEntries(Object.entries(fields).filter(([key]) => key in registrantFamilyFields));
          beneficiary.reviewedDbVersions = { self_registrations: { updatedAt: row.updatedAt || '', key: registrantValueKey(fields) } };
          registered.add(key);
          state.beneficiaries.push(beneficiary);
          writes.push(syncRecordToCloud('beneficiaries', beneficiary, 'national_id'));
        }
        if (writes.length) {
          persistAll();
          refreshAllViews();
        }
        if (shared.selfRegPickerSession === session) closeModal('selfRegPickerModal');
        const queued = await Promise.all(writes);
        if (state.currentUser?.id !== session.userId) return;
        if (selection.conflict) {
          showToast(registrationConflictMessage(selection.conflict), false);
        } else if (queued.some(ok => !ok)) {
          showToast('حُفظ الاختيار محليًا وتعذرت جدولة مزامنة بعض السجلات', false);
        } else if (writes.length) {
          showToast(`تم حفظ ${writes.length} في سجل المسجلين`);
        } else {
          showToast('جميع الأشخاص المحددين مسجلون بالفعل.');
        }
      }

      function registrantIdBadge(row, classes) {
        const id = escapeHtml(row.nationalId);
        if (row.pendingDbUpdate) {
          return `<span class="${classes} text-orange-500 font-bold" style="color:#f97316" title="يوجد تحديث في قاعدة البيانات">${id}</span>`;
        }
        if (row.isNewlyAdded) {
          return `<span class="${classes} text-emerald-500 font-bold" style="color:#22c55e" title="أضيف حديثًا إلى السجل">${id}</span> <span class="text-xs font-bold text-emerald-700">جديد</span>`;
        }
        return `<span class="${classes} text-slate-800 font-extrabold">${id}</span>`;
      }

      function visibleRegistrantRows() {
        if (!state.currentUser) return [];
        const managerId = getActiveManagerId();
        return isSuperAdmin() ? state.beneficiaries : state.beneficiaries.filter(row => (row.managerId || 'main') === managerId);
      }

      function updateRegistrantCount(rows = visibleRegistrantRows()) {
        const counter = document.getElementById('mobileMenuRegistrantsCount');
        const count = String(rows.length);
        if (counter.textContent !== count) counter.textContent = count;
      }

      function renderBeneficiaries() {
        const visibleRegistrants = visibleRegistrantRows();
        updateRegistrantCount(visibleRegistrants);
        if (state.currentTab !== 'beneficiaries') return;
        const search = normAr(document.getElementById('beneficiarySearchInput').value || '');
        const filterCampaign = (document.getElementById('benFilterCampaign')?.value) || 'all';
        const filterHealth = document.getElementById('benFilterHealth').value;
        const filterEdu = (document.getElementById('benFilterEdu')?.value) || 'all';
        const filterCreator = (document.getElementById('benFilterCreatedBy') && document.getElementById('benFilterCreatedBy').value) || 'all';
        const manager = getManagerFilterValue('beneficiariesUserFilter');
        const minFam = parseInt(document.getElementById('benFilterFamilyMin').value, 10);
        const maxFam = parseInt(document.getElementById('benFilterFamilyMax').value, 10);

        const registrations = getSelfRegPickerRecords();
        const countFor = beneficiary => readFamilyCount(beneficiary) ??
          (beneficiary.pendingDbUpdate ? null : readFamilyCount(registrations.get(selfRegPickerKey(beneficiary))));
        const filtered = visibleRegistrants.filter(b => {
          if (manager && String(b.managerId || 'main') !== manager) return false;
          const matchSearch = !search || normAr(b.nationalId).includes(search) || normAr(b.fullName).includes(search) ||
            (b.phone && normAr(b.phone).includes(search)) || (b.address && normAr(b.address).includes(search)) ||
            (b.healthStatus && normAr(b.healthStatus).includes(search)) || (b.education && normAr(b.education).includes(search));
          if (!matchSearch) return false;
          if (filterCampaign !== 'all') {
            const cList = normalizeCampaigns(b.campaigns || b.campaignTitle);
            if (!cList.includes(filterCampaign)) return false;
          }
          if (filterHealth !== 'all') {
            if (filterHealth === 'custom') { if (!b.healthStatus || b.healthStatus === 'سليم') return false; }
            else if (!b.healthStatus || !b.healthStatus.includes(filterHealth)) return false;
          }
          if (state.role === 'admin' && filterCreator !== 'all' && b.createdByName !== filterCreator) return false;
          if (filterEdu !== 'all') {
            if (filterEdu === 'custom') { if (STANDARD_EDUS.includes(b.education)) return false; }
            else if (!b.education || !b.education.includes(filterEdu)) return false;
          }
          const fCount = countFor(b) ?? 0;
          if (!isNaN(minFam) && fCount < minFam) return false;
          if (!isNaN(maxFam) && fCount > maxFam) return false;
          return true;
        }).sort((a, b) => {
          const ta = String(a.updatedAt || a.createdAt || '');
          const tb = String(b.updatedAt || b.createdAt || '');
          return tb.localeCompare(ta);
        });

        const { rows: displayList, startIndex: startIdx } = getListPage('benPaginationBar', filtered, renderBeneficiaries);
        state.displayedBeneficiaries = displayList;

        const tblWrap = document.getElementById('beneficiariesTableWrapper'), tbody = document.getElementById('beneficiariesTableBody');
        const cards = document.getElementById('beneficiariesCardContainer'), noMsg = document.getElementById('noBeneficiariesMsg');

        if (displayList.length === 0) {
          tbody.innerHTML = ''; cards.innerHTML = ''; tblWrap.classList.add('hidden'); cards.classList.add('hidden'); noMsg.classList.remove('hidden');
        } else {
          noMsg.classList.add('hidden');
          if (state.benViewMode === 'table') {
            tblWrap.classList.remove('hidden'); cards.classList.add('hidden'); cards.replaceChildren();
            tbody.innerHTML = displayList.map((b, idx) => {
              const isSel = state.selectedBeneficiaryIds.has(selfRegPickerKey(b));
              const actions = [];
              if (state.role === 'admin') actions.push({ type: 'delete', label: 'حذف', action: 'delete-ben', id: selfRegPickerKey(b) });
              return `
                <tr class="hover:bg-slate-50 transition ${isSel ? 'bg-teal-50/50' : ''}">
                  <td class="p-3.5 text-center text-slate-500 font-bold num-en">${startIdx + idx + 1}</td>
                  <td class="p-3 text-center"><input type="checkbox" data-action="select-ben" data-id="${escapeHtml(selfRegPickerKey(b))}" ${isSel ? 'checked' : ''} class="rounded text-teal-600 focus:ring-teal-500"></td>
                   <td class="p-3.5">${registrantIdBadge(b, 'bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200 text-xs num-en')}</td>
                  <td class="p-3.5 font-bold text-slate-800"><div class="flex flex-wrap items-center gap-1.5"><button type="button" data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(b))}" class="text-teal-700 hover:text-teal-900 no-underline text-right">${escapeHtml(b.fullName)}</button>${renderManagerBadge(b.managerId)}</div></td>
                  <td class="p-3.5 text-slate-600 num-en">${escapeHtml(b.phone || '-')}</td>
                  <td class="p-3.5 text-slate-700"><span class="num-en font-bold">${countFor(b) ?? '-'}</span> أفراد</td>
                  <td class="p-3.5 text-center">${actions.length ? renderThreeDotsBtn(actions) : ''}</td>
                </tr>`;
            }).join('');

          } else {
            tblWrap.classList.add('hidden'); cards.classList.remove('hidden'); tbody.replaceChildren();
            cards.innerHTML = displayList.map(b => {
              const isSel = state.selectedBeneficiaryIds.has(selfRegPickerKey(b));
              const actions = [];
              if (state.role === 'admin') actions.push({ type: 'delete', label: 'حذف', action: 'delete-ben', id: selfRegPickerKey(b) });
              return `
                <div data-action="view-profile" data-id="${escapeHtml(selfRegPickerKey(b))}" class="cursor-pointer bg-white/90 p-4 rounded-2xl border border-slate-200/80 border-t-4 border-t-teal-500 shadow-sm space-y-2.5 ${isSel ? 'ring-2 ring-teal-500 bg-teal-50/20' : ''}">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <input type="checkbox" data-action="select-ben" data-id="${escapeHtml(selfRegPickerKey(b))}" ${isSel ? 'checked' : ''} class="rounded text-teal-600 focus:ring-teal-500 mt-0.5">
                      <div class="flex flex-wrap items-center gap-1.5">
                         <h4 class="text-slate-800 text-sm">${escapeHtml(b.fullName)} ${registrantIdBadge(b, 'text-xs num-en')}</h4>
                         ${renderManagerBadge(b.managerId)}
                      </div>
                    </div>
                    ${actions.length ? renderThreeDotsBtn(actions) : ''}
                  </div>
                  <div class="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <div><span class="text-slate-400">رقم الهاتف:</span> <span class="font-semibold text-slate-700 num-en">${escapeHtml(b.phone || '-')}</span></div>
                    <div><span class="text-slate-400">عدد أفراد الأسرة:</span> <span class="font-semibold text-slate-700 num-en">${countFor(b) ?? '-'}</span> أفراد</div>
                  </div>
                </div>`;
            }).join('');
          }
        }
        updateSelectionUI();
      }

      function updateSelectionUI() {
        const bar = document.getElementById('benSelectionBar'), count = state.selectedBeneficiaryIds.size;
        document.getElementById('benSelectedCount').textContent = String(count);
        bar.classList.toggle('hidden', count === 0);
        const headerCb = document.getElementById('benSelectAllHeader');
        if (headerCb) headerCb.checked = state.displayedBeneficiaries.length > 0 && state.displayedBeneficiaries.every(b => state.selectedBeneficiaryIds.has(selfRegPickerKey(b)));
      }

      async function savePendingBeneficiaryRequest(e) {
        e.preventDefault();
        const requestId = document.getElementById('benEditingRequestId').value;
        const req = state.pendingRequests.find(r => r.id === requestId && r.requestType !== 'employee_note' && r.status === 'pending');
        if (!req || req.submittedById !== state.currentUser?.id || state.role === 'admin') return;

        const nationalId = toEnDigits(document.getElementById('benNationalId').value).replace(/[^\d]/g, '').trim();
        if (nationalId.length < 5) { showToast('رقم الهوية يجب أن يتكون من 5 أرقام على الأقل', false); return; }
        const isNew = req.requestType === 'create';
        const managerId = req.managerId || getActiveManagerId();
        if (isNew) {
          const generation = shared.authGeneration;
          const target = { nationalId, managerId };
          try {
            const status = (await checkRegistrantRows([target])).get(selfRegPickerKey(target));
            if (generation !== shared.authGeneration || req.status !== 'pending') return;
            if (status !== 'new') { showToast(registrationConflictMessage(status), false); return; }
          } catch {
            if (generation === shared.authGeneration) showToast('تعذر فحص تكرار رقم الهوية', false);
            return;
          }
        }

        const previous = isNew ? null : registrantInWorkspace(req.nationalId, managerId);
        const needyEntry = state.needyFamilies.find(n => n.nationalId === nationalId);
        const difficultyInput = document.getElementById('benNeedyDifficultySelect');
        const hasDifficulty = needyEntry && difficultyInput && !document.getElementById('benNeedyDifficultyWrap').classList.contains('hidden');
        const fullName = document.getElementById('benFullName').value.trim();
        req.nationalId = nationalId;
        req.newData = {
          nationalId, fullName,
          phone: toEnDigits(document.getElementById('benPhone').value).trim(),
          dob: document.getElementById('benDob').value,
          maritalStatus: document.getElementById('benMaritalStatus').value,
          familyCount: parseInt(document.getElementById('benFamilyCount').value, 10) || '',
          education: previous?.education || '',
          address: document.getElementById('benAddress').value.trim(),
          healthStatus: document.getElementById('benHealthStatus').value.trim(),
          notes: document.getElementById('benNotes').value.trim(),
          ...(hasDifficulty ? { difficultyLevel: difficultyInput.value } : {})
        };
        if (previous) req.oldData = { ...previous, ...(hasDifficulty ? { difficultyLevel: needyEntry.difficultyLevel || '' } : {}) };
        req.submittedAt = nowDateTimeEn();
        syncRecordToCloud('pending_requests', {
          id: req.id, request_type: req.requestType, national_id: nationalId,
          old_data: req.oldData, new_data: req.newData,
          submitted_by_id: req.submittedById, submitted_by_name: req.submittedByName,
          submitted_at: req.submittedAt, status: 'pending'
        }, 'id');
        recordAuditLog('تعديل', 'الطلبات المعلقة', nationalId, `تحديث الطلب المعلق للمستفيد (${fullName})`);
        persistAll();
        closeModal('beneficiaryModal');
        updatePendingBadges();
        if (state.currentTab === 'my-requests') renderMyRequestsView();
        showToast('تم تحديث الطلب المعلق بنجاح');
      }

      function deleteBeneficiariesByIds(idsSet) {
        const deletedList = state.beneficiaries.filter(row => idsSet.has(selfRegPickerKey(row)));

        state.aidRecords.forEach(a => {
          const del = deletedList.find(d => selfRegPickerKey(d) === selfRegPickerKey(a));
          if (del && !a.beneficiaryPhone && del.phone) a.beneficiaryPhone = del.phone;
        });

        state.workshops.forEach(w => {
          if (!Array.isArray(w.attendeeIds)) return;
          if (!w.attendeeNames) w.attendeeNames = {};
          if (!w.attendeePhones) w.attendeePhones = {};
          if (!Array.isArray(w.attendees)) w.attendees = [];
          let wsTouched = false;
          deletedList.forEach(item => {
            if ((w.managerId || 'main') === (item.managerId || 'main') && w.attendeeIds.includes(item.nationalId)) {
              if (!w.attendeeNames[item.nationalId]) { w.attendeeNames[item.nationalId] = item.fullName; wsTouched = true; }
              if (!w.attendeePhones[item.nationalId] && item.phone) { w.attendeePhones[item.nationalId] = item.phone; wsTouched = true; }
              if (!w.attendees.some(a => a.nationalId === item.nationalId)) {
                w.attendees.push({ nationalId: item.nationalId, fullName: item.fullName, phone: item.phone });
                wsTouched = true;
              }
            }
          });
          if (wsTouched) {
            syncRecordToCloud('workshops', {
              id: w.id, title: w.title, trainer: w.trainer, date: w.date, location: w.location,
              donor_id: w.donorId, attendee_count: w.attendeeCount, attendee_ids: w.attendeeIds,
              attendance_img: w.attendanceImg, photo_img: w.photoImg, photos: w.photos
            }, 'id');
          }
        });

        state.beneficiaries = state.beneficiaries.filter(b => !idsSet.has(selfRegPickerKey(b)));
        state.needyFamilies = state.needyFamilies.filter(n => !idsSet.has(selfRegPickerKey(n)));

        for (const row of deletedList) {
          const managerId = row.managerId || 'main';
          state.selectedBeneficiaryIds.delete(selfRegPickerKey(row));
          if (managerId === getActiveManagerId()) state.selectedNeedyIds.delete(row.nationalId);
          deleteRecordFromCloud('beneficiaries', 'national_id', row.nationalId, managerId);
          deleteRecordFromCloud('needy_families', 'national_id', row.nationalId, managerId);
        }

        const auditSummary = deletedList.length === 1
          ? `حذف سجل المستفيد: ${deletedList[0].fullName} - هوية رقم: ${deletedList[0].nationalId}`
          : `حذف جماعي لـ ${toEnDigits(String(deletedList.length))} مستفيدين: ${deletedList.map(d => `${d.fullName} (هوية رقم: ${d.nationalId})`).join('، ')}`;
        recordAuditLog('حذف', 'المسجلين', deletedList.map(d => d.nationalId).join(','), auditSummary);
        persistAll(); syncCreatorFilterDropdown(); renderBeneficiaries(); shared.renderAidView(); shared.renderWorkshops(); shared.renderNeedyView(); renderDashboard(); shared.runAdvancedReport();
      }

      function requestDeleteBeneficiary(id) {
        if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
        const row = visibleRegistrantRows().find(b => selfRegPickerKey(b) === id);
        if (!row) return;
        const linked = state.aidRecords.some(a => selfRegPickerKey(a) === id);
        openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف سجل المستفيد "${row.fullName}" (هوية رقم: ${toEnDigits(row.nationalId)})؟${linked ? ' (ستبقى سجلات المساعدات والتدريب السابقة محفوظة بالتاريخ)' : ''}`, () => {
          deleteBeneficiariesByIds(new Set([id])); showToast(`تم حذف سجل المستفيد (${row.fullName})`);
        });
      }

      function selectedRegistrantIdsForWorkspace() {
        const rows = visibleRegistrantRows().filter(row => state.selectedBeneficiaryIds.has(selfRegPickerKey(row)));
        if (rows.some(row => (row.managerId || 'main') !== getActiveManagerId())) {
          showToast('يرجى تحديد المسجلين من المنطقة الحالية لهذه العملية', false);
          return [];
        }
        return rows.map(row => row.nationalId);
      }

      // Beneficiary profile
      function viewBeneficiaryProfile(id) {
        const normalizeId = value => toEnDigits(value).trim();
        const b = visibleRegistrantRows().find(row => selfRegPickerKey(row) === id);
        if (!b) { showToast('سجل المستفيد غير موجود أو تم حذفه', false); return; }
        const nationalId = normalizeId(b.nationalId);
        state.viewingProfileId = id;
        document.getElementById('profOpenDbCardBtn').textContent = 'عرض الأسرة';
        const dob = formatIsoDate(b.dob);
        document.getElementById('profName').textContent = b.fullName || '-';
        document.getElementById('profId').textContent = `رقم الهوية: ${toEnDigits(b.nationalId)}`;
        document.getElementById('profPhone').textContent = toEnDigits(b.phone || '-');
        document.getElementById('profDob').textContent = dob || '-';
        document.getElementById('profAge').textContent = toEnDigits(calculateAge(dob || toEnDigits(b.dob)));
        document.getElementById('profFamilyCount').textContent = toEnDigits(b.familyCount || b.family_size || '-');
        const notes = b.notes?.trim() || '';
        document.getElementById('profNotesBox').classList.toggle('hidden', !notes);
        document.getElementById('profNotes').textContent = toEnDigits(notes);

        const managerId = b.managerId || getActiveManagerId();
        shared.renderBeneficiaryOperationsHistory(id, managerId, nationalId, normalizeId);
        openModal('profileModal');
      }

      function canApproveRegistrantUpdate(row) {
        return canManageCitizenRequests() && (isSuperAdmin() || (row.managerId || 'main') === getActiveManagerId());
      }

      function registrantUpdateChanges(beneficiary) {
        const local = registrantDbFields(beneficiary);
        const changes = {};
        const versions = Object.values(beneficiary.pendingDbUpdate || {}).sort((a, b) =>
          registrantVersionTime(a.updatedAt) - registrantVersionTime(b.updatedAt));
        for (const { fields } of versions) {
          for (const [key, value] of Object.entries(fields)) {
            if (!(Object.hasOwn(registrantFields, key) || Object.hasOwn(registrantFamilyFields, key))) continue;
            const current = registrantFieldValue(local, key);
            if (registrantValueKey(current) !== registrantValueKey(value)) changes[key] = { current, value };
          }
        }
        return changes;
      }

      function renderRegistrantFamilyModal(beneficiary) {
        const fields = registrantDbFields(beneficiary);
        const family = Object.fromEntries(Object.entries(fields).filter(([key]) => Object.hasOwn(registrantFamilyFields, key)));
        renderFamilyModal({ ...beneficiary, ...family }, beneficiary);
      }

      function renderRegistrantDbUpdateReview(beneficiary) {
        const pending = beneficiary.pendingDbUpdate;
        const changes = registrantUpdateChanges(beneficiary);
        const showValue = value => {
          const text = Array.isArray(value) ? value.map(member =>
            [formatFamilyMemberText(member), member?.phone, member?.notes].filter(Boolean).join(' · ')).join('، ') : value;
          return escapeHtml(text === '' || text == null ? '—' : text);
        };
        const review = document.createElement('section');
        review.id = 'registrantDbUpdateReview';
        review.className = 'mb-3 rounded-xl border-2 border-orange-500 bg-white p-3 space-y-3 text-xs';
        review.innerHTML = `
          <h3 class="text-sm font-bold text-orange-700">يوجد تحديث في قاعدة البيانات</h3>
          ${Object.keys(changes).length ? `<dl class="divide-y divide-slate-200">${Object.entries(changes).map(([key, { current, value }]) => `
            <div class="py-2 break-words">
              <dt class="font-bold text-slate-900">${registrantFields[key] || registrantFamilyFields[key]}</dt>
              <dd class="text-slate-700">الحالي: ${showValue(current)}</dd>
              <dd class="font-semibold text-orange-700">من قاعدة البيانات: ${showValue(value)}</dd>
            </div>`).join('')}</dl>` : '<p class="text-slate-700">يوجد إصدار أحدث وتطابق حقوله البيانات الحالية.</p>'}
          <div class="flex flex-wrap gap-2">
            <button type="button" data-db-review="approve" class="app-btn border border-emerald-600 text-emerald-700">الموافقة وتحديث البيانات</button>
            <button type="button" data-db-review="ignore" class="app-btn border border-slate-300 text-slate-700">تجاهل / إبقاء الحالي</button>
          </div>`;
        review.querySelector('[data-db-review="approve"]').addEventListener('click', () => {
          if (!state.beneficiaries.includes(beneficiary) || !canApproveRegistrantUpdate(beneficiary)) return;
          if (beneficiary.pendingDbUpdate !== pending || registrantValueKey(changes) !== registrantValueKey(registrantUpdateChanges(beneficiary))) {
            renderRegistrantFamilyModal(beneficiary);
            return;
          }
          const family = { ...beneficiary.citizenFamily };
          for (const [key, { value }] of Object.entries(changes)) {
            if (Object.hasOwn(registrantFamilyFields, key)) family[key] = structuredClone(value);
            else beneficiary[key] = value;
          }
          if (Object.keys(family).length) beneficiary.citizenFamily = family;
          const reviewed = { ...beneficiary.reviewedDbVersions };
          for (const [source, { updatedAt, key }] of Object.entries(pending)) reviewed[source] = { updatedAt, key };
          beneficiary.reviewedDbVersions = reviewed;
          beneficiary.updatedAt = new Date(Math.max(Date.now(), ...Object.values(pending).map(version => registrantVersionTime(version.updatedAt)))).toISOString();
          beneficiary.updatedBy = state.currentUser.id;
          beneficiary.updatedByName = state.currentUser.fullName;
          delete beneficiary.pendingDbUpdate;
          delete beneficiary.isNewlyAdded;
          persistAll();
          if (!shared.cloudStateBaseline) void syncRecordToCloud('beneficiaries', beneficiary, 'national_id');
          refreshAllViews();
          renderRegistrantFamilyModal(beneficiary);
          showToast('تمت الموافقة وتحديث بيانات المسجل وأسرته');
        });
        review.querySelector('[data-db-review="ignore"]').addEventListener('click', () => {
          review.remove();
          showToast('تم إبقاء البيانات الحالية والتحديث بانتظار الموافقة');
        });
        return review;
      }

      async function openBeneficiaryDbCard() {
        const id = state.viewingProfileId;
        const beneficiary = visibleRegistrantRows().find(row => selfRegPickerKey(row) === id);
        if (!beneficiary) return;
        const nationalId = toEnDigits(beneficiary.nationalId).trim();
        const managerId = beneficiary.managerId || getActiveManagerId();
        const findRegistration = rows => rows.filter(row =>
          toEnDigits(row.nationalId).trim() === nationalId && (row.managerId || 'main') === managerId
        ).sort(newestDbRegistrationFirst)[0];

        let registration = findRegistration(state.selfRegistrations);
        if (!registration && shared.cloudClient && navigator.onLine) {
          const button = document.getElementById('profOpenDbCardBtn');
          button.disabled = true;
          try {
            const query = shared.cloudClient.from('self_registrations').select('*').eq('national_id', nationalId);
            const { data, error } = await (managerId === 'main'
              ? query.or('manager_id.eq.main,manager_id.is.null')
              : query.eq('manager_id', managerId));
            if (state.viewingProfileId !== id) return;
            if (error) throw error;
            registration = findRegistration([...state.selfRegistrations, ...(data || []).map(row => fromCloudRow('self_registrations', row))]);
            if (registration && !state.selfRegistrations.some(row => String(row.id) === String(registration.id))) {
              state.selfRegistrations.push(registration);
              const baseline = shared.cloudStateBaseline?.self_registrations;
              if (baseline && !baseline.some(row => String(row.id) === String(registration.id))) {
                baseline.push(structuredClone(registration));
              }
            }
          } catch (error) {
            if (!beneficiary.pendingDbUpdate && !beneficiary.citizenFamily) {
              if (state.viewingProfileId === id) showToast('تعذر جلب بطاقة الأسرة', false);
              return;
            }
          } finally {
            button.disabled = false;
          }
        }
        if (state.viewingProfileId !== id || !state.beneficiaries.includes(beneficiary)) return;
        if (registration && stageRegistrantDbUpdate(beneficiary, registration, 'self_registrations')) {
          void saveStateToIndexedDB();
          renderBeneficiaries();
        }
        if (beneficiary.pendingDbUpdate || beneficiary.citizenFamily) {
          closeModal('profileModal');
          renderRegistrantFamilyModal(beneficiary);
          return;
        }
        if (!registration) { showToast('لم تُعثر على بطاقة أسرة لهذا المستفيد', false); return; }
        closeModal('profileModal');
        openSelfRegEditModal(registration.id, { readOnly: true });
      }

      // Registrant import and export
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
          return citizenSpreadsheetColumns.map(([key]) => values[key] ?? '');
        });
        shared.adminData.downloadNativeExcel(headers, rows, `طلبات_التسجيل_الذاتي_${todayISO()}`, 'طلبات التسجيل الذاتي');
        showToast('تم تصدير كشف طلبات التسجيل الذاتي الكامل (.xlsx)');
      }

      function citizenImportDate(value) {
        const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(value);
        const iso = formatIsoDate(dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : value);
        const date = new Date(iso);
        return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : '';
      }

      function citizenImportFamilyCount(data, familyMembers) {
        // Only accept whole decimal counts that fit a database integer.
        const count = /^\d+(?:[.٫]0+)?$/.test(data.familyCount)
          ? Number(data.familyCount.replace('٫', '.')) : NaN;
        if (Number.isInteger(count) && count > 0 && count <= 2147483647) return count;

        // The citizen form stores the applicant and spouse separately from dependents.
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

      // Only these spreadsheet fields are writable in self_registrations.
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
        // Each retry removes one additional column from every row in this import.
        while (isCurrent()) {
          const batch = rows.map(row => Object.fromEntries(
            Object.entries(row).filter(([key]) => !missing.has(key))
          ));
          const { data, error } = await write(batch);
          if (!error) return data;
          if (error.code !== 'PGRST204') throw error;
          const column = /could not find the ['"]([a-z_][a-z0-9_]*)['"] column of ['"]self_registrations['"]/i.exec(error.message)?.[1];
          // Never lose the workspace or identity, or retry an unrelated error.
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
          // Rebuild the concurrency guards for the remaining columns on every attempt.
          for (const key of Object.keys(fields)) {
            const previous = current[key];
            update = previous == null ? update.is(key, null) :
              Array.isArray(previous) ? update.filter(key, 'eq', JSON.stringify(previous)) : update.eq(key, previous);
          }
          return update.select('*').maybeSingle();
        }, context);
      }

      async function importSelfRegExcel(file) {
        if (!canManageCitizenRequests()) return;
        const client = shared.cloudClient;
        if (!client || !navigator.onLine) { showToast('يلزم الاتصال بقاعدة البيانات لاستيراد بيانات المواطنين.', false); return; }
        if (!/\.(xlsx|xls|csv)$/i.test(file.name)) { showToast('اختر ملف إكسل أو CSV صالحاً.', false); return; }
        if (!/\.csv$/i.test(file.name) && !window.XLSX) { showToast('مكتبة إكسل غير متاحة حالياً. أعد تحميل الصفحة وحاول مجدداً.', false); return; }
        const button = document.getElementById('importSelfRegExcelBtn');
        if (button.disabled) return;
        const generation = shared.authGeneration;
        const managerId = getActiveManagerId();
        const isCurrent = () => generation === shared.authGeneration && managerId === getActiveManagerId() && canManageCitizenRequests();
        const context = { missing: new Set(), isCurrent };
        button.disabled = true;
        let imported = 0, updated = 0, skipped = 0;
        const acceptSavedRows = (data, action) => {
          const saved = data.map(row => fromCloudRow('self_registrations', row));
          const savedKeys = new Set(saved.map(selfRegPickerKey));
          state.selfRegistrations = [...saved, ...state.selfRegistrations.filter(row => !savedKeys.has(selfRegPickerKey(row)))];
          const baseline = shared.cloudStateBaseline?.self_registrations;
          if (baseline) shared.cloudStateBaseline.self_registrations = [...structuredClone(saved), ...baseline.filter(row => !savedKeys.has(selfRegPickerKey(row)))];
          // Save each committed change locally even if a later request fails.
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
          const { target, status } = upsertBeneficiaryFromRow(row, state.pickerTarget === 'workshop' ? 'تمت إضافته عبر كشف تدريب' : 'تمت إضافته عبر كشف مساعدة');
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

      function readSpreadsheetFileToRows(file, { csvDelimiter, ...workbookOptions } = {}) {
        return new Promise((resolve, reject) => {
          const name = file.name.toLowerCase();
          if ((name.endsWith('.xlsx') || name.endsWith('.xls')) && typeof window.XLSX !== 'undefined') {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('فشل قراءة الملف'));
            reader.onload = (evt) => {
              try {
                const wb = window.XLSX.read(new Uint8Array(evt.target.result), { type: 'array', ...workbookOptions });
                resolve(window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }));
              } catch (err) { reject(err); }
            };
            reader.readAsArrayBuffer(file);
          } else {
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
          }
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

      function normalizeHeaderStr(str) {
        return toEnDigits(str || '')
          .replace(/[\u064B-\u065F\u0670]/g, '')
          .replace(/[أإآ]/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/ى/g, 'ي')
          .trim()
          .toLowerCase();
      }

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
        const normHeaders = firstRow.map(normalizeHeaderStr);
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
        dataRows.forEach(cols => {
          const getVal = (key) => {
            const cIdx = mapping[key];
            return (cIdx >= 0 && cIdx < cols.length) ? String(cols[cIdx] ?? '').trim() : '';
          };
          const rawId = toEnDigits(getVal('nationalId')).replace(/[^\d]/g, '');
          if (!rawId || rawId.length < 5) return;
          const famStr = toEnDigits(getVal('familyCount')).trim();
          const famNum = famStr ? parseInt(famStr, 10) : null;
          if (ctx.filterNewOnly) {
            if (state.beneficiaries.some(b => b.nationalId === rawId) || state.needyFamilies.some(n => n.nationalId === rawId)) return;
          }
          parsed.push({
            nationalId: rawId,
            fullName: getVal('fullName'),
            phone: toEnDigits(getVal('phone')),
            dob: toEnDigits(getVal('dob')),
            maritalStatus: getVal('maritalStatus'),
            familyCount: (famNum && famNum > 0) ? famNum : null,
            education: getVal('education'),
            address: getVal('address'),
            healthStatus: getVal('healthStatus'),
            notes: getVal('notes'),
            customAidDesc: getVal('customAidDesc'),
            isExisting: state.beneficiaries.some(b => b.nationalId === rawId)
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
            nationalId: row.nationalId,
            managerId,
            fullName: row.fullName || '',
            phone: row.phone || '',
            dob: row.dob || '',
            maritalStatus: row.maritalStatus || '',
            familyCount: (row.familyCount && row.familyCount > 0) ? row.familyCount : '',
            education: row.education || '',
            address: row.address || '',
            healthStatus: row.healthStatus || '',
            notes: row.notes || '',
            isNewlyAdded: true,
            registrationPending: true,
            createdAt: nowDateTimeEn(),
            updatedAt: nowDateTimeEn()
          };
          state.beneficiaries.push(target);
          status = 'added';
        }
        return { target, status };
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
        const text = document.getElementById('bulkPasteTextarea').value.trim();
        if (!text) { renderBulkPreview([]); return; }
        const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
        renderBulkPreview(rowsArrayToParsedBeneficiaries(lines.map(l => l.includes('\t') ? splitDelimitedLine(l, '\t') : l.includes(',') ? splitDelimitedLine(l, ',') : l.includes(';') ? splitDelimitedLine(l, ';') : l.trim().split(/\s{2,}/))));
      }

      async function executeBulkImport() {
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

      function exportBeneficiariesList(list, filename) {
        if (!list.length) { showToast('لا توجد بيانات مستفيدين!', false); return; }
        shared.adminData.downloadNativeExcel(shared.adminData.BENEFICIARY_HEADERS, list.map(shared.adminData.beneficiaryToRow), filename, 'سجل المستفيدين');
        showToast('تم تصدير كشف المستفيدين بصيغة Excel (.xlsx)');
      }

      const registrantActions = {
        "open-bulk-import": (id, actionEl) => {
            if (state.role !== 'admin') { showToast('عذراً: استيراد إكسل متاح للمدير فقط', false); return; }
            setImportMode(actionEl.dataset.mode === 'beneficiaries' ? 'beneficiary_sheet' : 'aid_sheet');
            document.getElementById('bulkPasteTextarea').value = '';
            document.getElementById('bulkPreviewSection').classList.add('hidden');
            document.getElementById('bulkConfirmBtn').disabled = true;
            openModal('bulkImportModal');
          },
        "selfreg-read": (id, actionEl) => openSelfRegEditModal(id, { readOnly: true }),
        "selfreg-edit": (id, actionEl) => openSelfRegEditModal(id),
        "selfreg-delete": (id, actionEl) => {
            if (state.role !== 'admin') return;
            const matchesId = row => String(row.id) === id;
            const request = state.selfRegistrations.find(matchesId);
            if (!request) return;
            const label = request.fullName || request.nationalId || id;
            openConfirmModal('تحذير: تأكيد الحذف', `هل تريد حذف طلب «${label}» نهائياً؟`, async () => {
              if (state.role !== 'admin' || !state.selfRegistrations.some(matchesId)) return;
              if (!await deleteRecordFromCloud('self_registrations', 'id', id)) {
                showToast('تعذر جدولة حذف الطلب. يرجى المحاولة مرة أخرى.', false);
                return;
              }
              if (!state.selfRegistrations.some(matchesId)) return;
              state.selfRegistrations = state.selfRegistrations.filter(row => !matchesId(row));
              recordAuditLog('حذف', 'self_registrations', id, `حذف طلب التسجيل الذاتي: ${label}`);
              renderSelfRegistrationsView();
              updatePendingBadges();
              showToast('تم حذف الطلب من القائمة وجدولة مزامنته');
            });
          },
        "view-profile": (id, actionEl) => viewBeneficiaryProfile(id),
        "delete-ben": (id, actionEl) => requestDeleteBeneficiary(id),
        "approve-request": (id, actionEl) => approvePendingRequest(id),
        "edit-my-request": (id, actionEl) => openPendingRequestForEdit(id),
        "delete-my-request": (id, actionEl) => requestDeleteMyPendingRequest(id),
        "reject-request": (id, actionEl) => rejectPendingRequest(id),
      };

      function handleRegistrantAction(action, id, actionEl) {
        if (!Object.hasOwn(registrantActions, action)) return false;
        registrantActions[action](id, actionEl);
        return true;
      }

      function handleRegistrantNotifications(e) {
        const citizenBellToggle = e.target.closest('#citizenBellBtn');
        if (citizenBellToggle && (canManageCitizenRequests() || state.currentUser?.role === 'employee')) {
          const menu = document.getElementById('citizenBellMenu');
          const willShow = menu.classList.contains('hidden');
          closeAllHeaderMenus('citizenBellMenu');
          if (willShow) clearBellView();
          menu.classList.toggle('hidden', !willShow);
          citizenBellToggle.setAttribute('aria-expanded', String(willShow));
          if (willShow) {
            void loadCitizenNotifications();
            void syncFromCloud(['pending_requests']);
          }
          return true;
        }
        const citizenRequest = e.target.closest('[data-citizen-request]');
        if (citizenRequest && canManageCitizenRequests()) {
          closeAllHeaderMenus();
          openSelfRegEditModal(citizenRequest.dataset.citizenRequest);
          return true;
        }
        return false;
      }

      function handleRegistrantSelectionChange(e) {
        const cb = e.target.closest('[data-action="select-ben"]');
        if (cb) { if (cb.checked) state.selectedBeneficiaryIds.add(cb.dataset.id); else state.selectedBeneficiaryIds.delete(cb.dataset.id); updateSelectionUI(); return true; }
        return false;
      }

      function bindRegistrantEvents() {
        for (const [button, bar] of [
          ['resetBenFiltersBtn', 'benPaginationBar'], ['resetSelfRegFiltersBtn', 'selfRegPaginationBar'],
        ]) {
          document.getElementById(button)?.addEventListener('click', () => shared.listPages.delete(document.getElementById(bar)));
        }
        bindLiveListSearch(['beneficiarySearchInput', 'benFilterFamilyMin', 'benFilterFamilyMax'], renderBeneficiaries);
        document.getElementById('beneficiariesUserFilter').addEventListener('change', renderBeneficiaries);
        bindLiveListSearch(['selfRegSearchInput'], renderSelfRegistrationsView);
        bindLiveListSearch(['selfRegPickerSearchInput'], () => {
          if (canUseSelfRegPicker()) renderSelfRegPicker();
        });
        document.getElementById('approvalsStatusFilter').addEventListener('change', renderApprovalsView);
        document.getElementById('myReqStatusFilter').addEventListener('change', renderMyRequestsView);
        const bellMessages = document.getElementById('citizenBellList');
        bellMessages.addEventListener('click', e => {
          const button = e.target.closest('[data-bell-reply-toggle]');
          if (!button) return;
          const form = button.nextElementSibling;
          const open = form.hidden;
          const previous = bellMessages.querySelector('form:not([hidden])');
          if (previous) {
            previous.hidden = true;
            previous.previousElementSibling.setAttribute('aria-expanded', 'false');
          }
          form.hidden = !open;
          button.setAttribute('aria-expanded', String(open));
          if (open) form.querySelector('textarea').focus();
        });
        bellMessages.addEventListener('submit', e => {
          const form = e.target.closest('[data-bell-reply-form]');
          if (!form) return;
          e.preventDefault();
          const actor = state.currentUser;
          const parent = state.bellMessages.get(form.dataset.bellReplyForm);
          if (!actor || !parent || !canViewBellMessage(parent)) return;
          const threadId = String(parent.newData?.threadId || parent.id);
          const root = state.bellMessages.get(threadId) || parent;
          if (!canViewBellMessage(root)) return;
          const input = form.querySelector('textarea');
          const noteContent = input.value.trim();
          if (!noteContent) {
            input.focus();
            return;
          }
          const senderRole = actor.role === 'employee' ? 'employee' : 'manager';
          const managerUserId = root.newData?.managerUserId || (senderRole === 'manager' ? actor.id : '');
          form.hidden = true;
          form.reset();
          appendBellMessage(createBellMessage(root.submittedById, root.submittedByName, root.managerId || 'main', {
            threadId, noteContent, managerUserId, senderRole, senderName: actor.fullName
          }));
        });
        document.getElementById('openEmpNoteModalBtn').addEventListener('click', () => openEmpNoteModal());
        document.getElementById('empNoteForm').addEventListener('submit', (e) => { e.preventDefault(); saveEmpNote(); });
        document.getElementById('empNoteCloseBtn').addEventListener('click', requestCloseEmpNoteModal);
        document.getElementById('empNoteCloseXBtn').addEventListener('click', requestCloseEmpNoteModal);
        document.getElementById('empNoteConfirmSaveBtn').addEventListener('click', () => { saveEmpNote(); });
        document.getElementById('empNoteConfirmDiscardBtn').addEventListener('click', () => {
          closeModal('empNoteCloseConfirmModal');
          closeModal('empNoteModal');
        });
        document.getElementById('benFilterCreatedBy').addEventListener('change', () => { renderBeneficiaries(); });
        document.getElementById('benViewTableBtn').addEventListener('click', () => setBeneficiaryViewMode('table'));
        document.getElementById('benViewCardsBtn').addEventListener('click', () => setBeneficiaryViewMode('cards'));
        document.getElementById('benImportFromSelfRegBtn').addEventListener('click', openSelfRegPicker);
        document.getElementById('selfRegPickerSearchForm').addEventListener('submit', e => {
          e.preventDefault();
          if (!canUseSelfRegPicker()) return;
          renderSelfRegPicker();
        });
        document.getElementById('selfRegPickerSelectPage').addEventListener('change', e => {
          toggleSelfRegPickerSelection(true, e.target.checked);
        });
        document.getElementById('selfRegPickerSelectAll').addEventListener('click', () => {
          toggleSelfRegPickerSelection(false);
        });
        document.getElementById('selfRegPickerRows').addEventListener('change', e => {
          const key = e.target.dataset.selfregPick;
          if (!key || !canUseSelfRegPicker()) return;
          if (e.target.checked) shared.selfRegPickerSession.selected.add(key);
          else shared.selfRegPickerSession.selected.delete(key);
          updateSelfRegPickerCount();
        });
        document.getElementById('selfRegPickerConfirmBtn').addEventListener('click', saveSelfRegPickerSelection);
        document.getElementById('benSearchBtn').addEventListener('click', () => { renderBeneficiaries(); });
        ['beneficiarySearchInput', 'benFilterFamilyMin', 'benFilterFamilyMax'].forEach(id => document.getElementById(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderBeneficiaries(); } }));
        ['benFilterCampaign', 'benFilterHealth', 'benFilterEdu'].forEach(id => document.getElementById(id)?.addEventListener('change', () => { renderBeneficiaries(); }));
        document.getElementById('benSelectAllHeader').addEventListener('change', (e) => { if (e.target.checked) state.displayedBeneficiaries.forEach(b => state.selectedBeneficiaryIds.add(selfRegPickerKey(b))); else state.displayedBeneficiaries.forEach(b => state.selectedBeneficiaryIds.delete(selfRegPickerKey(b))); renderBeneficiaries(); });
        document.getElementById('benClearSelectionBtn').addEventListener('click', () => { state.selectedBeneficiaryIds.clear(); renderBeneficiaries(); });
        document.getElementById('benBulkDeleteBtn').addEventListener('click', () => {
          if (state.role !== 'admin') { showToast('عذراً: الحذف مسموح لمدير النظام فقط', false); return; }
          const selected = new Set(state.selectedBeneficiaryIds);
          const count = selected.size; if (!count) return;
          openConfirmModal('تحذير: تأكيد الحذف', `هل أنت متأكد من حذف ${toEnDigits(String(count))} مستفيداً من سجل المسجلين؟ (ستبقى سجلات المساعدات والتدريب السابقة محفوظة بالتاريخ)`, () => { deleteBeneficiariesByIds(selected); showToast(`تم حذف ${count} مستفيد بنجاح`); });
        });
        document.getElementById('benPrintBtn').addEventListener('click', () => {
          const search = toEnDigits(document.getElementById('beneficiarySearchInput').value || '').trim().toLowerCase();
          const filterHealth = document.getElementById('benFilterHealth').value;
          const filterEdu = (document.getElementById('benFilterEdu')?.value) || 'all';
          const minFam = parseInt(document.getElementById('benFilterFamilyMin').value, 10);
          const maxFam = parseInt(document.getElementById('benFilterFamilyMax').value, 10);
          const filtered = state.beneficiaries.filter(b => {
            const matchSearch = !search || b.nationalId.toLowerCase().includes(search) || b.fullName.toLowerCase().includes(search) ||
              (b.phone && b.phone.includes(search)) || (b.address && b.address.toLowerCase().includes(search)) ||
              (b.healthStatus && b.healthStatus.toLowerCase().includes(search)) || (b.education && b.education.toLowerCase().includes(search));
            if (!matchSearch) return false;
            if (filterHealth !== 'all') {
              if (filterHealth === 'custom') { if (!b.healthStatus || b.healthStatus === 'سليم') return false; }
              else if (!b.healthStatus || !b.healthStatus.includes(filterHealth)) return false;
            }
            if (filterEdu !== 'all') {
              if (filterEdu === 'custom') { if (STANDARD_EDUS.includes(b.education)) return false; }
              else if (!b.education || !b.education.includes(filterEdu)) return false;
            }
            const fCount = Number(b.familyCount) || 0;
            if (!isNaN(minFam) && fCount < minFam) return false;
            if (!isNaN(maxFam) && fCount > maxFam) return false;
            return true;
          });
          if (!filtered.length) { showToast('لا توجد سجلات للطباعة!', false); return; }
          const rowsHtml = filtered.map((b, idx) => `
            <tr>
              <td class="num-en text-center">${idx + 1}</td>
              <td class="num-en">${escapeHtml(b.nationalId)}</td>
              <td><strong>${escapeHtml(b.fullName)}</strong></td>
              <td class="num-en">${escapeHtml(b.phone || '-')}</td>
              <td class="num-en">${escapeHtml(b.dob || '-')}</td>
              <td>${escapeHtml(b.maritalStatus || '-')}</td>
              <td class="num-en">${escapeHtml(readFamilyCount(b) ?? '-')}</td>
              <td>${escapeHtml(b.education || '-')}</td>
              <td>${escapeHtml(b.address || '-')}</td>
              <td>${escapeHtml(b.healthStatus || 'سليم')}</td>
              <td>${escapeHtml(b.notes || '-')}</td>
            </tr>`).join('');
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>سجل المستفيدين الكامل</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 landscape;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:10px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:10.5px;}thead{display:table-header-group;}tr{page-break-inside:avoid;}th,td{border:1px solid #cbd5e1;padding:5px;text-align:right;white-space:normal;word-wrap:break-word;overflow-wrap:break-word;vertical-align:middle;}th{font-weight:700!important;border-top:1px solid #94a3b8;border-bottom:2px solid #94a3b8;background:transparent;color:#0f172a;}th.text-center,td.text-center{text-align:center!important;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;unicode-bidi:isolate;}td.num-en,th.num-en{display:table-cell!important;direction:rtl;text-align:right;}</style></head><body><h1>منصة التمكين المجتمعي - كشف المستفيدين الشامل</h1><p class="meta">إجمالي السجلات: <span class="num-en">${toEnDigits(String(filtered.length))}</span> | تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><table><thead><tr><th class="text-center">#</th><th>رقم الهوية</th><th>الاسم الكامل</th><th>رقم الهاتف</th><th>تاريخ الميلاد</th><th>الحالة الاجتماعية</th><th>أفراد الأسرة</th><th>المستوى التعليمي</th><th>العنوان</th><th>الوضع الصحي</th><th>ملاحظات</th></tr></thead><tbody>${rowsHtml}</tbody></table><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1050,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); showToast('تم فتح نافذة الطباعة الشاملة'); }
          else {
            shared.adminData.triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `سجل_المستفيدين_الشامل_${todayISO()}.html`);
            showToast('تم تنزيل نسخة شاملة جاهزة للطباعة');
          }
        });
        document.getElementById('beneficiaryForm').addEventListener('submit', savePendingBeneficiaryRequest);
        document.getElementById('printApprovalsBtn').addEventListener('click', () => {
          const listEl = document.getElementById('approvalsListContainer');
          if (!listEl || !listEl.children.length) { showToast('لا توجد بيانات للطباعة!', false); return; }
          const clone = listEl.cloneNode(true);
          shared.listPages.get(document.getElementById('approvalsPaginationBar'))?.expandForPrint?.(clone);
          clone.querySelectorAll('button').forEach(b => b.remove());
          const title = 'كشف طلبات الموظفين بانتظار الموافقة';
          const printHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>${title}</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"><style>@page{size:A4 portrait;margin:10mm;}*{font-family:'Cairo',Tahoma,Arial,sans-serif;box-sizing:border-box;font-weight:400;}body{margin:0;padding:12px;color:#1e293b;direction:rtl;background:#fff;}h1{text-align:center;font-size:17px;margin:0;}p.meta{text-align:center;font-size:11px;color:#64748b;border-bottom:1.5px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;}.num-en{font-family:'Inter','Cairo',sans-serif;direction:ltr;display:inline-block;unicode-bidi:isolate;}</style></head><body><h1>منصة التمكين المجتمعي - ${title}</h1><p class="meta">تاريخ الطباعة: <span class="num-en">${toEnDigits(todayISO())}</span></p><div>${clone.innerHTML}</div><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
          const win = window.open('', '_blank', 'width=1000,height=720');
          if (win) { win.document.open(); win.document.write(printHtml); win.document.close(); win.focus(); }
          else { shared.adminData.triggerDownload(new Blob([printHtml], { type: 'text/html;charset=utf-8' }), `${title}_${todayISO()}.html`); showToast('تم تحميل ملف الطباعة لفتحه وطباعته'); }
        });
        document.getElementById('profPrintBtn').addEventListener('click', () => printModalCard('profileModal', 'بطاقة معلومات المستفيد'));
        document.getElementById('profOpenDbCardBtn').addEventListener('click', openBeneficiaryDbCard);
        document.getElementById('selfRegSearchBtn')?.addEventListener('click', renderSelfRegistrationsView);
        document.getElementById('selfRegModeTableBtn')?.addEventListener('click', () => setSelfRegViewMode('table'));
        document.getElementById('selfRegModeCardBtn')?.addEventListener('click', () => setSelfRegViewMode('cards'));
        document.getElementById('selfRegRefreshBtn')?.addEventListener('click', () => manualCloudSync(true));
        document.getElementById('selfRegTableBody')?.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-selfreg-action]');
          if (!btn) return;
          const id = btn.dataset.selfregId;
          const action = btn.dataset.selfregAction;
          if (action === 'family') openSelfRegFamilyModal(id);
          else if (action === 'edit') openSelfRegEditModal(id);
        });
        document.getElementById('selfRegEditForm')?.addEventListener('submit', saveSelfRegEditForm);
        document.getElementById('selfRegEditWhatsapp')?.addEventListener('input', syncSelfRegWhatsappLink);
        document.getElementById('selfRegEditMaritalStatus')?.addEventListener('change', toggleSelfRegSpouseSection);
        document.querySelectorAll('input[name="selfRegHealthRadio"]').forEach(rad => rad.addEventListener('change', toggleSelfRegHealthDetails));
        document.getElementById('selfRegAddMemberBtn')?.addEventListener('click', () => addSelfRegMemberRow({}));
        document.getElementById('selfRegEditFamilyMembersList')?.addEventListener('click', (e) => {
          const row = e.target.closest('.selfreg-m-del')?.closest('.selfreg-member-row');
          if (!row) return;
          openConfirmModal('تحذير: تأكيد الحذف', 'هل تريد حذف هذا الفرد من بطاقة الأسرة؟ سيتم حفظ الحذف عند حفظ البطاقة.', () => {
            row.remove();
            const listEl = document.getElementById('selfRegEditFamilyMembersList');
            const hintEl = document.getElementById('selfRegNoMembersHint');
            if (listEl && hintEl) hintEl.classList.toggle('hidden', listEl.children.length > 0);
          });
        });
        document.getElementById('selfRegPrintBtn')?.addEventListener('click', () => {
          const modalEl = document.getElementById('selfRegEditModal');
          if (!modalEl) return;
          document.body.classList.add('printing-modal');
          modalEl.classList.add('print-target-modal');
          try { window.print(); } catch (e) {}
          setTimeout(() => {
            document.body.classList.remove('printing-modal');
            modalEl.classList.remove('print-target-modal');
          }, 500);
        });
        document.getElementById('benExportSelectedBtn').addEventListener('click', () => {
          if (state.role !== 'admin') return;
          const list = state.beneficiaries.filter(b => state.selectedBeneficiaryIds.has(selfRegPickerKey(b)));
          if (!list.length) { showToast('لا توجد بيانات مستفيدين!', false); return; }
          shared.adminData.openExportConfirmModal('تأكيد تصدير المحدد', `سيتم تصدير كشف المستفيدين المحددين (${list.length} مستفيد) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => exportBeneficiariesList(list, `كشف_مستفيدين_محددين_${todayISO()}`));
        });
        document.getElementById('exportBeneficiariesBtn').addEventListener('click', () => {
          if (state.role !== 'admin') return;
          if (!state.beneficiaries.length) { showToast('لا توجد بيانات مستفيدين!', false); return; }
          shared.adminData.openExportConfirmModal('تأكيد تصدير سجل المستفيدين', `سيتم تصدير سجل المستفيدين الكامل (${state.beneficiaries.length} مستفيد) بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => exportBeneficiariesList(state.beneficiaries, `كشف_المستفيدين_${todayISO()}`));
        });
        document.getElementById('pickerToggleImportBtn').addEventListener('click', () => { if (state.role !== 'admin') { showToast('عذراً: استيراد إكسل متاح للمدير فقط', false); return; } document.getElementById('pickerImportBox').classList.toggle('hidden'); });
        document.getElementById('pickerChooseFileBtn').addEventListener('click', () => document.getElementById('pickerExcelFileInput').click());
        document.getElementById('pickerExcelFileInput').addEventListener('change', async (e) => {
          const f = e.target.files[0]; if (!f) return;
          try { openExcelMappingModal(await readSpreadsheetFileToRows(f), 'picker'); }
          catch (err) { showToast('تعذر قراءة ملف الإكسل', false); }
          finally { e.target.value = ''; }
        });
        document.getElementById('pickerApplyPasteBtn').addEventListener('click', () => {
          const text = document.getElementById('pickerPasteInput').value.trim();
          if (!text) { showToast('يرجى لصق البيانات أو اختيار ملف أولاً', false); return; }
          const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
          applyPickerExcelRows(rowsArrayToParsedBeneficiaries(lines.map(l => l.includes('\t') ? splitDelimitedLine(l, '\t') : l.includes(',') ? splitDelimitedLine(l, ',') : splitDelimitedLine(l, ';'))));
        });
        document.getElementById('pickerExportExcelBtn').addEventListener('click', () => {
          const ids = Array.from(state.pickerTempSet);
          const targetLabel = state.pickerTarget === 'workshop' ? 'تدريب العمل' : state.pickerTarget === 'aid' ? 'المساعدة' : 'الحالات';
          const msg = ids.length > 0 ? `سيتم تصدير كشف ${targetLabel} (${ids.length} اسم محدد) بصيغة Excel (.xlsx). هل تود المتابعة؟` : 'لم يتم تحديد أسماء؛ سيتم تصدير نموذج فارغ بمثال توضيحي بصيغة Excel (.xlsx). هل تود المتابعة؟';
          shared.adminData.openExportConfirmModal('تأكيد تصدير الكشف', msg, () => {
            const rows = ids.length > 0
              ? ids.map(id => { const b = state.beneficiaries.find(x => x.nationalId === id); return b ? shared.adminData.beneficiaryToRow(b) : [id, '', '', '', '', '', '', '', '', '']; })
              : [['401928374', 'مثال: محمد إبراهيم النجار', '0599123456', '1982-04-15', 'متزوج', 6, 'ثانوي', 'حي الزيتون', 'سليم', '']];
            shared.adminData.downloadNativeExcel(shared.adminData.BENEFICIARY_HEADERS, rows, `كشف_الاسماء_${todayISO()}`, 'الأسماء المختارة');
            showToast('تم تصدير كشف الإكسل (.xlsx) بنجاح');
          });
        });
        document.getElementById('importTabAid').addEventListener('click', () => setImportMode('aid_sheet'));
        document.getElementById('importTabBen').addEventListener('click', () => setImportMode('beneficiary_sheet'));
        document.getElementById('bulkDownloadTemplateBtn').addEventListener('click', () => {
          shared.adminData.openExportConfirmModal('تأكيد تنزيل نموذج الإكسل', 'سيتم تنزيل ملف نموذج استيراد المستفيدين المعتمد بصيغة Excel (.xlsx). هل تود المتابعة؟', () => {
            shared.adminData.downloadNativeExcel(shared.adminData.BENEFICIARY_HEADERS, [['401928374', 'محمد إبراهيم النجار', '0599123456', '1982-04-15', 'متزوج', 6, 'ثانوي', 'حي الزيتون', 'سليم', '']], 'نموذج_استيراد_المستفيدين', 'نموذج البيانات');
            showToast('تم تنزيل نموذج الإكسل المعتمد (.xlsx)');
          });
        });
        document.getElementById('bulkChooseFileBtn').addEventListener('click', () => document.getElementById('bulkCsvFileInput').click());
        document.getElementById('bulkCsvFileInput').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { openExcelMappingModal(await readSpreadsheetFileToRows(f), 'bulk'); } catch (err) { showToast('تعذر قراءة ملف الإكسل', false); } finally { e.target.value = ''; } });
        document.getElementById('excelMappingTableBody').addEventListener('change', (e) => {
          const sel = e.target.closest('[data-map-field]');
          if (!sel || !state.excelMappingContext) return;
          state.excelMappingContext.mapping[sel.dataset.mapField] = parseInt(sel.value, 10);
          renderExcelMappingPreview();
        });
        document.getElementById('confirmExcelMappingBtn').addEventListener('click', () => {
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
        document.getElementById('bulkPasteTextarea').addEventListener('input', parseBulkInput);
        document.getElementById('bulkConfirmBtn').addEventListener('click', executeBulkImport);
        const selfRegExcelInput = document.getElementById('selfRegExcelInput');
        document.getElementById('importSelfRegExcelBtn').addEventListener('click', () => {
          if (canManageCitizenRequests()) selfRegExcelInput.click();
        });
        selfRegExcelInput.addEventListener('change', () => {
          const file = selfRegExcelInput.files[0];
          selfRegExcelInput.value = '';
          if (file) void importSelfRegExcel(file);
        });
        document.getElementById('exportSelfRegExcelBtn')?.addEventListener('click', () => {
          const list = getFilteredSelfRegistrations();
          if (!list.length) { showToast('لا توجد طلبات لتصديرها!', false); return; }
          shared.adminData.openExportConfirmModal('تأكيد تصدير طلبات التسجيل الذاتي', `سيتم تصدير (${list.length} طلب) مع كافة تفاصيل الأسرة بصيغة Excel (.xlsx). هل تود المتابعة؟`, () => exportSelfRegExcel(list));
        });
      }

      const registrantsModalMarkup = {
        bulkImportModal: `<div id="bulkImportModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="bulkImportModal">
    <div class="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-emerald-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h3 class="font-bold text-sm sm:text-base leading-tight">استيراد ملف إكسل / CSV بالجملة</h3>
        </div>
        <button type="button" data-close-modal="bulkImportModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-right min-h-0 flex-1">
        <div class="flex items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button type="button" id="importTabAid" class="app-btn-sm flex-1 bg-white text-emerald-800 shadow-sm">كشف توزيع مساعدة</button>
          <button type="button" id="importTabBen" class="app-btn-sm flex-1 text-slate-600 hover:text-slate-800">كشف مستفيدين فقط</button>
        </div>

        <div id="bulkAidConfigBox" class="p-3 bg-sky-50/80 rounded-xl border border-sky-200 space-y-2">
          <h4 class="font-bold text-sky-900 text-xs">بيانات المساعدة المراد تسجيلها للأسماء بالكشف:</h4>
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <div><label class="app-label">نوع المساعدة:</label><select id="bulkAidType" class="app-input"><option value="عينية">مساعدة عينية</option><option value="مادية">مساعدة مادية</option></select></div>
            <div><label class="app-label">وصف المساعدة:</label><input type="text" id="bulkAidDesc" value="طرد غذائي متكامل" class="app-input"></div>
            <div><label class="app-label">تاريخ التوزيع:</label><input type="hidden" id="bulkAidDate" class="split-date-input" data-year-min="2015" data-year-max="2030"></div>
            <div><label class="app-label">الموظف المسلم:</label><input type="text" id="bulkAidStaff" value="لجنة التوزيع" class="app-input"></div>
          </div>
        </div>

        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="app-label mb-0">ارفع ملف Excel (.xlsx / .xls / .csv) أو ألصق الأعمدة مباشرة:</label>
            <div class="flex items-center gap-2">
              <button type="button" id="bulkDownloadTemplateBtn" class="text-emerald-700 hover:underline font-bold text-xs">تنزيل نموذج إكسل</button>
              <input type="file" id="bulkCsvFileInput" accept=".xlsx,.xls,.csv,.txt" class="hidden">
              <button type="button" id="bulkChooseFileBtn" class="app-btn-sm bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100">اختيار ملف إكسل</button>
            </div>
          </div>
          <textarea id="bulkPasteTextarea" rows="5" placeholder="الترتيب المعتمد (حسب بطاقة المستفيد):&#10;رقم الهوية | الاسم الكامل | رقم الهاتف | تاريخ الميلاد | الحالة الاجتماعية | أفراد الأسرة | المستوى التعليمي | العنوان | الوضع الصحي | ملاحظات" class="app-input text-xs"></textarea>
        </div>

        <div id="bulkPreviewSection" class="hidden space-y-2">
          <div class="flex items-center justify-between">
            <h5 class="font-bold text-slate-800 text-xs">معاينة الصفوف قبل الحفظ (أول <span class="num-en">15</span> صفاً):</h5>
            <div id="bulkStatsBadge" class="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">جاهز</div>
          </div>
          <div class="max-h-48 overflow-y-auto border border-slate-200 rounded-xl overflow-x-auto max-w-full">
            <table class="w-full text-right text-[11px]">
              <thead class="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr><th class="p-2">رقم الهوية</th><th class="p-2">الاسم</th><th class="p-2">الهاتف</th><th class="p-2">أفراد الأسرة</th><th class="p-2">الوضع الصحي</th><th class="p-2">حالة النظام</th></tr>
              </thead>
              <tbody id="bulkPreviewTableBody" class="divide-y divide-slate-100 bg-white"></tbody>
            </table>
          </div>
          <nav id="bulkPreviewPaginationBar" class="list-pagination no-print" aria-label="صفحات معاينة الاستيراد" hidden></nav>
        </div>

        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="bulkImportModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="button" id="bulkConfirmBtn" disabled class="app-btn border border-emerald-500 text-emerald-700 disabled:border-slate-300 disabled:text-slate-400 disabled:cursor-not-allowed shadow-sm">اعتماد وحفظ الكشف</button>
        </div>
      </div>
    </div>
  </div>`,
        beneficiaryModal: `<div id="beneficiaryModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="beneficiaryModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-teal-600 modal-card max-w-lg max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="beneficiaryModalTitle" class="font-bold text-base">إضافة مستفيد جديد</h3>
        <button type="button" data-close-modal="beneficiaryModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <form id="beneficiaryForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <input type="hidden" id="benEditingRequestId" value="">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="app-label">رقم الهوية (أرقام فقط) *</label><input type="text" id="benNationalId" required inputmode="numeric" pattern="[0-9]{5,15}" title="أدخل رقم هوية صحيحاً" placeholder="401234567" class="app-input font-bold num-en"></div>
          <div><label class="app-label">الاسم الكامل *</label><input type="text" id="benFullName" required placeholder="الاسم الرباعي" class="app-input"></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="app-label">رقم الهاتف الجوال</label><input type="tel" lang="en" id="benPhone" placeholder="059xxxxxxx" class="app-input num-en"></div>
          <div><label class="app-label">تاريخ الميلاد</label><input type="hidden" id="benDob" class="split-date-input" data-year-min="1920"></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="app-label">الحالة الاجتماعية</label><input type="text" id="benMaritalStatus" list="maritalDatalist" placeholder="اختر أو اكتب الحالة الاجتماعية..." class="app-input"><datalist id="maritalDatalist"></datalist></div>
          <div><label class="app-label">أفراد الأسرة</label><input type="number" lang="en" id="benFamilyCount" min="1" max="30" placeholder="غير محدد" class="app-input num-en"></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="app-label">العنوان بالتفصيل</label><input type="text" id="benAddress" placeholder="المنطقة، الحي، المعلم..." class="app-input"></div>
          <div>
            <label class="app-label">الوضع الصحي</label>
            <input type="text" id="benHealthStatus" list="healthDatalist" placeholder="اختر أو اكتب الوضع الصحي..." class="app-input">
            <datalist id="healthDatalist"></datalist>
          </div>
        </div>
        <div id="benNeedyDifficultyWrap" class="hidden space-y-2.5">
          <div>
            <label class="app-label">درجة الصعوبة (الحالات)</label>
            <input type="text" id="benNeedyDifficultySelect" list="difficultyDatalist" placeholder="اختر أو اكتب درجة الصعوبة..." class="app-input"><datalist id="difficultyDatalist"></datalist>
          </div>
        </div>
        <div><label class="app-label">ملاحظات البحث الاجتماعي والوضع المعيشي</label><textarea id="benNotes" rows="2" placeholder="أي تفاصيل مهمة عن دخل الأسرة، السكن..." class="app-input"></textarea></div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="beneficiaryModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-teal-500 text-teal-700 hover:border-teal-600 shadow-sm">حفظ السجل</button>
        </div>
      </form>
    </div>
  </div>`,
        selfRegPickerModal: `<div id="selfRegPickerModal" role="dialog" aria-modal="true" aria-labelledby="selfRegPickerTitle" class="fixed inset-0 z-[65] flex hidden modal-backdrop" data-modal="selfRegPickerModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-teal-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
        <h3 id="selfRegPickerTitle" class="font-bold text-base">اختيار من قاعدة البيانات</h3>
        <button type="button" data-close-modal="selfRegPickerModal" class="app-btn-sm border border-slate-300 text-slate-700">إغلاق</button>
      </div>
      <div class="p-4 space-y-3 min-h-0 overflow-y-auto flex-1">
        <form id="selfRegPickerSearchForm" class="flex items-center gap-2">
          <input type="search" id="selfRegPickerSearchInput" aria-label="البحث في قاعدة البيانات" placeholder="ابحث بالاسم أو الهوية أو الهاتف" class="app-input min-w-0 flex-1">
          <button type="submit" class="app-btn border border-teal-500 text-teal-700 shrink-0">بحث</button>
        </form>
        <p id="selfRegPickerStatus" role="status" class="hidden text-xs text-slate-500"></p>
        <p class="text-xs text-slate-600">الإجمالي: <span id="selfRegPickerTotal" class="num-en font-bold">0</span></p>
        <div class="max-w-full max-h-[55vh] overflow-auto rounded-xl border border-slate-200">
          <table class="w-full text-xs text-right">
            <thead class="sticky top-0 bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" class="p-2 text-center">
                  <label class="inline-flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" id="selfRegPickerSelectPage" aria-label="تحديد جميع عناصر الصفحة الحالية" title="تحديد أو إلغاء تحديد الصفحة الحالية">
                    اختيار
                  </label>
                </th>
                <th scope="col" class="p-2">الاسم الكامل</th>
                <th scope="col" class="p-2">رقم الهوية</th>
                <th scope="col" class="p-2">الهاتف</th>
                <th scope="col" class="p-2 text-center">أفراد الأسرة</th>
              </tr>
            </thead>
            <tbody id="selfRegPickerRows" class="divide-y divide-slate-100"></tbody>
          </table>
        </div>
        <nav id="selfRegPickerPaginationBar" class="list-pagination no-print" aria-label="صفحات الاختيار من قاعدة البيانات" hidden></nav>
      </div>
      <div class="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap">
        <button type="button" data-close-modal="selfRegPickerModal" class="app-btn border border-slate-300 text-slate-700">إلغاء</button>
        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" id="selfRegPickerSelectAll" title="يشمل جميع نتائج البحث في كل الصفحات" class="app-btn border border-slate-300 text-slate-700 disabled:opacity-50" disabled>تحديد الكل</button>
          <button type="button" id="selfRegPickerConfirmBtn" class="app-btn border border-teal-500 text-teal-700 disabled:opacity-50" disabled>اعتماد الاختيار (<span id="selfRegPickerCount" class="num-en" aria-live="polite">0</span>)</button>
        </div>
      </div>
    </div>
  </div>`,
        profileModal: `<div id="profileModal" class="fixed inset-0 z-[65] flex items-center justify-center hidden modal-backdrop" data-modal="profileModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-teal-600 modal-card max-w-lg max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="font-bold text-base">بطاقة معلومات المستفيد</h3>
        <button type="button" data-close-modal="profileModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="p-4 sm:p-5 overflow-y-auto space-y-4 text-right text-xs min-h-0 flex-1">
        <div class="bg-teal-50/70 p-3.5 rounded-xl border border-teal-200 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <h4 id="profName" class="font-black text-base text-slate-900">-</h4>
          </div>
          <span id="profId" class="text-xs font-extrabold text-slate-800 bg-white px-2.5 py-1 rounded-lg border border-teal-200 num-en">رقم الهوية: -</span>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div><span class="text-slate-500 block">الجوال:</span> <strong id="profPhone" class="num-en font-bold">-</strong></div>
          <div><span class="text-slate-500 block">تاريخ الميلاد:</span> <strong id="profDob" class="num-en font-bold">-</strong></div>
          <div><span class="text-slate-500 block">العمر:</span> <strong id="profAge" class="num-en font-bold">-</strong></div>
          <div><span class="text-slate-500 block">أفراد الأسرة:</span> <strong id="profFamilyCount" class="num-en font-bold">-</strong></div>
        </div>

        <div id="profNotesBox" class="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 hidden">
          <span class="font-bold block mb-1">ملاحظات البحث الميداني:</span>
          <p id="profNotes" class="leading-relaxed"></p>
        </div>

        <section id="profAidHistoryBox" aria-labelledby="profAidHistoryTitle" class="space-y-2">
          <h4 id="profAidHistoryTitle" class="text-sm font-bold text-slate-800">المساعدات المستلمة</h4>
          <div class="max-w-full overflow-x-auto rounded-xl border border-slate-200">
            <table class="w-full text-right">
              <thead class="bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" class="px-2 py-1.5 text-xs">التاريخ</th>
                  <th scope="col" class="px-2 py-1.5 text-xs">النوع</th>
                  <th scope="col" class="px-2 py-1.5 text-xs">المساعدة / الوصف</th>
                  <th scope="col" class="px-2 py-1.5 text-xs">القيمة</th>
                </tr>
              </thead>
              <tbody id="profAidHistoryRows" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
          <nav id="profileAidPaginationBar" class="list-pagination no-print" aria-label="صفحات المساعدات المستلمة" hidden></nav>
        </section>

        <section id="profTrainingHistoryBox" aria-labelledby="profTrainingHistoryTitle" class="space-y-2">
          <h4 id="profTrainingHistoryTitle" class="text-sm font-bold text-slate-800">التدريب وورش العمل</h4>
          <div class="max-w-full overflow-x-auto rounded-xl border border-slate-200">
            <table class="w-full text-right">
              <thead class="bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" class="px-2 py-1.5 text-xs">التاريخ</th>
                  <th scope="col" class="px-2 py-1.5 text-xs">عنوان التدريب</th>
                  <th scope="col" class="px-2 py-1.5 text-xs">المدرّب</th>
                  <th scope="col" class="px-2 py-1.5 text-xs">المكان</th>
                </tr>
              </thead>
              <tbody id="profTrainingHistoryRows" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
          <nav id="profileTrainingPaginationBar" class="list-pagination no-print" aria-label="صفحات التدريب المسجل" hidden></nav>
        </section>

      </div>

      <div class="p-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print">
        <button type="button" id="profPrintBtn" class="app-btn bg-white hover:bg-slate-50 text-slate-700 border border-slate-300"><svg class="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg><span>طباعة</span></button>
        <button type="button" id="profOpenDbCardBtn" class="app-btn border border-teal-600 text-teal-700 font-bold">عرض البطاقة</button>
        <button type="button" data-close-modal="profileModal" class="app-btn bg-slate-200 hover:bg-slate-300 text-slate-700">إغلاق</button>
      </div>
    </div>
  </div>`,
        excelMappingModal: `<div id="excelMappingModal" class="fixed inset-0 z-[9998] flex items-center justify-center hidden modal-backdrop" data-modal="excelMappingModal">
    <div class="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-emerald-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/95 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
        <div>
          <h3 class="font-bold text-base">معاينة وتطابق أعمدة ملف الإكسل</h3>
        </div>
        <button type="button" data-close-modal="excelMappingModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-right flex-1 min-h-0">
        <div class="flex flex-wrap items-center justify-between gap-2 bg-emerald-50/70 border border-emerald-200 px-3.5 py-2.5 rounded-xl">
          <span class="text-slate-700">إجمالي الصفوف الجاهزة للاستيراد: <strong id="mapTotalRowsCount" class="text-emerald-800 font-black num-en">0</strong></span>
          <span class="text-[11px] text-slate-500">يمكنك تعديل مطابقة أي عمود يدوياً أو اختيار «تجاهل / غير موجود»</span>
        </div>

        <div class="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div class="overflow-x-auto max-h-64 overflow-y-auto max-w-full">
            <table class="w-full text-right text-xs">
              <thead class="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  <th class="p-2.5 w-1/3">حقل البرنامج المطلوب</th>
                  <th class="p-2.5 w-2/3">العمود المطابق في ملف الإكسل</th>
                </tr>
              </thead>
              <tbody id="excelMappingTableBody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
        </div>

        <div class="space-y-1.5">
          <h4 class="font-bold text-slate-800 text-xs">معاينة أول <span class="num-en">3</span> صفوف كما ستُحفظ فعلياً:</h4>
          <div class="border border-slate-200 rounded-xl overflow-x-auto bg-white max-w-full">
            <table class="w-full text-right text-[11px]">
              <thead id="excelMappingPreviewHead" class="bg-slate-50 text-slate-700 font-bold border-b border-slate-200"></thead>
              <tbody id="excelMappingPreviewBody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 flex-wrap">
        <button type="button" data-close-modal="excelMappingModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
        <button type="button" id="confirmExcelMappingBtn" class="app-btn border border-emerald-500 text-emerald-700 hover:border-emerald-600 shadow-sm">تأكيد واستيراد البيانات</button>
      </div>
    </div>
  </div>`,
        selfRegFamilyModal: `<div id="selfRegFamilyModal" class="fixed inset-0 z-[70] flex items-center justify-center hidden modal-backdrop" data-modal="selfRegFamilyModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-emerald-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h3 id="selfRegFamilyTitle" class="font-bold text-base">أفراد الأسرة والأبناء</h3>
          <p id="selfRegFamilySubtitle" class="text-xs text-slate-500 mt-0.5">-</p>
        </div>
        <button type="button" data-close-modal="selfRegFamilyModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-right min-h-0 flex-1">
        <div id="selfRegSpouseBox" class="hidden p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
          <div class="font-bold text-slate-800">بيانات الزوج / الزوجة:</div>
          <div id="selfRegSpouseDetails" class="text-slate-600 leading-relaxed">-</div>
        </div>
        <div id="selfRegFamilyList" class="space-y-2"></div>
        <nav id="familyPaginationBar" class="list-pagination no-print" aria-label="صفحات أفراد الأسرة" hidden></nav>
      </div>
      <div class="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end flex-wrap">
        <button type="button" data-close-modal="selfRegFamilyModal" class="app-btn border border-slate-300 text-slate-700">إغلاق</button>
      </div>
    </div>
  </div>`,
        selfRegEditModal: `<div id="selfRegEditModal" class="fixed inset-0 z-[70] hidden modal-backdrop" data-modal="selfRegEditModal">
    <div class="w-full flex flex-col border-t-4 border-t-emerald-600 modal-card max-w-2xl rounded-2xl" role="dialog" aria-modal="true" aria-labelledby="selfRegCardTitle">
      <div class="selfreg-modal-header px-4 sm:px-6 py-2 border-b no-print">
        <div class="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div>
            <h3 id="selfRegCardTitle" class="font-bold text-sm leading-snug flex flex-wrap items-center gap-1.5">
              <span>بطاقة ملف الأسرة وطلب التسجيل</span>
              <span id="selfRegCardTypeBadge" class="hidden px-2.5 py-0.5 rounded-full border border-indigo-400 bg-indigo-50 text-indigo-800 text-xs font-bold">طلب تعديل</span>
            </h3>
          </div>
          <button type="button" data-close-modal="selfRegEditModal" aria-label="إغلاق" class="text-slate-500 hover:text-rose-600 p-1.5 rounded-lg border border-slate-300 transition">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
      </div>

      <form id="selfRegEditForm" class="max-w-5xl mx-auto w-full p-4 sm:p-8 space-y-6 text-right">
        <input type="hidden" id="selfRegEditId" value="">

        <!-- Section 1: Head of Family -->
        <div class="selfreg-section-card p-4 sm:p-6 rounded-2xl border space-y-4">
          <div class="flex items-center gap-2 border-b border-slate-200 pb-2.5">
            <span class="w-7 h-7 rounded-lg bg-emerald-600 text-white font-bold text-sm flex items-center justify-center num-en">1</span>
            <h4 class="font-extrabold text-base sm:text-lg">القسم الأول: بيانات رب الأسرة</h4>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="app-label">رقم الهوية (9 أرقام) *</label>
              <input type="text" id="selfRegEditNationalId" required inputmode="numeric" maxlength="15" pattern="[0-9]{5,15}" class="app-input font-bold num-en text-base">
            </div>
            <div>
              <label class="app-label">الاسم الكامل *</label>
              <input type="text" id="selfRegEditFullName" required class="app-input text-base font-semibold">
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label class="app-label">تاريخ الميلاد</label>
              <input type="hidden" id="selfRegEditDob" class="split-date-input" data-year-min="1930" data-year-max="2026">
            </div>
            <div>
              <label class="app-label">رقم الهاتف</label>
              <input type="tel" lang="en" id="selfRegEditPhone" class="app-input num-en text-base">
            </div>
            <div>
              <label class="app-label">رقم الواتساب</label>
              <div class="flex items-center gap-2">
                <input type="tel" lang="en" id="selfRegEditWhatsapp" class="app-input num-en text-base flex-1">
                <a id="selfRegWhatsappLink" href="#" target="_blank" rel="noopener noreferrer" title="مراسلة عبر واتساب" class="hidden app-btn px-3 border border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 shrink-0 text-sm">واتساب</a>
              </div>
            </div>
          </div>
        </div>

        <!-- Section 2: Spouse -->
        <div class="selfreg-section-card p-4 sm:p-6 rounded-2xl border space-y-4">
          <div class="flex items-center gap-2 border-b border-slate-200 pb-2.5">
            <span class="w-7 h-7 rounded-lg bg-sky-600 text-white font-bold text-sm flex items-center justify-center num-en">2</span>
            <h4 class="font-extrabold text-base sm:text-lg">القسم الثاني: الحالة الاجتماعية وبيانات الزوج / الزوجة</h4>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="app-label">الحالة الاجتماعية</label>
              <select id="selfRegEditMaritalStatus" class="app-input text-base">
                <option value="">-- اختر الحالة الاجتماعية --</option>
                <option value="متزوج/متزوجة">متزوج/متزوجة</option>
                <option value="أعزب/عزباء">أعزب/عزباء</option>
                <option value="أرمل/أرملة">أرمل/أرملة</option>
                <option value="مطلق/مطلقة">مطلق/مطلقة</option>
                <option value="مهجور/ة">مهجور/ة</option>
              </select>
            </div>
            <div>
              <label class="app-label">هاتف الزوج / الزوجة (اختياري)</label>
              <input type="tel" lang="en" id="selfRegEditSpousePhone" class="app-input num-en text-base">
            </div>
          </div>
          <div id="selfRegEditSpouseSection" class="hidden grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200/80">
            <div>
              <label class="app-label">اسم الزوج / الزوجة</label>
              <input type="text" id="selfRegEditSpouseName" class="app-input text-base">
            </div>
            <div>
              <label class="app-label">رقم هوية الزوج / الزوجة (9 أرقام)</label>
              <input type="text" id="selfRegEditSpouseNationalId" inputmode="numeric" maxlength="15" class="app-input num-en text-base">
            </div>
            <div>
              <label class="app-label">تاريخ ميلاد الزوج / الزوجة</label>
              <input type="hidden" id="selfRegEditSpouseDob" class="split-date-input" data-year-min="1930" data-year-max="2026">
            </div>
          </div>
        </div>

        <!-- Section 3: Family Members & Children -->
        <div class="selfreg-section-card p-4 sm:p-6 rounded-2xl border space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
            <div class="flex items-center gap-2">
              <span class="w-7 h-7 rounded-lg bg-amber-600 text-white font-bold text-sm flex items-center justify-center num-en">3</span>
              <h4 class="font-extrabold text-base sm:text-lg">القسم الثالث: أفراد الأسرة والأبناء</h4>
            </div>
            <div class="flex items-center gap-3">
              <div class="flex items-center gap-2">
                <label class="app-label mb-0 whitespace-nowrap">إجمالي أفراد الأسرة:</label>
                <input type="number" lang="en" id="selfRegEditFamilyCount" min="1" max="30" class="app-input num-en w-24 text-center font-bold">
              </div>
              <button type="button" id="selfRegAddMemberBtn" class="app-btn-sm border border-emerald-600 text-emerald-700 font-bold">+ إضافة فرد</button>
            </div>
          </div>
          <div id="selfRegEditFamilyMembersList" class="space-y-3"></div>
          <div id="selfRegNoMembersHint" class="hidden p-4 text-center text-slate-400 rounded-xl border border-dashed text-sm">لا يوجد أفراد مسجلون حالياً. اضغط «+ إضافة فرد» لإضافة عضو جديد.</div>
        </div>

        <!-- Section 4: Health & Address -->
        <div class="selfreg-section-card p-4 sm:p-6 rounded-2xl border space-y-4">
          <div class="flex items-center gap-2 border-b border-slate-200 pb-2.5">
            <span class="w-7 h-7 rounded-lg bg-rose-700 text-white font-bold text-sm flex items-center justify-center num-en">4</span>
            <h4 class="font-extrabold text-base sm:text-lg">القسم الرابع: الوضع الصحي والعنوان</h4>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="app-label">الوضع الصحي</label>
              <div class="selfreg-radio-box flex items-center gap-4 min-h-[46px] px-3 rounded-xl border">
                <label class="inline-flex items-center gap-2 cursor-pointer text-base">
                  <input type="radio" name="selfRegHealthRadio" value="سليم" class="w-4 h-4 accent-emerald-600">
                  <span>سليم</span>
                </label>
                <label class="inline-flex items-center gap-2 cursor-pointer text-base">
                  <input type="radio" name="selfRegHealthRadio" value="مريض / ذو إعاقة" class="w-4 h-4 accent-rose-600">
                  <span>مريض / ذو إعاقة</span>
                </label>
              </div>
            </div>
            <div>
              <label class="app-label">العنوان بالتفصيل</label>
              <input type="text" id="selfRegEditAddress" class="app-input text-base">
            </div>
          </div>
          <div id="selfRegEditHealthDetailsWrap" class="hidden">
            <label class="app-label">تفاصيل الحالة الصحية / الإعاقة</label>
            <input type="text" id="selfRegEditHealthDetails" placeholder="اذكر تفاصيل المرض المزمن أو نوع الإعاقة..." class="app-input text-base">
          </div>
          <div>
            <label class="app-label">ملاحظات إضافية</label>
            <textarea id="selfRegEditNotes" rows="3" class="app-input text-base"></textarea>
          </div>
        </div>
      </form>

      <div class="selfreg-modal-footer px-3 sm:px-6 py-2 border-t no-print" dir="rtl">
        <div class="selfreg-footer-actions">
          <button type="button" data-close-modal="selfRegEditModal" class="app-btn border border-slate-300 text-slate-700">إغلاق</button>
          <button type="button" id="selfRegPrintBtn" class="app-btn border border-slate-400 text-slate-800">طباعة</button>
        </div>
        <button type="submit" id="selfRegSaveChangesBtn" form="selfRegEditForm" hidden disabled class="app-btn border border-emerald-600 text-emerald-700 font-bold">حفظ</button>
      </div>
    </div>
  </div>`,
      };

      function mountRegistrantsModals() {
        for (const anchor of document.querySelectorAll('template[data-registrants-mount]')) {
          anchor.innerHTML = registrantsModalMarkup[anchor.dataset.registrantsMount];
          anchor.replaceWith(anchor.content);
        }
      }

      mountRegistrantsModals();

      return {
        bindRegistrantEvents, handleRegistrantAction, handleRegistrantNotifications,
        handleRegistrantSelectionChange, DUPLICATE_GROUP_MESSAGE, DUPLICATE_WORKSPACE_MESSAGE, canUseSelfRegPicker,
        canViewBellMessage, filterRegistrantImport, formatFamilyMemberText, getFilteredSelfRegistrations,
        loadCitizenNotifications, mergeCloudRegistrants, registrantInWorkspace, registrationConflictMessage,
        renderApprovalsView, renderBeneficiaries, renderMyRequestsView, renderSelfRegPicker,
        renderSelfRegistrationsView, selectedRegistrantIdsForWorkspace, selfRegPickerKey, setBeneficiaryViewMode,
        setSelfRegViewMode, syncCreatorFilterDropdown, updatePendingBadges,
      };
};
