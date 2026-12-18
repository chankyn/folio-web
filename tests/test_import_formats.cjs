'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseLines } = require('../docs/import.js');

test('PDF con signos mal codificados, negrita y resaltado', () => {
    const items = parseLines(['\x03çColor\x03æ', 'A. Azul', { text: 'B. Verde', bold: true },
        '\x03çNombre\x03æ', { text: 'a. Ana', highlight: true }, 'b. Luis']);
    assert.deepEqual(items.map(q => [q.text, q.answer]), [['¿Color?', 1], ['¿Nombre?', 0]]);
});
test('Enunciados sin número, continuaciones y color', () => {
    const items = parseLines(['Elige una ciudad', '(a) León', '(b) Alcalá', 'la Real',
        '¿Qué opción', 'prefieres?', 'A — Uno', { text: 'B — Dos', color: true }]);
    assert.deepEqual(items[0].options, ['León', 'Alcalá la Real']);
    assert.equal(items[1].text, '¿Qué opción prefieres?');
    assert.equal(items[1].answer, 1);
});
test('Numeración, símbolos y clave explícita', () => {
    const items = parseLines(['1.- Uno', 'A) Sí B) No ✓', '(2) Dos', 'a: Uno', 'b: Dos',
        'Pregunta 3: Tres', '● a. A', 'b. B', 'Solucionario', '2-B']);
    assert.deepEqual(items.map(q => q.answer), [1, 1, 0]);
});
test('Marcas contradictorias o ausentes requieren revisión', () => {
    for (const mark of ['', '✓']) {
        const [q] = parseLines(['¿Cuál?', mark + 'A. Uno', mark + 'B. Dos']);
        assert.equal(q.answer, -1);
        assert.equal(q.confidence, 'review');
    }
});
