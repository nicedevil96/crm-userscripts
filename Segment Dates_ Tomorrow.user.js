// ==UserScript==
// @name         Segment Dates: Tomorrow
// @namespace    https://tampermonkey.net/
// @version      1.2.1
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/Segment%20Dates_%20Tomorrow.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/Segment%20Dates_%20Tomorrow.user.js
// @description  Кнопки для установки date_start на завтра и end_date на +1 день от старта
// @match        https://thiscrm.co/admin/crm/segment/edit/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const BUTTON_ID = 'yato-set-segment-dates-btn';
  const END_PLUS_ONE_BUTTON_ID = 'yato-set-end-plus-one-btn';

  function pad(num) {
    return String(num).padStart(2, '0');
  }

  function formatDate(date) {
    return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;
  }

  function parseDate(value) {
    const raw = String(value || '').trim();

    // Формат: DD-MM-YYYY
    let match = raw.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (match) {
      const day = Number(match[1]);
      const month = Number(match[2]) - 1;
      const year = Number(match[3]);

      const date = new Date(year, month, day);

      if (
        date.getFullYear() === year &&
        date.getMonth() === month &&
        date.getDate() === day
      ) {
        return date;
      }
    }

    // Запасной формат: YYYY-MM-DD
    match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);

      const date = new Date(year, month, day);

      if (
        date.getFullYear() === year &&
        date.getMonth() === month &&
        date.getDate() === day
      ) {
        return date;
      }
    }

    return null;
  }

  function triggerChange(input) {
    if (!input) return;

    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new Event('blur', { bubbles: true }));

    if (window.jQuery) {
      const $input = window.jQuery(input);

      $input.trigger('input').trigger('change').trigger('blur');

      // Если на поле висит datepicker, аккуратно пинаем и его тоже
      try {
        if (typeof $input.datepicker === 'function') {
          $input.datepicker('update', input.value);
        }
      } catch (e) {
        console.warn('[Segment Dates] datepicker update skipped:', e);
      }
    }
  }

  function setSegmentDates() {
    const startInput = document.querySelector('#date_start');
    const endInput = document.querySelector('#end_date');

    if (!startInput || !endInput) {
      alert('Не нашёл #date_start или #end_date. CRM опять решила быть загадочной.');
      return;
    }

    const today = new Date();

    const startDate = new Date(today);
    startDate.setDate(today.getDate() + 1);

    const endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 1);

    startInput.value = formatDate(startDate);
    endInput.value = formatDate(endDate);

    triggerChange(startInput);
    triggerChange(endInput);

    console.log('[Segment Dates] date_start:', startInput.value);
    console.log('[Segment Dates] end_date:', endInput.value);
  }

  function setEndDatePlusOneFromStart() {
    const startInput = document.querySelector('#date_start');
    const endInput = document.querySelector('#end_date');

    if (!startInput || !endInput) {
      alert('Не нашёл #date_start или #end_date. CRM снова играет в прятки.');
      return;
    }

    const startDate = parseDate(startInput.value);

    if (!startDate) {
      alert('В date_start пусто или дата в странном формате. Нужен формат DD-MM-YYYY.');
      return;
    }

    const endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 1);

    endInput.value = formatDate(endDate);

    triggerChange(endInput);

    console.log('[Segment Dates] start:', startInput.value);
    console.log('[Segment Dates] end_date +1:', endInput.value);
  }

  function styleButton(btn, type = 'primary') {
    btn.style.marginLeft = '10px';
    btn.style.padding = '7px 12px';
    btn.style.borderRadius = '4px';
    btn.style.cursor = 'pointer';
    btn.style.fontSize = '14px';
    btn.style.lineHeight = '1.4';

    if (type === 'primary') {
      btn.style.border = '1px solid #357ebd';
      btn.style.background = '#428bca';
      btn.style.color = '#fff';

      btn.addEventListener('mouseenter', () => {
        btn.style.background = '#3071a9';
      });

      btn.addEventListener('mouseleave', () => {
        btn.style.background = '#428bca';
      });
    }

    if (type === 'success') {
      btn.style.border = '1px solid #4cae4c';
      btn.style.background = '#5cb85c';
      btn.style.color = '#fff';

      btn.addEventListener('mouseenter', () => {
        btn.style.background = '#449d44';
      });

      btn.addEventListener('mouseleave', () => {
        btn.style.background = '#5cb85c';
      });
    }
  }

  function createButton() {
    const startInput = document.querySelector('#date_start');
    if (!startInput) return;

    const wrapper = startInput.closest('.col-md-8') || startInput.parentElement;
    if (!wrapper) return;

    if (!document.querySelector(`#${BUTTON_ID}`)) {
      const btn = document.createElement('button');
      btn.id = BUTTON_ID;
      btn.type = 'button';
      btn.textContent = 'Поставить на завтра';

      styleButton(btn, 'primary');

      btn.addEventListener('click', setSegmentDates);

      wrapper.appendChild(btn);
    }

    if (!document.querySelector(`#${END_PLUS_ONE_BUTTON_ID}`)) {
      const endPlusOneBtn = document.createElement('button');
      endPlusOneBtn.id = END_PLUS_ONE_BUTTON_ID;
      endPlusOneBtn.type = 'button';
      endPlusOneBtn.textContent = 'End = start +1';

      styleButton(endPlusOneBtn, 'success');

      endPlusOneBtn.addEventListener('click', setEndDatePlusOneFromStart);

      wrapper.appendChild(endPlusOneBtn);
    }
  }

  createButton();

  const observer = new MutationObserver(() => {
    createButton();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
})();