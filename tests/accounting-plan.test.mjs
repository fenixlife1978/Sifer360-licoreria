import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../public/main.js',import.meta.url),'utf8');
const accountingCss=readFileSync(new URL('../public/accounting.css',import.meta.url),'utf8');
const polishCss=readFileSync(new URL('../public/fiscal-accounting-polish.css',import.meta.url),'utf8');
test('Fiscal module exposes VEN-NIF chart editor, save and edit action',()=>{
 assert.ok(main.includes('data-tab="contabilidad"'));
 assert.ok(main.includes('const drawAccountingTab=()=>'));
 assert.ok(main.includes('id="accAccountCode"'));
 assert.ok(main.includes('id="accAccountName"'));
 assert.ok(main.includes('id="btnSaveAccountingAccount"'));
 assert.ok(main.includes('accountingSaveAccount({...actor'));
 assert.ok(main.includes('id="accAccountsList"'));
 assert.ok(main.includes('data-edit-account='));
 assert.ok(main.includes('accountingListAccounts(token)'));
 assert.ok(main.includes("$('#accAccountCode',el).readOnly=true"));
 assert.ok(main.includes("textContent='Actualizar cuenta'"));
 assert.ok(main.includes('btnCancelAccountingEdit'));
 assert.ok(main.includes("ev.target.id==='btnCancelAccountingEdit'"));
 assert.ok(main.includes('Esta sección no duplica los libros ni declaraciones del módulo Fiscal'));
});
test('responsive polish targets actual accounting modal selectors',()=>{
 for(const selector of ['.ac-overlay','.ac-window','.ac-header','.ac-tabs','.ac-tab','.ac-content','.ac-footer','.ac-modal-card','.ac-modal-head','.ac-form-grid','.ac-entry-table']) assert.ok(accountingCss.includes(selector),selector+' must exist in base stylesheet');
 assert.ok(polishCss.includes('.ac-modal-card'));
 assert.ok(polishCss.includes('.ac-modal .ac-form-grid'));
 assert.ok(polishCss.includes('.ac-modal .ac-entry-table'));
 assert.ok(polishCss.includes('@media(max-width:650px)'));
});
