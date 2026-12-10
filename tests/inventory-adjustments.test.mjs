import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main=readFileSync(new URL('../public/main.js',import.meta.url),'utf8');
const access=readFileSync(new URL('../public/access.js',import.meta.url),'utf8');

test('inventory adjustments are exposed to administrators and cashiers',()=>{
  assert.match(main,/\['salidas','Ajustes inventario','',inventoryAdjustmentDlg\]/);
  assert.match(access,/admin:\[[^\]]*'salidas'/);
  assert.match(access,/cajero:\[[^\]]*'salidas'/);
  assert.match(access,/\['↕','Ajustes de inventario','Entradas, salidas, colaboración, donación y autoconsumo'\]/);
  assert.match(access,/'Ajustes de inventario':'salidas'/);
});

test('adjustment reasons include positive/negative, collaboration, donation and autoconsumption',()=>{
  const start=main.indexOf('function inventoryAdjustmentDlg()');
  const end=main.indexOf('function conteoDlg(',start);
  const dialog=main.slice(start,end);
  assert.match(dialog,/{id:'ENTRADA_AJUSTE',label:'Entrada por ajuste \/ sobrante',dir:'IN'}/);
  assert.match(dialog,/{id:'SALIDA_AJUSTE',label:'Salida por ajuste \/ diferencia',dir:'OUT'}/);
  assert.match(dialog,/{id:'COLABORACION',label:'Colaboración',dir:'OUT'}/);
  assert.match(dialog,/{id:'DONACION',label:'Donación',dir:'OUT'}/);
  assert.match(dialog,/{id:'CONSUMO_PROPIO',label:'Autoconsumo',dir:'OUT'}/);
  assert.match(dialog,/ixDirection',el\)\.disabled=true/);
  assert.match(dialog,/dir!==selectedConcept\.dir/);
});

test('inventory adjustment validates available stock and records a SQLite-backed Kardex movement',()=>{
  const start=main.indexOf('function inventoryAdjustmentDlg()');
  const end=main.indexOf('function conteoDlg(',start);
  const dialog=main.slice(start,end);
  assert.match(dialog,/if\(dir==='OUT'&&qty>Number\(p\.stock\)\)/);
  assert.match(dialog,/p\.stock=after/);
  assert.match(dialog,/addKardex\(\{ts,code:p\.code,type:concept,dir/);
  assert.match(dialog,/const persisted=await save\(\)/);
  assert.match(dialog,/restoreStateSnapshotIfNeeded\(persisted,rollback\)/);
});

test('administrator always restores the administrative dashboard instead of the POS',()=>{
  const start=main.indexOf('function restoreWorkspaceAfterReload()');
  const end=main.indexOf("window.addEventListener('sifer:authenticated'",start);
  const restore=main.slice(start,end);
  assert.match(restore,/showDashboardScreen\(\)/);
  assert.doesNotMatch(restore,/openCashboxDlg\(\)|button\.click\(\)/);
});
