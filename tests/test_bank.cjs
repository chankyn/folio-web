'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { tags, parseFile, exportCSV } = require('../docs/import.js');
const csv = text => parseFile(text, 'banco.csv');

test('Etiquetas opcionales sin duplicados ni cambios de acentos', () => {
    assert.deepEqual(tags(undefined), []);
    assert.deepEqual(tags(' Turismo, turismo; IPC | León, Leo\u0301n, '), ['Turismo', 'IPC', 'León']);
});
test('CSV conserva campos multilínea, fórmulas como texto, etiquetas y entre 2 y 10 opciones', () => {
    const bank = [2, 4, 10].map(n => ({
        text: '¿Por qué "sí"; o no?\n' + n, topic: 'Economía, turismo', difficulty: 'Difícil',
        options: Array.from({length:n}, (_, id) => ({id, text:'=' + id})),
        correct: n - 1, tags: n === 2 ? undefined : ['IPC', 'Parcial 1'], explanation: 'A; "B"\nC'
    }));
    const data = exportCSV(bank);
    assert.ok(data.includes("'=0"));
    const items = csv(data);
    assert.equal(items.length, 3);
    items.forEach((q, i) => {
        const original = bank[i];
        for (const field of ['text', 'topic', 'difficulty', 'explanation'])
            assert.equal(q[field], original[field]);
        assert.deepEqual(q.tags, original.tags || []);
        assert.deepEqual(q.options, original.options.map(x => x.text));
        assert.equal(q.answer, original.correct);
    });
});
test('CSV externo con columnas reordenadas, vacías y clave desconocida', () => {
    const [q, other] = csv('question,C,B,A,correct,tags\nQ,three,,one,C,"x,y"\nZ,,two,one,C,');
    assert.deepEqual(q.options, ['one', 'three']);
    assert.equal(q.answer, 1);
    assert.deepEqual(q.tags, ['x','y']);
    assert.equal(other.answer, -1);
    assert.throws(() => csv('Pregunta;A;B\nFila;una;'));
    assert.throws(() => csv('Pregunta;A;B\nFila;una;"dos'));
});
test('Punto de recuperación una vez por versión, con límite de 24', async () => {
    const stores = { meta: new Map(), snapshots: new Map() };
    function request(result) {
        const req = { result };
        queueMicrotask(() => req.onsuccess());
        return req;
    }
    const db = { transaction() {
        const tx = { objectStore(name) {
            const map = stores[name];
            return { get: key => request(map.get(key)), getAllKeys: () => request([...map.keys()]),
                put: value => map.set(value.key || value.name, structuredClone(value)), delete: key => map.delete(key) };
        }};
        setImmediate(() => tx.oncomplete());
        return tx;
    }};
    const indexedDB = { open: () => request(db) };
    const source = fs.readFileSync(require.resolve('../docs/browser-store.js'), 'utf8');
    const store = vm.runInNewContext(source + '\nFolioStore', {indexedDB, window: {indexedDB}, crypto: require('node:crypto')});
    const old = { docs: [{id:'d'}], bank: [{text:'Antigua'}] };
    await store.checkpoint('1', old);
    await store.checkpoint('1', old);
    assert.equal(stores.snapshots.size, 1);
    assert.deepEqual([...stores.snapshots.values()][0].bank, old.bank);
    for (let i = 2; i <= 30; i++) await store.checkpoint(String(i), old);
    assert.equal(stores.snapshots.size, 24);
    assert.equal(stores.meta.get('lastRelease').version, '30');
});

const { exact } = require('../docs/exam-planner.js');
const { parseLines } = require('../docs/import.js');

test('Reasigna la pregunta compartida sin duplicarla', () => {
    const [a,b,c] = ['a','b','c'].map(id => ({id}));
    const pool = [a,b,c];
    const plan = exact(pool, [
        {label:'Macro', n:1, items:[a,b]},
        {label:'Micro', n:2, items:[a,c]}
    ], () => 0.99);
    assert.deepEqual(new Set(plan.selected), new Set(pool));
    assert.equal(plan.selected.length, 3);
    assert.equal(plan.n, 3);
    assert.ok(exact(pool, [{label:'X', n:1, items:[a]}, {label:'Y', n:1, items:[a]}]).error);
});
test('Rechaza cuotas fraccionarias, negativas y superiores al máximo', () => {
    for (const n of [0, -1, 1.5, 501]) assert.ok(exact([], [{label:'A', n, items:[]}]).error);
});
test('Cursiva aislada, cursiva común y claves explícitas', () => {
    const lines = [{text:'1. ¿Color?', italic:true}, {text:'A) Verde', italic:true}, {text:'B) Azul'}];
    assert.equal(parseLines(lines)[0].answer, 0);
    assert.equal(parseLines([...lines,'Clave: B'])[0].answer, 1);
    lines[2].italic = true;
    assert.equal(parseLines(lines)[0].answer, -1);
});

const { shuffleOptions } = require('../docs/exam-planner.js');

test('Anclajes en cualquier posición, sin alterar el banco', () => {
    for (let mask = 0; mask < 16; mask++) {
        const original = [0,1,2,3].map(id => ({ id, pinned: Boolean(mask & (1 << id)) }));
        const mixed = shuffleOptions(original, free => free.reverse());
        const freeIds = original.filter(o => !o.pinned).map(o => o.id).reverse();
        assert.deepEqual(original.map(o => o.id), [0,1,2,3]);
        assert.deepEqual(mixed.filter(o => !o.pinned).map(o => o.id), freeIds);
        original.forEach((o, i) => { if (o.pinned) assert.equal(mixed[i], o); });
    }
});

test('El CSV conserva anclajes y los bancos anteriores se importan sin anclajes', () => {
    const options = ['Una','Dos','Tres','Todas'].map((text,id) => ({id, text, pinned:id === 1 || id === 3}));
    const [item] = csv(exportCSV([{text:'Pregunta',topic:'Macro',difficulty:'Media',options,correct:3}]));
    assert.deepEqual(item.pins, [false,true,false,true]);
    assert.equal(item.answer, 3);
    assert.deepEqual(csv('Pregunta;A;B;Correcta\nQ;Sí;No;B')[0].pins, [false,false]);
    assert.throws(() => csv('Pregunta;A;B;Ancladas\nQ;Sí;No;D'));
});
