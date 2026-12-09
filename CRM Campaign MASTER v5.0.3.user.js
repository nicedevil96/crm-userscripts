// ==UserScript==
// @name         CRM Campaign MASTER v5.0.3
// @namespace    https://tampermonkey.net/
// @match        https://thiscrm.co/admin/crm/sms/edit/*
// @match        https://thiscrm.co/admin/crm/push/edit/*
// @match        https://thiscrm.co/admin/crm/social/telegramedit/*
// @match        https://thiscrm.co/admin/crm/social/telegramtemplatesedit/*
// @grant        none
// @version      5.0.7
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/CRM%20Campaign%20MASTER%20v5.0.3.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/CRM%20Campaign%20MASTER%20v5.0.3.user.js
// @author       Ято
// @description  Импорт SMS/Push/Telegram из URL, динамические языки, EN fallback, RU→KK, CKEditor, Telegram-кнопки, ссылки, арты, уведомления и безопасный автодосейв.
// ==/UserScript==

(function () {
  'use strict';

  // При копировании ссылки из таблицы к ID иногда прилипает CR/LF или пробел.
  // Чистим только хвост пути после ID. Query и hash (включая переносы в
  // тексте, HTML и ссылках кнопок) передаются без изменений.
  function normalizeTemplateUrl(href) {
    const url = new URL(href);
    const match = url.pathname.match(/^(\/admin\/crm\/(?:sms\/edit|push\/edit|social\/telegramedit|social\/telegramtemplatesedit)\/\d+)(.+)$/);
    if (!match) return href;

    let suffix = match[2];
    for (let i = 0; i < 5 && suffix.includes('%'); i++) {
      try {
        const decoded = decodeURIComponent(suffix);
        if (decoded === suffix) break;
        suffix = decoded;
      } catch {
        return href;
      }
    }

    // Не угадываем ID, не удаляем цифры, буквы или произвольные символы.
    if (!/^[\s\u200B\u2060\uFEFF]+$/u.test(suffix)) return href;

    url.pathname = match[1];
    return url.href;
  }

  const normalizedUrl = normalizeTemplateUrl(location.href);
  if (normalizedUrl !== location.href) {
    // Перезагружаем правильный шаблон на сервере, а не просто правим адрес
    // в истории. В текущем (возможно чужом) шаблоне импорт не запускается.
    console.log('[CRM MASTER] Исправлен URL шаблона перед импортом.');
    location.replace(normalizedUrl);
    return;
  }

  const RUN_GUARD = '__CRM_CAMPAIGN_MASTER_V5__';
  if (window[RUN_GUARD]) {
    console.log('[CRM MASTER] Уже запущен. Вторую копию не поднимаем.');
    return;
  }
  window[RUN_GUARD] = true;

  const CONFIG = Object.freeze({
    debug: true,
    fallbackPrefixes: ['title', 'message', 'text'],
    repeatPasses: 20,
    repeatDelayMs: 500,
    mutationDebounceMs: 100,
    tabDelayMs: 220,
    notificationDelayMs: 550,
    placeholderLink: '1',
    autoResaveKey: 'crmCampaignMaster:autoResave:v5',
    autoResaveMaxAgeMs: 2 * 60 * 1000
  });

  const IS_TELEGRAM = location.pathname.includes('/crm/social/telegram');
  const LOG_PREFIX = '[CRM MASTER]';

  const log = (...args) => CONFIG.debug && console.log(LOG_PREFIX, ...args);
  const warn = (...args) => CONFIG.debug && console.warn(LOG_PREFIX, ...args);

  const state = {
    params: new URLSearchParams(),
    directFields: new Map(),
    buttonTexts: new Map(),
    buttonLinks: new Map(),
    hasImportData: false,
    directApplied: new WeakMap(),
    editorApplied: new WeakMap(),
    fallbackApplied: new WeakMap(),
    buttonApplied: new WeakMap(),
    placeholderContainers: new Set(),
    observer: null,
    passTimer: null,
    passRunning: false,
    tabReplicationRunning: false,
    imageDirty: false,
    autoResaveInProgress: false,
    notices: {
      direct: new Set(),
      fallback: new Set(),
      buttons: new Set(),
      links: new Set(),
      images: false,
      placeholder: false
    },
    noticeTimer: null
  };

  // ---------------------------------------------------------------------------
  // Общие утилиты
  // ---------------------------------------------------------------------------

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  function recursiveDecode(value) {
    let current = String(value ?? '');

    for (let i = 0; i < 5 && current.includes('%'); i++) {
      try {
        const next = decodeURIComponent(current);
        if (next === current) break;
        current = next;
      } catch {
        break;
      }
    }

    return current;
  }

  function dispatchFieldEvents(element) {
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function getEditor(element) {
    if (!element?.id || !window.CKEDITOR?.instances) return null;
    return window.CKEDITOR.instances[element.id] || null;
  }

  function getFieldValue(element) {
    if (!element) return '';
    const editor = getEditor(element);
    if (editor && typeof editor.getData === 'function') {
      return String(editor.getData() ?? '');
    }
    return 'value' in element ? String(element.value ?? '') : '';
  }

  // Set direction on the editor UI only; preserve CRM/Telegram payload markup.
  function applyArabicDirection(element, editor, lang = '') {
    const langCode = lang || element?.id?.match(/_(ar(?:[-_][a-z0-9]+)?)$/i)?.[1] || '';
    if (!/^(?:ar(?:[-_][a-z0-9]+)?)$/i.test(langCode)) return;
    if (element?.setAttribute) {
      element.setAttribute('dir', 'rtl');
      if (element.style) element.style.textAlign = 'right';
    }
    if (editor?.editable) {
      const apply = () => {
        const editingSurface = editor.editable();
        editingSurface?.setAttribute('dir', 'rtl');
        editingSurface?.setStyle?.('text-align', 'right');
      };
      apply();
      if (!editor.__crmArabicDirectionBound) {
        editor.__crmArabicDirectionBound = true;
        editor.on?.('dataReady', apply);
      }
    }
  }

  function setFieldValue(element, value, options = {}) {
    if (!element || !('value' in element)) return false;

    const nextValue = String(value ?? '');
    const currentValue = String(element.value ?? '');
    const editor = options.editor === false ? null : getEditor(element);
    applyArabicDirection(element, editor, options.lang);
    let changed = currentValue !== nextValue;

    if (changed) element.value = nextValue;

    if (editor && typeof editor.setData === 'function') {
      const editorValue = typeof editor.getData === 'function'
        ? String(editor.getData() ?? '')
        : currentValue;

      if (editorValue !== nextValue) {
        editor.setData(nextValue);
        changed = true;
      }
      state.editorApplied.set(element, nextValue);
    }

    if (changed || options.forceEvents) dispatchFieldEvents(element);
    if (options.highlight !== false) highlightField(element);

    return changed;
  }

  function highlightField(element) {
    if (!element) return;
    element.style.setProperty('border', '2px solid #22a447', 'important');
    element.style.setProperty('box-sizing', 'border-box', 'important');

    const editorShell = element.closest?.('.cke') ||
      (element.id ? document.getElementById(`cke_${element.id}`) : null);

    if (editorShell) {
      editorShell.style.setProperty('border', '2px solid #22a447', 'important');
      editorShell.style.setProperty('box-sizing', 'border-box', 'important');
    }
  }

  function isBlank(value) {
    const raw = String(value ?? '');
    if (!raw.trim()) return true;

    // CKEditor представляет пустое поле как <p><br></p>, <p>&nbsp;</p>
    // и похожую HTML-обвязку. Для fallback это всё ещё пустое значение.
    if (/<[a-z][\s\S]*>/i.test(raw)) {
      const holder = document.createElement('div');
      holder.innerHTML = raw;

      const visibleText = String(holder.textContent ?? '')
        .replace(/[\u00a0\u200b\u200c\u200d\ufeff]/g, '')
        .trim();

      const meaningfulElement = holder.querySelector(
        'img, video, audio, iframe, table, hr, svg, canvas, object, embed'
      );

      return !visibleText && !meaningfulElement;
    }

    return false;
  }

  function getLangFromFieldId(id, prefix) {
    const start = `${prefix}_`;
    if (!id?.startsWith(start)) return '';
    return id.slice(start.length).toLowerCase();
  }

  function getLangFromButtonContainer(container) {
    const id = container?.id || '';
    if (id.startsWith('buttons_')) return id.slice('buttons_'.length);
    if (id.startsWith('w_buttons_')) return id.slice('w_buttons_'.length);
    if (id.startsWith('buttons-')) return id.slice('buttons-'.length);
    return '';
  }

  function getButtonContainers() {
    return Array.from(document.querySelectorAll(
      '[id^="buttons_"], [id^="w_buttons_"], [id^="buttons-"]'
    )).filter(element => getLangFromButtonContainer(element));
  }

  function getButtonContainer(lang) {
    return document.getElementById(`buttons_${lang}`) ||
      document.getElementById(`w_buttons_${lang}`) ||
      document.getElementById(`buttons-${lang}`);
  }

  // ---------------------------------------------------------------------------
  // Уведомления
  // ---------------------------------------------------------------------------

  function installStyles() {
    if (document.getElementById('crm-master-v5-styles')) return;

    const style = document.createElement('style');
    style.id = 'crm-master-v5-styles';
    style.textContent = `
      #crm-master-v5-toasts {
        position: fixed;
        top: 18px;
        right: 18px;
        z-index: 999999;
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: min(430px, calc(100vw - 36px));
        pointer-events: none;
      }
      .crm-master-v5-toast {
        position: relative;
        padding: 13px 38px 13px 15px;
        border-radius: 9px;
        color: #fff;
        background: #23863d;
        box-shadow: 0 8px 22px rgba(0,0,0,.25);
        font: 14px/1.4 Arial, sans-serif;
        pointer-events: auto;
        animation: crm-master-v5-in .18s ease-out;
      }
      .crm-master-v5-toast.warning { background: #c83b36; }
      .crm-master-v5-toast.info { background: #263746; }
      .crm-master-v5-toast button {
        position: absolute;
        top: 7px;
        right: 8px;
        border: 0;
        padding: 4px 6px;
        color: #fff;
        background: transparent;
        cursor: pointer;
        font-size: 15px;
      }
      @keyframes crm-master-v5-in {
        from { opacity: 0; transform: translateY(-6px); }
        to { opacity: 1; transform: translateY(0); }
      }
    `;
    document.head.appendChild(style);
  }

  function showToast(message, type = 'success', timeout = 5000) {
    installStyles();

    let host = document.getElementById('crm-master-v5-toasts');
    if (!host) {
      host = document.createElement('div');
      host.id = 'crm-master-v5-toasts';
      document.body.appendChild(host);
    }

    const toast = document.createElement('div');
    toast.className = `crm-master-v5-toast ${type}`;

    const text = document.createElement('span');
    text.textContent = message;

    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '✕';
    close.addEventListener('click', () => toast.remove());

    toast.append(text, close);
    host.appendChild(toast);
    setTimeout(() => toast.remove(), timeout);
  }

  function scheduleNoticeFlush() {
    clearTimeout(state.noticeTimer);
    state.noticeTimer = setTimeout(flushNotices, CONFIG.notificationDelayMs);
  }

  function compactList(values, limit = 10) {
    const list = Array.from(values);
    if (list.length <= limit) return list.join(', ');
    return `${list.slice(0, limit).join(', ')} и ещё ${list.length - limit}`;
  }

  function flushNotices() {
    const n = state.notices;

    if (n.direct.size) {
      showToast(`Из ссылки заполнено: ${compactList(n.direct)}`);
    }
    if (n.fallback.size) {
      showToast(`Fallback заполнен: ${compactList(n.fallback)}`, 'info');
    }
    if (n.buttons.size) {
      showToast(`Telegram-кнопки обновлены: ${compactList(n.buttons)}`);
    }
    if (n.links.size) {
      showToast(`Ссылки синхронизированы: ${compactList(n.links)}`);
    }
    if (n.images) {
      showToast('Арт синхронизирован по языкам');
    }
    if (n.placeholder) {
      showToast('В пустые ссылки поставлена заглушка «1». Не забудь заменить 🚨', 'warning', 7000);
    }

    n.direct.clear();
    n.fallback.clear();
    n.buttons.clear();
    n.links.clear();
    n.images = false;
    n.placeholder = false;
  }

  // ---------------------------------------------------------------------------
  // URL: search + hash. Hash имеет приоритет.
  // ---------------------------------------------------------------------------

  function parseCombinedParams() {
    const combined = new URLSearchParams(location.search || '');
    let rawHash = location.hash || '';

    if (rawHash.startsWith('#?')) rawHash = rawHash.slice(2);
    else if (rawHash.startsWith('#')) rawHash = rawHash.slice(1);

    if (rawHash.trim()) {
      try {
        const hashParams = new URLSearchParams(rawHash);
        for (const [key, value] of hashParams.entries()) {
          combined.set(key, value);
        }
      } catch (error) {
        warn('Не удалось разобрать hash:', error);
      }
    }

    return combined;
  }

  function parseMultilineValue(value) {
    return recursiveDecode(value)
      .replace(/\\n/g, '\n')
      .split(/\r?\n/)
      .map(item => item.trim())
      .filter(Boolean);
  }

  function putIndexedValue(targetMap, lang, index, value) {
    const values = targetMap.get(lang) || [];
    values[Number(index)] = recursiveDecode(value).trim();
    targetMap.set(lang, values);
  }

  function prepareImportData() {
    state.params = parseCombinedParams();

    for (const [key, rawValue] of state.params.entries()) {
      const normalizedKey = key.trim().toLowerCase();
      let match = normalizedKey.match(/^button_text_([a-z0-9-]+)_(\d+)$/i);
      if (match) {
        putIndexedValue(state.buttonTexts, match[1].toLowerCase(), match[2], rawValue);
        continue;
      }

      match = normalizedKey.match(/^button_link_([a-z0-9-]+)_(\d+)$/i);
      if (match) {
        putIndexedValue(state.buttonLinks, match[1].toLowerCase(), match[2], rawValue);
        continue;
      }

      match = normalizedKey.match(/^button_text_([a-z0-9-]+)$/i);
      if (match) {
        state.buttonTexts.set(match[1].toLowerCase(), parseMultilineValue(rawValue));
        continue;
      }

      match = normalizedKey.match(/^button_link_([a-z0-9-]+)$/i);
      if (match) {
        state.buttonLinks.set(match[1].toLowerCase(), parseMultilineValue(rawValue));
        continue;
      }

      state.directFields.set(normalizedKey, recursiveDecode(rawValue));
    }

    for (const [lang, values] of state.buttonTexts) {
      state.buttonTexts.set(lang, values.filter(Boolean));
    }
    for (const [lang, values] of state.buttonLinks) {
      state.buttonLinks.set(lang, values.map(value => value || ''));
    }

    state.hasImportData =
      state.directFields.size > 0 ||
      state.buttonTexts.size > 0 ||
      state.buttonLinks.size > 0;

    log('Импорт:', {
      fields: state.directFields.size,
      buttonLanguages: Array.from(state.buttonTexts.keys()),
      linkLanguages: Array.from(state.buttonLinks.keys())
    });
  }

  // ---------------------------------------------------------------------------
  // HTML для Telegram CKEditor
  // ---------------------------------------------------------------------------

  function trimOuterEmptyParagraphs(html) {
    if (typeof html !== 'string') return html;

    const emptyParagraph = '<p(?:\\s+[^>]*)?>\\s*(?:(?:&nbsp;|&#160;|\\u00a0|<br\\s*\\/?\\s*>)\\s*)*</p>';
    const leading = new RegExp(`^(?:\\s*${emptyParagraph})+`, 'i');
    const trailing = new RegExp(`(?:${emptyParagraph}\\s*)+$`, 'i');

    return html.replace(leading, '').replace(trailing, '').trim();
  }

  function normalizeEditorHtml(html) {
    let normalized = trimOuterEmptyParagraphs(String(html ?? ''));
    if (!normalized) return normalized;

    normalized = normalized
      .replace(/<br\s*\/?>\s*<\/strong>\s*<br\s*\/?>/gi, '</strong></p><p>')
      .replace(/(?:<br\s*\/?>\s*){2,}/gi, '</p><p>');

    if (!/^\s*<p(?:\s[^>]*)?>[\s\S]*<\/p>\s*$/i.test(normalized)) {
      normalized = `<p>${normalized}</p>`;
    }

    return trimOuterEmptyParagraphs(normalized);
  }

  // ---------------------------------------------------------------------------
  // Прямое заполнение полей и fallback
  // ---------------------------------------------------------------------------

  function shouldNormalizeField(fieldId) {
    return IS_TELEGRAM && fieldId.startsWith('text_');
  }

  function applyDirectFields() {
    if (!state.hasImportData) return;

    for (const [fieldId, rawValue] of state.directFields) {
      // Пустой параметр означает «использовать fallback». Не затираем им
      // поле перед тем, как подставить RU/EN-донора.
      if (isBlank(rawValue)) continue;

      const element = document.getElementById(fieldId);
      if (!element || !('value' in element)) continue;

      const value = shouldNormalizeField(fieldId)
        ? normalizeEditorHtml(rawValue)
        : rawValue;

      const alreadyApplied = state.directApplied.get(element) === value;

      if (!alreadyApplied) {
        setFieldValue(element, value, { forceEvents: true });
        state.directApplied.set(element, value);
        state.fallbackApplied.delete(element);
        state.notices.direct.add(fieldId);
        scheduleNoticeFlush();
        continue;
      }

      // Поле могло появиться раньше CKEditor. Когда редактор дозагрузился,
      // синхронизируем его ровно один раз и больше не трогаем ручные правки.
      const editor = getEditor(element);
      if (editor && state.editorApplied.get(element) !== value) {
        const currentElementValue = String(element.value ?? '');
        if (currentElementValue === value) {
          applyArabicDirection(element, editor);
          editor.setData(value);
          state.editorApplied.set(element, value);
        }
      }
    }
  }

  function getFallbackDonors(lang) {
    return ['kk', 'uz', 'az'].includes(lang) ? ['ru', 'en'] : ['en'];
  }

  function getFallbackDonorValue(prefix, donorLang) {
    const donorId = `${prefix}_${donorLang}`;
    const hasImportedDonor = state.directFields.has(donorId);
    const importedValue = state.directFields.get(donorId);

    // Если донор явно передан в URL, используем только его. Пустой параметр
    // не должен случайно вытянуть старый текст из редактируемого шаблона.
    if (hasImportedDonor) {
      return isBlank(importedValue) ? null : {
        donorId,
        value: importedValue
      };
    }

    // Генератор может не передать ключ донора, хотя поле уже заполнено другим
    // проходом или CKEditor. В таком случае берём фактическое текущее значение.
    const donorElement = document.getElementById(donorId);
    const currentValue = getFieldValue(donorElement);
    return isBlank(currentValue) ? null : {
      donorId,
      value: currentValue
    };
  }

  function applyFallbackForPrefix(prefix) {
    const fields = Array.from(document.querySelectorAll(`[id^="${prefix}_"]`))
      .filter(element => 'value' in element);

    for (const target of fields) {
      const lang = getLangFromFieldId(target.id, prefix);
      if (!lang || lang === 'en') continue;

      // Fallback определяется данными импорта, а не текущим содержимым CRM.
      // Если перевод языка реально пришёл из URL — сохраняем его. Если ключа
      // нет или он пустой — гарантированно подставляем донора, даже когда в
      // редактируемом шаблоне осталось старое значение или CKEditor вернул
      // служебный HTML вроде <p><br></p>.
      const targetId = target.id.toLowerCase();
      const explicitTargetValue = state.directFields.get(targetId);
      if (!isBlank(explicitTargetValue)) continue;

      for (const donorLang of getFallbackDonors(lang)) {
        if (donorLang === lang) continue;

        const donor = getFallbackDonorValue(prefix, donorLang);
        if (!donor) continue;

        const donorValue = shouldNormalizeField(target.id)
          ? normalizeEditorHtml(donor.value)
          : donor.value;

        const signature = `${donorLang}:${donorValue}`;
        const alreadyApplied = state.fallbackApplied.get(target) === signature;

        if (alreadyApplied) {
          // Как и для прямого импорта, один раз досинхронизируем поздно
          // появившийся CKEditor, не перетирая последующие ручные правки.
          const editor = getEditor(target);
          if (
            editor &&
            state.editorApplied.get(target) !== donorValue &&
            String(target.value ?? '') === String(donorValue)
          ) {
            applyArabicDirection(target, editor, lang);
            editor.setData(donorValue);
            state.editorApplied.set(target, donorValue);
          }
          break;
        }

        setFieldValue(target, donorValue, { forceEvents: true });
        state.fallbackApplied.set(target, signature);
        state.notices.fallback.add(`${target.id} ← ${donorLang}`);
        scheduleNoticeFlush();
        break;
      }
    }
  }

  function applyAllFieldFallbacks() {
    if (!state.hasImportData) return;
    CONFIG.fallbackPrefixes.forEach(applyFallbackForPrefix);
  }

  // ---------------------------------------------------------------------------
  // Telegram: кнопки из URL
  // ---------------------------------------------------------------------------

  function resolveLanguageData(sourceMap, lang) {
    if (sourceMap.has(lang) && sourceMap.get(lang).some(Boolean)) {
      return sourceMap.get(lang);
    }

    for (const donorLang of getFallbackDonors(lang)) {
      const values = sourceMap.get(donorLang);
      if (values?.some(Boolean)) return values;
    }

    return null;
  }

  function findAddButton(container, lang) {
    return container?.querySelector('button#add_button, button[id*="add_button"]') ||
      container?.closest('.tab-pane')?.querySelector('button#add_button, button[id*="add_button"]') ||
      document.querySelector(`button[data-lang="${lang}"][id*="add"]`);
  }

  function findDeleteButton(textInput) {
    const panel = textInput?.closest('.panel-body, .panel, [id^="bbb_"]');
    return panel?.querySelector(
      'button#delete_button, button[id*="delete_button"], button.btn-danger'
    ) || null;
  }

  function getButtonInputs(container, type) {
    return Array.from(container.querySelectorAll(`input[name*="[${type}]"]`));
  }

  function ensureButtonStructure(container, lang, desiredCount) {
    const textInputs = getButtonInputs(container, 'text');

    if (textInputs.length > desiredCount) {
      const deleteButton = findDeleteButton(textInputs[textInputs.length - 1]);
      if (deleteButton) {
        deleteButton.click();
        schedulePass(120);
      }
      return false;
    }

    if (textInputs.length < desiredCount) {
      const addButton = findAddButton(container, lang);
      if (addButton) {
        addButton.click();
        state.placeholderContainers.add(container);
        schedulePass(120);
      }
      return false;
    }

    return true;
  }

  function applyTelegramButtons() {
    if (!IS_TELEGRAM || !state.buttonTexts.size) return;

    for (const container of getButtonContainers()) {
      const lang = getLangFromButtonContainer(container);
      const texts = resolveLanguageData(state.buttonTexts, lang);
      if (!texts?.length) continue;

      const desiredTexts = texts.filter(Boolean);
      const explicitLinks = resolveLanguageData(state.buttonLinks, lang) || [];
      const signature = JSON.stringify({ desiredTexts, explicitLinks });

      if (state.buttonApplied.get(container) === signature) continue;
      state.placeholderContainers.add(container);

      if (!ensureButtonStructure(container, lang, desiredTexts.length)) continue;

      const textInputs = getButtonInputs(container, 'text');
      const linkInputs = getButtonInputs(container, 'link');

      desiredTexts.forEach((text, index) => {
        if (textInputs[index]) {
          setFieldValue(textInputs[index], text, { forceEvents: true, lang });
        }

        if (linkInputs[index]) {
          const explicitLink = explicitLinks[index];

          // ВАЖНО: отсутствие button_link_LANG в URL не означает, что ссылку
          // нужно заменить заглушкой. Переданные ссылки импортируем явно,
          // существующие значения сохраняем, а «1» ставим только в реально
          // пустое поле отдельной проверкой ниже.
          if (!isBlank(explicitLink)) {
            setFieldValue(linkInputs[index], explicitLink, { forceEvents: true });
          }
        }
      });

      ensurePlaceholdersInContainer(container);

      state.buttonApplied.set(container, signature);
      state.notices.buttons.add(lang);
      scheduleNoticeFlush();
    }
  }

  function ensurePlaceholdersInContainer(container) {
    if (!container?.isConnected) {
      state.placeholderContainers.delete(container);
      return;
    }

    const lang = getLangFromButtonContainer(container);
    let added = false;

    for (const input of getButtonInputs(container, 'link')) {
      if (!isBlank(input.value)) continue;
      setFieldValue(input, CONFIG.placeholderLink, { forceEvents: true });
      added = true;
    }

    if (added) {
      state.notices.placeholder = true;
      if (lang) state.notices.buttons.add(lang);
      scheduleNoticeFlush();
    }
  }

  function ensureTrackedPlaceholders() {
    for (const container of Array.from(state.placeholderContainers)) {
      ensurePlaceholdersInContainer(container);
    }
  }

  // ---------------------------------------------------------------------------
  // Telegram: синхронизация ссылок RU → остальные языки
  // ---------------------------------------------------------------------------

  function syncButtonLinksAcrossLanguages(options = {}) {
    if (!IS_TELEGRAM) return;

    const donor = getButtonContainer('ru');
    if (!donor) return;

    const donorLinks = getButtonInputs(donor, 'link').map(input => input.value.trim());
    if (!donorLinks.length) return;

    for (const target of getButtonContainers()) {
      const lang = getLangFromButtonContainer(target);
      if (!lang || lang === 'ru') continue;

      // При первичном импорте разрешаем явно переданные локальные ссылки.
      // Ручное изменение RU-ссылки снова делает RU донором для всех.
      if (!options.force && state.buttonLinks.has(lang)) continue;

      const targetLinks = getButtonInputs(target, 'link');
      let changed = false;

      donorLinks.forEach((link, index) => {
        if (!targetLinks[index] || !link) return;
        if (targetLinks[index].value !== link) {
          setFieldValue(targetLinks[index], link, { forceEvents: true });
          changed = true;
        } else {
          highlightField(targetLinks[index]);
        }
      });

      if (changed) {
        state.notices.links.add(lang);
        scheduleNoticeFlush();
      }
    }

    getButtonInputs(donor, 'link').forEach(highlightField);
  }

  function isRuButtonLink(element) {
    if (!element?.matches?.('input[name*="[link]"]')) return false;
    const container = element.closest(
      '[id^="buttons_"], [id^="w_buttons_"], [id^="buttons-"]'
    );
    return getLangFromButtonContainer(container) === 'ru';
  }

  // ---------------------------------------------------------------------------
  // Telegram: один ручной Add → один Add в остальных языках
  // ---------------------------------------------------------------------------

  function getVisibleLanguageTabs() {
    return Array.from(document.querySelectorAll('a[data-toggle="tab"][href^="#tab-"]'))
      .filter(tab => tab.offsetParent !== null);
  }

  function getActiveLanguageTab(tabs = getVisibleLanguageTabs()) {
    return tabs.find(tab => tab.getAttribute('aria-expanded') === 'true') ||
      tabs.find(tab => tab.parentElement?.classList.contains('active')) ||
      null;
  }

  function getPaneFromTab(tab) {
    const href = tab?.getAttribute('href');
    if (!href?.startsWith('#')) return null;
    try {
      return document.querySelector(href);
    } catch {
      return null;
    }
  }

  async function replicateManualAdd(sourceContainer, originalTab) {
    if (state.tabReplicationRunning) return;
    state.tabReplicationRunning = true;

    try {
      const tabs = getVisibleLanguageTabs();
      if (!tabs.length) return;

      const sourcePane = sourceContainer?.closest('.tab-pane') || getPaneFromTab(originalTab);
      let clicked = 0;

      for (const tab of tabs) {
        const pane = getPaneFromTab(tab);
        if (!pane || pane === sourcePane) continue;

        tab.click();
        await sleep(CONFIG.tabDelayMs);

        const addButton = pane.querySelector('button#add_button, button[id*="add_button"]');
        if (!addButton) continue;

        addButton.click();
        const container = addButton.closest(
          '[id^="buttons_"], [id^="w_buttons_"], [id^="buttons-"]'
        ) || pane.querySelector(
          '[id^="buttons_"], [id^="w_buttons_"], [id^="buttons-"]'
        );
        if (container) state.placeholderContainers.add(container);
        clicked++;
      }

      if (originalTab) {
        originalTab.click();
        await sleep(CONFIG.tabDelayMs);
      }

      schedulePass(100);
      showToast(`Add размножен: ${clicked} языковых вкладок`, 'info', 3200);
    } finally {
      state.tabReplicationRunning = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Telegram: арт RU → остальные языки и второй Save после загрузки файла
  // ---------------------------------------------------------------------------

  function syncImagesAcrossLanguages(options = {}) {
    if (!IS_TELEGRAM) return;

    const donor = document.getElementById('img_name_ru');
    if (!donor || !('value' in donor)) return;

    const imageValue = String(donor.value ?? '').trim();
    if (!imageValue && !options.allowClear) return;

    let changed = false;

    for (const target of document.querySelectorAll('[id^="img_name_"]')) {
      if (target === donor || !('value' in target)) continue;
      if (target.value === imageValue) {
        if (imageValue) highlightField(target);
        continue;
      }

      target.value = imageValue;
      dispatchFieldEvents(target);
      if (imageValue) highlightField(target);
      else target.style.removeProperty('border');
      changed = true;
    }

    if (imageValue) highlightField(donor);
    else donor.style.removeProperty('border');

    if (changed) {
      state.notices.images = true;
      scheduleNoticeFlush();
    }
  }

  function findSaveButton() {
    const exact = document.querySelector(
      'input[type="submit"][value="Save"], button[name="save"], button[value="Save"], button[id*="save" i]'
    );
    if (exact) return exact;

    return Array.from(document.querySelectorAll('button[type="submit"]'))
      .find(button => button.textContent.trim().toLowerCase() === 'save') || null;
  }

  function isSaveControl(element) {
    if (!element?.closest) return false;
    const control = element.closest('input[type="submit"], button');
    if (!control) return false;
    return control === findSaveButton();
  }

  function rememberAutoResave() {
    if (!state.imageDirty || state.autoResaveInProgress) return;

    const donor = document.getElementById('img_name_ru');
    if (!donor) return;

    const marker = {
      path: location.pathname,
      previousImageName: String(donor.value ?? ''),
      createdAt: Date.now()
    };

    localStorage.setItem(CONFIG.autoResaveKey, JSON.stringify(marker));
    state.imageDirty = false;
  }

  function readAutoResaveMarker() {
    try {
      const raw = localStorage.getItem(CONFIG.autoResaveKey);
      if (!raw) return null;
      const marker = JSON.parse(raw);

      if (
        marker.path !== location.pathname ||
        !marker.createdAt ||
        Date.now() - marker.createdAt > CONFIG.autoResaveMaxAgeMs
      ) {
        localStorage.removeItem(CONFIG.autoResaveKey);
        return null;
      }

      return marker;
    } catch {
      localStorage.removeItem(CONFIG.autoResaveKey);
      return null;
    }
  }

  function tryAutoResave(attempt = 0) {
    if (!IS_TELEGRAM) return;
    const marker = readAutoResaveMarker();
    if (!marker) return;

    const donor = document.getElementById('img_name_ru');
    const saveButton = findSaveButton();

    if ((!donor || !saveButton) && attempt < 20) {
      setTimeout(() => tryAutoResave(attempt + 1), 500);
      return;
    }

    localStorage.removeItem(CONFIG.autoResaveKey);
    if (!donor || !saveButton) return;

    const currentName = String(donor.value ?? '');
    if (!currentName || currentName === marker.previousImageName) return;

    syncImagesAcrossLanguages({ allowClear: false });
    state.autoResaveInProgress = true;
    state.imageDirty = false;

    setTimeout(() => {
      showToast('Новое имя арта получено — выполняю второй Save', 'info', 3500);
      saveButton.click();
    }, 900);
  }

  // ---------------------------------------------------------------------------
  // События, повторные проходы и MutationObserver
  // ---------------------------------------------------------------------------

  function handleDocumentInput(event) {
    if (!IS_TELEGRAM) return;
    const target = event.target;

    if (target?.id === 'img_name_ru') {
      state.imageDirty = true;
      syncImagesAcrossLanguages({ allowClear: true });
      return;
    }

    if (target?.matches?.('input[name="img_ru"], input[type="file"][name*="img_ru"]')) {
      state.imageDirty = true;
      return;
    }

    if (isRuButtonLink(target)) {
      syncButtonLinksAcrossLanguages({ force: true });
    }
  }

  function handleDocumentClick(event) {
    if (!IS_TELEGRAM) return;
    const target = event.target;

    if (isSaveControl(target)) {
      rememberAutoResave();
    }

    const addButton = target?.closest?.('button#add_button, button[id*="add_button"]');
    if (!addButton || !event.isTrusted || state.tabReplicationRunning) return;

    const sourceContainer = addButton.closest(
      '[id^="buttons_"], [id^="w_buttons_"], [id^="buttons-"]'
    ) || addButton.closest('.tab-pane')?.querySelector(
      '[id^="buttons_"], [id^="w_buttons_"], [id^="buttons-"]'
    );

    if (sourceContainer) state.placeholderContainers.add(sourceContainer);
    const originalTab = getActiveLanguageTab();

    // Даём штатному ручному клику сначала создать кнопку в исходной вкладке.
    setTimeout(() => {
      ensurePlaceholdersInContainer(sourceContainer);
      replicateManualAdd(sourceContainer, originalTab);
    }, 60);
  }

  function runPass() {
    if (state.passRunning) return;
    state.passRunning = true;

    try {
      applyDirectFields();
      applyAllFieldFallbacks();

      if (IS_TELEGRAM) {
        applyTelegramButtons();
        ensureTrackedPlaceholders();
        syncImagesAcrossLanguages({ allowClear: false });
        syncButtonLinksAcrossLanguages({ force: false });
      }
    } catch (error) {
      warn('Ошибка прохода:', error);
    } finally {
      state.passRunning = false;
    }
  }

  function schedulePass(delay = CONFIG.mutationDebounceMs) {
    clearTimeout(state.passTimer);
    state.passTimer = setTimeout(runPass, delay);
  }

  function setupObserver() {
    if (state.observer || !document.body) return;

    state.observer = new MutationObserver(mutations => {
      const hasAddedNodes = mutations.some(mutation => mutation.addedNodes.length > 0);
      if (hasAddedNodes) schedulePass();
    });

    state.observer.observe(document.body, { childList: true, subtree: true });
  }

  function setupRepeats() {
    let pass = 0;
    const timer = setInterval(() => {
      pass++;
      runPass();
      if (pass >= CONFIG.repeatPasses) clearInterval(timer);
    }, CONFIG.repeatDelayMs);
  }

  function reportMissingDirectFields() {
    const missing = [];
    for (const fieldId of state.directFields.keys()) {
      if (!document.getElementById(fieldId)) missing.push(fieldId);
    }

    if (missing.length) {
      warn('Поля из URL так и не найдены:', missing);
    }
  }

  // ---------------------------------------------------------------------------
  // Старт
  // ---------------------------------------------------------------------------

  function start() {
    installStyles();
    prepareImportData();

    document.addEventListener('input', handleDocumentInput, true);
    document.addEventListener('change', handleDocumentInput, true);
    document.addEventListener('click', handleDocumentClick, true);

    runPass();
    setupObserver();
    setupRepeats();

    if (IS_TELEGRAM) {
      setTimeout(() => tryAutoResave(), 700);
    }

    setTimeout(reportMissingDirectFields, (CONFIG.repeatPasses + 2) * CONFIG.repeatDelayMs);

    if (!state.hasImportData) {
      log('Параметров импорта нет. Оставлены только Telegram-синхронизации.');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
