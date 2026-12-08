// ==UserScript==
// @name         TG Imposter (RegWek) text mail
// @namespace    yato.melissa.doc2tg
// @match        https://thiscrm.co/admin/crm/social/telegramtemplatesadd
// @match        https://thiscrm.co/admin/crm/social/telegramtemplatesedit/*
// @grant        GM_addStyle
// @grant        GM_xmlhttpRequest
// @connect      thiscrm.co
// @version      1.5.1
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/TG%20Imposter%20%28RegWek%29%20text%20mail.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/TG%20Imposter%20%28RegWek%29%20text%20mail.user.js
// @author       Yato + твой личный раб-ИИ
// @description  Заливает TG из email URL или из доки ::Language по языкам, с кнопками, списками и безопасными fallback.
// ==/UserScript==

(function () {
    'use strict';

    const PAGE_SUBHEADING_SELECTOR = '.row.wrapper.border-bottom.white-bg.page-heading';
    const FORM_ID = 'yato_doc2tg_form';
    const TEXTAREA_ID = 'yato_doc2tg_input';
    const TEXT_MODE_ID = 'yato_doc2tg_text_mode';
    const EMAIL_URL_ID = 'yato_doc2tg_email_url';
    const EMOJI_BULLET = '🤩';
    const EMAIL_SOURCE_SELECTOR = 'textarea#html_email_{lang}';

    const SPINAMBA_TEXT_INDEX_MAP = {
        ru: '1', en: '2', de: '3', pl: '4', tr: '5', es: '7', pt: '8',
        fi: '9', no: '10', sv: '12'
    };

    const SPINADO_TEXT_INDEX_MAP = {
        ru: '1', en: '2', pl: '4', es: '7', pt: '8', kk: '17'
    };

    const EMOJI_LIST = [
        '🎉', '🏆', '🌟', '✨', '💸', '🤗', '🥳', '🎁', '😎', '🤩',
        '🎰', '💰', '💪', '🌆', '🔥', '💥', '👀', '📱', '⭐️', '🙀', '👉'
    ];

    const LANG_NORMALIZE = {
        ru: 'ru',
        rus: 'ru',
        'russian': 'ru',

        en: 'en',
        eng: 'en',
        'english': 'en',

        pl: 'pl',
        'polish': 'pl',

        de: 'de',
        ger: 'de',
        'german': 'de',

        tr: 'tr',
        'turkish': 'tr',

        es: 'es',
        spa: 'es',
        'spanish': 'es',

        pt: 'pt',
        br: 'pt',

        fr: 'fr',
        fi: 'fi',
        no: 'no',
        sv: 'sv',
        kk: 'kk',
        uz: 'uz',
        az: 'az',
        hi: 'hi',
        bn: 'bn',
        ja: 'ja'
    };

    function isArabicLang(value) {
        return /^(?:ar(?:[-_][a-z0-9]{2,8})*|ara|arabic|арабский|арабська|العربية|عربي|اللغة العربية)$/i.test(String(value || '').trim());
    }

    function normalizeSpecLang(value) {
        const raw = String(value || '').trim().toLowerCase();
        return isArabicLang(raw) ? 'ar' : (LANG_NORMALIZE[raw] || raw);
    }

    function setLanguageEditorData(editor, html, langCode) {
        if (!isArabicLang(langCode)) { editor.setData(html); return; }
        const applyDirection = () => {
            const editingSurface = editor.editable?.();
            editingSurface?.setAttribute('dir', 'rtl');
            editingSurface?.setStyle?.('text-align', 'right');
        };
        applyDirection();
        editor.setData(html, { callback: applyDirection });
    }

    function getAvailableLangCodesFromEditors() {
        if (typeof CKEDITOR === 'undefined' || !CKEDITOR?.instances) return [];

        const langs = Object.keys(CKEDITOR.instances)
        .map(id => {
            const m = id.match(/^text_([a-z]{2}|ar(?:[-_][a-z0-9]{2,8})+)$/i);
            return m ? m[1].toLowerCase() : null;
        })
        .filter(Boolean);

        // уникальные, сохраняем порядок
        return [...new Set(langs)];
    }


    function getCurrentBrandId() {
        const brandSelect = document.getElementById('brand_id');
        return brandSelect ? brandSelect.value : null;
    }

    function getCurrentBrandName() {
        const brandSelect = document.getElementById('brand_id');
        if (brandSelect && brandSelect.selectedIndex >= 0) {
            return brandSelect.options[brandSelect.selectedIndex].textContent.trim();
        }
        return getCurrentBrandId() || 'Unknown brand';
    }

    function escapeHtml(text) {
        return String(text || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function extractListItemText(line) {
        const match = String(line || '').match(/^\s*(?:[-–—*•]|(?:\p{Nd}+|[a-zа-я\p{Script=Arabic}])[\.)\u066b\u06d4])\s+(.+)$/iu);
        return match ? match[1].trim() : null;
    }

    function isListOpenLine(line) {
        return /^\s*\{list\}\s*$/i.test(String(line || ''));
    }

    function isListCloseLine(line) {
        return /^\s*\{\/list\}\s*$/i.test(String(line || ''));
    }

    function buildHtmlFromTextBlock(rawText) {
        const lines = String(rawText || '')
            .replace(/\r\n/g, '\n')
            .split('\n');

        const blocks = [];
        let paragraphLines = [];
        let listItems = [];
        let inTaggedList = false;

        function flushParagraph() {
            if (!paragraphLines.length) return;

            const text = paragraphLines
                .join('\n')
                .trim()
                .replace(/\n/g, '<br />');

            if (text) blocks.push(`<p>${text}</p>`);
            paragraphLines = [];
        }

        function flushList() {
            if (!listItems.length) return;

            const listHtml = listItems
                .map(item => `${EMOJI_BULLET} ${item}`)
                .join('<br>');

            blocks.push(`<p><strong>${listHtml}</strong></p>`);
            listItems = [];
        }

        lines.forEach((rawLine) => {
            const line = String(rawLine || '').replace(/\s+$/g, '');
            const trimmed = line.trim();

            if (isListOpenLine(line)) {
                flushParagraph();
                flushList();
                inTaggedList = true;
                return;
            }

            if (isListCloseLine(line)) {
                flushParagraph();
                flushList();
                inTaggedList = false;
                return;
            }

            if (!trimmed) {
                if (!inTaggedList) {
                    flushParagraph();
                    flushList();
                }
                return;
            }

            if (inTaggedList) {
                // Внутри {list}...{/list} каждая строка — пункт списка.
                // Если там уже стоит "-", "•", "1." и прочее, аккуратно снимаем маркер.
                listItems.push(extractListItemText(line) || trimmed);
                return;
            }

            const itemText = extractListItemText(line);

            if (itemText) {
                flushParagraph();
                listItems.push(itemText);
                return;
            }

            flushList();
            paragraphLines.push(line);
        });

        flushParagraph();
        flushList();

        return blocks.join('');
    }

    function buildTelegramTextFromTextBlock(rawText) {
        const lines = String(rawText || '')
            .replace(/\r\n/g, '\n')
            .split('\n');

        const blocks = [];
        let paragraphLines = [];
        let listItems = [];
        let inTaggedList = false;

        function flushParagraph() {
            if (!paragraphLines.length) return;

            const text = paragraphLines
                .join('\n')
                .trim();

            if (text) blocks.push(text);
            paragraphLines = [];
        }

        function flushList() {
            if (!listItems.length) return;

            const listText = listItems
                .map(item => `${EMOJI_BULLET} ${item}`)
                .join('\n');

            blocks.push(`**${listText}**`);
            listItems = [];
        }

        lines.forEach((rawLine) => {
            const line = String(rawLine || '').replace(/\s+$/g, '');
            const trimmed = line.trim();

            if (isListOpenLine(line)) {
                flushParagraph();
                flushList();
                inTaggedList = true;
                return;
            }

            if (isListCloseLine(line)) {
                flushParagraph();
                flushList();
                inTaggedList = false;
                return;
            }

            if (!trimmed) {
                if (!inTaggedList) {
                    flushParagraph();
                    flushList();
                }
                return;
            }

            if (inTaggedList) {
                listItems.push(extractListItemText(line) || trimmed);
                return;
            }

            const itemText = extractListItemText(line);

            if (itemText) {
                flushParagraph();
                listItems.push(itemText);
                return;
            }

            flushList();
            paragraphLines.push(line);
        });

        flushParagraph();
        flushList();

        return blocks.join('\n\n');
    }

    function buildCkEditorHtmlFromFields(fields) {
        const emoji = EMOJI_LIST[Math.floor(Math.random() * EMOJI_LIST.length)] || '💸';

        const rawHeader = fields.header1 || fields.header || fields.subject || '';
        const header = applyCurrencyMagicHtml(applyUsernameMagic(rawHeader)).trim();

        const texts = Object.keys(fields)
        .filter(k => /^text\d*$/i.test(k))
        .sort((a, b) => (parseInt(a.replace(/\D/g, ''), 10) || 0) - (parseInt(b.replace(/\D/g, ''), 10) || 0))
        .map(k => applyCurrencyMagicHtml(applyUsernameMagic(fields[k] || '')).trim())
        .filter(Boolean);

        let html = '';

        if (header) {
            html += `<p><strong>${emoji} ${header} ${emoji}</strong></p>`;
        }

        texts.forEach((block) => {
            const raw = String(block || '').trim();
            if (!raw) return;

            html += buildHtmlFromTextBlock(raw);
        });

        return html || '<p></p>';
    }

    // ---------- ПАРСЕР ДОКИ ----------

    /**
   * Принимает сырой текст доки.
   * Возвращает объект: { ru: {subject, preheader, header1, text1, text2, button_name1, ...}, en: {...}, ... }
   */
    function parseDocTemplate(rawText) {
        const result = {};
        const lines = String(rawText || '').split(/\r?\n/);

        let currentLang = null;
        let currentBlock = null;
        let lastKey = null;

        function commitBlock() {
            if (currentLang && currentBlock) {
                if (!result[currentLang]) result[currentLang] = {};
                Object.assign(result[currentLang], { ...currentBlock });
            }
        }

        for (let rawLine of lines) {
            const line = rawLine.replace(/\s+$/g, ''); // обрезаем хвост, но не трогаем начало

            if (!line.trim()) {
                // пустая строка, продолжаем, но для мультилайнов ниже
                if (currentBlock && lastKey) {
                    currentBlock[lastKey] += '\n';
                }
                continue;
            }

            // разделитель блоков "=======" можно просто игнорить
            if (/^[=\-_/]{5,}$/.test(line.trim())) {
                commitBlock();
                currentBlock = null;
                currentLang = null;
                lastKey = null;
                continue;
            }

            // В тексте из Word/Google Docs перед "::" могут оставаться
            // обычные, неразрывные или нулевой ширины пробелы.
            // Они не должны превращать служебный тег в продолжение предыдущего поля.
            const tagPrefix = '^[\\s\\u200B\\uFEFF]*';
            const langMatch = line.match(new RegExp(`${tagPrefix}::Language:\\s*(.+)$`, 'i'));
            if (langMatch) {
                commitBlock();

                const rawLang = langMatch[1].trim().toLowerCase();
                const normalized = normalizeSpecLang(rawLang);

                currentLang = normalized;
                currentBlock = {};      // <-- ВОТ ЭТО ОБЯЗАТЕЛЬНО
                lastKey = null;
                continue;
            }

            const keyMatch = line.match(new RegExp(`${tagPrefix}::([a-zA-Z0-9_]+):\\s*(.*)$`));
            if (keyMatch) {
                const key = keyMatch[1].toLowerCase();       // например subject, header1, text1
                const value = keyMatch[2].trim();

                if (!currentBlock) currentBlock = {};
                if (currentBlock[key]) {
                    currentBlock[key] += '\n' + value;
                } else {
                    currentBlock[key] = value;
                }
                lastKey = key;
                continue;
            }

            // мультилайн продолжение предыдущего ключа
            if (currentBlock && lastKey) {
                currentBlock[lastKey] += '\n' + line;
            }
        }

        commitBlock();
        console.log('[DOC2TG] Parsed doc:', result);
        return result;
    }

    function getFieldsForLang(parsed, langCode) {
        if (parsed[normalizeSpecLang(langCode)]) return parsed[normalizeSpecLang(langCode)];

        const fallbackLangs = ['kk', 'uz', 'az'].includes(langCode)
            ? ['ru', 'en']
            : ['en'];

        for (const donorLang of fallbackLangs) {
            if (parsed[donorLang]) return parsed[donorLang];
        }

        return null;
    }

    // ---------- ГЕНЕРАЦИЯ ТЕКСТА ДЛЯ ТГ ----------
    // магия юзер-плейсхолдера: {username}, мы -> [USER:%user_name%, м| М]ы
    function applyUsernameMagic(text) {
        if (!text) return text;

        // 1) {username}, Слово → [USER:%user_name%, x| X]лово
        text = text.replace(/{username}\s*,\s*([^\s<]+)/gi, (match, word) => {
            const first = word.charAt(0);
            const rest = word.slice(1);
            if (/\p{Script=Arabic}/u.test(first)) return match;
            const lower = first.toLocaleLowerCase();
            const upper = first.toLocaleUpperCase();
            return `[USER:%user_name%, ${lower}| ${upper}]` + rest;
        });

        // 2) Любой оставшийся {username} → [USER:%user_name%,|]
        // (сохраняем знаки препинания после username)
        text = text.replace(/{username}([!?.,:;])?/gi, (match, punct = '') => {
            return `[USER:%user_name%,|]${punct}`;
        });

        return text;
    }


    // Конвертация валютного JSON вида {% "EUR": "15 €", ... %} → [CURRENCY_HTML:EUR,15 €|USD,15 $|...]
    // HTML: валюту делаем жирной через <strong>
    function applyCurrencyMagicHtml(text) {
        if (!text) return text;

        return text.replace(/{%\s*([^%]+)\s*%}/g, (match, inner) => {
            try {
                const jsonText = '{' + inner.replace(/'/g, '"') + '}';
                const obj = JSON.parse(jsonText);

                const parts = Object.entries(obj).map(([code, value]) => `${code},${value}`);
                const macro = `[CURRENCY_HTML:${parts.join('|')}]`;

                return `<strong>${macro}</strong>`;
            } catch (e) {
                console.warn('[DOC2TG] Currency block parse error:', e);
                return match;
            }
        });
    }

    // TG: валюту делаем жирной через ** **
    function applyCurrencyMagicTg(text) {
        if (!text) return text;

        return text.replace(/{%\s*([^%]+)\s*%}/g, (match, inner) => {
            try {
                const jsonText = '{' + inner.replace(/'/g, '"') + '}';
                const obj = JSON.parse(jsonText);

                const parts = Object.entries(obj).map(([code, value]) => `${code},${value}`);
                const macro = `[CURRENCY_HTML:${parts.join('|')}]`;

                return `**${macro}**`;
            } catch (e) {
                console.warn('[DOC2TG] Currency block parse error:', e);
                return match;
            }
        });
    }


    function buildTelegramBodyFromFields(fields, langCode) {
        const emoji = EMOJI_LIST[Math.floor(Math.random() * EMOJI_LIST.length)] || '🎉';

        const rawSubject = fields.subject || fields['::subject'] || '';
        const rawHeader  = fields.header1 || fields.header || rawSubject || '';

        const header = applyCurrencyMagicTg(applyUsernameMagic(rawHeader)).trim();

        const textPieces = Object.keys(fields)
        .filter(k => /^text\d*$/i.test(k))
        .sort((a,b) => (parseInt(a.replace(/\D/g,''))||0) - (parseInt(b.replace(/\D/g,''))||0))
        .map(k => {
            const raw = applyCurrencyMagicTg(applyUsernameMagic(fields[k] || '')).trim();
            return raw ? buildTelegramTextFromTextBlock(raw) : '';
        })
        .filter(Boolean);

        // ВАЖНО: для Telegram абзацы делаем пустой строкой
        const TG_GAP = '\n\n';

        let out = '';
        if (header) out += `${emoji} ${header} ${emoji}`;
        if (textPieces.length) out += (out ? TG_GAP : '') + textPieces.join(TG_GAP);

        // Остальные плейсхолдеры
        out = out
            .replace(/USERNAME_RU:%name_ru%/g, 'USER:%user_name%')
            .replace(/USERNAME_RU:/g, 'USER:')
            .replace(/%name_ru%/g, '%user_name%')
            .replace(/{username}/gi, '[USER:%user_name%,|]');

        return out;
    }

    // Берём кнопку из доки, приводим к верхнему регистру, добавляем смайлик
    function getButtonLabelFromFields(fields) {
        const keyOrder = ['button_name1', 'button_name2', 'button_name', 'button1', 'button'];

        for (const key of keyOrder) {
            if (fields[key]) {
                let label = fields[key].trim();
                if (!label) continue;

                // верхний регистр
                label = label.toUpperCase();

                // рандомный эмодзи
                const emoji = EMOJI_LIST[Math.floor(Math.random() * EMOJI_LIST.length)] || '🎉';

                return `${label} ${emoji}`;
            }
        }

        return '';
    }

    function findButtonInputForLang(langCode) {
        // 1) если есть явные поля с lang в name
        const directCandidates = [
            `input[name="btn_text[${langCode}]"]`,
            `input[name="btn_text_${langCode}"]`,
            `input[name="button_text[${langCode}]"]`,
            `input[name="button_text_${langCode}"]`,
            `input#btn_text_${langCode}`,
            `input#button_text_${langCode}`,
        ];

        for (const sel of directCandidates) {
            const el = document.querySelector(sel);
            if (el) return el;
        }

        // 2) иначе ищем по табу: берем editor -> ближайшая tab-pane -> внутри ищем input кнопки
        const editor = CKEDITOR.instances[`text_${langCode}`];
        if (editor?.container?.$) {
            const tabPane = editor.container.$.closest('.tab-pane') || editor.container.$.closest('[role="tabpanel"]');
            if (tabPane) {
                // популярные варианты
                const scoped = tabPane.querySelector(
                    'input[name^="buttons[text]"], input[name*="btn_text"], input[name*="button_text"]'
                );
                if (scoped) return scoped;
            }
        }

        // 3) самый последний fallback: один общий инпут (если реально так сделано)
        if (isArabicLang(langCode)) return null; // Never overwrite another language's button.
        return document.querySelector('input[name^="buttons[text]"]') || null;
    }

    function setTelegramButtonField(langCode, label) {
        if (!label) return;

        const input = findButtonInputForLang(langCode);
        if (input) {
            if (isArabicLang(langCode)) {
                input.setAttribute('dir', 'rtl');
                input.style.textAlign = 'right';
            }
            input.value = label;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            console.log(`[DOC2TG] Button set for ${langCode}: ${label}`);
            return;
        }

        console.warn(`[DOC2TG] Button input not found for ${langCode} (label: ${label})`);
    }

    function setFormStatus(type, text) {
        const root = document.getElementById(FORM_ID);
        if (!root) return;

        root.setAttribute('data-status', type || 'idle');

        const el = root.querySelector('.yato-doc2tg-status-text');
        if (el) el.textContent = text || '';
    }

    function appendFormLog(line) {
        const root = document.getElementById(FORM_ID);
        if (!root) return;

        const box = root.querySelector('.yato-doc2tg-log');
        if (!box) return;

        const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        box.value += `[${t}] ${line}\n`;
        box.scrollTop = box.scrollHeight;
    }

    function getEmailSourceTextarea(sourcePageDOM, langCode) {
        const brandId = getCurrentBrandId();
        const indexMap = brandId === '23' ? SPINAMBA_TEXT_INDEX_MAP
            : brandId === '90' ? SPINADO_TEXT_INDEX_MAP : null;

        if (indexMap?.[langCode]) {
            const indexed = sourcePageDOM.querySelector(`textarea[name="text[${indexMap[langCode]}]"]`);
            if (indexed) return indexed;
        }
        const direct = sourcePageDOM.querySelector(EMAIL_SOURCE_SELECTOR.replace('{lang}', langCode));
        if (direct || !isArabicLang(langCode)) return direct;
        // Do not guess the Arabic numeric CRM language id; use a declared language/field.
        return Array.from(sourcePageDOM.querySelectorAll('textarea')).find(field => {
            const code = field.getAttribute('datalang') || field.getAttribute('data-lang') ||
                field.id.match(/^html_email_(.+)$/i)?.[1];
            return isArabicLang(code);
        }) || null;
    }

    function getEmailSourceForLang(sourcePageDOM, langCode) {
        const direct = getEmailSourceTextarea(sourcePageDOM, langCode);
        if (direct?.value?.trim()) return { html: direct.value, source: langCode };

        const fallbackLangs = ['kk', 'uz', 'az'].includes(langCode) ? ['ru', 'en'] : ['en'];
        for (const donorLang of fallbackLangs) {
            const donor = getEmailSourceTextarea(sourcePageDOM, donorLang);
            if (donor?.value?.trim()) return { html: donor.value, source: donorLang };
        }
        return null;
    }

    function applyTelegramButtonFromEmailDoc(doc, langCode) {
        const button = Array.from(doc.querySelectorAll('a')).find(anchor => {
            const text = anchor.textContent.trim().toLowerCase();
            return ['забрать', 'получить', 'активировать', 'claim', 'play', 'احصل عليها', 'احصل عليه', 'احصل على المكافأة', 'احصل على العرض', 'استلم', 'فعّل', 'فعل', 'تفعيل', 'العب', 'العب الآن', 'ابدأ الآن', 'شارك الآن'].includes(text);
        });
        if (!button) return;
        const emoji = EMOJI_LIST[Math.floor(Math.random() * EMOJI_LIST.length)] || '🎉';
        setTelegramButtonField(langCode, `${button.textContent.trim().toUpperCase()} ${emoji}`);
    }

    function processEmailNode(node) {
        if (!node) return '';
        if (node.nodeType === Node.TEXT_NODE) {
            return node.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return '';

        let content = '';
        for (const child of node.childNodes) content += processEmailNode(child);
        content = content.trim();

        switch (node.tagName.toLowerCase()) {
            case 'br': return '<br>';
            case 'strong':
            case 'b': return content ? `<strong>${content}</strong>` : '';
            case 'em':
            case 'i': return content ? `<em>${content}</em>` : '';
            case 'a': {
                const href = node.getAttribute('href');
                if (!href || !content) return content;
                const safeHref = href.trim().replace(/\(/g, '%28').replace(/\)/g, '%29');
                return `<a href="${safeHref}">${content}</a>`;
            }
            case 'head':
            case 'style':
            case 'script':
            case 'meta':
            case 'title':
            case 'link': return '';
            default: return content;
        }
    }

    function formatEmailHtml(htmlString, targetLang, sourceLang, sourcePageDOM) {
        const doc = new DOMParser().parseFromString(htmlString, 'text/html');
        applyTelegramButtonFromEmailDoc(doc, targetLang);

        let header = null;
        const bodyHtml = [];
        const listItems = [];
        const brandId = getCurrentBrandId();
        let subjectText = '';

        if (brandId === '23' || brandId === '90') {
            const subjectInput = sourcePageDOM.querySelector(`input#subject_${sourceLang}`) ||
                sourcePageDOM.querySelector('input#subject');
            subjectText = String(subjectInput?.getAttribute('value') || '')
                .replace(/[\u{1F300}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F100}-\u{1F1FF}]/gu, '')
                .trim();
        }

        const headerCandidate = doc.body.querySelector('div[style*="font-size:24px"]') ||
            doc.body.querySelector('p[style*="font-size:24px"]');
        if (headerCandidate) header = processEmailNode(headerCandidate).trim() || null;

        doc.body.querySelectorAll('p, ul').forEach(element => {
            if (element.tagName.toLowerCase() === 'p') {
                const text = processEmailNode(element).trim();
                if (!text) return;
                if (!header && (!element.querySelector('a') || element.classList.contains('tc'))) header = text;
                else if (!element.querySelector('a')) bodyHtml.push(`<p>${text}</p>`);
                return;
            }
            element.querySelectorAll('li').forEach(li => {
                const text = processEmailNode(li).trim();
                if (text) listItems.push(`${EMOJI_BULLET} ${text}`);
            });
        });

        if (!header && subjectText) header = subjectText;
        const emoji = EMOJI_LIST[Math.floor(Math.random() * EMOJI_LIST.length)] || '🎉';
        let result = header
            ? /<strong>.*<\/strong>/.test(header)
                ? `<p>${emoji} ${header} ${emoji}</p>`
                : `<p><strong>${emoji} ${header} ${emoji}</strong></p>`
            : '';
        if (bodyHtml.length) result += bodyHtml.slice(0, -1).join('');
        if (listItems.length) result += `<p><strong>${listItems.join('<br>')}</strong></p>`;
        if (bodyHtml.length) result += bodyHtml[bodyHtml.length - 1];

        return result
            .replace(/USERNAME_RU:%name_ru%/g, 'USER:%user_name%')
            .replace(/USERNAME_RU:/g, 'USER:')
            .replace(/%name_ru%/g, '%user_name%')
            .replace(/{username}/gi, '[USER:%user_name%,|]')
            .replace(/ +\n/g, '\n')
            .replace(/(\*)[ \t]+\*/g, '$1*')
            .replace(/(_)[ \t]+_/g, '$1_');
    }

    async function fillFromEmailUrl(sourceUrl) {
        const url = new URL(sourceUrl, location.href);
        if (url.origin !== location.origin) throw new Error('Можно загружать только URL из thiscrm.co.');

        const htmlText = await new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url: url.href,
                onload(response) {
                    if (response.status >= 200 && response.status < 300) resolve(response.responseText);
                    else reject(new Error(`Ошибка загрузки email-шаблона: HTTP ${response.status}`));
                },
                onerror() { reject(new Error('Ошибка сети при загрузке email-шаблона.')); },
                ontimeout() { reject(new Error('Таймаут при загрузке email-шаблона.')); }
            });
        });

        const sourcePageDOM = new DOMParser().parseFromString(htmlText, 'text/html');
        const langs = getAvailableLangCodesFromEditors();
        let updated = 0;
        const skipped = [];

        for (const langCode of langs) {
            const editor = CKEDITOR.instances[`text_${langCode}`];
            const source = getEmailSourceForLang(sourcePageDOM, langCode);
            if (!editor || !source) {
                skipped.push(langCode);
                appendFormLog(`${langCode.toUpperCase()}: пропуск — нет исходника или фоллбека.`);
                continue;
            }

            const html = formatEmailHtml(source.html, langCode, source.source, sourcePageDOM);
            if (!html.trim()) {
                skipped.push(langCode);
                appendFormLog(`${langCode.toUpperCase()}: пропуск — после обработки текст пуст.`);
                continue;
            }

            setLanguageEditorData(editor, html, langCode);
            updated++;
            appendFormLog(`${langCode.toUpperCase()}: залит${source.source !== langCode ? `, фоллбек из ${source.source.toUpperCase()}` : ''}.`);
        }

        if (!updated) throw new Error('Не найдено ни одного подходящего текста для заливки.');
        return { updated, skipped };
    }

    // ---------- UI ----------

    function createForm() {
        const targetContainer = document.querySelector(PAGE_SUBHEADING_SELECTOR);
        const siteForm = document.getElementById('site_form');
        const contentPanel = siteForm?.closest('.panel-body.ibox-content') || siteForm?.parentElement;
        if (!targetContainer && !contentPanel) {
            console.error('[DOC2TG] Не найден контейнер CRM для панели.');
            return null;
        }

        const currentBrandName = getCurrentBrandName();
        const nativeToolbar = document.getElementById('telegramForm');

        GM_addStyle(`
    .yato-doc2tg-container{ width:100%; margin: 12px 0 8px; }

    #${FORM_ID}{
      width: 100%;
      max-width: 980px;
      margin: 0 auto;
      padding: 12px;
      border-radius: 14px;

      background: rgba(255,255,255,.88);
      border: 1px solid rgba(0,0,0,.10);
      box-shadow: 0 10px 28px rgba(0,0,0,.10);

      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);

      display: grid;
      grid-template-columns: 1fr;
      gap: 10px;
    }

    /* Top bar */
    #${FORM_ID} .yato-doc2tg-top{
      display:flex;
      align-items:center;
      justify-content:space-between;
      gap:12px;
      flex-wrap: wrap;
    }

    #${FORM_ID} .yato-doc2tg-title{
      display:flex;
      align-items:center;
      gap:10px;
      min-width: 240px;
    }

    #${FORM_ID} .yato-doc2tg-badge{
      font-size: 11px;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid rgba(0,0,0,.12);
      background: rgba(0,0,0,.04);
    }

    #${FORM_ID} .yato-doc2tg-title strong{
      font-size: 13px;
      letter-spacing: .2px;
    }

    #${FORM_ID} .yato-doc2tg-actions{
      display:flex;
      gap:8px;
      flex-wrap: wrap;
    }

    #${FORM_ID} .yato-doc2tg-email-row{
      display:grid;
      grid-template-columns: minmax(220px, 1fr) auto;
      gap:8px;
    }

    #${EMAIL_URL_ID}{
      width:100%;
      box-sizing:border-box;
      padding:9px 12px;
      border-radius:10px;
      border:1px solid rgba(0,0,0,.14);
      background:rgba(255,255,255,.96);
    }

    #${TEXT_MODE_ID}[hidden]{ display:none; }
    #${TEXT_MODE_ID}{ display:grid; gap:8px; }

    /* Buttons */
    #${FORM_ID} button,
    #${FORM_ID} .yato-btn{
      appearance:none;
      border: 0;
      border-radius: 10px;
      padding: 9px 12px;
      cursor:pointer;
      user-select:none;

      font-size: 12.5px;
      font-weight: 800;
      letter-spacing:.2px;

      transition: transform .08s ease, filter .12s ease, box-shadow .15s ease, background .15s ease;
    }

    #${FORM_ID} .yato-btn-primary{
      background: linear-gradient(180deg, #4a90e2, #2f76c9);
      color:#fff;
      box-shadow: 0 10px 18px rgba(47,118,201,.22);
    }
    #${FORM_ID} .yato-btn-primary:hover{ filter: brightness(1.03); box-shadow: 0 14px 26px rgba(47,118,201,.26); }
    #${FORM_ID} .yato-btn-primary:active{ transform: translateY(1px); }

    #${FORM_ID} .yato-btn-ghost{
      background: rgba(0,0,0,.04);
      border: 1px solid rgba(0,0,0,.10);
      color: rgba(0,0,0,.78);
      box-shadow: none;
    }
    #${FORM_ID} .yato-btn-ghost:hover{ filter: brightness(1.02); }
    #${FORM_ID} .yato-btn-ghost:active{ transform: translateY(1px); }

    #${TEXTAREA_ID}{
      width:100%;
      min-height: 180px;
      padding: 10px 12px;

      border-radius: 12px;
      border: 1px solid rgba(0,0,0,.14);
      background: rgba(255,255,255,.96);

      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
      font-size: 12.5px;
      line-height: 1.35;
      color: rgba(0,0,0,.86);

      resize: vertical;
      box-sizing: border-box;

      transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
    }
    #${TEXTAREA_ID}:focus{
      outline:none;
      border-color: rgba(74,144,226,.55);
      box-shadow: 0 0 0 4px rgba(74,144,226,.16);
      background:#fff;
    }

    /* Status row */
    #${FORM_ID} .yato-doc2tg-status{
      display:flex;
      align-items:center;
      justify-content:space-between;
      gap:10px;
      padding: 10px 12px;
      border-radius: 12px;
      border: 1px solid rgba(0,0,0,.08);
      background: rgba(0,0,0,.03);
    }

    #${FORM_ID} .yato-doc2tg-status-left{
      display:flex;
      align-items:center;
      gap:10px;
      min-width: 220px;
    }

    #${FORM_ID} .yato-doc2tg-dot{
      width: 10px;
      height: 10px;
      border-radius: 999px;
      background: rgba(0,0,0,.35);
      box-shadow: 0 0 0 4px rgba(0,0,0,.06);
    }

    #${FORM_ID} .yato-doc2tg-status-text{
      font-size: 12px;
      color: rgba(0,0,0,.72);
      line-height: 1.2;
    }

    #${FORM_ID}[data-status="ok"] .yato-doc2tg-dot{ background: rgba(46,204,113,.95); box-shadow: 0 0 0 4px rgba(46,204,113,.16); }
    #${FORM_ID}[data-status="warn"] .yato-doc2tg-dot{ background: rgba(241,196,15,.95); box-shadow: 0 0 0 4px rgba(241,196,15,.18); }
    #${FORM_ID}[data-status="err"] .yato-doc2tg-dot{ background: rgba(231,76,60,.95); box-shadow: 0 0 0 4px rgba(231,76,60,.18); }

    /* Log */
    #${FORM_ID} details{
      border-radius: 12px;
      border: 1px solid rgba(0,0,0,.08);
      background: rgba(0,0,0,.02);
      padding: 8px 10px;
    }
    #${FORM_ID} summary{
      cursor:pointer;
      font-size: 12px;
      font-weight: 800;
      color: rgba(0,0,0,.72);
      user-select:none;
    }
    #${FORM_ID} .yato-doc2tg-log{
      width:100%;
      min-height: 90px;
      margin-top: 8px;

      border-radius: 10px;
      border: 1px solid rgba(0,0,0,.10);
      background: rgba(255,255,255,.85);

      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
      font-size: 12px;
      line-height: 1.35;
      color: rgba(0,0,0,.80);

      padding: 8px 10px;
      resize: vertical;
      box-sizing:border-box;
    }

    /* Integrate with page heading */
    ${PAGE_SUBHEADING_SELECTOR}{ padding-bottom:0 !important; border-bottom:none !important; }
    ${PAGE_SUBHEADING_SELECTOR} h2{ margin-bottom:6px !important; }

    @media (prefers-color-scheme: dark){
      #${FORM_ID}{
        background: rgba(22,22,22,.72);
        border: 1px solid rgba(255,255,255,.10);
        box-shadow: 0 12px 34px rgba(0,0,0,.40);
      }
      #${FORM_ID} .yato-doc2tg-badge{
        border: 1px solid rgba(255,255,255,.14);
        background: rgba(255,255,255,.06);
        color: rgba(255,255,255,.86);
      }
      #${FORM_ID} .yato-btn-ghost{
        background: rgba(255,255,255,.06);
        border: 1px solid rgba(255,255,255,.10);
        color: rgba(255,255,255,.84);
      }
      #${TEXTAREA_ID}{
        background: rgba(20,20,20,.7);
        border: 1px solid rgba(255,255,255,.14);
        color: rgba(255,255,255,.88);
      }
      #${EMAIL_URL_ID}{
        background: rgba(20,20,20,.7);
        border: 1px solid rgba(255,255,255,.14);
        color: rgba(255,255,255,.88);
      }
      #${TEXTAREA_ID}:focus{
        border-color: rgba(74,144,226,.65);
        box-shadow: 0 0 0 4px rgba(74,144,226,.22);
        background: rgba(12,12,12,.85);
      }
      #${FORM_ID} .yato-doc2tg-status{
        border: 1px solid rgba(255,255,255,.10);
        background: rgba(255,255,255,.05);
      }
      #${FORM_ID} .yato-doc2tg-status-text,
      #${FORM_ID} summary{ color: rgba(255,255,255,.72); }
      #${FORM_ID} details{
        border: 1px solid rgba(255,255,255,.10);
        background: rgba(255,255,255,.04);
      }
      #${FORM_ID} .yato-doc2tg-log{
        background: rgba(15,15,15,.55);
        border: 1px solid rgba(255,255,255,.12);
        color: rgba(255,255,255,.86);
      }
    }

    @media (max-width: 680px){
      #${FORM_ID} .yato-doc2tg-email-row{ grid-template-columns:1fr; }
    }

    #${FORM_ID}[hidden], .yato-doc2tg-container[hidden]{ display:none !important; }

    /* CRM остаётся светлой независимо от системной темы. */
    #${FORM_ID}, #${FORM_ID}.yato-doc2tg-native{
      max-width:800px;
      padding:15px;
      border:1px solid #e0e0e0;
      border-radius:8px;
      background:#fff;
      box-shadow:0 4px 12px rgba(0,0,0,.08);
      color:#333;
      backdrop-filter:none;
      -webkit-backdrop-filter:none;
    }
    #${FORM_ID}.yato-doc2tg-native{ margin:10px auto 20px; }
    #${FORM_ID} .yato-btn-ghost{
      background:#fff;
      border:1px solid #d2d6de;
      color:#444;
    }
    #${TEXTAREA_ID}, #${TEXTAREA_ID}:focus, #${EMAIL_URL_ID}, #${FORM_ID} .yato-doc2tg-log{
      background:#fff;
      border-color:#d2d6de;
      color:#333;
    }
    #${FORM_ID} .yato-doc2tg-status, #${FORM_ID} details{
      background:#f8f8f8;
      border-color:#e5e5e5;
    }
    #${FORM_ID} .yato-doc2tg-status-text, #${FORM_ID} summary{ color:#666; }
    #telegramForm:has(.yato-doc2tg-native-toggle){ max-width:980px; }
    #telegramForm .yato-doc2tg-native-toggle{
      background:#fff;
      color:#555;
      border:1px solid #d2d6de;
      box-shadow:none;
    }
    #telegramForm .yato-doc2tg-native-toggle:hover{
      background:#f5f5f5;
      color:#333;
      border-color:#b8c0c8;
      box-shadow:none;
    }
    .yato-doc2tg-native-bar{
      display:flex;
      flex-wrap:wrap;
      align-items:center;
      gap:12px;
      max-width:980px;
      margin:25px auto 10px;
      padding:15px 20px;
      background:#fff;
      border:1px solid #e0e0e0;
      border-radius:8px;
      box-shadow:0 4px 12px rgba(0,0,0,.08);
    }
    .yato-doc2tg-native-bar label{
      margin:0;
      font-weight:600;
      color:#333;
      white-space:nowrap;
    }
    .yato-doc2tg-native-bar #${EMAIL_URL_ID}{
      flex:1 1 260px;
      min-width:220px;
      padding:10px 12px;
      border:1px solid #ced4da;
      border-radius:5px;
    }
    .yato-doc2tg-native-bar button{
      padding:10px 16px;
      border-radius:5px;
      font-size:13px;
      font-weight:600;
      cursor:pointer;
    }
    .yato-doc2tg-native-bar .yato-btn-primary{
      border:1px solid #2f76c9;
      background:#337ab7;
      color:#fff;
    }
    .yato-doc2tg-native-bar .yato-doc2tg-native-toggle{
      border:1px solid #d2d6de;
      background:#fff;
      color:#444;
    }
  `);

        const wrapper = document.createElement('div');
        wrapper.className = 'yato-doc2tg-container';

        const form = document.createElement('form');
        form.id = FORM_ID;
        form.setAttribute('data-status', 'idle');

        const top = document.createElement('div');
        top.className = 'yato-doc2tg-top';

        const title = document.createElement('div');
        title.className = 'yato-doc2tg-title';
        title.innerHTML = `<strong>EMAIL / DOC → TG</strong> <span class="yato-doc2tg-badge">${currentBrandName}</span>`;

        const actions = document.createElement('div');
        actions.className = 'yato-doc2tg-actions';

        const runBtn = document.createElement('button');
        runBtn.type = 'submit';
        runBtn.className = 'yato-btn yato-btn-primary';
        runBtn.textContent = 'Залить текст в TG';

        const textModeToggle = document.createElement('button');
        textModeToggle.type = 'button';
        textModeToggle.className = 'yato-btn yato-btn-ghost';
        textModeToggle.textContent = 'Заливка из текста';

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'yato-btn yato-btn-ghost';
        clearBtn.textContent = 'Очистить';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'yato-btn yato-btn-ghost';
        copyBtn.textContent = 'Copy TG (EN)';

        actions.appendChild(textModeToggle);

        top.appendChild(title);
        top.appendChild(actions);

        const emailRow = document.createElement('div');
        emailRow.className = 'yato-doc2tg-email-row';

        const emailUrlInput = document.createElement('input');
        emailUrlInput.id = EMAIL_URL_ID;
        emailUrlInput.type = 'url';
        emailUrlInput.placeholder = 'URL email-шаблона для копирования';

        const emailRunBtn = document.createElement('button');
        emailRunBtn.type = 'button';
        emailRunBtn.className = 'yato-btn yato-btn-primary';
        emailRunBtn.textContent = 'Залить из email URL';

        emailRow.appendChild(emailUrlInput);
        emailRow.appendChild(emailRunBtn);

        const textarea = document.createElement('textarea');
        textarea.id = TEXTAREA_ID;
        textarea.placeholder =
            'Вставь сюда текст доки вида:\n::Language: ru\n::Subject: ...\n::header1: ...\n::text1: ...\n::button_name1: ...\n\n::Language: en\n...';

        const textMode = document.createElement('div');
        textMode.id = TEXT_MODE_ID;
        textMode.hidden = true;

        const textActions = document.createElement('div');
        textActions.className = 'yato-doc2tg-actions';
        textActions.appendChild(runBtn);
        textActions.appendChild(copyBtn);
        textActions.appendChild(clearBtn);
        textMode.appendChild(textarea);
        textMode.appendChild(textActions);

        const status = document.createElement('div');
        status.className = 'yato-doc2tg-status';
        status.innerHTML = `
    <div class="yato-doc2tg-status-left">
      <span class="yato-doc2tg-dot"></span>
      <div class="yato-doc2tg-status-text">Готов. Вставь URL email-шаблона.</div>
    </div>
    <small style="font-size:12px;opacity:.72">Email URL или ручная заливка ::Language + кнопки</small>
  `;

        const details = document.createElement('details');
        details.innerHTML = `
    <summary>Лог</summary>
    <textarea class="yato-doc2tg-log" readonly></textarea>
  `;

        if (nativeToolbar) {
            textModeToggle.className = 'form-button yato-doc2tg-native-toggle';
            textModeToggle.textContent = 'Заливка из текста';
            nativeToolbar.appendChild(textModeToggle);

            textMode.hidden = false;
            form.classList.add('yato-doc2tg-native');
            form.hidden = true;
            form.appendChild(textMode);
            form.appendChild(status);
            form.appendChild(details);
            wrapper.appendChild(form);
            nativeToolbar.insertAdjacentElement('afterend', wrapper);
        } else if (contentPanel && siteForm) {
            const integratedToolbar = document.createElement('div');
            integratedToolbar.id = 'yato_doc2tg_toolbar';
            integratedToolbar.className = 'yato-doc2tg-native-bar';

            const emailLabel = document.createElement('label');
            emailLabel.htmlFor = EMAIL_URL_ID;
            emailLabel.textContent = 'URL email-шаблона:';

            textModeToggle.className = 'yato-doc2tg-native-toggle';
            integratedToolbar.appendChild(emailLabel);
            integratedToolbar.appendChild(emailUrlInput);
            integratedToolbar.appendChild(emailRunBtn);
            integratedToolbar.appendChild(textModeToggle);

            textMode.hidden = false;
            form.classList.add('yato-doc2tg-native');
            form.hidden = true;
            form.appendChild(textMode);
            form.appendChild(status);
            form.appendChild(details);
            wrapper.appendChild(form);

            contentPanel.insertBefore(integratedToolbar, siteForm);
            contentPanel.insertBefore(wrapper, siteForm);
        } else {
            form.appendChild(top);
            form.appendChild(emailRow);
            form.appendChild(textMode);
            form.appendChild(status);
            form.appendChild(details);
            wrapper.appendChild(form);

            const h2 = targetContainer.querySelector('h2');
            if (h2) h2.parentNode.insertBefore(wrapper, h2.nextSibling);
            else targetContainer.appendChild(wrapper);
        }

        // Actions behaviour (UI only)
        textModeToggle.addEventListener('click', () => {
            if (nativeToolbar || (contentPanel && siteForm)) {
                form.hidden = !form.hidden;
                textModeToggle.textContent = form.hidden ? 'Заливка из текста' : 'Скрыть заливку из текста';
                setFormStatus('idle', form.hidden ? 'Готов.' : 'Вставь текст доки и нажми «Залить текст в TG».');
                return;
            }
            textMode.hidden = !textMode.hidden;
            textModeToggle.textContent = textMode.hidden ? 'Заливка из текста' : 'Скрыть заливку из текста';
        });

        emailRunBtn.addEventListener('click', async () => {
            const sourceUrl = emailUrlInput.value.trim();
            if (!sourceUrl) {
                setFormStatus('warn', 'Вставь URL email-шаблона.');
                return;
            }
            if (typeof CKEDITOR === 'undefined' || !CKEDITOR?.instances) {
                setFormStatus('err', 'CKEditor не найден.');
                return;
            }

            emailRunBtn.disabled = true;
            const originalText = emailRunBtn.textContent;
            emailRunBtn.textContent = 'Загружаю...';
            setFormStatus('warn', 'Загружаю email и заполняю языки...');
            appendFormLog(`Email URL: ${sourceUrl}`);
            try {
                const result = await fillFromEmailUrl(sourceUrl);
                const suffix = result.skipped.length ? `, пропущено: ${result.skipped.join(', ')}` : '';
                setFormStatus(result.skipped.length ? 'warn' : 'ok', `Из email залито языков: ${result.updated}${suffix}.`);
            } catch (error) {
                setFormStatus('err', error?.message || String(error));
                appendFormLog(`Ошибка email-импорта: ${error?.message || String(error)}`);
            } finally {
                emailRunBtn.disabled = false;
                emailRunBtn.textContent = originalText;
            }
        });

        clearBtn.addEventListener('click', () => {
            textarea.value = '';
            setFormStatus('idle', 'Очищено. Жду доку.');
            appendFormLog('Очистка поля ввода.');
        });

        copyBtn.addEventListener('click', async () => {
            try {
                const srcText = textarea.value || '';
                const parsed = parseDocTemplate(srcText);
                const en = parsed.en;
                if (!en) {
                    setFormStatus('warn', 'Нет EN блока. Нечего копировать.');
                    appendFormLog('Copy TG: отсутствует ::Language: en.');
                    return;
                }
                const tg = buildTelegramBodyFromFields(en, 'en');
                await navigator.clipboard.writeText(tg);
                setFormStatus('ok', 'TG (EN) скопирован в буфер.');
                appendFormLog('Copy TG: EN текст скопирован.');
            } catch (e) {
                setFormStatus('err', 'Clipboard заблокирован браузером.');
                appendFormLog(`Copy TG error: ${String(e?.message || e)}`);
            }
        });

        console.log('[DOC2TG] Form added. Brand:', currentBrandName);
        setFormStatus('idle', 'Готов. Вставь URL email-шаблона.');
        appendFormLog('UI инициализирован.');

        return form;
    }

    function initializeForm(form) {
        if (!form) return;

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            e.stopPropagation();

            setFormStatus('warn', 'Работаю…');
            appendFormLog('Старт: обработка доки и заливка в CKEditor.');

            if (typeof CKEDITOR === 'undefined' || !CKEDITOR?.instances || !Object.keys(CKEDITOR.instances).length) {
                setFormStatus('err', 'CKEditor не найден. Заливка невозможна.');
                appendFormLog('Ошибка: CKEDITOR.instances пуст или CKEDITOR undefined.');
                return;
            }

            const textarea = document.getElementById(TEXTAREA_ID);
            const srcText = textarea?.value || '';
            if (!srcText.trim()) {
                setFormStatus('warn', 'Поле пустое. Вставь доку.');
                appendFormLog('Предупреждение: пустой ввод.');
                return;
            }

            const langsOnPage = getAvailableLangCodesFromEditors();
            if (!langsOnPage.length) {
                setFormStatus('err', 'Не нашёл языковые редакторы text_{lang}.');
                appendFormLog('Ошибка: getAvailableLangCodesFromEditors() вернул пусто.');
                return;
            }

            const parsed = parseDocTemplate(srcText);

            let updatedCount = 0;
            const missingEditors = [];
            const missingLanguageData = [];

            langsOnPage.forEach((langCode) => {
                const editor = CKEDITOR.instances[`text_${langCode}`];
                if (!editor) {
                    missingEditors.push(langCode);
                    appendFormLog(`Пропуск: нет CKEDITOR.instances["text_${langCode}"]`);
                    return;
                }

                const fields = getFieldsForLang(parsed, langCode);
                if (!fields) {
                    missingLanguageData.push(langCode);
                    appendFormLog(`Пропуск: для ${langCode} нет данных и подходящего фоллбека.`);
                    return;
                }

                const html = buildCkEditorHtmlFromFields(fields);
                setLanguageEditorData(editor, html, langCode);
                updatedCount++;

                const btnLabel = getButtonLabelFromFields(fields);
                if (btnLabel) setTelegramButtonField(langCode, btnLabel);

                appendFormLog(`OK: ${langCode} залит (кнопка: ${btnLabel ? 'да' : 'нет'})`);
            });

            if (updatedCount === 0) {
                setFormStatus('err', 'Ни один язык не обновлён. Что-то не так с табами/CKEditor.');
                appendFormLog('Ошибка: updatedCount=0. Вероятно CKEditor не на тех табах или другие id.');
                return;
            }

            if (missingEditors.length) {
                setFormStatus('warn', `Готово, но без языков: ${missingEditors.join(', ')}.`);
                appendFormLog(`Внимание: отсутствующие редакторы: ${missingEditors.join(', ')}`);
                return;
            }

            if (missingLanguageData.length) {
                setFormStatus('warn', `Готово, но нет данных для: ${missingLanguageData.join(', ')}.`);
                appendFormLog(`Внимание: нет данных или фоллбека для: ${missingLanguageData.join(', ')}`);
                return;
            }

            setFormStatus('ok', `Готово. Обновлено языков: ${updatedCount}.`);
            appendFormLog(`Финиш: обновлено языков ${updatedCount}.`);
        });
    }

    function initialize() {
        console.log('[DOC2TG] init');
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', run);
        } else {
            run();
        }
    }

    function run() {
        setTimeout(() => {
            const form = createForm();
            if (form) initializeForm(form);
            console.log('[DOC2TG] ready.');
        }, 300);
    }

    initialize();
})();
