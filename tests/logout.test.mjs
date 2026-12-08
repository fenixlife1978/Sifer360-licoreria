import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const main = readFileSync(new URL('../public/main.js', import.meta.url), 'utf8');
const access = readFileSync(new URL('../public/access.js', import.meta.url), 'utf8');

test('header shows a visible logout button for every signed-in role', () => {
  assert.match(html, /id="btnLogout"[^>]*>⇥ Cerrar sesión/);
  assert.match(main, /const logoutButton=\$\('#btnLogout'\);if\(logoutButton\)logoutButton\.addEventListener\('click',\(\)=>\{if\(confirm\('¿Desea cerrar la sesión actual\?'\)\)\{if\(window\.SIFERAccess&&window\.SIFERAccess\.logout\)window\.SIFERAccess\.logout\(\);\}\}\)/);
});

test('logout clears authenticated session and returns to the login screen without closing the cash shift', () => {
  assert.match(access, /async function logout\(\)\{[\s\S]*?await backend\(\)\.authLogout\(current\.token\)[\s\S]*?clearSession\(\)/);
  assert.match(access, /localStorage\.removeItem\('sifer360_active_box'\)/);
  assert.match(access, /const old=\$\('#sifer-access'\);if\(old\)old\.remove\(\);[\s\S]*?document\.body\.classList\.add\('sa-locked'\)[\s\S]*?appRoot\.inert=true[\s\S]*?shell\(\);/);
  assert.doesNotMatch(access.slice(access.indexOf('function logout'), access.indexOf('document.addEventListener')), /localStorage\.removeItem\('sifer360_active_opening'\)/);
});

test('login form restores focus and editable state after logout and clears stale POS inert lock',()=>{
  assert.match(access,/loginUserField=\$\('#sa-user'\)/);
  assert.match(access,/loginPasswordField=\$\('#sa-code'\)/);
  assert.match(access,/field\.disabled=false;field\.readOnly=false/);
  assert.match(access,/requestAnimationFrame\(\(\)=>\{if\(loginUserField&&loginUserField\.isConnected\)\{loginUserField\.focus\(\{preventScroll:true\}\)/);
  assert.match(access,/const appRoot=\$\('#win'\);if\(appRoot\)\{appRoot\.inert=false;appRoot\.removeAttribute\('inert'\);appRoot\.style\.pointerEvents='auto'/);
  assert.match(access,/querySelectorAll\('input:not\(\[readonly\]\):not\(\[disabled\]\),textarea:not\(\[readonly\]\):not\(\[disabled\]\),\[contenteditable="true"\]'\)/);
});


test('login recovery clears inherited inert and pointer lock only along login input ancestors',()=>{
  assert.match(access,/const unlockLoginPath=field=>\{for\(let node=field;node&&node!==root;node=node\.parentElement\)\{node\.inert=false;node\.removeAttribute\('inert'\)/);
  assert.match(access,/const recoverLoginInput=event=>\{const field=event\.target;if\(field!==loginUserField&&field!==loginPasswordField\)return/);
  assert.match(access,/loginForm\.addEventListener\('pointerdown',recoverLoginInput,true\)/);
  assert.match(access,/loginForm\.addEventListener\('focusin',recoverLoginInput,true\)/);
});
