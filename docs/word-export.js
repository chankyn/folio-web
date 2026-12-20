'use strict';

const FolioWord = (() => {
    const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const xml = value => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
    const attr = (node, name) => node.getAttribute?.(name) || '';
    const css = (node, name) => node.style?.getPropertyValue?.(name) || node.style?.[name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] || '';
    const children = node => Array.from(node?.childNodes || []);
    const hexColor = value => {
        const color = String(value || '').trim();
        if (/^#[0-9a-f]{6}$/i.test(color)) return color.slice(1).toUpperCase();
        const short = color.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
        if (short) return short.slice(1).map(part => part + part).join('').toUpperCase();
        const rgb = color.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
        return rgb && rgb.slice(1).every(part => Number(part) <= 255)
            ? rgb.slice(1).map(part => Number(part).toString(16).padStart(2, '0')).join('').toUpperCase() : '';
    };

    function runProperties(format) {
        const props = [];
        if (format.bold) props.push('<w:b/>');
        if (format.italic) props.push('<w:i/>');
        if (format.underline) props.push('<w:u w:val="single"/>');
        if (format.strike) props.push('<w:strike/>');
        if (format.vertAlign) props.push(`<w:vertAlign w:val="${format.vertAlign}"/>`);
        if (format.color) props.push(`<w:color w:val="${format.color}"/>`);
        if (format.highlight) props.push(`<w:shd w:val="clear" w:color="auto" w:fill="${format.highlight}"/>`);
        if (format.font) props.push(`<w:rFonts w:ascii="${xml(format.font)}" w:hAnsi="${xml(format.font)}"/>`);
        if (format.size) props.push(`<w:sz w:val="${format.size}"/><w:szCs w:val="${format.size}"/>`);
        return props.length ? `<w:rPr>${props.join('')}</w:rPr>` : '';
    }

    function run(text, format = {}) {
        return `<w:r>${runProperties(format)}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
    }

    function imageXml(node, state) {
        const match = attr(node, 'src').match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/);
        if (!match || match[2].length > 4194304 || state.images.length >= 50)
            return run(attr(node, 'alt') || '[image]');
        const index = state.images.length + 1;
        const extension = match[1] === 'jpeg' ? 'jpg' : 'png';
        const name = `image${index}.${extension}`;
        const relId = `rIdImage${index}`;
        const dimensions = state.dimensions.get(attr(node, 'src')) || {};
        const naturalWidth = Number(dimensions.width) || Number(attr(node, 'width')) || 600;
        const naturalHeight = Number(dimensions.height) || Number(attr(node, 'height')) || naturalWidth * 0.65;
        const requestedWidth = Number(attr(node, 'width')) || naturalWidth;
        const requestedHeight = Number(attr(node, 'height')) || requestedWidth * naturalHeight / naturalWidth;
        const scale = Math.min(1, 5943600 / (requestedWidth * 9525), 7772400 / (requestedHeight * 9525));
        const cx = Math.round(requestedWidth * 9525 * scale);
        const cy = Math.round(requestedHeight * 9525 * scale);
        state.images.push({ name, relId, extension, data: match[2] });
        const alt = xml(attr(node, 'alt'));
        return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${index}" name="${name}" descr="${alt}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${index}" name="${name}" descr="${alt}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    }

    function inline(node, format, state) {
        if (node.nodeType === 3)
            return node.nodeValue ? run(node.nodeValue, format) : '';
        if (node.nodeType !== 1)
            return '';
        const tag = node.tagName;
        if (tag === 'BR') return '<w:r><w:br/></w:r>';
        if (tag === 'IMG') return imageXml(node, state);
        if (tag === 'SPAN' && node.classList?.contains('folio-equation'))
            return run(attr(node, 'data-latex') || node.textContent || '', format);
        const next = { ...format };
        if (tag === 'B' || tag === 'STRONG' || /^(bold|[6-9]00)$/.test(css(node, 'font-weight'))) next.bold = true;
        if (tag === 'I' || tag === 'EM' || css(node, 'font-style') === 'italic') next.italic = true;
        if (tag === 'U' || /underline/.test(css(node, 'text-decoration') + css(node, 'text-decoration-line'))) next.underline = true;
        if (['S', 'STRIKE', 'DEL'].includes(tag) || /line-through/.test(css(node, 'text-decoration') + css(node, 'text-decoration-line'))) next.strike = true;
        if (tag === 'SUP') next.vertAlign = 'superscript';
        if (tag === 'SUB') next.vertAlign = 'subscript';
        const color = hexColor(css(node, 'color') || attr(node, 'color'));
        const highlight = hexColor(css(node, 'background-color'));
        if (color) next.color = color;
        if (highlight) next.highlight = highlight;
        next.font = css(node, 'font-family') || attr(node, 'face') || next.font;
        const fontSize = (css(node, 'font-size') || '').match(/^(\d+(?:\.\d+)?)(pt|px)$/);
        const legacySizes = [8, 10, 12, 14, 18, 24, 36];
        const points = fontSize ? Number(fontSize[1]) * (fontSize[2] === 'px' ? 0.75 : 1)
            : /^\d$/.test(attr(node, 'size')) ? legacySizes[Number(attr(node, 'size')) - 1] : 0;
        if (points > 0 && points <= 100) next.size = Math.round(points * 2);
        return children(node).map(child => inline(child, next, state)).join('');
    }

    function paragraph(node, state, options = {}) {
        const props = [];
        if (options.style) props.push(`<w:pStyle w:val="${options.style}"/>`);
        const align = options.align || css(node, 'text-align') || attr(node, 'align');
        if (['left', 'center', 'right', 'justify'].includes(align)) props.push(`<w:jc w:val="${align === 'justify' ? 'both' : align}"/>`);
        if (options.numId) {
            props.push(`<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${options.numId}"/></w:numPr>`);
            props.push(`<w:ind w:left="${options.left}" w:hanging="${options.hanging}"/>`);
        } else if (options.left !== undefined) {
            const hanging = options.hanging ? ` w:hanging="${options.hanging}"` : '';
            props.push(`<w:ind w:left="${options.left}"${hanging}/>`);
        } else if (options.indent) props.push(`<w:ind w:left="${options.indent}" w:right="${options.indent}"/>`);
        const marginBefore = options.spacingBefore ?? Math.round((Number.parseFloat(css(node, 'margin-top')) || 0) * 20);
        const marginAfter = options.spacingAfter ?? Math.round((Number.parseFloat(css(node, 'margin-bottom')) || 0) * 20);
        const line = options.line ?? (Number(state.settings.spacing) || 1.15);
        const spacing = [`w:line="${Math.round(line * 240)}"`, 'w:lineRule="auto"'];
        if (marginBefore) spacing.push(`w:before="${marginBefore}"`);
        if (marginAfter) spacing.push(`w:after="${marginAfter}"`);
        props.push(`<w:spacing ${spacing.join(' ')}/>`);
        if (options.rule) props.push('<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="808080"/></w:pBdr>');
        const pPr = props.length ? `<w:pPr>${props.join('')}</w:pPr>` : '';
        const body = children(node).map(child => inline(child, options.format || {}, state)).join('');
        return `<w:p>${pPr}${body || '<w:r><w:t></w:t></w:r>'}</w:p>`;
    }

    function questionBlock(item, state) {
        const paragraphs = children(item).filter(child => child.tagName === 'P');
        const continuation = item.classList?.contains('exam-continuation');
        const questionSize = Number.parseFloat(css(item, '--question-size')) || Number(state.settings.size) || 11;
        const fontTwips = questionSize * 20;
        const indentValue = (css(item, '--question-indent').match(/^-?\d+(?:\.\d+)?mm$/) || [])[0];
        const indentMm = indentValue ? Number.parseFloat(indentValue) : 0;
        const baseIndent = Math.round(Math.max(-10, Math.min(40, indentMm)) * 1440 / 25.4);
        const points = (property, fallback) => {
            const match = css(item, property).match(/^(\d+(?:\.\d+)?)pt$/);
            return match ? Math.round(Math.min(72, Number(match[1])) * 20) : fallback;
        };
        const optionGap = points('--option-gap', 0);
        const questionGap = points('--question-gap', 200);
        const lineValue = Number.parseFloat(css(item, '--answer-line'));
        const line = Number.isFinite(lineValue) ? Math.max(1, Math.min(2, lineValue)) : Number(state.settings.spacing) || 1.15;
        return paragraphs.map((paragraphNode, index) => {
            const prompt = !continuation && index === 0;
            const leftEm = prompt ? 2.8 : 5.4;
            const hangingEm = prompt ? 2.8 : 1.4;
            const wordIndentScale = 0.6;
            const spacingBefore = !continuation && index >= 2 ? points('--answer-gap', 0) : 0;
            const spacingAfter = prompt ? optionGap : index === paragraphs.length - 1 ? questionGap : 0;
            return paragraph(paragraphNode, state, {
                left: baseIndent + Math.round(leftEm * fontTwips * wordIndentScale),
                hanging: Math.round(hangingEm * fontTwips * wordIndentScale),
                spacingBefore, spacingAfter, line,
                format: questionSize > 0 && questionSize <= 100 ? { size: Math.round(questionSize * 2) } : {}
            });
        }).join('');
    }

    function renderList(list, state, depth = 0) {
        const numId = state.numberings.length + 1;
        const requestedStyle = attr(list, 'data-list-style');
        const numericStyles = ['decimal', 'lower-alpha', 'upper-alpha', 'lower-roman', 'upper-roman'];
        const compatibleStyle = list.tagName === 'OL' ? numericStyles.includes(requestedStyle) : !numericStyles.includes(requestedStyle);
        const style = compatibleStyle && requestedStyle ? requestedStyle : list.tagName === 'OL' ? 'decimal' : 'disc';
        const format = ({ decimal: 'decimal', 'lower-alpha': 'lowerLetter', 'upper-alpha': 'upperLetter', 'lower-roman': 'lowerRoman', 'upper-roman': 'upperRoman' })[style] || (list.tagName === 'OL' ? 'decimal' : 'bullet');
        const marker = style === 'custom' ? attr(list.querySelector?.(':scope > li'), 'data-marker') || '•'
            : ({ disc: '•', circle: '◦', square: '▪', dash: '–', arrow: '→', check: '✓', star: '★', diamond: '◆' })[style] || '•';
        const start = Number(attr(list, 'start')) || 1;
        const fontTwips = (Number(state.settings.size) || 11) * 20;
        const left = Math.round(fontTwips * (2.15 + depth * 1.9));
        const hanging = Math.round(fontTwips * 0.75);
        state.numberings.push({ numId, abstractId: numId, format, marker, start, left, hanging });
        return Array.from(list.children || []).filter(item => item.tagName === 'LI').map(item => {
            const content = children(item).filter(child => !['OL', 'UL'].includes(child.tagName));
            const itemXml = paragraph({ ...item, childNodes: content }, state, { numId, depth, left, hanging });
            const nested = children(item).filter(child => child.nodeType === 1 && ['OL', 'UL'].includes(child.tagName))
                .map(child => renderList(child, state, depth + 1)).join('');
            return itemXml + nested;
        }).join('');
    }

    function renderTable(table, state) {
        const rows = Array.from(table.rows || []);
        const count = Math.max(0, ...rows.map(row => row.cells.length));
        if (!count) return '';
        const group = table.querySelector?.(':scope > colgroup');
        const declared = Array.from(group?.children || []).map(col => {
            const match = css(col, 'width').match(/^(\d+(?:\.\d+)?)%$/);
            return match ? Number(match[1]) : 0;
        });
        const widths = Array.from({ length: count }, (_, index) => declared[index] || 100 / count);
        const widthTotal = widths.reduce((sum, width) => sum + width, 0) || 100;
        const rawWidth = css(table, 'width').trim();
        const percentWidth = rawWidth.match(/^(\d+(?:\.\d+)?)%$/);
        const pixelWidth = rawWidth.match(/^(\d+(?:\.\d+)?)px$/);
        const tableTwips = percentWidth ? Math.round(9360 * Math.max(10, Math.min(100, Number(percentWidth[1]))) / 100)
            : pixelWidth ? Math.max(100, Math.min(9360, Math.round(Number(pixelWidth[1]) * 15))) : 9360;
        const tableWidth = percentWidth ? { value: Math.round(Number(percentWidth[1]) * 50), type: 'pct' }
            : pixelWidth ? { value: tableTwips, type: 'dxa' } : { value: 9360, type: 'dxa' };
        const leftMargin = css(table, 'margin-left').trim();
        const rightMargin = css(table, 'margin-right').trim();
        const alignment = leftMargin === 'auto' ? rightMargin === 'auto' ? 'center' : 'right' : 'left';
        const displacement = leftMargin.match(/^(\d+(?:\.\d+)?)mm$/);
        const tableIndent = displacement ? Math.round(Number(displacement[1]) * 1440 / 25.4) : 0;
        const twips = widths.map(width => Math.max(100, Math.round(tableTwips * width / widthTotal)));
        const totalHeight = Number.parseFloat(css(table, 'height'));
        const rowHeight = Number.isFinite(totalHeight) ? Math.max(0, Math.round(totalHeight * 15 / rows.length)) : 0;
        const borders = '<w:tblBorders><w:top w:val="single" w:sz="4" w:color="AAB3BF"/><w:left w:val="single" w:sz="4" w:color="AAB3BF"/><w:bottom w:val="single" w:sz="4" w:color="AAB3BF"/><w:right w:val="single" w:sz="4" w:color="AAB3BF"/><w:insideH w:val="single" w:sz="4" w:color="AAB3BF"/><w:insideV w:val="single" w:sz="4" w:color="AAB3BF"/></w:tblBorders>';
        const grid = `<w:tblGrid>${twips.map(width => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>`;
        const body = rows.map(row => `<w:tr>${rowHeight ? `<w:trPr><w:trHeight w:val="${rowHeight}" w:hRule="atLeast"/></w:trPr>` : ''}${Array.from(row.cells).map((cell, index) => {
            const content = children(cell).map(child => block(child, state, { format: cell.tagName === 'TH' ? { bold: true } : {} })).join('') || '<w:p/>';
            return `<w:tc><w:tcPr><w:tcW w:w="${twips[index] || twips.at(-1)}" w:type="dxa"/></w:tcPr>${content}</w:tc>`;
        }).join('')}</w:tr>`).join('');
        const position = `<w:jc w:val="${alignment}"/>${tableIndent ? `<w:tblInd w:w="${tableIndent}" w:type="dxa"/>` : ''}`;
        return `<w:tbl><w:tblPr><w:tblW w:w="${tableWidth.value}" w:type="${tableWidth.type}"/>${position}${borders}<w:tblLayout w:type="fixed"/></w:tblPr>${grid}${body}</w:tbl>`;
    }

    function block(node, state, options = {}) {
        if (node.nodeType === 3)
            return node.nodeValue?.trim() ? paragraph({ childNodes: [node] }, state, options) : '';
        if (node.nodeType !== 1)
            return '';
        if (attr(node, 'data-pagebreak') === '1') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
        const tag = node.tagName;
        if (tag === 'P') return paragraph(node, state, options);
        if (/^H[1-4]$/.test(tag)) return paragraph(node, state, { ...options, style: `Heading${tag.slice(1)}` });
        if (tag === 'BLOCKQUOTE') return paragraph(node, state, { ...options, indent: 720 });
        if (tag === 'UL' || tag === 'OL') return renderList(node, state, options.depth || 0);
        if (tag === 'TABLE') return renderTable(node, state);
        if (tag === 'HR') return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="808080"/></w:pBdr></w:pPr><w:r><w:t></w:t></w:r></w:p>';
        if (tag === 'DIV' && node.classList?.contains('exam-item')) return questionBlock(node, state);
        if (['DIV', 'BODY', 'ARTICLE'].includes(tag)) return children(node).map(child => block(child, state, options)).join('');
        return paragraph({ childNodes: [node] }, state, options);
    }

    function numberingXml(numberings) {
        const entries = numberings.map(item => `<w:abstractNum w:abstractNumId="${item.abstractId}"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="${item.start}"/><w:numFmt w:val="${item.format}"/><w:lvlText w:val="${xml(item.format === 'bullet' ? item.marker : item.format === 'decimal' ? '%1.' : item.format === 'lowerLetter' ? '%1)' : item.format === 'upperLetter' ? '%1)' : item.format === 'lowerRoman' ? '%1)' : '%1)')}"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="${item.left}"/></w:tabs><w:ind w:left="${item.left}" w:hanging="${item.hanging}"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="${item.numId}"><w:abstractNumId w:val="${item.abstractId}"/></w:num>`).join('');
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${entries}</w:numbering>`;
    }

    function section(settings = {}) {
        const letter = settings.paper === 'letter';
        let width = letter ? 12240 : 11906, height = letter ? 15840 : 16838;
        const landscape = settings.orientation === 'landscape';
        if (landscape) [width, height] = [height, width];
        const margin = Math.round((Number(settings.margin) || 2.5) * 1440 / 2.54);
        return `<w:sectPr><w:pgSz w:w="${width}" w:h="${height}"${landscape ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>`;
    }

    function documentParts(root, settings = {}, dimensions = new Map()) {
        const state = { numberings: [], images: [], dimensions, settings };
        const body = children(root).map(node => block(node, state)).join('');
        const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}${section(settings)}</w:body></w:document>`;
        return { documentXml, numberingXml: numberingXml(state.numberings), images: state.images, settings };
    }

    function stylesXml(settings = {}) {
        const family = ({ serif: 'Georgia', sans: 'Arial', mono: 'Courier New' })[settings.font] || settings.font || 'Georgia';
        const size = Math.round(Math.max(6, Math.min(48, Number(settings.size) || 11)) * 2);
        const headings = [32, 27, 23, 21].map((size, index) => {
            const level = index + 1;
            return `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;
        }).join('');
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${xml(family)}" w:hAnsi="${xml(family)}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr/></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${headings}</w:styles>`;
    }

    function relationships(images) {
        const base = '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>';
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${base}${images.map(image => `<Relationship Id="${image.relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${image.name}"/>`).join('')}</Relationships>`;
    }

    function contentTypes(images) {
        const imageTypes = [...new Set(images.map(image => image.extension))].map(extension => `<Default Extension="${extension}" ContentType="image/${extension === 'jpg' ? 'jpeg' : extension}"/>`).join('');
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${imageTypes}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`;
    }

    async function imageDimensions(images) {
        const dimensions = new Map();
        if (typeof Image === 'undefined') return dimensions;
        const sources = [...new Set(images.map(image => attr(image, 'src')).filter(Boolean))];
        await Promise.all(sources.map(src => new Promise(resolve => {
            const image = new Image();
            image.onload = () => { dimensions.set(src, { width: image.naturalWidth, height: image.naturalHeight }); resolve(); };
            image.onerror = resolve;
            image.src = src;
        })));
        return dimensions;
    }

    async function build(html, settings = {}) {
        const parsed = new DOMParser().parseFromString(String(html ?? ''), 'text/html');
        const dimensions = await imageDimensions([...parsed.body.querySelectorAll('img')]);
        const parts = documentParts(parsed.body, settings, dimensions);
        return packageParts(parts);
    }

    async function packageParts(parts) {
        const Zip = typeof JSZip !== 'undefined' ? JSZip : typeof require === 'function' ? require('./vendor/jszip.min.js') : null;
        if (!Zip) throw new Error('JSZip no está disponible.');
        const zip = new Zip();
        zip.file('[Content_Types].xml', contentTypes(parts.images));
        zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
        zip.file('word/document.xml', parts.documentXml);
        zip.file('word/styles.xml', stylesXml(parts.settings));
        zip.file('word/numbering.xml', parts.numberingXml);
        zip.file('word/_rels/document.xml.rels', relationships(parts.images));
        for (const image of parts.images) zip.file(`word/media/${image.name}`, image.data, { base64: true });
        return zip.generateAsync({ type: 'blob', mimeType, compression: 'DEFLATE' });
    }

    return { build, documentParts, packageParts, escapeXml: xml, mimeType };
})();

if (typeof module !== 'undefined') module.exports = FolioWord;