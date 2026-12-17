// Lazy modal & inline panel template registry
window.__tamkeenModules = window.__tamkeenModules || {};
window.__tamkeenModules.modals = function createTamkeenModals(deps) {
  'use strict';

  const { initSplitDateDropdowns, syncAllDynamicDropdowns, syncAddonsQuickInputs, updateRoleUI } = deps;
  const mounted = new Set();
  const binders = new Map();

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
          <input type="password" id="newUserPassword" required minlength="12" autocomplete="new-password" placeholder="••••••••" class="app-input num-en">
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
            <input type="password" id="chgPwdNewInput" minlength="12" autocomplete="new-password" placeholder="••••••••" class="app-input num-en pl-9">
            <button type="button" data-toggle-pwd="chgPwdNewInput" title="إظهار / إخفاء كلمة المرور" class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 !border-0">
              <svg class="w-4 h-4 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
            </button>
          </div>
        </div>
        <div>
          <label class="app-label">تأكيد كلمة المرور الجديدة</label>
          <div class="relative">
            <input type="password" id="chgPwdConfirmInput" minlength="12" autocomplete="new-password" placeholder="••••••••" class="app-input num-en pl-9">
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

  const operationsModalMarkup = {
        aidModal: `<div id="aidModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="aidModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-sky-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="aidModalTitle" class="font-bold text-base">تسجيل مساعدة</h3>
        <button type="button" data-close-modal="aidModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <form id="aidForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <input type="hidden" id="aidEditId" value="new">
        <div class="bg-indigo-50/60 p-2.5 rounded-xl border border-indigo-200/80">
          <label class="app-label text-indigo-900">اسم المساعدة</label>
          <input type="text" id="aidTemplateQuickSelect" list="aidTemplatesDatalist" placeholder="اختر من الملحقات أو اكتب اسم المساعدة يدوياً..." class="app-input text-xs"><datalist id="aidTemplatesDatalist"></datalist>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="app-label">محتويات المساعدة *</label>
            <input type="text" id="aidDescription" required placeholder="مثلاً: سلة غذائية رمضانية..." class="app-input">
          </div>
          <div>
            <label class="app-label">اسم الموظف المسلم *</label>
            <input type="text" id="aidStaff" required placeholder="اسم الباحث" class="app-input">
          </div>
        </div>
        <div>
          <label class="app-label">الجهة المانحة / المتبرع (اختياري)</label>
          <input type="text" id="aidDonorId" list="donorsDatalist" placeholder="اختر المانح أو اكتب اسمه يدوياً..." class="app-input">
          <datalist id="donorsDatalist"></datalist>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="app-label">تاريخ التسليم *</label>
            <input type="hidden" id="aidDate" class="split-date-input" data-required="true" data-year-min="2015" data-year-max="2030">
          </div>
          <div>
            <label class="app-label">نوع المساعدة *</label>
            <input type="text" id="aidType" list="aidTypesDatalist" required placeholder="اختر أو اكتب نوع المساعدة..." class="app-input"><datalist id="aidTypesDatalist"></datalist>
          </div>
          <div>
            <label class="app-label">عدد المستفيدين</label>
            <input type="number" lang="en" id="aidBeneficiaryCount" min="0" readonly value="0" class="app-input num-en font-extrabold">
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="app-label">القيمة أو الكمية</label>
            <input type="text" id="aidAmount" placeholder="مثلاً: 500 شيكل" class="app-input">
          </div>
          <div>
            <label class="app-label">ملاحظات</label>
            <input type="text" id="aidNotes" placeholder="حالة الاستلام، جهة مانحة..." class="app-input">
          </div>
        </div>

        <!-- Dedicated Names Picker Card Trigger -->
        <div class="p-3 bg-sky-50/70 border border-sky-200 rounded-xl flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="font-bold text-slate-800 block">أسماء المستفيدين من المساعدة</span>
            <span class="text-[11px] text-slate-600">العدد المحدد: <strong id="aidSelectedCountText" class="text-sky-800 font-black num-en">0</strong></span>
          </div>
          <button type="button" id="aidOpenPickerBtn" class="app-btn border border-sky-500 text-sky-700 hover:border-sky-600 shadow-sm">
            إدارة واختيار الأسماء
          </button>
        </div>

        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="aidModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-sky-500 text-sky-700 hover:border-sky-600 shadow-sm">حفظ التوثيق</button>
        </div>
      </form>
    </div>
  </div>`,
        aidViewModal: `<div id="aidViewModal" class="fixed inset-0 z-[60] flex items-center justify-center hidden modal-backdrop" data-modal="aidViewModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-sky-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="font-bold text-base">توثيق تسليم المساعدة</h3>
        <button type="button" data-close-modal="aidViewModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-right min-h-0 flex-1">
        <div class="bg-sky-50/70 p-3.5 rounded-xl border border-sky-200 space-y-1">
          <h4 id="aidViewTitle" class="font-black text-sm sm:text-base text-slate-900">-</h4>
          <p id="aidViewStaffDate" class="text-xs text-sky-900 font-semibold">-</p>
        </div>

        <div class="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div><span class="text-slate-500">إجمالي المستفيدين:</span> <strong id="aidViewCount" class="font-bold num-en text-slate-800">0</strong></div>
          <div><span class="text-slate-500">النوع والقيمة:</span> <strong id="aidViewTypeAmount" class="font-bold text-slate-800">-</strong></div>
        </div>

        <div id="aidViewNotesWrap" class="hidden p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-700">
          <span class="font-bold text-slate-800">ملاحظات: </span><span id="aidViewNotes">-</span>
        </div>

        <div>
          <h4 class="font-bold text-slate-800 mb-2">المستفيدون الموثق استلامهم:</h4>
          <div id="aidViewRecipientsList"></div>
          <nav id="aidRecipientsPaginationBar" class="list-pagination no-print" aria-label="صفحات مستفيدي المساعدة" hidden></nav>
        </div>
      </div>

      <div class="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 no-print flex-wrap">
        <button type="button" id="aidPrintBtn" class="app-btn bg-white hover:bg-slate-50 text-slate-700 border border-slate-300"><svg class="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg><span>طباعة</span></button>
        <button type="button" data-close-modal="aidViewModal" class="app-btn bg-slate-200 hover:bg-slate-300 text-slate-800">إغلاق</button>
      </div>
    </div>
  </div>`,
        workshopModal: `<div id="workshopModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="workshopModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="workshopModalTitle" class="font-bold text-base">توثيق برنامج تدريب أو نشاط تدريبي</h3>
        <button type="button" data-close-modal="workshopModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <form id="workshopForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <input type="hidden" id="wsEditId" value="new">

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="app-label">اسم التدريب أو النشاط *</label><input type="text" id="wsTitle" required placeholder="مثلاً: دورة تمكين الحرف اليدوية" class="app-input"></div>
          <div><label class="app-label">اسم المدرب أو الجهة *</label><input type="text" id="wsTrainer" list="wsTrainersDatalist" required placeholder="أ. أحمد خليل" class="app-input"><datalist id="wsTrainersDatalist"></datalist><datalist id="wsLocationsDatalist"></datalist></div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label class="app-label">تاريخ التنفيذ *</label><input type="hidden" id="wsDate" class="split-date-input" data-required="true" data-year-min="2015" data-year-max="2030"></div>
          <div><label class="app-label">مكان الانعقاد</label><input type="text" id="wsLocation" list="wsLocationsDatalist" placeholder="قاعة الجمعية" class="app-input"></div>
          <div><label class="app-label">عدد الحضور</label><input type="number" lang="en" id="wsAttendeeCount" min="0" readonly value="0" class="app-input num-en font-extrabold"></div>
        </div>
        <div>
          <label class="app-label">الجهة المانحة / المتبرع (اختياري)</label>
          <input type="text" id="wsDonorId" list="donorsDatalist" placeholder="اختر المانح أو اكتب اسمه يدوياً..." class="app-input">
        </div>

        <!-- Dedicated Names Picker Card Trigger -->
        <div class="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="font-bold text-slate-800 block">أسماء المشاركين في التدريب</span>
            <span class="text-[11px] text-slate-600">العدد المحدد: <strong id="wsSelectedCountText" class="text-amber-800 font-black num-en">0</strong></span>
          </div>
          <button type="button" id="wsOpenPickerBtn" class="app-btn border border-amber-500 text-amber-700 hover:border-amber-600 shadow-sm">
            إدارة واختيار الأسماء
          </button>
        </div>

        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="workshopModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-amber-500 text-amber-700 hover:border-amber-600 shadow-sm">حفظ التوثيق</button>
        </div>
      </form>
    </div>
  </div>`,
        namesPickerModal: `<div id="namesPickerModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="namesPickerModal">
    <div id="namesPickerCard" class="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/95 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
        <div>
          <h3 id="pickerModalTitle" class="font-bold text-base">بطاقة اختيار وإدارة الأسماء</h3>
        </div>
        <button type="button" data-close-modal="namesPickerModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right flex-1 min-h-0">
        <!-- Toolbar: Search + Excel Import/Export -->
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
          <div class="flex-1 flex items-center gap-2">
            <input type="text" id="pickerSearchInput" placeholder="ابحث بالاسم أو رقم الهوية أو الهاتف..." class="app-input flex-1">
            <button type="button" id="pickerSearchBtn" class="app-btn border border-emerald-500 text-emerald-700 shrink-0">بحث</button>
          </div>
          <div class="admin-only flex flex-wrap items-center gap-2">
            <button type="button" id="pickerExportExcelBtn" class="app-btn bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300" title="تصدير إكسل (.xlsx)"><svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg><span>إكسل (.xlsx)</span></button>
            <button type="button" id="pickerToggleImportBtn" class="admin-only app-btn border border-emerald-500 text-emerald-700 hover:border-emerald-600 shadow-sm" title="استيراد إكسل"><svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg><span>إكسل</span></button>
          </div>
        </div>

        <!-- Expandable Excel Import Inside the Names Card -->
        <div id="pickerImportBox" class="admin-only hidden p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-slate-700">ارفع ملف (.xlsx / .csv) أو ألصق الأعمدة (حسب بطاقة المستفيد):</span>
            <div>
              <input type="file" id="pickerExcelFileInput" accept=".xlsx,.xls,.csv,.txt" class="hidden">
              <button type="button" id="pickerChooseFileBtn" class="app-btn-sm bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100">اختيار ملف إكسل</button>
            </div>
          </div>
          <textarea id="pickerPasteInput" rows="3" placeholder="رقم الهوية | الاسم الكامل | الهاتف | تاريخ الميلاد | الحالة الاجتماعية | أفراد الأسرة | التعليم | العنوان | الصحة | ملاحظات" class="app-input text-xs"></textarea>
          <div class="flex items-center justify-between gap-2">
            <span id="pickerImportStatus" class="text-[11px] text-slate-500">الأسماء الموجودة تُجلب تلقائياً دون تكرار وتُضاف الجديدة للقاعدة.</span>
            <button type="button" id="pickerApplyPasteBtn" class="app-btn-sm border border-emerald-500 text-emerald-700 hover:border-emerald-600">تطبيق الأسماء</button>
          </div>
        </div>

        <!-- Select All / Clear + Count -->
        <div class="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
          <div class="flex items-center gap-2">
            <button type="button" id="pickerSelectAllBtn" class="app-btn-sm bg-white border border-slate-300 text-slate-700 hover:bg-slate-100">تحديد الظاهرين</button>
            <button type="button" id="pickerClearAllBtn" class="app-btn-sm bg-white border border-slate-300 text-slate-700 hover:bg-slate-100">إلغاء التحديد</button>
          </div>
          <span class="font-bold text-slate-700">المحدد حالياً: <strong id="pickerSelectedBadge" class="text-emerald-700 font-black num-en">0</strong></span>
        </div>

        <!-- Spacious Clear Table of Names & National IDs -->
        <div class="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div class="overflow-x-auto max-h-72 overflow-y-auto max-w-full">
            <table class="w-full text-right text-xs">
              <thead class="bg-[#f8fafc] text-slate-700 font-bold border-b border-slate-200 sticky top-0 z-20">
                <tr>
                  <th class="p-2.5 w-10 text-center">اختيار</th>
                  <th class="p-2.5">الاسم الكامل</th>
                  <th class="p-2.5 text-center">رقم الهوية</th>
                  <th class="p-2.5 text-center">الهاتف</th>
                  <th class="p-2.5 text-center">الأسرة</th>
                </tr>
              </thead>
              <tbody id="pickerTableBody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
          <nav id="pickerPaginationBar" class="list-pagination no-print" aria-label="صفحات اختيار الأسماء" hidden></nav>
        </div>
      </div>

      <div class="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between flex-wrap">
        <button type="button" data-close-modal="namesPickerModal" class="app-btn bg-white border border-slate-300 text-slate-700 hover:bg-slate-100">إلغاء</button>
        <button type="button" id="pickerConfirmBtn" class="app-btn border border-emerald-500 text-emerald-700 hover:border-emerald-600 shadow-sm">
          اعتماد الأسماء المحددة (<span id="pickerConfirmCount" class="num-en">0</span>)
        </button>
      </div>
    </div>
  </div>`,
        workshopViewModal: `<div id="workshopViewModal" class="fixed inset-0 z-[60] flex items-center justify-center hidden modal-backdrop" data-modal="workshopViewModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="font-bold text-base">توثيق التدريب</h3>
        <button type="button" data-close-modal="workshopViewModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-right min-h-0 flex-1">
        <div class="bg-amber-50/70 p-3.5 rounded-xl border border-amber-200 space-y-1">
          <h4 id="wsViewTitle" class="font-black text-sm sm:text-base text-slate-900">-</h4>
          <p id="wsViewDateTrainer" class="text-xs text-amber-900 font-semibold">-</p>
        </div>

        <div class="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div><span class="text-slate-500">إجمالي الحضور:</span> <strong id="wsViewCount" class="font-bold num-en text-slate-800">0</strong></div>
          <div><span class="text-slate-500">المكان:</span> <strong id="wsViewLoc" class="font-bold text-slate-800">-</strong></div>
        </div>

        <div>
          <h4 class="font-bold text-slate-800 mb-2">المستفيدون الموثق حضورهم:</h4>
          <div id="wsViewAttendeesList"></div>
          <nav id="workshopAttendeesPaginationBar" class="list-pagination no-print" aria-label="صفحات المشاركين في التدريب" hidden></nav>
        </div>
      </div>

      <div class="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 no-print flex-wrap">
        <button type="button" id="wsPrintBtn" class="app-btn bg-white hover:bg-slate-50 text-slate-700 border border-slate-300"><svg class="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg><span>طباعة</span></button>
        <button type="button" data-close-modal="workshopViewModal" class="app-btn bg-slate-200 hover:bg-slate-300 text-slate-800">إغلاق</button>
      </div>
    </div>
  </div>`,
        aidTemplateModal: `<div id="aidTemplateModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="aidTemplateModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-indigo-600 modal-card max-w-lg max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="aidTemplateModalTitle" class="font-bold text-base">إضافة تصنيف مساعدة</h3>
        <button type="button" data-close-modal="aidTemplateModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <form id="aidTemplateForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <input type="hidden" id="tplEditId" value="new">
        <div><label class="app-label">اسم المساعدة *</label><input type="text" id="tplName" required placeholder="مثلاً: طرد غذائي شهري..." class="app-input"></div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label class="app-label">تاريخ الاعتماد *</label><input type="hidden" id="tplDate" class="split-date-input" data-required="true" data-year-min="2015" data-year-max="2030"></div>
          <div><label class="app-label">النوع *</label><select id="tplType" class="app-input"><option value="عينية">مساعدة عينية</option><option value="مادية">مساعدة مادية</option></select></div>
          <div><label class="app-label">القيمة / الكمية</label><input type="text" id="tplAmount" placeholder="مثلاً: 500 شيكل" class="app-input"></div>
        </div>
        <div><label class="app-label">الملحقات والملاحظات</label><textarea id="tplNotes" rows="2" placeholder="الجهة المانحة، المحتويات، الملحقات..." class="app-input"></textarea></div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="aidTemplateModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-indigo-500 text-indigo-700 hover:border-indigo-600 shadow-sm">حفظ التصنيف</button>
        </div>
      </form>
    </div>
  </div>`,
        trainerModal: `<div id="trainerModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="trainerModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-lg max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="trainerModalTitle" class="font-bold text-base">إضافة مدرب جديد</h3>
        <button type="button" data-close-modal="trainerModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <form id="trainerForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <input type="hidden" id="trnEditId" value="new">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="app-label">اسم المدرب *</label><input type="text" id="trnName" required placeholder="أ. أحمد خليل" class="app-input"></div>
          <div><label class="app-label">التخصص / المجال *</label><input type="text" id="trnSpecialty" required placeholder="مثلاً: مهارات حاسوب" class="app-input"></div>
        </div>
        <div><label class="app-label">رقم الهاتف</label><input type="tel" lang="en" id="trnPhone" placeholder="059xxxxxxx" class="app-input num-en"></div>
        <div><label class="app-label">الملحقات والملاحظات</label><textarea id="trnNotes" rows="2" placeholder="الجهة التابع لها، السيرة، الملحقات..." class="app-input"></textarea></div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="trainerModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-amber-500 text-amber-700 hover:border-amber-600 shadow-sm">حفظ المدرب</button>
        </div>
      </form>
    </div>
  </div>`,
        needyDifficultyModal: `<div id="needyDifficultyModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="needyDifficultyModal">
    <div class="bg-white rounded-2xl shadow-2xl w-full overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-rose-600 modal-card max-w-lg max-h-[85vh] flex flex-col">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="font-bold text-base">تصنيف درجة الصعوبة</h3>
        <button type="button" data-close-modal="needyDifficultyModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="p-4 space-y-3 text-xs text-right min-h-0 flex-1 overflow-y-auto">
        <p class="text-slate-600">سيتم إرسال (<strong id="needyPendingCount" class="text-rose-700 num-en">0</strong>) أسرة إلى شاشة الحالات.</p>
        <div>
          <label class="app-label">اختر درجة الصعوبة *</label>
          <input type="text" id="needySendDifficultySelect" list="difficultyDatalist" placeholder="اختر أو اكتب درجة الصعوبة..." class="app-input">
        </div>
      </div>
      <div class="bg-slate-50 px-4 py-3 border-t border-slate-200 flex items-center justify-end gap-2 flex-wrap">
        <button type="button" data-close-modal="needyDifficultyModal" class="app-btn text-slate-600 bg-white border border-slate-300 hover:bg-slate-100">إلغاء</button>
        <button type="button" id="needyConfirmSendBtn" class="app-btn border border-rose-500 text-rose-700 hover:border-rose-600 shadow-sm">تأكيد الإرسال</button>
      </div>
    </div>
  </div>`,
        lookupItemModal: `<div id="lookupItemModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="lookupItemModal">
    <div class="bg-white rounded-2xl shadow-xl w-full overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-teal-600 modal-card max-w-lg max-h-[85vh] flex flex-col">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="lookupModalTitle" class="font-bold text-base">إضافة بند جديد للقوائم</h3>
        <button type="button" data-close-modal="lookupItemModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <form id="lookupItemForm" class="p-4 sm:p-5 space-y-3 text-xs text-right min-h-0 flex-1 overflow-y-auto">
        <input type="hidden" id="lkpEditIndex" value="-1">
        <input type="hidden" id="lkpOrigCat" value="">
        <div>
          <label class="app-label">القائمة المستهدفة *</label>
          <select id="lkpCategory" required class="app-input">
            <option value="health">الحالة الصحية</option>
            <option value="education">المستوى التعليمي</option>
            <option value="aidType">نوع المساعدة</option>
            <option value="marital">الحالة الاجتماعية</option>
            <option value="difficulty">درجات الصعوبة</option>
            <option value="location">أماكن التدريب</option>
          </select>
        </div>
        <div>
          <label class="app-label">الاسم / القيمة الجديدة *</label>
          <input type="text" id="lkpValue" required placeholder="أدخل النص الذي سيظهر في القوائم..." class="app-input">
        </div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="lookupItemModal" class="app-btn border border-slate-300 text-slate-600 hover:bg-slate-100">إلغاء</button>
          <button type="submit" class="app-btn border border-teal-500 text-teal-700 hover:border-teal-600 shadow-sm">حفظ البند</button>
        </div>
      </form>
    </div>
  </div>`,
        donorModal: `<div id="donorModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="donorModal">
    <div class="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-purple-600 modal-card max-w-lg max-h-[85vh]">
      <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 id="donorModalTitle" class="text-base text-slate-900">إضافة مانح جديد</h3>
        <button type="button" data-close-modal="donorModal" class="text-slate-400 hover:text-slate-700 p-1"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>
      </div>
      <form id="donorForm" class="p-5 overflow-y-auto space-y-3 text-sm min-h-0 flex-1">
        <input type="hidden" id="donorEditId" value="new">
        <div>
          <label class="app-label">اسم المانح أو الجهة المانحة *</label>
          <input type="text" id="donorName" required class="app-input" placeholder="مثال: مؤسسة الرحمة الخيرية">
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="app-label">نوع المانح</label>
            <input type="text" id="donorType" class="app-input" placeholder="اكتب نوع المانح...">
          </div>
          <div>
            <label class="app-label">رقم الهاتف</label>
            <input type="text" id="donorPhone" class="app-input num-en" placeholder="0599000000">
          </div>
        </div>
        <div>
          <label class="app-label">العنوان / المقر</label>
          <input type="text" id="donorAddress" class="app-input" placeholder="المدينة أو الدولة">
        </div>
        <div>
          <label class="app-label">ملاحظات وتفاصيل الاتفاق</label>
          <textarea id="donorNotes" rows="2" class="app-input" placeholder="أي شروط أو تفاصيل إضافية..."></textarea>
        </div>

        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="donorModal" class="app-btn border border-slate-300 text-slate-600">إلغاء</button>
          <button type="submit" class="app-btn border border-purple-500 text-purple-700">حفظ المانح</button>
        </div>
      </form>
    </div>
  </div>`,
        donorViewModal: `<div id="donorViewModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="donorViewModal">
    <div class="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden border border-slate-200 border-t-4 border-t-purple-600 modal-card max-w-2xl max-h-[85vh]">
      <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between no-print">
        <h3 class="text-base text-slate-900">بطاقة بيانات المانح</h3>
        <button type="button" data-close-modal="donorViewModal" class="text-slate-400 hover:text-slate-700 p-1"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>
      </div>
      <div class="p-5 overflow-y-auto space-y-4 text-xs min-h-0 flex-1">
        <div class="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl border border-purple-200">
          <div>
            <h4 id="donorViewName" class="text-base text-slate-900">-</h4>
            <p id="donorViewTypeDate" class="text-slate-600 mt-0.5 num-en">-</p>
          </div>
          <span id="donorViewAmountBadge" class="px-3 py-1 rounded-lg border border-purple-200 text-slate-800 num-en">-</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-xl border border-slate-200">
          <div class="admin-only"><span class="text-slate-500 block">رقم الهاتف:</span> <span id="donorViewPhone" class="num-en text-slate-800">-</span></div>
          <div><span class="text-slate-500 block">نوع المانح:</span> <span id="donorViewType" class="text-slate-800">-</span></div>
          <div><span class="text-slate-500 block">العنوان / المقر:</span> <span id="donorViewAddress" class="text-slate-800">-</span></div>
        </div>
        <div id="donorViewNotesBox" class="hidden p-3 rounded-xl border border-slate-200 text-slate-700">
          <span class="block text-slate-500 mb-1">ملاحظات:</span>
          <p id="donorViewNotes" class="leading-relaxed"></p>
        </div>

        <div class="space-y-2 pt-2">
          <h4 class="text-slate-800">المساعدات المرتبطة بهذا المانح:</h4>
          <div id="donorViewAidsWrap" class="overflow-x-auto rounded-xl border border-slate-200 max-w-full">
            <table class="w-full text-right text-xs">
              <thead class="text-slate-600 border-b border-slate-200">
                <tr>
                  <th class="p-2.5">التاريخ</th>
                  <th class="p-2.5">النوع</th>
                  <th class="p-2.5">اسم / تفاصيل المساعدة</th>
                  <th class="p-2.5">القيمة / الكمية</th>
                  <th class="p-2.5">المستفيدون</th>
                </tr>
              </thead>
              <tbody id="donorViewAidsTableBody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
          <nav id="donorAidPaginationBar" class="list-pagination no-print" aria-label="صفحات مساهمات المانح في المساعدات" hidden></nav>
          <div id="donorViewNoAidsMsg" class="hidden text-center text-slate-400 py-2 text-xs">لا توجد مساعدات مرتبطة بهذا المانح بعد.</div>
        </div>
        <div class="space-y-2 pt-2">
          <h4 class="text-slate-800">التدريب المرتبطة بهذا المانح:</h4>
          <div id="donorViewWsWrap" class="overflow-x-auto rounded-xl border border-slate-200 max-w-full">
            <table class="w-full text-right text-xs">
              <thead class="text-slate-600 border-b border-slate-200">
                <tr>
                  <th class="p-2.5">التاريخ</th>
                  <th class="p-2.5">اسم التدريب</th>
                  <th class="p-2.5">المدرب</th>
                  <th class="p-2.5">الحضور</th>
                </tr>
              </thead>
              <tbody id="donorViewWsTableBody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
          <nav id="donorTrainingPaginationBar" class="list-pagination no-print" aria-label="صفحات مساهمات المانح في التدريب" hidden></nav>
          <div id="donorViewNoWsMsg" class="hidden text-center text-slate-400 py-2 text-xs">لا توجد تدريب مرتبطة بهذا المانح بعد.</div>
        </div>
      </div>
      <div class="p-3.5 border-t border-slate-200 flex items-center justify-between gap-2 no-print flex-wrap">
        <button type="button" id="donorPrintBtn" class="app-btn border border-slate-300 text-slate-700">طباعة</button>
        <button type="button" data-close-modal="donorViewModal" class="app-btn border border-slate-300 text-slate-700">إغلاق</button>
      </div>
    </div>
  </div>`,
        trainingNominateModal: `<div id="trainingNominateModal" class="fixed inset-0 z-50 flex items-center justify-center hidden modal-backdrop" data-modal="trainingNominateModal">
    <div class="bg-white rounded-2xl shadow-xl w-full flex flex-col overflow-hidden animate-fadeIn border border-slate-200 border-t-4 border-t-amber-600 modal-card max-w-lg max-h-[85vh]">
      <div class="bg-slate-50/90 text-slate-900 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 class="text-base text-slate-900">إرسال / ترشيح للتدريب</h3>
        <button type="button" data-close-modal="trainingNominateModal" class="text-slate-400 hover:text-slate-700 p-1">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <form id="trainingNominateForm" class="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs text-right min-h-0 flex-1">
        <div class="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-slate-800">
          عدد الأفراد المحددين للإرسال: <strong id="trNomSelectedCount" class="text-amber-800 num-en">0</strong>
          <span id="trNomApprovalHint" class="hidden block text-[11px] text-amber-800 mt-0.5">ملاحظة: سيتم إرسال الترشيح كطلب موافقة للمدير.</span>
        </div>
        <div>
          <label class="app-label">اختر برنامج تدريب قائم أو أنشئ تدريباً جديداً *</label>
          <select id="trNomExistingWsSelect" class="app-input">
            <option value="__new__">+ إنشاء برنامج تدريب جديد</option>
          </select>
        </div>
        <div id="trNomNewWsFields" class="space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label class="app-label">اسم التدريب / البرنامج التدريبي *</label><input type="text" id="trNomTitle" placeholder="مثلاً: دورة مهارات مهنية" class="app-input"></div>
            <div><label class="app-label">اسم المدرب / الجهة *</label><input type="text" id="trNomTrainer" list="wsTrainersDatalist" placeholder="أ. أحمد خليل" class="app-input"></div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label class="app-label">تاريخ التنفيذ *</label><input type="hidden" id="trNomDate" class="split-date-input" data-year-min="2015" data-year-max="2030"></div>
            <div><label class="app-label">مكان الانعقاد</label><input type="text" id="trNomLocation" list="wsLocationsDatalist" placeholder="قاعة الجمعية" class="app-input"></div>
          </div>
          <div><label class="app-label">الجهة المانحة / المتبرع (اختياري)</label><input type="text" id="trNomDonorId" list="donorsDatalist" placeholder="اختر المانح أو اكتب اسمه يدوياً..." class="app-input"></div>
        </div>
        <div class="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" data-close-modal="trainingNominateModal" class="app-btn border border-slate-300 text-slate-600">إلغاء</button>
          <button type="submit" class="app-btn border border-amber-500 text-amber-700">تأكيد الإرسال للتدريب</button>
        </div>
      </form>
    </div>
  </div>`,
  };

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

  const registries = [
    ['data-admin-mount', adminModalMarkup],
    ['data-operations-mount', operationsModalMarkup],
    ['data-registrants-mount', registrantsModalMarkup],
  ];

  function registerModalBinder(id, fn) {
    if (!id || typeof fn !== 'function') return;
    if (mounted.has(id)) {
      const el = document.getElementById(id);
      if (el) fn(el);
    } else {
      const list = binders.get(id) || [];
      list.push(fn);
      binders.set(id, list);
    }
  }

  function runModalBinders(id, el) {
    const list = binders.get(id);
    if (!list || !el) return;
    binders.delete(id);
    for (const fn of list) fn(el);
  }

  function mountTemplateAnchor(anchor, html) {
    anchor.innerHTML = html;
    const fragment = anchor.content;
    const roots = Array.from(fragment.children);
    anchor.replaceWith(fragment);
    return roots;
  }

  function mountModal(id) {
    if (!id) return null;
    const existing = document.getElementById(id);
    if (existing) {
      if (!mounted.has(id)) {
        mounted.add(id);
        runModalBinders(id, existing);
      }
      return existing;
    }
    for (const [attr, markupMap] of registries) {
      if (!Object.hasOwn(markupMap, id)) continue;
      const anchor = document.querySelector(`template[${attr}="${id}"]`);
      if (!anchor) break;
      const roots = mountTemplateAnchor(anchor, markupMap[id]);
      mounted.add(id);
      const modalEl = document.getElementById(id) || roots[0] || null;
      if (modalEl) {
        initSplitDateDropdowns(modalEl);
        syncAllDynamicDropdowns?.();
        syncAddonsQuickInputs?.();
        updateRoleUI?.(modalEl);
        runModalBinders(id, modalEl);
      }
      return modalEl;
    }
    return null;
  }

  function mountInlinePanels() {
    for (const [attr, markupMap, keys] of [
      ['data-admin-mount', adminModalMarkup, ['dashboardCampaignCard', 'backupCopies']]
    ]) {
      for (const key of keys) {
        const anchor = document.querySelector(`template[${attr}="${key}"]`);
        if (!anchor || !Object.hasOwn(markupMap, key)) continue;
        const roots = mountTemplateAnchor(anchor, markupMap[key]);
        mounted.add(key);
        if (roots[0]) updateRoleUI?.(roots[0]);
        runModalBinders(key, roots[0] || document);
      }
    }
  }

  return { mountModal, mountInlinePanels, registerModalBinder };
};
