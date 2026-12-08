// ==UserScript==
// @name         CRM Cancel / Verified Logic v4.2
// @namespace    yato.crm
// @version      4.2.1
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/CRM%20Cancel%20_%20Verified%20Logic%20v4.2.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/CRM%20Cancel%20_%20Verified%20Logic%20v4.2.user.js
// @description  Alt+R — переключает статус сегмента
// @match        https://thiscrm.co/admin/crm/segment/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    let isProcessing = false;

    function getStatus() {
        // Берём только главный статус, не статусы No внутри модалки
        const statusElement = document.querySelector(
            '#w_status > .col-md-8 > span:first-of-type strong'
        );

        return statusElement?.textContent
            ?.trim()
            .toLowerCase() || '';
    }

    function clickButton(selector, actionName) {
        const button = document.querySelector(`#stat ${selector}`);

        if (!button) {
            console.error(`[CRM Logic] Кнопка ${actionName} не найдена`);
            return false;
        }

        console.log(`[CRM Logic] Нажимаю: ${actionName}`);
        button.click();

        return true;
    }

    function toggleSegment() {
        if (isProcessing) return;
        isProcessing = true;

        try {
            const status = getStatus();

            console.log('[CRM Logic] Текущий статус:', status || 'не найден');

            if (!status) {
                console.error('[CRM Logic] Главный статус сегмента не найден');
                return;
            }

            if (status.includes('passed moderation')) {
                // Passed moderation → Cancel
                clickButton('#cancel', 'Cancel');
                return;
            }

            if (
                status.includes('finished') ||
                status.includes('canceled') ||
                status.includes('cancelled') ||
                status.includes('on moderation')
            ) {
                // Finished / Canceled / On moderation → Verified
                clickButton('#moderate', 'Verified');
                return;
            }

            console.warn('[CRM Logic] Неизвестный статус:', status);
        } finally {
            setTimeout(() => {
                isProcessing = false;
            }, 500);
        }
    }

    document.addEventListener('keydown', event => {
        const target = event.target;
        const tag = target?.tagName?.toLowerCase();

        if (
            tag === 'input' ||
            tag === 'textarea' ||
            tag === 'select' ||
            target?.isContentEditable ||
            event.repeat
        ) {
            return;
        }

        // Физическая клавиша R — работает при любой раскладке
        if (event.altKey && event.code === 'KeyX') {
            event.preventDefault();
            event.stopImmediatePropagation();

            toggleSegment();
        }
    }, true);

    console.log('[CRM Logic] v4.2 активирован — Alt+R');
})();