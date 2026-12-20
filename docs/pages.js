'use strict';
// One page layout for editing, preview and printing. Page wrappers and
// numbering are transient and must never enter a saved Folio document.
const FolioPages = (() => {
    const size = s => { let pair = s.paper === 'letter' ? [816, 1056] : [793.7, 1122.52]; return s.orientation === 'landscape' ? pair.reverse() : pair; };
    function formatPageNumber(value, format = 'arabic') {
        const n = Number(value);
        if (!Number.isInteger(n) || n < 1)
            return String(value);
        if (format === 'roman-upper' || format === 'roman-lower') {
            if (n > 3999)
                return String(n);
            let remainder = n;
            const numerals = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
            let result = '';
            for (const [amount, numeral] of numerals) {
                while (remainder >= amount) {
                    result += numeral;
                    remainder -= amount;
                }
            }
            return format === 'roman-lower' ? result.toLowerCase() : result;
        }
        if (format === 'alpha-upper' || format === 'alpha-lower') {
            const base = format === 'alpha-upper' ? 65 : 97;
            let remainder = n, result = '';
            while (remainder) {
                remainder--;
                result = String.fromCharCode(base + remainder % 26) + result;
                remainder = Math.floor(remainder / 26);
            }
            return result;
        }
        return String(n);
    }
    function headerSettings(header) {
        const line = text => typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 48) : '';
        return {
            first: line(header?.first), second: line(header?.second),
            align: ['left', 'center', 'right'].includes(header?.align) ? header.align : 'left',
            scope: ['first', 'rest'].includes(header?.scope) ? header.scope : 'all',
            rule: header?.rule === true
        };
    }
    function pageHeader(header, number) {
        if ((header.scope === 'first' && number !== 1) || (header.scope === 'rest' && number === 1)) return '';
        return [header.first, header.second].filter(Boolean).join('\n');
    }
    function geometry(settings) {
        const [width, height] = size(settings);
        const padding = (Number(settings.margin) || 2.5) * 37.795;
        const gap = 25;
        return { width, height, padding, gap, innerWidth: width - 2 * padding,
            innerHeight: height - 2 * padding };
    }
    function blocks(editor) {
        return [...editor.childNodes].flatMap(node => {
            if (!node.matches?.('article.folio-preview-page')) return [node];
            return [...node.childNodes].flatMap(child =>
                child.matches?.('.folio-page-body') ? [...child.childNodes] : [child]);
        });
    }
    function flatten(editor) {
        const copy = document.createElement('div');
        for (const node of blocks(editor)) {
            const clone = node.cloneNode(true);
            const last = copy.lastElementChild;
            if (clone.hasAttribute?.('data-continuation') && last?.tagName === clone.tagName &&
                (!clone.classList.contains('exam-continuation') || last.matches('.exam-item'))) {
                if (clone.tagName === 'TABLE') {
                    const rows = last.tBodies[0] || last.createTBody();
                    for (const row of [...clone.rows]) rows.append(row);
                } else last.append(...clone.childNodes);
            } else {
                clone.removeAttribute?.('data-continuation');
                if (clone.classList?.contains('exam-continuation')) clone.classList.remove('exam-continuation');
                copy.append(clone);
            }
        }
        return copy;
    }
    function paginate(editor, settings, container, editable = false) {
        container.replaceChildren();
        const { width: w, height: h, padding: pad, innerWidth: innerW, innerHeight: innerH } = geometry(settings);
        const baseStyle = getComputedStyle(editor), font = baseStyle.fontFamily, fs = baseStyle.fontSize, line = Number(settings.spacing) || 1.15;
        const measure = document.createElement('div');
        measure.className = 'folio-page-body page-measure';
        measure.style.cssText = `position:fixed;left:-99999px;top:0;visibility:hidden;width:${innerW}px;height:auto;box-sizing:border-box;font-family:${font};font-size:${fs};line-height:${line};`;
        document.body.append(measure);
        let page = null, content = null, pages = 0, remaining = innerH;
        const header = headerSettings(settings.header);
        function newPage() {
            page = document.createElement('article');
            page.className = 'folio-preview-page';
            page.style.cssText = `width:${w}px;height:${h}px;--paper-height:${h}px;padding:${pad}px;`;
            content = document.createElement('div');
            content.className = 'folio-page-body';
            content.style.cssText = `height:${innerH}px;font-family:${font};font-size:${fs};line-height:${line};`;
            page.append(content);
            container.append(page);
            pages++;
            // Generated content stays outside the editable text and the saved HTML.
            const heading = pageHeader(header, pages);
            if (heading) {
                page.dataset.header = heading;
                page.style.setProperty('--header-inset', pad + 'px');
                page.style.setProperty('--header-align', header.align);
                if (header.rule) page.dataset.headerRule = '1';
            }
            if (settings.pageNumbers !== false)
                page.dataset.pageNumber = formatPageNumber(pages, settings.pageNumberFormat);
            remaining = innerH;
        }
        function height(node) { measure.replaceChildren(node.cloneNode(true)); const children = measure.firstChild; const computed = children && children.nodeType === 1 ? getComputedStyle(children) : null; const margin = computed ? (parseFloat(computed.marginTop) || 0) + (parseFloat(computed.marginBottom) || 0) : 0; return (children?.getBoundingClientRect().height || 0) + margin + 1; }
        function add(el, cost = height(el)) { content.append(el); remaining = Math.max(0, remaining - cost); }
        function slice(el, start, end) { const clone = el.cloneNode(true), range = document.createRange(), walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT); let off = 0, first = null, last = null, n; while (n = walker.nextNode()) {
            const len = n.nodeValue.length;
            if (!first && off + len > start)
                first = { n, at: start - off };
            if (off + len > end || end === el.textContent.length && off + len === end) {
                last = { n, at: end - off };
                break;
            }
            off += len;
        } if (!first || !last)
            return null;
        // Trim the copy so that even a fragment inside one styled span
        // retains all its ancestors. Keep the styles when saving.
        if (end < el.textContent.length) {
            range.selectNodeContents(clone);
            range.setStart(last.n, last.at);
            range.deleteContents();
        }
        if (start) {
            range.selectNodeContents(clone);
            range.setEnd(first.n, first.at);
            range.deleteContents();
        }
        return clone;
        }
        function splitText(el) { const t = el.textContent || ''; if (t.length < 2 || !el.querySelectorAll || t.length > 70000)
            return false; let pos = 0; while (pos < t.length) {
            if (remaining < 30)
                newPage();
            let lo = pos + 1, hi = t.length, fit = pos;
            while (lo <= hi) {
                let mid = (lo + hi) >> 1;
                const part = slice(el, pos, mid);
                if (part && height(part) <= remaining) {
                    fit = mid;
                    lo = mid + 1;
                }
                else
                    hi = mid - 1;
            }
            if (fit <= pos) {
                if (remaining >= innerH - 2) {
                    const rest = slice(el, pos, t.length);
                    if (rest)
                        add(rest);
                    return true;
                }
                newPage();
                continue;
            }
            if (fit < t.length) {
                let trimmed = fit;
                while (trimmed > pos + 1 && !/\s/.test(t[trimmed - 1]))
                    trimmed--;
                if (trimmed > pos + 8)
                    fit = trimmed;
            }
            const piece = slice(el, pos, fit);
            if (!piece)
                break;
            if (pos > 0) piece.setAttribute('data-continuation', '');
            add(piece);
            pos = fit;
            if (pos < t.length)
                newPage();
        } return pos >= t.length; }
        function place(el) {
            if (el.nodeType === 3) {
                if (!el.textContent.trim()) return;
                const p = document.createElement('p');
                p.textContent = el.textContent;
                el = p;
            }
            if (el.nodeType !== 1)
                return;
            if (el.getAttribute('data-pagebreak') === '1') {
                if (editable) content.append(el);
                newPage();
                return;
            }
            const cost = height(el);
            if (cost <= remaining) {
                add(el, cost);
                return;
            }
            const question = el.matches('.exam-item') && el.children.length > 1;
            if (cost <= innerH && !(question && settings.packPages === true)) {
                newPage();
                add(el, cost);
                return;
            }
            if (question) {
                // Keep the prompt with at least one answer whenever they fit
                // on a fresh sheet. Each answer remains an intact paragraph.
                if (remaining < innerH) {
                    const pair = el.cloneNode(false);
                    pair.append(el.children[0].cloneNode(true), el.children[1].cloneNode(true));
                    if (settings.packPages !== true || height(pair) > remaining) {
                        newPage();
                        if (cost <= innerH) {
                            add(el, cost);
                            return;
                        }
                    }
                }
                let part = el.cloneNode(false);
                for (const child of [...el.childNodes]) {
                    part.append(child);
                    if (height(part) > remaining && part.children.length > 1) {
                        child.remove();
                        add(part);
                        newPage();
                        part = el.cloneNode(false);
                        part.classList.add('exam-continuation');
                        part.setAttribute('data-continuation', '');
                        part.append(child);
                    }
                }
                add(part);
                return;
            }
            if (['P', 'DIV', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4'].includes(el.tagName) &&
                !el.querySelector('img,table,.folio-equation') && splitText(el))
                return;
            if (el.tagName === 'TABLE' && el.rows.length && el.children.length === 1 && el.tBodies.length === 1) {
                const table = el.cloneNode(false), tbody = document.createElement('tbody');
                table.append(tbody);
                for (const row of [...el.rows]) {
                    tbody.append(row.cloneNode(true));
                    if (height(table) > remaining) {
                        tbody.lastChild.remove();
                        if (tbody.childNodes.length) {
                            add(table.cloneNode(true));
                            tbody.replaceChildren();
                            table.setAttribute('data-continuation', '');
                        }
                        if (remaining < innerH) newPage();
                        tbody.append(row.cloneNode(true));
                    }
                }
                if (tbody.childNodes.length)
                    add(table);
                return;
            }
            if (remaining < innerH) newPage();
            add(el);
        }
        try {
            newPage();
            const source = editor.querySelector(':scope > .folio-preview-page') ? flatten(editor) : editor;
            for (const child of [...source.childNodes]) {
                place(child.cloneNode(true));
            }
            return pages;
        }
        finally {
            measure.remove();
        }
    }
    return { headerSettings, pageHeader, paginate, formatPageNumber, geometry, flatten, blocks };
})();
if (typeof module !== 'undefined')
    module.exports = FolioPages;
