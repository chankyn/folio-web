'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const documents = require('../docs/document-catalog.js');
const exams = require('../docs/exam-planner.js');
const pages = require('../docs/pages.js');
const lists = require('../docs/lists.js');
const word = require('../docs/word-export.js');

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

test('La numeración de listas continúa tras párrafos intermedios', () => {
  const list = (count, start = null) => ({
    tagName: 'OL', nodeType: 1, children: Array.from({ length: count }, () => ({
      tagName: 'LI', getAttribute: () => null
    })),
    getAttribute(name) { return name === 'data-list-style' ? 'decimal' : name === 'start' ? start : null; },
    setAttribute(name, value) { if (name === 'start') this.start = value; }
  });
  const first = list(2), resumed = list(1);
  const paragraph = { tagName: 'P', nodeType: 1 };
  const textBlock = { tagName: 'DIV', nodeType: 1, matches: () => false, querySelector: () => null };
  lists.continueNumbering({ childNodes: [first, paragraph, textBlock, resumed] });
  assert.equal(resumed.start, '3');
  const separated = list(1);
  lists.continueNumbering({ childNodes: [first, { tagName: 'H2', nodeType: 1 }, separated] });
  assert.equal(separated.start, undefined);
});

test('La exportación Word genera un DOCX con texto, listas numeradas y tablas', async () => {
  const text = value => ({ nodeType: 3, nodeValue: value });
  const element = (tagName, childNodes = [], attrs = {}) => ({
    nodeType: 1, tagName: tagName.toUpperCase(), childNodes,
    children: childNodes.filter(node => node.nodeType === 1),
    style: { getPropertyValue: name => attrs['style:' + name] || '' },
    classList: { contains: name => String(attrs.class || '').split(/\s+/).includes(name) },
    getAttribute: name => attrs[name] ?? '',
    querySelector: () => null
  });
  const paragraph = element('p', [text('A <Word> '), element('strong', [text('document')])]);
  const prompt = element('p', [text('1. Question')]);
  const answer = element('p', [text('a) Answer')]);
  const exam = element('div', [prompt, answer], {
    class: 'exam-item', 'style:--question-indent': '2mm', 'style:--question-size': '12pt',
    'style:--question-gap': '10pt', 'style:--option-gap': '2pt'
  });
  const item = element('li', [text('Third item')]);
  const list = element('ol', [item], { start: '3', 'data-list-style': 'decimal' });
  const cell = element('td', [element('p', [text('Cell')])]);
  const secondCell = element('td', [element('p', [text('Second cell')])]);
  const row = element('tr', [cell, secondCell]);
  row.cells = [cell, secondCell];
  const columns = element('colgroup', [element('col', [], { 'style:width': '35%' }), element('col', [], { 'style:width': '65%' })]);
  const table = element('table', [columns, row], {
    'style:width': '60%', 'style:height': '320px', 'style:margin-left': '15mm', 'style:margin-right': 'auto'
  });
  table.rows = [row];
  table.querySelector = selector => selector === ':scope > colgroup' ? columns : null;
  const image = element('img', [], { src: 'data:image/png;base64,aGVsbG8=', alt: 'Sample', width: '100', height: '50' });
  const parts = word.documentParts(element('body', [paragraph, exam, list, image, table]), { size: 11 });
  assert.match(parts.documentXml, /A &lt;Word&gt;/);
  assert.match(parts.documentXml, /<w:b\/>/);
  assert.match(parts.documentXml, /<w:tbl>/);
  assert.match(parts.documentXml, /<w:tblW w:w="3000" w:type="pct"\/>/);
  assert.match(parts.documentXml, /<w:jc w:val="left"\/><w:tblInd w:w="850" w:type="dxa"\/>/);
  assert.match(parts.documentXml, /<w:gridCol w:w="1966"\/>/);
  assert.match(parts.documentXml, /<w:trHeight w:val="4800" w:hRule="atLeast"\/>/);
  assert.match(parts.documentXml, /<w:ind w:left="516" w:hanging="403"\/>/);
  assert.match(parts.documentXml, /<w:ind w:left="891" w:hanging="202"\/>/);
  assert.match(parts.documentXml, /w:after="200"/);
  assert.match(parts.documentXml, /<w:sz w:val="24"\/>/);
  assert.match(parts.numberingXml, /<w:start w:val="3"\/>/);
  assert.match(parts.numberingXml, /<w:ind w:left="473" w:hanging="165"\/>/);
  assert.equal(parts.images.length, 1);
  assert.equal(word.escapeXml('A & B'), 'A &amp; B');
  const blob = await word.packageParts(parts);
  const Zip = require('../docs/vendor/jszip.min.js');
  const archive = await Zip.loadAsync(new Uint8Array(await blob.arrayBuffer()));
  assert.ok(archive.file('[Content_Types].xml'));
  assert.ok(archive.file('word/document.xml'));
  assert.ok(archive.file('word/numbering.xml'));
  assert.ok(archive.file('word/media/image1.png'));
  assert.match(await archive.file('word/document.xml').async('string'), /Third item/);
  const centeredTable = {
    ...table,
    style: { getPropertyValue: name => ({ width: '60%', 'margin-left': 'auto', 'margin-right': 'auto' })[name] || '' }
  };
  assert.match(word.documentParts(element('body', [centeredTable])).documentXml, /<w:jc w:val="center"\/>/);
  const unordered = element('ul', [item], { 'data-list-style': 'decimal' });
  assert.match(word.documentParts(element('body', [unordered])).numberingXml, /<w:numFmt w:val="bullet"\/>/);
});

test('El campo de desplazamiento no se reinicia mientras se edita', () => {
  const source = require('node:fs').readFileSync(require.resolve('../docs/app.js'), 'utf8');
  const start = source.indexOf('    function syncTablePositionControls(');
  const end = source.indexOf('    function saveTablePosition(', start);
  const alignment = { value: 'center', disabled: false }, offset = { value: '12', disabled: false };
  const sync = require('node:vm').runInNewContext(source.slice(start, end) + '\nsyncTablePositionControls', {
    document: { activeElement: offset },
    byId: id => id === 'tableAlignment' ? alignment : offset,
    selectedTable: () => { throw Error('No debe sincronizar mientras se edita el campo.'); }
  });
  sync();
  assert.equal(offset.value, '12');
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

test('Espaciado de selección, cursor, continuaciones y documento completo', () => {
  const source = require('node:fs').readFileSync(require.resolve('../docs/app.js'), 'utf8');
  const code = source.slice(source.indexOf('    function paragraphTargets('), source.indexOf('    function spacingTargets('));
  const {paragraphTargets, applyParagraphSpacing} = require('node:vm').runInNewContext(
    code + '\n({paragraphTargets, applyParagraphSpacing})');
  const make = (continued=false) => ({
    style:{marginBottom:'4pt'}, closest:()=>null, matches:()=>false, querySelector:()=>null,
    hasAttribute:()=>continued, contains(node){return this === node;}
  });
  const a=make(), b=make(), c=make(true), d=make();
  const root={childNodes:[],querySelectorAll:s=>s==='.folio-page-body'?[]:[a,b,c,d]};
  const selected=paragraphTargets(root,{collapsed:false,intersectsNode:n=>n===c || n===d});
  applyParagraphSpacing(selected,{marginTop:6,marginBottom:''});
  assert.equal(a.style.marginTop,undefined);
  for (const item of [b,c,d]) assert.deepEqual(item.style,{marginTop:'6pt',marginBottom:'4pt'});
  applyParagraphSpacing(paragraphTargets(root,{collapsed:true,startContainer:a}),{marginBottom:0});
  assert.equal(a.style.marginBottom,'0pt');
  assert.equal(b.style.marginBottom,'4pt');
  applyParagraphSpacing(paragraphTargets(root,null),{marginTop:null,marginBottom:null});
  for (const item of [a,b,c,d]) assert.deepEqual(item.style,{marginTop:'',marginBottom:''});
});

test('Al reabrir solo conserva espaciados válidos en puntos', () => {
  const source = require('node:fs').readFileSync(require.resolve('../docs/app.js'), 'utf8');
  const extract = name => source.match(new RegExp('    function ' + name + '\\([\\s\\S]*?\\n    }'))[0];
  const check = value => {
    let saved;
    const el = {tagName:'P',attributes:[],hasAttribute:k=>k==='style',getAttribute:()=>null,
      removeAttribute(){},matches:s=>s.startsWith('p,h1'),setAttribute(k,v){if(k==='style')saved=v;},
      style:Object.assign(['margin-top','margin-bottom'],{getPropertyValue:k=>k==='margin-top'?value:'0pt'})};
    class DOMParser {parseFromString(){return {body:{querySelectorAll:()=>[el]}};}}
    require('node:vm').runInNewContext(extract('numericStyle') + '\n' + extract('cleanHTML') + '\ncleanHTML("")',{DOMParser});
    return saved;
  };
  assert.equal(check('12.5pt'),'margin-top:12.5pt;margin-bottom:0pt');
  for(const value of ['-2pt','73pt','3em','auto']) assert.equal(check(value),'margin-bottom:0pt');
  let savedTableStyle;
  const tableStyles = { width: '60%', 'margin-left': 'auto', 'margin-right': 'auto' };
  const table = {
    tagName: 'TABLE', attributes: [{ name: 'style' }], hasAttribute: name => name === 'style',
    getAttribute: () => '', removeAttribute() {}, matches: () => false,
    setAttribute(name, value) { if (name === 'style') savedTableStyle = value; },
    style: Object.assign(Object.keys(tableStyles), { getPropertyValue: name => tableStyles[name] || '' })
  };
  class TableDOMParser { parseFromString() { return { body: { querySelectorAll: () => [table] } }; } }
  require('node:vm').runInNewContext(extract('numericStyle') + '\n' + extract('cleanHTML') + '\ncleanHTML("")', { DOMParser: TableDOMParser });
  assert.equal(savedTableStyle, 'width:60%;margin-left:auto;margin-right:auto');
});

test('Tamaño en puntos para cursor, texto mixto, decimales y límites de selección', () => {
  const source = require('node:fs').readFileSync(require.resolve('../docs/app.js'), 'utf8');
  const code = source.slice(source.indexOf('    function selectedFontPoints('),source.indexOf('    function syncFontSize('));
  const root = {contains:()=>true,fontSize:'14.6667px'};
  const text = px => ({nodeType:3,length:3,data:'abc',parentElement:{fontSize:px+'px',closest:()=>null}});
  const a=text(16), b=text(14), blank={...text(20),data:'   '};
  const read = require('node:vm').runInNewContext(code+'\nselectedFontPoints',{
    getComputedStyle:node=>node,NodeFilter:{SHOW_TEXT:4},
    document:{createTreeWalker(){const nodes=[a,blank,b];return {nextNode:()=>nodes.shift()};}}
  });
  const range={commonAncestorContainer:root,startContainer:a,startOffset:0,endContainer:b,endOffset:3,intersectsNode:()=>true};
  assert.equal(read(root,null),11);
  assert.equal(read(root,{...range,collapsed:true}),12);
  assert.equal(read(root,range),null);
  assert.equal(read(root,{...range,endOffset:0}),12);
  assert.equal(read(root,{...range,startOffset:3}),10.5);
  assert.equal(read(root,{...range,startContainer:b,commonAncestorContainer:b}),10.5);
});

test('El banco identifica preguntas del documento por ID y conserva números repetidos', () => {
  const source = require('node:fs').readFileSync(require.resolve('../docs/app.js'), 'utf8');
  const code = source.slice(source.indexOf('    function documentUsage('),source.indexOf('    function renderBank('));
  const {documentUsage, matchesUsage} = require('node:vm').runInNewContext(code+'\n({documentUsage, matchesUsage})');
  const bank = ['a','b','c'].map((id,i)=>({id,displayId:i+1}));
  const entry = (questionId,bankId,questionNumber,continued=false) => ({
    dataset:{questionId,bankId,questionNumber},hasAttribute:()=>continued
  });
  const nodes=[entry('a','1','3'),entry('a','1','7'),entry('a','1','7',true),
    entry(undefined,'2','8'),entry('deleted','3','9')];
  const root={querySelectorAll:()=>nodes};
  const used=documentUsage(root,bank);
  assert.deepEqual([...used.get('a')],[3,7]);
  assert.deepEqual([...used.get('b')],[8]);
  assert.equal(used.size,2);
  assert.ok(matchesUsage(used,'c','unused'));
  assert.ok(matchesUsage(used,'a','used'));
  assert.ok(!matchesUsage(used,'b','unused'));
  nodes.length=0;
  assert.equal(documentUsage(root,bank).size,0);
});

test('Encabezados de dos líneas por documento sin alterar el área de texto', () => {
  const header = pages.headerSettings({first:' Economía ',second:'Modelo A',align:'center',rule:true});
  assert.equal(pages.pageHeader(header,1),'Economía\nModelo A');
  assert.equal(pages.pageHeader(header,4),'Economía\nModelo A');
  assert.equal(pages.pageHeader({...header,scope:'first'},2),'');
  assert.equal(pages.pageHeader({...header,scope:'rest'},1),'');
  assert.equal(pages.pageHeader({...header,scope:'rest'},2),'Economía\nModelo A');
  assert.equal(pages.pageHeader(pages.headerSettings(null),1),'');
  assert.equal(pages.headerSettings({align:'invalid',first:'x'.repeat(90)}).first.length,48);
  for (const margin of [1.5,2.5,3.5]) {
    assert.deepEqual(pages.geometry({margin,header}),pages.geometry({margin}));
  }
});

test('Aprovechar páginas divide entre respuestas y conserva la pregunta al guardar', () => {
  // Fixed block heights make pagination independent of installed fonts.
  class Block {
    constructor(tag, size=0, label='') {
      this.tagName = tag.toUpperCase();
      this.size = size;
      this.label = label;
      this.nodeType = 1;
      this.childNodes = [];
      this.attrs = {};
      this.dataset = {};
      this.style = {};
      this.className = '';
      this.classList = {
        add: name => this.className += ' ' + name,
        contains: name => this.className.split(' ').includes(name),
        remove: name => this.className = this.className.split(' ').filter(x=>x!==name).join(' ')
      };
    }
    get children(){ return this.childNodes; }
    get firstChild(){ return this.children[0]; }
    get lastElementChild(){ return this.children.at(-1); }
    matches(selector){ return this.classList.contains(selector.split('.').at(-1)); }
    querySelector(){ return this.children.find(n=>n.matches('.folio-preview-page')); }
    getAttribute(key){ return this.attrs[key]; }
    setAttribute(key,value){ this.attrs[key]=value; }
    hasAttribute(key){ return key in this.attrs; }
    removeAttribute(key){ delete this.attrs[key]; }
    remove(){ if(this.parent) this.parent.childNodes=this.parent.children.filter(n=>n!==this); }
    append(...items){ for(const n of items){ n.remove(); n.parent=this; this.children.push(n); } }
    replaceChildren(...items){ this.childNodes=[]; this.append(...items); }
    cloneNode(deep){
      const copy=new Block(this.tagName,this.size,this.label);
      copy.className=this.className;
      copy.attrs={...this.attrs};
      if(deep) copy.append(...this.children.map(n=>n.cloneNode(true)));
      return copy;
    }
    getBoundingClientRect(){ return {height:this.size+this.children.reduce((s,n)=>s+n.size,0)}; }
  }
  const context = {
    document:{body:new Block('body'),createElement:tag=>new Block(tag)},
    getComputedStyle:()=>({fontSize:'14px',fontFamily:'Arial'})
  };
  const code=require('node:fs').readFileSync(require.resolve('../docs/pages.js'),'utf8');
  const layout=require('node:vm').runInNewContext(code+'\nFolioPages',context);
  function run(packPages,used,manual=false) {
    const source=new Block('div'), target=new Block('div'), item=new Block('div');
    item.className='exam-item';
    for(const label of ['Q','A','B','C','D']) item.append(new Block('p',100,label));
    item.children[3].setAttribute('data-pinned','1');
    source.append(new Block('p',used));
    if(manual) {
      const marker=new Block('div');
      marker.setAttribute('data-pagebreak','1');
      source.append(marker);
    }
    source.append(item);
    const settings={packPages,margin:2.5};
    layout.paginate(source,settings,target,true);
    const read=root=>root.children.map(page=>page.firstChild.children.flatMap(n=>n.children.map(c=>c.label)).join(''));
    const output=read(target);
    const flat=layout.flatten(target);
    assert.equal(flat.children.length,manual?3:2);
    assert.equal(flat.lastElementChild.children.map(n=>n.label).join(''),'QABCD');
    assert.equal(flat.lastElementChild.children[3].getAttribute('data-pinned'),'1');
    const preview=new Block('div');
    layout.paginate(target,settings,preview);
    assert.deepEqual(read(preview),output);
    layout.paginate(target,{...settings,packPages:false},preview);
    assert.deepEqual(read(preview),['','QABCD']);
    return output;
  }
  assert.deepEqual(run(true,600),['QAB','CD']);
  assert.deepEqual(run(false,600),['','QABCD']);
  assert.deepEqual(run(true,800),['','QABCD']);
  assert.deepEqual(run(true,600,true),['','QABCD']);
});

test('La barra se fija por defecto y recuerda la preferencia del navegador', () => {
  const source=require('node:fs').readFileSync(require.resolve('../docs/app.js'),'utf8');
  const code=source.slice(source.indexOf('    const pinToolbar ='),source.indexOf('    const settingControls ='));
  let value=null, pinned;
  const control={};
  const load=()=>require('node:vm').runInNewContext(code,{
    byId:()=>control, localStorage:{getItem:()=>value,setItem:(key,v)=>value=v},
    document:{body:{classList:{toggle:(key,v)=>pinned=v}}}
  });
  load();
  assert.equal(pinned,true);
  control.checked=false;
  control.onchange();
  load();
  assert.equal(pinned,false);
});
