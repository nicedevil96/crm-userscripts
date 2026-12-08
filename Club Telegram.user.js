// ==UserScript==
// @name           Club Telegram
// @namespace    https://tampermonkey.net/
// @match          https://thiscrm.co/admin/crm/social/telegramtemplatesadd
// @match          https://thiscrm.co/admin/crm/social/telegramtemplatesedit/*
// @grant          GM_addStyle
// @grant          GM_xmlhttpRequest
// @connect        thiscrm.co
// @version        5.5.1
// @updateURL    https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/Club%20Telegram.user.js
// @downloadURL  https://raw.githubusercontent.com/nicedevil96/crm-userscripts/main/Club%20Telegram.user.js
// @author         viktoriia
// @description    Извлекает выбранные абзацы из email-шаблона в Telegram-шаблон для AllrightCasino, Slottyway, Viks, SuperCat, Spinamba, LuckyBirdCasino, Spinbounty, Magic365, Slottica, Spinado
// ==/UserScript==

(function() {
    'use strict';

    // Проект: AllrightCasino, Slottyway, Viks, SuperCat, Spinamba, LuckyBirdCasino, Spinbounty, Magic365, Slottica, Spinado
    // Шаг 1: Инициализация и логирование версии
    console.log("[Club Telegram] Версия скрипта: 5.5.1");

    // --- Конфигурация ---
    const EMOJI_LIST = ["🎉", "🏆", "🌟", "✨", "💸", "🤗", "🥳", "🎁", "😎", "🤩", "🎰", "💰", "💪", "🌆", "🔥", "💥", "👀", "📱", "⭐️", "🙀"];
    const LIST_EMOJI = "👉";
    const LIST_EMOJI_TOKEN = "__TG_LIST_EMOJI__";

    const BRAND_CONFIG = {
        '6': { projectName: 'supercat', buttonText: 'Копировать 🐾', buttonColor: '#ffa500', hoverColor: '#ff9500', textColor: 'white' },
        '12': { projectName: 'slottica', buttonText: 'Копировать 🔵', buttonColor: '#87ceeb', hoverColor: '#72bcd4', textColor: 'white' },
        '20': { projectName: 'luckybird', buttonText: 'Копировать 🐦', buttonColor: '#ff4040', hoverColor: '#ff2a2a', textColor: 'white' },
        '21': { projectName: 'allright', buttonText: 'Копировать 👍', buttonColor: '#a9a9a9', hoverColor: '#949494', textColor: 'white' },
        '23': { projectName: 'spinamba', buttonText: 'Копировать 🐆', buttonColor: '#fffacd', hoverColor: '#ffeb99', textColor: 'black' },
        '24': { projectName: 'slottyway', buttonText: 'Копировать 🕳', buttonColor: '#98fb98', hoverColor: '#87e087', textColor: 'black' },
        '35': { projectName: 'magic365', buttonText: 'Копировать ✨', buttonColor: '#add8e6', hoverColor: '#9acad5', textColor: 'white' },
        '37': { projectName: 'viks', buttonText: 'Копировать 🌀', buttonColor: '#dda0dd', hoverColor: '#cf87cf', textColor: 'white' },
        '42': { projectName: 'spinbounty', buttonText: 'Копировать 🍉', buttonColor: '#f0e68c', hoverColor: '#e3d96e', textColor: 'black' },
        '90': { projectName: 'spinado', buttonText: 'Копировать 👒', buttonColor: '#b0e0e6', hoverColor: '#9bd2d8', textColor: 'white' }
    };

    // --- Вспомогательные функции ---

    // Шаг 2: Функция для конвертации HTML в чистый текст
    function htmlToPlainText(html) {
        if (!html) return "";
        const tempDiv = document.createElement("div");
        tempDiv.innerHTML = html;
        let text = (tempDiv.textContent || tempDiv.innerText || "").trim();
        text = text.replace(/[\s\u00A0]+/g, ' ');
        return text;
    }

    // Шаг 3: Определение проекта
    function getProject(pageDOM) {
        let brandId = null;
        let templateName = "";
        const scripts = pageDOM.querySelectorAll("script");
        for (const script of scripts) {
            if (script.textContent.includes("new Crm.Email")) {
                const match = script.textContent.match(/new Crm\.Email\([^,]+,\s*JSON\.parse\(\s*'([^']*)'\s*\)/);
                if (match && match[1]) {
                    try {
                        const jsonString = match[1]
                        .replace(/\\'/g, "'").replace(/\\"/g, '"')
                        .replace(/"/g, '"').replace(/&/g, '&')
                        .replace(/</g, '<').replace(/>/g, '>');
                        const config = JSON.parse(jsonString);
                        brandId = config.brand_id;
                        templateName = config.name || "";
                        console.log(`[getProject] Найден JSON: brand_id=${brandId}, name=${templateName}`);
                        break;
                    } catch (err) {
                        console.error("[getProject] Ошибка парсинга JSON:", err, "String:", match[1]);
                    }
                }
            }
        }

        if (!brandId) {
            const brandIdSelect = pageDOM.querySelector('select[name="brand_id"]');
            if (brandIdSelect && brandIdSelect.value) {
                brandId = brandIdSelect.value;
                console.log(`[getProject] Найден brand_id из select: ${brandId}`);
            } else {
                const brandIdInput = pageDOM.querySelector('input[name="brand_id"]');
                if (brandIdInput && brandIdInput.value) {
                    brandId = brandIdInput.value;
                    console.log(`[getProject] Найден brand_id из input: ${brandId}`);
                }
            }
        }

        const templateNameLower = (templateName || "").toLowerCase().replace(/в/g, "b");
        const pageContent = pageDOM.body ? pageDOM.body.textContent.toLowerCase() : "";

        if (brandId && BRAND_CONFIG[brandId]) {
            console.log(`[getProject] Проект определён по brandId: ${BRAND_CONFIG[brandId].projectName} (ID: ${brandId})`);
            return BRAND_CONFIG[brandId].projectName;
        }

        const linkSelector = (proj) => `a[href*="project=${proj}"]`;
        if (pageDOM.querySelector(linkSelector('spnbt')) || templateNameLower.includes("spinbounty")) return "spinbounty";
        if (pageDOM.querySelector(linkSelector('lbir')) || templateNameLower.includes("luckybird")) return "luckybird";
        if (pageDOM.querySelector(linkSelector('viks')) || templateNameLower.includes("viks")) return "viks";
        if (pageDOM.querySelector(linkSelector('rb')) || templateNameLower.includes("supercat")) return "supercat";
        if (pageDOM.querySelector(linkSelector('spnam')) || templateNameLower.includes("spinamba")) return "spinamba";
        if (templateNameLower.includes("slottyway")) return "slottyway";
        if (templateNameLower.includes("allright")) return "allright";
        if (templateNameLower.includes("magic365")) return "magic365";
        if (templateNameLower.includes("slottica")) return "slottica";
        if (templateNameLower.includes("spinado")) return "spinado";

        if (pageContent.includes("spinbounty")) return "spinbounty";
        if (pageContent.includes("luckybird")) return "luckybird";
        if (pageContent.includes("viks")) return "viks";
        if (pageContent.includes("supercat")) return "supercat";
        if (pageContent.includes("spinamba")) return "spinamba";
        if (pageContent.includes("slottyway")) return "slottyway";
        if (pageContent.includes("allright")) return "allright";
        if (pageContent.includes("magic365")) return "magic365";
        if (pageContent.includes("slottica")) return "slottica";
        if (pageContent.includes("spinado")) return "spinado";

        console.warn("[getProject] Не удалось определить проект. Используется 'viks' как fallback");
        return "viks";
    }


    // Шаг 4: Автодетект языков по табам
    function detectLangsFromTabs(rootDoc) {
        const set = new Set();
        rootDoc.querySelectorAll('.nav.nav-tabs a[data-toggle="tab"][data-lang]').forEach(a => {
            const lang = (a.getAttribute('data-lang') || '').trim().toLowerCase();
            if (lang) set.add(lang);
        });
        return Array.from(set);
    }

    function detectEmailLangs(doc) {
        const fromTabs = detectLangsFromTabs(doc);
        if (fromTabs.length) return fromTabs;

        const set = new Set();
        doc.querySelectorAll('textarea[id^="html_email_"]').forEach(t => {
            const m = (t.id || '').match(/^html_email_([a-z]{2}|ar(?:[-_][a-z0-9]{2,8})+)$/i);
            if (m) set.add(m[1].toLowerCase());
        });
        return Array.from(set);
    }

    function detectTelegramLangsOnPage() {
        const langs = detectLangsFromTabs(document);
        if (langs.length) return langs;

        const set = new Set();
        if (typeof CKEDITOR !== 'undefined' && CKEDITOR.instances) {
            Object.keys(CKEDITOR.instances).forEach(id => {
                const m = id.match(/^text_([a-z]{2}|ar(?:[-_][a-z0-9]{2,8})+)$/i);
                if (m) set.add(m[1].toLowerCase());
            });
        }
        return Array.from(set);
    }

    function isArabicLang(value) {
        return /^(?:ar(?:[-_][a-z0-9]{2,8})*|ara|arabic|арабский|арабська|العربية|عربي|اللغة العربية)$/i.test(String(value || '').trim());
    }

    function intersect(a, b) {
        const bs = new Set(b);
        return a.filter(x => bs.has(x));
    }

    // Извлекает текстовые CTA-кнопки из email в том же порядке, что и абзацы.
    // Ссылки-картинки и служебные ссылки без короткого текста отбрасываются.
    function extractEmailButtonTexts(html) {
        if (!html) return [];
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");
        const ignoredText = /^(отписаться|unsubscribe|view in browser|просмотреть в браузере)$/i;

        const anchors = Array.from(doc.querySelectorAll('a[href]'));
        const toText = anchor => (anchor.textContent || '').replace(/[\s\u00A0]+/g, ' ').trim();
        const isUsableText = text => text && text.length <= 80 && !ignoredText.test(text);
        const isLikelyCta = anchor => {
            const href = anchor.getAttribute('href') || '';
            const style = anchor.getAttribute('style') || '';
            return /auth-token|\/promo|utm_campaign/i.test(href)
                || /background(?:-color)?\s*:|display\s*:\s*inline-block/i.test(style)
                || Boolean(anchor.closest('.center_btn'));
        };

        const ctaTexts = anchors
            .filter(isLikelyCta)
            .map(toText)
            .filter(isUsableText);

        // Fallback для старых email-шаблонов без характерной ссылки или стилей.
        return ctaTexts.length
            ? ctaTexts
            : anchors.map(toText).filter(isUsableText);
    }

    function formatTelegramButtonText(text) {
        if (!text) return '';
        const withoutTrailingEmoji = text.replace(/[\s👉]+$/gu, '').trim();
        return withoutTrailingEmoji ? `${withoutTrailingEmoji.toLocaleUpperCase()} 👉` : '';
    }

    function findTelegramButtonTextInput(langCode) {
        const inputSelector = 'input[name^="buttons[text]["]';

        // Основной вариант: data-lang на табе указывает href/id языковой панели.
        const languageTab = document.querySelector(`.nav.nav-tabs a[data-lang="${langCode}"]`);
        const paneSelector = languageTab
            ? (languageTab.getAttribute('data-target') || languageTab.getAttribute('href') || '').trim()
            : '';
        if (paneSelector && paneSelector.startsWith('#')) {
            try {
                const tabPaneInput = document.querySelector(paneSelector)?.querySelector(inputSelector);
                if (tabPaneInput) return tabPaneInput;
            } catch (selectorError) {
                console.warn(`[ButtonText][${langCode}] Некорректный селектор вкладки '${paneSelector}'.`, selectorError);
            }
        }

        const editor = typeof CKEDITOR !== 'undefined' && CKEDITOR.instances
            ? CKEDITOR.instances[`text_${langCode}`]
            : null;
        const editorElement = editor && editor.element ? editor.element.$ : null;

        // В разных версиях CRM блок кнопок бывает не внутри .tab-pane, а рядом
        // с редактором в общем языковом контейнере. Ищем ближайшего родителя,
        // содержащего ровно один набор кнопки и один языковой редактор.
        let parent = editorElement ? editorElement.parentElement : null;
        while (parent && parent !== document.body) {
            const inputs = parent.querySelectorAll(inputSelector);
            const languageEditors = parent.querySelectorAll('[id^="text_"]');
            if (inputs.length === 1 && languageEditors.length <= 1) return inputs[0];
            parent = parent.parentElement;
        }

        // Fallback для страниц, где редакторы и кнопки лежат в разных контейнерах,
        // но идут в одинаковом порядке языковых вкладок.
        const allInputs = Array.from(document.querySelectorAll(inputSelector));
        const telegramLangs = detectTelegramLangsOnPage();
        const languageIndex = telegramLangs.indexOf(langCode);
        const fallbackInput = languageIndex >= 0 ? allInputs[languageIndex] || null : null;
        console.log(`[ButtonText][${langCode}] Fallback: языков=${telegramLangs.length}, полей=${allInputs.length}, индекс=${languageIndex}.`);
        return fallbackInput;
    }

    function setTelegramButtonText(text, langCode) {
        const formattedText = formatTelegramButtonText(text);
        if (!formattedText) return false;

        const buttonTextInput = findTelegramButtonTextInput(langCode);
        if (!buttonTextInput) {
            console.warn(`[ButtonText][${langCode}] Поле buttons[text][...] не найдено.`);
            return false;
        }

        if (isArabicLang(langCode)) {
            buttonTextInput.setAttribute('dir', 'rtl');
            buttonTextInput.style.textAlign = 'right';
        }
        buttonTextInput.value = formattedText;
        buttonTextInput.dispatchEvent(new Event('input', { bubbles: true }));
        buttonTextInput.dispatchEvent(new Event('change', { bubbles: true }));
        console.log(`[ButtonText][${langCode}] Установлен текст кнопки: ${formattedText}`);
        return true;
    }
    // Шаг 4: Извлечение абзацев для Viks
    function extractParagraphsViks(html, langCode) {
        console.log(`[extractParagraphsViks] Извлечение абзацев для Viks, lang=${langCode}`);
        console.log(`[extractParagraphsViks] Полный HTML: ${html}`);
        if (!html) {
            console.warn(`[extractParagraphsViks] HTML пуст для ${langCode}.`);
            return [];
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");
        const paragraphs = [];

        // Пропускаем скрытые элементы и футер
        const pElements = Array.from(doc.querySelectorAll('p')).filter(p => {
            const isHidden = (
                p.closest('[style*="display: none"]') ||
                p.closest('[style*="max-height: 0px"]') ||
                (p.style.display === "none") ||
                (p.style.maxHeight === "0px")
            );
            const isFooter = p.querySelector('a[href*="UNSUBSCRIBE_URL"]') ||
                  p.textContent.includes('Поддержка 24/7') ||
                  p.textContent.includes('Правила и условия') ||
                  p.textContent.includes('Конфиденциальность');
            return !isHidden && !isFooter;
        });

        console.log(`[Viks] Найдено ${pElements.length} элементов <p> для ${langCode}`);
        pElements.forEach((p, index) => {
            console.log(`[Viks] Элемент <p> ${index + 1}: ${p.outerHTML}`);
        });

        let i = 0;
        while (i < pElements.length) {
            const p = pElements[i];
            // Проверяем, является ли элемент заголовком
            const hasStrong = p.querySelector("strong") !== null ||
                  Array.from(p.querySelectorAll('span')).some(span => {
                      const style = span.getAttribute('style') || '';
                      return style.includes('font-weight: bold') || style.includes('font-weight: 700');
                  });
            const text = htmlToPlainText(p.innerHTML);
            const isShortText = text.length > 5 && text.length < 150; // Заголовки 5–150 символов

            if ((hasStrong || isShortText) && text.length > 5) {
                let header = text;
                console.log(`[Viks] Обнаружен заголовок ${i + 1}: ${header}`);
                i++;
                // Ищем текст для текущего заголовка
                let formattedTextParts = [];
                let textCollected = false;

                // Собираем все последующие <p> до следующего заголовка или конца
                while (i < pElements.length && !textCollected) {
                    const nextP = pElements[i];
                    const nextHasStrong = nextP.querySelector("strong") !== null ||
                          Array.from(nextP.querySelectorAll('span')).some(span => {
                              const style = span.getAttribute('style') || '';
                              return style.includes('font-weight: bold') || style.includes('font-weight: 700');
                          });
                    const nextText = htmlToPlainText(nextP.innerHTML);
                    const nextIsShortText = nextText.length > 5 && nextText.length < 150;

                    if (nextHasStrong && nextIsShortText) {
                        textCollected = true; // Останавливаемся, если встретили следующий заголовок
                    } else {
                        console.log(`[Viks] Обрабатываем текст для заголовка ${header}, <p> ${i + 1}: ${nextP.outerHTML}`);
                        // Рекурсивно собираем весь текст, сохраняя форматирование
                        function processNode(node, depth = 0) {
                            if (depth > 100) { // Защита от слишком глубокой рекурсии
                                console.error(`[Viks] Слишком глубокая рекурсия в processNode для узла: ${node.outerHTML || node.textContent}`);
                                return '';
                            }
                            let result = "";
                            try {
                                if (node.nodeType === Node.TEXT_NODE) {
                                    result += node.textContent;
                                } else if (node.nodeType === Node.ELEMENT_NODE) {
                                    if (node.tagName.toLowerCase() === 'strong') {
                                        result += `<strong>${Array.from(node.childNodes).map(n => processNode(n, depth + 1)).join('')}</strong>`;
                                    } else if (node.tagName.toLowerCase() === 'span') {
                                        const style = node.getAttribute('style') || '';
                                        if (style.includes('font-weight: bold') || style.includes('font-weight: 700')) {
                                            result += `<strong>${Array.from(node.childNodes).map(n => processNode(n, depth + 1)).join('')}</strong>`;
                                        } else {
                                            result += Array.from(node.childNodes).map(n => processNode(n, depth + 1)).join('');
                                        }
                                    } else if (node.tagName.toLowerCase() === 'br') {
                                        result += '\n';
                                    } else {
                                        result += Array.from(node.childNodes).map(n => processNode(n, depth + 1)).join('');
                                    }
                                }
                            } catch (error) {
                                console.error(`[Viks] Ошибка в processNode для узла ${node.outerHTML || node.textContent}: ${error.message}`);
                                result += '';
                            }
                            return result;
                        }

                        const textPart = Array.from(nextP.childNodes).map(node => processNode(node)).join('').trim();
                        if (textPart) {
                            formattedTextParts.push(textPart);
                            console.log(`[Viks] Собранный текст для заголовка ${header} (часть): ${textPart.substring(0, 100)}...`);
                        }
                        i++;
                    }
                }

                const formattedText = formattedTextParts.join('\n').trim();
                paragraphs.push({
                    header: header,
                    text: formattedText || "Текст отсутствует"
                });
                console.log(`[Viks] Добавлен абзац ${paragraphs.length}: header=${header}, text=${formattedText || "Текст отсутствует"}`);
            } else {
                console.log(`[Viks] Элемент ${i + 1} пропущен, не является заголовком: ${text.substring(0, 50)}...`);
                i++;
            }
        }

        // Fallback: если ничего не найдено, пытаемся извлечь любой текст
        if (paragraphs.length === 0) {
            console.warn(`[Viks] Не найдено абзацев с ожидаемой структурой для ${langCode}. Используем fallback.`);
            pElements.forEach(p => {
                let formattedText = "";
                function processNode(node, depth = 0) {
                    if (depth > 100) {
                        console.error(`[Viks] Слишком глубокая рекурсия в processNode (fallback) для узла: ${node.outerHTML || node.textContent}`);
                        return '';
                    }
                    let result = "";
                    try {
                        if (node.nodeType === Node.TEXT_NODE) {
                            result += node.textContent;
                        } else if (node.nodeType === Node.ELEMENT_NODE) {
                            if (node.tagName.toLowerCase() === 'strong') {
                                result += `<strong>${Array.from(node.childNodes).map(n => processNode(n, depth + 1)).join('')}</strong>`;
                            } else if (node.tagName.toLowerCase() === 'span') {
                                const style = node.getAttribute('style') || '';
                                if (style.includes('font-weight: bold') || style.includes('font-weight: 700')) {
                                    result += `<strong>${Array.from(node.childNodes).map(n => processNode(n, depth + 1)).join('')}</strong>`;
                                } else {
                                    result += Array.from(node.childNodes).map(n => processNode(n, depth + 1)).join('');
                                }
                            } else if (node.tagName.toLowerCase() === 'br') {
                                result += '\n';
                            } else {
                                result += Array.from(node.childNodes).map(n => processNode(n, depth + 1)).join('');
                            }
                        }
                    } catch (error) {
                        console.error(`[Viks] Ошибка в processNode (fallback) для узла ${node.outerHTML || node.textContent}: ${error.message}`);
                        result += '';
                    }
                    return result;
                }
                formattedText = Array.from(p.childNodes).map(node => processNode(node)).join('').trim();
                if (formattedText) {
                    paragraphs.push({ header: null, text: formattedText });
                    console.log(`[Viks] Fallback: добавлен текст: ${formattedText.substring(0, 50)}...`);
                }
            });
        }

        console.log(`[extractParagraphsViks] Извлечено абзацев: ${paragraphs.length}`);
        console.log('[Viks] Финальная структура paragraphs:', JSON.stringify(paragraphs, null, 2));
        return paragraphs;
    }

    // Шаг 5: Извлечение абзацев для SuperCat (без изменений)
    function extractParagraphsSuperCat(html, langCode) {
        console.log(`[extractParagraphsSuperCat] Извлечение абзацев для SuperCat, lang=${langCode}`);
        console.log(`[extractParagraphsSuperCat] Полный HTML: ${html}`);
        if (!html) {
            console.warn(`[extractParagraphsSuperCat] HTML пуст для ${langCode}.`);
            return [];
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");
        const paragraphs = [];

        const pElements = Array.from(doc.querySelectorAll('p')).filter(p => {
            return !(
                p.closest('[style*="display: none"]') ||
                p.closest('[style*="max-height: 0px"]') ||
                (p.style.display === "none") ||
                (p.style.maxHeight === "0px")
            );
        });

        console.log(`[SuperCat] Найдено ${pElements.length} элементов <p> для ${langCode}`);

        let currentHeader = null;
        let currentText = [];
        let skipNext = false;

        pElements.forEach((p, index) => {
            if (skipNext) {
                skipNext = false;
                console.log(`[SuperCat] Пропущен элемент ${index + 1}, как часть составного заголовка.`);
                return;
            }

            const spans = p.querySelectorAll('span');
            let isHeader = false;

            spans.forEach(span => {
                const style = span.getAttribute('style') || '';
                const isBold = style.includes('font-weight: bold') || style.includes('font-weight:700');
                const textLength = htmlToPlainText(span.innerHTML).length;
                if (isBold && textLength > 5 && textLength < 100) {
                    isHeader = true;
                }
            });

            const text = htmlToPlainText(p.innerHTML);

            if (isHeader && text.length < 120) {
                if (currentHeader && currentText.length > 0) {
                    paragraphs.push({ header: currentHeader, text: currentText.join("\n") });
                    console.log(`[SuperCat] Добавлен абзац: header=${currentHeader}, text=${currentText.join("\n").substring(0, 50)}...`);
                } else if (currentHeader) {
                    paragraphs.push({ header: currentHeader, text: "Текст отсутствует" });
                    console.log(`[SuperCat] Добавлен абзац без текста: header=${currentHeader}`);
                }

                const nextP = pElements[index + 1];
                let nextIsHeader = false;
                if (nextP) {
                    const nextSpans = nextP.querySelectorAll('span');
                    nextSpans.forEach(span => {
                        const style = span.getAttribute('style') || '';
                        const isBold = style.includes('font-weight: bold') || style.includes('font-weight:700');
                        const textLength = htmlToPlainText(span.innerHTML).length;
                        if (isBold && textLength > 5 && textLength < 100) {
                            nextIsHeader = true;
                        }
                    });
                }

                if (nextIsHeader) {
                    const nextText = htmlToPlainText(nextP.innerHTML);
                    currentHeader = `${text} ${nextText}`.trim();
                    skipNext = true;
                    console.log(`[SuperCat] Составной заголовок ${index + 1}: ${currentHeader}`);
                } else {
                    currentHeader = text;
                    console.log(`[SuperCat] Определён заголовок ${index + 1}: ${currentHeader}`);
                }
                currentText = [];
            } else if (currentHeader && p.innerHTML.length > 20) {
                let formattedText = "";
                const childNodes = p.childNodes;

                childNodes.forEach(node => {
                    if (node.nodeType === Node.TEXT_NODE) {
                        formattedText += node.textContent;
                    } else if (node.nodeType === Node.ELEMENT_NODE) {
                        const tag = node.tagName.toLowerCase();
                        const style = node.getAttribute('style') || '';

                        if (tag === 'span' && (style.includes('font-weight: bold') || style.includes('font-weight:700'))) {
                            formattedText += `<strong>${htmlToPlainText(node.innerHTML)}</strong>`;
                        } else {
                            formattedText += node.outerHTML || node.textContent;
                        }
                    }
                });

                currentText.push(formattedText.trim());
                console.log(`[SuperCat] Добавлен текст к заголовку ${currentHeader}: ${formattedText.substring(0, 50)}...`);
            }
        });

        if (currentHeader) {
            paragraphs.push({ header: currentHeader, text: currentText.join("\n") || "Текст отсутствует" });
            console.log(`[SuperCat] Добавлен последний абзац: header=${currentHeader}, text=${currentText.join("\n") || "Текст отсутствует"}`);
        }

        if (paragraphs.length === 0) {
            console.warn(`[SuperCat] Абзацы не найдены. Fallback.`);
            const allText = htmlToPlainText(doc.body.innerHTML);
            if (allText) {
                paragraphs.push({ header: null, text: allText });
                console.log(`[SuperCat] Fallback: извлечён текст: ${allText.substring(0, 50)}...`);
            }
        }

        console.log(`[extractParagraphsSuperCat] Всего абзацев: ${paragraphs.length}`);
        paragraphs.forEach((p, i) => {
            console.log(`[SuperCat] Абзац ${i + 1}: header=${p.header}, text=${p.text}`);
        });

        return paragraphs;
    }



    // Шаг 6: Извлечение абзацев для AllrightCasino
    function extractParagraphsAllright(html, langCode) {
        console.log(`[extractParagraphsAllright] Извлечение абзацев для AllrightCasino, lang=${langCode}`);
        console.log(`[extractParagraphsAllright] Полный HTML: ${html}`);
        if (!html) {
            console.warn(`[extractParagraphsAllright] HTML пуст для ${langCode}.`);
            return [];
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");
        const paragraphs = [];

        // Пропускаем скрытые элементы
        const pElements = Array.from(doc.querySelectorAll('p')).filter(p => {
            return !(
                p.closest('[style*="display: none"]') ||
                p.closest('[style*="max-height: 0px"]') ||
                (p.style.display === "none") ||
                (p.style.maxHeight === "0px")
            );
        });

        console.log(`[AllrightCasino] Найдено ${pElements.length} элементов <p> для ${langCode}`);

        let i = 0;
        while (i < pElements.length) {
            const p = pElements[i];
            // Проверяем, является ли это заголовком (только на основе стиля самого <p>)
            const hasBoldStyle = p.style.fontWeight === "700" || p.style.fontWeight === "bold";
            const text = htmlToPlainText(p.innerHTML);

            if (hasBoldStyle && text.length > 10) {
                let header = text;
                i++;
                // Ищем следующий <p>, который не является заголовком.
                // Текстовый контейнер AllRight может содержать несколько <p>
                // и списки <ul>/<ol>, поэтому собираем весь соседний блок целиком.
                let paragraphText = "";
                if (i < pElements.length) {
                    const nextP = pElements[i];
                    const nextHasBoldStyle = nextP.style.fontWeight === "700" || nextP.style.fontWeight === "bold";
                    if (!nextHasBoldStyle) {
                        const formatInlineNode = node => {
                            if (node.nodeType === Node.TEXT_NODE) return node.textContent || "";
                            if (node.nodeType !== Node.ELEMENT_NODE) return "";

                            const tag = node.tagName.toLowerCase();
                            if (tag === "br") return "<br>";

                            const inner = Array.from(node.childNodes)
                                .map(formatInlineNode)
                                .join("");
                            const style = node.getAttribute("style") || "";
                            const isBold = tag === "strong" || tag === "b" ||
                                  /font-weight\s*:\s*(bold|[7-9]00)/i.test(style);

                            return isBold ? `<strong>${inner}</strong>` : inner;
                        };

                        const formatBlock = element => {
                            const tag = element.tagName.toLowerCase();
                            if (tag === "ul" || tag === "ol") {
                                return Array.from(element.children)
                                    .filter(child => child.tagName.toLowerCase() === "li")
                                    .map(li => `${LIST_EMOJI_TOKEN} ${Array.from(li.childNodes).map(formatInlineNode).join("").trim()}`)
                                    .filter(Boolean)
                                    .join("<br>");
                            }

                            return Array.from(element.childNodes)
                                .map(formatInlineNode)
                                .join("")
                                .trim();
                        };

                        const textContainer = nextP.parentElement;
                        const contentBlocks = textContainer
                            ? Array.from(textContainer.children).filter(element => {
                                const tag = element.tagName.toLowerCase();
                                return tag === "p" || tag === "ul" || tag === "ol";
                            })
                            : [nextP];

                        paragraphText = contentBlocks
                            .map(formatBlock)
                            .filter(Boolean)
                            .join("<br><br>")
                            .trim();
                        console.log(`[AllrightCasino] Добавлен текст для заголовка ${header} в ${langCode}: ${paragraphText.substring(0, 50)}...`);
                        i++;
                    } else {
                        console.log(`[AllrightCasino] Следующий элемент является заголовком, текст для ${header} отсутствует.`);
                    }
                }

                paragraphs.push({
                    header: header,
                    text: paragraphText || "Текст отсутствует"
                });
                console.log(`[AllrightCasino] Добавлен абзац: header=${header}, text=${paragraphText || "Текст отсутствует"}`);
            } else {
                i++;
            }
        }

        // Fallback: если ничего не найдено, пытаемся извлечь любой текст
        if (paragraphs.length === 0) {
            console.warn(`[AllrightCasino] Не найдено абзацев с ожидаемой структурой для ${langCode}. Используем fallback.`);
            const allText = htmlToPlainText(doc.body.innerHTML);
            if (allText) {
                paragraphs.push({ header: null, text: allText });
                console.log(`[AllrightCasino] Fallback: извлечён текст: ${allText.substring(0, 50)}...`);
            }
        }

        console.log(`[extractParagraphsAllright] Извлечено абзацев: ${paragraphs.length}`);
        paragraphs.forEach((p, index) => {
            console.log(`[extractParagraphsAllright] Абзац ${index + 1}: header=${p.header}, text=${p.text}`);
        });
        return paragraphs;
    }
    // Проект: Slottyway
    // Шаг: Извлечение абзацев для Slottyway
    function extractParagraphsSlottyway(html, langCode) {
        console.log(`[extractParagraphsSlottyway] Извлечение абзацев для Slottyway, lang=${langCode}`);
        console.log(`[extractParagraphsSlottyway] Полный HTML: ${html}`);
        if (!html) {
            console.warn(`[extractParagraphsSlottyway] HTML пуст для ${langCode}.`);
            return [];
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");
        const paragraphs = [];

        // Пропускаем скрытые элементы
        const pElements = Array.from(doc.querySelectorAll('p')).filter(p => {
            return !(
                p.closest('[style*="display: none"]') ||
                p.closest('[style*="max-height: 0px"]') ||
                (p.style.display === "none") ||
                (p.style.maxHeight === "0px")
            );
        });

        console.log(`[Slottyway] Найдено ${pElements.length} элементов <p> для ${langCode}`);

        let i = 0;
        while (i < pElements.length) {
            const p = pElements[i];
            // Проверяем, является ли это заголовком: ищем <span> с font-weight: 900 и text-transform: uppercase
            const span = p.querySelector('span');
            const isHeader = span && span.style.fontWeight === "900" && span.style.textTransform === "uppercase";
            const text = htmlToPlainText(p.innerHTML);

            if (isHeader && text.length > 10) {
                let header = text;
                i++;
                // Ищем следующий <p>, который не является заголовком
                let paragraphText = "";
                if (i < pElements.length) {
                    const nextP = pElements[i];
                    const nextSpan = nextP.querySelector('span');
                    const nextIsHeader = nextSpan && nextSpan.style.fontWeight === "900" && nextSpan.style.textTransform === "uppercase";
                    if (!nextIsHeader) {
                        // Сохраняем форматирование <strong> в тексте
                        let formattedText = "";
                        const childNodes = nextP.childNodes;
                        childNodes.forEach(node => {
                            if (node.nodeType === Node.TEXT_NODE) {
                                formattedText += node.textContent;
                            } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'span' &&
                                       (node.style.fontWeight === "bold" || node.style.fontWeight === "700")) {
                                formattedText += `<strong>${htmlToPlainText(node.innerHTML)}</strong>`;
                            }
                        });
                        paragraphText = formattedText.trim();
                        console.log(`[Slottyway] Добавлен текст для заголовка ${header} в ${langCode}: ${paragraphText.substring(0, 50)}...`);
                        i++;
                    } else {
                        console.log(`[Slottyway] Следующий элемент является заголовком, текст для ${header} отсутствует.`);
                    }
                }

                paragraphs.push({
                    header: header,
                    text: paragraphText || "Текст отсутствует"
                });
                console.log(`[Slottyway] Добавлен абзац: header=${header}, text=${paragraphText || "Текст отсутствует"}`);
            } else {
                i++;
            }
        }

        // Fallback: если ничего не найдено, пытаемся извлечь любой текст
        if (paragraphs.length === 0) {
            console.warn(`[Slottyway] Не найдено абзацев с ожидаемой структурой для ${langCode}. Используем fallback.`);
            const allText = htmlToPlainText(doc.body.innerHTML);
            if (allText) {
                paragraphs.push({ header: null, text: allText });
                console.log(`[Slottyway] Fallback: извлечён текст: ${allText.substring(0, 50)}...`);
            }
        }

        console.log(`[extractParagraphsSlottyway] Извлечено абзацев: ${paragraphs.length}`);
        paragraphs.forEach((p, index) => {
            console.log(`[extractParagraphsSlottyway] Абзац ${index + 1}: header=${p.header}, text=${p.text}`);
        });
        return paragraphs;
    }

    // Проект: Spinamba
    // Шаг: Извлечение абзацев для Spinamba
    function extractParagraphsSpinamba(html, langCode) {
        console.log(`[extractParagraphsSpinamba] Извлечение абзацев для Spinamba, lang=${langCode}`);
        console.log(`[extractParagraphsSpinamba] Полный HTML: ${html}`);
        if (!html) {
            console.warn(`[extractParagraphsSpinamba] HTML пуст для ${langCode}.`);
            return [];
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");
        const paragraphs = [];

        // Пропускаем скрытые элементы и футер
        const pElements = Array.from(doc.querySelectorAll('p')).filter(p => {
            const isHidden = (
                p.closest('[style*="display: none"]') ||
                p.closest('[style*="max-height: 0px"]') ||
                (p.style.display === "none") ||
                (p.style.maxHeight === "0px")
            );
            const isFooter = p.querySelector('a[href*="UNSUBSCRIBE_URL"]') ||
                  p.textContent.includes('Поддержка 24/7') ||
                  p.textContent.includes('Правила и условия') ||
                  p.textContent.includes('Конфиденциальность');
            return !isHidden && !isFooter;
        });

        console.log(`[Spinamba] Найдено ${pElements.length} элементов <p> для ${langCode}`);
        pElements.forEach((p, index) => {
            console.log(`[Spinamba] Элемент <p> ${index}: ${p.outerHTML}`);
        });

        let i = 0;
        while (i < pElements.length) {
            const p = pElements[i];
            // Проверяем, является ли это заголовком: <p> с <span> с font-weight: bold и font-size: 22px
            const spans = p.querySelectorAll('span');
            let isHeader = false;
            spans.forEach(span => {
                const style = span.getAttribute('style') || '';
                const hasBold = style.match(/font-weight:\s*(bold|700)/i);
                const hasFontSize = style.match(/font-size:\s*22px/i);
                if (hasBold && hasFontSize) {
                    isHeader = true;
                }
            });
            const text = htmlToPlainText(p.innerHTML);

            if (isHeader && text.length > 10) {
                let header = text;
                i++;
                // Ищем следующий <p>, который не является заголовком
                let paragraphText = "";
                if (i < pElements.length) {
                    const nextP = pElements[i];
                    const nextSpans = nextP.querySelectorAll('span');
                    let nextIsHeader = false;
                    nextSpans.forEach(span => {
                        const style = span.getAttribute('style') || '';
                        const hasBold = style.match(/font-weight:\s*(bold|700)/i);
                        const hasFontSize = style.match(/font-size:\s*22px/i);
                        if (hasBold && hasFontSize) {
                            nextIsHeader = true;
                        }
                    });
                    if (!nextIsHeader) {
                        // Сохраняем форматирование <strong> в тексте
                        let formattedText = "";
                        const childNodes = nextP.childNodes;
                        childNodes.forEach(node => {
                            if (node.nodeType === Node.TEXT_NODE) {
                                formattedText += node.textContent;
                            } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'span' &&
                                       (node.style.fontWeight === "bold" || node.style.fontWeight === "700")) {
                                formattedText += `<strong>${htmlToPlainText(node.innerHTML)}</strong>`;
                            }
                        });
                        paragraphText = formattedText.trim();
                        console.log(`[Spinamba] Добавлен текст для заголовка ${header} в ${langCode}: ${paragraphText.substring(0, 50)}...`);
                        i++;
                    } else {
                        console.log(`[Spinamba] Следующий элемент является заголовком, текст для ${header} отсутствует.`);
                    }
                }

                paragraphs.push({
                    header: header,
                    text: paragraphText || "Текст отсутствует"
                });
                console.log(`[Spinamba] Добавлен абзац: header=${header}, text=${paragraphText || "Текст отсутствует"}`);
            } else {
                i++;
            }
        }

        // Fallback: если ничего не найдено, пытаемся извлечь абзацы без строгой структуры
        if (paragraphs.length === 0) {
            console.warn(`[Spinamba] Не найдено абзацев с ожидаемой структурой для ${langCode}. Используем fallback.`);
            let tempParagraphs = [];
            let currentHeader = null;
            let currentText = [];

            pElements.forEach(p => {
                const spans = p.querySelectorAll('span');
                let isHeader = false;
                spans.forEach(span => {
                    const style = span.getAttribute('style') || '';
                    const hasBold = style.match(/font-weight:\s*(bold|700)/i);
                    const hasFontSize = style.match(/font-size:\s*22px/i);
                    if (hasBold && hasFontSize) {
                        isHeader = true;
                    }
                });
                const text = htmlToPlainText(p.innerHTML);

                if (isHeader && text.length > 10 && text.length < 100) { // Заголовок обычно короткий
                    if (currentHeader || currentText.length > 0) {
                        tempParagraphs.push({
                            header: currentHeader,
                            text: currentText.join(' ').trim() || "Текст отсутствует"
                        });
                    }
                    currentHeader = text;
                    currentText = [];
                } else {
                    let formattedText = "";
                    const childNodes = p.childNodes;
                    childNodes.forEach(node => {
                        if (node.nodeType === Node.TEXT_NODE) {
                            formattedText += node.textContent;
                        } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'span' &&
                                   (node.style.fontWeight === "bold" || node.style.fontWeight === "700")) {
                            formattedText += `<strong>${htmlToPlainText(node.innerHTML)}</strong>`;
                        }
                    });
                    currentText.push(formattedText.trim());
                }
            });

            // Добавляем последний абзац, если он есть
            if (currentHeader || currentText.length > 0) {
                tempParagraphs.push({
                    header: currentHeader,
                    text: currentText.join(' ').trim() || "Текст отсутствует"
                });
            }

            if (tempParagraphs.length > 0) {
                paragraphs.push(...tempParagraphs);
                console.log(`[Spinamba] Fallback: извлечено ${tempParagraphs.length} абзацев.`);
            } else {
                const allText = htmlToPlainText(doc.body.innerHTML);
                if (allText) {
                    paragraphs.push({ header: null, text: allText });
                    console.log(`[Spinamba] Fallback: извлечён текст: ${allText.substring(0, 50)}...`);
                }
            }
        }

        console.log(`[extractParagraphsSpinamba] Извлечено абзацев: ${paragraphs.length}`);
        paragraphs.forEach((p, index) => {
            console.log(`[extractParagraphsSpinamba] Абзац ${index + 1}: header=${p.header}, text=${p.text}`);
        });
        return paragraphs;
    }
    // Проект: LuckyBirdCasino
    // Шаг: Извлечение абзацев для LuckyBirdCasino
    function extractParagraphsLuckyBird(html, langCode) {
        console.log(`[extractParagraphsLuckyBird] Извлечение абзацев для LuckyBirdCasino, lang=${langCode}`);
        console.log(`[extractParagraphsLuckyBird] Полный HTML: ${html}`);
        if (!html) {
            console.warn(`[extractParagraphsLuckyBird] HTML пуст для ${langCode}.`);
            return [];
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");
        const paragraphs = [];

        // Пропускаем скрытые элементы и футер
        const elements = Array.from(doc.querySelectorAll('h1, h2, p')).filter(el => {
            const isHidden = (
                el.closest('[style*="display: none"]') ||
                el.closest('[style*="max-height: 0px"]') ||
                (el.style.display === "none") ||
                (el.style.maxHeight === "0px")
            );
            const isFooter = el.querySelector('a[href*="UNSUBSCRIBE_URL"]') ||
                  el.textContent.includes('Поддержка 24/7') ||
                  el.textContent.includes('Правила и условия') ||
                  el.textContent.includes('Конфиденциальность');
            return !isHidden && !isFooter;
        });

        console.log(`[LuckyBird] Найдено ${elements.length} элементов (h1, h2, p) для ${langCode}`);
        elements.forEach((el, index) => {
            console.log(`[LuckyBird] Элемент ${index}: ${el.outerHTML}`);
        });

        let i = 0;
        while (i < elements.length) {
            const el = elements[i];
            // Проверяем, является ли это заголовком: <h1> или <h2> с font-weight: 700 и font-size: 24px
            const isHeader = (el.tagName.toLowerCase() === 'h1' || el.tagName.toLowerCase() === 'h2');
            const style = el.getAttribute('style') || '';
            const hasBold = style.match(/font-weight:\s*(bold|700)/i);
            const hasFontSize = style.match(/font-size:\s*24px/i);
            const text = htmlToPlainText(el.innerHTML);

            if (isHeader && hasBold && hasFontSize && text.length > 10) {
                let header = text;
                i++;
                // Ищем следующий <p>, который не является заголовком
                let paragraphText = "";
                if (i < elements.length) {
                    const nextEl = elements[i];
                    const nextIsHeader = (nextEl.tagName.toLowerCase() === 'h1' || nextEl.tagName.toLowerCase() === 'h2');
                    if (!nextIsHeader && nextEl.tagName.toLowerCase() === 'p') {
                        // Сохраняем форматирование <strong> в тексте
                        let formattedText = "";
                        const childNodes = nextEl.childNodes;
                        childNodes.forEach(node => {
                            if (node.nodeType === Node.TEXT_NODE) {
                                formattedText += node.textContent;
                            } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'span' &&
                                       (node.style.fontWeight === "bold" || node.style.fontWeight === "700")) {
                                formattedText += `<strong>${htmlToPlainText(node.innerHTML)}</strong>`;
                            }
                        });
                        paragraphText = formattedText.trim();
                        console.log(`[LuckyBird] Добавлен текст для заголовка ${header} в ${langCode}: ${paragraphText.substring(0, 50)}...`);
                        i++;
                    } else {
                        console.log(`[LuckyBird] Следующий элемент является заголовком или не <p>, текст для ${header} отсутствует.`);
                    }
                }

                paragraphs.push({
                    header: header,
                    text: paragraphText || "Текст отсутствует"
                });
                console.log(`[LuckyBird] Добавлен абзац: header=${header}, text=${paragraphText || "Текст отсутствует"}`);
            } else {
                i++;
            }
        }

        // Fallback: если ничего не найдено, пытаемся извлечь абзацы без строгой структуры
        if (paragraphs.length === 0) {
            console.warn(`[LuckyBird] Не найдено абзацев с ожидаемой структурой для ${langCode}. Используем fallback.`);
            let tempParagraphs = [];
            let currentHeader = null;
            let currentText = [];

            elements.forEach(el => {
                const isHeader = (el.tagName.toLowerCase() === 'h1' || el.tagName.toLowerCase() === 'h2');
                const style = el.getAttribute('style') || '';
                const hasBold = style.match(/font-weight:\s*(bold|700)/i);
                const hasFontSize = style.match(/font-size:\s*24px/i);
                const text = htmlToPlainText(el.innerHTML);

                if (isHeader && hasBold && hasFontSize && text.length > 10 && text.length < 100) { // Заголовок обычно короткий
                    if (currentHeader || currentText.length > 0) {
                        tempParagraphs.push({
                            header: currentHeader,
                            text: currentText.join(' ').trim() || "Текст отсутствует"
                        });
                    }
                    currentHeader = text;
                    currentText = [];
                } else if (el.tagName.toLowerCase() === 'p') {
                    let formattedText = "";
                    const childNodes = el.childNodes;
                    childNodes.forEach(node => {
                        if (node.nodeType === Node.TEXT_NODE) {
                            formattedText += node.textContent;
                        } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'span' &&
                                   (node.style.fontWeight === "bold" || node.style.fontWeight === "700")) {
                            formattedText += `<strong>${htmlToPlainText(node.innerHTML)}</strong>`;
                        }
                    });
                    currentText.push(formattedText.trim());
                }
            });

            // Добавляем последний абзац, если он есть
            if (currentHeader || currentText.length > 0) {
                tempParagraphs.push({
                    header: currentHeader,
                    text: currentText.join(' ').trim() || "Текст отсутствует"
                });
            }

            if (tempParagraphs.length > 0) {
                paragraphs.push(...tempParagraphs);
                console.log(`[LuckyBird] Fallback: извлечено ${tempParagraphs.length} абзацев.`);
            } else {
                const allText = htmlToPlainText(doc.body.innerHTML);
                if (allText) {
                    paragraphs.push({ header: null, text: allText });
                    console.log(`[LuckyBird] Fallback: извлечён текст: ${allText.substring(0, 50)}...`);
                }
            }
        }

        console.log(`[extractParagraphsLuckyBird] Извлечено абзацев: ${paragraphs.length}`);
        paragraphs.forEach((p, index) => {
            console.log(`[extractParagraphsLuckyBird] Абзац ${index + 1}: header=${p.header}, text=${p.text}`);
        });
        return paragraphs;
    }
    // Проект: SpinBounty
    // Шаг: Извлечение абзацев для SpinBounty
    function extractParagraphsSpinBounty(html, langCode) {
        console.log(`[extractParagraphsSpinBounty] Извлечение абзацев для SpinBounty, lang=${langCode}`);
        console.log(`[extractParagraphsSpinBounty] Полный HTML: ${html}`);
        if (!html) {
            console.warn(`[extractParagraphsSpinBounty] HTML пуст для ${langCode}.`);
            return [];
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");
        const paragraphs = [];

        // Пропускаем скрытые элементы и футер
        const elements = Array.from(doc.querySelectorAll('p')).filter(p => {
            const isHidden = (
                p.closest('[style*="display: none"]') ||
                p.closest('[style*="max-height: 0px"]') ||
                (p.style.display === "none") ||
                (p.style.maxHeight === "0px")
            );
            const isFooter = p.querySelector('a[href*="UNSUBSCRIBE_URL"]') ||
                  p.textContent.includes('Поддержка 24/7') ||
                  p.textContent.includes('Правила и условия') ||
                  p.textContent.includes('Конфиденциальность');
            return !isHidden && !isFooter;
        });

        console.log(`[SpinBounty] Найдено ${elements.length} элементов <p> для ${langCode}`);
        elements.forEach((el, index) => {
            console.log(`[SpinBounty] Элемент <p> ${index}: ${el.outerHTML}`);
        });

        let i = 0;
        while (i < elements.length) {
            const p = elements[i];
            // Проверяем, является ли это заголовком: <p> с <span class="header_text"> с font-weight: bold и font-size: 36px
            const span = p.querySelector('span.header_text');
            let isHeader = false;
            if (span) {
                const style = span.getAttribute('style') || '';
                const hasBold = style.match(/font-weight:\s*(bold|700)/i);
                const hasFontSize = style.match(/font-size:\s*36px/i);
                if (hasBold && hasFontSize) {
                    isHeader = true;
                }
            }
            const text = htmlToPlainText(span ? span.innerHTML : p.innerHTML);

            if (isHeader && text.length > 10) {
                let header = text;
                i++;
                // Ищем следующий <p> внутри <div class="pm_20">, который не является заголовком
                let paragraphText = "";
                while (i < elements.length) {
                    const nextP = elements[i];
                    const nextSpan = nextP.querySelector('span.header_text');
                    let nextIsHeader = false;
                    if (nextSpan) {
                        const nextStyle = nextSpan.getAttribute('style') || '';
                        const nextHasBold = nextStyle.match(/font-weight:\s*(bold|700)/i);
                        const nextHasFontSize = nextStyle.match(/font-size:\s*36px/i);
                        if (nextHasBold && nextHasFontSize) {
                            nextIsHeader = true;
                        }
                    }
                    if (!nextIsHeader && nextP.closest('div.pm_20')) {
                        // Сохраняем форматирование <strong> в тексте
                        let formattedText = "";
                        const childNodes = nextP.childNodes;
                        childNodes.forEach(node => {
                            if (node.nodeType === Node.TEXT_NODE) {
                                formattedText += node.textContent;
                            } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'span' &&
                                       (node.style.fontWeight === "bold" || node.style.fontWeight === "700")) {
                                formattedText += `<strong>${htmlToPlainText(node.innerHTML)}</strong>`;
                            }
                        });
                        paragraphText = formattedText.trim();
                        console.log(`[SpinBounty] Добавлен текст для заголовка ${header} в ${langCode}: ${paragraphText.substring(0, 50)}...`);
                        i++;
                        break;
                    }
                    i++;
                }

                paragraphs.push({
                    header: header,
                    text: paragraphText || "Текст отсутствует"
                });
                console.log(`[SpinBounty] Добавлен абзац: header=${header}, text=${paragraphText || "Текст отсутствует"}`);
            } else {
                i++;
            }
        }

        // Fallback: если ничего не найдено, пытаемся извлечь абзацы без строгой структуры
        if (paragraphs.length === 0) {
            console.warn(`[SpinBounty] Не найдено абзацев с ожидаемой структурой для ${langCode}. Используем fallback.`);
            let tempParagraphs = [];
            let currentHeader = null;
            let currentText = [];

            elements.forEach(p => {
                const span = p.querySelector('span.header_text');
                let isHeader = false;
                if (span) {
                    const style = span.getAttribute('style') || '';
                    const hasBold = style.match(/font-weight:\s*(bold|700)/i);
                    const hasFontSize = style.match(/font-size:\s*36px/i);
                    if (hasBold && hasFontSize) {
                        isHeader = true;
                    }
                }
                const text = htmlToPlainText(span ? span.innerHTML : p.innerHTML);

                if (isHeader && text.length > 10 && text.length < 100) { // Заголовок обычно короткий
                    if (currentHeader || currentText.length > 0) {
                        tempParagraphs.push({
                            header: currentHeader,
                            text: currentText.join(' ').trim() || "Текст отсутствует"
                        });
                    }
                    currentHeader = text;
                    currentText = [];
                } else if (p.closest('div.pm_20')) {
                    let formattedText = "";
                    const childNodes = p.childNodes;
                    childNodes.forEach(node => {
                        if (node.nodeType === Node.TEXT_NODE) {
                            formattedText += node.textContent;
                        } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'span' &&
                                   (node.style.fontWeight === "bold" || node.style.fontWeight === "700")) {
                            formattedText += `<strong>${htmlToPlainText(node.innerHTML)}</strong>`;
                        }
                    });
                    currentText.push(formattedText.trim());
                }
            });

            // Добавляем последний абзац, если он есть
            if (currentHeader || currentText.length > 0) {
                tempParagraphs.push({
                    header: currentHeader,
                    text: currentText.join(' ').trim() || "Текст отсутствует"
                });
            }

            if (tempParagraphs.length > 0) {
                paragraphs.push(...tempParagraphs);
                console.log(`[SpinBounty] Fallback: извлечено ${tempParagraphs.length} абзацев.`);
            } else {
                const allText = htmlToPlainText(doc.body.innerHTML);
                if (allText) {
                    paragraphs.push({ header: null, text: allText });
                    console.log(`[SpinBounty] Fallback: извлечён текст: ${allText.substring(0, 50)}...`);
                }
            }
        }

        console.log(`[extractParagraphsSpinBounty] Извлечено абзацев: ${paragraphs.length}`);
        paragraphs.forEach((p, index) => {
            console.log(`[extractParagraphsSpinBounty] Абзац ${index + 1}: header=${p.header}, text=${p.text}`);
        });
        return paragraphs;
    }

    function normalizePlaceholders(text) {
        return text
            .replace(/(?<=[а-яА-Яa-zA-Z0-9>])(<strong>)?\[CURRENCY_HTML/gi, ' $1[CURRENCY_HTML') // вставляет пробел перед валютой, даже если она в <strong>
            .replace(/<strong>\s*(?=\[CURRENCY_HTML)/gi, '<strong>') // удаляет лишний пробел после <strong>
            .replace(/\[USERNAME_RU:%name_ru%/gi, '[USER:%user_name%')
            .replace(/\[USERNAME_RU: %name_ru%/gi, '[USER:%user_name%')
            .replace(/\[USERNAME_RU:¡%name_ru%/gi, '¡[USER:%user_name%')
            // Не добавляем второй перенос, если после точки с запятой уже стоит <br>.
            .replace(/;(?!\s*(?:<\/br>|<br\s*\/?>))/gi, ';</br>');
    }



    // Шаг 7: Форматирование вывода
    function formatOutput(data, mode, langCode, project) {
        console.log(`[formatOutput] Форматирование для lang ${langCode}, mode ${mode}`);
        const randInt = Math.floor(Math.random() * EMOJI_LIST.length);
        const selectedEmoji = EMOJI_LIST[randInt] || '🎉';
        const errorMessages = ["Текст отсутствует", "Контейнер текста не найден", "Текст <p> не найден", "Текст не найден"];
        let outputHtml = "";

        const formatSingleParagraph = (p) => {
            let paragraphOutput = "";
            let cleanHeader = p.header ? p.header.replace(/<\/?strong>/g, "").trim() : "";
            cleanHeader = cleanHeader.replace(/\[USERNAME_RU:%name_ru%(, г| Г)?\]/gi, "[USER:%user_name%]");
            cleanHeader = cleanHeader.replace(/\[USERNAME_RU:%name_ru%(, н| Н)?\]/gi, "[USER:%user_name%]");
            const formattedHeader = cleanHeader ? `${selectedEmoji} <strong>${cleanHeader}</strong> ${selectedEmoji}` : "";
            if (formattedHeader) paragraphOutput += formattedHeader;

            let currentText = p.text;
            if (currentText && !errorMessages.includes(currentText)) {
                currentText = currentText.replace(/\[USERNAME_RU:%name_ru%(, г| Г)?\]/gi, "[USER:%user_name%]");
                currentText = currentText.replace(/\[USERNAME_RU:%name_ru%(, н| Н)?\]/gi, "[USER:%user_name%]");
                currentText = currentText.replaceAll(LIST_EMOJI_TOKEN, LIST_EMOJI);
                paragraphOutput += formattedHeader ? `<br><br>${currentText}` : currentText;
            } else if (formattedHeader) {
                paragraphOutput += `<br><br>Текст отсутствует`;
            } else if (currentText && !errorMessages.includes(currentText)) {
                currentText = currentText.replace(/\[USERNAME_RU:%name_ru%(, г| Г)?\]/gi, "[USER:%user_name%]");
                currentText = currentText.replace(/\[USERNAME_RU:%name_ru%(, н| Н)?\]/gi, "[USER:%user_name%]");
                paragraphOutput = currentText;
            }
            return paragraphOutput;
        };

        if (mode === "all") {
            const { paragraphs } = data;
            const formattedItems = [];
            if (paragraphs && paragraphs.length > 0) {
                paragraphs.forEach(p => {
                    const formattedP = formatSingleParagraph(p);
                    if (formattedP) formattedItems.push(formattedP);
                });
                outputHtml = formattedItems.join('<br><br>');
                console.log(`[formatOutput] Отформатировано ${formattedItems.length} абзацев для режима 'all'.`);
            } else {
                outputHtml = "Нет абзацев для отображения.";
            }
        } else {
            outputHtml = formatSingleParagraph(data);
            if (!outputHtml) {
                console.warn(`[formatOutput] Одиночный абзац (mode ${mode}) пустой.`);
                outputHtml = `Абзац ${mode} не найден в источнике.`;
            }
        }

        outputHtml = normalizePlaceholders(outputHtml).replace(/ /g, ' ');
        console.log(`[formatOutput] Итоговый вывод (длина: ${outputHtml.length} символов, язык: ${langCode}): ${outputHtml}`);
        return outputHtml;
    }

    // Шаг 8: Создание формы
    function createForm(brandId) {
        console.log("[createForm] Создание интерфейса формы");
        const container = document.querySelector('div.panel-body');
        if (!container) {
            console.error("[createForm] Контейнер div.panel-body не найден. Повторная попытка...");
            setTimeout(() => createForm(brandId), 2000);
            return null;
        }
        const oldForm = document.getElementById('telegramForm');
        if (oldForm) oldForm.remove();

        const formDiv = document.createElement('div');
        formDiv.id = 'telegramForm';
        formDiv.innerHTML = `
            <label for="emailUrl" class="form-label">URL email-шаблона:</label>
            <input type="text" id="emailUrl" class="form-input" placeholder="Введите URL email-шаблона" />
            <select id="paragraphSelect" class="form-select" name="paragraphMode">
                <option value="1">Абзац 1</option>
                <option value="2">Абзац 2</option>
                <option value="3">Абзац 3</option>
                <option value="all">Все абзацы</option>
            </select>
            <button id="processButton" class="form-button">Копировать</button>
        `;
        container.insertBefore(formDiv, container.firstChild);
        console.log("[createForm] Новая форма добавлена");

        const config = BRAND_CONFIG[brandId] || BRAND_CONFIG['37'];
        const buttonColor = config.buttonColor;
        const hoverColor = config.hoverColor;
        const textColor = config.textColor;
        const buttonText = config.buttonText;

        GM_addStyle(`
            #telegramForm { display: flex; flex-wrap: wrap; align-items: center; gap: 15px; max-width: 800px; margin: 25px auto; padding: 20px; background-color: #ffffff; border: 1px solid #e0e0e0; border-radius: 8px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08); font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
            #telegramForm .form-label { font-weight: 600; color: #333; margin-right: 5px; flex-shrink: 0; }
            #telegramForm .form-input, #telegramForm .form-select { flex-grow: 1; padding: 10px 12px; border: 1px solid #ced4da; border-radius: 5px; font-size: 14px; min-width: 180px; transition: border-color 0.2s ease-in-out, box-shadow 0.2s ease-in-out; }
            #telegramForm .form-input:focus, #telegramForm .form-select:focus { outline: none; border-color: #86b7fe; box-shadow: 0 0 0 0.2rem rgba(13, 110, 253, 0.25); }
            #telegramForm .form-select { background-color: white; cursor: pointer; }
            #telegramForm .form-button { padding: 10px 20px; background-color: ${buttonColor}; color: ${textColor}; border: none; border-radius: 5px; cursor: pointer; font-size: 14px; font-weight: 500; transition: background-color 0.2s ease-in-out, transform 0.1s ease, box-shadow 0.2s ease; flex-shrink: 0; box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1); }
            #telegramForm .form-button:disabled { background-color: #cccccc; color: #666666; cursor: not-allowed; box-shadow: none; transform: none; }
            #telegramForm .form-button:hover:not(:disabled) { background-color: ${hoverColor}; box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15); transform: translateY(-1px); }
            #telegramForm .form-button:active:not(:disabled) { transform: translateY(0px); box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.15); }
        `);

        const processButton = formDiv.querySelector('#processButton');
        if (processButton) {
            processButton.textContent = buttonText;
            processButton.addEventListener('click', () => {
                const urlInput = formDiv.querySelector('#emailUrl');
                const paragraphSelect = formDiv.querySelector('#paragraphSelect');
                if (!urlInput || !paragraphSelect) {
                    console.error("[createForm] Не найдены элементы формы: URL или выбор абзаца");
                    alert("Ошибка: Не найдены элементы формы.");
                    return;
                }
                const url = urlInput.value.trim();
                const mode = paragraphSelect.value;
                if (!url) {
                    alert("Пожалуйста, введите URL email-шаблона.");
                    urlInput.focus();
                    return;
                }
                try {
                    new URL(url);
                } catch (_) {
                    alert("Пожалуйста, введите корректный URL.");
                    urlInput.focus();
                    return;
                }

                console.log(`[Main] Начало обработки. URL: ${url}, Режим: ${mode}`);
                processButton.disabled = true;
                processButton.textContent = 'Обработка...';
                copyParagraph(url, mode, processButton, buttonText);
            });
            console.log("[createForm] Обработчик для кнопки 'Копировать' добавлен");
        } else {
            console.error("[createForm] Кнопка #processButton не найдена");
        }
        return formDiv;
    }

    // Шаг 9: Основная функция обработки
    function copyParagraph(url, mode, processButton, originalButtonText) {
        console.log(`[Main] Загрузка: ${url} через GM_xmlhttpRequest. Режим: ${mode}`);
        let errorsOccurred = false;
        const currentBrandId = document.querySelector('select[name="brand_id"]')?.value || document.querySelector('input[name="brand_id"]')?.value || '37';
        const currentConfig = BRAND_CONFIG[currentBrandId] || BRAND_CONFIG['37'];

        // Проверяем доступность GM_xmlhttpRequest
        if (typeof GM_xmlhttpRequest !== 'function') {
            console.error("[Main] GM_xmlhttpRequest не определён! Невозможно выполнить запрос.");
            alert("Критическая ошибка: GM_xmlhttpRequest не доступен. Проверьте настройки менеджера скриптов.");
            handleFinally();
            return;
        }

        GM_xmlhttpRequest({
            method: "GET",
            url: url,
            timeout: 15000,
            onload: function(response) {
                let updatedCount = 0;
                if (response.status >= 200 && response.status < 300) {
                    console.log('[Main] Страница успешно загружена.');
                    try {
                        const htmlText = response.responseText;
                        const parser = new DOMParser();
                        const doc = parser.parseFromString(htmlText, "text/html");

                        const project = getProject(doc);
                        console.log(`[Main] Определён проект: ${project}`);
                        const brandId = Object.keys(BRAND_CONFIG).find(key => BRAND_CONFIG[key].projectName === project) || '37';
                        const config = BRAND_CONFIG[brandId] || BRAND_CONFIG['37'];
                        const emailLangs = detectEmailLangs(doc);
                        const tgLangs = detectTelegramLangsOnPage();
                        let supportedLangs = intersect(emailLangs, tgLangs);
                        // Preserve target IDs and match equivalent Arabic locales independently.
                        for (const lang of tgLangs) {
                            if (isArabicLang(lang) && emailLangs.some(isArabicLang) && !supportedLangs.includes(lang)) supportedLangs.push(lang);
                        }

                        if (!supportedLangs.length) supportedLangs = tgLangs.length ? tgLangs : emailLangs;
                        if (!supportedLangs.length) console.warn('[LangDetect] Не удалось определить языки ни в источнике, ни на странице.');

                        console.log('[LangDetect] email=', emailLangs, 'tg=', tgLangs, 'using=', supportedLangs);
                        console.log(`[Main] Обработка проекта '${project}' (ID: ${brandId}), Языки для обработки: ${supportedLangs.join(', ')}`);

                        supportedLangs.forEach(lang => {
                            try {
                                // Получаем HTML-контент
                                let rawHtmlContent = "";
                                const sourceTextareaSelector = `textarea#html_email_${lang}`;
                                const sourceTextarea = doc.querySelector(sourceTextareaSelector) ||
                                    (isArabicLang(lang) ? Array.from(doc.querySelectorAll('textarea[id^="html_email_"]')).find(field =>
                                        isArabicLang(field.id.slice('html_email_'.length))) : null);
                                if (sourceTextarea) {
                                    rawHtmlContent = (sourceTextarea.value || sourceTextarea.innerHTML || "").trim();
                                } else {
                                    console.warn(`[Main][${lang}] Селектор '${sourceTextareaSelector}' не найден.`);
                                    if (lang !== 'ru') {
                                        const ruSourceTextarea = doc.querySelector('textarea#html_email_ru');
                                        if (ruSourceTextarea) {
                                            rawHtmlContent = (ruSourceTextarea.value || ruSourceTextarea.innerHTML || "").trim();
                                            console.log(`[Main][${lang}] Используем контент 'ru' как fallback.`);
                                        } else {
                                            console.warn(`[Main][${lang}] Fallback 'ru' также не найден.`);
                                        }
                                    }
                                }

                                if (!rawHtmlContent) {
                                    console.warn(`[Main][${lang}] Контент не найден. Пропускаем.`);
                                    return;
                                }

                                // Для каждого языка берём CTA из его email-контента
                                // и заполняем поле кнопки в соответствующей TG-вкладке.
                                const emailButtonTexts = extractEmailButtonTexts(rawHtmlContent);
                                const selectedButtonIndex = mode === 'all' ? 0 : Math.max(parseInt(mode, 10) - 1, 0);
                                const selectedButtonText = emailButtonTexts[selectedButtonIndex];
                                if (selectedButtonText) {
                                    setTelegramButtonText(selectedButtonText, lang);
                                } else {
                                    console.warn(`[ButtonText][${lang}] CTA для режима '${mode}' не найдена; текущее значение оставлено без изменений.`);
                                }

                                // Извлекаем абзацы
                                let paragraphs;
                                if (project === "viks") {
                                    paragraphs = extractParagraphsViks(rawHtmlContent, lang);
                                } else if (project === "supercat") {
                                    paragraphs = extractParagraphsSuperCat(rawHtmlContent, lang);
                                } else if (project === "allright") {
                                    paragraphs = extractParagraphsAllright(rawHtmlContent, lang);
                                } else if (project === "slottyway") {
                                    paragraphs = extractParagraphsSlottyway(rawHtmlContent, lang);
                                } else if (project === "spinamba") {
                                    paragraphs = extractParagraphsSpinamba(rawHtmlContent, lang);
                                } else if (project === "luckybird") {
                                    paragraphs = extractParagraphsLuckyBird(rawHtmlContent, lang);
                                } else if (project === "spinbounty") {
                                    paragraphs = extractParagraphsSpinBounty(rawHtmlContent, lang);
                                } else {
                                    console.warn(`[Main][${lang}] Используем базовое извлечение абзацев для проекта '${project}'.`);
                                    const tempDiv = document.createElement('div');
                                    tempDiv.innerHTML = rawHtmlContent;
                                    const pTags = tempDiv.querySelectorAll('p');
                                    if (pTags.length > 0) paragraphs = Array.from(pTags).map(p => ({ header: null, text: htmlToPlainText(p.innerHTML) }));
                                    else paragraphs = [{ header: null, text: htmlToPlainText(rawHtmlContent) }];
                                }

                                if (!paragraphs || paragraphs.length === 0) {
                                    console.warn(`[Main][${lang}] Абзацы не извлечены. Пропускаем.`);
                                    return;
                                }

                                // Форматируем выбранные абзацы
                                let outputHtml;
                                if (mode === "all") {
                                    outputHtml = formatOutput({ paragraphs: paragraphs }, "all", lang, project);
                                } else {
                                    const paragraphNum = parseInt(mode);
                                    const paragraphIndex = paragraphNum - 1;
                                    if (paragraphs[paragraphIndex]) {
                                        outputHtml = formatOutput(paragraphs[paragraphIndex], "single", lang, project);
                                    } else {
                                        console.error(`[Main][${lang}] Запрошенный абзац ${mode} не найден (извлечено ${paragraphs.length}).`);
                                        outputHtml = `Абзац ${mode} не найден в источнике.`;
                                        errorsOccurred = true;
                                    }
                                }

                                // Вставляем в CKEditor
                                const editor = CKEDITOR.instances[`text_${lang}`];
                                if (editor) {
                                    if (isArabicLang(lang)) {
                                        const direction = () => {
                                            const editingSurface = editor.editable?.();
                                            editingSurface?.setAttribute('dir', 'rtl');
                                            editingSurface?.setStyle?.('text-align', 'right');
                                        };
                                        direction();
                                        editor.setData(outputHtml, { callback: direction });
                                    } else editor.setData(outputHtml);
                                    console.log(`[Main][${lang}] Результат (режим: ${mode}) вставлен в CKEditor.`);
                                    updatedCount++;
                                } else {
                                    console.error(`[Main][${lang}] Экземпляр CKEditor не найден.`);
                                    errorsOccurred = true;
                                }

                            } catch (langError) {
                                console.error(`[Main][${lang}] Ошибка обработки языка:`, langError);
                                errorsOccurred = true;
                            }
                        });

                        // Устанавливаем brand_id (если нужно)
                        const brandIdSelect = document.querySelector('select[name="brand_id"]');
                        if (brandIdSelect && brandId && brandIdSelect.value !== brandId) {
                            brandIdSelect.value = brandId;
                            console.log(`[Main] Установлен brand_id в select: ${brandId}`);
                            brandIdSelect.dispatchEvent(new Event('change', { bubbles: true }));
                        }

                        // Итоговое сообщение
                        if (!errorsOccurred && updatedCount > 0) {
                            console.log(`[Main] Копирование успешно завершено для ${updatedCount} языков.`);
                            if (processButton) processButton.style.backgroundColor = '#90ee90';
                            setTimeout(() => { if (processButton) processButton.style.backgroundColor = config.buttonColor; }, 1500);
                        } else if (updatedCount === 0) {
                            console.warn("[Main] Обработка завершена, но контент не обновлён.");
                            alert("Внимание: Не удалось найти контент для копирования.");
                        } else {
                            console.warn("[Main] Копирование завершено, но возникли ошибки.");
                            alert("Внимание: Возникли ошибки при копировании. Проверьте консоль (F12).");
                            if (processButton) processButton.style.backgroundColor = '#ffcccb';
                            setTimeout(() => { if (processButton) processButton.style.backgroundColor = config.buttonColor; }, 2500);
                        }

                    } catch (parseError) {
                        console.error('[Main] Ошибка парсинга HTML:', parseError);
                        alert(`Ошибка обработки загруженной страницы: ${parseError.message}`);
                        errorsOccurred = true;
                    }
                } else {
                    console.error('[Main] Ошибка HTTP при загрузке страницы:', response.status, response.statusText);
                    alert(`Ошибка загрузки ${url}. Статус: ${response.status}`);
                    errorsOccurred = true;
                }
                handleFinally();
            },
            onerror: function(error) {
                console.error('[Main] Ошибка сети при загрузке страницы:', error);
                alert(`Ошибка сети при запросе к ${url}.`);
                errorsOccurred = true;
                handleFinally();
            },
            ontimeout: function() {
                console.error('[Main] Таймаут при загрузке страницы.');
                alert(`Таймаут при запросе к ${url}.`);
                errorsOccurred = true;
                handleFinally();
            }
        });

        function handleFinally() {
            if (processButton) {
                processButton.disabled = false;
                processButton.textContent = originalButtonText || 'Копировать';
                processButton.style.backgroundColor = currentConfig.buttonColor;
            }
            console.log("[Main] Обработка завершена.");
        }
    }

    // Шаг 10: Инициализация
    function initialize() {
        console.log("[initialize] Инициализация скрипта Club Telegram v4.7");

        const setupForm = () => {
            const container = document.querySelector('div.panel-body');
            if (container) {
                console.log("[initialize] Контейнер 'div.panel-body' найден.");
                let currentBrandId = document.querySelector('select[name="brand_id"]')?.value || document.querySelector('input[name="brand_id"]')?.value || '37';
                console.log(`[initialize] Используется Brand ID для стилизации формы: ${currentBrandId}`);
                createForm(currentBrandId);
                return true;
            }
            return false;
        };

        if (document.readyState === 'interactive' || document.readyState === 'complete') {
            if (setupForm()) return;
        } else {
            document.addEventListener('DOMContentLoaded', () => { if (setupForm()) return; });
        }

        console.log("[initialize] Контейнер не найден сразу, запускаем MutationObserver и интервал.");
        let observer = null;
        let checkInterval = null;
        let intervalCheckCount = 0;
        const maxIntervalChecks = 15;

        const stopMonitoring = () => {
            if (observer) { observer.disconnect(); observer = null; console.log("[initialize] MutationObserver остановлен."); }
            if (checkInterval) { clearInterval(checkInterval); checkInterval = null; console.log("[initialize] Интервал проверки остановлен."); }
        };

        observer = new MutationObserver((mutations, obs) => {
            if (document.querySelector('div.panel-body')) {
                console.log("[MutationObserver] Обнаружено изменение DOM, div.panel-body найден.");
                if (setupForm()) { stopMonitoring(); }
            }
        });

        observer.observe(document.body || document.documentElement, { childList: true, subtree: true });

        checkInterval = setInterval(() => {
            intervalCheckCount++;
            if (document.getElementById('telegramForm')) { stopMonitoring(); return; }
            if (setupForm()) { console.log("[IntervalCheck] Форма создана через интервал."); stopMonitoring(); }
            else if (intervalCheckCount >= maxIntervalChecks) {
                stopMonitoring();
                console.warn(`[initialize] Не удалось найти контейнер div.panel-body за ${maxIntervalChecks} секунд.`);
            }
        }, 1000);
    }

    // Запуск инициализации
    initialize();

})();