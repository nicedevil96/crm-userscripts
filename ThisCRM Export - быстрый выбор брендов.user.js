// ==UserScript==
// @name         ThisCRM Export - быстрый выбор брендов
// @namespace    https://tampermonkey.net/
// @version      1.1.1
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/ThisCRM%20Export%20-%20%D0%B1%D1%8B%D1%81%D1%82%D1%80%D1%8B%D0%B9%20%D0%B2%D1%8B%D0%B1%D0%BE%D1%80%20%D0%B1%D1%80%D0%B5%D0%BD%D0%B4%D0%BE%D0%B2.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/ThisCRM%20Export%20-%20%D0%B1%D1%8B%D1%81%D1%82%D1%80%D1%8B%D0%B9%20%D0%B2%D1%8B%D0%B1%D0%BE%D1%80%20%D0%B1%D1%80%D0%B5%D0%BD%D0%B4%D0%BE%D0%B2.user.js
// @description  Панель для быстрого выбора нужных брендов на Segment Export
// @match        https://thiscrm.co/admin/crm/segment/export
// @match        https://thiscrm.co/admin/crm/segment/export*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const TARGET_BRANDS = [
    { id: '6', name: 'SuperCat' },
    { id: '37', name: 'Viks' },
    { id: '12', name: 'Slottica' },
    { id: '23', name: 'Spinamba' },
    { id: '90', name: 'Spinado' },
    { id: '35', name: 'Magic365' },
    { id: '24', name: 'Slottyway' },
    { id: '20', name: 'LuckyBirdCasino' },
    { id: '42', name: 'Spinbounty' },
    { id: '21', name: 'AllrightCasino' },
  ];

  const ROOT_ID = 'tm-brand-picker-root';
  const STYLE_ID = 'tm-brand-picker-style';
  const STORAGE_KEY = 'tm_thiscrm_export_brand_picker_checked';

  function getJQ() {
    return window.jQuery || window.$ || null;
  }

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${ROOT_ID} {
        margin: 6px 0 7px;
        font-size: 12px;
      }

      .tm-brand-topline {
        display: flex;
        gap: 6px;
        align-items: center;
        flex-wrap: wrap;
        margin-bottom: 6px;
      }

      .tm-brand-btn {
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #334155;
        border-radius: 4px;
        padding: 4px 9px;
        font-size: 12px;
        line-height: 1.3;
        cursor: pointer;
        transition: .12s ease;
        user-select: none;
      }

      .tm-brand-btn:hover {
        background: #e2e8f0;
        border-color: #94a3b8;
      }

      .tm-brand-btn:active {
        transform: translateY(1px);
      }

      .tm-brand-btn-main {
        background: #eef2ff;
        border-color: #c7d2fe;
        color: #3730a3;
      }

      .tm-brand-btn-main:hover {
        background: #e0e7ff;
        border-color: #a5b4fc;
      }

      .tm-brand-btn-good {
        background: #ecfdf5;
        border-color: #bbf7d0;
        color: #166534;
      }

      .tm-brand-btn-good:hover {
        background: #dcfce7;
        border-color: #86efac;
      }

      .tm-brand-btn-danger {
        background: #fff1f2;
        border-color: #fecaca;
        color: #991b1b;
      }

      .tm-brand-btn-danger:hover {
        background: #ffe4e6;
        border-color: #fca5a5;
      }

      .tm-brand-toggle {
        color: #475569;
        text-decoration: underline;
        text-underline-offset: 2px;
        cursor: pointer;
        margin-left: 2px;
        user-select: none;
      }

      .tm-brand-panel {
        display: none;
        border: 1px solid #e2e8f0;
        background: #ffffff;
        border-radius: 6px;
        padding: 8px;
        box-shadow: 0 3px 10px rgba(15, 23, 42, .08);
        width: 100%;
        max-width: 437px;
      }

      .tm-brand-panel.is-open {
        display: block;
      }

      .tm-brand-list {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 5px 10px;
        margin-bottom: 8px;
      }

      .tm-brand-item {
        display: flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
        cursor: pointer;
        color: #334155;
        font-weight: normal;
        margin: 0;
      }

      .tm-brand-item input {
        margin: 0;
      }

      .tm-brand-item span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .tm-brand-panel-actions {
        display: flex;
        gap: 6px;
        align-items: center;
        flex-wrap: wrap;
        padding-top: 6px;
        border-top: 1px solid #e2e8f0;
      }

      .tm-brand-status {
        font-size: 11px;
        color: #64748b;
        margin-left: 2px;
      }
    `;

    document.head.appendChild(style);
  }

  function triggerChosenUpdate(select) {
    const $ = getJQ();

    if ($) {
      $(select).trigger('change');
      $(select).trigger('chosen:updated');
      return;
    }

    select.dispatchEvent(new Event('change', { bubbles: true }));
    select.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function findOption(select, brand) {
    const wantedName = brand.name.trim().toLowerCase();

    return [...select.options].find((option) => {
      const optionText = option.textContent.trim().toLowerCase();
      return option.value === brand.id || optionText === wantedName;
    });
  }

  function saveCheckedBrands(root) {
    const checkedIds = [...root.querySelectorAll('.tm-brand-check:checked')]
      .map((input) => input.dataset.brandId);

    localStorage.setItem(STORAGE_KEY, JSON.stringify(checkedIds));
  }

  function loadCheckedBrandIds() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');

      if (Array.isArray(saved)) {
        return new Set(saved.map(String));
      }
    } catch (error) {
      console.warn('[TM Brand Picker] Failed to read saved brands:', error);
    }

    return new Set(TARGET_BRANDS.map((brand) => brand.id));
  }

  function setStatus(statusEl, text, color = '#64748b', timeout = 3500) {
    statusEl.textContent = text;
    statusEl.style.color = color;

    if (timeout) {
      setTimeout(() => {
        if (statusEl.textContent === text) {
          statusEl.textContent = '';
        }
      }, timeout);
    }
  }

  function selectBrands(select, brands, statusEl) {
    const added = [];
    const alreadySelected = [];
    const missing = [];

    brands.forEach((brand) => {
      const option = findOption(select, brand);

      if (!option) {
        missing.push(brand.name);
        return;
      }

      if (option.selected) {
        alreadySelected.push(brand.name);
      } else {
        option.selected = true;
        added.push(brand.name);
      }
    });

    triggerChosenUpdate(select);

    if (missing.length) {
      setStatus(
        statusEl,
        `Добавлено: ${added.length}, уже было: ${alreadySelected.length}, не найдено: ${missing.join(', ')}`,
        '#b45309'
      );
      return;
    }

    setStatus(
      statusEl,
      `Добавлено: ${added.length}, уже было: ${alreadySelected.length}`,
      '#15803d'
    );
  }

  function addAllBrands(select, statusEl) {
    selectBrands(select, TARGET_BRANDS, statusEl);
  }

  function addCheckedBrands(select, root, statusEl) {
    const checkedBrands = [...root.querySelectorAll('.tm-brand-check:checked')]
      .map((input) => TARGET_BRANDS.find((brand) => brand.id === input.dataset.brandId))
      .filter(Boolean);

    if (!checkedBrands.length) {
      setStatus(statusEl, 'Не выбрано ни одного бренда. Гениальная пауза в работе цивилизации.', '#b45309');
      return;
    }

    selectBrands(select, checkedBrands, statusEl);
  }

  function clearBrands(select, statusEl) {
    [...select.options].forEach((option) => {
      option.selected = false;
    });

    triggerChosenUpdate(select);
    setStatus(statusEl, 'Бренды очищены', '#991b1b', 2500);
  }

  function setAllCheckboxes(root, checked) {
    root.querySelectorAll('.tm-brand-check').forEach((input) => {
      input.checked = checked;
    });

    saveCheckedBrands(root);
  }

  function createCheckboxList(root) {
    const savedIds = loadCheckedBrandIds();
    const list = document.createElement('div');
    list.className = 'tm-brand-list';

    TARGET_BRANDS.forEach((brand) => {
      const label = document.createElement('label');
      label.className = 'tm-brand-item';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'tm-brand-check';
      checkbox.dataset.brandId = brand.id;
      checkbox.checked = savedIds.has(brand.id);

      checkbox.addEventListener('change', () => saveCheckedBrands(root));

      const text = document.createElement('span');
      text.textContent = brand.name;

      label.append(checkbox, text);
      list.append(label);
    });

    return list;
  }

  function renderPicker(select) {
    if (!select || document.getElementById(ROOT_ID)) return;

    injectStyle();

    const fieldWrap =
      select.closest('.col-sm-3') ||
      select.closest('.form-group') ||
      select.parentElement;

    if (!fieldWrap) return;

    const root = document.createElement('div');
    root.id = ROOT_ID;

    const status = document.createElement('span');
    status.className = 'tm-brand-status';

    const panel = document.createElement('div');
    panel.className = 'tm-brand-panel';

    const topLine = document.createElement('div');
    topLine.className = 'tm-brand-topline';

    const addAllBtn = document.createElement('button');
    addAllBtn.type = 'button';
    addAllBtn.className = 'tm-brand-btn tm-brand-btn-main';
    addAllBtn.textContent = 'Добавить все';

    const addSelectedBtn = document.createElement('button');
    addSelectedBtn.type = 'button';
    addSelectedBtn.className = 'tm-brand-btn tm-brand-btn-good';
    addSelectedBtn.textContent = 'Добавить выбранные';

    const togglePanel = document.createElement('span');
    togglePanel.className = 'tm-brand-toggle';
    togglePanel.textContent = 'выборочно';

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'tm-brand-btn tm-brand-btn-danger';
    clearBtn.textContent = 'Очистить бренды';

    addAllBtn.addEventListener('click', () => addAllBrands(select, status));
    addSelectedBtn.addEventListener('click', () => addCheckedBrands(select, root, status));

    togglePanel.addEventListener('click', () => {
      panel.classList.toggle('is-open');
      togglePanel.textContent = panel.classList.contains('is-open')
        ? 'скрыть выбор'
        : 'выборочно';
    });

    topLine.append(addAllBtn, addSelectedBtn, togglePanel, clearBtn, status);

    const checkboxList = createCheckboxList(root);

    const panelActions = document.createElement('div');
    panelActions.className = 'tm-brand-panel-actions';

    const checkAllBtn = document.createElement('button');
    checkAllBtn.type = 'button';
    checkAllBtn.className = 'tm-brand-btn';
    checkAllBtn.textContent = 'Выбрать все галки';

    const uncheckAllBtn = document.createElement('button');
    uncheckAllBtn.type = 'button';
    uncheckAllBtn.className = 'tm-brand-btn';
    uncheckAllBtn.textContent = 'Снять все галки';

    const addSelectedPanelBtn = document.createElement('button');
    addSelectedPanelBtn.type = 'button';
    addSelectedPanelBtn.className = 'tm-brand-btn tm-brand-btn-good';
    addSelectedPanelBtn.textContent = 'Добавить выбранные';

    clearBtn.addEventListener('click', () => clearBrands(select, status));
    checkAllBtn.addEventListener('click', () => setAllCheckboxes(root, true));
    uncheckAllBtn.addEventListener('click', () => setAllCheckboxes(root, false));
    addSelectedPanelBtn.addEventListener('click', () => addCheckedBrands(select, root, status));

    panelActions.append(checkAllBtn, uncheckAllBtn, addSelectedPanelBtn);
    panel.append(checkboxList, panelActions);

    root.append(topLine, panel);

    const label = fieldWrap.querySelector('label');
    if (label) {
      label.insertAdjacentElement('afterend', root);
    } else {
      fieldWrap.prepend(root);
    }
  }

  function init() {
    const select = document.querySelector('#brand_id');

    if (!select) return false;

    renderPicker(select);
    return true;
  }

  function waitForPage() {
    if (init()) return;

    const observer = new MutationObserver(() => {
      if (init()) {
        observer.disconnect();
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });

    setTimeout(() => observer.disconnect(), 15000);
  }

  waitForPage();
})();