// ==UserScript==
// @name         thiscrm Alt+S Save + Alt Wheel Save
// @namespace    https://tampermonkey.net/
// @match        https://*/*
// @grant        none
// @version      1.6.1
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/thiscrm%20Alt%2BS%20Save%20%2B%20Alt%20Wheel%20Save.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/thiscrm%20Alt%2BS%20Save%20%2B%20Alt%20Wheel%20Save.user.js
// @description  Alt+S сохраняет всегда, Alt+клик колесом сохраняет, обычное колесо не ломается
// ==/UserScript==

(function () {
  'use strict';

  const SAVE_SELECTORS = [
    'input[type="submit"].btn.btn-primary[value="Save"]',
    'input[type="submit"][value="Save"]',
    'input[type="submit"][value="Сохранить"]',
    'button.btn-main.btn-green',
    'button.el-button--success',
    'button[type="submit"]',
    'button[type="button"]',
    '[role="button"]'
  ];

  const SAVE_TEXTS = [
    'save',
    'сохранить'
  ];

  const SUCCESS_TEXTS = [
    'saved',
    'success',
    'успешно',
    'сохранено',
    'сохранен',
    'сохранена'
  ];

  const COOLDOWN_MS = 400;

  const NOTICE_ID = 'tm-alt-s-save-notice';
  const NOTICE_HIDE_MS = 1800;

  let lastHit = 0;
  let noticeTimer = 0;
  let successWatchTimer = 0;

  function getButtonText(el) {
    return [
      el.value,
      el.getAttribute('aria-label'),
      el.getAttribute('title'),
      el.textContent
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function isDisabled(el) {
    return (
      el.disabled === true ||
      el.getAttribute('aria-disabled') === 'true' ||
      el.classList.contains('is-disabled') ||
      el.classList.contains('disabled')
    );
  }

  function isVisible(el) {
    const rect = el.getBoundingClientRect();
    const styles = window.getComputedStyle(el);

    return (
      rect.width > 0 &&
      rect.height > 0 &&
      styles.display !== 'none' &&
      styles.visibility !== 'hidden' &&
      styles.opacity !== '0'
    );
  }

  function isSaveButton(el) {
    if (!el || isDisabled(el) || !isVisible(el)) return false;

    const text = getButtonText(el);

    return SAVE_TEXTS.some((saveText) => {
      return text === saveText || text.includes(saveText);
    });
  }

  function findSaveButton() {
    const candidates = document.querySelectorAll(SAVE_SELECTORS.join(','));
    return Array.from(candidates).find(isSaveButton);
  }

  function showNotice(text, type = 'info') {
    let notice = document.getElementById(NOTICE_ID);

    if (!notice) {
      notice = document.createElement('div');
      notice.id = NOTICE_ID;

      notice.style.cssText = [
        'position:fixed',
        'left:50%',
        'top:50%',
        'transform:translate(-50%,-50%)',
        'z-index:2147483647',
        'min-width:220px',
        'max-width:420px',
        'padding:16px 22px',
        'border-radius:14px',
        'font:600 16px/1.35 Arial, sans-serif',
        'text-align:center',
        'color:#fff',
        'box-shadow:0 18px 60px rgba(0,0,0,.28)',
        'pointer-events:none',
        'opacity:0',
        'transition:opacity .16s ease, transform .16s ease'
      ].join(';');

      document.documentElement.appendChild(notice);
    }

    const bg = type === 'success'
      ? 'linear-gradient(135deg,#16a34a,#22c55e)'
      : type === 'warn'
        ? 'linear-gradient(135deg,#d97706,#f59e0b)'
        : 'linear-gradient(135deg,#2563eb,#38bdf8)';

    notice.textContent = text;
    notice.style.background = bg;
    notice.style.opacity = '1';
    notice.style.transform = 'translate(-50%,-50%) scale(1)';

    window.clearTimeout(noticeTimer);

    noticeTimer = window.setTimeout(() => {
      notice.style.opacity = '0';
      notice.style.transform = 'translate(-50%,-50%) scale(.98)';
    }, NOTICE_HIDE_MS);
  }

  function hasSuccessText(text) {
    const normalized = String(text || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    return SUCCESS_TEXTS.some((successText) => normalized.includes(successText));
  }

  function watchForSaveSuccess() {
    window.clearTimeout(successWatchTimer);

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;

          const text = node.textContent || '';
          const className = String(node.className || '').toLowerCase();

          const looksLikeSuccess =
            className.includes('success') ||
            className.includes('toast') ||
            className.includes('message') ||
            className.includes('alert') ||
            className.includes('notification');

          if (looksLikeSuccess && hasSuccessText(text)) {
            showNotice('Сохранено', 'success');
            observer.disconnect();
            window.clearTimeout(successWatchTimer);
            return;
          }
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    successWatchTimer = window.setTimeout(() => {
      observer.disconnect();
      showNotice('Сохранено', 'success');
    }, 1200);
  }

  function clickSave(source = 'hotkey') {
    const now = Date.now();

    if (now - lastHit < COOLDOWN_MS) return;
    lastHit = now;

    const btn = findSaveButton();

    if (!btn) {
      showNotice('Кнопка Save не найдена', 'warn');
      return;
    }

    const label = source === 'wheel'
      ? 'Сохраняю по Alt + колёсику...'
      : 'Сохраняю...';

    showNotice(label, 'info');
    watchForSaveSuccess();

    btn.click();
  }

  window.addEventListener('keydown', (e) => {
    const key = String(e.key || '').toLowerCase();

    const isAlt = e.altKey === true;
    const isS = key === 's' || key === 'ы';

    if (!isAlt || !isS) return;

    // Сохраняет даже если курсор в input / textarea / CKEditor.
    e.preventDefault();
    e.stopPropagation();

    clickSave('hotkey');
  }, true);

  window.addEventListener('mousedown', (e) => {
    // Alt + клик колёсиком мыши
    if (e.button !== 1 || !e.altKey) return;

    e.preventDefault();
    e.stopPropagation();

    clickSave('wheel');
  }, true);

  window.addEventListener('auxclick', (e) => {
    // Гасим открытие/автоскролл только для Alt + колесо
    if (e.button !== 1 || !e.altKey) return;

    e.preventDefault();
    e.stopPropagation();
  }, true);
})();