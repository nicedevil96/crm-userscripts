// ==UserScript==
// @name         EUR Переменная(ALT+T)
// @namespace    https://tampermonkey.net/
// @version      1.9.1
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/EUR%20%D0%9F%D0%B5%D1%80%D0%B5%D0%BC%D0%B5%D0%BD%D0%BD%D0%B0%D1%8F%28ALT%2BT%29.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/EUR%20%D0%9F%D0%B5%D1%80%D0%B5%D0%BC%D0%B5%D0%BD%D0%BD%D0%B0%D1%8F%28ALT%2BT%29.user.js
// @description  Подставляет EUR из [CURRENCY...] или [CURRENCY_HTML...] в CKEditor только по ALT+T, независимо от раскладки
// @match        https://thiscrm.co/admin/crm/social/telegramtemplatesedit/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const currencyCode = 'EUR'; // всегда EUR

  function decodeHTMLEntities(text) {
    const txt = document.createElement('textarea');
    txt.innerHTML = text;
    return txt.value;
  }

  function extractCurrencyValue(text, currencyCode = 'EUR') {
    const match = text.match(/\[CURRENCY(?:_HTML)?:([^\]]+)\]/);
    if (!match) return null;

    const options = match[1].split('|');

    for (let option of options) {
      const parts = option.trim().split(',');

      if (parts[0] === currencyCode && parts[1]) {
        return decodeHTMLEntities(parts[1].trim());
      }
    }

    return null;
  }

  function replaceCurrencyTag(data, currencyCode = 'EUR') {
    return data.replace(/\[CURRENCY(?:_HTML)?:[^\]]+\]/g, (match) => {
      const value = extractCurrencyValue(match, currencyCode);

      if (value) {
        console.log(`✅ Заменено: ${match} → ${value}`);
        return value;
      }

      console.warn(`❌ Не найдена валюта ${currencyCode} в ${match}`);
      return match;
    });
  }

  function processEditor(ckeditorInstance) {
    if (!ckeditorInstance || ckeditorInstance.status !== 'ready') {
      return false;
    }

    const originalData = ckeditorInstance.getData();
    const newData = replaceCurrencyTag(originalData, currencyCode);

    if (originalData !== newData) {
      ckeditorInstance.setData(newData);
      console.log(`✅ EUR подставлен в ${ckeditorInstance.name}`);
      return true;
    }

    console.log(`ℹ️ В ${ckeditorInstance.name} замен не найдено или не требуется`);
    return false;
  }

  function processAllEditors() {
    if (!window.CKEDITOR || !CKEDITOR.instances) {
      console.warn('❌ CKEDITOR не найден. Страница снова делает вид, что она SPA-элита.');
      return;
    }

    let checked = 0;
    let changed = 0;

    Object.values(CKEDITOR.instances).forEach((editor) => {
      if (editor.status === 'ready') {
        checked++;

        if (processEditor(editor)) {
          changed++;
        }
      }
    });

    console.log(`🔥 ALT+T: проверено редакторов: ${checked}, изменено: ${changed}`);
  }

  function isAltT(e) {
    const key = (e.key || '').toLowerCase();

    return (
      e.altKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.metaKey &&
      (
        e.code === 'KeyT' || // физическая клавиша T, не зависит от раскладки
        key === 't' ||       // EN
        key === 'е'          // RU/UA клавиша на месте T
      )
    );
  }

  document.addEventListener(
    'keydown',
    function (e) {
      if (!isAltT(e)) return;

      e.preventDefault();
      e.stopPropagation();

      processAllEditors();
    },
    true
  );

  console.log('✅ Скрипт валют загружен. Замена EUR только по ALT+T, независимо от раскладки.');
})();