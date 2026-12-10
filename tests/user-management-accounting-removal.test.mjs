import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const main=readFileSync(new URL('../public/main.js',import.meta.url),'utf8');
const access=readFileSync(new URL('../public/access.js',import.meta.url),'utf8');
const electronMain=readFileSync(new URL('../electron/main.cjs',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('la interfaz, el estado y la autenticación no incluyen módulo contable ni perfil contador',()=>{
  assert.doesNotMatch(main,/S\.accounting|SIFERAccountingBridge|SIFERAccountantDashboard|data-tab="contabilidad"|accountingSourceId|zMovAccount/);
  assert.doesNotMatch(access,/accountant-mode|btnAccountingTop|accountant/);
  assert.doesNotMatch(main,/counterpartAccount\s*:/);
  assert.match(main,/delete movement\.counterpartAccount/);
  assert.doesNotMatch(access,/contador:\s*\{/);
  assert.doesNotMatch(access,/u\.role==='contador'/);
  assert.doesNotMatch(main,/\['admin','contador'\]/);
  assert.match(main,/const roleOptions=\[\['admin','Administrador'\],\['cajero','Cajero'\]\]/);
});

test('guardar usuario usa servicio autenticado SQLite y muestra resultado o error visible',()=>{
  const dialog=main.slice(main.indexOf('function usersManagementDlg'),main.indexOf('function cashboxesManagementDlg'));
  assert.match(dialog,/await window\.SIFERAccess\.saveUser\(\{username,name,role,cashbox,password:code\}\)/);
  assert.match(dialog,/await window\.SIFERAccess\.refreshUsers\(\)/);
  assert.match(dialog,/clear\(\);draw\(\);status\.textContent='✓ Usuario .*guardado y verificado en SQLite/);
  assert.match(dialog,/No se guardó el usuario:/);
  assert.match(dialog,/finally\{button\.disabled=false;\}/);
  const saveHandler=dialog.slice(dialog.indexOf("$('#uaSave',el).addEventListener('click',async()=>{"),dialog.indexOf("$('#uaClear',el).addEventListener('click',clear);"));
  assert.doesNotMatch(saveHandler,/window\.SIFERAccess\.setUsers/);
});

test('scripts de acceso y POS conservan sintaxis JavaScript válida',()=>{
  assert.doesNotThrow(()=>new vm.Script(main,{filename:'public/main.js'}));
  assert.doesNotThrow(()=>new vm.Script(access,{filename:'public/access.js'}));
  assert.match(electronMain,/role TEXT NOT NULL CHECK \(role IN \('admin','cajero'\)\)/);
  assert.match(electronMain,/!\['admin','cajero'\]\.includes\(role\)/);
  assert.match(electronMain,/UPDATE app_users SET active=0,updated_at=CURRENT_TIMESTAMP WHERE role NOT IN \('admin','cajero'\)/);
  assert.doesNotMatch(html,/accounting\.js|accounting\.css|accountant-dashboard/);
});
