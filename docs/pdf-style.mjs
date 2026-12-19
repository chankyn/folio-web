// PDF.js 5.6.205 (Apache-2.0) is served locally, including its worker.
import { getDocument, GlobalWorkerOptions } from './vendor/pdfjs/pdf.min.mjs';
GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

export async function styledLines(data) {
    const task = getDocument({ data, fontExtraProperties: true, disableFontFace: true,
        isEvalSupported: false, useSystemFonts: true, verbosity: 0 });
    const timer = setTimeout(() => task.destroy().catch(() => {}), 60000);
    try {
        const pdf = await task.promise;
        const lines = [];
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            await page.getOperatorList();
            const content = await page.getTextContent();
            let runs = [], y, right;
            function flush() {
                const text = runs.map(run => run.text).join('').trim();
                if (text) {
                    const words = runs.filter(run => run.text.trim());
                    if (words.length > 1 && /^\(?[a-j][).:-]$/i.test(words[0].text.trim())) words.shift();
                    lines.push({ text, italic: words.every(r => r.italic), bold: words.every(r => r.bold) });
                }
                runs = [];
            }
            for (const item of content.items) {
                if (typeof item.str !== 'string') continue;
                const [, , shear, , x, baseline] = item.transform;
                if (runs.length && Math.abs(y - baseline) > Math.max(2, item.height * .45)) flush();
                if (item.str) {
                    const font = page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName) : {};
                    const space = runs.length && x - right > item.height * .18 && !/\s$/.test(runs.at(-1).text);
                    runs.push({ text: (space ? ' ' : '') + item.str,
                        italic: !!font.italic || /italic|oblique|kursiv/i.test(font.name || '') ||
                            (item.height > 0 && Math.abs(shear / item.height) > .12 && !item.transform[1]),
                        bold: !!font.bold || /bold/i.test(font.name || '') });
                    y = baseline;
                    right = x + item.width;
                }
                if (item.hasEOL) flush();
            }
            flush();
            page.cleanup();
        }
        return lines;
    } finally {
        clearTimeout(timer);
        await task.destroy();
    }
}

// Keep vector marks, colours and highlights from the original extractor.
// Repeated identical answers are paired in order, never by a global text match.
export function mergeStyles(original, styled) {
    if (!original.length) return styled;
    const key = text => text.replace(/\x03ç|Â¿/g, '¿').replace(/\x03æ/g, '?')
        .normalize('NFKC').replace(/[\s\u00ad\u200b]/g, '');
    const lookup = new Map();
    for (const line of styled) {
        const k = key(line.text);
        if (!lookup.has(k)) lookup.set(k, []);
        lookup.get(k).push(line);
    }
    const seen = new Map();
    return original.map((row, i) => {
        const k = key(row.text);
        const index = seen.get(k) || 0;
        seen.set(k, index + 1);
        let match = lookup.get(k)?.[index];
        if (!match && original.length === styled.length && /[\x00-\x08\ufffd]/.test(row.text))
            match = styled[i];
        if (!match) return row;
        return { ...row, text: match.text, italic: row.italic || match.italic, bold: row.bold || match.bold };
    });
}
