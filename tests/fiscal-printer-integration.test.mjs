test('LAN fiscal submissions require a central authenticated user session and assigned cashbox', () => {
  assert.match(electronMain, /url\.pathname === '\/api\/auth\/login'/);
  assert.match(electronMain, /url\.pathname === '\/api\/auth\/session'/);
  assert.match(electronMain, /userSessionToken/);
  assert.match(electronMain, /El cajero de origen no coincide con el usuario autenticado/);
  assert.match(electronMain, /no está asignado a la caja indicada/);
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../public/main.js', import.meta.url), 'utf8');
const preload = readFileSync(new URL('../electron/preload.cjs', import.meta.url), 'utf8');
const electronMain = readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

test('thermal printer settings are per cashbox and persist only after SQLite confirms save', () => {
  assert.match(main, /function thermalPrinterConfigDlg\(\)/);
  assert.match(main, /S\.cfg\.thermalPrinters\[box\]=p/);
  assert.match(main, /printerList\(\)/);
  assert.match(main, /printerTest\(p\.printerName,\{columns:p\.columns\}\)/);
  assert.match(main, /SQLite no confirmó la configuración térmica/);
});
test('fiscal settings dialog is asynchronous before LAN role checks', () => {
  assert.match(main, /async function fiscalPrinterConfigDlg\(\)/);
});
test('la configuración fiscal se guarda por caja dentro del estado SQLite', () => {
  assert.match(main, /fiscalPrinters\[box\]=p/);
  assert.match(main, /fiscalPrinterJobs:S\.fiscalPrinterJobs/);
  assert.match(main, /fiscalPrinterJobs=d\.fiscalPrinterJobs/);
});

test('la modalidad máquina fiscal falla de forma segura si no hay adaptador listo', () => {
  assert.match(main, /const fiscalMode=dualMode\?\(documentChoice==='FISCAL'\|\|\(hybridMode&&hybridHasFiscal\)\):\(printMode==='FISCAL_PRINTER'\|\|\(printMode==='LEGACY'&&S\.cfg\.fiscalTipo==='MAQUINA_FISCAL'\)\)/);
  assert.match(main, /if\(!diagnostic\.ready\)/);
  assert.match(main, /fiscalPrinterTestBridge\(fiscalProfile\)/);
  assert.match(main, /unresolvedFiscalJobs\.length/);
  assert.match(main, /saleSnapshot/);
  assert.match(main, /data-fiscal-reconcile/);
  assert.match(main, /data-fiscal-not-issued/);
  assert.match(main, /La venta quedó sin confirmar en el POS/);
});

test('la intención de emisión se persiste antes de llamar al dispositivo', () => {
  const journalAt = main.indexOf("const journal=await save();", main.indexOf('let fiscalJob=null'));
  const emitAt = main.indexOf('fiscalPrinterEmitInvoice(fiscalProfile,fiscalInvoice)', journalAt);
  assert.ok(journalAt >= 0 && emitAt > journalAt);
  assert.match(main, /idempotencyKey/);
  assert.match(main, /status:'pending'/);
});

test('no permite anular localmente una factura que ya emitió una máquina fiscal', () => {
  assert.match(main, /s\.fiscal\)\{msg\('Esta factura ya fue emitida por una máquina fiscal/);
});

test('Electron expone las acciones fiscales solo mediante IPC del proceso principal', () => {
  for (const method of ['fiscalPrinterOpenDownload','fiscalPrinterListPorts','fiscalPrinterSelectFile','fiscalPrinterStatus','fiscalPrinterTestPort','fiscalPrinterTestPnp','fiscalPrinterTestBridge','fiscalPrinterEmitInvoice']) {
    assert.ok(preload.includes(method), 'Falta método preload: ' + method);
  }
  assert.match(electronMain, /FiscalPrinterManager\.emitInvoice/);
  assert.match(electronMain, /FiscalPrinterManager\.testSerialPort/);
  assert.match(electronMain, /FiscalPrinterManager\.testPnpFiscalStatus/);
});

test('el asistente ofrece modo fiscal, ticket interno no fiscal y operación sin impresora', () => {
  assert.match(main, /function printerSetupWizardDlg\(\)/);
  assert.match(main, /value="FISCAL_PRINTER"/);
  assert.match(main, /value="INTERNAL_THERMAL"/);
  assert.match(main, /value="NO_PRINTER"/);
  assert.match(main, /fPrintMode/);
  assert.match(main, /NO VÁLIDO COMO FACTURA FISCAL/);
  assert.match(main, /TICKET DE VENTA/);
  assert.match(main, /Sin impresora configurada/);
  assert.match(main, /printSetupCompleted/);
});

test('los tickets internos no reservan número de control fiscal ni generan emisión fiscal', () => {
  assert.match(main, /const internalTicketMode=dualMode\?\(documentChoice==='TICKET'\|\|\(hybridMode&&!hybridHasFiscal\)\):\(printMode==='INTERNAL_THERMAL'\|\|printMode==='NO_PRINTER'\)/);
  assert.match(main, /const ctrlNext=internalTicketMode\?null:await nextCajaSequence\('control',currentCaja\(\)\)/);
  assert.match(main, /docType:hybridMode\?'VENTA-HIBRIDA':\(internalTicketMode\?'TICKET-INTERNO':'01-FACTURA'\)/);
  assert.match(main, /concept:\(internalTicketMode\?'Ticket de venta':'Factura de venta'\)/);
});

test('el modo interno muestra una advertencia inequívoca y nunca simula un número de control fiscal', () => {
  const ticketAt = main.indexOf('function ticketText(s)');
  const ticketEnd = main.indexOf('function showTicket(s)', ticketAt);
  const ticket = main.slice(ticketAt, ticketEnd);
  assert.match(ticket, /TICKET DE VENTA/);
  assert.match(ticket, /NO VÁLIDO COMO FACTURA FISCAL/);
  assert.match(ticket, /internalTicket\?\[\]:\[row\('Nº Control:/);
  assert.match(main, /const noPrinter=s\.documentMode==='NO_PRINTER'/);
  assert.match(main, /if\(noPrinter\)\{msg\('Esta instalación está configurada sin impresora/);
  assert.match(main, /document\.body\.classList\.add\('printing-ticket-80mm'\)/);
});

test('el asistente inicial se abre después del primer inicio de sesión del administrador', () => {
  const access = readFileSync(new URL('../public/access.js', import.meta.url), 'utf8');
  assert.match(access, /dispatchEvent\(new CustomEvent\('sifer:authenticated'/);
  assert.match(main, /addEventListener\('sifer:authenticated'/);
  assert.match(main, /event\.detail\.role==='admin'/);
  assert.doesNotMatch(main, /function restoreWorkspaceAfterReload\(\)[\s\S]{0,220}printerSetupWizardDlg/);
});

test('los tickets internos quedan fuera de libros fiscales y del débito mensual de IVA', () => {
  assert.match(main, /function isFiscalSale\(sale\)\{[\s\S]*?if\(sale\.documentMode==='HYBRID'\)return !!sale\.fiscal;[\s\S]*?return sale\.docType!=='TICKET-INTERNO'/);
  assert.match(main, /const getFilteredSales=\(\)=>getFilteredAllSales\(\)\.filter\(isFiscalSale\)\.map\(fiscalSaleData\)/);
  assert.match(main, /isFiscalSale\(x\)&&!x\.void&&enPeriodoSeniat\(x\.ts\)/);
  assert.match(main, /isFiscalSale\(x\)&&!x\.void&&enPeriodoFiscal\(x\.ts\)/);
});

test('el modo interno deja explícita la modalidad sin emisión fiscal', () => {
  assert.match(main, /value="NO_FISCAL_INTERNAL"/);
  assert.match(main, /S\.cfg\.fiscalTipo=\(choice==='FISCAL_PRINTER'\|\|choice==='DUAL_PRINTER'\)\?'MAQUINA_FISCAL':'NO_FISCAL_INTERNAL'/);

});

test('las descargas externas solo pueden abrir destinos oficiales permitidos', () => {
  assert.match(electronMain, /fiscal-printer:open-download/);
  assert.match(electronMain, /const downloads = \{/);
  assert.match(electronMain, /if \(!url\) throw new Error\('Destino no reconocido/);
  assert.match(electronMain, /shell\.openExternal\(url\)/);
  assert.match(main, /data-fiscal-download="pnpSdk32"/);
  assert.match(main, /data-fiscal-download="prolific"/);
});


test('la configuración fiscal identifica enlaces Bematech de terceros y protocolo PNP oficial', () => {
  assert.match(electronMain, /bematech: 'https:\/\/posvenezuela\.com\/librerias-dll\//);
  assert.match(electronMain, /bematechDownloads: 'https:\/\/posvenezuela\.com\/descargas-2\//);
  assert.match(electronMain, /pnpProtocol: 'https:\/\/desarrollospnp\.com\/archivos\/PROTOCOLO0141\.pdf'/);
  assert.match(main, /data-fiscal-download="bematech"/);
  assert.match(main, /data-fiscal-download="pnpProtocol"/);
});


test('la configuración fiscal incluye descargas Bematech separadas para MP-4000 y MP-4200', () => {
  assert.match(electronMain, /bematechMP4200: 'https:\/\/posvenezuela\.com\/descargas-mp4200\//);
  assert.match(main, /data-fiscal-download="bematechMP4200"/);
  assert.match(main, /Bematech MP-4200 · distribuidor/);
});


test('el asistente inicial no reaparece al iniciar sesión si SQLite ya contiene una modalidad válida',()=>{
  const handler=main.slice(main.indexOf("window.addEventListener('sifer:authenticated'"),main.indexOf('async function installDownloadedUpdate'));
  assert.match(handler,/\['FISCAL_PRINTER','DUAL_PRINTER','INTERNAL_THERMAL','NO_PRINTER','LEGACY'\]\.includes\(S\.cfg\.printMode\)/);
  assert.match(handler,/S\.cfg\.printMode==='NOT_CONFIGURED'/);
  assert.match(main,/if\(\['FISCAL_PRINTER','DUAL_PRINTER','INTERNAL_THERMAL','NO_PRINTER','LEGACY'\]\.includes\(S\.cfg\.printMode\)\)S\.cfg\.printSetupCompleted=true/);
});


test('la modalidad elegida en el asistente se recuerda tras cerrar sesión y volver a iniciar', () => {
  assert.match(main, /PRINTER_SETUP_KEY='sifer360_printer_setup_mode_v1'/);
  assert.match(main, /localStorage\.getItem\(PRINTER_SETUP_KEY\)/);
  assert.match(main, /localStorage\.setItem\(PRINTER_SETUP_KEY,choice\)/);
  const setupSave = main.indexOf('const persisted=await save();', main.indexOf('function printerSetupWizardDlg'));
  const localPersist = main.indexOf('localStorage.setItem(PRINTER_SETUP_KEY,choice)', setupSave);
  assert.ok(setupSave >= 0 && localPersist > setupSave, 'el marcador local solo se escribe después de confirmar el guardado SQLite');
  assert.match(main, /const configured=S&&S\.cfg&&\['FISCAL_PRINTER','DUAL_PRINTER','INTERNAL_THERMAL','NO_PRINTER','LEGACY'\]\.includes\(S\.cfg\.printMode\)/);
  assert.match(main, /if\(event\.detail&&event\.detail\.role==='admin'&&S&&S\.cfg&&!configured&&S\.cfg\.printMode==='NOT_CONFIGURED'\)/);
});

test('la guía fiscal muestra la URL exacta abierta y diferencia documentación HKA del SDK',()=>{
  assert.match(main,/Enlace abierto: '\+/);
  assert.match(main,/URL: '\+\(urls\[key\]\|\|'no disponible'\)/);
  assert.match(main,/data-fiscal-download="hkaDocs"/);
  assert.match(electronMain,/hkaDocs: 'https:\/\/wiki\.thefactoryhka\.com\.ve\/doku\.php\?id=start'/);
  assert.match(main,/no equivale al SDK local IntTFHKA/);
});
