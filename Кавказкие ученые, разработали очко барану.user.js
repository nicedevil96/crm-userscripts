// ==UserScript==
// @name         Кавказкие ученые, разработали очко барану
// @namespace    https://thiscrm.co/
// @version      1.0.2
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/%D0%9A%D0%B0%D0%B2%D0%BA%D0%B0%D0%B7%D0%BA%D0%B8%D0%B5%20%D1%83%D1%87%D0%B5%D0%BD%D1%8B%D0%B5%2C%20%D1%80%D0%B0%D0%B7%D1%80%D0%B0%D0%B1%D0%BE%D1%82%D0%B0%D0%BB%D0%B8%20%D0%BE%D1%87%D0%BA%D0%BE%20%D0%B1%D0%B0%D1%80%D0%B0%D0%BD%D1%83.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/%D0%9A%D0%B0%D0%B2%D0%BA%D0%B0%D0%B7%D0%BA%D0%B8%D0%B5%20%D1%83%D1%87%D0%B5%D0%BD%D1%8B%D0%B5%2C%20%D1%80%D0%B0%D0%B7%D1%80%D0%B0%D0%B1%D0%BE%D1%82%D0%B0%D0%BB%D0%B8%20%D0%BE%D1%87%D0%BA%D0%BE%20%D0%B1%D0%B0%D1%80%D0%B0%D0%BD%D1%83.user.js
// @description  Копирует HTML из русского CKEditor и Subject в KZ, AZ и UZ без автоматического сохранения.
// @author       Ято
// @match        https://thiscrm.co/admin/crm/email/edit/*
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        unsafeWindow
// ==/UserScript==

(function () {
    'use strict';

    const SOURCE_LANG = 'ru';
    const TARGETS = [
        { code: 'kk', label: 'KZ' },
        { code: 'az', label: 'AZ' },
        { code: 'uz', label: 'UZ' },
    ];
    const UI_ID = 'yato-email-ru-fallback';
    const EDITOR_WAIT_MS = 12000;
    const PAGE = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

    let lastSnapshot = [];
    let busy = false;

    const addStyles = typeof GM_addStyle === 'function'
        ? GM_addStyle
        : (css) => {
            const style = document.createElement('style');
            style.textContent = css;
            document.head.appendChild(style);
        };

    addStyles(`
        #${UI_ID} {
            display: flex;
            align-items: center;
            gap: 8px;
            margin: 0 0 12px;
            padding: 10px 12px;
            border: 1px solid #d7e2da;
            border-left: 4px solid #1ab394;
            border-radius: 5px;
            background: #f7fbf9;
            box-shadow: 0 2px 8px rgba(0, 0, 0, .05);
        }
        #${UI_ID} .yato-copy-btn,
        #${UI_ID} .yato-undo-btn {
            border: 0;
            border-radius: 4px;
            padding: 8px 13px;
            color: #fff;
            font-size: 13px;
            font-weight: 600;
            line-height: 1.2;
            cursor: pointer;
        }
        #${UI_ID} .yato-copy-btn { background: #1ab394; }
        #${UI_ID} .yato-copy-btn:hover { background: #159a80; }
        #${UI_ID} .yato-undo-btn { background: #6b7785; }
        #${UI_ID} .yato-undo-btn:hover { background: #56616d; }
        #${UI_ID} button:disabled { opacity: .55; cursor: wait; }
        #${UI_ID} .yato-status {
            min-width: 0;
            color: #52616b;
            font-size: 12px;
        }
        #${UI_ID} .yato-status.is-success { color: #118a70; }
        #${UI_ID} .yato-status.is-warning { color: #b26b00; }
        #${UI_ID} .yato-status.is-error { color: #c0392b; }
        .yato-copy-ok > a { color: #118a70 !important; font-weight: 700; }
        .yato-copy-missing > a { color: #b26b00 !important; }
        #yato-email-copy-toast {
            position: fixed;
            right: 22px;
            bottom: 22px;
            z-index: 100000;
            max-width: 420px;
            padding: 12px 16px;
            border-radius: 5px;
            background: #24313a;
            color: #fff;
            box-shadow: 0 8px 30px rgba(0, 0, 0, .25);
            font-size: 13px;
        }
        #yato-email-copy-toast.is-success { background: #118a70; }
        #yato-email-copy-toast.is-warning { background: #b26b00; }
        #yato-email-copy-toast.is-error { background: #c0392b; }
    `);

    function getSubject(lang) {
        return document.getElementById(`subject_${lang}`);
    }

    function getTextarea(lang) {
        return document.getElementById(`html_email_${lang}`)
            || document.querySelector(`textarea[datalang="${lang}"]`)
            || document.querySelector(`textarea[name="html_${lang}"]`);
    }

    function getEditor(lang) {
        const textarea = getTextarea(lang);
        if (!textarea) return null;

        const instances = PAGE.CKEDITOR?.instances || {};
        const directInstance = instances[textarea.id];
        if (directInstance) return directInstance;

        const linkedInstance = Object.values(instances).find((instance) =>
            instance?.name === textarea.id
            || instance?.element?.$ === textarea
            || instance?.element?.getId?.() === textarea.id
        );
        if (linkedInstance) return linkedInstance;

        try {
            return PAGE.jQuery?.(textarea)?.ckeditorGet?.() || null;
        } catch (_) {
            return null;
        }
    }

    function waitForEditor(lang, timeout = EDITOR_WAIT_MS) {
        return new Promise((resolve, reject) => {
            const startedAt = Date.now();
            const check = () => {
                const editor = getEditor(lang);
                if (editor && typeof editor.getData === 'function' && typeof editor.setData === 'function') {
                    resolve(editor);
                    return;
                }
                if (Date.now() - startedAt >= timeout) {
                    reject(new Error(`CKEditor ${lang.toUpperCase()} не готов`));
                    return;
                }
                window.setTimeout(check, 120);
            };
            check();
        });
    }

    function fireFieldEvents(field) {
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function setEditorData(editor, textarea, html) {
        return new Promise((resolve, reject) => {
            let finished = false;
            const done = () => {
                if (finished) return;
                finished = true;
                try {
                    editor.updateElement?.();
                    if (textarea.value !== html) textarea.value = html;
                    fireFieldEvents(textarea);
                    resolve();
                } catch (error) {
                    reject(error);
                }
            };

            try {
                editor.setData(html, done);
                window.setTimeout(done, 1500);
            } catch (error) {
                reject(error);
            }
        });
    }

    function findLanguageTab(lang) {
        return document.querySelector(`.nav-tabs a[data-lang="${lang}"]`)?.closest('li') || null;
    }

    function markLanguage(lang, state) {
        const tab = findLanguageTab(lang);
        if (!tab) return;
        tab.classList.remove('yato-copy-ok', 'yato-copy-missing');
        if (state === 'ok') tab.classList.add('yato-copy-ok');
        if (state === 'missing') tab.classList.add('yato-copy-missing');
    }

    function setStatus(message, type = '') {
        const status = document.querySelector(`#${UI_ID} .yato-status`);
        if (!status) return;
        status.className = `yato-status${type ? ` is-${type}` : ''}`;
        status.textContent = message;
    }

    function toast(message, type = '') {
        document.getElementById('yato-email-copy-toast')?.remove();
        const element = document.createElement('div');
        element.id = 'yato-email-copy-toast';
        element.className = type ? `is-${type}` : '';
        element.textContent = message;
        document.body.appendChild(element);
        window.setTimeout(() => element.remove(), 4200);
    }

    function setBusy(value) {
        busy = value;
        const copyButton = document.querySelector(`#${UI_ID} .yato-copy-btn`);
        const undoButton = document.querySelector(`#${UI_ID} .yato-undo-btn`);
        if (copyButton) {
            copyButton.disabled = value;
            copyButton.textContent = value ? 'Переношу…' : 'RU → KZ / AZ / UZ';
        }
        if (undoButton) undoButton.disabled = value;
    }

    async function copyToLanguage(target, source) {
        const subject = getSubject(target.code);
        const textarea = getTextarea(target.code);
        if (!subject || !textarea) {
            markLanguage(target.code, 'missing');
            return { status: 'missing', target, reason: 'вкладка отсутствует' };
        }

        let editor;
        try {
            editor = await waitForEditor(target.code);
        } catch (error) {
            markLanguage(target.code, 'missing');
            return { status: 'error', target, reason: error.message };
        }

        const snapshot = {
            code: target.code,
            label: target.label,
            subject: subject.value,
            html: editor.getData(),
        };

        try {
            subject.value = source.subject;
            fireFieldEvents(subject);
            await setEditorData(editor, textarea, source.html);
            markLanguage(target.code, 'ok');
            return { status: 'ok', target, snapshot };
        } catch (error) {
            subject.value = snapshot.subject;
            fireFieldEvents(subject);
            await setEditorData(editor, textarea, snapshot.html).catch(() => {});
            markLanguage(target.code, 'missing');
            return { status: 'error', target, reason: error.message };
        }
    }

    async function copyRussianFallback() {
        if (busy) return;
        setBusy(true);
        setStatus('Читаю русский CKEditor…');

        try {
            const sourceSubject = getSubject(SOURCE_LANG);
            const sourceTextarea = getTextarea(SOURCE_LANG);
            if (!sourceSubject || !sourceTextarea) throw new Error('Русские поля Subject/HTML не найдены');

            const sourceEditor = await waitForEditor(SOURCE_LANG);
            const source = {
                subject: sourceSubject.value,
                html: sourceEditor.getData(),
            };
            if (!source.subject.trim()) throw new Error('Русский Subject пуст');
            if (!source.html.trim()) throw new Error('Русский CKEditor пуст');

            const results = [];
            for (const target of TARGETS) {
                results.push(await copyToLanguage(target, source));
            }

            lastSnapshot = results.filter((result) => result.status === 'ok').map((result) => result.snapshot);
            const copied = results.filter((result) => result.status === 'ok').map((result) => result.target.label);
            const missing = results.filter((result) => result.status === 'missing').map((result) => result.target.label);
            const failed = results.filter((result) => result.status === 'error').map((result) => `${result.target.label}: ${result.reason}`);

            const undoButton = document.querySelector(`#${UI_ID} .yato-undo-btn`);
            if (undoButton) undoButton.hidden = !lastSnapshot.length;

            const parts = [];
            if (copied.length) parts.push(`готово: ${copied.join(', ')}`);
            if (missing.length) parts.push(`нет вкладки: ${missing.join(', ')}`);
            if (failed.length) parts.push(`ошибка: ${failed.join('; ')}`);
            const message = parts.join(' · ');
            const type = failed.length ? 'error' : missing.length ? 'warning' : 'success';
            setStatus(message, type);
            toast(`Перенос завершён — ${message}. Save не нажат.`, type);
        } catch (error) {
            setStatus(error.message, 'error');
            toast(error.message, 'error');
        } finally {
            setBusy(false);
        }
    }

    async function undoLastCopy() {
        if (busy || !lastSnapshot.length) return;
        setBusy(true);
        setStatus('Возвращаю предыдущие значения…');

        const restored = [];
        const failed = [];
        for (const snapshot of lastSnapshot) {
            try {
                const subject = getSubject(snapshot.code);
                const textarea = getTextarea(snapshot.code);
                const editor = await waitForEditor(snapshot.code);
                subject.value = snapshot.subject;
                fireFieldEvents(subject);
                await setEditorData(editor, textarea, snapshot.html);
                markLanguage(snapshot.code, '');
                restored.push(snapshot.label);
            } catch (error) {
                failed.push(`${snapshot.label}: ${error.message}`);
            }
        }

        if (!failed.length) {
            lastSnapshot = [];
            document.querySelector(`#${UI_ID} .yato-undo-btn`).hidden = true;
            setStatus(`Отменено: ${restored.join(', ')}`, 'success');
            toast(`Предыдущие значения восстановлены: ${restored.join(', ')}`, 'success');
        } else {
            setStatus(`Не удалось восстановить ${failed.join('; ')}`, 'error');
            toast(`Ошибка отмены: ${failed.join('; ')}`, 'error');
        }
        setBusy(false);
    }

    function injectControls() {
        if (document.getElementById(UI_ID)) return true;
        const tabs = [...document.querySelectorAll('.tabs-container > .nav-tabs, .tabs-container .nav-tabs')]
            .find((list) => list.querySelector('a[data-lang="ru"]'));
        if (!tabs) return false;

        const panel = document.createElement('div');
        panel.id = UI_ID;
        panel.innerHTML = `
            <button type="button" class="yato-copy-btn">RU → KZ / AZ / UZ</button>
            <button type="button" class="yato-undo-btn" hidden>Отменить перенос</button>
            <span class="yato-status">Копирует CKEditor и Subject. Save остаётся ручным.</span>
        `;
        panel.querySelector('.yato-copy-btn').addEventListener('click', copyRussianFallback);
        panel.querySelector('.yato-undo-btn').addEventListener('click', undoLastCopy);
        tabs.parentElement.insertBefore(panel, tabs);
        return true;
    }

    if (!injectControls()) {
        const observer = new MutationObserver(() => {
            if (injectControls()) observer.disconnect();
        });
        observer.observe(document.documentElement, { childList: true, subtree: true });
        window.setTimeout(() => observer.disconnect(), 20000);
    }
})();
