import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../public/main.js',import.meta.url),'utf8');
test('Fiscal module contains the VEN-NIF account plan editor and save action',()=>{
 assert.ok(main.includes("data-tab=\"contabilidad\""));
 assert.ok(main.includes('const drawAccountingTab=()=>'));
 assert.ok(main.includes('id=\"accAccountCode\"'));
 assert.ok(main.includes('id=\"accAccountName\"'));
 assert.ok(main.includes('id=\"btnSaveAccountingAccount\"'));
 assert.ok(main.includes('accountingSaveAccount({...actor'));
 assert.ok(main.includes('id=\"accAccountsList\"'));
});
