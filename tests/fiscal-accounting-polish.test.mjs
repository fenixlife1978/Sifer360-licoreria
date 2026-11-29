import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../public/fiscal-accounting-polish.css',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('fiscal/accounting visual polish stylesheet is linked and responsive',()=>{
 assert.ok(html.includes('./fiscal-accounting-polish.css'));
 assert.ok(css.includes('#snTabs'));
 assert.ok(css.includes('#snContent .newgrid'));
 assert.ok(css.includes('#snContent .newgrid .wide{grid-column:1/-1}'));
 assert.ok(css.includes('@media(max-width:600px)'));
 assert.ok(css.includes('flex-wrap:wrap'));
 assert.ok(css.includes('.ac-tabs'));
 assert.ok(css.includes('.ac-modal .ac-form-grid'));
 assert.ok(css.includes('.ac-modal .ac-entry-table'));
 assert.ok(css.includes('@media(max-width:650px)'));
 assert.ok(css.includes('min-width:0'));
});
