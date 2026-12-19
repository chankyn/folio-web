'use strict';
const FolioImport = (() => {
    const normalize = s => String(s || '').replace(/\u00a0/g, ' ').trim();
    // Some PDF fonts emit two bytes per punctuation glyph. Never replace
    // standalone ç or æ in names or foreign-language questions.
    function cleanLine(text) {
        return normalize(text).replace(/\x03ç|Â¿/g, '¿').replace(/\x03æ/g, '?')
            .replace(/\u00ad/g, '').replace(/[\u200b\ufeff]/g, '');
    }
    function marker(text, prefixOnly = false) {
        const n = normalize(text);
        const start = /^(?:[✓✔☑☒●◉⦿★*]|\[x\])\s*/i;
        const end = /\s*(?:[✓✔☑☒●◉⦿★]|\[(?:correcta?|correct|x)\]|\((?:correcta?|correct)\))$/i;
        const body = n.replace(start, '');
        return { marked: start.test(n) || (!prefixOnly && end.test(n)),
            text: (prefixOnly ? body : body.replace(end, '')).trim() };
    }
    const optionLabel = /^(?:\(([a-j])\)|([a-j])\s*(?:[.):]|[-–—]))\s*(.+)$/i;
    function parseLines(lines) {
        const out = [], raws = lines.map(x => typeof x === 'string'
            ? { text: cleanLine(x) } : { ...x, text: cleanLine(x.text) }).filter(x => x.text);
        // A restart at A distinguishes a new prompt from a wrapped answer.
        function beforeOptions(index) {
            const next = marker(raws[index + 1]?.text).text.match(optionLabel);
            return next && (next[1] || next[2]).toUpperCase() === 'A';
        }
        const keyMap = new Map();
        let inKey = false;
        for (const row of raws) {
            const t = normalize(row.text);
            if (/^(?:solucionario|plantilla de respuestas|clave de respuestas|answer key|soluciones|respuestas correctas)\b\s*[:\-]?/i.test(t))
                inKey = true;
            if (!inKey)
                continue;
            const pairs = [...t.matchAll(/(?:^|[\s,;])(?:pregunta\s*)?(\d{1,5})\s*[.)\-:]?\s*[-:=]\s*([A-J])(?=$|[\s,;])/gi)];
            for (const m of pairs)
                keyMap.set(Number(m[1]), m[2].toUpperCase());
        }
        let q = null;
        function finish() {
            if (!q)
                return;
            if (q.text && q.options.length >= 2 && q.options.length <= 10) {
                let ranking = q.marks.map((marks, i) => ({ i, score: Math.max(...marks.map(x => x.score), 0), why: marks.map(x => x.why).join(', ') })).sort((a, b) => b.score - a.score), chosen = null, conflict = !!q.conflict;
                const key = q.key || keyMap.get(q.number);
                if (key) {
                    const i = q.labels.indexOf(key);
                    if (i >= 0) {
                        if (ranking[0]?.score >= 70 && ranking[0].i !== i)
                            conflict = true;
                        else
                            chosen = { i, score: 100, why: 'Clave explícita del documento' };
                    }
                }
                else if (ranking[0]?.score >= 42 && (ranking[1]?.score || 0) < ranking[0].score - 15)
                    chosen = ranking[0];
                const confidence = conflict || !chosen ? 'review' : chosen.score >= 80 ? 'high' : 'medium';
                out.push({ text: q.text.trim(), options: q.options, answer: chosen && !conflict ? chosen.i : -1, confidence, evidence: conflict ? 'Marcas contradictorias: confirma manualmente' : chosen ? 'Propuesta (' + (confidence === 'high' ? 'alta' : 'media') + '): ' + chosen.why : 'No hay una respuesta marcada inequívocamente. Revisión necesaria.' });
            }
            q = null;
        }
        function optSignals(r, marked) {
            const signals = [];
            if (marked)
                signals.push({ score: 95, why: 'Símbolo de respuesta correcta' });
            if (r.mark)
                signals.push({ score: 90, why: typeof r.mark === 'string' ? r.mark : 'Marca gráfica' });
            if (r.color)
                signals.push({ score: 75, why: 'Color distintivo' });
            if (r.highlight)
                signals.push({ score: 75, why: 'Resaltado' });
            if (r.italic)
                signals.push({ score: 44, why: 'Cursiva distintiva' });
            if (r.bold)
                signals.push({ score: 45, why: 'Negrita distintiva' });
            if (r.underline)
                signals.push({ score: 42, why: 'Subrayado distintivo' });
            return signals;
        }
        function pushOption(letter, text, signals) { if (q.labels.includes(letter)) {
            q.conflict = true;
            return;
        } q.labels.push(letter); q.options.push(text); q.marks.push(signals); }
        for (const [index, r] of raws.entries()) {
            let t = normalize(r.text);
            if (!t)
                continue;
            if (/^(?:solucionario|plantilla de respuestas|clave de respuestas|answer key|soluciones|respuestas correctas)\b/i.test(t)) {
                finish();
                break;
            }
            const initial = marker(t, true);
            t = initial.text;
            const key = t.match(/^(?:respuesta(?:\s+correcta)?|soluci[oó]n|correct\s+answer|answer\s+key|answer|clave)\s*[:=]\s*([A-J])\b/i);
            if (key && q) {
                q.key = key[1].toUpperCase();
                continue;
            }
            const question = t.match(/^(?:(?:pregunta|question)\s*)?(\d{1,5})\s*(?:[.)]\s*[-–—]?|[:–—-])\s*(.*)$/i)
                || t.match(/^(?:pregunta|question)\s+(\d{1,5})\s+(.*)$/i)
                || t.match(/^\((\d{1,5})\)\s*(.*)$/);
            if (question) {
                finish();
                q = { number: Number(question[1]), text: question[2], options: [], labels: [], marks: [], key: null };
                continue;
            }
            const option = t.match(optionLabel);
            const interrogative = /^¿|\?$/.test(t);
            const startsBlock = beforeOptions(index) || (interrogative &&
                (!q || [1, 2, 3].some(offset => beforeOptions(index + offset))));
            if (!option && (!q || q.options.length >= 2) && startsBlock) {
                finish();
                q = { number: NaN, text: t, options: [], labels: [], marks: [], key: null };
                continue;
            }
            if (q && option) {
                // Multiple options may share a paragraph. Only split on consecutive
                // labels, so a sentence ending in "A." is not an extra choice.
                const labels = [...t.matchAll(/(?:^|\s)(?:\(([a-j])\)|([a-j])\s*[).:–—-])\s*/gi)];
                const letter = m => (m[1] || m[2]).toUpperCase();
                if (labels.length > 1 && labels.every((m, i) =>
                    letter(m).charCodeAt(0) === letter(labels[0]).charCodeAt(0) + i)) {
                    labels.forEach((label, i) => {
                        const m = marker(t.slice(label.index + label[0].length, labels[i + 1]?.index));
                        pushOption(letter(label), m.text, optSignals({}, m.marked || (i === 0 && initial.marked)));
                    });
                } else {
                    const m = marker(option[3]);
                    pushOption(letter(option), m.text, optSignals(r, initial.marked || m.marked));
                }
                continue;
            }
            if (q) {
                if (q.options.length) {
                    const i = q.options.length - 1;
                    const continuation = marker(t);
                    q.options[i] += ' ' + continuation.text;
                    q.marks[i].push(...optSignals(r, initial.marked || continuation.marked));
                }
                else
                    q.text += (q.text ? ' ' : '') + t;
            }
        }
        finish();
        return out;
    }
    function tags(value) {
        const seen = new Set();
        const result = [];
        for (const raw of Array.isArray(value) ? value : [value]) {
            if (typeof raw !== 'string') continue;
            for (const word of raw.split(/[,;|\n]/)) {
                const tag = word.normalize('NFC').trim().replace(/\s+/g, ' ');
                const key = tag.toLocaleLowerCase('es');
                if (tag && !seen.has(key)) {
                    seen.add(key);
                    result.push(tag);
                }
            }
        }
        return result;
    }
    function exportCSV(bank) {
        const count = Math.max(2, bank.reduce((max, q) => Math.max(max, q.options.length), 0));
        const letters = Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i));
        const rows = [['Pregunta', ...letters, 'Correcta', 'Tema', 'Dificultad', 'Etiquetas', 'Explicación', 'Ancladas', 'Grupo de exclusión']];
        for (const q of bank) {
            rows.push([q.text, ...letters.map((_, i) => q.options[i]?.text || ''),
                letters[q.options.findIndex(o => o.id === q.correct)] || '', q.topic,
                q.difficulty, tags(q.tags).join(' | '), q.explanation || '',
                letters.filter((_, i) => q.options[i]?.pinned === true).join(' | '), q.exclusionGroup || '']);
        }
        // Escape spreadsheet formulas and preserve literal leading apostrophes.
        const cell = value => '"' + String(value).replace(/^(?='|\s*[=+@-]|[\t\r\n])/, "'").replace(/"/g, '""') + '"';
        return '\ufeff' + rows.map(row => row.map(cell).join(';')).join('\r\n') + '\r\n';
    }
    function parseCSV(text) {
        const sep = text.split(/\r?\n/, 1)[0].includes(';') ? ';' : ',';
        const rows = [];
        let row = [], field = '', quoted = false;
        for (let i = 0; i < text.length; i++) {
            const c = text[i];
            if (c === '"') {
                if (quoted && text[i + 1] === '"') {
                    field += '"';
                    i++;
                } else quoted = !quoted;
            } else if (!quoted && c === sep) {
                row.push(field);
                field = '';
            } else if (!quoted && (c === '\n' || c === '\r')) {
                if (c === '\r' && text[i + 1] === '\n') i++;
                rows.push([...row, field]);
                row = [];
                field = '';
            } else field += c;
        }
        if (field || row.length) rows.push([...row, field]);
        if (quoted) throw Error('CSV: hay comillas sin cerrar.');
        if (!rows.length) return [];
        const headers = rows.shift().map(x => normalize(x).toLowerCase());
        const column = pattern => headers.findIndex(h => pattern.test(h));
        const question = column(/^(pregunta|enunciado|question|text)$/);
        const key = column(/^(correcta|respuesta correcta|correct|answer|soluci[oó]n)$/);
        const topic = column(/^(tema|topic|categor[ií]a)$/);
        const level = column(/^(dificultad|difficulty|nivel)$/);
        const group = column(/^(grupo de exclusi[oó]n|exclusiongroup|exclusion group)$/);
        const labels = column(/^(etiquetas?|tags?)$/);
        const pins = column(/^(ancladas|fijas|pinned)$/);
        const explanation = column(/^(explicaci[oó]n|explanation|feedback)$/);
        const choices = [];
        headers.forEach((h, i) => {
            const m = h.match(/^(?:opci[oó]n\s*|respuesta\s*|option\s*)?([a-j]|10|[1-9])$/);
            if (m) choices.push({ i, pos: /^[a-j]$/.test(m[1]) ? m[1].charCodeAt(0) - 97 : Number(m[1]) - 1 });
        });
        choices.sort((a,b) => a.pos - b.pos);
        if (question < 0 || choices.length < 2 || new Set(choices.map(c => c.pos)).size !== choices.length)
            throw Error('CSV: incluye una columna Pregunta y opciones distintas de A a J.');
        const levels = { facil: 'Fácil', fácil: 'Fácil', easy: 'Fácil', media: 'Media', medio: 'Media',
            medium: 'Media', difícil: 'Difícil', dificil: 'Difícil', hard: 'Difícil' };
        const items = [];
        rows.forEach((row, i) => {
            const get = index => normalize(row[index]).replace(/^'(?='|\s*[=+@-]|[\t\r\n])/, '');
            if (!row.some(normalize)) return;
            const filled = choices.filter(c => get(c.i));
            if (!get(question) || filled.length < 2 || row.length > headers.length)
                throw Error('CSV: revisa la fila ' + (i + 2) + '.');
            const options = filled.map(c => get(c.i));
            const fixed = new Set(get(pins).toUpperCase().split(/[\s,;|]+/).filter(Boolean));
            const pinned = filled.map(c => fixed.has(String.fromCharCode(65 + c.pos)));
            if (pinned.filter(Boolean).length !== fixed.size)
                throw Error('CSV: revisa las letras ancladas en la fila ' + (i + 2) + '.');
            const k = get(key).toUpperCase();
            const answer = /^[A-J]$/.test(k) ? filled.findIndex(c => c.pos === k.charCodeAt(0) - 65)
                : options.findIndex(text => text.toUpperCase() === k);
            items.push({ text: get(question), options, pins: pinned, answer, topic: get(topic), tags: tags(get(labels)), exclusionGroup: get(group),
                explanation: get(explanation), difficulty: levels[get(level).toLowerCase()],
                evidence: answer >= 0 ? 'Clave CSV' : 'Clave no identificada' });
        });
        return items;
    }
    function parseHTML(html) { const d = new DOMParser().parseFromString(html, 'text/html'); d.querySelectorAll('script,style,iframe,object,svg').forEach(x => x.remove()); const lines = []; function walk(el) { if (el.nodeType !== 1)
        return; const tag = el.tagName; if (['P', 'LI', 'TD', 'H1', 'H2', 'H3', 'H4', 'DIV', 'TR'].includes(tag) && !el.querySelector('p,li,td,h1,h2,h3,h4,div,tr')) {
        const clones = [el, ...el.querySelectorAll('*')];
        let bold = clones.some(x => ['B', 'STRONG'].includes(x.tagName) || /bold|[7-9]00/.test(x.style.fontWeight)), color = clones.some(x => { let c = x.style.color || x.getAttribute('color') || ''; return c && !/^(black|#000(?:000)?|rgb\(0,\s*0,\s*0\))$/i.test(c); }), highlight = clones.some(x => x.tagName === 'MARK' || x.style.backgroundColor && x.style.backgroundColor !== 'transparent');
        const clone = el.cloneNode(true);
        clone.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
        for (const t of clone.textContent.split('\n'))
            lines.push({ text: t, bold, color, highlight });
        return;
    } for (const c of el.children)
        walk(c); } walk(d.body); if (!lines.length)
        return parseLines(d.body.textContent.split(/\r?\n/)); return parseLines(lines); }
    function parseFile(text, name) { if (/\.csv$/i.test(name))
        return parseCSV(text); if (/\.html?$/i.test(name))
        return parseHTML(text); return parseLines(text.replace(/^\ufeff/, '').split(/\r?\n/)); }
    return { parseLines, parseFile, tags, exportCSV };
})();
if (typeof module !== 'undefined')
    module.exports = FolioImport;
