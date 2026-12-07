'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
test('Electron main registers the fiscal auto-setup service IPC endpoints',()=>{
 const main=fs.readFileSync(path.join(root,'electron/main.cjs'),'utf8');
 assert.match(main,/require\('\.\/fiscal-auto-setup-service\.cjs'\)/);
 for(const channel of ['catalog','get-driver','scan-ports','test-port','diagnose','validate-payload','verify-package','normalize-status'])
  assert.match(main,new RegExp("fiscal-auto:"+channel));
});
test('isolated preload exposes matching fiscal auto-setup API',()=>{
 const preload=fs.readFileSync(path.join(root,'electron/preload.cjs'),'utf8');
 for(const method of ['fiscalAutoCatalog','fiscalAutoGetDriver','fiscalAutoScanPorts','fiscalAutoTestPort','fiscalAutoDiagnose','fiscalAutoValidatePayload','fiscalAutoVerifyPackage','fiscalAutoNormalizeStatus'])
  assert.match(preload,new RegExp(method+':'));
 assert.match(preload,/contextIsolation:\s*true|contextBridge\.exposeInMainWorld/);
});
test('fiscal auto-setup integration does not add a parallel serial transport',()=>{
 const service=fs.readFileSync(path.join(root,'electron/fiscal-auto-setup-service.cjs'),'utf8');
 assert.match(service,/require\('\.\/fiscal-printer-manager\.cjs'\)/);
 assert.match(service,/Manager\.testSerialPort/);
 assert.match(service,/Manager\.testPnpFiscalStatus/);
});
