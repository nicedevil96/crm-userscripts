// ==UserScript==
// @name         Lica News (Tools)
// @namespace    https://tampermonkey.net/
// @description  Вставка текстов из ::Language-спеки (Word) в Лику по вкладкам + заголовки. Фулл поддержка линков любого типа
// @version      0.4.7
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/Lica%20News%20%28Tools%29.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/Lica%20News%20%28Tools%29.user.js
// @match        https://app.licacrm.co/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const CONFIG = {
        panelId: 'word-spec-panel',
        textareaId: 'word-spec-input',
        previewBoxId: 'word-spec-preview',
        logBoxId: 'word-spec-log',
        reportBoxId: 'word-spec-report',
        settingsBoxId: 'word-spec-settings',
        historyBoxId: 'word-spec-history',
        statusBadgeId: 'word-spec-status',
        styleId: 'word-spec-panel-style',
        settingsStorageKey: 'licaNewsWordSpec.settings.v1',
        historyStorageKey: 'licaNewsWordSpec.history.v1',
        autosaveStorageKey: 'licaNewsWordSpec.autosave.v1',
        maxHistoryItems: 7,
        defaultSettings: {
            fillSubject: true,
            fillText: true,
            useFallback: true,
            onlySpecLangs: false,
            confirmBeforeImport: true,
            confirmAfterImport: true,
            uuidToastPosition: 'center'
        }
    };

    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const UUID_AUTO_COPY_KEY = 'licaNewsWordSpec.uuidAutoCopy.v1';
    const UUID_AUTO_COPY_TTL = 15 * 60 * 1000;
    const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i;

    function getSettings() {
        try {
            const raw = localStorage.getItem(CONFIG.settingsStorageKey);
            const parsed = raw ? JSON.parse(raw) : {};
            return Object.assign({}, CONFIG.defaultSettings, parsed || {});
        } catch (e) {
            console.warn('[Word→Lica] Не смог прочитать настройки, беру дефолты', e);
            return Object.assign({}, CONFIG.defaultSettings);
        }
    }

    function saveSettings(settings) {
        const next = Object.assign({}, CONFIG.defaultSettings, settings || {});
        localStorage.setItem(CONFIG.settingsStorageKey, JSON.stringify(next));
        return next;
    }

    function resetSettings() {
        localStorage.removeItem(CONFIG.settingsStorageKey);
        return getSettings();
    }

    function getAutosaveTabId() {
        const key = CONFIG.autosaveStorageKey + '.tabId';
        try {
            let id = sessionStorage.getItem(key);
            if (!id) {
                id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                sessionStorage.setItem(key, id);
            }
            return id;
        } catch (e) {
            return 'no-session';
        }
    }

    function getAutosaveRouteKey() {
        return `${location.pathname || ''}${location.search || ''}${location.hash || ''}` || 'unknown-route';
    }

    function getAutosaveStorageKey() {
        return `${CONFIG.autosaveStorageKey}:${getAutosaveTabId()}:${getAutosaveRouteKey()}`;
    }

    function getAutosaveText() {
        try {
            return sessionStorage.getItem(getAutosaveStorageKey()) || '';
        } catch (e) {
            return '';
        }
    }

    function saveAutosaveText(value) {
        try {
            sessionStorage.setItem(getAutosaveStorageKey(), value || '');
        } catch (e) {
            console.warn('[Word→Lica] Не смог сохранить autosave для текущей вкладки', e);
        }
    }

    function clearAutosaveText() {
        try {
            sessionStorage.removeItem(getAutosaveStorageKey());
        } catch (e) {
            console.warn('[Word→Lica] Не смог очистить autosave для текущей вкладки', e);
        }
    }

    function injectWordPanelStyles() {
        if (document.getElementById(CONFIG.styleId)) return;

        const style = document.createElement('style');
        style.id = CONFIG.styleId;
        style.textContent = `
#word-spec-panel {
  margin: 12px 0 16px;
  font-family: inherit;
}

#word-spec-panel .wsl-card {
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0,0,0,.04);
  padding: 12px;
}

#word-spec-panel .wsl-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

#word-spec-panel .wsl-title {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
  color: #303133;
}

#word-spec-panel .wsl-subtitle {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.35;
  color: #909399;
}

#word-spec-panel .wsl-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  font-size: 11px;
  color: #409EFF;
  background: #ecf5ff;
  border: 1px solid #d9ecff;
  border-radius: 999px;
  padding: 2px 8px;
  line-height: 18px;
}

#word-spec-panel .wsl-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #c0c4cc;
}

#word-spec-panel .wsl-badge[data-status="idle"] {
  color: #909399;
  background: #f4f4f5;
  border-color: #e9e9eb;
}

#word-spec-panel .wsl-badge[data-status="idle"] .wsl-status-dot {
  background: #c0c4cc;
}

#word-spec-panel .wsl-badge[data-status="working"] {
  color: #409EFF;
  background: #ecf5ff;
  border-color: #d9ecff;
}

#word-spec-panel .wsl-badge[data-status="working"] .wsl-status-dot {
  background: #409EFF;
}

#word-spec-panel .wsl-badge[data-status="success"] {
  color: #67c23a;
  background: #f0f9eb;
  border-color: #e1f3d8;
}

#word-spec-panel .wsl-badge[data-status="success"] .wsl-status-dot {
  background: #67c23a;
}

#word-spec-panel .wsl-badge[data-status="warn"] {
  color: #e6a23c;
  background: #fdf6ec;
  border-color: #faecd8;
}

#word-spec-panel .wsl-badge[data-status="warn"] .wsl-status-dot {
  background: #e6a23c;
}

#word-spec-panel .wsl-badge[data-status="error"] {
  color: #f56c6c;
  background: #fef0f0;
  border-color: #fde2e2;
}

#word-spec-panel .wsl-badge[data-status="error"] .wsl-status-dot {
  background: #f56c6c;
}

#word-spec-panel .wsl-textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 126px;
  resize: vertical;
  padding: 8px 10px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  outline: none;
  color: #303133;
  background: #fff;
  font-size: 12px;
  line-height: 1.45;
  font-family: Consolas, Monaco, monospace;
  transition: border-color .15s, box-shadow .15s;
}

#word-spec-panel .wsl-textarea:hover {
  border-color: #c0c4cc;
}

#word-spec-panel .wsl-textarea:focus {
  border-color: #409EFF;
  box-shadow: 0 0 0 2px rgba(64,158,255,.12);
}

#word-spec-panel .wsl-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

#word-spec-panel .wsl-btn {
  height: 30px;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid #dcdfe6;
  background: #fff;
  color: #606266;
  font-size: 12px;
  line-height: 28px;
  cursor: pointer;
  transition: background .15s, border-color .15s, color .15s, box-shadow .15s, opacity .15s;
}

#word-spec-panel .wsl-btn:hover {
  color: #409EFF;
  border-color: #c6e2ff;
  background: #ecf5ff;
}

#word-spec-panel .wsl-btn-primary {
  color: #fff;
  background: #409EFF;
  border-color: #409EFF;
}

#word-spec-panel .wsl-btn-primary:hover {
  color: #fff;
  background: #66b1ff;
  border-color: #66b1ff;
}

#word-spec-panel .wsl-btn-secondary {
  color: #409EFF;
  border-color: #b3d8ff;
  background: #ecf5ff;
}

#word-spec-panel .wsl-btn-ghost {
  color: #909399;
  background: transparent;
}

#word-spec-panel .wsl-btn-danger {
  color: #f56c6c;
  border-color: #fbc4c4;
  background: #fef0f0;
}

#word-spec-panel .wsl-btn:disabled,
#word-spec-panel .wsl-btn.is-loading {
  cursor: not-allowed;
  opacity: .65;
}

#word-spec-panel .wsl-hint {
  margin-top: 7px;
  font-size: 11px;
  line-height: 1.4;
  color: #909399;
}

#word-spec-panel .wsl-section {
  margin-top: 10px;
  padding: 10px;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  background: #fafafa;
}

#word-spec-panel .wsl-section[hidden] {
  display: none;
}

#word-spec-panel .wsl-section-title {
  font-weight: 600;
  color: #303133;
  margin-bottom: 6px;
}

#word-spec-panel .wsl-log {
  max-height: 150px;
  overflow: auto;
  font-family: Consolas, Monaco, monospace;
  font-size: 11px;
  color: #606266;
}

#word-spec-panel .wsl-preview,
#word-spec-panel .wsl-report,
#word-spec-panel .wsl-history {
  max-height: 320px;
  overflow: auto;
}

#word-spec-panel .wsl-settings {
  background: #fff;
}

.wsl-uuid-toast {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  z-index: 999999;
  min-width: 360px;
  max-width: 520px;
  padding: 18px 22px;
  border-radius: 8px;
  border: 1px solid #e1f3d8;
  background: #f0f9eb;
  color: #529b2e;
  box-shadow: 0 12px 34px rgba(0,0,0,.18);
  font-size: 16px;
  line-height: 1.45;
  font-family: inherit;
  text-align: center;
}

.wsl-uuid-toast[data-position="bottom-right"] {
  left: auto;
  top: auto;
  right: 24px;
  bottom: 24px;
  transform: none;
  min-width: 320px;
  max-width: 420px;
  padding: 14px 18px;
  font-size: 14px;
  text-align: left;
}

.wsl-uuid-toast[data-type="error"] {
  border-color: #fde2e2;
  background: #fef0f0;
  color: #c45656;
}

.wsl-uuid-toast-note {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid rgba(82,155,46,.22);
  font-size: 15px;
  font-weight: 600;
  color: #606266;
}

.wsl-uuid-toast[data-type="error"] .wsl-uuid-toast-note {
  border-top-color: rgba(196,86,86,.22);
}
`;

        const host = document.head || document.documentElement;
        if (host) host.appendChild(style);
    }

    function showUuidCopyToast(message, type = 'success') {
        injectWordPanelStyles();

        const existing = document.getElementById('word-spec-uuid-toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.id = 'word-spec-uuid-toast';
        toast.className = 'wsl-uuid-toast';
        toast.dataset.type = type;
        toast.dataset.position = getSettings().uuidToastPosition === 'bottom-right' ? 'bottom-right' : 'center';

        const main = document.createElement('div');
        main.textContent = message;
        toast.appendChild(main);

        if (type === 'success') {
            const note = document.createElement('div');
            note.className = 'wsl-uuid-toast-note';
            note.textContent = 'Не кормить после полуночи🧃';
            toast.appendChild(note);
        }

        document.body.appendChild(toast);

        window.setTimeout(() => {
            if (toast.parentNode) toast.remove();
        }, 3500);
    }

    function setPanelStatus(status, text) {
        const badge = document.getElementById(CONFIG.statusBadgeId);
        if (!badge) return;

        badge.dataset.status = status || 'idle';
        const label = badge.querySelector('.wsl-badge-text');
        if (label) {
            label.textContent = text || status || 'idle';
        } else {
            badge.textContent = text || status || 'idle';
        }
    }

    function setStatusBadge(text, type = 'info') {
        const status = type === 'error' ? 'error' : type === 'warn' ? 'warn' : type === 'success' ? 'success' : 'working';
        setPanelStatus(status, text);
    }

    function escapeHtmlForPanel(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function panelLog(message, type = 'info') {
        const box = document.getElementById(CONFIG.logBoxId);
        const stamp = new Date().toLocaleTimeString();
        const text = `[${stamp}] ${message}`;

        const logger = type === 'error' ? console.error : type === 'warn' ? console.warn : console.log;
        logger.call(console, '[Word→Lica]', message);

        if (!box) return;

        const colors = {
            info: '#606266',
            success: '#529b2e',
            warn: '#b88230',
            error: '#c45656'
        };
        const row = document.createElement('div');
        row.style.cssText = `color:${colors[type] || colors.info};line-height:1.35;margin:1px 0;`;
        row.textContent = text;
        box.appendChild(row);
        box.scrollTop = box.scrollHeight;
        if (type === 'error') {
            setPanelStatus('error', 'Ошибка');
        } else if (type === 'warn') {
            setPanelStatus('warn', 'Проверить');
        } else if (type === 'success') {
            setPanelStatus('success', 'Готово');
        }
    }

    function clearPanelLog() {
        const box = document.getElementById(CONFIG.logBoxId);
        if (box) box.innerHTML = '';
    }

    // ---------- Плейсхолдеры / форматирование ТЕКСТА ----------

    function normalizeUsernameMagic(text) {
        if (!text) return '';

        let out = String(text);

        // {username}, ищите... → [USERNAME_RU:%name_ru%, и| И]щите...
        // Так фраза остаётся грамотной и с именем, и без него.
        out = out.replace(
            /(?:\{username\}|\[USERNAME_RU:%name_ru%\]),\s*(\p{L})/giu,
            (match, first) => {
                if (/\p{Script=Arabic}/u.test(first)) return match;
                const lower = first.toLocaleLowerCase();
                const upper = first.toLocaleUpperCase();
                return `[USERNAME_RU:%name_ru%, ${lower}| ${upper}]`;
            }
        );

        // Если после {username} нет слова, оставляем обычный плейсхолдер.
        return out.replace(/\{username\}/gi, '[USERNAME_RU:%name_ru%]');
    }

    function normalizePlaceholders(text) {
        if (!text) return '';

        // Сначала: {% ... %} -> [CURRENCY_HTML:...]
        let out = normalizeUsernameMagic(applyCurrencyMagic(text))
        // пробел перед [CURRENCY_HTML:], чтобы не липло к слову
        .replace(/(?<=[\p{L}\p{N}>])(<strong>)?\[CURRENCY_HTML/giu, ' $1[CURRENCY_HTML')
        .replace(/<strong>\s*(?=\[CURRENCY_HTML)/gi, '<strong>');

        // Перенос после ";" (но не после HTML-энтитей и не перед уже стоящим <br>)
        out = out.replace(/;/g, (m, offset, s) => {
            if (s.slice(offset + 1, offset + 5).toLowerCase() === '<br>') return ';';

            const tail = s.slice(Math.max(0, offset - 12), offset + 1);
            if (/&(?:[a-z]{2,10}|#\d{2,6});$/i.test(tail)) return ';';

            return ';<br>';
        });

        return out;
    }


    // подсушиваем разрывы, если вдруг что-то раздули
    function compactHtmlSpacing(html) {
        if (!html) return '';

        let out = html;

        // Word can export "100&nbsp;\nZl" as "100&nbsp;<br>Zl"; keep currency with amount.
        out = out.replace(/(\d)(?:\s|&nbsp;|&amp;nbsp;|\u00A0)*<br\s*\/?>\s*(Z\u0142|zl|PLN|EUR|USD|GBP|UAH|KZT|RUB|CZK|HUF|RON|\u20AC|\$|\u00A3|\u20B4|\u20B8|\u20BD)(?=\s|[<.;,)]|$)/giu, '$1&nbsp;$2');

        // подряд 3+ <br> → 2
        out = out.replace(/(?:\s*<br\s*\/?>\s*){3,}/gi, '<br><br>');

        // убираем полностью пустые параграфы
        out = out.replace(/<p>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, '');

        // normalizePlaceholders adds <br> after semicolons; avoid a dangling break at item/paragraph end.
        out = out.replace(/;\s*<br\s*\/?>\s*(<\/(?:li|p)>)/gi, ';$1');

        // если вдруг получилось "Коэффициенты:<br><ul" → просто "Коэффициенты:<ul"
        out = out.replace(/:\s*<br\s*\/?>\s*<ul/gi, ':<ul');

        return out;
    }

    // ---------- Subject из спеки ----------

    // {username}, Испанцы... → [USERNAME_RU:%name_ru%, и| И]спанцы...
    function normalizeSubjectFromSpec(subject) {
        if (!subject) return '';
        return normalizeUsernameMagic(applyCurrencyMagic(subject)).trim();
    }

    // ---------- CKEditor / вкладки Лики ----------

    function normalizeLangCode(value) {
        const code = String(value || '')
            .replace(/^tab-/i, '')
            .trim()
            .toLowerCase()
            .replace(/_/g, '-');
        return /^(?:ar(?:[-_][a-z0-9]{2,8})*|ara|arabic|арабский|арабська|العربية|عربي|اللغة العربية)$/i.test(code) ? 'ar' : code;
    }

    function isLikelyLangCode(code) {
        return /^[a-z]{2,3}(?:-[a-z0-9]{2,5})?$/.test(normalizeLangCode(code));
    }

    function getOwnTabsHeader(root) {
        if (!root) return null;
        const headers = Array.from(root.querySelectorAll('.el-tabs__header'));
        return headers.find(header => header.closest('.el-tabs') === root) || null;
    }

    function getLanguageTabItemsFromRoot(root) {
        const header = getOwnTabsHeader(root);
        if (!header) return [];

        const allPaneIds = Array.from(root.querySelectorAll('[id^="pane-"]'))
            .filter(pane => pane.closest('.el-tabs') === root)
            .map(pane => normalizeLangCode((pane.id || '').replace(/^pane-/i, '')))
            .filter(Boolean);
        const paneSet = new Set(allPaneIds);
        const shouldRequirePane = paneSet.size > 0;

        const seen = new Set();
        return Array.from(header.querySelectorAll('.el-tabs__item[role="tab"][id^="tab-"]'))
            .map(tab => ({ tab, code: normalizeLangCode(tab.id || '') }))
            .filter(item => {
                if (!isLikelyLangCode(item.code)) return false;
                if (seen.has(item.code)) return false;
                if (shouldRequirePane && !paneSet.has(item.code)) return false;
                seen.add(item.code);
                return true;
            });
    }

    function getLanguageTabsRoot(specLangs = []) {
        const specSet = new Set((specLangs || []).map(normalizeLangCode).filter(Boolean));
        const roots = Array.from(document.querySelectorAll('.el-tabs'));
        let best = null;
        let bestScore = 0;

        for (const root of roots) {
            const items = getLanguageTabItemsFromRoot(root);
            if (!items.length) continue;

            let score = items.length;
            const header = getOwnTabsHeader(root);
            const rootVisible = (header && header.offsetParent !== null) ||
                (header && header.getClientRects && header.getClientRects().length > 0);
            score += rootVisible ? 100 : -100;
            for (const item of items) {
                if (specSet.has(item.code)) score += 5;
            }
            if (items.length >= 3) score += 3;

            if (score > bestScore) {
                bestScore = score;
                best = root;
            }
        }

        return best;
    }

    function getLanguageTabsHeader(specLangs = []) {
        return getOwnTabsHeader(getLanguageTabsRoot(specLangs));
    }

    function getLicaLangsFromTabs(specLangs = []) {
        const root = getLanguageTabsRoot(specLangs);
        return getLanguageTabItemsFromRoot(root).map(item => item.code);
    }

    function getTabEl(lang, specLangs = []) {
        const code = normalizeLangCode(lang);
        const header = getLanguageTabsHeader(specLangs);
        if (!header) return null;

        return getLanguageTabItemsFromRoot(header.closest('.el-tabs'))
            .find(item => item.code === code)?.tab || null;
    }

    function getLangPane(lang, specLangs = []) {
        const code = normalizeLangCode(lang);
        const root = getLanguageTabsRoot(specLangs);
        if (!root || !isLikelyLangCode(code)) return null;

        const panes = Array.from(root.querySelectorAll('[id^="pane-"]'))
            .filter(pane => pane.closest('.el-tabs') === root);
        return panes.find(pane => normalizeLangCode((pane.id || '').replace(/^pane-/i, '')) === code) || null;
    }

    async function switchLang(lang, specLangs = []) {
        const el = getTabEl(lang, specLangs);
        if (!el) {
            console.warn('[Word→Lica] Таб для языка', lang, 'не найден (#tab-' + lang + ')');
            return false;
        }

        el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'auto' });

        const fire = (type) =>
        el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));

        fire('mousedown');
        el.click();
        fire('mouseup');

        const start = performance.now();
        while (performance.now() - start < 2000) {
            if (el.classList.contains('is-active') || el.getAttribute('aria-selected') === 'true') {
                await sleep(120);
                return true;
            }
            await sleep(40);
        }

        console.warn('[Word→Lica] Таймаут переключения вкладки', lang);
        return false;
    }

    function findCkeditorsInAnyWindow() {
        const candidates = [window];
        for (let i = 0; i < window.frames.length; i++) {
            candidates.push(window.frames[i]);
        }

        const found = [];
        for (const w of candidates) {
            try {
                const CK = w.CKEDITOR;
                if (CK && CK.instances && Object.keys(CK.instances).length) {
                    for (const instance of Object.values(CK.instances)) {
                        if (instance) found.push({ win: w, CK, instance });
                    }
                }
            } catch (e) {
                // к какому-то фрейму нет доступа — живём дальше
            }
        }
        return found;
    }

    function getEditorDomNodes(inst) {
        const nodes = [];
        try {
            if (inst.element && inst.element.$) nodes.push(inst.element.$);
            if (inst.container && inst.container.$) nodes.push(inst.container.$);
        } catch (e) {
            // экземпляр мог быть уничтожен прямо во время проверки
        }
        return nodes.filter(Boolean);
    }

    function isEditorAlive(inst) {
        if (!inst || inst.status === 'destroyed') return false;
        const nodes = getEditorDomNodes(inst);
        return nodes.some(node => node.isConnected || document.documentElement.contains(node));
    }

    function getLicaEditor(lang, specLangs = []) {
        const pane = getLangPane(lang, specLangs);
        let best = null;
        let bestScore = -Infinity;

        for (const entry of findCkeditorsInAnyWindow()) {
            const inst = entry.instance;
            if (!isEditorAlive(inst)) continue;

            const nodes = getEditorDomNodes(inst);
            let score = inst.status === 'ready' ? 20 : 0;

            for (const node of nodes) {
                if (pane && (pane.contains(node) || node.contains(pane))) score += 200;
                if (node.offsetParent !== null || (node.getClientRects && node.getClientRects().length > 0)) {
                    score += 60;
                    const rect = node.getBoundingClientRect();
                    score += Math.min(20, Math.max(0, rect.height / 20));
                }
            }

            if (score > bestScore) {
                bestScore = score;
                best = inst;
            }
        }

        return best;
    }

    async function waitForLicaEditor(lang, specLangs = [], timeoutMs = 3500) {
        const start = performance.now();
        while (performance.now() - start < timeoutMs) {
            const ed = getLicaEditor(lang, specLangs);
            if (ed && ed.status === 'ready') return ed;
            await sleep(80);
        }
        return null;
    }

    async function writeHtmlToEditor(ed, html) {
        return new Promise(resolve => {
            let finished = false;
            let timer = null;

            const finish = (ok = true) => {
                if (finished) return;
                finished = true;
                if (timer) window.clearTimeout(timer);
                try {
                    if (typeof ed.updateElement === 'function') ed.updateElement();
                    if (typeof ed.fire === 'function') {
                        ed.fire('saveSnapshot');
                        ed.fire('change');
                    }
                    resolve(ok && isEditorAlive(ed));
                } catch (e) {
                    console.warn('[Word→Lica] CKEditor исчез во время записи', e);
                    resolve(false);
                }
            };

            try {
                if (typeof ed.once === 'function') ed.once('dataReady', finish);
                ed.setData(html || '');
                timer = window.setTimeout(finish, 1200);
            } catch (e) {
                console.warn('[Word→Lica] Не удалось вызвать CKEditor.setData', e);
                finish(false);
            }
        });
    }

    const arabicSurfaceDefaults = new WeakMap();
    function applyLicaArabicDirection(node, lang) {
        if (!node?.getAttribute || !node.style) return;
        if (normalizeLangCode(lang) === 'ar') {
            if (!arabicSurfaceDefaults.has(node)) {
                arabicSurfaceDefaults.set(node, { dir: node.getAttribute('dir'), align: node.style.textAlign });
            }
            node.setAttribute('dir', 'rtl');
            node.style.textAlign = 'right';
        } else if (arabicSurfaceDefaults.has(node)) {
            const previous = arabicSurfaceDefaults.get(node);
            if (previous.dir === null) node.removeAttribute('dir');
            else node.setAttribute('dir', previous.dir);
            node.style.textAlign = previous.align;
            arabicSurfaceDefaults.delete(node);
        }
    }

    async function setHtmlToLica(html, lang, specLangs = []) {
        for (let attempt = 1; attempt <= 2; attempt++) {
            const ed = await waitForLicaEditor(lang, specLangs);
            if (!ed) {
                console.warn('[Word→Lica] CKEditor не найден для активного языка', lang);
                continue;
            }

            const written = await writeHtmlToEditor(ed, html);
            applyLicaArabicDirection(ed.editable?.()?.$, lang);
            await sleep(80);

            // SPA иногда уничтожает старый editor1 сразу после смены шаблона.
            // Если активный экземпляр уже другой, повторяем запись именно в него.
            const current = getLicaEditor(lang, specLangs);
            if (written && current === ed && isEditorAlive(ed)) return true;

            console.warn(`[Word→Lica] Редактор для ${lang} сменился во время записи, попытка ${attempt}/2`);
        }
        return false;
    }

    function isSubjectTitleLabel(text) {
        const value = String(text || '').trim().toLowerCase();
        return value.includes('заголовок') || value.includes('subject');
    }

    function isVisibleField(el) {
        if (!el) return false;
        if (el.disabled) return false;
        if ((el.type || '').toLowerCase() === 'hidden') return false;
        return el.offsetParent !== null || (el.getClientRects && el.getClientRects().length > 0);
    }

    function pickInput(scope) {
        if (!scope || !scope.querySelectorAll) return null;
        const candidates = Array.from(scope.querySelectorAll('input.el-input__inner, input:not([type="hidden"])'));
        return candidates.find(isVisibleField) || candidates.find(input => !input.disabled) || null;
    }

    function findInputNearSubjectLabel(labelNode) {
        const scopes = [];
        let cur = labelNode;
        for (let i = 0; cur && i < 5; i++) {
            scopes.push(cur);
            cur = cur.parentElement;
        }

        for (const scope of scopes) {
            const input = pickInput(scope);
            if (input) return input;
        }

        const siblingStarts = [labelNode, labelNode.parentElement, labelNode.parentElement && labelNode.parentElement.parentElement].filter(Boolean);
        for (const start of siblingStarts) {
            let sib = start.nextElementSibling;
            let guard = 0;
            while (sib && guard < 6) {
                const input = pickInput(sib);
                if (input) return input;
                sib = sib.nextElementSibling;
                guard++;
            }
        }

        const formItem = labelNode.closest && labelNode.closest('.el-form-item');
        return pickInput(formItem);
    }

    function findSubjectInputInScope(scope) {
        if (!scope) return null;

        const titleNodes = Array.from(scope.querySelectorAll('.title-field, .el-form-item__label, label'));
        for (const node of titleNodes) {
            if (!isSubjectTitleLabel(node.textContent)) continue;
            const input = findInputNearSubjectLabel(node);
            if (input && isVisibleField(input)) return input;
        }

        for (const node of titleNodes) {
            if (!isSubjectTitleLabel(node.textContent)) continue;
            const input = findInputNearSubjectLabel(node);
            if (input) return input;
        }

        return null;
    }

    async function setLicaTitle(lang, subject, specLangs = []) {
        if (!subject) return false;

        subject = subject.trim();
        if (!subject) return false;

        let input = null;
        const start = performance.now();

        while (performance.now() - start < 2200) {
            const pane = getLangPane(lang, specLangs);
            input = findSubjectInputInScope(pane) || findSubjectInputInScope(document);
            if (input) break;
            await sleep(80);
        }

        if (!input) {
            console.warn('[Word→Lica] Не нашёл поле "Заголовок/Subject" для языка', lang);
            return false;
        }

        applyLicaArabicDirection(input, lang);
        const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        if (valueSetter) valueSetter.call(input, subject);
        else input.value = subject;
        input.dispatchEvent(new Event('input',  { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));

        console.log(`[Word→Lica] Заголовок для ${lang} установлен:`, subject);
        return true;
    }

    // ---------- Парсинг спеки из Word ----------

    function parseWordSpec(specText) {
        if (!specText) return {};

        const text = specText.replace(/\r\n/g, '\n');
        const chunks = text
        .split(/::Language\s*:/i)
        .map(s => s.trim())
        .filter(Boolean);

        const buf = {};

        function escapeHtml(s) {
            return String(s ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
        }
        function decodeHtmlEntities(s) {
            return String(s ?? '')
                .replace(/&amp;/gi, '&')
                .replace(/&lt;/gi, '<')
                .replace(/&gt;/gi, '>')
                .replace(/&quot;/gi, '"')
                .replace(/&#39;/gi, "'");
        }

        function sanitizeInlineHtml(value) {
            const decoded = decodeHtmlEntities(String(value ?? ''));
            const doc = new DOMParser().parseFromString(`<div id="wsl-inline-root">${decoded}</div>`, 'text/html');
            const root = doc.getElementById('wsl-inline-root');
            if (!root) return escapeHtml(decoded);

            const formatTags = new Set(['strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup']);
            const serialize = node => {
                if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.nodeValue || '');
                if (node.nodeType !== Node.ELEMENT_NODE) return '';

                const tag = node.tagName.toLowerCase();
                const inner = Array.from(node.childNodes).map(serialize).join('');
                if (tag === 'br') return '<br>';
                if (formatTags.has(tag)) return `<${tag}>${inner}</${tag}>`;
                if (tag === 'a') {
                    const href = String(node.getAttribute('href') || '').trim();
                    return href ? `<a href="${escapeHtml(href)}">${inner}</a>` : inner;
                }
                return inner;
            };

            return Array.from(root.childNodes).map(serialize).join('');
        }

        function paragraphBlocks(s) {
            if (!s) return [];
            const decoded = decodeHtmlEntities(String(s));

            if (/<(?:p|ul|ol)\b/i.test(decoded)) {
                const doc = new DOMParser().parseFromString(`<div id="wsl-block-root">${decoded}</div>`, 'text/html');
                const root = doc.getElementById('wsl-block-root');
                if (root) {
                    const blocks = [];
                    let loose = '';
                    const flushLoose = () => {
                        const text = loose.trim();
                        loose = '';
                        if (!text) return;
                        for (const part of text.split(/\n{2,}/)) {
                            const html = sanitizeInlineHtml(part.replace(/\n+/g, '<br>')).trim();
                            if (html) blocks.push(`<p>${html}</p>`);
                        }
                    };

                    for (const node of Array.from(root.childNodes)) {
                        if (node.nodeType === Node.TEXT_NODE) {
                            loose += node.nodeValue || '';
                            continue;
                        }
                        if (node.nodeType !== Node.ELEMENT_NODE) continue;

                        const tag = node.tagName.toLowerCase();
                        if (tag === 'p') {
                            flushLoose();
                            const html = sanitizeInlineHtml(node.innerHTML).trim();
                            if (html) blocks.push(`<p>${html}</p>`);
                            continue;
                        }
                        if (tag === 'ul' || tag === 'ol') {
                            flushLoose();
                            const items = Array.from(node.children)
                                .filter(child => child.tagName.toLowerCase() === 'li')
                                .map(child => `<li>${sanitizeInlineHtml(child.innerHTML)}</li>`)
                                .join('');
                            if (items) blocks.push(`<${tag}>${items}</${tag}>`);
                            continue;
                        }

                        loose += node.outerHTML || node.textContent || '';
                    }
                    flushLoose();
                    if (blocks.length) return blocks;
                }
            }

            const blocks = [];
            for (let block of decoded.split(/\n{2,}/)) {
                block = block.trim();
                if (!block) continue;
                const html = sanitizeInlineHtml(block.replace(/\n+/g, '<br>')).trim();
                if (html) blocks.push(`<p>${html}</p>`);
            }
            return blocks;
        }
        function extractGamePath(raw) {
            if (!raw) return '';

            let s = decodeHtmlEntities(String(raw).trim());

            // 1) Если это auth-token с redirect_url=...
            const mRedirect = s.match(/(?:\?|&)redirect_url=([^&\s]+)/i);
            if (mRedirect && mRedirect[1]) {
                let p = mRedirect[1];
                try { p = decodeURIComponent(p); } catch {}
                // на всякий случай: если вдруг туда засунули полный URL
                const idx = p.indexOf('/game/');
                if (idx !== -1) p = p.slice(idx);
                if (!p.startsWith('/')) p = '/' + p;
                return p;
            }

            // 2) Если просто где-то встречается /game/...
            const idx = s.indexOf('/game/');
            if (idx !== -1) {
                let p = s.slice(idx);
                // обрежем на пробеле/кавычке/скобке, если прилепилось
                p = p.split(/[\s"'<>)]/)[0];
                return p;
            }

            // 3) Если вдруг уже чистый относительный путь
            if (s.startsWith('/')) return s.split(/[\s"'<>)]/)[0];

            return s;
        }

        function unwrapLinkTagToAnchor(line, fields) {
            // {link1}Title{/link1}
            const m = line.match(/^\{((?:main_)?link\d+)\}([\s\S]*?)\{\/\1\}$/i);
            if (!m) return null;

            const key = m[1].toLowerCase();
            const label = (m[2] || '').trim();
            const href = (fields && fields[key] || '').trim();

            if (!href) {
                // если ссылку забыли в спеках, хотя бы текст покажем
                return escapeHtml(label || line);
            }

            return `<a href="${escapeHtml(href)}">${escapeHtml(label || href)}</a>`;
        }

        function replaceInlineLinks(text, fields) {
            if (!text) return text;

            // заменяем {link1}Title{/link1} и {main_link1}Title{/main_link1} в любом месте строки
            return text.replace(/\{((?:main_)?link\d+)\}([\s\S]*?)\{\/\1\}/gi, (all, key, label) => {
                key = String(key).toLowerCase();
                const href = (fields && fields[key] || '').trim();
                const title = (label || '').trim();

                if (!href) return title || all;

                // делаем чистый <a>, label экранируем
                return `<a href="${escapeHtml(href)}">${escapeHtml(title || href)}</a>`;
            });
        }


        function listHtml(inner, fields) {
            const lines = inner
            .split(/\n+/)
            .map(l => l.trim())
            .filter(Boolean);

            if (!lines.length) return '';

            const items = lines.map(line => {
                line = line.replace(/^[•\-\–—]\s*/, '');
                line = line.replace(/^[\u0660-\u0669\u06f0-\u06f9]+[.)\u066b\u06d4]\s*/, '');
                line = line.replace(/,\s*$/, '');

                // если это {linkN}Title{/linkN} -> делаем <a>
                const a = unwrapLinkTagToAnchor(line, fields);
                if (a) return `<li>${sanitizeInlineHtml(a)}</li>`;

                return `<li>${sanitizeInlineHtml(line)}</li>`;
            }).join('');

            return `<ul>${items}</ul>`;
        }

        function pushTextWithLists(raw, parts, fields) {
            if (!raw) return;

            let s = raw;
            s = replaceInlineLinks(s, fields);
            let lastIndex = 0;
            const reList = /\{list\}([\s\S]*?)\{\/list\}/gi;
            let m;

            while ((m = reList.exec(s)) !== null) {
                const before = s.slice(lastIndex, m.index);
                if (before.trim()) {
                    parts.push(...paragraphBlocks(before));
                }

                const listBlock = listHtml(m[1], fields);
                if (listBlock) {
                    parts.push(listBlock);
                }

                lastIndex = reList.lastIndex;
            }

            const tail = s.slice(lastIndex);
            if (tail.trim()) {
                parts.push(...paragraphBlocks(tail));
            }
        }

        for (const chunk of chunks) {
            const firstNL = chunk.indexOf('\n');
            let langCode = '';
            let rest = '';

            if (firstNL === -1) {
                langCode = normalizeLangCode(chunk);
                rest     = '';
            } else {
                langCode = normalizeLangCode(chunk.slice(0, firstNL));
                rest     = chunk.slice(firstNL + 1);
            }
            if (!langCode) continue;

            const fields = {};
            const re = /::([A-Za-z0-9_]+)\s*:(.*?)(?=\n::[A-Za-z0-9_]+\s*:|$)/gs;
            let m;
            while ((m = re.exec(rest)) !== null) {
                const name = m[1].toLowerCase();
                const val  = (m[2] || '').trim();
                fields[name] = val;
            }

            for (const [k, v] of Object.entries(fields)) {
                if (/^(main_)?link\d+$/i.test(k)) {
                    fields[k] = extractGamePath(v);
                }
            }

            const subject = normalizeSubjectFromSpec(fields.subject || '');
            const parts   = [];
            const MAX_BLOCKS = 10;

            // ::text1, ::text2, ...
            for (let i = 1; i <= MAX_BLOCKS; i++) {
                const tVal = fields['text' + i];
                if (tVal) pushTextWithLists(tVal, parts, fields);
            }

            // запасной вариант ::text:
            if (!parts.length && fields.text) {
                pushTextWithLists(fields.text, parts, fields);
            }

            let htmlRaw = parts.join('');
            htmlRaw = normalizePlaceholders(htmlRaw);
            htmlRaw = compactHtmlSpacing(htmlRaw);
            if (langCode === 'ar') {
                htmlRaw = htmlRaw.replace(/<(p|ul|ol)(?=>)/gi, '<$1 dir="rtl" style="text-align:right">');
            }

            if (htmlRaw.trim() || subject.trim()) {
                buf[langCode] = { subject, html: htmlRaw };
            }
        }

        return buf;
    }

    // ---------- Языки в Лике ----------

    function getFallbackDataForLang(buf, lang) {
        const fallbackMap = {
            kk: ['ru', 'en'],
            uz: ['ru', 'en'],
            az: ['ru', 'en']
        };
        const chain = fallbackMap[lang] || ['en'];

        for (const donorLang of chain) {
            if (donorLang === lang) continue;
            if (buf[donorLang]) {
                return { data: buf[donorLang], source: donorLang };
            }
        }

        return null;
    }

    function getRawLanguageBlocks(specText) {
        const text = String(specText || '').replace(/\r\n/g, '\n');
        return text
            .split(/::Language\s*:/i)
            .map(s => s.trim())
            .filter(Boolean)
            .map(chunk => {
                const firstNL = chunk.indexOf('\n');
                const lang = normalizeLangCode(firstNL === -1 ? chunk : chunk.slice(0, firstNL));
                const rest = firstNL === -1 ? '' : chunk.slice(firstNL + 1);
                const fields = {};
                const re = /::([A-Za-z0-9_]+)\s*:(.*?)(?=\n::[A-Za-z0-9_]+\s*:|$)/gs;
                let m;
                while ((m = re.exec(rest)) !== null) {
                    fields[m[1].toLowerCase()] = (m[2] || '').trim();
                }
                return { lang, rest, fields };
            })
            .filter(block => block.lang);
    }

    function countMatches(text, re) {
        const matches = String(text || '').match(re);
        return matches ? matches.length : 0;
    }

    function validateSpecRaw(specText) {
        const warnings = [];
        const text = String(specText || '');
        const blocks = getRawLanguageBlocks(text);

        if (!blocks.length) {
            warnings.push({ type: 'error', message: 'Не найдено ни одного блока ::Language.' });
        }

        const listOpen = countMatches(text, /\{list\}/gi);
        const listClose = countMatches(text, /\{\/list\}/gi);
        if (listOpen !== listClose) {
            warnings.push({ type: 'warn', message: `{list} и {/list} не совпадают: ${listOpen}/${listClose}.` });
        }

        const linkCounts = {};
        text.replace(/\{(\/)?((?:main_)?link\d+)\}/gi, (all, close, key) => {
            key = String(key).toLowerCase();
            if (!linkCounts[key]) linkCounts[key] = { open: 0, close: 0 };
            linkCounts[key][close ? 'close' : 'open']++;
            return all;
        });
        for (const [key, count] of Object.entries(linkCounts)) {
            if (count.open !== count.close) {
                warnings.push({ type: 'warn', message: `{${key}} и {/${key}} не совпадают: ${count.open}/${count.close}.` });
            }
        }

        const ignoredFields = ['preheader', 'header1', 'button_name1', 'segment'];
        for (const block of blocks) {
            const langPrefix = block.lang ? `${block.lang.toUpperCase()}: ` : '';
            if (!Object.prototype.hasOwnProperty.call(block.fields, 'subject')) {
                warnings.push({ type: 'warn', lang: block.lang, message: `${langPrefix}нет ::Subject.` });
            } else {
                const subject = String(block.fields.subject || '').trim();
                if (!subject) {
                    warnings.push({ type: 'warn', lang: block.lang, message: `${langPrefix}пустой ::Subject.` });
                }
                if (subject.length > 100) {
                    warnings.push({ type: 'warn', lang: block.lang, message: `${langPrefix}заголовок длиннее 100 символов (${subject.length}).` });
                }
            }

            const hasText = Object.keys(block.fields).some(name => name === 'text' || /^text\d+$/.test(name));
            if (!hasText) {
                warnings.push({ type: 'warn', lang: block.lang, message: `${langPrefix}нет ::text / ::text1...::text10.` });
            }

            for (const field of ignoredFields) {
                if (Object.prototype.hasOwnProperty.call(block.fields, field)) {
                    warnings.push({ type: 'info', lang: block.lang, message: `${langPrefix}::${field} есть в спеке, но импортёр его намеренно игнорирует.` });
                }
            }
        }

        return warnings;
    }

    function renderValidation(warnings) {
        if (!warnings.length) {
            panelLog('Проверка спеки: предупреждений не найдено.', 'success');
            return;
        }

        for (const item of warnings) {
            const typeLabel = item.type === 'error' ? 'ОШИБКА' : item.type === 'warn' ? 'ВНИМАНИЕ' : 'ИНФО';
            panelLog(`${typeLabel}: ${item.message}`, item.type === 'error' ? 'error' : item.type === 'warn' ? 'warn' : 'info');
        }
    }

    async function copyToClipboard(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch (e) {
                console.warn('[Word→Lica] navigator.clipboard не сработал, пробую fallback', e);
            }
        }

        const tmp = document.createElement('textarea');
        tmp.value = text;
        tmp.setAttribute('readonly', 'readonly');
        tmp.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
        document.body.appendChild(tmp);
        tmp.select();
        let ok = false;
        try {
            ok = document.execCommand('copy');
        } finally {
            tmp.remove();
        }
        return ok;
    }

    function getCurrentTemplateUuid() {
        const fromUrl = `${location.pathname || ''} ${location.search || ''} ${location.hash || ''}`.match(UUID_RE);
        if (fromUrl) return fromUrl[0].toLowerCase();

        const candidates = [];
        const fields = Array.from(document.querySelectorAll('input, textarea'));
        for (const el of fields) {
            const meta = `${el.name || ''} ${el.id || ''} ${el.className || ''} ${el.placeholder || ''}`.toLowerCase();
            if (!/(uuid|template|news|id)/.test(meta)) continue;
            candidates.push(el.value || '');
        }

        for (const el of Array.from(document.querySelectorAll('[data-uuid], [data-id], [data-template-id]'))) {
            candidates.push(el.getAttribute('data-uuid') || '');
            candidates.push(el.getAttribute('data-id') || '');
            candidates.push(el.getAttribute('data-template-id') || '');
        }

        const bodyText = document.body && document.body.innerText ? document.body.innerText : '';
        candidates.push(bodyText);

        for (const value of candidates) {
            const match = String(value || '').match(UUID_RE);
            if (match) return match[0].toLowerCase();
        }

        return '';
    }

    function getUuidNearElement(el) {
        let node = el;
        for (let i = 0; node && i < 6; i++) {
            const values = [
                node.textContent || '',
                node.getAttribute && node.getAttribute('title') || '',
                node.getAttribute && node.getAttribute('alt') || '',
                node.getAttribute && node.getAttribute('data-uuid') || '',
                node.getAttribute && node.getAttribute('data-id') || '',
                node.getAttribute && node.getAttribute('data-template-id') || ''
            ];

            for (const value of values) {
                const match = String(value || '').match(UUID_RE);
                if (match) return match[0].toLowerCase();
            }

            node = node.parentElement;
        }

        return '';
    }

    function readUuidAutoCopyState() {
        try {
            const raw = sessionStorage.getItem(UUID_AUTO_COPY_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            return {
                armed: Boolean(parsed.armed),
                armedAt: Number(parsed.armedAt) || 0,
                reason: parsed.reason || '',
                lastCopiedUuid: parsed.lastCopiedUuid || '',
                lastSeenUuid: parsed.lastSeenUuid || ''
            };
        } catch (e) {
            return { armed: false, armedAt: 0, reason: '', lastCopiedUuid: '', lastSeenUuid: '' };
        }
    }

    function saveUuidAutoCopyState(state) {
        try {
            sessionStorage.setItem(UUID_AUTO_COPY_KEY, JSON.stringify(Object.assign({
                armed: false,
                armedAt: 0,
                reason: '',
                lastCopiedUuid: '',
                lastSeenUuid: ''
            }, state || {})));
        } catch (e) {
            console.warn('[Word→Lica] Не смог сохранить UUID auto-copy state', e);
        }
    }

    function armUuidAutoCopy(reason) {
        const currentUuid = getCurrentTemplateUuid();
        const state = readUuidAutoCopyState();

        if (currentUuid) {
            saveUuidAutoCopyState(Object.assign({}, state, {
                armed: false,
                armedAt: 0,
                reason: '',
                lastSeenUuid: currentUuid
            }));
            return false;
        }

        saveUuidAutoCopyState(Object.assign({}, state, {
            armed: true,
            armedAt: Date.now(),
            reason: reason || 'unknown'
        }));
        panelLog(`UUID auto-copy armed: ${reason || 'unknown'}.`, 'info');
        return true;
    }

    async function maybeAutoCopyTemplateUuid(reason) {
        const state = readUuidAutoCopyState();
        const expired = state.armed && (!state.armedAt || Date.now() - state.armedAt > UUID_AUTO_COPY_TTL);
        if (expired) {
            saveUuidAutoCopyState(Object.assign({}, state, {
                armed: false,
                armedAt: 0,
                reason: ''
            }));
            panelLog('UUID auto-copy expired.', 'warn');
            return false;
        }

        const currentUuid = getCurrentTemplateUuid();

        if (!currentUuid) return false;

        if (!state.armed) {
            if (state.lastSeenUuid !== currentUuid) {
                saveUuidAutoCopyState(Object.assign({}, state, { lastSeenUuid: currentUuid }));
            }
            return false;
        }

        if (state.lastCopiedUuid === currentUuid) {
            saveUuidAutoCopyState(Object.assign({}, state, {
                armed: false,
                armedAt: 0,
                reason: '',
                lastSeenUuid: currentUuid
            }));
            return false;
        }

        const ok = await copyToClipboard(currentUuid);
        saveUuidAutoCopyState(Object.assign({}, state, {
            armed: false,
            armedAt: 0,
            reason: '',
            lastCopiedUuid: ok ? currentUuid : state.lastCopiedUuid,
            lastSeenUuid: currentUuid
        }));
        panelLog(`UUID ${ok ? 'скопирован' : 'не удалось скопировать'} после ${reason || state.reason || 'обновления'}.`, ok ? 'success' : 'error');
        showUuidCopyToast(ok ? `UUID скопирован в буфер обмена: ${currentUuid}` : 'Не удалось скопировать UUID в буфер обмена.', ok ? 'success' : 'error');
        return ok;
    }

    function installSaveClickUuidArm() {
        if (window.__wordSpecUuidSaveArmInstalled) return;
        window.__wordSpecUuidSaveArmInstalled = true;

        document.addEventListener('click', (event) => {
            const target = event.target && event.target.closest
                ? event.target.closest('button, .el-button, [role="button"], input[type="button"], input[type="submit"]')
                : null;
            if (!target) return;

            const text = `${target.textContent || ''} ${target.value || ''} ${target.getAttribute('aria-label') || ''} ${target.title || ''}`.trim().toLowerCase();
            if (!/(save|create|создать|сохранить)/i.test(text)) return;

            armUuidAutoCopy('save-click');
            window.setTimeout(() => maybeAutoCopyTemplateUuid('save-click'), 1200);
        }, true);
    }

    function installNativeUuidCopyToast() {
        if (window.__wordSpecNativeUuidCopyToastInstalled) return;
        window.__wordSpecNativeUuidCopyToastInstalled = true;

        document.addEventListener('click', (event) => {
            const target = event.target && event.target.closest
                ? event.target.closest('button, .el-button, [role="button"], img, [title], [alt]')
                : null;
            if (!target) return;
            if (target.closest && target.closest(`#${CONFIG.panelId}`)) return;

            const meta = `${target.textContent || ''} ${target.getAttribute('title') || ''} ${target.getAttribute('alt') || ''} ${target.getAttribute('aria-label') || ''} ${target.className || ''}`.toLowerCase();
            if (!/(copy|копир)/.test(meta)) return;
            if (!/(uuid|user\s*id|userid|template\s*id|id)/.test(meta)) return;

            window.setTimeout(() => {
                const uuid = getUuidNearElement(target) || getCurrentTemplateUuid();
                if (!uuid) return;

                const state = readUuidAutoCopyState();
                saveUuidAutoCopyState(Object.assign({}, state, {
                    lastCopiedUuid: uuid,
                    lastSeenUuid: uuid
                }));
                panelLog(`UUID скопирован штатной кнопкой: ${uuid}`, 'success');
                showUuidCopyToast(`UUID скопирован в буфер обмена: ${uuid}`, 'success');
            }, 120);
        }, true);
    }

    function installUuidRouteWatcher(callback) {
        if (window.__wordSpecUuidRouteWatcherInstalled) return;
        window.__wordSpecUuidRouteWatcherInstalled = true;

        const run = (reason) => {
            window.setTimeout(() => callback(reason), 80);
        };
        const wrapHistoryMethod = (name) => {
            const original = history[name];
            if (typeof original !== 'function') return;
            history[name] = function () {
                const result = original.apply(this, arguments);
                run(name);
                return result;
            };
        };

        wrapHistoryMethod('pushState');
        wrapHistoryMethod('replaceState');
        window.addEventListener('popstate', () => run('popstate'));
        window.addEventListener('hashchange', () => run('hashchange'));
    }

    function initTemplateUuidAutoCopy() {
        maybeAutoCopyTemplateUuid('init');
        installSaveClickUuidArm();
        installNativeUuidCopyToast();
        installUuidRouteWatcher((reason) => maybeAutoCopyTemplateUuid(reason));

        let timer = null;
        const mo = new MutationObserver(() => {
            window.clearTimeout(timer);
            timer = window.setTimeout(() => maybeAutoCopyTemplateUuid('dom-mutation'), 500);
        });
        if (document.body) {
            mo.observe(document.body, { childList: true, subtree: true });
        }
    }

    function renderPreview(specText) {
        const box = document.getElementById(CONFIG.previewBoxId);
        if (!box) return;

        const buf = parseWordSpec(specText);
        const langs = Object.keys(buf);
        box.style.display = 'block';
        box.innerHTML = '';

        const title = document.createElement('div');
        title.style.cssText = 'font-weight:600;margin-bottom:6px;';
        title.textContent = `Предпросмотр: ${langs.length ? langs.join(', ') : 'языки не найдены'}`;
        box.appendChild(title);

        if (!langs.length) {
            const empty = document.createElement('div');
            empty.style.cssText = 'color:#b88230;';
            empty.textContent = 'Парсер не нашёл данных для предпросмотра.';
            box.appendChild(empty);
            return;
        }

        for (const lang of langs) {
            const data = buf[lang] || {};
            const block = document.createElement('div');
            block.style.cssText = 'border:1px solid #e4e7ed;border-radius:4px;background:#fff;margin:6px 0;padding:6px;';

            const head = document.createElement('div');
            head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;';

            const meta = document.createElement('div');
            meta.innerHTML = `<b>${escapeHtmlForPanel(lang.toUpperCase())}</b> · заголовок: ${escapeHtmlForPanel(data.subject || '—')} · HTML: ${(data.html || '').length} симв. · текст: ${(data.html || '').trim() ? 'есть' : 'нет'}`;
            head.appendChild(meta);

            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.textContent = 'Скопировать HTML';
            copyBtn.style.cssText = 'padding:2px 8px;font-size:11px;border:1px solid #dcdfe6;background:#fff;border-radius:3px;cursor:pointer;white-space:nowrap;';
            copyBtn.addEventListener('click', async () => {
                const ok = await copyToClipboard(data.html || '');
                panelLog(`${lang.toUpperCase()}: HTML ${ok ? 'скопирован' : 'не удалось скопировать'}.`, ok ? 'success' : 'error');
            });
            head.appendChild(copyBtn);
            block.appendChild(head);

            const details = document.createElement('details');
            details.style.cssText = 'margin-top:4px;';
            const summary = document.createElement('summary');
            summary.style.cssText = 'cursor:pointer;color:#337ecc;';
            summary.textContent = 'HTML-предпросмотр';
            details.appendChild(summary);

            const preview = document.createElement('div');
            preview.style.cssText = 'border-top:1px solid #ebeef5;margin-top:5px;padding-top:5px;max-height:180px;overflow:auto;font-size:12px;';
            preview.innerHTML = data.html || '<em>пусто</em>';
            details.appendChild(preview);
            block.appendChild(details);

            box.appendChild(block);
        }
    }

    function makeReportLine(item) {
        const icon = item.status === 'ok' ? '✅' : item.status === 'fallback' ? '⚠️' : item.status === 'partial' ? '⚠️' : item.status === 'skipped' ? '⏭️' : '❌';
        const statusLabels = {
            ok: 'готово',
            partial: 'частично',
            skipped: 'пропущено',
            error: 'ошибка',
            fallback: 'фоллбек'
        };
        const fieldLabels = {
            ok: 'ок',
            skipped: 'пропущено',
            disabled: 'выключено',
            empty: 'пусто',
            error: 'ошибка'
        };
        const errorLabels = {
            'no data or fallback source': 'нет данных или источника фоллбека',
            'no data': 'нет данных',
            'empty html and subject': 'пустой HTML и заголовок',
            'tab switch failed': 'не удалось переключить вкладку',
            'CKEditor not found': 'CKEditor не найден',
            'title input not found': 'поле заголовка не найдено'
        };
        const parts = [`${icon} ${item.lang.toUpperCase()}: ${statusLabels[item.status] || item.status}`];
        if (item.fallbackSource) parts.push(`фоллбек из ${item.fallbackSource.toUpperCase()}`);
        parts.push(`заголовок ${fieldLabels[item.subjectStatus] || item.subjectStatus}`);
        parts.push(`текст ${fieldLabels[item.textStatus] || item.textStatus}`);
        if (item.htmlLength) parts.push(`${item.htmlLength} симв.`);
        if (item.error) parts.push(errorLabels[item.error] || item.error);
        return parts.join(', ');
    }

    function renderImportReport(report, options = {}) {
        const box = document.getElementById(CONFIG.reportBoxId);
        if (box) {
            box.style.display = 'none';
            box.innerHTML = '<div style="font-weight:600;margin-bottom:6px;">Отчёт импорта</div>';
            for (const item of report) {
                const row = document.createElement('div');
                const color = item.status === 'error' ? '#c45656' : item.status === 'skipped' ? '#909399' : item.status === 'partial' || item.status === 'fallback' ? '#b88230' : '#529b2e';
                row.style.cssText = `color:${color};line-height:1.4;margin:2px 0;`;
                row.textContent = makeReportLine(item);
                box.appendChild(row);
            }
        }

        const reportToggle = document.getElementById('word-spec-report-toggle');
        if (reportToggle) {
            reportToggle.disabled = false;
            reportToggle.textContent = `Отчёт (${report.length})`;
        }

        const summary = report.map(makeReportLine).join('\n');
        if (options.confirmAfterImport !== false) {
            alert(summary || 'Импорт завершён, но отчёт пуст.');
        }
    }

    function getHistoryTitle(specText) {
        const buf = parseWordSpec(specText);
        const firstLang = Object.keys(buf)[0];
        if (!firstLang) return 'Без языков';
        const subject = (buf[firstLang].subject || '').trim();
        return (subject || firstLang.toUpperCase()).slice(0, 80);
    }

    function loadSpecHistory() {
        try {
            const raw = localStorage.getItem(CONFIG.historyStorageKey);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            console.warn('[Word→Lica] Не смог прочитать историю', e);
            return [];
        }
    }

    function saveSpecHistoryItems(items) {
        localStorage.setItem(CONFIG.historyStorageKey, JSON.stringify(items.slice(0, CONFIG.maxHistoryItems)));
    }

    function saveSpecToHistory(specText) {
        const spec = String(specText || '').trim();
        if (!spec) return;

        const withoutSame = loadSpecHistory().filter(item => item && item.spec !== spec);
        withoutSame.unshift({
            id: String(Date.now()),
            date: new Date().toISOString(),
            title: getHistoryTitle(spec),
            spec
        });
        saveSpecHistoryItems(withoutSame);
        renderHistory();
    }

    function clearSpecHistory() {
        localStorage.removeItem(CONFIG.historyStorageKey);
        renderHistory();
    }

    function renderHistory() {
        const box = document.getElementById(CONFIG.historyBoxId);
        if (!box) return;

        const items = loadSpecHistory();
        box.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;"><b>История</b><button type="button" data-action="clear-history" style="padding:2px 8px;font-size:11px;border:1px solid #dcdfe6;background:#fff;border-radius:3px;cursor:pointer;">Очистить историю</button></div>';

        if (!items.length) {
            const empty = document.createElement('div');
            empty.style.cssText = 'color:#909399;';
            empty.textContent = 'История пока пустая.';
            box.appendChild(empty);
        }

        for (const item of items) {
            const row = document.createElement('div');
            row.style.cssText = 'display:grid;grid-template-columns:1fr auto auto;gap:4px;align-items:center;border-top:1px solid #ebeef5;padding:5px 0;';

            const date = item.date ? new Date(item.date).toLocaleString() : '';
            const label = document.createElement('div');
            label.style.cssText = 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            label.title = item.title || '';
            label.textContent = `${date} · ${item.title || 'Без названия'}`;
            row.appendChild(label);

            const loadBtn = document.createElement('button');
            loadBtn.type = 'button';
            loadBtn.textContent = 'Загрузить';
            loadBtn.style.cssText = 'padding:2px 8px;font-size:11px;border:1px solid #dcdfe6;background:#fff;border-radius:3px;cursor:pointer;';
            loadBtn.addEventListener('click', () => {
                const area = document.getElementById(CONFIG.textareaId);
                if (!area) return;
                area.value = item.spec || '';
                saveAutosaveText(area.value);
                panelLog('Спека загружена из истории.', 'success');
            });
            row.appendChild(loadBtn);

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.textContent = 'Удалить';
            delBtn.style.cssText = 'padding:2px 8px;font-size:11px;border:1px solid #fbc4c4;background:#fef0f0;color:#c45656;border-radius:3px;cursor:pointer;';
            delBtn.addEventListener('click', () => {
                saveSpecHistoryItems(loadSpecHistory().filter(historyItem => historyItem.id !== item.id));
                renderHistory();
            });
            row.appendChild(delBtn);

            box.appendChild(row);
        }

        const clearBtn = box.querySelector('[data-action="clear-history"]');
        if (clearBtn) clearBtn.addEventListener('click', clearSpecHistory);
    }

    function renderSettingsPanel() {
        const box = document.getElementById(CONFIG.settingsBoxId);
        if (!box) return;

        const settings = getSettings();
        const items = [
            ['fillSubject', 'Заполнять заголовок'],
            ['fillText', 'Заполнять текст'],
            ['useFallback', 'Использовать фоллбек для отсутствующих языков'],
            ['onlySpecLangs', 'Импортировать только языки из спеки'],
            ['confirmBeforeImport', 'Подтверждать перед импортом'],
            ['confirmAfterImport', 'Подтверждать после импорта']
        ];

        box.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;"><b>Настройки</b><button type="button" data-action="reset-settings" style="padding:2px 8px;font-size:11px;border:1px solid #dcdfe6;background:#fff;border-radius:3px;cursor:pointer;">Сбросить</button></div>';

        for (const [key, label] of items) {
            const row = document.createElement('label');
            row.style.cssText = 'display:flex;align-items:center;gap:6px;margin:3px 0;cursor:pointer;';
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = Boolean(settings[key]);
            input.dataset.settingKey = key;
            input.addEventListener('change', () => {
                const next = getSettings();
                next[key] = input.checked;
                saveSettings(next);
                panelLog(`Настройка сохранена: ${label} = ${input.checked ? 'вкл' : 'выкл'}.`, 'info');
            });
            const text = document.createElement('span');
            text.textContent = label;
            row.appendChild(input);
            row.appendChild(text);
            box.appendChild(row);
        }

        const toastRow = document.createElement('label');
        toastRow.style.cssText = 'display:flex;align-items:center;gap:8px;margin:8px 0 3px;cursor:pointer;';
        const toastLabel = document.createElement('span');
        toastLabel.textContent = 'Позиция уведомления UUID';
        const toastSelect = document.createElement('select');
        toastSelect.style.cssText = 'height:26px;border:1px solid #dcdfe6;border-radius:4px;background:#fff;color:#606266;font-size:12px;padding:0 6px;';
        const toastOptions = [
            ['center', 'В центре экрана'],
            ['bottom-right', 'Справа внизу']
        ];
        for (const [value, label] of toastOptions) {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = label;
            option.selected = (settings.uuidToastPosition || 'center') === value;
            toastSelect.appendChild(option);
        }
        toastSelect.addEventListener('change', () => {
            const next = getSettings();
            next.uuidToastPosition = toastSelect.value;
            saveSettings(next);
            panelLog(`Настройка сохранена: позиция уведомления UUID = ${toastSelect.options[toastSelect.selectedIndex].textContent}.`, 'info');
        });
        toastRow.appendChild(toastLabel);
        toastRow.appendChild(toastSelect);
        box.appendChild(toastRow);

        const resetBtn = box.querySelector('[data-action="reset-settings"]');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                resetSettings();
                renderSettingsPanel();
                panelLog('Настройки сброшены.', 'success');
            });
        }
    }

    async function applyWordSpecToLica(specText) {
        const settings = getSettings();
        clearPanelLog();
        armUuidAutoCopy('import-before-run');
        panelLog('Парсинг начат.', 'info');

        const warnings = validateSpecRaw(specText);
        if (warnings.length) {
            panelLog(`Предупреждений проверки: ${warnings.length}.`, warnings.some(w => w.type === 'error') ? 'error' : 'warn');
            warnings.forEach(w => panelLog(w.message, w.type === 'error' ? 'error' : w.type === 'warn' ? 'warn' : 'info'));
        }

        const buf = parseWordSpec(specText);
        const langsInSpec = Object.keys(buf);

        if (!langsInSpec.length) {
            alert('Не нашёл ни одного блока ::Language: ... в спеках.');
            console.warn('[Word→Lica] parseWordSpec вернул пусто');
            panelLog('Импорт остановлен: языковые блоки не распознаны.', 'error');
            return [];
        }
        panelLog(`Найдены языки: ${langsInSpec.join(', ')}.`, 'success');

        if (settings.confirmBeforeImport) {
            const warnText = warnings.length ? `\n\nПредупреждения:\n${warnings.map(w => `${w.type === 'error' ? 'ОШИБКА' : w.type === 'warn' ? 'ВНИМАНИЕ' : 'ИНФО'}: ${w.message}`).join('\n')}` : '';
            const ok = confirm(`Импортировать языки: ${langsInSpec.join(', ')}?${warnText}`);
            if (!ok) {
                panelLog('Импорт отменён пользователем.', 'warn');
                return [];
            }
        }

        const licaLangs = getLicaLangsFromTabs(langsInSpec);
        if (!licaLangs.length) {
            alert('Не нашёл языковые вкладки в Лике (tab-xx).');
            console.warn('[Word→Lica] нет .el-tabs__item[role="tab"] с id="tab-*"');
            panelLog('Импорт остановлен: языковые вкладки Лики не найдены.', 'error');
            return [];
        }

        const licaLangSet = new Set(licaLangs.map(normalizeLangCode));
        const targetLangs = settings.onlySpecLangs
            ? langsInSpec.map(normalizeLangCode).filter(lang => licaLangSet.has(lang))
            : licaLangs;
        if (!targetLangs.length) {
            alert('Языки из спеки не найдены среди языковых вкладок Лики.');
            panelLog('Импорт остановлен: нет пересечения языков спеки и вкладок Лики.', 'error');
            return [];
        }
        const report = [];

        for (const lang of targetLangs) {
            let data = buf[lang];
            let fallbackSource = '';
            const item = {
                lang,
                status: 'skipped',
                subjectStatus: settings.fillSubject ? 'skipped' : 'disabled',
                textStatus: settings.fillText ? 'skipped' : 'disabled',
                fallbackSource: '',
                htmlLength: 0,
                error: ''
            };

            if (!data) {
                if (settings.useFallback) {
                    const fallback = getFallbackDataForLang(buf, lang);
                    if (fallback) {
                        data = fallback.data;
                        fallbackSource = fallback.source;
                        item.fallbackSource = fallbackSource;
                        panelLog(`${lang.toUpperCase()}: фоллбек из ${fallbackSource.toUpperCase()}.`, 'warn');
                    }
                }
            }

            if (!data) {
                item.error = settings.useFallback ? 'no data or fallback source' : 'no data';
                report.push(item);
                panelLog(`${lang.toUpperCase()}: пропущено, ${item.error === 'no data' ? 'нет данных' : 'нет данных или источника фоллбека'}.`, 'warn');
                continue;
            }

            const htmlRaw = data.html || '';
            const subject = data.subject || '';
            item.htmlLength = htmlRaw.length;

            if (!htmlRaw.trim() && !subject.trim()) {
                item.error = 'empty html and subject';
                report.push(item);
                panelLog(`${lang.toUpperCase()}: пропущено, пустой HTML и заголовок.`, 'warn');
                continue;
            }

            try {
                panelLog(`${lang.toUpperCase()}: переключаю язык.`, 'info');
                const switched = await switchLang(lang, langsInSpec);
                if (!switched) {
                    item.status = 'error';
                    item.error = 'tab switch failed';
                    report.push(item);
                    panelLog(`${lang.toUpperCase()}: не удалось переключить вкладку.`, 'error');
                    continue;
                }

                if (settings.fillText) {
                    if (htmlRaw.trim()) {
                        panelLog(`${lang.toUpperCase()}: вставляю текст (${htmlRaw.length} симв.).`, 'info');
                        item.textStatus = await setHtmlToLica(htmlRaw, lang, langsInSpec) ? 'ok' : 'error';
                        if (item.textStatus === 'error') item.error = 'CKEditor not found';
                    } else {
                        item.textStatus = 'empty';
                    }
                }

                if (settings.fillSubject) {
                    if (subject.trim()) {
                        panelLog(`${lang.toUpperCase()}: вставляю заголовок.`, 'info');
                        item.subjectStatus = await setLicaTitle(lang, subject, langsInSpec) ? 'ok' : 'error';
                        if (item.subjectStatus === 'error') item.error = item.error || 'title input not found';
                    } else {
                        item.subjectStatus = 'empty';
                    }
                }

                await sleep(150);

                const textOk = !settings.fillText || item.textStatus === 'ok' || item.textStatus === 'empty';
                const subjectOk = !settings.fillSubject || item.subjectStatus === 'ok' || item.subjectStatus === 'empty';
                const didAnything = item.textStatus === 'ok' || item.subjectStatus === 'ok';
                if (!textOk || !subjectOk) {
                    item.status = didAnything ? 'partial' : 'error';
                } else if (fallbackSource) {
                    item.status = 'fallback';
                } else {
                    item.status = didAnything ? 'ok' : 'skipped';
                }

                report.push(item);
                panelLog(`${lang.toUpperCase()}: ${item.status === 'ok' ? 'готово' : item.status === 'fallback' ? 'фоллбек' : item.status === 'partial' ? 'частично' : item.status === 'skipped' ? 'пропущено' : 'ошибка'}.`, item.status === 'ok' || item.status === 'fallback' ? 'success' : item.status === 'partial' ? 'warn' : 'error');
            } catch (e) {
                console.warn('[Word→Lica] Ошибка при заливке для языка', lang, e);
                item.status = 'error';
                item.error = e && e.message ? e.message : String(e);
                report.push(item);
                panelLog(`${lang.toUpperCase()}: ${item.error}`, 'error');
            }
        }

        renderImportReport(report, { confirmAfterImport: settings.confirmAfterImport });
        const saved = report.some(item => item.subjectStatus === 'ok' || item.textStatus === 'ok');
        if (saved) {
            saveSpecToHistory(specText);
            panelLog('Импорт завершён. Спека сохранена в историю.', 'success');
        } else {
            panelLog('Импорт завершён. Ничего не вставлено, история не обновлена.', 'warn');
        }
        return report;
    }

    // ---------- Панель импорта ----------
    // Конвертация валютного JSON вида {% "EUR": "15 €", ... %} → [CURRENCY_HTML:EUR,15 €|USD,15 $|...]
    function decodeCurrencyEntities(value) {
        let out = String(value ?? '');
        for (let i = 0; i < 2; i++) {
            out = out
                .replace(/&amp;/gi, '&')
                .replace(/&quot;/gi, '"')
                .replace(/&#(?:39|x27);/gi, "'")
                .replace(/&lt;/gi, '<')
                .replace(/&gt;/gi, '>')
                .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ');
        }
        return out;
    }
    function applyCurrencyMagic(text) {
        if (!text) return text;

        return text.replace(/{%\s*([\s\S]*?)\s*%}/g, (match, inner) => {
            try {
                let body = decodeCurrencyEntities(inner || '').trim();
                if (!body) return match;

                // Word-кавычки → нормальные
                body = body
                    .replace(/[“”]/g, '"')
                    .replace(/[‘’]/g, "'")
                    .replace(/\u00A0/g, ' '); // NBSP → пробел

                // если не обёрнуто в {}, оборачиваем
                if (!body.startsWith('{')) body = '{' + body;
                if (!body.endsWith('}')) body = body + '}';

                // одинарные кавычки допускаем, хвостовые запятые убираем
                const jsonText = body
                .replace(/'/g, '"')
                .replace(/,\s*}/g, '}');

                const obj = JSON.parse(jsonText);

                const parts = Object.entries(obj)
                .map(([code, value]) => `${String(code).trim()},${String(value).trim()}`)
                .filter(Boolean);

                return parts.length ? `[CURRENCY_HTML:${parts.join('|')}]` : match;
            } catch (e) {
                console.warn('[Word→Lica] Currency block parse error:', e, 'BLOCK=', match);
                return match;
            }
        });
    }

    function createWordPanel() {
        if (document.getElementById(CONFIG.panelId)) return;
        injectWordPanelStyles();

        const panel = document.createElement('div');
        panel.id = CONFIG.panelId;

        panel.innerHTML = `
      <div class="wsl-card">
        <div class="wsl-header">
          <div>
            <div class="wsl-title">Word → Lica</div>
            <div class="wsl-subtitle">Импорт заголовка и текста из спеки с ::Language</div>
          </div>
          <div id="${CONFIG.statusBadgeId}" class="wsl-badge" data-status="idle">
            <span class="wsl-status-dot"></span>
            <span class="wsl-badge-text">v0.4.4</span>
          </div>
        </div>
        <textarea id="${CONFIG.textareaId}" class="wsl-textarea"
          placeholder="Вставь сюда спеку вида ::Language: ru / ::Subject: ... / ::text1: ..."></textarea>
        <div class="wsl-actions">
          <button type="button" id="word-spec-apply" class="wsl-btn wsl-btn-primary">Залить из Word</button>
          <button type="button" id="word-spec-preview-btn" class="wsl-btn wsl-btn-secondary">Предпросмотр</button>
          <button type="button" id="word-spec-validate-btn" class="wsl-btn wsl-btn-secondary">Проверить</button>
          <button type="button" id="word-spec-clear-btn" class="wsl-btn wsl-btn-ghost">Очистить</button>
          <button type="button" id="word-spec-settings-toggle" class="wsl-btn wsl-btn-ghost">Настройки</button>
          <button type="button" id="word-spec-history-toggle" class="wsl-btn wsl-btn-ghost">История</button>
          <button type="button" id="word-spec-report-toggle" class="wsl-btn wsl-btn-ghost" disabled>Отчёт</button>
          <button type="button" id="word-spec-copy-uuid" class="wsl-btn wsl-btn-ghost">Copy UUID</button>
        </div>
        <div class="wsl-hint">
          Поддерживает ::Language, ::Subject, ::text1...::text10, {list}, ссылки и валютные плейсхолдеры.
        </div>
        <div id="${CONFIG.settingsBoxId}" class="wsl-section wsl-settings" style="display:none;"></div>
        <div id="${CONFIG.previewBoxId}" class="wsl-section wsl-preview" style="display:none;"></div>
        <div id="${CONFIG.reportBoxId}" class="wsl-section wsl-report" style="display:none;"></div>
        <details class="wsl-section">
          <summary class="wsl-section-title" style="cursor:pointer;">Лог</summary>
          <div id="${CONFIG.logBoxId}" class="wsl-log"></div>
        </details>
        <div id="${CONFIG.historyBoxId}" class="wsl-section wsl-history" style="display:none;"></div>
      </div>
    `;

        const host = getLanguageTabsHeader();
        if (host && host.parentNode) {
            host.parentNode.insertBefore(panel, host.nextSibling);
        } else {
            document.body.insertBefore(panel, document.body.firstChild);
        }

        const btn = panel.querySelector('#word-spec-apply');
        const area = panel.querySelector(`#${CONFIG.textareaId}`);
        const previewBtn = panel.querySelector('#word-spec-preview-btn');
        const validateBtn = panel.querySelector('#word-spec-validate-btn');
        const clearBtn = panel.querySelector('#word-spec-clear-btn');
        const settingsToggle = panel.querySelector('#word-spec-settings-toggle');
        const historyToggle = panel.querySelector('#word-spec-history-toggle');
        const reportToggle = panel.querySelector('#word-spec-report-toggle');
        const copyUuidBtn = panel.querySelector('#word-spec-copy-uuid');
        const settingsBox = panel.querySelector(`#${CONFIG.settingsBoxId}`);
        const historyBox = panel.querySelector(`#${CONFIG.historyBoxId}`);
        const reportBox = panel.querySelector(`#${CONFIG.reportBoxId}`);

        activeAutosaveKey = getAutosaveStorageKey();
        area.value = getAutosaveText();
        area.addEventListener('input', () => {
            activeAutosaveKey = getAutosaveStorageKey();
            saveAutosaveText(area.value);
        });

        renderSettingsPanel();
        renderHistory();

        previewBtn.addEventListener('click', () => {
            const previewBox = document.getElementById(CONFIG.previewBoxId);
            if (previewBox && previewBox.style.display !== 'none') {
                previewBox.style.display = 'none';
                panelLog('Предпросмотр скрыт.', 'info');
                return;
            }

            const spec = area.value.trim();
            if (!spec) {
                panelLog('Предпросмотр пропущен: поле пустое.', 'warn');
                alert('Сначала вставь сюда текст спеки из Word.');
                return;
            }
            panelLog('Предпросмотр запущен.', 'info');
            renderPreview(spec);
            panelLog('Предпросмотр готов.', 'success');
        });

        validateBtn.addEventListener('click', () => {
            const spec = area.value.trim();
            if (!spec) {
                panelLog('Проверка пропущена: поле пустое.', 'warn');
                alert('Сначала вставь сюда текст спеки из Word.');
                return;
            }
            const warnings = validateSpecRaw(spec);
            renderValidation(warnings);
            panelLog(`Проверка завершена: предупреждений ${warnings.length}.`, warnings.length ? 'warn' : 'success');
        });

        clearBtn.addEventListener('click', () => {
            area.value = '';
            clearAutosaveText();
            const previewBox = document.getElementById(CONFIG.previewBoxId);
            if (previewBox) {
                previewBox.innerHTML = '';
                previewBox.style.display = 'none';
            }
            if (reportBox) {
                reportBox.innerHTML = '';
                reportBox.style.display = 'none';
            }
            reportToggle.disabled = true;
            reportToggle.textContent = 'Отчёт';
            clearPanelLog();
            panelLog('Поле и автосохранение очищены.', 'success');
        });

        settingsToggle.addEventListener('click', () => {
            settingsBox.style.display = settingsBox.style.display === 'none' ? 'block' : 'none';
        });

        historyToggle.addEventListener('click', () => {
            historyBox.style.display = historyBox.style.display === 'none' ? 'block' : 'none';
            if (historyBox.style.display !== 'none') renderHistory();
        });

        reportToggle.addEventListener('click', () => {
            if (reportToggle.disabled || !reportBox) return;
            reportBox.style.display = reportBox.style.display === 'none' ? 'block' : 'none';
        });

        copyUuidBtn.addEventListener('click', async () => {
            const uuid = getCurrentTemplateUuid();
            if (!uuid) {
                panelLog('UUID не найден.', 'warn');
                alert('UUID текущего шаблона не найден.');
                return;
            }

            const ok = await copyToClipboard(uuid);
            const state = readUuidAutoCopyState();
            saveUuidAutoCopyState(Object.assign({}, state, {
                lastCopiedUuid: ok ? uuid : state.lastCopiedUuid,
                lastSeenUuid: uuid
            }));
            panelLog(`UUID ${ok ? 'скопирован вручную' : 'не удалось скопировать'}: ${uuid}`, ok ? 'success' : 'error');
            showUuidCopyToast(ok ? `UUID скопирован в буфер обмена: ${uuid}` : 'Не удалось скопировать UUID в буфер обмена.', ok ? 'success' : 'error');
        });

        btn.addEventListener('click', async () => {
            const spec = area.value.trim();
            if (!spec) {
                alert('Сначала вставь сюда текст спеки из Word.');
                return;
            }

            btn.disabled  = true;
            const original = btn.textContent;
            btn.textContent = 'Заливаю...';
            btn.classList.add('is-loading');
            setPanelStatus('working', 'Заливаю...');
            try {
                await applyWordSpecToLica(spec);
                await maybeAutoCopyTemplateUuid('import-complete');
            } finally {
                btn.disabled  = false;
                btn.textContent = original;
                btn.classList.remove('is-loading');
                setPanelStatus('success', 'Готово');
            }
        });

        console.log('[Word→Lica] Панель импорта из Word добавлена.');
        panelLog('Панель готова.', 'success');
        maybeAutoCopyTemplateUuid('panel-init');
    }

    let wordPanelObserver = null;
    let routeHandlingInstalled = false;
    let activeAutosaveKey = '';

    function isNewsPage() {
        return location.hostname === 'app.licacrm.co' && location.pathname.startsWith('/news');
    }

    function initWordSide() {
        if (!isNewsPage()) return;
        if (document.getElementById(CONFIG.panelId)) {
            syncAutosaveForCurrentRoute();
            return;
        }

        const tryCreate = () => {
            const header = getLanguageTabsHeader();
            if (!header) return false;
            createWordPanel();
            return true;
        };

        if (tryCreate()) {
            console.log('[Word→Lica] Нашёл табы, панель создана без ожидания.');
            return;
        }

        console.log('[Word→Lica] Табы ещё не появились, вешаю MutationObserver.');

        if (wordPanelObserver) {
            wordPanelObserver.disconnect();
            wordPanelObserver = null;
        }

        wordPanelObserver = new MutationObserver(() => {
            if (!isNewsPage()) {
                wordPanelObserver.disconnect();
                wordPanelObserver = null;
                return;
            }
            if (tryCreate()) {
                console.log('[Word→Lica] Табы появились, панель создана, наблюдатель снят.');
                wordPanelObserver.disconnect();
                wordPanelObserver = null;
            }
        });

        wordPanelObserver.observe(document.body, { childList: true, subtree: true });
    }

    function syncAutosaveForCurrentRoute() {
        const area = document.getElementById(CONFIG.textareaId);
        if (!area) return;

        const nextKey = getAutosaveStorageKey();
        if (activeAutosaveKey === nextKey) return;

        activeAutosaveKey = nextKey;
        area.value = getAutosaveText();

        const previewBox = document.getElementById(CONFIG.previewBoxId);
        const reportBox = document.getElementById(CONFIG.reportBoxId);
        const reportToggle = document.getElementById('word-spec-report-toggle');

        if (previewBox) {
            previewBox.innerHTML = '';
            previewBox.style.display = 'none';
        }
        if (reportBox) {
            reportBox.innerHTML = '';
            reportBox.style.display = 'none';
        }
        if (reportToggle) {
            reportToggle.disabled = true;
            reportToggle.textContent = 'Отчёт';
        }

        clearPanelLog();
        panelLog(area.value ? 'Восстановлен текст для текущего шаблона.' : 'Открыт другой шаблон: поле очищено.', 'info');
    }

    function handleRouteChange() {
        window.setTimeout(() => {
            if (isNewsPage()) {
                initWordSide();
                syncAutosaveForCurrentRoute();
                return;
            }

            const panel = document.getElementById(CONFIG.panelId);
            if (panel) panel.remove();
            if (wordPanelObserver) {
                wordPanelObserver.disconnect();
                wordPanelObserver = null;
            }
        }, 80);
    }

    function installSpaRouteHandling() {
        if (routeHandlingInstalled) return;
        routeHandlingInstalled = true;

        const wrapHistoryMethod = (name) => {
            const original = history[name];
            if (typeof original !== 'function') return;
            history[name] = function () {
                const result = original.apply(this, arguments);
                handleRouteChange();
                return result;
            };
        };

        wrapHistoryMethod('pushState');
        wrapHistoryMethod('replaceState');
        window.addEventListener('popstate', handleRouteChange);
    }

    // ---------- Вход ----------

    console.log('[Word→Lica] userscript загружен на', location.href);

    initTemplateUuidAutoCopy();
    installSpaRouteHandling();

    if (isNewsPage()) {
        initWordSide();
    } else {
        console.log('[Word→Lica] Здесь ничего не делаю:', location.hostname, location.pathname);
    }

})();
