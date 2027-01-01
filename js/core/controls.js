// One compact anchored chooser for fixed options and inline-managed dropdown suggestions.
window.__tamkeenCore.createChoices = function (context) {
  'use strict';
  const {state, normAr, getActiveManagerId, openModal, closeModal, showToast, dropdownManager} = context;
  const modal = document.getElementById('customSelectModal');
  const popoverCard = modal?.querySelector('.modal-card');
  const toolsBar = modal?.querySelector('.choice-tools');
  const list = document.getElementById('customSelectOptionsList');
  const toggle = document.getElementById('choiceHidden');
  let field, source, storageKey, edits, editing, hidden;

  function isDateSelect(el) {
    return Boolean(el && el.tagName === 'SELECT' && el.closest('.split-date-group'));
  }

  function positionPopover() {
    if (!field?.isConnected || !popoverCard || !modal || modal.classList.contains('hidden')) return;
    const anchor = field.closest('.suggestion-field') || field;
    const rect = anchor.getBoundingClientRect();
    const pad = 8;
    const gap = 4;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const dateMode = isDateSelect(field);
    const minW = dateMode ? 96 : (isManagedSource(source) ? 250 : 180);
    const width = Math.min(Math.max(rect.width, minW), vw - pad * 2);
    const isRtl = getComputedStyle(document.documentElement).direction === 'rtl';
    let left = isRtl ? (rect.right - width) : rect.left;
    if (left + width > vw - pad) left = vw - width - pad;
    if (left < pad) left = pad;

    const spaceBelow = Math.max(0, vh - rect.bottom - pad - gap);
    const spaceAbove = Math.max(0, rect.top - pad - gap);
    const flipAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
    const availH = Math.max(120, Math.min(320, Math.floor(flipAbove ? spaceAbove : spaceBelow)));

    popoverCard.style.width = `${Math.round(width)}px`;
    popoverCard.style.left = `${Math.round(left)}px`;
    popoverCard.style.maxHeight = `${availH}px`;
    if (flipAbove) {
      popoverCard.style.top = 'auto';
      popoverCard.style.bottom = `${Math.round(vh - rect.top + gap)}px`;
    } else {
      popoverCard.style.bottom = 'auto';
      popoverCard.style.top = `${Math.round(rect.bottom + gap)}px`;
    }
  }
  const button = (text, action, cls = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.className = cls;
    b.addEventListener('click', action);
    return b;
  };

  function isManagedSource(name) {
    return Boolean(name && dropdownManager?.isManaged?.(name));
  }

  function preferencesKey(name) {
    const category = ['benRegions','selfRegEditRegions'].includes(name) ? 'regions' : name;
    return 'tamkeen.suggestions.' + JSON.stringify([getActiveManagerId(), category]);
  }

  function preferences(key) {
    try { return new Map(JSON.parse(localStorage.getItem(key) || '[]')); }
    catch { return new Map(); }
  }

  function prepare(root) {
    for (const input of root.querySelectorAll('input[list]:not([data-suggestions]):not([list="duplicateGroupOptions"])')) {
      const name = input.getAttribute('list');
      input.dataset.suggestions = name;
      // Remove native list binding so the browser never renders a duplicate black datalist popup.
      input.removeAttribute('list');
      input.setAttribute('autocomplete', 'off');
      if (isManagedSource(name)) {
        input.addEventListener('change', () => {
          if (state.currentUser && state.role === 'admin' && input.value.trim()) {
            dropdownManager.ensureValue(name, input.value);
          }
        });
      }
      input.addEventListener('input', () => {
        if (field === input && modal && !modal.classList.contains('hidden')) {
          editing = null;
          render();
        }
      });
      const wrapper = document.createElement('div');
      wrapper.className = 'suggestion-field';
      input.before(wrapper);
      const trigger = button('', () => open(input), 'suggestion-open');
      trigger.setAttribute('aria-label', 'عرض الاقتراحات');
      trigger.setAttribute('aria-haspopup', 'dialog');
      wrapper.append(input, trigger);
    }
  }

  function open(input) {
    if (input.disabled || input.readOnly || !state.currentUser) return;
    field = input;
    source = field.dataset.suggestions;
    if (isManagedSource(source)) dropdownManager.refresh?.();
    storageKey = preferencesKey(source);
    edits = source && !isManagedSource(source) ? preferences(storageKey) : new Map();
    hidden = false;
    editing = null;
    const dateMode = isDateSelect(field);
    if (popoverCard) popoverCard.classList.toggle('is-date-popover', dateMode);
    if (toolsBar) toolsBar.hidden = true;
    const label = field.labels?.[0] || field.parentElement.closest('div:not(.suggestion-field)')?.querySelector('label');
    document.getElementById('customSelectTitle').textContent = field.dataset.selectTitle ||
      field.getAttribute('aria-label') || label?.textContent.replace('*','').trim() || 'اختر من القائمة';
    openModal('customSelectModal');
    render();
    positionPopover();
    requestAnimationFrame(positionPopover);
    const selectedBtn = list.querySelector('.custom-select-opt[aria-pressed="true"]') || list.querySelector('.custom-select-opt');
    selectedBtn?.focus({preventScroll:true});
  }

  function manage() {
    if (isDateSelect(field)) return false;
    return Boolean(source && state.role === 'admin' && state.currentUser && field?.isConnected &&
      (isManagedSource(source) || storageKey === preferencesKey(source)));
  }

  function change(original, value, hide = false) {
    if (!manage() || isManagedSource(source)) return;
    const next = new Map(edits);
    if (value === original && !hide) next.delete(original);
    else next.set(original, {text:value, hidden:hide});
    try { localStorage.setItem(storageKey, JSON.stringify([...next])); }
    catch { showToast('تعذر حفظ الاقتراح محلياً', false); return; }
    edits = next;
    editing = null;
    render();
  }

  function cancelEdit() {
    if (!editing) return false;
    editing = null;
    render();
    return true;
  }

  function render() {
    const query = field?.tagName === 'INPUT' ? normAr(field.value || '') : '';
    const managed = isManagedSource(source);
    const options = source ? document.getElementById(source)?.options : field.options;
    const rows = document.createDocumentFragment();
    const seen = new Set();
    let group, count = 0;
    const canEdit = manage();
    if (toggle) {
      const showToggle = !managed && canEdit && (hidden || [...edits.values()].some(pref => pref.hidden));
      toggle.hidden = !showToggle;
      toggle.textContent = hidden ? 'رجوع للاقتراحات' : 'عرض المخفية';
      if (toolsBar) toolsBar.hidden = !showToggle;
    }
    const dateMode = isDateSelect(field);
    for (const opt of options || []) {
      if ((!source && opt.closest('[hidden],.hidden')) || opt.matches(':disabled')) continue;
      if (dateMode && !opt.value) continue;
      const key = opt.value;
      const replacement = managed ? null : edits.get(key);
      if (!managed && hidden !== Boolean(replacement?.hidden)) continue;
      const value = source ? (replacement?.text ?? key) : key;
      const label = source ? value : opt.textContent.trim();
      if (source && seen.has(normAr(value))) continue;
      seen.add(normAr(value));
      const heading = opt.parentElement.tagName === 'OPTGROUP' ? opt.parentElement.label : '';
      if (!normAr(label + ' ' + heading).includes(query)) continue;
      if (heading && group !== heading) {
        const title = document.createElement('strong');
        title.textContent = heading;
        rows.append(title);
      }
      group = heading;
      count++;
      const row = document.createElement('div');
      row.className = 'choice-row';
      if (canEdit && editing === key) {
        const edit = document.createElement('input');
        edit.className = 'app-input';
        edit.value = value;
        edit.setAttribute('aria-label','تعديل الخيار');
        const save = () => {
          const text = edit.value.trim().replace(/\s+/g,' ');
          if (!text) return edit.focus();
          if (managed) {
            const res = dropdownManager.renameOption(source, key, text);
            if (!res?.ok) return edit.focus();
            if (field && normAr(field.value) === normAr(key)) {
              field.value = res.value;
              field.dispatchEvent(new Event('input', {bubbles:true}));
            }
            editing = null;
            render();
            return;
          }
          if ([...options].some(o => o.value !== key && !edits.get(o.value)?.hidden &&
              normAr(edits.get(o.value)?.text ?? o.value) === normAr(text))) {
            showToast('هذا الاقتراح موجود بالفعل', false);
            return;
          }
          change(key, text);
        };
        edit.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
        row.append(edit, button('حفظ',save), button('إلغاء',cancelEdit));
      } else if (!managed && hidden) {
        row.append(document.createTextNode(label), button('إظهار', () => change(key,value)));
      } else {
        const choose = button(label, () => {
          const target = field;
          if (!target?.isConnected || target.disabled || target.readOnly || opt.matches(':disabled')) return;
          target.value = value;
          closeModal('customSelectModal');
          target.dispatchEvent(new Event('input',{bubbles:true}));
          target.dispatchEvent(new Event('change',{bubbles:true}));
        }, 'custom-select-opt');
        choose.dataset.customOptVal = value;
        choose.setAttribute('aria-pressed', String(value === field.value));
        row.append(choose);
        if (canEdit) {
          row.append(button('تعديل', () => {
            editing = key;
            render();
            list.querySelector('input')?.select();
          }));
          if (managed) {
            row.append(button('حذف', () => {
              dropdownManager.deleteOption(source, key, () => {
                if (field && normAr(field.value) === normAr(key)) {
                  field.value = '';
                  field.dispatchEvent(new Event('input', {bubbles:true}));
                }
                editing = null;
                render();
              });
            }, 'record-delete'));
          } else {
            row.append(button('إخفاء', () => change(key,value,true)));
          }
        }
      }
      rows.append(row);
    }
    const emptyMsg = managed && !query ? 'لا توجد خيارات محفوظة بعد — اكتب قيمة في الحقل لحفظها تلقائياً' : 'لا توجد نتائج مطابقة';
    list.replaceChildren(count ? rows : emptyMsg);
  }

  toggle?.addEventListener('click', () => {
    if (!manage() || isManagedSource(source)) return;
    hidden = !hidden;
    editing = null;
    render();
  });
  function intercept(event) {
    const select = event.target.closest('select:not([data-native-select]):not([multiple])');
    if (!select || select.disabled || !state.currentUser) return;
    event.preventDefault();
    open(select);
  }
  document.addEventListener('mousedown', intercept);
  document.addEventListener('keydown', event => {
    if (['Enter',' ','ArrowDown','F4'].includes(event.key)) {
      if (event.target.matches('input[data-suggestions]') && event.key === 'ArrowDown') {
        event.preventDefault();
        open(event.target);
      } else intercept(event);
    }
  });
  window.addEventListener('resize', positionPopover);
  window.addEventListener('scroll', event => {
    if (!field || !modal || modal.classList.contains('hidden')) return;
    if (popoverCard && popoverCard.contains(event.target)) return;
    positionPopover();
  }, true);
  function clear() {
    const target = field;
    field = source = editing = edits = null;
    if (popoverCard) {
      popoverCard.classList.remove('is-date-popover');
      popoverCard.style.width = '';
      popoverCard.style.left = '';
      popoverCard.style.top = '';
      popoverCard.style.bottom = '';
      popoverCard.style.maxHeight = '';
    }
    if (toolsBar) toolsBar.hidden = true;
    list.replaceChildren();
    target?.focus({preventScroll:true});
  }
  return {prepare, clear, cancelEdit};
};
