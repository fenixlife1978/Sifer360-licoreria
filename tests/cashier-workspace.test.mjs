import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main=readFileSync(new URL('../public/main.js',import.meta.url),'utf8');
const access=readFileSync(new URL('../public/access.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');

test('cashier login opens a dedicated first cash-opening page before POS',()=>{
  assert.match(access,/window\.SIFERCashier\.start\(active\)/);
  assert.match(main,/window\.SIFERCashier=\{start:function\(user\)/);
  assert.match(main,/id='cashOpeningPage'/);
  assert.match(main,/Apertura de Caja/);
  assert.match(main,/btnConfirmCashOpening/);
  assert.match(main,/Confirmar apertura y continuar/);
  assert.match(main,/main\.insertBefore\(page,left\|\|main\.firstChild\)/);
  assert.match(main,/cashOpeningPage/);
  assert.doesNotMatch(main,/POS · Apertura obligatoria de caja/);
});

test('cashier POS is blocked until an opening matches the logged-in cashier and assigned box',()=>{
  assert.match(main,/opening\.status!=='abierta'/);
  assert.match(main,/String\(opening\.username\|\|''\)!==String\(session\.username\|\|''\)/);
  assert.match(main,/if\(isCashier&&String\(existing\.username\|\|''\)!==String\(user\.username\|\|''\)\)/);
});

test('cashier opening state is isolated to the authenticated browser session',()=>{
  const start=main.indexOf('function readActiveOpening(boxOverride)');
  const end=main.indexOf('function upsertOpeningState',start);
  const block=main.slice(start,end);
  assert.match(block,/const user=activeUser\(\)/);
  assert.match(block,/user\.role!=='cajero'\|\|\(String\(item\.username\|\|''\)===String\(user\.username\|\|''\)&&String\(item\.cashbox\|\|''\)===String\(user\.cashbox\|\|''\)\)/);
  assert.match(block,/matches\.sort/);
  assert.doesNotMatch(block,/localStorage/);
});

test('cashier toolbar shows only cash operation actions',()=>{
  assert.match(access,/cajero:\['nueva','buscar','cliente','suspender','recuperar','descuento','quitar','cxc','ventas','cortez','salidas'\]/);
  /* El módulo contable y su botón no existen; los controles fiscales siguen disponibles. */
  assert.doesNotMatch(access,/accountant-mode|btnAccountingTop|accountant/);
  assert.match(access,/btnSeniatTop/);
  assert.match(access,/btnSeniatTop/);
});

test('toolbars scroll horizontally without overlapping button labels',()=>{
  assert.match(css,/\.topr\{[^}]*overflow-x:auto/s);
  assert.match(css,/\.toolbar\{[^}]*overflow-x:auto/s);
  assert.match(css,/\.toolbar>\.tb,\.toolbar>\.tsep\{flex:0 0 auto;/);
  assert.match(css,/\.topr>\.menubtn,\.topr>\.linkbtn\{flex:0 0 auto;white-space:nowrap;/);
  assert.match(css,/\.toolbar\.cashier-toolbar\{justify-content:center;justify-content:safe center;/);
  assert.match(css,/body\.cashier-pending #toolbar,body\.cashier-pending \.main\{visibility:hidden/);
});

test('cashier CxC view hides portfolio KPIs and manual charge creation, with guarded manual entry',()=>{
  assert.match(main,/const cashierMode=activeUser\(\)\.role==='cajero'/);
  assert.match(main,/id="cxcKpis"\W*\+\(cashierMode\?' style="display:none"'/);
  assert.match(main,/cashierMode\?'':'<button class="btn mini2" id="cxcNewBtn"/);
  assert.match(main,/if\(activeUser\(\)\.role==='cajero'\)\{msg\('El rol cajero no tiene permiso para crear cargos manuales de CxC\.'/);
  assert.match(main,/function newCxcManualDlg\(\)\{\s*if\(activeUser\(\)\.role==='cajero'\)/);
});
test('cashier cannot access rate administration from the toolbar',()=>{
  assert.doesNotMatch(access,/cajero:\[[^\]]*'tasa'[^\]]*\]/);
  assert.match(main,/id="posOpenRate"/);
  assert.match(main,/Tasa BCV inicial \(Bs\.\/USD\)/);
});

test('cashier can register justified collaboration, own consumption and donation stock exits in Kardex',()=>{
  assert.match(access,/cajero:\[[^\]]*'salidas'[^\]]*\]/);
  assert.match(main,/\['salidas','Ajustes inventario','',inventoryAdjustmentDlg\]/);
  assert.match(main,/function inventoryAdjustmentDlg\(\)/);
  assert.match(main,/Ajustes · Entradas, salidas y consumo/);
  assert.match(main,/COLABORACION/);
  assert.match(main,/CONSUMO_PROPIO/);
  assert.match(main,/DONACION/);
  assert.match(main,/if\(dir==='OUT'&&qty>Number\(p\.stock\)\)/);
  assert.match(main,/if\(!reason\)/);
  assert.match(main,/p\.stock=after/);
  assert.match(main,/addKardex\(\{ts,code:p\.code,type:concept,dir,doc:'AJU-'[\s\S]*?cost,user:user\.name\|\|user\.username\|\|currentCajero\(\)\}\)/);
  assert.match(main,/SQLite no confirmó el ajuste/);
});

test('reload preserves authenticated session and always restores the administrator dashboard',()=>{
  assert.match(access,/const saved=session\(\);/);
  assert.match(access,/await b\.authVerifySession\(saved\.token\)/);
  assert.match(access,/catch\(error\)\{\s*clearSession\(\);\s*renderLogin\(/);
  assert.match(main,/function restoreWorkspaceAfterReload\(\)/);
  const start=main.indexOf('function restoreWorkspaceAfterReload()');
  const end=main.indexOf("window.addEventListener('sifer:authenticated'",start);
  const restore=main.slice(start,end);
  assert.match(restore,/showDashboardScreen\(\)/);
  assert.doesNotMatch(restore,/openCashboxDlg\(\)|button\.click\(\)/);
  assert.match(main,/window\.SIFERCashier\.start\(user\)/);
});


test('cashier permissions include CxC and restrict toolbar to cash operations',()=>{
  assert.match(access,/cajero:\[[^\]]*'cxc'[^\]]*'cortez'[^\]]*'salidas'[^\]]*\]/);
  assert.doesNotMatch(access,/cajero:\[[^\]]*'tasa'[^\]]*\]/);
});

test('cashier inventory adjustments expose only autoconsumo, collaboration and donation',()=>{
  assert.match(main,/\.filter\(x=>user\.role!=='cajero'\|\|\['COLABORACION','CONSUMO_PROPIO','DONACION'\]\.includes\(x\.id\)\)/);
  assert.match(main,/El cajero solo puede registrar autoconsumo, colaboración y donación/);
});

test('cashier opening requires all three explicit amounts and allows zero in every field',()=>{
  assert.match(main,/placeholder="0,00"/);
  assert.match(main,/if\(bs===null\|\|usd===null\|\|rate===null\)/);
  assert.match(main,/Los tres valores admiten 0,00/);
  assert.match(main,/return Number\.isFinite\(value\)&&value>=0\?value:null/);
});

test('CxC payments carry a receipt number and trigger a printable receipt',()=>{
  assert.match(main,/receiptNo:'REC-'\+movementId/);
  assert.match(main,/receiptIssuedAt:/);
  assert.match(main,/function printCxcPaymentReceipt\(item,payments\)/);
  assert.match(main,/printCxcPaymentReceipt\(item,savedPayment\)/);
  assert.match(main,/printCxcPaymentReceipt\(item,receiptPayments\)/);
});

test('cashier opening page remains interactive while toolbar and POS stay locked',()=>{
  assert.ok(css.includes('body.cashier-pending .main #cashOpeningPage{visibility:visible!important;pointer-events:auto!important;}'));
  assert.ok(css.includes('body.cashier-pending #toolbar,body.cashier-pending .main{visibility:hidden!important;pointer-events:none!important;}'));
});
test('failed SQLite opening save rolls back in-memory opening and restores the previous BCV rate',()=>{
  assert.ok(main.includes('const previousRate=S.cfg.rate;'));
  assert.ok(main.includes("S.openings=S.openings.filter(item=>item.id!==op.id);"));
  assert.ok(main.includes('S.cfg.rate=previousRate;'));
  assert.ok(main.includes('POS permanece bloqueado'));
});
test('failed SQLite opening save rolls back in-memory opening and restores the previous BCV rate',()=>{
  assert.match(main,/const previousRate=S\\.cfg\\.rate/);
  assert.match(main,/if\\(!persisted\\|\\|!persisted\\.ok\\)\\{[\\s\\S]*?S\\.openings=S\\.openings\\.filter\\(item=>item\\.id!==op\\.id\\);[\\s\\S]*?S\\.cfg\\.rate=previousRate/);
  assert.match(main,/POS permanece bloqueado/);
});
