// ==UserScript==
// @name         Fix redirect_url buttons
// @namespace    https://tampermonkey.net/
// @version      1.2.1
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/Fix%20redirect_url%20buttons.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/Fix%20redirect_url%20buttons.user.js
// @description  Кнопки для замены redirect_url в поле Link
// @match        https://thiscrm.co/admin/crm/*
// @match        https://*.thiscrm.co/admin/crm/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const WRAPPER_ID = 'yato-fix-redirect-buttons';

  const REDIRECT_BUTTONS = [
    {
      text: '/promo',
      target: '/promo',
      color: '#8b5cf6'
    },
    {
      text: '/games/popular',
      target: '/games/popular',
      color: '#2563eb'
    },
    {
      text: '/games/crashgames',
      target: '/games/crashgames',
      color: '#0f766e'
    },
    {
      text: '/sports-book/pre-match',
      target: '/sports-book/pre-match',
      color: '#dc2626'
    }
  ];

  function findLinkInput() {
    return document.querySelector('#link[name="link"], input#link, input[name="link"]');
  }

  function fixRedirectUrl(rawValue, targetRedirect) {
    if (!rawValue) return rawValue;

    let value = rawValue.trim();

    // Если вдруг в поле лежит HTML-encoded версия
    value = value.replace(/&amp;/g, '&');

    // Если redirect_url уже есть, заменяем ВСЁ после него до конца ссылки
    // Например:
    // redirect_url=/promo#calendar
    // redirect_url=/promo/
    // redirect_url=/game/something/real
    // redirect_url=#
    // Всё станет redirect_url=<targetRedirect>
    if (/([?&])redirect_url=/.test(value)) {
      value = value.replace(/([?&])redirect_url=.*/i, `$1redirect_url=${targetRedirect}`);
    } else {
      // Если redirect_url нет, добавляем его
      const separator = value.includes('?') ? '&' : '?';
      value += `${separator}redirect_url=${targetRedirect}`;
    }

    return value;
  }

  function triggerInputEvents(input) {
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function makeButton(text, targetRedirect, color) {
    const button = document.createElement('button');

    button.type = 'button';
    button.textContent = text;

    button.style.padding = '6px 12px';
    button.style.border = `1px solid ${color}`;
    button.style.borderRadius = '6px';
    button.style.background = color;
    button.style.color = '#fff';
    button.style.cursor = 'pointer';
    button.style.fontSize = '13px';
    button.style.fontWeight = '600';
    button.style.whiteSpace = 'nowrap';

    button.addEventListener('click', () => {
      const input = findLinkInput();
      if (!input) return;

      input.value = fixRedirectUrl(input.value, targetRedirect);
      triggerInputEvents(input);

      const oldText = button.textContent;
      button.textContent = `Готово: ${targetRedirect}`;

      setTimeout(() => {
        button.textContent = oldText;
      }, 1200);
    });

    return button;
  }

  function createButtons() {
    if (document.getElementById(WRAPPER_ID)) return;

    const input = findLinkInput();
    if (!input) return;

    const parent = document.querySelector('#w_link .col-md-8') || input.parentElement;
    if (!parent) return;

    const wrapper = document.createElement('div');
    wrapper.id = WRAPPER_ID;

    wrapper.style.display = 'flex';
    wrapper.style.gap = '8px';
    wrapper.style.marginTop = '8px';
    wrapper.style.flexWrap = 'wrap';
    wrapper.style.alignItems = 'center';

    REDIRECT_BUTTONS.forEach(({ text, target, color }) => {
      wrapper.appendChild(makeButton(text, target, color));
    });

    parent.appendChild(wrapper);
  }

  function init() {
    createButtons();

    const observer = new MutationObserver(() => {
      createButtons();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  init();
})();