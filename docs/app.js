'use strict';
(async () => {
    const byId = id => document.getElementById(id);
    const all = selector => Array.from(document.querySelectorAll(selector));
    const createId = () => globalThis.crypto?.randomUUID?.()
        ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
    const defaults = { packPages: false, paper: 'a4', orientation: 'portrait', margin: 2.5, spacing: 1.15, font: 'serif', size: 11, pageNumbers: true, pageNumberFormat: 'arabic' };
    const pageNumberFormats = new Set(['arabic', 'roman-upper', 'roman-lower', 'alpha-upper', 'alpha-lower']);
    const newDocument = (title = FolioI18n.t('Documento sin título'), html = '') => ({ id: createId(), title, html, settings: { ...defaults }, updated: Date.now(), lastOpened: Date.now() });
    const demo = newDocument(FolioI18n.language === 'en' ? 'Welcome to Folio' : 'Documento de bienvenida', '<h1>Bienvenido a Folio</h1><p>Tu espacio para escribir, dar formato y preparar evaluaciones.</p><p>Trabaja como en un procesador de textos habitual: selecciona una palabra, aplica <b>negrita</b> o <i>cursiva</i>, cambia el estilo de un título y exporta el resultado en PDF.</p><h2>Empieza a crear</h2><ul><li>Crea un documento nuevo o continúa este ejemplo.</li><li>Inserta tablas, imágenes y saltos de página.</li><li>Organiza tus preguntas y genera exámenes personalizados.</li></ul><p>Todo el trabajo de composición se realiza automáticamente.</p>');
    if (FolioI18n.language === 'en') {
        demo.html = '<h1>Welcome to Folio</h1><p>Your space for writing documents and preparing assessments.</p>' +
            '<p>Format text, add tables, images and equations, or create questions in your question bank.</p>' +
            '<h2>Get started</h2><ul><li>Create a new document or continue editing this example.</li>' +
            '<li>Import a question bank and assign topics and difficulty levels.</li>' +
            '<li>Create an exam and download a PDF.</li></ul>' +
            '<p>All content is saved locally in your browser.</p>';
    }
    let state = { docs: [demo], active: demo.id, bank: [], nextQuestionNumber: 1 };
    let saveQueue = Promise.resolve(), bankVersion = 0, bankSyncedVersion = 0;
    let storageError = null, checkpointFailed = false;
    try {
        const restored = await FolioStore.load();
        if (restored?.docs?.length)
            state = restored;
        try {
            await FolioStore.checkpoint(FOLIO_RELEASE, restored);
        } catch (error) {
            checkpointFailed = true;
            console.warn('Folio: recovery checkpoint', error);
        }
    }
    catch (err) {
        storageError = err;
        console.error('Folio IndexedDB', err);
    }
    let openTabs = Array.isArray(state.openTabs) ? state.openTabs.filter(id => state.docs.some(d => d.id === id)) : state.docs.map(d => d.id);
    if (!openTabs.includes(state.active))
        openTabs.push(state.active);
    state.openTabs = openTabs;
    let selection = null, currentView = 'editor', zoom = 100, questionId = null, pageViewMode = 'pages', pageViewTimer;
    let toastTimer, saveTimer, weights = {};
    function active() { return state.docs.find(x => x.id === state.active) || state.docs[0]; }
    const t = message => FolioI18n.t(message);
    const confirm = message => window.confirm(t(message));
    const prompt = (message, value) => window.prompt(t(message), value);
    function toast(msg) { byId('toast').textContent = t(msg); byId('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => byId('toast').classList.remove('show'), 4500); }
    function markBankDirty() { bankVersion++; }
    function initializeQuestionDisplayIds() {
        state.bank = Array.isArray(state.bank) ? state.bank : [];
        const used = new Set(), missing = [];
        let maximum = 0, changed = false;
        for (const question of state.bank) {
            const number = question?.displayId;
            if (Number.isSafeInteger(number) && number > 0 && !used.has(number)) {
                used.add(number);
                maximum = Math.max(maximum, number);
            }
            else {
                if (question && typeof question === 'object')
                    delete question.displayId;
                missing.push(question);
                changed = true;
            }
        }
        let next = Math.max(Number.isSafeInteger(state.nextQuestionNumber) && state.nextQuestionNumber > 0 ? state.nextQuestionNumber : 1, maximum + 1);
        for (const question of missing) {
            if (!question || typeof question !== 'object')
                continue;
            while (used.has(next))
                next++;
            question.displayId = next;
            used.add(next);
            maximum = Math.max(maximum, next);
            next++;
        }
        state.nextQuestionNumber = Math.max(next, maximum + 1);
        return changed;
    }
    if (initializeQuestionDisplayIds())
        markBankDirty();
    function takeQuestionDisplayId() {
        const number = state.nextQuestionNumber;
        state.nextQuestionNumber++;
        return number;
    }
    function persist() {
        clearTimeout(saveTimer);
        saveTimer = null;
        state.savedAt = Math.max(Date.now(), (state.savedAt || 0) + 1);
        const bankIncluded = bankVersion !== bankSyncedVersion, stamp = state.savedAt, bankStamp = bankVersion;
        // Copy the data when enqueueing: later edits cannot alter an in-flight transaction.
        const payload = { docs: structuredClone(state.docs), active: state.active, openTabs: [...openTabs], savedAt: stamp, nextQuestionNumber: state.nextQuestionNumber };
        if (bankIncluded)
            payload.bank = structuredClone(state.bank);
        byId('saveState').textContent = 'Guardando…';
        saveQueue = saveQueue.catch(() => { }).then(async () => {
            try {
                if (storageError)
                    throw storageError;
                await FolioStore.save(payload);
                if (bankIncluded)
                    bankSyncedVersion = Math.max(bankSyncedVersion, bankStamp);
                if (stamp === state.savedAt)
                    byId('saveState').textContent = 'Guardado en este navegador';
                return true;
            }
            catch (err) {
                if (stamp === state.savedAt)
                    byId('saveState').textContent = 'No se pudo guardar · exporta copia';
                toast('Error al guardar: ' + err.message);
                return false;
            }
        });
        return saveQueue;
    }
    async function flushWorkspace() {
        saveEditor();
        // The translated status label is not a storage acknowledgement.
        if (!await persist())
            throw Error('No se ha confirmado el guardado en IndexedDB. Exporta una copia.');
    }
    function scheduleSave() { byId('saveState').textContent = 'Guardando…'; clearTimeout(saveTimer); saveTimer = setTimeout(persist, 850); }
    // Se guardan solo los cambios reales. La actualización del contador y de
    // las pestañas se programa aparte para no interrumpir la escritura.
    function saveEditor() {
        clearTimeout(editorInputTimer);
        const document = active();
        if (!document)
            return;
        const editor = byId('editor');
        const html = editor.querySelector(':scope > .folio-preview-page')
            ? FolioPages.flatten(editor).innerHTML : editor.innerHTML;
        const title = byId('title').value.trim() || FolioI18n.t('Documento sin título');
        if (document.html === html && document.title === title)
            return;
        const titleChanged = document.title !== title;
        document.html = html;
        document.title = title;
        document.updated = Date.now();
        scheduleSave();
        queueEditorUI(titleChanged);
    }
    function wordCount() {
        const text = byId('editor').innerText.trim();
        const count = text ? text.split(/\s+/).length : 0;
        byId('wordCount').textContent = `${count} palabras`;
    }
    let uiTimer;
    let needsTabsUpdate = false;
    function queueEditorUI(updateTabs = false) {
        needsTabsUpdate ||= updateTabs;
        clearTimeout(uiTimer);
        uiTimer = setTimeout(() => {
            wordCount();
            if (needsTabsUpdate) {
                renderDocs();
                needsTabsUpdate = false;
            }
        }, 260);
    }
    // El catálogo y los filtros funcionan también fuera de la interfaz.
    const DOC_SORT_PREF = 'folio.documents.sort.v07';
    const { normalize: docText, filename: docFileName, lastUsed: docUsed, displayDate: docDate } = FolioDocuments;
    let docsShown = 60;
    let docsFilterTimer = 0;
    function touchDocument(d) {
        if (d)
            d.lastOpened = Date.now();
    }
    function activateDocument(id) {
        const next = state.docs.find(d => d.id === id);
        if (!next)
            return;
        if (next.id !== state.active)
            saveEditor();
        state.active = next.id;
        touchDocument(next);
        loadEditor();
        showView('editor');
        persist();
    }
    function renderDocs(updateTabs = true) {
        const query = byId('docSearch').value.trim();
        const tokens = docText(query).split(/\s+/).filter(Boolean);
        const sort = byId('docSort').value;
        const docs = FolioDocuments.findAndSort(state.docs, query, sort);
        byId('docCount').textContent = tokens.length ? `${docs.length}/${state.docs.length}` : String(state.docs.length);
        const frag = document.createDocumentFragment();
        for (const d of docs.slice(0, docsShown)) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'docitem' + (d.id === state.active ? ' current' : '');
            const icon = document.createElement('span');
            icon.className = 'docitem-icon';
            icon.textContent = '▤';
            icon.setAttribute('aria-hidden', 'true');
            const info = document.createElement('span');
            info.className = 'docitem-info';
            const name = document.createElement('strong');
            name.className = 'docitem-name';
            name.textContent = d.title || 'Documento sin título';
            const sub = document.createElement('small');
            sub.className = 'docitem-meta';
            const filename = docFileName(d), date = docDate(sort === 'modified' ? d.updated : docUsed(d), new Date(), FolioI18n.language);
            // Show the actual filename when it differs from the editor title.
            sub.textContent = (filename && docText(filename.replace(/\.folio$/i, '')) !== docText(d.title) ? filename + ' · ' : '') + date;
            info.append(name, sub);
            b.append(icon, info);
            b.title = (filename || d.title) + ' · ' + (sort === 'modified' ? 'Modificado: ' : 'Usado: ') + date;
            b.setAttribute('aria-current', d.id === state.active ? 'true' : 'false');
            b.onclick = () => activateDocument(d.id);
            frag.append(b);
        }
        const list = byId('docList');
        list.replaceChildren(frag);
        const footer = byId('docListFooter');
        footer.replaceChildren();
        if (!docs.length) {
            const empty = document.createElement('p');
            empty.className = 'doc-list-empty';
            empty.textContent = state.docs.length ? 'No se encontraron documentos. Prueba con otro nombre.' : 'Todavía no hay documentos.';
            footer.append(empty);
        }
        else if (docs.length > docsShown) {
            const more = document.createElement('button');
            more.type = 'button';
            more.className = 'doc-more';
            more.textContent = `Mostrar más (${docs.length - docsShown} restantes)`;
            more.onclick = () => { docsShown += 60; renderDocs(false); };
            footer.append(more);
        }
        if (updateTabs)
            renderTabs();
    }
    try {
        const pref = localStorage.getItem(DOC_SORT_PREF);
        if (['recent', 'modified', 'name'].includes(pref))
            byId('docSort').value = pref;
    }
    catch { }
    byId('docSort').onchange = () => {
        docsShown = 60;
        try {
            localStorage.setItem(DOC_SORT_PREF, byId('docSort').value);
        }
        catch { }
        renderDocs(false);
    };
    byId('docSearch').oninput = () => { docsShown = 60; clearTimeout(docsFilterTimer); docsFilterTimer = setTimeout(() => renderDocs(false), 90); };
    byId('docSearch').onkeydown = ev => {
        if (ev.key === 'Escape') {
            byId('docSearch').value = '';
            docsShown = 60;
            renderDocs(false);
            byId('docSearch').blur();
        }
        else if (ev.key === 'Enter') {
            ev.preventDefault();
            clearTimeout(docsFilterTimer);
            renderDocs(false);
            byId('docList').querySelector('.docitem')?.click();
        }
    };
    document.addEventListener('keydown', ev => {
        if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && ev.key.toLowerCase() === 'f') {
            ev.preventDefault();
            byId('docSearch').focus();
            byId('docSearch').select();
        }
    });
    const pinToolbar = byId('pinToolbar');
    const pinKey = 'folio.toolbar.pinned';
    try { pinToolbar.checked = localStorage.getItem(pinKey) !== 'false'; } catch { }
    function applyToolbarPin() {
        document.body.classList.toggle('toolbar-pinned', pinToolbar.checked);
    }
    pinToolbar.onchange = () => {
        applyToolbarPin();
        try { localStorage.setItem(pinKey, String(pinToolbar.checked)); } catch { }
    };
    applyToolbarPin();
    const settingControls = { packPages: 'packPages', paper: 'paper', orientation: 'orientation', margin: 'margin', spacing: 'spacing', baseFont: 'font', baseSize: 'size', pageNumbers: 'pageNumbers', pageNumberFormat: 'pageNumberFormat' };
    function updatePageIndicator(count) {
        const settings = active().settings;
        if (pageViewMode === 'pages') {
            byId('pageIndicator').textContent = t(`${count} ${count === 1 ? 'página' : 'páginas'} en vista paginada`);
            return;
        }
        byId('pageIndicator').textContent = t(`Vista continua · ${settings.paper === 'letter' ? 'Carta' : 'A4'}`);
    }
    const editRoot = byId('editor');
    let composing = false;
    const flowObserver = new MutationObserver(schedulePageViewUpdate);
    function observeFlow() {
        flowObserver.observe(editRoot, { childList: true, subtree: true, attributes: true,
            attributeFilter: ['style', 'class', 'src'] });
    }
    function resetPageViewStyles() {
        byId('paperSheet').classList.remove('paged-mode');
        byId('canvas').classList.remove('paged-mode');
        editRoot.classList.remove('pages-content');
    }
    function updatePageView() {
        clearTimeout(pageViewTimer);
        if (currentView !== 'editor' || composing) return;
        const settings = active().settings;
        const sheet = byId('paperSheet');
        const paged = pageViewMode === 'pages';
        const laidOut = editRoot.querySelector(':scope > .folio-preview-page');
        if (!paged && !laidOut) return updatePageIndicator();
        flowObserver.disconnect();
        try {
            const draft = document.createElement('div');
            let count = 1;
            if (paged) {
                sheet.classList.add('paged-mode');
                byId('canvas').classList.add('paged-mode');
                sheet.style.padding = '0';
                editRoot.classList.add('pages-content');
                editRoot.style.gap = FolioPages.geometry(settings).gap + 'px';
                count = FolioPages.paginate(editRoot, settings, draft, true);
            } else {
                draft.append(...FolioPages.flatten(editRoot).childNodes);
                editRoot.style.gap = '';
            }
            // Reuse live blocks and their text nodes. In the common case of
            // typing within a page there are no DOM changes at all.
            if (editRoot.innerHTML !== draft.innerHTML) {
                const live = FolioPages.blocks(editRoot), planned = FolioPages.blocks(draft);
                const sel = window.getSelection();
                const range = sel?.rangeCount && editRoot.contains(sel.anchorNode) &&
                    editRoot.contains(sel.focusNode) ? sel.getRangeAt(0) : selection;
                const mark = rememberRange(editRoot, range);
                if (live.length === planned.length) {
                    live.forEach((node, i) => {
                        if (node.isEqualNode(planned[i])) planned[i].replaceWith(node);
                    });
                }
                editRoot.replaceChildren(...draft.childNodes);
                if (mark) {
                    selection = recoverRange(editRoot, mark);
                    if (document.activeElement === editRoot && selection) {
                        sel.removeAllRanges();
                        sel.addRange(selection);
                    }
                }
            }
            updatePageIndicator(count);
        } catch (error) {
            toast('No se pudo actualizar la vista paginada: ' + error.message);
        } finally { observeFlow(); }
    }
    function rememberRange(root, range) {
        if (!range || !root.contains(range.commonAncestorContainer)) return null;
        function point(node, offset) {
            const before = document.createRange();
            before.selectNodeContents(root);
            before.setEnd(node, offset);
            return { node, offset, length: before.toString().length };
        }
        return [point(range.startContainer, range.startOffset), point(range.endContainer, range.endOffset)];
    }
    function recoverRange(root, points) {
        const range = document.createRange();
        for (const [i, point] of points.entries()) {
            const set = i ? 'setEnd' : 'setStart';
            const { node, offset } = point;
            if (node !== root && root.contains(node)) {
                range[set](node, offset);
                continue;
            }
            let remaining = point.length;
            const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            let text;
            while ((text = walk.nextNode()) && remaining > text.length) remaining -= text.length;
            if (text) range[set](text, remaining);
            else {
                const end = root.querySelector(':scope > article:last-child > .folio-page-body') || root;
                range[set](end, end.childNodes.length);
            }
        }
        return range;
    }
    function schedulePageViewUpdate() {
        if (pageViewMode !== 'pages' || composing) return;
        clearTimeout(pageViewTimer);
        pageViewTimer = setTimeout(updatePageView, 100);
    }
    editRoot.addEventListener('compositionstart', () => { composing = true; });
    editRoot.addEventListener('compositionend', () => { composing = false; schedulePageViewUpdate(); });
    editRoot.addEventListener('load', event => {
        if (event.target.tagName === 'IMG') schedulePageViewUpdate();
    }, true);
    document.fonts?.addEventListener('loadingdone', schedulePageViewUpdate);
    window.addEventListener('resize', schedulePageViewUpdate);
    observeFlow();

    function copyPages(container) {
        if (pageViewMode !== 'pages')
            return FolioPages.paginate(editRoot, active().settings, container);
        updatePageView();
        const pages = [...editRoot.querySelectorAll(':scope > .folio-preview-page')];
        if (!pages.length) return FolioPages.paginate(editRoot, active().settings, container);
        container.replaceChildren(...pages.map(page => page.cloneNode(true)));
        container.querySelectorAll('[data-pagebreak]').forEach(marker => marker.remove());
        return pages.length;
    }
    function applySettings() {
        const s = active().settings = { ...defaults, ...active().settings };
        if (!pageNumberFormats.has(s.pageNumberFormat))
            s.pageNumberFormat = 'arabic';
        resetPageViewStyles();
        const { width: w, height: h, padding, innerHeight } = FolioPages.geometry(s);
        const sheet = byId('paperSheet'), ed = byId('editor');
        sheet.style.width = w + 'px';
        sheet.style.minHeight = h + 'px';
        sheet.style.padding = padding + 'px';
        byId('canvas').style.setProperty('--paper-width', w + 'px');
        document.querySelector('.ruler').style.width = w + 'px';
        ed.style.minHeight = Math.max(200, innerHeight) + 'px';
        ed.style.lineHeight = s.spacing;
        ed.style.fontSize = s.size * 4 / 3 + 'px';
        ed.style.fontFamily = { serif: 'Georgia, serif', sans: 'Arial, sans-serif', mono: 'Courier New, monospace' }[s.font] || s.font || 'Georgia, serif';
        for (const [id, key] of Object.entries(settingControls)) {
            const x = byId(id);
            if (x.type === 'checkbox')
                x.checked = !!s[key];
            else
                x.value = String(s[key]);
        }
        byId('pageViewMode').value = pageViewMode;
        updatePageView();
        syncFontSize();
    }
    function loadEditor() {
        selection = null;
        const d = active();
        byId('canvas').scrollLeft = byId('canvas').scrollTop = 0;
        state.active = d.id;
        if (!openTabs.includes(d.id))
            openTabs.push(d.id);
        state.openTabs = openTabs;
        byId('title').value = d.title;
        byId('editor').innerHTML = cleanHTML(d.html);
        FolioLists.normalize(byId('editor'));
        byId('pageIndicator').textContent = 'Vista continua · ' + (d.settings?.paper === 'letter' ? 'Carta' : 'A4');
        applySettings();
        wordCount();
        renderDocs();
    }
    function showView(view) {
        currentView = view;
        for (const name of ['editor', 'bank', 'exam']) {
            byId(name + 'View').classList.toggle('hidden', name !== view);
        }
        for (const button of all('.nav')) {
            const selected = button.dataset.view === view;
            button.classList.toggle('active', selected);
            button.setAttribute('aria-pressed', String(selected));
        }
        for (const name of ['preview', 'download', 'saveDoc']) {
            byId(name).disabled = view !== 'editor';
        }
        if (view === 'editor') updatePageView();
        if (view === 'bank')
            renderBank();
        if (view === 'exam') {
            refreshExamFilters();
            renderWeights();
            updateExam();
        }
    }
    all('.nav').forEach(b => b.onclick = () => { saveEditor(); showView(b.dataset.view); });
    function addDoc(d) { saveEditor(); touchDocument(d); state.docs.unshift(d); state.active = d.id; loadEditor(); showView('editor'); persist(); }
    let editorInputTimer;
    function deferEditorSave() { clearTimeout(editorInputTimer); editorInputTimer = setTimeout(saveEditor, 180); }
    byId('newDoc').onclick = () => addDoc(newDocument());
    byId('title').oninput = deferEditorSave;
    byId('editor').oninput = () => { FolioLists.continueNumbering(byId('editor')); deferEditorSave(); schedulePageViewUpdate(); };
    byId('duplicate').onclick = () => {
        saveEditor();
        const source = active();
        const copy = { ...structuredClone(source), id: createId(), path: undefined, title: source.title + ' (copia)', updated: Date.now() };
        if (source.examRole === 'exam') {
            const key = findSolutionDocument(source);
            copy.examId = createId();
            if (key)
                state.docs.unshift({ ...structuredClone(key), id: createId(), path: undefined,
                    title: copy.title + ' · ' + t('Solucionario'), examId: copy.examId, updated: copy.updated });
        } else if (source.examRole === 'answer-key') {
            delete copy.examId;
        }
        addDoc(copy);
    };
    byId('rename').onclick = () => { byId('title').focus(); byId('title').select(); };
    byId('deleteDoc').onclick = () => {
        if (!confirm('¿Eliminar este documento?'))
            return;
        state.docs = state.docs.filter(d => d.id !== state.active);
        if (!state.docs.length)
            state.docs.push(newDocument());
        openTabs = openTabs.filter(id => state.docs.some(d => d.id === id));
        state.active = state.docs[0].id;
        touchDocument(active());
        loadEditor();
        persist();
        toast('Documento eliminado.');
    };
    all('.tab').forEach(b => b.onclick = () => {
        all('.tab').forEach(t => t.classList.toggle('active', t === b));
        for (const t of ['home', 'insert', 'layout', 'file'])
            byId(t + 'Tools').classList.toggle('hidden', b.dataset.tab !== t);
    });
    for (const [id, key] of Object.entries(settingControls))
        byId(id).onchange = () => { const x = byId(id); active().settings[key] = x.type === 'checkbox' ? x.checked : ['margin', 'spacing', 'size'].includes(key) ? Number(x.value) : x.value; applySettings(); scheduleSave(); };
    byId('openHeader').onclick = () => {
        const header = FolioPages.headerSettings(active().settings.header);
        byId('headerFirst').value = header.first;
        byId('headerSecond').value = header.second;
        byId('headerAlign').value = header.align;
        byId('headerScope').value = header.scope;
        byId('headerRule').checked = header.rule;
        byId('headerDialog').showModal();
    };
    function saveHeader(value) {
        saveEditor();
        const doc = active();
        const header = FolioPages.headerSettings(value);
        if (header.first || header.second) doc.settings.header = header;
        else delete doc.settings.header;
        doc.updated = Date.now();
        byId('headerDialog').close();
        updatePageView();
        scheduleSave();
    }
    byId('removeHeader').onclick = () => saveHeader(null);
    byId('headerForm').onsubmit = event => {
        event.preventDefault();
        saveHeader({
            first: byId('headerFirst').value, second: byId('headerSecond').value,
            align: byId('headerAlign').value, scope: byId('headerScope').value,
            rule: byId('headerRule').checked
        });
    };
    byId('pageViewMode').onchange = () => { pageViewMode = byId('pageViewMode').value; applySettings(); };
    function capture() {
        const s = window.getSelection();
        if (s?.rangeCount && byId('editor').contains(s.anchorNode) && byId('editor').contains(s.focusNode))
            selection = s.getRangeAt(0).cloneRange();
    }
    function restore() {
        const ed = byId('editor');
        ed.focus();
        const s = window.getSelection();
        if (selection && ed.contains(selection.commonAncestorContainer)) {
            s.removeAllRanges();
            s.addRange(selection);
        }
        else {
            let r = document.createRange();
            r.selectNodeContents(ed.querySelector(':scope > article:last-child > .folio-page-body') || ed);
            r.collapse(false);
            s.removeAllRanges();
            s.addRange(r);
        }
    }
    function selectedTable() {
        const node = selection?.commonAncestorContainer;
        const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
        const table = element?.closest('table');
        return table && editRoot.contains(table) ? table : null;
    }
    function syncTablePositionControls() {
        const alignment = byId('tableAlignment'), offset = byId('tableOffset');
        if (document.activeElement === alignment || document.activeElement === offset)
            return;
        const table = selectedTable();
        alignment.disabled = offset.disabled = !table;
        if (!table) return;
        const left = table.style.marginLeft, right = table.style.marginRight;
        alignment.value = left === 'auto' ? right === 'auto' ? 'center' : 'right' : 'left';
        const displacement = left.match(/^(\d+(?:\.\d+)?)mm$/);
        offset.value = displacement ? String(Number(displacement[1])) : '0';
    }
    function saveTablePosition(table) {
        saveEditor();
        updatePageView();
        syncTablePositionControls();
    }
    byId('tableAlignment').onchange = () => {
        const table = selectedTable();
        if (!table) return;
        const value = byId('tableAlignment').value;
        table.style.marginLeft = value === 'left' ? '0mm' : 'auto';
        table.style.marginRight = value === 'right' ? '0mm' : 'auto';
        byId('tableOffset').value = '0';
        saveTablePosition(table);
    };
    byId('tableOffset').onchange = () => {
        const table = selectedTable();
        if (!table) return;
        const value = Math.max(0, Math.min(100, byId('tableOffset').valueAsNumber || 0));
        byId('tableOffset').value = String(value);
        table.style.marginLeft = value + 'mm';
        table.style.marginRight = 'auto';
        byId('tableAlignment').value = 'left';
        saveTablePosition(table);
    };
    // Keep a bookmark while the modal owns focus, including across repagination.
    const spacingDialog = byId('paragraphDialog');
    const spacingScope = byId('paragraphScope');
    const spacingFields = { marginTop: byId('paragraphBefore'), marginBottom: byId('paragraphAfter') };
    let spacingMark = null;

    function paragraphTargets(root, range) {
        const selector = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div';
        const blocks = [...root.querySelectorAll(selector)].filter(node =>
            !node.closest('[data-pagebreak],.folio-equation,[contenteditable="false"]') &&
            !node.matches('.folio-page-body,.exam-item') &&
            (!node.querySelector(selector + ',table,ul,ol') || node.matches('li') && !node.querySelector(':scope > p')));
        // A new contenteditable can contain inline text without a paragraph.
        // Wrap it only on Apply, leaving the document untouched on Cancel.
        const runs = [];
        for (const parent of [root, ...root.querySelectorAll('.folio-page-body')]) {
            let run = [];
            for (const child of parent.childNodes) {
                if (child.nodeType === 1 && child.matches(selector + ',article,hr,table,ul,ol')) {
                    run = [];
                    continue;
                }
                if (!run.length) runs.push(run);
                run.push(child);
            }
        }
        const loose = runs.filter(run => run.some(node => node.textContent.trim()) &&
            (!range || run.some(node => range.collapsed ? node.contains(range.startContainer) : range.intersectsNode(node))));
        if (!range) return blocks.concat(loose);
        const chosen = new Set(blocks.filter(node => range.collapsed
            ? node.contains(range.startContainer) : range.intersectsNode(node)));
        // A paragraph split between sheets is saved as one block.
        let first = null;
        const groups = new Map();
        for (const block of blocks) {
            if (!first || !block.hasAttribute('data-continuation')) {
                first = block;
                groups.set(first, []);
            }
            groups.get(first).push(block);
        }
        return [...groups.values()].filter(parts => parts.some(part => chosen.has(part))).flat().concat(loose);
    }
    function applyParagraphSpacing(blocks, values) {
        for (let block of blocks) {
            if (Array.isArray(block)) {
                if (Object.values(values).every(value => value === null)) continue;
                const paragraph = document.createElement('p');
                block[0].before(paragraph);
                paragraph.append(...block);
                block = paragraph;
            }
            for (const [property, value] of Object.entries(values)) {
                if (value === '') continue;
                block.style[property] = value === null ? '' : value + 'pt';
            }
        }
    }
    function spacingTargets() {
        if (spacingScope.value === 'all') return paragraphTargets(editRoot, null);
        return spacingMark ? paragraphTargets(editRoot, recoverRange(editRoot, spacingMark)) : [];
    }
    function showSpacingValues() {
        const blocks = spacingTargets();
        for (const [property, field] of Object.entries(spacingFields)) {
            const values = new Set(blocks.map(block => Array.isArray(block) ? null : getComputedStyle(block)[property]));
            field.value = '';
            field.placeholder = values.size === 1 && !values.has(null)
                ? String(Math.round(parseFloat([...values][0]) * 75) / 100) : t('Varios');
        }
    }
    byId('openParagraph').onmousedown = event => event.preventDefault();
    byId('openParagraph').onclick = () => {
        capture();
        spacingMark = rememberRange(editRoot, selection);
        const hasTarget = spacingMark && paragraphTargets(editRoot, selection).length;
        spacingScope.options[0].disabled = !hasTarget;
        spacingScope.value = hasTarget ? 'selection' : 'all';
        showSpacingValues();
        spacingDialog.showModal();
    };
    spacingScope.onchange = showSpacingValues;
    function finishSpacing(reset) {
        const blocks = spacingTargets();
        if (!blocks.length) return toast('No hay párrafos en el ámbito elegido.');
        const values = Object.fromEntries(Object.entries(spacingFields).map(([key, field]) =>
            [key, reset ? null : field.value]));
        if (!reset && Object.values(values).every(value => value === '')) return spacingFields.marginTop.focus();
        applyParagraphSpacing(blocks, values);
        spacingDialog.close();
        if (spacingMark) {
            selection = recoverRange(editRoot, spacingMark);
            restore();
        }
        saveEditor();
        updatePageView();
    }
    byId('paragraphForm').onsubmit = event => { event.preventDefault(); finishSpacing(false); };
    byId('resetParagraph').onclick = () => finishSpacing(true);

    function selectedFontPoints(root, range) {
        const points = element => Math.round(parseFloat(getComputedStyle(element).fontSize) * 75) / 100;
        if (!range || !root.contains(range.commonAncestorContainer)) return points(root);
        const start = range.startContainer;
        const fallback = start.nodeType === 3 ? start.parentElement : start;
        if (range.collapsed || range.commonAncestorContainer.nodeType === 3) return points(fallback);
        const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
        let size;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!range.intersectsNode(node)) continue;
            const from = node === start ? range.startOffset : 0;
            const to = node === range.endContainer ? range.endOffset : node.length;
            if (from >= to || !node.data.slice(from, to).trim()) continue;
            if (node.parentElement.closest('[data-pagebreak],.folio-equation')) continue;
            const value = points(node.parentElement);
            if (size !== undefined && size !== value) return null;
            size = value;
        }
        return size ?? points(fallback);
    }
    function syncFontSize() {
        const control = byId('fontSize');
        const size = selectedFontPoints(editRoot, selection);
        const value = size === null ? '' : String(size);
        const label = size === null ? t('Varios') : value;
        if (control.value === value && control.selectedOptions[0]?.textContent === label) return;
        control.querySelector('[data-current-size]')?.remove();
        if (![...control.options].some(option => option.value === value)) {
            const option = new Option(label, value);
            option.dataset.currentSize = '1';
            option.disabled = size === null;
            control.prepend(option);
        }
        control.value = value;
    }
    let formatFrame = 0;
    document.addEventListener('selectionchange', () => {
        capture();
        if (formatFrame)
            return;
        formatFrame = requestAnimationFrame(() => {
            formatFrame = 0;
            if (currentView !== 'editor')
                return;
            syncFontSize();
            syncTablePositionControls();
            for (const b of all('[data-cmd]')) {
                try {
                    b.classList.toggle('on', document.queryCommandState(b.dataset.cmd));
                }
                catch { }
            }
            const c = FolioLists.settings(byId('editor'));
            if (c.style) {
                byId('bulletStyle').value = c.style;
                byId('customBulletWrap').classList.toggle('hidden', c.style !== 'custom');
                if (c.style === 'custom')
                    byId('customBullet').value = c.marker;
            }
        });
    });
    function command(cmd, val = null) { restore(); document.execCommand('styleWithCSS', false, false); document.execCommand(cmd, false, val); capture(); saveEditor(); }
    all('[data-cmd]').forEach(b => {
        b.onmousedown = ev => ev.preventDefault();
        b.onclick = () => {
            command(b.dataset.cmd);
            if (['insertUnorderedList', 'insertOrderedList'].includes(b.dataset.cmd)) {
                FolioLists.normalize(byId('editor'));
                saveEditor();
            }
        };
    });
    function listChange(style, marker) {
        restore();
        let list = FolioLists.currentList(byId('editor'));
        if (!list) {
            const cmd = FolioLists.numbered.has(style) ? 'insertOrderedList' : 'insertUnorderedList';
            document.execCommand(cmd, false, null);
            list = FolioLists.currentList(byId('editor'));
        }
        if (!list) {
            toast('Sitúa el cursor dentro del texto de la lista.');
            return;
        }
        FolioLists.setStyle(list, style, marker);
        FolioLists.normalize(byId('editor'));
        capture();
        saveEditor();
    }
    byId('bulletStyle').onchange = () => { const style = byId('bulletStyle').value; byId('customBulletWrap').classList.toggle('hidden', style !== 'custom'); listChange(style, byId('customBullet').value); };
    byId('customBullet').onchange = () => { const marker = FolioLists.safeMarker(byId('customBullet').value); byId('customBullet').value = marker; listChange('custom', marker); };
    function listIndent(out = false) {
        restore();
        if (!FolioLists.currentList(byId('editor')))
            return false;
        document.execCommand(out ? 'outdent' : 'indent');
        FolioLists.normalize(byId('editor'));
        capture();
        saveEditor();
        return true;
    }
    for (const [id, out] of [['listIndent', false], ['listOutdent', true]]) {
        byId(id).onmousedown = ev => ev.preventDefault();
        byId(id).onclick = () => {
            if (!listIndent(out))
                toast('Selecciona una viñeta antes de cambiar el nivel.');
        };
    }
    byId('editor').addEventListener('keydown', ev => {
        if (ev.key !== 'Tab' || ev.ctrlKey || ev.altKey || ev.metaKey || !FolioLists.currentList(byId('editor')))
            return;
        ev.preventDefault();
        listIndent(ev.shiftKey);
    });
    byId('font').onchange = () => command('fontName', byId('font').value);
    byId('fontSize').onchange = event => {
        const size = event.target.value;
        if (!size) return;
        restore();
        document.execCommand('styleWithCSS', false, false);
        document.execCommand('fontSize', false, '7');
        editRoot.querySelectorAll('font[size="7"]').forEach(el => {
            el.removeAttribute('size');
            el.style.fontSize = size + 'pt';
        });
        capture();
        saveEditor();
        syncFontSize();
    };
    byId('blockStyle').onchange = () => command('formatBlock', byId('blockStyle').value);
    byId('textColor').oninput = () => command('foreColor', byId('textColor').value);
    byId('highlight').oninput = () => command('hiliteColor', byId('highlight').value);
    const questionUnits = {
        size: ['--question-size', 'pt', 6, 24],
        line: ['--answer-line', '', 1, 2],
        between: ['--answer-gap', 'pt', 0, 36],
        indent: ['--question-indent', 'mm', -10, 40]
    };
    function numericStyle(value, unit, min, max) {
        if (!value || !value.endsWith(unit)) return null;
        const number = unit ? value.slice(0, -unit.length) : value;
        if (!/^-?\d{1,2}(?:\.\d{1,2})?$/.test(number)) return null;
        return Number(number) >= min && Number(number) <= max ? Number(number) : null;
    }
    function extraFormat(prefix) {
        return {
            size: Number(byId(prefix + 'QuestionSize').value) || null,
            line: Number(byId(prefix + 'AnswerLine').value) || null,
            between: byId(prefix + 'AnswerGap').valueAsNumber,
            indent: byId(prefix + 'Indent').valueAsNumber
        };
    }
    function cleanHTML(raw) {
        const doc = new DOMParser().parseFromString(String(raw ?? ''), 'text/html');
        const allowed = new Set('P DIV SPAN B STRONG I EM U S STRIKE DEL FONT A SUB SUP H1 H2 H3 H4 BLOCKQUOTE UL OL LI BR HR TABLE COLGROUP COL THEAD TBODY TFOOT TR TD TH IMG'.split(' '));
        const styles = new Set(['font-family', 'font-size', 'font-weight', 'font-style', 'color', 'background-color', 'text-align', 'text-decoration', 'text-decoration-line']);
        for (const el of [...doc.body.querySelectorAll('*')]) {
            if (!allowed.has(el.tagName)) {
                if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'SVG', 'MATH', 'TEMPLATE'].includes(el.tagName))
                    el.remove();
                else
                    el.replaceWith(...el.childNodes);
                continue;
            }
            for (const attr of [...el.attributes]) {
                if (!['style', 'align', 'class', 'contenteditable', 'data-pagebreak', 'data-latex', 'data-question-id', 'data-question-number', 'data-bank-id', 'data-pinned', 'role', 'src', 'width', 'alt', 'color', 'face', 'size', 'data-list-style', 'data-marker', 'start'].includes(attr.name))
                    el.removeAttribute(attr.name);
            }
            if (el.hasAttribute('start')) {
                const start = Number(el.getAttribute('start'));
                if (el.tagName !== 'OL' || !Number.isSafeInteger(start) || start < 1 || start > 1000000)
                    el.removeAttribute('start');
            }
            if (el.hasAttribute('data-pinned') && (el.tagName !== 'P' || el.dataset.pinned !== '1'))
                el.removeAttribute('data-pinned');
            if (el.hasAttribute('data-question-number')) {
                const number = Number(el.getAttribute('data-question-number'));
                if (el.tagName !== 'P' || !Number.isSafeInteger(number) || number < 1)
                    el.removeAttribute('data-question-number');
            }
            if (el.hasAttribute('data-question-id') && !/^[\w-]{1,128}$/.test(el.getAttribute('data-question-id')))
                el.removeAttribute('data-question-id');
            if (el.hasAttribute('data-bank-id') && !/^[1-9]\d*$/.test(el.getAttribute('data-bank-id')))
                el.removeAttribute('data-bank-id');
            if (el.hasAttribute('data-list-style')) {
                if (!['UL', 'OL'].includes(el.tagName) || !Object.hasOwn(FolioLists.styles, el.getAttribute('data-list-style')))
                    el.removeAttribute('data-list-style');
            }
            if (el.hasAttribute('data-marker')) {
                if (el.tagName !== 'LI')
                    el.removeAttribute('data-marker');
                else
                    el.setAttribute('data-marker', FolioLists.safeMarker(el.getAttribute('data-marker')));
            }
            if (el.hasAttribute('style')) {
                const vals = Array.from(el.style).filter(k => styles.has(k)).map(k => `${k}:${el.style.getPropertyValue(k)}`);
                if (el.tagName === 'COL') {
                    const width = el.style.getPropertyValue('width').trim();
                    if (/^(?:\d{1,3}(?:\.\d{1,2})?%|\d{1,4}px)$/.test(width) &&
                        (width.endsWith('%') ? Number.parseFloat(width) > 0 && Number.parseFloat(width) <= 100 : Number.parseFloat(width) <= 2000))
                        vals.push('width:' + width);
                }
                if (el.tagName === 'TABLE') {
                    const width = el.style.getPropertyValue('width').trim();
                    if (/^(?:\d{1,3}(?:\.\d{1,2})?%|\d{1,4}px)$/.test(width) &&
                        (width.endsWith('%') ? Number.parseFloat(width) >= 10 && Number.parseFloat(width) <= 100 : Number.parseFloat(width) >= 100 && Number.parseFloat(width) <= 2000))
                        vals.push('width:' + width);
                    const height = el.style.getPropertyValue('height').trim();
                    if (/^\d{1,4}px$/.test(height) && Number.parseFloat(height) >= 40 && Number.parseFloat(height) <= 2500)
                        vals.push('height:' + height);
                    for (const property of ['margin-left', 'margin-right']) {
                        const margin = el.style.getPropertyValue(property).trim();
                        if ((margin === 'auto' && ['margin-left', 'margin-right'].includes(property)) ||
                            (/^\d{1,3}(?:\.\d{1,2})?mm$/.test(margin) && Number.parseFloat(margin) <= 100))
                            vals.push(property + ':' + margin);
                    }
                }
                if (el.matches('p,h1,h2,h3,h4,li,blockquote,div:not(.exam-item)')) {
                    for (const key of ['margin-top', 'margin-bottom']) {
                        const amount = numericStyle(el.style.getPropertyValue(key).trim(), 'pt', 0, 72);
                        if (amount !== null) vals.push(key + ':' + amount + 'pt');
                    }
                }
                if (el.matches('div.exam-item')) {
                    for (const [name, unit, min, max] of Object.values(questionUnits)) {
                        const value = numericStyle(el.style.getPropertyValue(name).trim(), unit, min, max);
                        if (value !== null) vals.push(name + ':' + value + unit);
                    }
                    for (const key of ['--option-gap', '--question-gap']) {
                        const value = el.style.getPropertyValue(key).trim();
                        if (/^\d{1,2}pt$/.test(value) && parseInt(value, 10) <= 72)
                            vals.push(`${key}:${value}`);
                    }
                }
                el.setAttribute('style', vals.join(';'));
            }
            if (el.tagName === 'IMG' && !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(el.getAttribute('src') || ''))
                el.remove();
            else if (el.tagName !== 'IMG')
                el.removeAttribute('src');
            if (el.tagName === 'SPAN' && el.classList.contains('folio-equation') && FolioMath.validate(el.getAttribute('data-latex') || '')) {
                const tex = el.getAttribute('data-latex');
                el.setAttribute('class', 'folio-equation');
                el.setAttribute('contenteditable', 'false');
                el.setAttribute('role', 'img');
                el.setAttribute('aria-label', 'Ecuación: ' + tex);
                el.setAttribute('data-latex', tex);
                el.innerHTML = FolioMath.render(tex);
            }
            else {
                el.removeAttribute('data-latex');
                el.removeAttribute('role');
                if (el.getAttribute('data-pagebreak') !== '1') {
                    el.removeAttribute('data-pagebreak');
                    el.removeAttribute('contenteditable');
                    if (el.matches('div.exam-item'))
                        el.className = 'exam-item';
                    else if (el.matches('span.exam-marker'))
                        el.className = 'exam-marker';
                    else
                        el.removeAttribute('class');
                }
            }
        }
        return doc.body.innerHTML;
    }
    function insert(html) { command('insertHTML', cleanHTML(html)); }
    // Visual equation insertion/editing; preserve the editor selection while dialog is open.
    let editingEquation = null;
    function mathPreview() { const raw = byId('mathInput').value, valid = FolioMath.validate(raw); byId('mathApply').disabled = !valid; byId('mathError').textContent = valid ? '' : 'Expresión no admitida: usa los botones de estructura y símbolos habituales.'; byId('mathPreview').innerHTML = valid ? FolioMath.html(raw) : ''; }
    byId('addEquation').onclick = () => { capture(); editingEquation = null; byId('mathInput').value = '\\frac{a}{b}'; mathPreview(); byId('mathDialog').showModal(); byId('mathInput').focus(); };
    byId('editor').addEventListener('dblclick', ev => {
        const eq = ev.target.closest('.folio-equation');
        if (!eq || !byId('editor').contains(eq))
            return;
        editingEquation = eq;
        byId('mathInput').value = eq.getAttribute('data-latex') || '';
        mathPreview();
        byId('mathDialog').showModal();
        byId('mathInput').focus();
    });
    byId('mathInput').oninput = mathPreview;
    all('[data-math]').forEach(b => b.onclick = () => { const insertText = b.dataset.math; const inp = byId('mathInput'); inp.setRangeText(insertText, inp.selectionStart, inp.selectionEnd, 'end'); mathPreview(); inp.focus(); });
    byId('mathApply').onclick = () => {
        const tex = byId('mathInput').value;
        if (!FolioMath.validate(tex))
            return toast('Expresión matemática no admitida.');
        byId('mathDialog').close();
        if (editingEquation && byId('editor').contains(editingEquation)) {
            editingEquation.outerHTML = FolioMath.html(tex);
            saveEditor();
        }
        else
            insert(FolioMath.html(tex) + '&nbsp;');
        editingEquation = null;
    };
    // The preview and print dialog reuse the exact same page boundaries.
    byId('pagePreview').onclick = () => {
        saveEditor();
        try {
            const n = copyPages(byId('pagesContent'));
            byId('pagesContent').parentElement.scrollTop = 0;
            byId('pagesSummary').textContent = n + ' ' + (n === 1 ? 'página' : 'páginas') + ' · ' + (active().settings.paper === 'letter' ? 'Carta' : 'A4') + ' · ' + (active().settings.orientation === 'landscape' ? 'horizontal' : 'vertical');
            byId('pageIndicator').textContent = n + ' ' + (n === 1 ? 'página' : 'páginas') + ' en vista paginada';
            byId('pagesDialog').showModal();
        }
        catch (err) {
            toast('No se pudo crear la vista paginada: ' + err.message);
        }
    };
    byId('pagesPrint').onclick = () => { byId('pagesDialog').close(); printDocument(byId('pagesContent')); };
    byId('editor').addEventListener('paste', ev => { ev.preventDefault(); const h = ev.clipboardData.getData('text/html'); const t = ev.clipboardData.getData('text/plain'); insert(h || escapeHTML(t).replace(/\n/g, '<br>')); });
    byId('editor').addEventListener('drop', ev => { ev.preventDefault(); });
    byId('addTable').onclick = () => {
        let r = Number(prompt('Número de filas (1–30)', '3')), c = Number(prompt('Número de columnas (1–10)', '3'));
        if (!Number.isInteger(r) || !Number.isInteger(c) || r < 1 || r > 30 || c < 1 || c > 10)
            return;
        insert('<table><tbody>' + Array.from({ length: r }, () => '<tr>' + Array.from({ length: c }, () => '<td>&nbsp;</td>').join('') + '</tr>').join('') + '</tbody></table><p><br></p>');
    };
    let tableResize = null;
    function tableCorner(event) {
        const table = event.target.closest?.('table');
        if (!table) return null;
        const rect = table.getBoundingClientRect();
        return Math.abs(rect.right - event.clientX) <= 10 && Math.abs(rect.bottom - event.clientY) <= 10
            ? { table, rect } : null;
    }
    function tableBoundary(event) {
        const cell = event.target.closest?.('td,th');
        const table = cell?.closest('table');
        if (!table || !table.rows.length)
            return null;
        const rows = [...table.rows];
        const count = rows[0].cells.length;
        if (count < 2 || rows.some(row => row.cells.length !== count ||
            [...row.cells].some(item => item.colSpan !== 1 || item.rowSpan !== 1)))
            return null;
        const rect = cell.getBoundingClientRect();
        const fromLeft = event.clientX - rect.left;
        const fromRight = rect.right - event.clientX;
        if (Math.min(fromLeft, fromRight) > 6)
            return null;
        const boundary = fromRight <= fromLeft ? cell.cellIndex : cell.cellIndex - 1;
        return boundary >= 0 && boundary < count - 1 ? { table, boundary, rows, count } : null;
    }
    function prepareTableColumns({ table, rows, count }) {
        const widths = Array.from(rows[0].cells, cell => cell.getBoundingClientRect().width);
        const total = widths.reduce((sum, width) => sum + width, 0);
        if (!total)
            return null;
        let group = table.querySelector(':scope > colgroup');
        if (!group || group.children.length !== count) {
            group = document.createElement('colgroup');
            group.replaceChildren(...widths.map(() => document.createElement('col')));
            table.prepend(group);
        }
        const columns = [...group.children];
        widths.forEach((width, index) => { columns[index].style.width = (width / total * 100) + '%'; });
        return { columns, widths: widths.map(width => width / total * 100), total };
    }
    editRoot.addEventListener('pointermove', event => {
        if (!tableResize) {
            editRoot.style.cursor = tableCorner(event) ? 'nwse-resize' : tableBoundary(event) ? 'col-resize' : '';
            return;
        }
        if (event.pointerId !== tableResize.pointerId)
            return;
        if (tableResize.kind === 'table') {
            const width = Math.max(10, Math.min(100,
                (tableResize.width + event.clientX - tableResize.startX) / tableResize.parentWidth * 100));
            tableResize.table.style.width = (Math.round(width * 100) / 100) + '%';
            tableResize.table.style.height = Math.max(40, Math.min(2500,
                Math.round(tableResize.height + event.clientY - tableResize.startY))) + 'px';
            return;
        }
        const { columns, widths, total, boundary, startX } = tableResize;
        const sum = widths[boundary] + widths[boundary + 1];
        const min = Math.min(2, sum / 3);
        const left = Math.max(min, Math.min(sum - min, widths[boundary] + (event.clientX - startX) / total * 100));
        columns[boundary].style.width = (Math.round(left * 100) / 100) + '%';
        columns[boundary + 1].style.width = (Math.round((sum - left) * 100) / 100) + '%';
    });
    editRoot.addEventListener('pointerdown', event => {
        if (event.button !== 0 || tableResize)
            return;
        const corner = tableCorner(event);
        if (corner) {
            const parentWidth = corner.table.parentElement.getBoundingClientRect().width;
            if (!parentWidth) return;
            event.preventDefault();
            capture();
            editRoot.focus();
            tableResize = {
                kind: 'table', table: corner.table, width: corner.rect.width,
                height: corner.rect.height, parentWidth, startX: event.clientX,
                startY: event.clientY, pointerId: event.pointerId
            };
            flowObserver.disconnect();
            editRoot.setPointerCapture(event.pointerId);
            return;
        }
        const target = tableBoundary(event);
        if (!target)
            return;
        const prepared = prepareTableColumns(target);
        if (!prepared)
            return;
        event.preventDefault();
        capture();
        editRoot.focus();
        tableResize = { ...prepared, kind: 'column', boundary: target.boundary, startX: event.clientX, pointerId: event.pointerId };
        flowObserver.disconnect();
        editRoot.setPointerCapture(event.pointerId);
    });
    function finishTableResize(event) {
        if (!tableResize || event.pointerId !== tableResize.pointerId)
            return;
        tableResize = null;
        editRoot.style.cursor = '';
        if (editRoot.hasPointerCapture(event.pointerId))
            editRoot.releasePointerCapture(event.pointerId);
        saveEditor();
        updatePageView();
    }
    editRoot.addEventListener('pointerup', finishTableResize);
    editRoot.addEventListener('pointercancel', finishTableResize);
    byId('addImage').onclick = () => byId('fileImage').click();
    byId('fileImage').onchange = async (ev) => {
        const f = ev.target.files[0];
        ev.target.value = '';
        if (!f)
            return;
        if (!['image/png', 'image/jpeg'].includes(f.type) || f.size > 3 * 1024 * 1024) {
            toast('Usa una imagen PNG o JPEG de hasta 3 MB.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => insert(`<p><img src="${reader.result}" alt="Imagen" width="500"></p><p><br></p>`);
        reader.readAsDataURL(f);
    };
    // An insertion between visual fragments would detach the remaining
    // answers. Treat every fragment as part of the same logical question.
    function questionEnd(block) {
        const parts = FolioPages.blocks(editRoot);
        let index = parts.indexOf(block);
        if (index < 0) return block;
        while (parts[index + 1]?.matches?.('.exam-continuation')) index++;
        return parts[index];
    }
    byId('pageBreak').onclick = () => {
        restore();
        const range = window.getSelection().getRangeAt(0).cloneRange();
        range.collapse(true);
        const start = range.startContainer;
        const el = start.nodeType === 1 ? start : start.parentElement;
        const root = el.closest('.folio-page-body') || editRoot;
        const marker = document.createElement('div');
        marker.className = 'pagebreak';
        marker.dataset.pagebreak = '1';
        marker.contentEditable = 'false';
        marker.append(document.createElement('br'));
        let block = start;
        while (block !== root && block.parentNode !== root) block = block.parentNode;
        if (block === root || block.nodeType === 3) range.insertNode(marker);
        else if (block.matches('p, h1, h2, h3, h4') && !block.querySelector('.folio-equation')) {
            range.setEnd(block, block.childNodes.length);
            const tail = block.cloneNode(false);
            tail.append(range.extractContents());
            block.after(marker);
            if (tail.hasChildNodes()) marker.after(tail);
            if (!block.hasChildNodes()) block.remove();
        } else {
            // Keep each exam question together, even with the caret in an answer.
            const before = document.createRange();
            before.selectNodeContents(block);
            before.setEnd(start, range.startOffset);
            if (block.matches('.exam-continuation') || before.toString().length)
                questionEnd(block).after(marker);
            else block.before(marker);
        }
        if (!marker.nextSibling) {
            const paragraph = document.createElement('p');
            paragraph.append(document.createElement('br'));
            marker.after(paragraph);
        }
        selection = document.createRange();
        selection.selectNodeContents(marker.nextSibling);
        selection.collapse(true);
        restore();
        editRoot.dispatchEvent(new Event('input', { bubbles: true }));
        updatePageView();
    };
    byId('rule').onclick = () => insert('<hr><p><br></p>');
    byId('addTextAtEnd').onmousedown = event => event.preventDefault();
    byId('addTextAtEnd').onclick = () => {
        saveEditor();
        const editor = byId('editor');
        const blocks = FolioPages.blocks(editor);
        const last = blocks.at(-1);
        let paragraph = last;
        if (!paragraph?.matches('p') || paragraph.textContent.trim() ||
            paragraph.querySelector('img,.folio-equation,[data-pagebreak]')) {
            paragraph = document.createElement('p');
            paragraph.append(document.createElement('br'));
            if (last)
                last.after(paragraph);
            else
                editor.append(paragraph);
        }
        updatePageView();
        paragraph = FolioPages.blocks(editor).at(-1) || paragraph;
        editor.focus();
        selection = document.createRange();
        selection.selectNodeContents(paragraph);
        selection.collapse(true);
        const nativeSelection = window.getSelection();
        nativeSelection.removeAllRanges();
        nativeSelection.addRange(selection);
        capture();
        saveEditor();
    };
    function setZoom(delta) { zoom = Math.max(50, Math.min(150, zoom + delta)); byId('paperSheet').style.zoom = zoom / 100; document.querySelector('.ruler').style.zoom = zoom / 100; byId('zoomLevel').textContent = zoom + '%'; schedulePageViewUpdate(); }
    byId('zoomOut').onclick = () => setZoom(-10);
    byId('zoomIn').onclick = () => setZoom(10);
    window.addEventListener('beforeunload', () => {
        saveEditor();
        if (saveTimer)
            persist();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden' && saveTimer) {
            saveEditor();
            persist();
        }
    });
    // Web version: closing browser tabs is controlled by the browser, not a native host.
    byId('quit').textContent = t('Acerca de Folio Web');
    byId('quit').onclick = () => alert(FolioI18n.language === 'en'
        ? 'Folio Web ' + FOLIO_RELEASE + ' stores your documents and questions in this browser using IndexedDB. Export regular backups. There is no automatic sync between devices.'
        : 'Folio Web ' + FOLIO_RELEASE + ' guarda tus documentos y preguntas en este navegador mediante IndexedDB. Exporta copias de seguridad regularmente. No existe sincronización automática entre equipos.');
    function download(blob, name) { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); }
    function fileName(s) { return String(s).replace(/[\\/:*?"<>|]/g, '-').trim() || 'documento'; }
    function clearPrintLayout() {
        document.body.classList.remove('printing-pages');
        byId('printPages')?.remove();
        byId('printLayout')?.remove();
    }
    function preparePrint(preview) {
        if (byId('printPages')) return;
        saveEditor();
        const s = active().settings;
        const printPages = document.createElement('div');
        printPages.id = 'printPages';
        printPages.className = 'pages-content';
        if (preview === byId('pagesContent'))
            printPages.replaceChildren(...[...preview.children].map(page => page.cloneNode(true)));
        else copyPages(printPages);
        const style = document.createElement('style');
        style.id = 'printLayout';
        style.textContent = '@page {size: ' + (s.paper === 'letter' ? 'letter' : 'A4') + ' ' +
            (s.orientation === 'landscape' ? 'landscape' : 'portrait') + '; margin: 0;}';
        document.head.append(style);
        document.body.append(printPages);
        document.body.classList.add('printing-pages');
    }
    function printDocument(preview) {
        try {
            preparePrint(preview);
            window.print();
        } catch (err) {
            clearPrintLayout();
            toast('No se pudo preparar la impresión: ' + err.message);
        }
    }
    window.addEventListener('beforeprint', () => {
        if (currentView === 'editor') preparePrint(byId('pagesDialog').open ? byId('pagesContent') : null);
    });
    window.addEventListener('afterprint', clearPrintLayout);
    byId('printDoc').onclick = printDocument;
    byId('download').onclick = printDocument;
    byId('preview').onclick = () => byId('pagePreview').click();
    byId('pdfSave').onclick = printDocument;
    byId('exportWord').onclick = async () => {
        try {
            saveEditor();
            const doc = active();
            const blob = await FolioWord.build(cleanHTML(doc.html), doc.settings);
            download(blob, fileName(doc.title) + '.docx');
            toast('Documento Word exportado.');
        }
        catch (error) {
            toast('No se pudo exportar a Word: ' + error.message);
        }
    };
    byId('exportSource').onclick = async () => {
        try {
            saveEditor();
            const d = active(), output = FolioLatex.build(cleanHTML(d.html), d.settings);
            const zip = new JSZip();
            zip.file('document.tex', output.source);
            for (const [name, b64] of Object.entries(output.assets))
                zip.file(name, b64, { base64: true });
            const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
            download(blob, fileName(d.title) + '-latex.zip');
        }
        catch (err) {
            toast('No se pudo exportar LaTeX: ' + err.message);
        }
    };
    all('[data-close]').forEach(b => b.onclick = () => byId(b.dataset.close).close());
    const topics = (bank = state.bank) => [...new Set(bank.map(q => q.topic))].sort((a, b) => a.localeCompare(b, 'es'));
    let bankPage = 0;
    const pageSize = 60;
    const bankSearchCache = new WeakMap();
    let topicSignature = '';
    function searchable(q) {
        let x = bankSearchCache.get(q);
        if (x === undefined) {
            x = [q.displayId, q.id, q.text, q.topic, q.exclusionGroup, ...FolioImport.tags(q.tags), ...q.options.map(a => a.text)].join(' ').toLocaleLowerCase('es');
            bankSearchCache.set(q, x);
        }
        return x;
    }
    const tagKey = tag => tag.toLocaleLowerCase('es');
    function matchesTag(q, id) {
        const selected = byId(id).value;
        const tags = FolioImport.tags(q.tags);
        return !selected || (selected === '-' ? !tags.length : tags.some(tag => ':' + tagKey(tag) === selected));
    }
    function refreshTags() {
        const labels = FolioImport.tags(state.bank.flatMap(q => FolioImport.tags(q.tags)));
        labels.sort((a, b) => a.localeCompare(b, 'es'));
        const select = byId('tagFilter'), old = select.value;
        select.replaceChildren(new Option(t('Todas las etiquetas'), ''), new Option(t('Sin etiquetas'), '-'));
        for (const tag of labels) {
            const option = new Option(tag, ':' + tagKey(tag));
            option.setAttribute('data-no-translate', '');
            select.add(option);
        }
        select.value = old;
        if (select.selectedIndex < 0) select.value = '';
    }
    const selectedQuestions = new Set();
    function updateSelection() {
        byId('selectedCount').textContent = t('Seleccionadas') + ' · ' + selectedQuestions.size;
        byId('clearSelection').disabled = !selectedQuestions.size;
        byId('assignGroup').disabled = !selectedQuestions.size || !byId('bulkGroup').value.trim();
        byId('removeGroup').disabled = !selectedQuestions.size;
        byId('applyTags').disabled = !selectedQuestions.size || !FolioImport.tags(byId('bulkTags').value).length;
    }
    byId('bulkGroup').oninput = updateSelection;
    function setGroup(value) {
        if (!selectedQuestions.size) return;
        state.bank = state.bank.map(q => selectedQuestions.has(q.id) ? { ...q, exclusionGroup: value } : q);
        markBankDirty();
        persist();
        selectedQuestions.clear();
        byId('bulkGroup').value = '';
        renderBank();
    }
    byId('assignGroup').onclick = () => setGroup(byId('bulkGroup').value.trim());
    byId('removeGroup').onclick = () => setGroup('');
    byId('bulkTags').oninput = updateSelection;
    byId('clearSelection').onclick = () => {
        selectedQuestions.clear();
        renderBank();
    };
    byId('applyTags').onclick = () => {
        const labels = FolioImport.tags(byId('bulkTags').value);
        if (!labels.length || !selectedQuestions.size) return;
        state.bank = state.bank.map(q => selectedQuestions.has(q.id)
            ? { ...q, tags: FolioImport.tags([...FolioImport.tags(q.tags), ...labels]) } : q);
        markBankDirty();
        persist();
        selectedQuestions.clear();
        byId('bulkTags').value = '';
        renderBank();
        toast('Etiquetas añadidas.');
    };
    // Rebuild from the current document, never from a cached list of insertions.
    function documentUsage(root, bank) {
        const ids = new Map(bank.map(q => [String(q.displayId), q.id]));
        const known = new Set(bank.map(q => q.id));
        const usage = new Map();
        for (const prompt of root.querySelectorAll('p[data-question-id],p[data-bank-id]')) {
            if (prompt.hasAttribute('data-continuation')) continue;
            // A reused display number must not override a different stable ID.
            const id = prompt.dataset.questionId || ids.get(prompt.dataset.bankId);
            if (!known.has(id)) continue;
            const number = Number(prompt.dataset.questionNumber);
            if (!usage.has(id)) usage.set(id, []);
            usage.get(id).push(Number.isSafeInteger(number) && number > 0 ? number : null);
        }
        return usage;
    }
    function matchesUsage(usage, id, mode) {
        return !mode || usage.has(id) === (mode === 'used');
    }
    function renderBank() {
        const doc = active();
        const target = doc.examRole === 'answer-key' ? findExamDocument(doc) || doc : doc;
        let root = editRoot;
        if (target !== doc) {
            const template = document.createElement('template');
            template.innerHTML = target.html;
            root = template.content;
        }
        const usage = documentUsage(root, state.bank);
        const mode = byId('usageFilter').value;
        byId('usageTitle').textContent = target.title;
        byId('usageCount').textContent = t('En el documento') + ' · ' + usage.size;
        refreshTags();
        const bank = state.bank, ts = topics(), filter = byId('topicFilter'), old = filter.value;
        const signature = ts.join('\u001f');
        if (signature !== topicSignature) {
            filter.innerHTML = '<option value="">Todos los temas</option>' + ts.map(topic => `<option value="${escapeHTML(topic)}" data-no-translate>${escapeHTML(topic)}</option>`).join('');
            filter.value = ts.includes(old) ? old : '';
            byId('topicList').innerHTML = ts.map(t => `<option value="${escapeHTML(t)}"></option>`).join('');
            topicSignature = signature;
        }
        byId('bankCount').textContent = bank.length;
        byId('statQuestions').textContent = bank.length;
        byId('statTopics').textContent = ts.length;
        byId('statHard').textContent = bank.filter(q => q.difficulty === 'Difícil').length;
        const search = byId('search').value.toLocaleLowerCase('es');
        const filtered = bank.filter(q => matchesUsage(usage, q.id, mode) && matchesTag(q, 'tagFilter') && (!filter.value || q.topic === filter.value) && (!byId('difficultyFilter').value || q.difficulty === byId('difficultyFilter').value) && (!search || searchable(q).includes(search)));
        byId('selectResults').disabled = !filtered.length;
        byId('selectResults').onclick = () => {
            filtered.forEach(q => selectedQuestions.add(q.id));
            renderBank();
        };
        updateSelection();
        byId('questions').replaceChildren();
        if (!filtered.length) {
            byId('questions').innerHTML = `<div class="empty"><strong>${bank.length ? 'No hay coincidencias' : 'Tu banco está vacío'}</strong>${bank.length ? 'Prueba otros filtros.' : 'Añade tu primera pregunta para empezar a crear exámenes.'}</div>`;
            return;
        }
        bankPage = Math.min(bankPage, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
        for (const q of filtered.slice(bankPage * pageSize, (bankPage + 1) * pageSize)) {
            const row = document.createElement('div');
            row.className = 'question';
            row.innerHTML = `<div class="question-main"><h3>${escapeHTML(q.text)}</h3><small class="question-id">ID: <code data-no-translate>${escapeHTML(q.displayId)}</code></small><div class="chips"><span class="chip" data-no-translate>${escapeHTML(q.topic)}</span><span class="chip">${escapeHTML(q.difficulty)}</span>${q.exclusionGroup ? `<span class="chip" data-no-translate>Exclusión · ${escapeHTML(q.exclusionGroup)}</span>` : ''}${FolioImport.tags(q.tags).map(tag => `<span class="chip" data-no-translate>#${escapeHTML(tag)}</span>`).join('')}<span class="chip correct">${q.options.length} respuestas</span></div><div class="qanswers">${q.options.map((a, i) => `<div class="${a.id === q.correct ? 'correcttext' : ''}">${String.fromCharCode(97 + i)}. ${escapeHTML(a.text)}${a.pinned === true ? ' · ' + escapeHTML(t('Anclada')) : ''}${a.id === q.correct ? ' ✓' : ''}</div>`).join('')}</div></div><div class="qactions"><button title="Editar pregunta">Editar</button><button title="Eliminar pregunta" class="danger">Eliminar</button><button class="add-question outline" title="${escapeHTML(t('＋ Añadir al documento'))}">${escapeHTML(t('＋ Añadir al documento'))}</button><button class="add-question-shuffled outline" title="${escapeHTML(t('＋ Añadir con respuestas mezcladas'))}">${escapeHTML(t('＋ Añadir con respuestas mezcladas'))}</button></div>`;
            const positions = usage.get(q.id);
            if (positions) {
                row.classList.add('in-document');
                const badge = document.createElement('span');
                badge.className = 'chip usage-badge';
                badge.textContent = '✓ ' + t('En el documento');
                if (positions.every(Boolean)) badge.textContent += ' · ' + positions.map(n => '#' + n).join(', ');
                else if (positions.length > 1) badge.textContent += ' × ' + positions.length;
                row.querySelector('.chips').prepend(badge);
            }
            const check = document.createElement('input');
            check.type = 'checkbox';
            check.checked = selectedQuestions.has(q.id);
            check.setAttribute('aria-label', t('Seleccionar pregunta') + ' ' + q.displayId);
            check.onchange = () => {
                if (check.checked) selectedQuestions.add(q.id);
                else selectedQuestions.delete(q.id);
                updateSelection();
            };
            row.querySelector('.question-main').prepend(check);
            row.querySelectorAll('button')[0].onclick = () => openQuestion(q);
            row.querySelectorAll('button')[1].onclick = () => {
                if (confirm('¿Eliminar esta pregunta del banco?')) {
                    selectedQuestions.delete(q.id);
                    state.bank = state.bank.filter(x => x.id !== q.id);
                    markBankDirty();
                    persist();
                    renderBank();
                }
            };
            row.querySelectorAll('button')[2].onclick = () => addQuestionFromBank(q);
            row.querySelectorAll('button')[3].onclick = () => addQuestionFromBank(q, false, true);
            byId('questions').append(row);
        }
        if (filtered.length > pageSize) {
            const nav = document.createElement('div');
            nav.className = 'bankpager';
            const prev = document.createElement('button'), next = document.createElement('button'), info = document.createElement('span');
            prev.textContent = '← Anterior';
            next.textContent = 'Siguiente →';
            prev.disabled = bankPage === 0;
            next.disabled = (bankPage + 1) * pageSize >= filtered.length;
            info.textContent = `${bankPage * pageSize + 1}–${Math.min((bankPage + 1) * pageSize, filtered.length)} de ${filtered.length}`;
            prev.onclick = () => { bankPage--; renderBank(); };
            next.onclick = () => { bankPage++; renderBank(); };
            nav.append(prev, info, next);
            byId('questions').append(nav);
        }
    }
    let searchTimer;
    for (const id of ['search', 'tagFilter', 'topicFilter', 'difficultyFilter', 'usageFilter'])
        byId(id).addEventListener(id === 'search' ? 'input' : 'change', id === 'search' ? () => { bankPage = 0; clearTimeout(searchTimer); searchTimer = setTimeout(renderBank, 150); } : () => { bankPage = 0; renderBank(); });
    function optionRow(text = '', correct = false, pinned = false) {
        const row = document.createElement('div');
        row.className = 'optionrow';
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'correctOption';
        radio.checked = correct;
        radio.setAttribute('aria-label', 'Marcar respuesta correcta');
        const answer = document.createElement('input');
        answer.type = 'text';
        answer.required = true;
        answer.placeholder = 'Respuesta';
        answer.value = text;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.setAttribute('aria-label', 'Eliminar respuesta');
        remove.onclick = () => {
            if (byId('qOptions').children.length <= 2) {
                toast('Se necesitan al menos dos respuestas.');
                return;
            }
            const wasCorrect = radio.checked;
            row.remove();
            if (wasCorrect) {
                byId('qOptions').querySelector('input[type=radio]').checked = true;
            }
        };
        const label = document.createElement('label');
        label.className = 'check pin-option';
        const pin = document.createElement('input');
        pin.type = 'checkbox';
        pin.checked = pinned;
        label.append(pin, document.createTextNode(t('Anclar')));
        row.append(radio, answer, label, remove);
        byId('qOptions').append(row);
    }
    function openQuestion(question = null) {
        questionId = question?.id || null;
        byId('questionHeading').textContent = question ? 'Editar pregunta' : 'Nueva pregunta';
        byId('qText').value = question?.text || '';
        byId('qGroup').value = question?.exclusionGroup || '';
        byId('qTags').value = FolioImport.tags(question?.tags).join(', ');
        byId('qTopic').value = question?.topic || '';
        byId('qDifficulty').value = question?.difficulty || 'Media';
        byId('qExplanation').value = question?.explanation || '';
        byId('qOptions').replaceChildren();
        if (question) {
            question.options.forEach(option => optionRow(option.text, option.id === question.correct, option.pinned === true));
        }
        else {
            for (let index = 0; index < 4; index++)
                optionRow('', index === 0);
        }
        byId('questionDialog').showModal();
    }
    byId('newQuestion').onclick = () => openQuestion();
    byId('addOption').onclick = () => {
        if (byId('qOptions').children.length < 10)
            optionRow();
        else
            toast('Máximo 10 respuestas.');
    };
    byId('questionForm').onsubmit = ev => {
        ev.preventDefault();
        const rows = [...byId('qOptions').children], options = rows.map(r => ({ id: createId(), text: r.querySelector('input[type=text]').value.trim(), pinned: r.querySelector('.pin-option input').checked })), idx = rows.findIndex(r => r.querySelector('input[type=radio]').checked);
        const existingQuestion = questionId && state.bank.find(question => question.id === questionId);
        const q = { id: questionId || createId(), displayId: existingQuestion?.displayId, text: byId('qText').value.trim(), topic: byId('qTopic').value.trim(), exclusionGroup: byId('qGroup').value.trim(), tags: FolioImport.tags(byId('qTags').value), difficulty: byId('qDifficulty').value, options, correct: options[idx]?.id, explanation: byId('qExplanation').value.trim() };
        if (!q.text || !q.topic || !q.correct || options.some(o => !o.text)) {
            toast('Completa todos los campos y marca una respuesta correcta.');
            return;
        }
        if (new Set(options.map(o => o.text.toLowerCase())).size !== options.length) {
            toast('Las respuestas no pueden estar duplicadas.');
            return;
        }
        if (questionId)
            state.bank = state.bank.map(x => x.id === questionId ? q : x);
        else {
            q.displayId = takeQuestionDisplayId();
            state.bank.unshift(q);
        }
        markBankDirty();
        persist();
        byId('questionDialog').close();
        renderBank();
        toast('Pregunta guardada.');
    };
    const shuffle = FolioExams.shuffle;
    function nextQuestionNumber(editor) {
        let maximum = 0;
        for (const element of editor.querySelectorAll('[data-question-number]')) {
            const number = Number(element.getAttribute('data-question-number'));
            if (Number.isSafeInteger(number) && number > maximum)
                maximum = number;
        }
        for (const heading of editor.querySelectorAll('p > b, p > strong')) {
            if (heading.parentElement.hasAttribute('data-question-number'))
                continue;
            const match = heading.textContent.match(/^\s*(\d+)\.\s+/);
            if (match)
                maximum = Math.max(maximum, Number(match[1]));
        }
        return maximum + 1;
    }
    function questionHTML(q, number, options = q.options) {
        const metadata = `data-question-id="${escapeHTML(q.id)}" data-question-number="${number}" data-bank-id="${q.displayId}"`;
        const gap = id => {
            const input = byId(id);
            return input.validity.valid && input.value !== '' ? input.valueAsNumber : Number(input.defaultValue);
        };
        const prompt = `<span class="exam-marker">${number}. </span>${escapeHTML(q.text).replace(/\n/g, '<br>')}`;
        const answers = options.map((o, index) =>
            `<p${o.pinned === true ? ' data-pinned="1"' : ''}><span class="exam-marker">${String.fromCharCode(97 + index)}) </span>${escapeHTML(o.text).replace(/\n/g, '<br>')}</p>`
        ).join('');
        return `<div class="exam-item" style="--option-gap:${gap('examOptionGap')}pt;--question-gap:${gap('examQuestionGap')}pt"><p ${metadata}>${byId('examBold').checked ? `<b>${prompt}</b>` : prompt}</p>${answers}</div>`;
    }
    function answerKeyHTML(q, number, options = q.options) {
        const correct = options.findIndex(option => option.id === q.correct);
        if (correct < 0)
            throw Error('La pregunta no tiene una respuesta correcta válida.');
        const metadata = `data-question-id="${escapeHTML(q.id)}" data-question-number="${number}" data-bank-id="${q.displayId}"`;
        return `<p ${metadata}><b>${number}. ${String.fromCharCode(97 + correct)})</b> ${escapeHTML(options[correct].text)}${q.explanation ? `<br><i>${escapeHTML(q.explanation)}</i>` : ''}</p>`;
    }
    function findSolutionDocument(doc) {
        const linked = doc.examId && state.docs.find(candidate => candidate.id !== doc.id && candidate.examId === doc.examId && candidate.examRole === 'answer-key');
        if (doc.examId)
            return linked;
        const titles = [`${doc.title} · ${t('Solucionario')}`, `${doc.title} · Solucionario`, `${doc.title} · Answer key`];
        return state.docs.find(candidate => candidate.id !== doc.id && titles.includes(candidate.title));
    }
    function findExamDocument(solution) {
        const linked = solution.examId && state.docs.find(candidate => candidate.id !== solution.id && candidate.examId === solution.examId && candidate.examRole === 'exam');
        if (solution.examId)
            return linked;
        for (const suffix of [' · Solucionario', ' · Answer key']) {
            if (solution.title.endsWith(suffix)) {
                const title = solution.title.slice(0, -suffix.length);
                return state.docs.find(candidate => candidate.id !== solution.id && candidate.title === title);
            }
        }
        return null;
    }
    function addQuestionFromBank(q, atSelection = false, shuffleAnswers = false) {
        saveEditor();
        let doc = active();
        if (doc.examRole === 'answer-key') {
            const exam = findExamDocument(doc);
            if (exam) {
                state.active = exam.id;
                loadEditor();
                doc = exam;
            }
        }
        const editor = byId('editor'), number = nextQuestionNumber(editor);
        const options = shuffleAnswers ? FolioExams.shuffleOptions(q.options) : q.options.slice();
        // insertHTML can merge the first paragraph into the current line
        // and discard the wrapper that holds the question spacing.
        const holder = document.createElement('div');
        holder.innerHTML = cleanHTML(questionHTML(q, number, options));
        const block = holder.firstElementChild;
        const format = doc.settings?.questionFormat;
        if (format && [format.option, format.question].every(n => Number.isInteger(n) && n >= 0 && n <= 72))
            applyQuestionStyle(block, format);
        if (atSelection && selection && editor.contains(selection.startContainer)) {
            const range = selection.cloneRange();
            range.collapse(true);
            let line = range.startContainer;
            const parent = (line.nodeType === 1 ? line : line.parentElement).closest('.folio-page-body') || editor;
            while (line !== parent && line.parentNode !== parent)
                line = line.parentNode;
            if (line === parent || line.nodeType === 3)
                range.insertNode(block);
            else if (line.matches('p, div:not(.exam-item):not(.pagebreak)') && !line.querySelector('.exam-item, table, ul, ol')) {
                range.setEnd(line, line.childNodes.length);
                const tail = line.cloneNode(false);
                tail.append(range.extractContents());
                line.after(block);
                const hasContent = el => el.textContent.trim() || el.querySelector('img, .folio-equation, [data-pagebreak]');
                if (hasContent(tail))
                    block.after(tail);
                if (!hasContent(line) && !line.querySelector('br, hr'))
                    line.remove();
            } else
                questionEnd(line).after(block);
        } else {
            const parent = editor.querySelector(':scope > article:last-child > .folio-page-body') || editor;
            const last = parent.lastElementChild;
            const trailingParagraph = last?.matches('p') && !last.textContent.trim() &&
                !last.querySelector('img,.folio-equation,[data-pagebreak]') ? last : null;
            if (trailingParagraph)
                trailingParagraph.before(block);
            else
                parent.append(block);
        }
        let next = block.nextElementSibling;
        if (!next?.matches('p') || next.textContent.trim() || next.querySelector('img,.folio-equation,[data-pagebreak]')) {
            next = document.createElement('p');
            block.after(next);
        }
        const caret = document.createRange();
        caret.selectNodeContents(next);
        caret.collapse(false);
        selection = caret.cloneRange();
        if (currentView === 'editor') {
            editor.focus();
            const nativeSelection = window.getSelection();
            nativeSelection.removeAllRanges();
            nativeSelection.addRange(caret);
        }
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        saveEditor();
        const existingSolution = findSolutionDocument(doc);
        const examId = doc.examId || existingSolution?.examId || createId();
        doc.examId = examId;
        doc.examRole = 'exam';
        let solution = existingSolution;
        if (solution) {
            solution.examId = examId;
            solution.examRole = 'answer-key';
        }
        else {
            solution = newDocument(doc.title + ' · ' + t('Solucionario'), `<h1>${t('Solucionario')} · ${escapeHTML(doc.title)}</h1>`);
            solution.examId = examId;
            solution.examRole = 'answer-key';
            state.docs.unshift(solution);
        }
        solution.html += answerKeyHTML(q, number, options);
        solution.updated = Date.now();
        renderDocs();
        renderTabs();
        wordCount();
        persist();
        if (currentView === 'bank') renderBank();
        toast('Pregunta añadida al documento y al solucionario.');
    }
    function questionBlockNumber(item, fallback) {
        const prompt = item.querySelector(':scope > p:first-child');
        const stored = Number(prompt?.getAttribute('data-question-number'));
        if (Number.isSafeInteger(stored) && stored > 0)
            return stored;
        const marker = prompt?.querySelector('.exam-marker');
        const match = (marker?.textContent || prompt?.textContent || '').match(/^\s*(\d+)\.\s*/);
        return match ? Number(match[1]) : fallback;
    }
    function answerKeyNumber(entry) {
        const stored = Number(entry.getAttribute('data-question-number'));
        if (Number.isSafeInteger(stored) && stored > 0)
            return stored;
        const match = entry.querySelector('b, strong')?.textContent.match(/^\s*(\d+)\.\s*/);
        return match ? Number(match[1]) : null;
    }
    function answerKeyLetter(entry) {
        const match = entry?.querySelector('b, strong')?.textContent.match(/^\s*\d+\.\s*([a-z])\)/i);
        return match ? match[1].toLowerCase().charCodeAt(0) - 97 : -1;
    }
    function replaceAtExistingPositions(existing, reordered) {
        const slots = existing.map(element => {
            const slot = document.createComment('');
            element.replaceWith(slot);
            return slot;
        });
        slots.forEach((slot, index) => slot.replaceWith(reordered[index]));
    }
    // Avoid a visibly unchanged order, including for two-choice questions.
    function changedOrder(values) {
        if (values.length < 2)
            return values.slice();
        for (let attempt = 0; attempt < 12; attempt++) {
            const result = shuffle(values);
            if (result.some((value, i) => value !== values[i]))
                return result;
        }
        return values.slice(1).concat(values[0]);
    }
    // Older Folio exams stored a bold prompt followed by one paragraph
    // containing all options, separated by line breaks.
    function upgradeExamBlocks(body) {
        for (const prompt of body.querySelectorAll('p[data-question-number]')) {
            if (prompt.closest('.exam-item'))
                continue;
            const answers = prompt.nextElementSibling;
            const heading = prompt.querySelector('b, strong');
            if (!heading || answers?.tagName !== 'P' || answers.hasAttribute('data-question-number'))
                return false;
            const first = heading.firstChild;
            const prefix = first?.textContent.match(/^\s*\d+\.\s*/);
            if (!prefix || first.nodeType !== 3)
                return false;
            const block = document.createElement('div');
            block.className = 'exam-item';
            const marker = document.createElement('span');
            marker.className = 'exam-marker';
            marker.textContent = prefix[0];
            first.textContent = first.textContent.slice(prefix[0].length);
            heading.prepend(marker);
            prompt.replaceWith(block);
            block.append(prompt);
            let option, count = 0, lineStart = true;
            for (const node of [...answers.childNodes]) {
                if (node.nodeName === 'BR') {
                    lineStart = true;
                    continue;
                }
                const label = lineStart && node.nodeType === 3 && node.textContent.match(/^([a-z])\)\s*/i);
                if (label && label[1].toLowerCase() === String.fromCharCode(97 + count)) {
                    option = document.createElement('p');
                    const badge = marker.cloneNode(false);
                    badge.textContent = label[0];
                    option.append(badge);
                    block.append(option);
                    node.textContent = node.textContent.slice(label[0].length);
                    count++;
                } else if (!option || label) {
                    return false;
                } else if (lineStart) {
                    option.append(document.createElement('br'));
                }
                option.append(node);
                lineStart = false;
            }
            answers.remove();
        }
        return true;
    }
    function correctIndex(entry, options) {
        const index = answerKeyLetter(entry);
        if (!options[index])
            return -1;
        // The text can recover the answer after a manual reorder in the editor.
        const normalize = text => text.replace(/\s+/g, ' ').trim();
        const label = entry.querySelector('b, strong');
        let answer = '';
        for (let node = label.nextSibling; node && node.nodeName !== 'BR'; node = node.nextSibling)
            answer += node.textContent;
        const expected = normalize(answer);
        if (!expected)
            return index;
        const texts = options.map(option => {
            const copy = option.cloneNode(true);
            copy.querySelector('.exam-marker').remove();
            for (const br of copy.querySelectorAll('br'))
                br.replaceWith(document.createTextNode(' '));
            return normalize(copy.textContent);
        });
        if (texts[index] === expected)
            return index;
        return texts.indexOf(expected) === texts.lastIndexOf(expected) ? texts.indexOf(expected) : -1;
    }
    function shuffleDocumentQuestions() {
        saveEditor();
        const current = active();
        const fromKey = current.examRole === 'answer-key';
        const doc = fromKey ? findExamDocument(current) : current;
        const invalid = () => toast('Revisa las preguntas y el solucionario. No se ha modificado el examen.');
        if (!doc || (doc.examId && ['exam', 'answer-key'].some(role =>
            state.docs.filter(d => d.examId === doc.examId && d.examRole === role).length > 1)))
            return invalid();
        const solution = fromKey ? current : findSolutionDocument(doc);
        // Work on detached copies. Commit both documents only after full validation.
        const body = document.createElement('div');
        body.innerHTML = doc.html;
        if (!upgradeExamBlocks(body))
            return invalid();
        const blocks = [...body.querySelectorAll('.exam-item')];
        if (!blocks.length)
            return toast('No se encontraron preguntas del examen para aleatorizar.');
        const keyBody = document.createElement('div');
        keyBody.innerHTML = solution?.html || '';
        const entries = [...keyBody.querySelectorAll('p')].filter(p =>
            p.hasAttribute('data-question-id') || answerKeyLetter(p) >= 0);
        const remaining = new Set(entries);
        const items = [];
        for (const [i, item] of blocks.entries()) {
            const [prompt, ...options] = item.querySelectorAll(':scope > p');
            if (item.parentElement.closest('.exam-item') || options.length < 2 ||
                ![prompt, ...options].every(p => p.querySelector('.exam-marker')))
                return invalid();
            const number = questionBlockNumber(item, i + 1);
            let entry = null, correct = -1;
            if (solution) {
                const id = prompt.getAttribute('data-question-id');
                const candidates = [...remaining].filter(p => !id || !p.dataset.questionId || p.dataset.questionId === id);
                const numbered = candidates.filter(p => answerKeyNumber(p) === number);
                entry = numbered.length === 1 ? numbered[0] :
                    candidates.length === 1 && id && candidates[0].dataset.questionId === id ? candidates[0] : null;
                if (!entry || (correct = correctIndex(entry, options)) < 0)
                    return invalid();
                remaining.delete(entry);
            }
            items.push({ item, prompt, options, entry, correct, number });
        }
        if (remaining.size || new Set(items.map(x => x.number)).size !== items.length)
            return invalid();
        const randomized = changedOrder(items);
        const numbers = items.map(x => x.number).sort((a, b) => a - b);
        replaceAtExistingPositions(blocks, randomized.map(x => x.item));
        if (solution)
            replaceAtExistingPositions(entries, randomized.map(x => x.entry));
        randomized.forEach(({ prompt, options, entry, correct }, index) => {
            const number = numbers[index];
            prompt.setAttribute('data-question-number', String(number));
            prompt.querySelector('.exam-marker').textContent = `${number}. `;
            const order = FolioExams.shuffleOptions(options, changedOrder,
                option => option.dataset.pinned === '1');
            replaceAtExistingPositions(options, order);
            order.forEach((option, i) => {
                option.querySelector('.exam-marker').textContent = `${String.fromCharCode(97 + i)}) `;
            });
            if (entry) {
                entry.setAttribute('data-question-number', String(number));
                const letter = String.fromCharCode(97 + order.indexOf(options[correct]));
                entry.querySelector('b, strong').textContent = `${number}. ${letter})`;
            }
        });
        doc.html = body.innerHTML;
        doc.updated = Date.now();
        if (solution) {
            solution.html = keyBody.innerHTML;
            solution.updated = doc.updated;
        }
        loadEditor();
        renderDocs();
        renderTabs();
        persist();
        toast('Preguntas y respuestas aleatorizadas.');
    }
    byId('shuffleDocumentQuestions').onclick = shuffleDocumentQuestions;
    function questionFormatDraft() {
        const body = FolioPages.flatten(byId('editor'));
        // Repair flattened bank insertions and migrate old two-paragraph
        // questions independently. Never consume a neighbouring question.
        let skipped = 0;
        const originals = new Map();
        for (const prompt of body.querySelectorAll('p')) {
            if (prompt.closest('.exam-item') || !/^\s*\d+\./.test(prompt.textContent))
                continue;
            const tagged = prompt.matches('[data-question-number], [data-question-id]') ||
                prompt.querySelector('.exam-marker');
            const answers = [];
            let next = prompt.nextElementSibling;
            while (next?.tagName === 'P' && !next.hasAttribute('data-question-number') &&
                next.textContent.trimStart().toLowerCase().startsWith(String.fromCharCode(97 + answers.length) + ')')) {
                answers.push(next);
                next = next.nextElementSibling;
            }
            if (answers.length >= 2) {
                const item = document.createElement('div');
                item.className = 'exam-item';
                const lines = [prompt, ...answers].map(line => line.cloneNode(true));
                const complete = lines.every((line, i) => {
                    if (line.querySelector('.exam-marker'))
                        return true;
                    let node = line.firstChild;
                    while (node?.nodeType === 1)
                        node = node.firstChild;
                    const prefix = node?.textContent.match(i ? /^\s*[a-z]\)\s*/i : /^\s*\d+\.\s*/);
                    if (!prefix || node.nodeType !== 3)
                        return false;
                    const marker = document.createElement('span');
                    marker.className = 'exam-marker';
                    marker.textContent = prefix[0];
                    node.textContent = node.textContent.slice(prefix[0].length);
                    node.before(marker);
                    return true;
                });
                if (complete) {
                    item.append(...lines);
                    originals.set(item, [prompt, ...answers]);
                    prompt.replaceWith(item);
                    answers.forEach(line => line.remove());
                    continue;
                }
            } else if (answers.length === 1 && answers[0].querySelector('br')) {
                const pair = document.createElement('div');
                const heading = prompt.cloneNode(true);
                heading.dataset.questionNumber = prompt.textContent.trim().match(/^\d+/)[0];
                if (!heading.querySelector('b, strong')) {
                    const wrapper = document.createElement('b');
                    wrapper.append(...heading.childNodes);
                    heading.append(wrapper);
                }
                pair.append(heading, answers[0].cloneNode(true));
                if (upgradeExamBlocks(pair) && pair.querySelector('.exam-item > p:nth-child(3)')) {
                    const item = pair.firstElementChild;
                    if (!prompt.querySelector('b, strong')) {
                        const wrapper = item.querySelector('b');
                        wrapper.replaceWith(...wrapper.childNodes);
                    }
                    originals.set(item, [prompt, ...answers]);
                    prompt.replaceWith(item);
                    answers[0].remove();
                    continue;
                }
            }
            if (tagged)
                skipped++;
        }
        const blocks = [...body.querySelectorAll('.exam-item')].filter(item =>
            !item.parentElement.closest('.exam-item') && item.querySelector(':scope > p:first-child'));
        return { body, blocks, skipped, originals };
    }
    function readQuestionStyle(item) {
        const prompt = item.firstElementChild;
        const gap = (key, fallback) => {
            const value = item.style.getPropertyValue(key)?.trim();
            return /^\d{1,2}pt$/.test(value) ? parseInt(value, 10) : fallback;
        };
        return {
            bold: [prompt, ...prompt.querySelectorAll('b,strong,[style]')].some(el =>
                el.matches('b,strong') || el.style.fontWeight === 'bold' || parseInt(el.style.fontWeight, 10) >= 600),
            option: gap('--option-gap', 0),
            question: gap('--question-gap', 10),
            ...Object.fromEntries(Object.entries(questionUnits).map(([field, [name, unit, min, max]]) => {
                const value = numericStyle(item.style.getPropertyValue(name)?.trim(), unit, min, max);
                return [field, value ?? (['line', 'size'].includes(field) ? null : 0)];
            }))
        };
    }
    function applyQuestionStyle(item, format, changeBold = true) {
        for (const [field, [name, unit, min, max]] of Object.entries(questionUnits)) {
            const value = numericStyle(String(format[field]) + unit, unit, min, max);
            if (value === null) item.style.removeProperty(name);
            else item.style.setProperty(name, value + unit);
        }
        item.style.setProperty('--option-gap', format.option + 'pt');
        item.style.setProperty('--question-gap', format.question + 'pt');
        if (!changeBold) return;
        const prompt = item.firstElementChild;
        // Rich text editing may split a bold wrapper into several spans.
        for (const el of prompt.querySelectorAll('b,strong,[style]')) {
            if (el.closest('.folio-equation'))
                continue;
            el.style.removeProperty('font-weight');
            if (el.matches('b,strong')) {
                const span = document.createElement('span');
                for (const attr of el.attributes)
                    span.setAttribute(attr.name, attr.value);
                span.append(...el.childNodes);
                el.replaceWith(span);
            }
        }
        prompt.style.fontWeight = format.bold ? 'bold' : 'normal';
    }
    const formatDialog = byId('questionFormatDialog');
    const scope = byId('questionScope');
    let formatDraft = null;
    const editedFields = new Set();
    for (const [id, field] of Object.entries({
        documentExamBold: 'bold', documentOptionGap: 'option', documentQuestionGap: 'question',
        documentAnswerGap: 'between', documentIndent: 'indent', documentQuestionSize: 'size',
        documentAnswerLine: 'line'
    })) {
        byId(id).addEventListener('input', () => editedFields.add(field));
        byId(id).addEventListener('change', () => editedFields.add(field));
    }
    formatDialog.onclose = () => { formatDraft = null; };
    scope.onchange = () => {
        const item = formatDraft.blocks[Number(scope.value) || 0];
        const style = readQuestionStyle(item);
        editedFields.clear();
        byId('documentExamBold').checked = style.bold;
        byId('documentOptionGap').value = style.option;
        byId('documentQuestionGap').value = style.question;
        byId('documentAnswerGap').value = style.between;
        byId('documentIndent').value = style.indent;
        byId('documentQuestionSize').value = style.size ?? '';
        byId('documentAnswerLine').value = style.line ?? '';
        const list = byId('pinList');
        list.replaceChildren();
        byId('documentPins').hidden = scope.value === 'all';
        if (scope.value !== 'all') {
            for (const option of [...item.querySelectorAll(':scope > p')].slice(1)) {
                const label = document.createElement('label');
                label.className = 'check';
                const pin = document.createElement('input');
                pin.type = 'checkbox';
                pin.checked = option.dataset.pinned === '1';
                label.append(pin, document.createTextNode(option.textContent));
                list.append(label);
            }
        }
    };
    byId('openQuestionFormat').onclick = () => {
        saveEditor();
        if (active().examRole === 'answer-key')
            return toast('Abre el examen para editar sus preguntas.');
        const draft = questionFormatDraft();
        if (!draft.blocks.length)
            return toast('No se encontraron preguntas con formato editable en este documento.');
        formatDraft = draft;
        scope.replaceChildren(new Option(t('Todas las preguntas') + ' (' + draft.blocks.length + ')', 'all'));
        draft.blocks.forEach((item, index) => {
            const text = item.firstElementChild.textContent.trim().slice(0, 85);
            scope.add(new Option(text, String(index)));
        });
        scope.value = 'all';
        scope.onchange();
        byId('questionFormatWarning').hidden = !draft.skipped;
        formatDialog.showModal();
    };
    byId('questionFormatForm').onsubmit = ev => {
        ev.preventDefault();
        const optionGap = byId('documentOptionGap'), questionGap = byId('documentQuestionGap');
        if (!formatDraft || !optionGap.reportValidity() || !questionGap.reportValidity())
            return;
        const format = { ...extraFormat('document'), bold: byId('documentExamBold').checked,
            option: optionGap.valueAsNumber, question: questionGap.valueAsNumber };
        const { body, blocks } = formatDraft;
        if (scope.value === 'all') {
            // Changing the indent alone must preserve per-question overrides.
            const changed = Object.fromEntries([...editedFields].map(field => [field, format[field]]));
            if (editedFields.size) {
                for (const item of blocks)
                    applyQuestionStyle(item, { ...readQuestionStyle(item), ...changed }, editedFields.has('bold'));
                active().settings.questionFormat = { ...(active().settings.questionFormat || format), ...changed };
            }
        } else {
            const selected = blocks[Number(scope.value)];
            for (const [item, lines] of formatDraft.originals) {
                if (item !== selected)
                    item.replaceWith(...lines);
            }
            const options = [...selected.querySelectorAll(':scope > p')].slice(1);
            byId('pinList').querySelectorAll('input').forEach((pin, index) => {
                if (pin.checked) options[index].dataset.pinned = '1';
                else options[index].removeAttribute('data-pinned');
            });
            const previous = readQuestionStyle(selected);
            if (Object.keys(format).some(key => format[key] !== previous[key]))
                applyQuestionStyle(selected, format, format.bold !== previous.bold);
        }
        const editor = byId('editor');
        selection = null;
        editor.replaceChildren(...body.childNodes);
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        saveEditor();
        persist();
        formatDialog.close();
        toast('Formato de preguntas aplicado al documento.');
    };
    byId('insertQuestion').onclick = () => {
        byId('pickList').replaceChildren();
        if (!state.bank.length)
            byId('pickList').textContent = 'Aún no hay preguntas en el banco.';
        for (const q of state.bank) {
            const b = document.createElement('button');
            b.className = 'pickrow';
            b.textContent = q.text + ' · ' + q.topic;
            b.onclick = () => { byId('pickDialog').close(); addQuestionFromBank(q, true); };
            byId('pickList').append(b);
        }
        byId('pickDialog').showModal();
    };
    const quotas = { topics: new Map(), tags: new Map() };
    const checkedValues = id => new Set([...byId(id).querySelectorAll('input:checked')].map(input => input.value));
    const tagValues = q => {
        const labels = FolioImport.tags(q.tags);
        return labels.length ? labels.map(label => ':' + tagKey(label)) : ['-'];
    };
    function refreshExamFilters() {
        const labels = FolioImport.tags(state.bank.flatMap(q => FolioImport.tags(q.tags)));
        const entries = labels.sort((a,b) => a.localeCompare(b, 'es')).map(label => [':' + tagKey(label), label]);
        if (state.bank.some(q => !FolioImport.tags(q.tags).length)) entries.push(['-', t('Sin etiquetas')]);
        function fill(id, rows) {
            const selected = checkedValues(id);
            const box = byId(id);
            box.replaceChildren();
            for (const [value, name] of rows) {
                const label = document.createElement('label');
                label.className = 'check';
                label.setAttribute('data-no-translate', '');
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.value = value;
                input.checked = selected.has(value);
                label.append(input, document.createTextNode(name));
                box.append(label);
            }
        }
        fill('examTopics', topics().map(topic => [topic, topic]));
        fill('examTags', entries);
    }
    byId('clearExamFilters').onclick = () => {
        all('.exam-filters input').forEach(input => input.checked = false);
        renderWeights();
        updateExam();
    };
    function candidates() {
        const subjects = checkedValues('examTopics'), tags = [...checkedValues('examTags')];
        const difficulty = byId('examDifficulty').value;
        const match = byId('tagMode').value === 'all' ? 'every' : 'some';
        return state.bank.filter(q => {
            if (difficulty && difficulty !== q.difficulty) return false;
            if (subjects.size && !subjects.has(q.topic)) return false;
            const values = tagValues(q);
            return !tags.length || tags[match](tag => values.includes(tag));
        });
    }
    function groupsFor(pool, mode) {
        const groups = new Map();
        const choices = byId(mode === 'topics' ? 'examTopics' : 'examTags');
        const selected = checkedValues(choices.id);
        for (const input of choices.querySelectorAll('input')) {
            if (selected.size && !selected.has(input.value)) continue;
            groups.set(input.value, { key: input.value, label: input.parentNode.textContent,
                n: quotas[mode].get(input.value) ?? 0, items: [] });
        }
        for (const q of pool) {
            for (const key of mode === 'topics' ? [q.topic] : tagValues(q))
                groups.get(key)?.items.push(q);
        }
        return [...groups.values()];
    }
    let previousCount = null;
    function renderWeights() {
        const mode = byId('distribution').value, container = byId('weights');
        const pool = candidates(), ts = topics(pool);
        const exact = Object.hasOwn(quotas, mode);
        const count = byId('examN');
        if (exact && previousCount === null) previousCount = count.value;
        if (!exact && previousCount !== null) {
            count.value = previousCount;
            previousCount = null;
        }
        count.readOnly = exact;
        container.classList.toggle('hidden', mode === 'random');
        container.replaceChildren();
        if (exact) {
            for (const group of groupsFor(pool, mode)) {
                const row = document.createElement('label');
                row.className = 'weightrow';
                const label = document.createElement('span');
                label.setAttribute('data-no-translate', '');
                label.textContent = group.label + ' (' + group.items.length + ')';
                const input = document.createElement('input');
                input.type = 'number';
                input.min = 0;
                input.max = Math.min(500, group.items.length);
                input.value = group.n;
                input.oninput = () => {
                    quotas[mode].set(group.key, input.value === '' ? 0 : input.valueAsNumber);
                    updateExam();
                };
                row.append(label, input);
                container.append(row);
            }
            return;
        }
        if (mode === 'random') return;
        if (!ts.length) {
            container.textContent = 'No hay temas disponibles.';
            return;
        }
        if (ts.some(t => !(t in weights)) || Object.keys(weights).some(t => !ts.includes(t))) {
            weights = Object.fromEntries(ts.map((t, i) => [t, Math.floor(100 / ts.length) + (i < 100 % ts.length ? 1 : 0)]));
        }
        for (const t of ts) {
            const row = document.createElement('div');
            row.className = 'weightrow';
            row.innerHTML = `<span>${escapeHTML(t)}</span><input type="number" min="0" max="100" step="1" value="${weights[t]}" aria-label="Porcentaje de ${escapeHTML(t)}">`;
            row.querySelector('input').oninput = ev => { weights[t] = Number(ev.target.value); updateExam(); };
            container.append(row);
        }
    }
    function planExam() {
        const mode = byId('distribution').value;
        if (Object.hasOwn(quotas, mode)) {
            const pool = candidates(), groups = groupsFor(pool, mode);
            byId('examN').value = groups.reduce((sum, g) => sum + g.n, 0);
            return FolioExams.exact(pool, groups);
        }
        return FolioExams.plan(candidates(), byId('examN').value, byId('distribution').value, weights);
    }
    function updateExam() {
        const p = planExam();
        byId('examAvailability').textContent = `${p.pool.length} preguntas disponibles con los filtros actuales. Máximo por exclusión: ${FolioExams.capacity(p.pool)}.`;
        byId('examDetails').innerHTML = p.alloc ? p.alloc.map(x => `<div class="summaryline"><span>${escapeHTML(x.topic)}</span><b>${x.n} / ${x.available}</b></div>`).join('') : '';
        if (p.error)
            byId('examDetails').insertAdjacentHTML('beforeend', `<p class="error" style="color:#b33f3f">${escapeHTML(t(p.error))}</p>`);
        else
            byId('examDetails').insertAdjacentHTML('beforeend', `<div class="summaryline"><span>${t('Total de preguntas')}</span><b>${p.n}</b></div><div class="summaryline"><span>${t('Solucionario')}</span><b>${byId('answerKey').checked ? t('Sí') : t('No')}</b></div>`);
        byId('generateExam').disabled = !!p.error;
    }
    for (const id of ['examN', 'examDifficulty', 'examTags', 'examTopics', 'tagMode', 'distribution', 'shuffleQ', 'shuffleA', 'answerKey'])
        byId(id).addEventListener(id === 'examN' ? 'input' : 'change', () => {
            if (['examDifficulty', 'examTags', 'examTopics', 'tagMode', 'distribution'].includes(id))
                renderWeights();
            updateExam();
        });
    byId('generateExam').onclick = () => {
        for (const id of ['examOptionGap', 'examQuestionGap', 'examAnswerGap', 'examIndent']) {
            if (!byId(id).reportValidity())
                return;
        }
        const plan = planExam();
        if (plan.error)
            return toast(plan.error);
        let selected = plan.selected || (plan.alloc ? plan.alloc.flatMap(a => shuffle(plan.pool.filter(q => q.topic === a.topic)).slice(0, a.n)) : shuffle(plan.pool).slice(0, plan.n));
        if (byId('shuffleQ').checked)
            selected = shuffle(selected);
        else {
            const order = new Map(state.bank.map((q, i) => [q.id, i]));
            selected.sort((a, b) => order.get(a.id) - order.get(b.id));
        }
        const title = byId('examTitle').value.trim() || t('Examen tipo test'), subject = byId('examSubject').value.trim(), instr = byId('examInstructions').value.trim(), items = selected.map(q => ({ q, options: byId('shuffleA').checked ? FolioExams.shuffleOptions(q.options) : q.options.slice() }));
        const examId = createId();
        let html = `<h1>${escapeHTML(title)}</h1>${subject ? `<p>${escapeHTML(subject)}</p>` : ''}${byId('examIdentity').checked ? `<p>${t('Nombre y apellidos:')} __________________________________</p><p>${t('Fecha:')} ____________________</p>` : ''}${instr ? `<p><i>${escapeHTML(instr).replace(/\n/g, '<br>')}</i></p>` : ''}<hr>` + items.map((x, i) => questionHTML(x.q, i + 1, x.options)).join('');
        const format = { ...extraFormat('exam'), bold: byId('examBold').checked,
            option: Number(byId('examOptionGap').value || 0), question: Number(byId('examQuestionGap').value || '10') };
        const content = document.createElement('div');
        content.innerHTML = html;
        content.querySelectorAll('.exam-item').forEach(item => applyQuestionStyle(item, format, false));
        const exam = newDocument(title, content.innerHTML);
        exam.settings.questionFormat = format;
        exam.settings.packPages = byId('examPackPages').checked;
        exam.examId = examId;
        exam.examRole = 'exam';
        if (byId('answerKey').checked) {
            const key = `<h1>${t('Solucionario')} · ${escapeHTML(title)}</h1>` + items.map((x, i) => answerKeyHTML(x.q, i + 1, x.options)).join('');
            const solution = newDocument(title + ' · ' + t('Solucionario'), key);
            solution.examId = examId;
            solution.examRole = 'answer-key';
            state.docs.unshift(solution);
        }
        addDoc(exam);
        toast('Examen generado. Si cambias el orden o las respuestas manualmente, revisa el solucionario.');
    };
    function renderTabs() {
        const box = byId('documentTabs');
        box.replaceChildren();
        for (const id of openTabs) {
            const d = state.docs.find(x => x.id === id);
            if (!d)
                continue;
            const row = document.createElement('div');
            row.className = 'document-tab' + (id === state.active ? ' active' : '');
            const b = document.createElement('button');
            b.className = 'tabname';
            b.textContent = d.title;
            b.title = d.path || d.title;
            b.setAttribute('role', 'tab');
            b.setAttribute('aria-selected', String(id === state.active));
            b.onclick = () => {
                if (state.active === id && currentView === 'editor')
                    return;
                activateDocument(id);
            };
            const c = document.createElement('button');
            c.className = 'tabclose';
            c.textContent = '×';
            c.title = 'Cerrar pestaña (el documento queda guardado en el espacio de trabajo)';
            c.onclick = () => {
                saveEditor();
                const i = openTabs.indexOf(id);
                openTabs.splice(i, 1);
                if (state.active === id) {
                    if (!openTabs.length) {
                        const n = newDocument();
                        state.docs.unshift(n);
                        openTabs.push(n.id);
                    }
                    state.active = openTabs[Math.max(0, i - 1)];
                    touchDocument(active());
                    loadEditor();
                }
                renderDocs();
                persist();
            };
            row.append(b, c);
            box.append(row);
        }
    }
    let fileBusy = false;
    const openHandles = new Map();
    async function saveFile(as = false) {
        if (fileBusy)
            return;
        fileBusy = true;
        const d = active();
        try {
            saveEditor();
            const doc = { version: 1, title: d.title, html: cleanHTML(d.html), settings: d.settings, examId: d.examId, examRole: d.examRole };
            const suggested = fileName(d.path || d.title).replace(/\.folio$/i, '') + '.folio';
            let handle = !as ? openHandles.get(d.id) : null;
            if (!handle && 'showSaveFilePicker' in window) {
                try {
                    handle = await window.showSaveFilePicker({ suggestedName: suggested, types: [{ description: 'Documento Folio', accept: { 'application/json': ['.folio'] } }] });
                }
                catch (err) {
                    if (err.name === 'AbortError')
                        return;
                    throw err;
                }
            }
            await flushWorkspace();
            if (handle) {
                const writable = await handle.createWritable();
                await writable.write(JSON.stringify(doc, null, 2));
                await writable.close();
                openHandles.set(d.id, handle);
                d.path = handle.name;
            }
            else {
                let name = suggested;
                if (as) {
                    const renamed = prompt('Nombre de archivo (.folio)', suggested);
                    if (renamed === null)
                        return;
                    name = fileName(renamed).replace(/\.folio$/i, '') + '.folio';
                }
                download(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), name);
                d.path = name;
            }
            renderDocs();
            persist();
            toast('Documento exportado: ' + d.path);
        }
        catch (err) {
            toast(err.message);
        }
        finally {
            fileBusy = false;
        }
    }
    byId('saveDoc').onclick = async () => {
        try {
            await flushWorkspace();
            toast('Guardado en este navegador. Usa «Guardar como» para obtener un archivo.');
        }
        catch (err) {
            toast(err.message);
        }
    };
    byId('saveAs').onclick = () => saveFile(true);
    byId('openDoc').onclick = () => byId('fileDoc').click();
    byId('fileDoc').onchange = async (ev) => {
        const f = ev.target.files[0];
        ev.target.value = '';
        if (!f)
            return;
        if (f.size > 15 * 1024 * 1024) {
            toast('Documento superior a 15 MB.');
            return;
        }
        try {
            let doc;
            if (/\.folio$/i.test(f.name)) {
                doc = JSON.parse(await f.text());
                if (typeof doc.html !== 'string' || typeof doc.title !== 'string')
                    throw Error('Documento .folio no válido');
            }
            else if (/\.html?$/i.test(f.name))
                doc = { html: (await f.text()).replace(/<script[\s\S]*?<\/script>/gi, ''), title: f.name.replace(/\.html?$/i, '') };
            else if (/\.txt$/i.test(f.name))
                doc = { html: '<p>' + escapeHTML(await f.text()).replace(/\r?\n/g, '<br>') + '</p>', title: f.name.replace(/\.txt$/i, '') };
            else
                throw Error('Formato no compatible: importa .folio, .html o .txt');
            const d = { ...newDocument(doc.title, cleanHTML(doc.html)), path: f.name, settings: { ...defaults, ...doc.settings }, examId: doc.examId, examRole: doc.examRole };
            addDoc(d);
            toast('Documento abierto: ' + f.name);
        }
        catch (err) {
            toast(err.message);
        }
    };
    document.addEventListener('keydown', ev => {
        if (currentView === 'editor' && ev.ctrlKey && !ev.altKey && ev.key.toLowerCase() === 's') {
            ev.preventDefault();
            if (ev.shiftKey)
                saveFile(true);
            else
                flushWorkspace().catch(err => toast(err.message));
        }
        if (ev.ctrlKey && !ev.altKey && ev.key.toLowerCase() === 'o') {
            ev.preventDefault();
            byId('openDoc').click();
        }
    });
    function validQuestion(q) { return q && typeof q.text === 'string' && q.text.trim() && typeof q.topic === 'string' && q.topic.trim() && ['Fácil', 'Media', 'Difícil'].includes(q.difficulty) && Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 10 && q.options.every(o => o && typeof o.id === 'string' && typeof o.text === 'string' && o.text.trim()) && new Set(q.options.map(o => o.id)).size === q.options.length && q.options.some(o => o.id === q.correct); }
    function normalizeQuestion(q) { return { id: createId(), displayId: Number.isSafeInteger(q.displayId) && q.displayId > 0 ? q.displayId : undefined, text: q.text, topic: q.topic, exclusionGroup: typeof q.exclusionGroup === 'string' ? q.exclusionGroup.trim() : '', tags: FolioImport.tags(q.tags), difficulty: q.difficulty, options: q.options.map(o => ({ id: o.id, text: o.text, pinned: o.pinned === true })), correct: q.correct, explanation: typeof q.explanation === 'string' ? q.explanation : '' }; }
    function jsonDownload(data, name) { download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), name); }
    byId('exportCSV').onclick = () => download(
        new Blob([FolioImport.exportCSV(state.bank)], { type: 'text/csv;charset=utf-8' }), 'folio-banco.csv');
    byId('exportBank').onclick = () => jsonDownload({ version: 1, questions: state.bank }, 'folio-banco.json');
    byId('importBank').onclick = () => byId('fileBank').click();
    let pendingImport = [];
    const IMPORT_PAGE_SIZE = 40;
    let importPage = 0, importWarning = '';
    const IMPORT_DIFFICULTIES = ['Fácil', 'Media', 'Difícil'];
    // Each pending question owns its own metadata. Rebuilding a paginated page
    // never destroys previously edited topic/difficulty values.
    function renderImportPage() {
        const begin = importPage * IMPORT_PAGE_SIZE, end = Math.min(pendingImport.length, begin + IMPORT_PAGE_SIZE);
        byId('importPageState').textContent = `${begin + 1}–${end} de ${pendingImport.length}`;
        byId('importPrevious').disabled = begin === 0;
        byId('importNext').disabled = end >= pendingImport.length;
        byId('importList').replaceChildren();
        for (let i = begin; i < end; i++) {
            const q = pendingImport[i], row = document.createElement('section');
            row.className = 'import-item';
            const title = document.createElement('p');
            title.className = 'questiontext';
            title.setAttribute('data-no-translate', '');
            title.textContent = `${i + 1}. ${q.text}`;
            const evidence = document.createElement('p');
            evidence.className = 'evidence' + (q.answer < 0 ? ' uncertain' : '');
            evidence.textContent = q.evidence || 'Respuesta no identificada: selecciona una opción.';
            const include = document.createElement('label'), chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.checked = !!q.include;
            include.append(chk, ' Incluir esta pregunta');
            chk.onchange = () => q.include = chk.checked;
            row.append(title, evidence, include);
            const metadata = document.createElement('div');
            metadata.className = 'import-metadata';
            const topicLabel = document.createElement('label');
            topicLabel.textContent = 'Tema';
            const topicInput = document.createElement('input');
            topicInput.type = 'text';
            topicInput.className = 'import-question-topic';
            topicInput.setAttribute('aria-label', `Tema de la pregunta ${i + 1}`);
            topicInput.setAttribute('list', 'topicList');
            topicInput.maxLength = 180;
            topicInput.value = q.topic || '';
            topicInput.oninput = () => { q.topic = topicInput.value; topicInput.setCustomValidity(''); };
            topicLabel.append(topicInput);
            const difficultyLabel = document.createElement('label');
            difficultyLabel.textContent = 'Dificultad';
            const difficultySelect = document.createElement('select');
            difficultySelect.className = 'import-question-difficulty';
            difficultySelect.setAttribute('aria-label', `Dificultad de la pregunta ${i + 1}`);
            for (const level of IMPORT_DIFFICULTIES) {
                const opt = document.createElement('option');
                opt.value = level;
                opt.textContent = level;
                difficultySelect.append(opt);
            }
            difficultySelect.value = q.difficulty;
            difficultySelect.onchange = () => q.difficulty = difficultySelect.value;
            difficultyLabel.append(difficultySelect);
            const tagsLabel = document.createElement('label');
            tagsLabel.textContent = t('Etiquetas opcionales');
            const tagsInput = document.createElement('input');
            tagsInput.value = FolioImport.tags(q.tags).join(', ');
            tagsInput.oninput = () => { q.tags = FolioImport.tags(tagsInput.value); };
            tagsLabel.append(tagsInput);
            const groupLabel = document.createElement('label');
            groupLabel.textContent = t('Grupo de exclusión');
            const groupInput = document.createElement('input');
            groupInput.value = q.exclusionGroup || '';
            groupInput.oninput = () => { q.exclusionGroup = groupInput.value.trim(); };
            groupLabel.append(groupInput);
            metadata.append(topicLabel, difficultyLabel, tagsLabel, groupLabel);
            row.append(metadata);
            for (const [j, o] of q.options.entries()) {
                const label = document.createElement('label'), radio = document.createElement('input');
                radio.type = 'radio';
                radio.name = 'import-' + i;
                radio.checked = q.answer === j;
                radio.onchange = () => { q.answer = j; q.include = true; q.evidence = 'Respuesta confirmada manualmente'; q.confidence = 'high'; chk.checked = true; evidence.textContent = q.evidence; evidence.classList.remove('uncertain'); };
                const t = document.createElement('span');
                t.className = 'import-option';
                t.setAttribute('data-no-translate', '');
                t.textContent = String.fromCharCode(65 + j) + ') ' + o;
                label.append(radio, t);
                row.append(label);
            }
            byId('importList').append(row);
        }
    }
    function showImport(items, warning = '') {
        pendingImport = items;
        importPage = 0;
        importWarning = warning;
        const defaultTopic = byId('importTopic').value.trim() || 'Importado';
        const defaultDifficulty = byId('importDifficulty').value;
        for (const q of items) {
            q.topic = typeof q.topic === 'string' && q.topic.trim() ? q.topic.trim() : defaultTopic;
            q.difficulty = IMPORT_DIFFICULTIES.includes(q.difficulty) ? q.difficulty : defaultDifficulty;
            q.include = q.answer >= 0;
        }
        const direct = items.filter(x => x.answer >= 0).length;
        byId('importSummary').textContent = `${items.length} preguntas detectadas · ${direct} con respuesta propuesta · ${items.length - direct} pendientes. ${warning}`;
        renderImportPage();
        byId('importDialog').showModal();
    }
    byId('importPrevious').onclick = () => { importPage = Math.max(0, importPage - 1); renderImportPage(); };
    byId('importNext').onclick = () => { importPage = Math.min(Math.ceil(pendingImport.length / IMPORT_PAGE_SIZE) - 1, importPage + 1); renderImportPage(); };
    byId('importApplyAll').onclick = () => {
        const topic = byId('importTopic').value.trim(), difficulty = byId('importDifficulty').value;
        if (!topic)
            return toast('Indica un tema para la asignación masiva.');
        if (!IMPORT_DIFFICULTIES.includes(difficulty))
            return toast('Dificultad no válida.');
        for (const q of pendingImport) {
            q.topic = topic;
            q.difficulty = difficulty;
        }
        renderImportPage();
        toast(`Tema y dificultad aplicados a ${pendingImport.length} preguntas. Puedes personalizarlos individualmente.`);
    };
    byId('importConfirm').onclick = () => {
        const existing = new Set(state.bank.map(q => q.text.trim().toLowerCase()));
        const invalid = pendingImport.findIndex(q => q.include && q.answer >= 0 && q.answer < q.options.length && !existing.has(q.text.trim().toLowerCase()) && (!q.topic?.trim() || !IMPORT_DIFFICULTIES.includes(q.difficulty)));
        if (invalid >= 0) {
            importPage = Math.floor(invalid / IMPORT_PAGE_SIZE);
            renderImportPage();
            byId('importList').querySelectorAll('.import-question-topic')[invalid % IMPORT_PAGE_SIZE]?.focus();
            return toast(`Revisa el tema y la dificultad de la pregunta ${invalid + 1}.`);
        }
        let n = 0, skipped = 0;
        for (const q of pendingImport) {
            if (!q.include || q.answer < 0 || q.answer >= q.options.length || existing.has(q.text.trim().toLowerCase())) {
                skipped++;
                continue;
            }
            const options = q.options.map((text, index) => ({ id: createId(), text, pinned: q.pins?.[index] === true }));
            state.bank.push({ id: createId(), displayId: takeQuestionDisplayId(), text: q.text, topic: q.topic.trim(), exclusionGroup: typeof q.exclusionGroup === 'string' ? q.exclusionGroup.trim() : '', tags: FolioImport.tags(q.tags), difficulty: q.difficulty, options, correct: options[q.answer].id, explanation: q.explanation || '' });
            existing.add(q.text.trim().toLowerCase());
            n++;
        }
        if (n)
            markBankDirty();
        persist();
        renderBank();
        byId('importDialog').close();
        toast(`${n} preguntas importadas · ${skipped} omitidas.`);
    };
    byId('fileBank').onchange = async (ev) => {
        const f = ev.target.files[0];
        ev.target.value = '';
        if (!f)
            return;
        const button = byId('importBank');
        button.disabled = true;
        button.textContent = 'Analizando…';
        try {
            if (f.size > 32 * 1024 * 1024)
                throw Error('El archivo supera 32 MB.');
            let items = [], warning = '';
            if (/\.json$/i.test(f.name)) {
                const data = JSON.parse(await f.text()), qs = Array.isArray(data) ? data : data.questions;
                if (!Array.isArray(qs) || !qs.every(validQuestion))
                    throw Error('Formato JSON de Folio no válido.');
                items = qs.map(q => ({ text: q.text, options: q.options.map(o => o.text), pins: q.options.map(o => o.pinned === true), answer: q.options.findIndex(o => o.id === q.correct), topic: q.topic, exclusionGroup: typeof q.exclusionGroup === 'string' ? q.exclusionGroup.trim() : '', tags: FolioImport.tags(q.tags), difficulty: q.difficulty, explanation: q.explanation, evidence: 'Respuesta del archivo JSON' }));
            }
            else if (/\.(html?|txt|csv)$/i.test(f.name)) {
                items = FolioImport.parseFile(await f.text(), f.name);
            }
            else {
                const data = await FolioBinaryImport.parse(f);
                items = FolioImport.parseLines(data.lines || []);
                warning = data.warning || '';
                if (!items.length && data.styled?.length) {
                    items = FolioImport.parseLines(data.styled);
                    warning = 'Revisa las respuestas. No se pudieron leer las marcas gráficas.';
                }
            }
            if (!items.length)
                throw Error('No se encontraron preguntas con opciones reconocibles. ' + warning);
            showImport(items, warning);
        }
        catch (err) {
            toast(err.message);
        }
        finally {
            button.disabled = false;
            button.textContent = 'Importar banco';
        }
    };
    byId('requestPersistence').onclick = async () => {
        let granted = false;
        try {
            granted = await navigator.storage?.persist?.();
        } catch (error) { console.warn(error); }
        byId('persistenceResult').textContent = t(granted
            ? 'Almacenamiento persistente concedido.'
            : 'No se concedió almacenamiento persistente. Exporta copias en JSON.');
    };
    byId('backup').onclick = () => { saveEditor(); jsonDownload({ version: 2, exportedAt: new Date().toISOString(), ...state }, 'folio-espacio.json'); };
    byId('restore').onclick = () => byId('fileBackup').click();
    async function backupsRequest(path, method = 'GET', body) {
        if (path === '' && method === 'GET')
            return { backups: await FolioStore.listBackups() };
        if (path === '/create' && method === 'POST')
            return FolioStore.createBackup('Manual');
        if (path === '/restore' && method === 'POST')
            return FolioStore.restoreBackup(body.name);
        throw Error('Operación de recuperación no admitida');
    }
    const recoveryDialog = byId('recoveryDialog'), backupItems = byId('backupItems'), backupStatus = byId('backupStatus');
    function readableDate(s) {
        try {
            return new Date(s).toLocaleString(FolioI18n.language === 'en' ? 'en-GB' : 'es-ES');
        }
        catch {
            return s;
        }
    }
    async function listRecovery() {
        backupItems.replaceChildren();
        backupStatus.textContent = 'Cargando copias locales…';
        const { backups } = await backupsRequest('');
        backupStatus.textContent = `${backups.length} copias en IndexedDB de este navegador · se conservan hasta 24`;
        if (!backups.length) {
            backupItems.textContent = 'Todavía no hay copias. Puedes crear una ahora.';
            return;
        }
        for (const item of backups) {
            const row = document.createElement('div');
            row.className = 'recovery-item';
            const details = document.createElement('div');
            details.textContent = [item.label, readableDate(item.created)].filter(Boolean).join(' · ');
            const size = document.createElement('small');
            size.textContent = (item.size / 1024).toFixed(0) + ' KB';
            details.append(size);
            const restoreButton = document.createElement('button');
            restoreButton.className = 'outline';
            restoreButton.textContent = 'Restaurar';
            restoreButton.onclick = async () => {
                if (!confirm('¿Restaurar los documentos y preguntas de ' + readableDate(item.created) + '? Se guardará antes una copia del estado actual.'))
                    return;
                restoreButton.disabled = true;
                try {
                    await flushWorkspace();
                    await backupsRequest('/restore', 'POST', { name: item.name });
                    recoveryDialog.close();
                    location.reload();
                }
                catch (err) {
                    restoreButton.disabled = false;
                    toast(err.message);
                }
            };
            row.append(details, restoreButton);
            backupItems.append(row);
        }
    }
    byId('backupHistory').onclick = async () => {
        recoveryDialog.showModal();
        try {
            await listRecovery();
        }
        catch (err) {
            backupStatus.textContent = err.message;
        }
    };
    byId('createRecovery').onclick = async () => {
        const btn = byId('createRecovery');
        btn.disabled = true;
        try {
            await flushWorkspace();
            await backupsRequest('/create', 'POST');
            await listRecovery();
            toast('Punto de recuperación creado.');
        }
        catch (err) {
            toast(err.message);
        }
        finally {
            btn.disabled = false;
        }
    };
    byId('closeRecovery').onclick = () => recoveryDialog.close();
    byId('fileBackup').onchange = async (ev) => {
        const f = ev.target.files[0];
        ev.target.value = '';
        if (!f)
            return;
        try {
            const x = JSON.parse(await f.text());
            if (!Array.isArray(x.docs) || !x.docs.length || !x.docs.every(d => d && typeof d.title === 'string' && typeof d.html === 'string') || !Array.isArray(x.bank) || !x.bank.every(validQuestion))
                throw Error('Archivo de copia inválido.');
            if (!confirm('¿Reemplazar los documentos y preguntas actuales con esta copia?'))
                return;
            await flushWorkspace();
            await backupsRequest('/create', 'POST');
            state = {
                docs: x.docs.map(d => ({ id: createId(), title: d.title, html: cleanHTML(d.html), settings: { ...defaults, ...d.settings }, updated: Number(d.updated) || Date.now(), lastOpened: Number(d.lastOpened) || 0, examId: d.examId, examRole: d.examRole })),
                bank: x.bank.map(q => ({ ...normalizeQuestion(q), id: typeof q.id === 'string' && /^[\w-]{1,128}$/.test(q.id) ? q.id : createId() })),
                nextQuestionNumber: x.nextQuestionNumber
            };
            selectedQuestions.clear();
            initializeQuestionDisplayIds();
            state.active = state.docs[0].id;
            openTabs = state.docs.map(d => d.id);
            state.openTabs = openTabs;
            markBankDirty();
            loadEditor();
            renderBank();
            showView('editor');
            persist();
            toast('Copia restaurada.');
        }
        catch (err) {
            toast(err.message);
        }
    };
    document.addEventListener('folio:languagechange', () => {
        const examTitle = byId('examTitle');
        if (['Examen tipo test', 'Multiple-choice exam'].includes(examTitle.value))
            examTitle.value = t('Examen tipo test');
        const instructions = byId('examInstructions');
        if (['Seleccione una única respuesta correcta por pregunta.', 'Choose one correct answer per question.'].includes(instructions.value))
            instructions.value = t('Seleccione una única respuesta correcta por pregunta.');
        renderDocs();
        renderBank();
        wordCount();
        if (currentView === 'exam') updateExam();
        if (!byId('recoveryDialog').open) return;
        listRecovery().catch(console.warn);
    });
    touchDocument(active());
    loadEditor();
    renderBank();
    if (FolioI18n.language === 'en') {
        byId('examTitle').value = t('Examen tipo test');
        byId('examInstructions').value = t('Seleccione una única respuesta correcta por pregunta.');
    }
    persist();
    byId('download').textContent = t('Imprimir / PDF');
    byId('preview').textContent = t('Ver páginas');
    byId('engineState').textContent = t('100 % local · IndexedDB');
    FolioUpdates.start(flushWorkspace);
    if (storageError)
        toast('Almacenamiento IndexedDB no disponible: ' + storageError.message);
    else if (checkpointFailed)
        toast('No se pudo crear la copia local. Exporta el espacio completo en JSON.');
    else
        saveQueue.then(() => FolioStore.backupIfDue()).catch(err => console.warn('Copia automática:', err));
})();
