// ==UserScript==
// @name         thisCRM Telegram: перенос блоков переводов
// @namespace    local.thiscrm.telegram-block-cloner
// @version      1.0.3
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/thisCRM%20Telegram_%20%D0%BF%D0%B5%D1%80%D0%B5%D0%BD%D0%BE%D1%81%20%D0%B1%D0%BB%D0%BE%D0%BA%D0%BE%D0%B2%20%D0%BF%D0%B5%D1%80%D0%B5%D0%B2%D0%BE%D0%B4%D0%BE%D0%B2.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/thisCRM%20Telegram_%20%D0%BF%D0%B5%D1%80%D0%B5%D0%BD%D0%BE%D1%81%20%D0%B1%D0%BB%D0%BE%D0%BA%D0%BE%D0%B2%20%D0%BF%D0%B5%D1%80%D0%B5%D0%B2%D0%BE%D0%B4%D0%BE%D0%B2.user.js
// @description  Копирует текстовые блоки переводов одного Telegram-бота в совпадающие блоки другого.
// @match        https://thiscrm.co/admin/crm/social/telegram*
// @match        https://www.thiscrm.co/admin/crm/social/telegram*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = 'thiscrm.telegram.translation-blocks.v1';
  const FIELD_SELECTOR = '#site_form textarea[name^="translate["][name$="[text]"]';

  function getFields() {
    return [...document.querySelectorAll(FIELD_SELECTOR)];
  }

  function parseFieldName(name) {
    const match = /^translate\[([^\]]+)]\[([^\]]+)]\[text]$/.exec(name || '');
    return match ? { language: match[1], block: match[2] } : null;
  }

  function readSnapshot() {
    const raw = GM_getValue(STORAGE_KEY, null);
    if (!raw) return null;
    try {
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (error) {
      console.error('[Telegram Block Cloner] Invalid snapshot', error);
      return null;
    }
  }

  function writeSnapshot(snapshot) {
    GM_setValue(STORAGE_KEY, JSON.stringify(snapshot));
  }

  function botLabel() {
    return document.querySelector('#name')?.value.trim() || 'бот без названия';
  }

  function copyBlocks() {
    const fields = getFields();
    if (!fields.length) {
      showToast('Блоки переводов на странице не найдены', 'error');
      return;
    }

    const values = {};
    for (const field of fields) values[field.name] = field.value;

    const snapshot = {
      version: 1,
      sourceBot: botLabel(),
      copiedAt: new Date().toISOString(),
      values,
    };
    writeSnapshot(snapshot);

    const languages = new Set(fields.map((field) => parseFieldName(field.name)?.language).filter(Boolean));
    showToast(`Скопировано: ${fields.length} блоков, языков: ${languages.size}`);
    updateStatus();
  }

  function setNativeValue(field, value) {
    const lang = parseFieldName(field.name)?.language;
    if (/^ar(?:[-_][a-z0-9]+)?$/i.test(lang || '') || /^[^\p{L}]*\p{Script=Arabic}/u.test(value)) {
      field.setAttribute('dir', 'rtl');
      if (field.style) field.style.textAlign = 'right';
    }
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    if (setter) setter.call(field, value);
    else field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function pasteBlocks() {
    const snapshot = readSnapshot();
    if (!snapshot?.values || typeof snapshot.values !== 'object') {
      showToast('Сначала скопируйте блоки в исходном боте', 'error');
      return;
    }

    let pasted = 0;
    let skipped = 0;
    for (const field of getFields()) {
      if (Object.prototype.hasOwnProperty.call(snapshot.values, field.name)) {
        setNativeValue(field, String(snapshot.values[field.name] ?? ''));
        pasted += 1;
      } else {
        skipped += 1;
      }
    }

    const sourceNames = Object.keys(snapshot.values);
    const targetNames = new Set(getFields().map((field) => field.name));
    const absentOnTarget = sourceNames.filter((name) => !targetNames.has(name)).length;
    showToast(`Перенесено: ${pasted}. Пропущено: ${skipped + absentOnTarget}. Проверьте и нажмите Save вручную.`);
  }

  function showToast(message, type = 'success') {
    let box = document.querySelector('#tbc-toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'tbc-toast';
      document.body.append(box);
    }
    box.className = type;
    box.textContent = message;
    box.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => { box.hidden = true; }, 6000);
  }

  function updateStatus() {
    const status = document.querySelector('#tbc-status');
    if (!status) return;
    const snapshot = readSnapshot();
    if (!snapshot) {
      status.textContent = 'В памяти пока нет скопированных блоков.';
      return;
    }
    const count = Object.keys(snapshot.values || {}).length;
    const date = snapshot.copiedAt ? new Date(snapshot.copiedAt).toLocaleString('ru-RU') : '';
    status.textContent = `Источник: ${snapshot.sourceBot || 'неизвестен'} · блоков: ${count}${date ? ` · ${date}` : ''}`;
  }

  function installUi() {
    if (document.querySelector('#tbc-panel') || !document.querySelector('#site_form')) return;

    const panel = document.createElement('div');
    panel.id = 'tbc-panel';
    panel.innerHTML = `
      <div class="tbc-title">Перенос блоков переводов</div>
      <button type="button" id="tbc-copy" class="btn btn-info btn-sm">Копировать блоки</button>
      <button type="button" id="tbc-paste" class="btn btn-success btn-sm">Перенести сюда</button>
      <span id="tbc-status"></span>
      <div class="tbc-note">Переносятся только совпадающие текстовые поля переводов. Сохранение остаётся ручным.</div>
    `;

    const tabs = document.querySelector('#site_form > .panel-body > .nav-tabs');
    (tabs || document.querySelector('#site_form')).before(panel);
    document.querySelector('#tbc-copy').addEventListener('click', copyBlocks);
    document.querySelector('#tbc-paste').addEventListener('click', pasteBlocks);
    updateStatus();
  }

  const style = document.createElement('style');
  style.textContent = `
    #tbc-panel { margin: 0 0 14px; padding: 12px 15px; border-left: 4px solid #1ab394; background: #f7faf9; }
    #tbc-panel .tbc-title { margin-bottom: 9px; font-weight: 700; }
    #tbc-panel button { margin-right: 7px; }
    #tbc-status { color: #52616b; font-size: 12px; }
    #tbc-panel .tbc-note { margin-top: 8px; color: #777; font-size: 12px; }
    #tbc-toast { position: fixed; z-index: 999999; top: 18px; right: 18px; max-width: 460px; padding: 13px 16px; border-radius: 6px; color: #fff; background: #1ab394; box-shadow: 0 6px 20px rgba(0,0,0,.25); font: 14px/1.4 Arial,sans-serif; }
    #tbc-toast.error { background: #ed5565; }
  `;
  document.head.append(style);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installUi, { once: true });
  else installUi();
})();
