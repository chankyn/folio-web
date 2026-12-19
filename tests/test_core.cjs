'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const documents = require('../docs/document-catalog.js');
const exams = require('../docs/exam-planner.js');
const pages = require('../docs/pages.js');

const fixture = [
  { id: 'a', title: 'Macroeconomía', path: 'repaso-1.folio', updated: 100, lastOpened: 300 },
  { id: 'b', title: 'Economía Pública', path: 'tema-impuestos.folio', updated: 250, lastOpened: 250 },
  { id: 'c', title: 'Introducción', updated: 200, lastOpened: 200 }
];

test('Los documentos se abren ordenados por último uso', () => {
  assert.deepEqual(documents.findAndSort(fixture).map(doc => doc.id), ['a', 'b', 'c']);
  assert.deepEqual(documents.findAndSort(fixture, '', 'modified').map(doc => doc.id), ['b', 'c', 'a']);
});

test('La búsqueda reconoce acentos y el nombre físico de un .folio', () => {
  assert.deepEqual(documents.findAndSort(fixture, 'economia').map(doc => doc.id), ['a', 'b']);
  assert.deepEqual(documents.findAndSort(fixture, 'TEMA IMPUESTOS').map(doc => doc.id), ['b']);
  assert.deepEqual(documents.findAndSort(fixture, 'repaso-1').map(doc => doc.id), ['a']);
  assert.equal(documents.filename({ path: 'D:\\clase\\examen.folio' }), 'examen.folio');
  assert.equal(fixture[0].updated, 100, 'ordenar o buscar no cambia la fecha de edición');
});

test('La planificación aleatoria respeta el número solicitado', () => {
  const pool = Array.from({ length: 12 }, (_, i) => ({ topic: i < 7 ? 'A' : 'B' }));
  assert.equal(exams.plan(pool, 10).n, 10);
  assert.equal(exams.plan(pool, 13).error !== undefined, true);
  assert.equal(exams.plan(pool, 0).error !== undefined, true);
});

test('El reparto por porcentajes suma exactamente el total', () => {
  const pool = Array.from({ length: 20 }, (_, i) => ({ topic: i < 10 ? 'Tema 1' : 'Tema 2' }));
  const plan = exams.plan(pool, 7, 'weighted', { 'Tema 1': 60, 'Tema 2': 40 });
  assert.equal(plan.error, undefined);
  assert.deepEqual(plan.alloc.map(item => item.n), [4, 3]);
  assert.equal(plan.alloc.reduce((total, item) => total + item.n, 0), 7);
});

test('El reparto rechaza temas sin suficientes preguntas', () => {
  const pool = [
    { topic: 'Tema 1' }, { topic: 'Tema 1' },
    { topic: 'Tema 2' }, { topic: 'Tema 2' }, { topic: 'Tema 2' }, { topic: 'Tema 2' }
  ];
  const plan = exams.plan(pool, 6, 'weighted', { 'Tema 1': 75, 'Tema 2': 25 });
  assert.match(plan.error, /Tema 1/);
});

test('Mezclar preguntas no altera el banco original', () => {
  const original = ['a', 'b', 'c', 'd'];
  const copy = exams.shuffle(original, () => 0.25);
  assert.deepEqual(original, ['a', 'b', 'c', 'd']);
  assert.deepEqual([...copy].sort(), [...original].sort());
});

test('La numeración de páginas admite formatos arábigo, romano y alfabético', () => {
  assert.equal(pages.formatPageNumber(8, 'arabic'), '8');
  assert.equal(pages.formatPageNumber(8, 'roman-upper'), 'VIII');
  assert.equal(pages.formatPageNumber(8, 'roman-lower'), 'viii');
  assert.equal(pages.formatPageNumber(27, 'alpha-upper'), 'AA');
  assert.equal(pages.formatPageNumber(27, 'alpha-lower'), 'aa');
  assert.equal(pages.formatPageNumber(4000, 'roman-upper'), '4000');
});

test('Las hojas verticales mantienen los márgenes de impresión y la separación', () => {
  for (const paper of ['a4', 'letter']) {
    for (const orientation of ['portrait', 'landscape']) {
      for (const margin of [1.5, 2.5, 3.5]) {
        const layout = pages.geometry({ paper, orientation, margin });
        const { width, height, padding, innerWidth, innerHeight, gap } = layout;
        assert.ok(Math.abs(innerWidth + 2 * padding - width) < 0.001);
        assert.ok(Math.abs(innerHeight + 2 * padding - height) < 0.001);
        assert.equal(gap, 25);
      }
    }
  }
});

test('Exclusión opcional y normalizada en examen aleatorio y CSV', () => {
  const pool = [' IPC  anual ', 'ipc ANUAL', '', undefined].map((exclusionGroup, id) => ({
    id, exclusionGroup, topic:'Tema', text:'Texto ' + id, difficulty:'Media',
    options:[{id:1,text:'Sí'},{id:2,text:'No'}], correct:1
  }));
  assert.equal(exams.capacity(pool), 3);
  assert.match(exams.plan(pool,4).error,/exclusión/);
  for (let i=0;i<100;i++) {
    const {selected} = exams.plan(pool,3);
    assert.equal(selected.filter(q=>q.exclusionGroup).length,1);
    assert.equal(selected.length,3);
  }
  const bank = require('../docs/import.js');
  const data = bank.parseFile(bank.exportCSV(pool),'bank.csv');
  assert.equal(data[1].exclusionGroup,'ipc ANUAL');
  assert.equal(data[2].exclusionGroup,'');
});

test('Reasigna grupos compartidos entre cuotas y respeta porcentajes', () => {
  const a = {id:1,topic:'A',exclusionGroup:'par'};
  const b = {id:2,topic:'B',exclusionGroup:'Par'};
  const c = {id:3,topic:'A'};
  const pool = [a,b,c];
  const quotas = [{label:'X',items:[a,c],n:1},{label:'Y',items:[b],n:1}];
  const result = exams.exact(pool,quotas,()=>0.99);
  assert.deepEqual(new Set(result.selected),new Set([b,c]));
  assert.deepEqual(new Set(exams.plan(pool,2,'weighted',{A:50,B:50}).selected),new Set([b,c]));
  assert.ok(exams.plan([a,b],2,'weighted',{A:50,B:50}).error);
});
