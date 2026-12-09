import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const access=readFileSync(new URL('../public/access.js',import.meta.url),'utf8');
const main=readFileSync(new URL('../public/main.js',import.meta.url),'utf8');
const dashboard=readFileSync(new URL('../public/accountant-dashboard.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/accountant-dashboard.css',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('el rol contador fue retirado y el dashboard de contador ya no se carga',()=>{assert.doesNotMatch(access,/role==='contador'/);assert.doesNotMatch(html,/accountant-dashboard\.js/);assert.doesNotMatch(html,/accountant-dashboard\.css/);});
test('la toolbar ya no contiene permisos especiales para contador',()=>{assert.doesNotMatch(access,/contador:\[/);assert.doesNotMatch(access,/accountant-toolbar/);assert.doesNotMatch(main,/session\.role==='contador'/);});
test('la navegación normal no contiene bifurcaciones de dashboard contador',()=>{assert.doesNotMatch(main,/session\.role==='contador'/);assert.doesNotMatch(access,/u\.role==='contador'/);});
test('el dashboard calcula IVA, retenciones, IGTF, CxC y CxP desde el estado operativo',()=>{
 for(const term of ['state.sales','state.purchases','state.retencionesIva','retainedUsd','retainedBs','ivaDebitBs','ivaCreditBs','igtfBs','state.cxc','state.cxp','accounting.entries'])assert.ok(dashboard.includes(term),term);
 assert.match(dashboard,/SIFERAccountantDashboard/);
 assert.match(dashboard,/estimación informativa/);
 assert.match(dashboard,/docDateTs\|\|x\?\.ts/);
 assert.match(dashboard,/Soportes fiscales adjuntos/i);
});
test('dashboard y toolbar del contador se adaptan a pantallas pequeñas',()=>{
 assert.match(css,/accountant-toolbar\{justify-content:center/);
 assert.match(css,/@media\(max-width:620px\)/);
 assert.match(css,/@media\(max-width:390px\)/);
 assert.match(dashboard,/dashboard-mode/);
});
test('los scripts contables heredados no se cargan en el shell de escritorio',()=>{assert.doesNotMatch(html,/accountant-dashboard\.js|accountant-dashboard\.css|accounting\.js|accounting\.css/);});

test('el contador reutiliza módulos POS existentes y accede al libro fiscal ampliado sin duplicar Kardex',()=>{
 assert.match(main,/\['libroInventario','Libro inventario','',\(\)=>seniatSudebanDlg\('inventario'\)\]/);
 assert.match(main,/function seniatSudebanDlg/);
 for(const view of ['existencias','kardex','entradas','vennif','mercantil'])assert.ok(main.includes("'"+view+"'"),view);
 assert.match(main,/S\.kardex/);
 assert.match(main,/data-inv-view/);
 assert.match(main,/No se fabrican saldos históricos/);
});
