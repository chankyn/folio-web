'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../docs/updates.js'), 'utf8');
function events() {
    const listeners = {};
    return {
        addEventListener(type, fn) { listeners[type] = fn; },
        fire(type, data) { return listeners[type]?.(data); }
    };
}
async function setup({ pending = true, fail = false } = {}) {
    const elements = { updateNotice: { hidden: true } };
    const calls = [];
    const document = { ...events(), body: {}, getElementById: id => elements[id] ||= {} };
    const window = { ...events(), isSecureContext: true, setInterval(fn) { this.tick = fn; } };
    const worker = version => ({
        ...events(),
        postMessage({type}) {
            if (type === 'FOLIO_VERSION') sw.fire('message', { source: this, data: {type, version} });
            else calls.push(type);
        }
    });
    const next = worker('2');
    const registration = { ...events(), waiting: pending ? next : null, active: worker('1'),
        async update() { calls.push('check'); } };
    const sw = { ...events(), controller: registration.active, register: async () => registration };
    const api = vm.runInNewContext(source + '\nFolioUpdates', {
        FOLIO_RELEASE: '1', FolioI18n: {t: s => s}, document, window, navigator: {serviceWorker:sw, onLine:true},
        location: {reload: () => calls.push('reload')}, setTimeout: fn => { window.timeout = fn; }, clearTimeout() {}
    });
    await api.start(async () => { calls.push('save'); if (fail) throw Error('Storage'); });
    function activate() {
        registration.waiting = null;
        sw.controller = next;
        sw.fire('controllerchange');
    }
    return { elements, document, window, calls, activate, registration, next };
}
test('Muestra la versión instalada y espera a la descarga antes de avisar', async () => {
    const {elements, registration, next} = await setup({pending:false});
    assert.equal(elements.installedVersion.textContent, 'WEB · 1');
    assert.equal(elements.updateNotice.hidden, true);
    registration.installing = next;
    registration.fire('updatefound');
    assert.equal(elements.updateNotice.hidden, true);
    registration.waiting = next;
    next.state = 'installed';
    next.fire('statechange');
    assert.equal(elements.availableVersion.textContent, 'v2');
    assert.equal(elements.updateNotice.hidden, false);
});
test('Guarda antes de activar y espera al cambio de controlador para recargar', async () => {
    const {elements, calls, activate} = await setup();
    await elements.updateNow.onclick();
    await elements.updateNow.onclick();
    assert.deepEqual(calls, ['save','FOLIO_ACTIVATE']);
    activate();
    assert.deepEqual(calls, ['save','FOLIO_ACTIVATE','reload']);
});
test('Si no puede guardar, conserva el editor sin activar ni recargar', async () => {
    const {elements, calls, document} = await setup({fail:true});
    await elements.updateNow.onclick();
    assert.deepEqual(calls, ['save']);
    assert.equal(document.body.inert, false);
    assert.equal(elements.updateNow.disabled, false);
});
test('Aplazar mantiene la sesión y respeta las comprobaciones en segundo plano', async () => {
    const {elements, calls, window, document} = await setup();
    elements.updateLater.onclick();
    await window.tick();
    document.hidden = true;
    await window.tick();
    assert.deepEqual(calls, ['check']);
    assert.equal(elements.updateNotice.hidden, true);
});
test('La activación desde otra pestaña no descarta cambios locales', async () => {
    const {elements, calls, activate} = await setup();
    activate();
    assert.deepEqual(calls, []);
    await elements.updateNow.onclick();
    assert.deepEqual(calls, ['save','reload']);
});
test('Una activación sin respuesta devuelve el control al editor', async () => {
    const {elements, window, document} = await setup();
    await elements.updateNow.onclick();
    window.timeout();
    assert.equal(document.body.inert, false);
    assert.equal(elements.updateNow.disabled, false);
});
