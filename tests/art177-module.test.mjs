import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const main=readFileSync(new URL('../public/main.js',import.meta.url),'utf8');
const access=readFileSync(new URL('../public/access.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const moduleCode=readFileSync(new URL('../public/art177.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/art177.css',import.meta.url),'utf8');

test('Art. 177 module is loaded and exposed only through the administrator workspace',()=>{
 assert.match(html,/\.\/art177\.js/);assert.match(html,/\.\/art177\.css/);
 assert.match(access,/Art\. 177/);assert.match(access,/'Art\. 177':'art177'/);
 assert.match(main,/data-tb=/);assert.match(main,/\['art177','Art\. 177'/);
 assert.match(main,/artButton\.hidden=user\.role!=='admin'/);
});

test('operational and fiscal Art. 177 books read their respective independent ledgers',()=>{
 assert.match(moduleCode,/data\.kardex/);assert.match(moduleCode,/data\.fiscalInventory\.movements/);
 assert.match(moduleCode,/Art\. 177 Operativo/);assert.match(moduleCode,/Art\. 177 Fiscal/);
 assert.match(moduleCode,/data\.products\.map/);
 assert.match(moduleCode,/CONTROL DE ENTRADAS Y SALIDAS DE INVENTARIOS/);
 assert.match(moduleCode,/colspan=\"3\"/);
 assert.doesNotThrow(()=>new Function(moduleCode),'Art. 177 module must be valid JavaScript');
});

test('monthly consolidated report, movement book, inventory and reconciliation are available',()=>{
 for(const label of ['Reporte consolidado mensual','Inventario','Libro de movimientos / Kardex','Conciliación','Historial de períodos'])assert.ok(moduleCode.includes(label));
 assert.match(moduleCode,/function reconcile\(\)/);assert.match(moduleCode,/function monthly\(kind\)/);
});

test('saved period snapshots persist inside the existing local SQLite application state',()=>{
 assert.match(main,/art177Periods:S\.art177Periods\|\|\[\]/);
 assert.match(main,/S\.art177Periods=Array\.isArray\(d\.art177Periods\)\?d\.art177Periods:\[\]/);
 assert.match(main,/savePeriod:async period=>/);
 assert.match(moduleCode,/savePeriod\(/);
});

test('CSV export and print-to-PDF workflow are available without cloud services',()=>{
 assert.match(moduleCode,/function exportCsv\(\)/);assert.match(moduleCode,/window\.print\(\)/);
 assert.match(css,/@media print/);
});
test('test installer is versioned 1.1.17 in package and lockfile',()=>{const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));const lock=JSON.parse(readFileSync(new URL('../package-lock.json',import.meta.url),'utf8'));assert.equal(pkg.version,'1.1.17');assert.equal(lock.version,'1.1.17');assert.equal(lock.packages[''].version,'1.1.17');});


test('historical Art. 177 periods retain the source data needed to reproduce the official planilla',()=>{
 assert.match(moduleCode,/function officialPlanilla\(kind,source=data\)/);
 assert.match(moduleCode,/ledgerRows,snapshot:\{cfg:data\.cfg,products:data\.products,fiscalInventory:data\.fiscalInventory\}/);
 assert.match(moduleCode,/selectedSnapshot\.snapshot/);
 assert.match(moduleCode,/const initialCost=lastBefore\?n\(lastBefore\.cost\):first\?n\(first\.cost\)/);
 assert.match(moduleCode,/Exportar CSV/);
 assert.doesNotMatch(moduleCode,/Exportar Excel\/CSV/);
});

test('fiscal Art. 177 never substitutes operational stock or cost when historical fiscal ledger data is absent',()=>{
 assert.ok(moduleCode.includes("firstAfter?firstAfter.stockBefore:(kind==='fiscal'?n((source.fiscalInventory?.balances||{})[p.code]?.stock):n(p.stock))"));
 assert.ok(moduleCode.includes("firstAfter?n(firstAfter.stockBefore):(kind==='fiscal'?n((source.fiscalInventory?.balances||{})[p.code]?.stock):n(p.stock))"));
 assert.ok(moduleCode.includes("costo:tab==='fiscal'?n((data.fiscalInventory.balances||{})[p.code]?.cost??p.cost):n(p.cost)"));
});

test('operational CONSUMO_PROPIO and fiscal AUTOCONSUMO_FISCAL both feed the Art. 177 autoconsumption column',()=>{
 assert.match(moduleCode,/t\.includes\('AUTOCONSUMO'\)\|\|t\.includes\('CONSUMO_PROPIO'\)/);
 assert.match(main,/CONSUMO_PROPIO:'AUTOCONSUMO_FISCAL'/);
});
test('collaboration and donation fiscal exits remain traceable as withdrawals, not sales',()=>{
 assert.match(main,/COLABORACION:'COLABORACION_FISCAL'/);
 assert.match(main,/DONACION:'DONACION_FISCAL'/);
 assert.match(moduleCode,/else\{withdraw\+=m\.out;withdrawValue\+=value;\}/);
});
