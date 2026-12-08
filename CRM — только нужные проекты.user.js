// ==UserScript==
// @name         CRM — только нужные проекты
// @namespace    yato.crm
// @version      1.0.1
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/CRM%20%E2%80%94%20%D1%82%D0%BE%D0%BB%D1%8C%D0%BA%D0%BE%20%D0%BD%D1%83%D0%B6%D0%BD%D1%8B%D0%B5%20%D0%BF%D1%80%D0%BE%D0%B5%D0%BA%D1%82%D1%8B.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/CRM%20%E2%80%94%20%D1%82%D0%BE%D0%BB%D1%8C%D0%BA%D0%BE%20%D0%BD%D1%83%D0%B6%D0%BD%D1%8B%D0%B5%20%D0%BF%D1%80%D0%BE%D0%B5%D0%BA%D1%82%D1%8B.user.js
// @description  Скрывает лишние проекты в списке brand_id
// @match        *://*/*
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  const allowedProjects = new Set([
    'slottica',
    'viks',
    'spinado',
    'allrightcasino',
    'slottyway',
    'magic365',
    'spinbounty',
    'spinamba',
    'luckybirdcasino',
    'supercat',
  ]);

  const normalize = (text) =>
    (text || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

  function filterProjects() {
    const select = document.querySelector(
      'select#brand_id, select[name="brand_id"]'
    );

    if (!select) return;

    // Нативный select — на случай, если Chosen ещё не подгрузился
    select.querySelectorAll('option').forEach((option) => {
      const isAllowed = allowedProjects.has(normalize(option.textContent));
      option.hidden = !isAllowed;
      option.style.display = isAllowed ? '' : 'none';
    });

    // Визуальный список Chosen
    const chosen = document.querySelector('#brand_id_chosen');
    if (!chosen) return;

    chosen.querySelectorAll('.chosen-results li').forEach((item) => {
      const isAllowed = allowedProjects.has(normalize(item.textContent));

      item.style.setProperty(
        'display',
        isAllowed ? '' : 'none',
        'important'
      );

      item.setAttribute('data-yato-hidden', isAllowed ? 'false' : 'true');
    });
  }

  filterProjects();

  // CRM/Chosen может перерисовать список после загрузки или поиска
  const observer = new MutationObserver(filterProjects);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  document.addEventListener('click', filterProjects, true);
  document.addEventListener('keyup', filterProjects, true);
})();