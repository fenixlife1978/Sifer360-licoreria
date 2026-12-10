import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main=readFileSync(new URL('../public/main.js',import.meta.url),'utf8');
const access=readFileSync(new URL('../public/access.js',import.meta.url),'utf8');

test('cashier must enter all opening amounts, including explicit zero cash balances',()=>{
  const start=main.indexOf('function openCashboxDlg()');
  const end=main.indexOf('function applyCashierWorkspace()',start);
  const opening=main.slice(start,end);
  assert.match(opening,/Apertura de Caja · /);
  assert.match(opening,/id="posOpenBs" value="" placeholder="0,00" required/);
  assert.match(opening,/id="posOpenUsd" value="" placeholder="0,00" required/);
  assert.match(opening,/id="posOpenRate" value="" placeholder="Ingrese la tasa BCV" required/);
  assert.match(opening,/if\(!bsText\|\|!usdText\|\|!rateText\)/);
  assert.match(opening,/Si un fondo es cero, escriba 0,00/);
  assert.match(opening,/user\.name\|\|user\.username/);
  assert.match(opening,/boxMeta\.name\+' \('/);
});

test('an already-open cashier shift is shown before the cashier can continue to POS',()=>{
  const start=main.indexOf('function openCashboxDlg()');
  const end=main.indexOf('function applyCashierWorkspace()',start);
  const opening=main.slice(start,end);
  assert.match(opening,/Este turno ya fue abierto por ti/);
  assert.match(opening,/label:'Continuar',primary:true/);
  assert.match(opening,/existing\.bs/);
  assert.match(opening,/existing\.usd/);
  assert.match(opening,/existing\.rate/);
});

test('cashier inventory adjustment choices are limited to collaboration, autoconsumption and donation',()=>{
  assert.match(main,/user\.role==='cajero'\?allConcepts\.filter\(x=>\['COLABORACION','CONSUMO_PROPIO','DONACION'\]\.includes\(x\.id\)\):allConcepts/);
  assert.match(main,/if\(!\['admin','cajero'\]\.includes\(user\.role\)\)/);
});

test('cashier can access customer creation and CxC but not CxP or administration toolbar modules',()=>{
  assert.match(access,/cajero:\['nueva','buscar','cliente','suspender','recuperar','descuento','quitar','cxc','ventas','cortez','tasa','salidas'\]/);
  assert.doesNotMatch(access,/cajero:\[[^\]]*'cxp'/);
  const start=main.indexOf('function clientDlg()');
  const end=main.indexOf('/* ---------- FICHA O TARJETA KARDEX',start);
  const client=main.slice(start,end);
  assert.match(client,/Cliente nuevo/);
  assert.doesNotMatch(client,/Eliminar cliente|Borrar cliente/);
});

test('CxC abonos and liquidations persist and issue a printable receipt with caja/cajero identity',()=>{
  assert.match(main,/function printCxcReceipt\(item,payments,remaining\)/);
  assert.match(main,/SIFER360 · RECIBO DE COBRO/);
  assert.match(main,/LIQUIDACIÓN TOTAL/);
  assert.match(main,/printCxcReceipt\(item,\[item\.payments\[item\.payments\.length-1\]\]/);
  assert.match(main,/printCxcReceipt\(item,receiptPayments/);
  assert.match(main,/data-cxc-receipt=/);
  assert.match(main,/cashbox:currentCaja\(\),cashboxSequence:movementNo/);
  assert.match(main,/zPayTotals/);
});
