'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
test('Electron main registers the fiscal auto-setup service IPC endpoints',()=>{
 const main=fs.readFileSync(path.join(root,'electron/main.cjs'),'utf8');
 assert.match(main,/require\('\.\/fiscal-auto-setup-service\.cjs'\)/);
 for(const channel of ['catalog','get-driver','scan-ports','test-port','diagnose','acceptance-report','save-acceptance','get-acceptance','invalidate-acceptance','validate-payload','verify-package','normalize-status'])
  assert.match(main,new RegExp("fiscal-auto:"+channel));
});
test('isolated preload exposes matching fiscal auto-setup API',()=>{
 const preload=fs.readFileSync(path.join(root,'electron/preload.cjs'),'utf8');
 for(const method of ['fiscalAutoCatalog','fiscalAutoGetDriver','fiscalAutoScanPorts','fiscalAutoTestPort','fiscalAutoDiagnose','fiscalAutoAcceptanceReport','fiscalAutoSaveAcceptance','fiscalAutoGetAcceptance','fiscalAutoInvalidateAcceptance','fiscalAutoValidatePayload','fiscalAutoVerifyPackage','fiscalAutoNormalizeStatus'])
  assert.match(preload,new RegExp(method+':'));
 assert.match(preload,/contextIsolation:\s*true|contextBridge\.exposeInMainWorld/);
});
test('fiscal auto-setup integration does not add a parallel serial transport',()=>{
 const service=fs.readFileSync(path.join(root,'electron/fiscal-auto-setup-service.cjs'),'utf8');
 assert.match(service,/require\('\.\/fiscal-printer-manager\.cjs'\)/);
 assert.match(service,/Manager\.testSerialPort/);
 assert.match(service,/Manager\.testPnpFiscalStatus/);
});

test('existing fiscal printer dialog loads catalog and persists selected model per cashbox in SQLite config',()=>{
 const ui=fs.readFileSync(path.join(root,'public/main.js'),'utf8');
 assert.match(ui,/async function fiscalPrinterConfigDlg\(\)/);
 assert.match(ui,/S\.cfg\.fiscalPrinters&&S\.cfg\.fiscalPrinters\[boxId\]/);
 assert.match(ui,/catalogDriverId:saved\.catalogDriverId/);
 assert.match(ui,/diagnosticStatus:saved\.diagnosticStatus/);
 assert.match(ui,/id=\"fpCatalogDriver\"/);
 assert.match(ui,/window\.posDesktop\.fiscalAutoCatalog\(\)/);
 assert.match(ui,/draft\.catalogDriverId=item\.id/);
 assert.match(ui,/diagnosticAt:draft\.diagnosticAt/);
});

test('printer setup wizard persists first choice locally only after SQLite confirms and restores it on later login',()=>{
 const ui=fs.readFileSync(path.join(root,'public/main.js'),'utf8');
 assert.match(ui,/if\(\['FISCAL_PRINTER','DUAL_PRINTER','INTERNAL_THERMAL','NO_PRINTER','LEGACY'\]\.includes\(S\.cfg\.printMode\)\)S\.cfg\.printSetupCompleted=true;/);
 assert.match(ui,/if\(\['FISCAL_PRINTER','DUAL_PRINTER','INTERNAL_THERMAL','NO_PRINTER'\]\.includes\(S\.cfg\.printMode\)\)localStorage\.setItem\(PRINTER_SETUP_KEY,S\.cfg\.printMode\)/);
 assert.match(ui,/const persisted=await save\(\);if\(!persisted\|\|!persisted\.ok\)[\s\S]*?localStorage\.setItem\(PRINTER_SETUP_KEY,choice\)/);
 assert.match(ui,/const printerMode=localStorage\.getItem\(PRINTER_SETUP_KEY\);if\(S\.cfg\.printMode==='NOT_CONFIGURED'&&\['FISCAL_PRINTER','DUAL_PRINTER','INTERNAL_THERMAL','NO_PRINTER'\]\.includes\(printerMode\)\)/);
 assert.match(ui,/event\.detail&&event\.detail\.role==='admin'&&S&&S\.cfg&&!configured/);
});

test('fiscal diagnostics update per-cashbox draft status and timestamp for PNP, COM and bridge checks',()=>{
 const ui=fs.readFileSync(path.join(root,'public/main.js'),'utf8');
 assert.match(ui,/draft\.diagnosticStatus='success';draft\.diagnosticAt=Date\.now\(\)/);
 assert.match(ui,/draft\.diagnosticStatus=r&&r\.ok\?'port-opened':'failed';draft\.diagnosticAt=Date\.now\(\)/);
 assert.match(ui,/draft\.diagnosticStatus='bridge-responded';draft\.diagnosticAt=Date\.now\(\)/);
 assert.match(ui,/S\.cfg\.fiscalPrinters\[box\]=p/);
});

test('fiscal bridge uses actual newline-delimited JSON framing',()=>{
 const bridge=fs.readFileSync(path.join(root,'electron/fiscal-bridge-client.cjs'),'utf8');
 assert.ok(bridge.includes("split(/\\r?\\n/)"));
 assert.ok(bridge.includes("requestLine=JSON.stringify(request)+'\\n';"));
 assert.ok(bridge.includes('child.stdin.end(requestLine);'));
});

test('fiscal bridge bounds request payload and correlates reply to requestId',()=>{
 const bridge=fs.readFileSync(path.join(root,'electron/fiscal-bridge-client.cjs'),'utf8');
 assert.match(bridge,/MAX_REQUEST=256\*1024/);
 assert.match(bridge,/typeof request\.requestId!=='string'/);
 assert.match(bridge,/result\.requestId!==request\.requestId/);
 assert.match(bridge,/La respuesta del puente no corresponde al requestId enviado/);
});

test('fiscal bridge performs real LF JSON round-trip and rejects mismatched requestId (Unix)',{skip:process.platform==='win32'},async()=>{
 const os=require('node:os');const crypto=require('node:crypto');
 const Bridge=require(path.join(root,'electron/fiscal-bridge-client.cjs'));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sifer-fiscal-bridge-'));const executable=path.join(dir,'fake-bridge.js');
 const fakeSource=['#!/usr/bin/env node','let input="";process.stdin.setEncoding("utf8");process.stdin.on("data",c=>input+=c);process.stdin.on("end",()=>{const req=JSON.parse(input);process.stdout.write(JSON.stringify({protocol:"sifer-fiscal-bridge/v1",ok:true,requestId:req.requestId})+String.fromCharCode(10));});',''].join('\n');
 try{
  fs.writeFileSync(executable,fakeSource);fs.chmodSync(executable,0o755);
  const request={protocol:'sifer-fiscal-bridge/v1',action:'status',requestId:crypto.randomUUID()};
  const result=await Bridge.invoke(executable,request,{timeoutMs:5000});
  assert.equal(result.requestId,request.requestId);assert.equal(result.ok,true);
  const wrong=path.join(dir,'wrong-bridge.js');
  const wrongSource=['#!/usr/bin/env node','let input="";process.stdin.setEncoding("utf8");process.stdin.on("data",c=>input+=c);process.stdin.on("end",()=>{const req=JSON.parse(input);process.stdout.write(JSON.stringify({protocol:"sifer-fiscal-bridge/v1",ok:true,requestId:"not-the-request"})+String.fromCharCode(10));});',''].join('\n');
  fs.writeFileSync(wrong,wrongSource);fs.chmodSync(wrong,0o755);
  await assert.rejects(Bridge.invoke(wrong,request,{timeoutMs:5000}),/no corresponde al requestId/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('fiscal payload contract rejects missing sale identity, invalid tax and credit note without source invoice',()=>{
 const Contract=require(path.join(root,'electron/fiscal-device-contract.cjs'));
 const base={documentType:'invoice',requestId:'req-1',posSaleId:'sale-1',items:[{quantity:1,unitPrice:10,taxCategory:'general'}]};
 assert.equal(Contract.validatePayload(base),base);
 assert.throws(()=>Contract.validatePayload({...base,requestId:''}),/requestId y posSaleId/);
 assert.throws(()=>Contract.validatePayload({...base,items:[{quantity:1,unitPrice:10,taxCategory:'unknown'}]}),/Categoría fiscal no reconocida/);
 assert.throws(()=>Contract.validatePayload({...base,documentType:'credit_note'}),/factura original/);
});
test('fiscal status never reports ready with paper fault, open receipt or unverified connectivity',()=>{
 const Contract=require(path.join(root,'electron/fiscal-device-contract.cjs'));
 const ready={ok:true,deviceConnected:true,fiscalReady:true,paperOut:false,coverOpen:false,fiscalMemoryFull:false,openDocumentType:'none'};
 assert.equal(Contract.normalizeStatus(ready).status.readyToPrint,true);
 for(const override of [{paperOut:true},{coverOpen:true},{fiscalMemoryFull:true},{openDocumentType:'invoice'},{deviceConnected:false}])
  assert.equal(Contract.normalizeStatus({...ready,...override}).status.readyToPrint,false);
});

test('existing fiscal invoice path uses the hardened shared bridge client',()=>{
 const manager=fs.readFileSync(path.join(root,'electron/fiscal-printer-manager.cjs'),'utf8');
 assert.match(manager,/require\('\.\/fiscal-bridge-client\.cjs'\)/);
 assert.match(manager,/return FiscalBridgeClient\.invoke\(p\.bridgePath,request/);
 assert.doesNotMatch(manager,/child\.stdin\.end\(JSON\.stringify\(request\)\+'\\\\n'\)/);
});


test('fiscal download assistant gives one-click manufacturer portals and exact next-step guidance',()=>{
 const ui=fs.readFileSync(path.join(root,'public/main.js'),'utf8');
 const main=fs.readFileSync(path.join(root,'electron/main.cjs'),'utf8');
 assert.match(ui,/id="fpDownloadGuide"/);
 assert.match(ui,/SIFER360 abrirá automáticamente su página oficial en el navegador/);
 assert.match(ui,/Al terminar, vuelva a SIFER360/);
 assert.match(ui,/data-fiscal-download/);
 assert.match(ui,/window\.posDesktop\.fiscalPrinterOpenDownload\(key\)/);
 assert.match(ui,/no sustituya el SDK por uno parecido/);
 for(const key of ['pnpSdk32','pnpSdk64','pnpProtocol','bematech','bematechMP4200','hka','epson','quorion','aclas','cgtechs'])
  assert.match(main,new RegExp(key+": 'https://"));
});

test('fiscal acceptance is persisted in local SQLite and bound to exact device identity',()=>{
 const main=fs.readFileSync(path.join(root,'electron/main.cjs'),'utf8');
 const store=fs.readFileSync(path.join(root,'electron/fiscal-acceptance-store.cjs'),'utf8');
 assert.match(main,/CREATE TABLE IF NOT EXISTS fiscal_device_acceptances/);
 assert.match(main,/resolveFiscalDeviceIdentity/);
 assert.match(main,/requireFiscalAcceptance\(profile/);
 assert.match(main,/await requireFiscalAcceptance\(profile,profile\._acceptanceCashbox\)/);
 assert.match(main,/await requireFiscalAcceptance\(profile,cashbox\)/);
 assert.match(store,/identity_fingerprint/);
 assert.match(store,/profile_revision/);
 assert.match(store,/realHardware!==true/);
});
test('fiscal configuration changes invalidate earlier local acceptance',()=>{
 const ui=fs.readFileSync(path.join(root,'public/main.js'),'utf8');
 assert.match(ui,/fiscalAutoInvalidateAcceptance/);
 assert.match(ui,/identityChanged/);
 assert.match(ui,/fpCheckAcceptance/);
 assert.match(ui,/fpInvalidateAcceptance/);
});

test('fiscal acceptance UI evaluates all mandatory checks without manufacturing physical evidence',()=>{
 const ui=fs.readFileSync(path.join(root,'public/main.js'),'utf8');
 assert.match(ui,/id="fpEvaluateAcceptance"/);
 assert.match(ui,/fiscalAutoAcceptanceReport\(\{identity:/);
 assert.match(ui,/checks:\{\}/);
 assert.match(ui,/no registra aceptación ni reemplaza las pruebas del equipo físico/);
 assert.match(ui,/fiscalSerial:saved\.fiscalSerial\|\|''/);
 assert.match(ui,/fiscalSerial:\$\('#fpSerial',el\)\.value\.trim\(\)/);
});
