'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const manager = require('../electron/fiscal-printer-manager.cjs');

test('registra las familias fiscales solicitadas y sus SDK esperados', () => {
  for (const id of ['hka','bematech','epson','quorion','aclas','pnp','hasar','cgtechs']) {
    assert.ok(manager.PROVIDERS[id], 'Falta proveedor ' + id);
    if (!['hasar','epson','quorion','aclas','cgtechs'].includes(id)) assert.ok(manager.PROVIDERS[id].sdkFiles.length > 0);
  }
  assert.deepEqual(manager.USB_SERIAL_DRIVERS.map(x => x.id), ['prolific','ftdi','silabs']);
  assert.deepEqual(manager.PROVIDERS.cgtechs.sdkFiles, [], 'CGtechs requiere protocolo/SDK oficial antes de anunciar emisión lista');
  assert.deepEqual(manager.PROVIDERS.quorion.sdkFiles, [], 'QProg no se declara SDK fiscal de emisión sin API legal verificada');
  assert.deepEqual(manager.PROVIDERS.aclas.sdkFiles, [], 'Aclas requiere identificar SDK oficial según modelo');
  assert.deepEqual(manager.PROVIDERS.pnp.sdkFiles, ['pnpdll.dll','pnpdll64.dll']);
  assert.deepEqual(manager.PROVIDERS.pnp.sdkGroups, [['pnpdll.dll','pnpdll64.dll']]);
  assert.ok(manager.PROVIDERS.pnp.models.includes('PFT88A'));
  assert.ok(manager.PROVIDERS.pnp.models.includes('PF-220DA'));
});

test('normaliza configuración COM y parámetros seriales', () => {
  const p = manager.normalizeProfile({provider:'hka',model:'HKA80',firmwareVersion:'FW-2.1',port:'com7',baudRate:9600,dataBits:8,stopBits:1});
  assert.equal(p.port, 'COM7');
  assert.equal(p.provider, 'hka');
  assert.equal(p.baudRate, 9600);
  assert.equal(p.parity, 'even', 'HKA debe usar paridad par por defecto (8E1)');
  assert.equal(p.firmwareVersion, 'FW-2.1');
});

test('rechaza puertos COM y protocolos seriales inválidos', () => {
  assert.throws(() => manager.normalizeProfile({provider:'hka',port:'COM0'}), /COM1/);
  assert.throws(() => manager.normalizeProfile({provider:'hka',port:'COM7',baudRate:123}), /Velocidad/);
  assert.throws(() => manager.normalizeProfile({provider:'hka',parity:'invalid'}), /Paridad/);
  assert.throws(() => manager.normalizeProfile({provider:'unknown'}), /Fabricante/);
});

test('informa qué SDK está presente sin fingir que el adaptador está listo', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sifer-fiscal-'));
  try {
    const dll = path.join(dir, 'TfhkaNet.dll');
    fs.writeFileSync(dll, 'fixture');
    const status = manager.getSdkStatus({provider:'hka',port:'COM4',sdkPaths:{'TfhkaNet.dll':dll}});
    assert.equal(status.files.find(x => x.filename === 'TfhkaNet.dll').exists, true);
    assert.equal(status.bridgeExists, false);
    assert.equal(status.ready, false);
  } finally {
    fs.rmSync(dir, {recursive:true,force:true});
  }
});

test('la emisión HKA exige clave idempotente y permanece bloqueada hasta completar el perfil fiscal', async () => {
  await assert.rejects(() => manager.emitInvoice(
    {provider:'hka',port:'COM4'},
    {total:10}
  ), /idempotencia/);
  await assert.rejects(() => manager.emitInvoice(
    {provider:'hka',model:'HKA80',port:'COM4'},
    {idempotencyKey:'sale-01',customer:{name:'Cliente'},lines:[{description:'Producto',quantity:1,unitPriceVes:10,netVes:10,taxRate:0}],totals:{taxableBaseVes:10,totalVes:10},payments:[]}
  ), error => {
    assert.match(error.message,/Emisión HKA bloqueada de forma preventiva/);
    assert.equal(error.outcomeUnknown,false);
    assert.equal(error.doNotRetry,true);
    return true;
  });
});


test('consulta estado PNP mediante comando de solo lectura y valida la respuesta completa', async () => {
  const protocol = require('../electron/pnp-protocol.cjs');
  const result = await manager.testPnpFiscalStatus(
    {provider:'pnp',model:'PF-220A',port:'COM4',baudRate:9600,dataBits:8,parity:'none',stopBits:1},
    {platform:'win32',execFileAsync:async(_command,args)=>{
      const script=Buffer.from(args[args.length-1],'base64').toString('utf16le');
      const match=script.match(/\$hex='([0-9a-f]+)'/i);
      assert.ok(match,'El puente debe enviar la trama PNP codificada.');
      const request=protocol.decodeFrame(Buffer.from(match[1],'hex'));
      const response=protocol.encodeCommand(0x38,
        ['0000','0000','34','0','56','260101','120000','7','0','7','0','3'],request.sequence);
      return {stdout:response.toString('base64')};
    }}
  );
  assert.equal(result.ok,true);
  assert.equal(result.ready,true);
  assert.equal(result.currentStatusCode,0);
  assert.equal(result.printerStatus,'0000');
  assert.equal(result.fiscalStatus,'0000');
  assert.equal(result.currentInvoice,'7');
  assert.match(result.message,/solo lectura/);
});

test('un equipo PNP que requiere Reporte Z responde pero no queda listo para facturar', async () => {
  const protocol = require('../electron/pnp-protocol.cjs');
  const result = await manager.testPnpFiscalStatus(
    {provider:'pnp',model:'PF-220A',port:'COM4'},
    {platform:'win32',execFileAsync:async(_command,args)=>{
      const script=Buffer.from(args[args.length-1],'base64').toString('utf16le');
      const match=script.match(/\$hex='([0-9a-f]+)'/i);
      const request=protocol.decodeFrame(Buffer.from(match[1],'hex'));
      const response=protocol.encodeCommand(0x38,
        ['0000','0000','34','04','56','260101','120000','7','0','7','0','3'],request.sequence);
      return {stdout:response.toString('base64')};
    }}
  );
  assert.equal(result.ok,true);
  assert.equal(result.ready,false);
  assert.equal(result.currentStatusCode,4);
  assert.match(result.statusDescription,/Reporte Z/);
  assert.match(result.message,/no está listo/);
});

test('el estado PNP marca fuera de línea, falta de papel y errores fiscales como no listo', async () => {
  const interpret = manager.interpretPnpStatus;
  assert.equal(typeof interpret,'function');
  assert.equal(interpret(['0008','0000','34','00','56','260101','120000','7','0','7','0','3']).ready,false);
  assert.equal(interpret(['4000','0000','34','00','56','260101','120000','7','0','7','0','3']).ready,false);
  assert.equal(interpret(['0000','0008','34','00','56','260101','120000','7','0','7','0','3']).ready,false);
  const nearFull=interpret(['0000','0100','34','00','56','260101','120000','7','0','7','0','3']);
  assert.equal(nearFull.ready,true);
  assert.equal(nearFull.fiscalMemoryNearFull,true);
  assert.ok(nearFull.warnings.some(x=>/próxima a llenarse/.test(x)));
});

test('la emisión PNP se bloquea antes de llamar al adaptador cuando el estado fiscal no está listo', async () => {
  const protocol = require('../electron/pnp-protocol.cjs');
  await assert.rejects(() => manager.emitInvoice(
    {provider:'pnp',model:'PF-220A',port:'COM4',enabled:true,bridgePath:path.join(os.tmpdir(),'bridge-no-ejecutado.exe')},
    {idempotencyKey:'sale-pnp-01',customer:{name:'Cliente'},lines:[{description:'Producto',quantity:1,unitPriceVes:10,netVes:10,taxRate:0}],totals:{taxableBaseVes:10,totalVes:10},payments:[]},
    {platform:'win32',execFileAsync:async(_command,args)=>{
      const script=Buffer.from(args[args.length-1],'base64').toString('utf16le');
      const match=script.match(/\$hex='([0-9a-f]+)'/i);
      const request=protocol.decodeFrame(Buffer.from(match[1],'hex'));
      const response=protocol.encodeCommand(0x38,
        ['0000','0000','34','04','56','260101','120000','7','0','7','0','3'],request.sequence);
      return {stdout:response.toString('base64')};
    }}
  ),/Emisión fiscal bloqueada.*Reporte Z/);
});

test('la falta de disponibilidad PNP se clasifica como fallo previo y seguro',async()=>{
 const protocol=require('../electron/pnp-protocol.cjs');
 await assert.rejects(()=>manager.emitInvoice(
  {provider:'pnp',model:'PF-220A',port:'COM4',enabled:true},
  {idempotencyKey:'SIFER360-PNP-OFFLINE-01',customer:{name:'Cliente'},lines:[{description:'Producto',quantity:1,unitPriceVes:10,netVes:10,taxRate:0}],totals:{taxableBaseVes:10,totalVes:10},payments:[]},
  {platform:'win32',execFileAsync:async(_command,args)=>{
   const script=Buffer.from(args[args.length-1],'base64').toString('utf16le');
   const match=script.match(/\$hex='([0-9a-f]+)'/i);
   const request=protocol.decodeFrame(Buffer.from(match[1],'hex'));
   const response=protocol.encodeCommand(0x38,['0000','0000','34','04','56','260101','120000','7','0','7','0','3'],request.sequence);
   return {stdout:response.toString('base64')};
  }}
 ),error=>{
  assert.match(error.message,/Emisión fiscal bloqueada.*Reporte Z/);
  assert.equal(error.outcomeUnknown,false);
  return true;
 });
});

test('no permite consultar PNP si se seleccionó otra familia o falta el puerto', async () => {
  await assert.rejects(()=>manager.testPnpFiscalStatus({provider:'hka',port:'COM4'},{platform:'win32'}),/solo aplica/);
  await assert.rejects(()=>manager.testPnpFiscalStatus({provider:'pnp'},{platform:'win32'}),/puerto COM/);
});

test('la detección de puertos no Windows no inventa dispositivos', async () => {
  const result = await manager.listSerialPorts({platform:'linux'});
  assert.equal(result.supported, false);
  assert.deepEqual(result.ports, []);
});


test('la emisión fiscal solo se habilita con una impresora conectada, lista y capaz de emitir',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sifer-fiscal-ready-'));
 try{
  const dll=path.join(dir,'pnpdll.dll'),bridge=path.join(dir,'bridge.exe');fs.writeFileSync(dll,'fixture');fs.writeFileSync(bridge,'fixture');
  const profile={provider:'pnp',model:'PF-220A',port:'COM4',enabled:true,bridgePath:bridge,sdkPaths:{'pnpdll.dll':dll}};
  const disabled=await manager.checkFiscalReadiness({...profile,enabled:false},{platform:'win32'});assert.equal(disabled.ready,false);
  const offline=await manager.checkFiscalReadiness(profile,{platform:'win32',pnpStatusProbe:async()=>({ready:false,message:'Fuera de línea'}),bridgeProbe:async()=>({deviceConnected:true,fiscalReady:true,canEmitFiscalDocuments:true})});assert.equal(offline.ready,false);
  const noIdentity=await manager.checkFiscalReadiness(profile,{platform:'win32',pnpStatusProbe:async()=>({ready:true}),pnpIdentityProbe:async()=>({machineSerial:''})});assert.equal(noIdentity.ready,false);
  const ready=await manager.checkFiscalReadiness(profile,{platform:'win32',pnpStatusProbe:async()=>({ready:true}),pnpIdentityProbe:async()=>({machineSerial:'PNP-REAL-01'})});assert.equal(ready.ready,true);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});


test('el transporte PNP envía una sola trama y devuelve la respuesta sin reintentos', async () => {
  const protocol = require('../electron/pnp-protocol.cjs');
  const request = protocol.createStatusQuery(0x35);
  const response = protocol.encodeCommand(0x38,['0000','0000','34','00','56','260101','120000','7','0','7','0','3'],0x35);
  let calls = 0;
  const received = await manager.exchangePnpFrame({provider:'pnp',port:'COM4'},request,{platform:'win32',execFileAsync:async(_command,args)=>{
    calls++;
    const script=Buffer.from(args[args.length-1],'base64').toString('utf16le');
    assert.match(script,/SerialPort/);
    assert.match(script,/DiscardInBuffer/);
    assert.match(script,/AddMilliseconds\(800\)/);
    const match=script.match(/\$hex='([0-9a-f]+)'/i);
    assert.equal(match[1],request.toString('hex'));
    return {stdout:response.toString('base64')};
  }});
  assert.equal(calls,1);
  assert.deepEqual(protocol.decodeFrame(received).fields,protocol.decodeFrame(response).fields);
});

test('el transporte PNP rechaza plataformas no Windows antes de transmitir', async () => {
  await assert.rejects(()=>manager.exchangePnpFrame({provider:'pnp',port:'COM4'},Buffer.from([2,32,56,3,0,0,0,0]),{platform:'linux'}),/requiere Windows/);
});


test('la prueba del adaptador PNP usa protocolo nativo y confirma conexión y serial sin DLL puente', async()=>{
 const protocol=require('../electron/pnp-protocol.cjs');
 const profile={provider:'pnp',port:'COM4'};
 const result=await manager.testBridge(profile,{platform:'win32',execFileAsync:async(_command,args)=>{
  const script=Buffer.from(args[args.length-1],'base64').toString('utf16le');
  const match=script.match(/\$hex='([0-9a-f]+)'/i);const request=protocol.decodeFrame(Buffer.from(match[1],'hex'));
  const fields=request.command===0x38?['0000','0000','34','00','56','260101','120000','7','0','7','0','3']:['0000','0000','PNP-NATIVE-01','J-12345678-9','','','',''];
  return {stdout:protocol.encodeCommand(request.command,fields,request.sequence).toString('base64')};
 }});
 assert.equal(result.protocol,'pnp-native-v5.4');assert.equal(result.deviceConnected,true);assert.equal(result.canEmitFiscalDocuments,true);assert.equal(result.serial,'PNP-NATIVE-01');
});


test('rechaza una identidad PNP marcada como error aunque incluya un serial aparente', async () => {
  const protocol = require('../electron/pnp-protocol.cjs');
  await assert.rejects(() => manager.getPnpFiscalIdentity(
    {provider:'pnp',model:'PF-220A',port:'COM4'},
    {platform:'win32',serialExchange:async(_profile,frame)=>{
      const request=protocol.decodeFrame(frame);
      const fields=['ERROR: identidad rechazada','','PNP-SERIAL-FALSO','J-12345678-9','','','',''];
      const chunks=[Buffer.from([protocol.STX,request.sequence,0xBB])];
      for(const field of fields)chunks.push(Buffer.from([protocol.FS]),Buffer.from(field||'\\x7f','latin1'));
      chunks.push(Buffer.from([protocol.ETX]));
      const body=Buffer.concat(chunks);let checksum=0;
      for(const byte of body)checksum=(checksum+byte)&0xffff;
      return Buffer.concat([body,Buffer.from(checksum.toString(16).toUpperCase().padStart(4,'0'),'ascii')]);
    }}
  ),/rechazó el comando/i);
});

test('emite una factura PNP desde el payload real del POS, concilia descuento e identifica el documento una sola vez',async()=>{
 const protocol=require('../electron/pnp-protocol.cjs');const commands=[];
 const result=await manager.emitInvoice({provider:'pnp',model:'PF-220A',port:'COM4',enabled:true},{
  idempotencyKey:'SIFER360-C01-100-1700000000000',customer:{name:'Cliente Prueba',rif:'J-12345678-9'},
  lines:[{code:'A1',description:'Producto',quantity:1,unitPriceVes:100,netVes:90,taxRate:16}],
  totals:{taxableBaseVes:90,ivaVes:14.4,totalVes:104.4,igtfVes:0},payments:[]
 },{platform:'win32',execFileAsync:async(_command,args)=>{
  const script=Buffer.from(args[args.length-1],'base64').toString('utf16le');
  const match=script.match(/\$hex='([0-9a-f]+)'/i);const request=protocol.decodeFrame(Buffer.from(match[1],'hex'));commands.push(request.command);
  let fields=['0000','0000'];
  if(request.command===0x38)fields=['0000','0000','34','00','56','260101','120000','7','0','7','0','3'];
  if(request.command===0x80)fields=['0000','0000','PNP-INTEGRATED-01','J-12345678-9','','','',''];
  if(request.command===0x43)fields=['0000','0000','','','0.00','90.00','16.00','14.40','0.00','8.00','0.00','0.00','0.00','0.00','0.00','90.00','104.40'];
  if(request.command===0x45)fields=['0000','0000','1','000014','0','0.00'];
  return{stdout:protocol.encodeCommand(request.command,fields,request.sequence).toString('base64')};
 }});
 assert.equal(result.ok,true);assert.equal(result.fiscalDocumentNumber,'000014');assert.equal(result.fiscalSerial,'PNP-INTEGRATED-01');
 assert.deepEqual(commands,[0x38,0x80,0x40,0x42,0x42,0x43,0x45]);
});


test('rechaza una respuesta PNP de serial marcada como error antes de abrir la factura', async () => {
  const protocol = require('../electron/pnp-protocol.cjs');
  const commands = [];
  await assert.rejects(() => manager.emitInvoice(
    {provider:'pnp',model:'PF-220A',port:'COM4',enabled:true},
    {idempotencyKey:'sale-pnp-serial-error-01',customer:{name:'Cliente'},lines:[{description:'Producto',quantity:1,unitPriceVes:10,netVes:10,taxRate:0}],totals:{taxableBaseVes:10,totalVes:10},payments:[]},
    {platform:'win32',serialExchange:async(_profile,frame)=>{
      const request=protocol.decodeFrame(frame);
      commands.push(request.command);
      let fields=['0000','0000'];
      if(request.command===0x38) fields=['0000','0000','34','00','56','260101','120000','7','0','7','0','3'];
      if(request.command===0x80) fields=['0000','0000','ERROR: serial fiscal no disponible','J-12345678-9','','','',''];
      return protocol.encodeCommand(request.command,fields,request.sequence);
    }}
  ), error => {
    assert.match(error.message,/rechazó el comando|Respuesta PNP inválida o rechazada/);
    assert.equal(error.outcomeUnknown,false);
    return true;
  });
  assert.deepEqual(commands,[0x38,0x80]);
});

test('el cierre PNP con IGTF usa solo pagos efectivos en efectivo USD/Zelle y valida el 3%',async()=>{
 const protocol=require('../electron/pnp-protocol.cjs');let closeFields=null;
 const result=await manager.emitInvoice({provider:'pnp',model:'PF-220A',port:'COM4',enabled:true},{
  idempotencyKey:'sale-igtf-1',customer:{name:'Cliente',rif:'J-12345678-9'},
  exchangeRate:10,
  lines:[{description:'Producto',quantity:1,unitPriceVes:862.07,netVes:862.07,taxRate:16}],
  totals:{taxableBaseVes:862.07,ivaVes:137.93,totalVes:1000,subtotalVes:1000,subtotalUsd:100,totalUsd:100,igtfVes:30,igtfUsd:3},
  payments:[{id:'efUSD',cur:'USD',amount:103},{id:'credito',cur:'USD',amount:0}]
 },{platform:'win32',serialExchange:async(_profile,frame)=>{
  const request=protocol.decodeFrame(frame);let fields=['0000','0000'];
  if(request.command===0x38)fields=['0000','0000','34','00','56','260101','120000','7','0','7','0','3'];
  if(request.command===0x80)fields=['0000','0000','PNP-IGTF-01','J-12345678-9','','','',''];
  if(request.command===0x43)fields=['0000','0000','','','0.00','862.07','16.00','137.93','0.00','8.00','0.00','0.00','0.00','0.00','0.00','862.07','1000.00'];
  if(request.command===0x45){closeFields=request.fields;fields=['0000','0000','1','000015','0','3.00'];}
  return protocol.encodeCommand(request.command,fields,request.sequence);
 }});
 assert.equal(result.fiscalDocumentNumber,'000015');assert.equal(closeFields[0],'U');assert.equal(closeFields[1],'103.00');
});

test('bloquea la emisión PNP cuando el IGTF del POS no coincide con el pago en divisas',async()=>{
 await assert.rejects(()=>manager.emitInvoice({provider:'pnp',port:'COM4',enabled:true},{idempotencyKey:'sale-igtf-bad',customer:{name:'Cliente'},exchangeRate:10,lines:[{quantity:1,unitPriceVes:100,netVes:100,taxRate:0}],totals:{taxableBaseVes:100,totalVes:100,totalUsd:10,igtfVes:1},payments:[{id:'efUSD',cur:'USD',amount:10}]},{platform:'win32',execFileAsync:async()=>{throw new Error('No debe abrir COM');}}),/IGTF calculado por el POS no coincide/);
});
test('maps authenticated caja, cashier and terminal to PNP fiscal footer lines', () => {
 const mapped=manager.mapInvoiceToPnp({
  idempotencyKey:'sale-origin-02',customer:{name:'Cliente',rif:'J-12345678-9'},
  origin:{cashbox:'02',cashier:'Cajero 02',terminal:'POS-02'},
  lines:[{description:'Producto',quantity:1,unitPriceVes:116,netVes:100,taxRate:16}],
  totals:{taxableBaseVes:100,totalVes:116,igtfVes:0}
 });
 assert.deepEqual(mapped.footerLines,['CAJA: 02','CAJERO: Cajero 02','TERMINAL: POS-02']);
});

test('HKA no transmite facturas: bloquea antes de construir comandos o invocar el puente',async()=>{
 const invoice={idempotencyKey:'SIFER-HKA-TEST-01',customer:{rif:'J-12345678-9',name:'Cliente'},lines:[{code:'123',description:'Producto',quantity:1,unitPriceVes:10,netVes:10,taxRate:0}],totals:{taxableBaseVes:10,totalVes:10},payments:[{id:'cash',amount:10}]};
 await assert.rejects(()=>manager.emitInvoice({provider:'hka',model:'HKA80',port:'COM4',enabled:true,bridgePath:path.join(os.tmpdir(),'hka-bridge-not-installed.exe')},invoice,{platform:'win32',execFileAsync:async()=>{throw new Error('No debe invocar el puente ni el hardware');}}),error=>{
  assert.match(error.message,/Emisión HKA bloqueada de forma preventiva/);
  assert.equal(error.outcomeUnknown,false);
  assert.equal(error.doNotRetry,true);
  return true;
 });
});
test('Epson fiscal emission stays gated before invoking an unvalidated SDK bridge',async()=>{
 const invoice={idempotencyKey:'SIFER-EPSON-GATE-01',customer:{name:'Cliente',epsonDocumentType:0,epsonResponsibilityId:5},lines:[{description:'Producto',quantity:1,unitPriceVes:10,taxRate:0,epsonTaxId:1}],totals:{totalVes:10},payments:[{id:'cash',amount:10,epsonPaymentCode:8}]};
 await assert.rejects(()=>manager.emitInvoice({provider:'epson',model:'TM-T900FA',port:'COM4',enabled:true,bridgePath:path.join(os.tmpdir(),'epson-bridge-not-installed.exe')},invoice,{platform:'win32',execFileAsync:async()=>{throw new Error('No debe invocar puente ni hardware');}}),error=>{
  assert.match(error.message,/Emisión Epson no habilitada todavía/);
  assert.equal(error.outcomeUnknown,false);
  assert.equal(error.doNotRetry,true);
  return true;
 });
});

test('HKA readiness consulta puerto serial sin exigir SDK ni puente y mantiene emisión bloqueada',async()=>{
 const result=await manager.checkFiscalReadiness({provider:'hka',model:'HKA80',port:'COM4',enabled:true},{platform:'win32',hkaStatusProbe:async()=>({ok:true,deviceConnected:true,responseReceived:true,ready:true,modelSupported:false,diagnosticOnly:true,firmwareVersion:'FW-UNKNOWN',message:'Respuesta HKA válida.'}),bridgeProbe:async()=>{throw new Error('No debe exigir puente');}});
 assert.equal(result.ready,false);
 assert.equal(result.deviceConnected,true);
 assert.equal(result.fiscalReady,true);
 assert.equal(result.canEmitFiscalDocuments,false);
 assert.equal(result.diagnosticOnly,true);
 assert.equal(result.modelSupported,false);
 assert.match(result.message,/emisión fiscal permanece deshabilitada/);
});
test('HKA no anuncia emisión lista aunque un puente declare capacidad fiscal',async()=>{
 let bridgeCalled=false;
 const result=await manager.checkFiscalReadiness({provider:'hka',model:'HKA80',port:'COM4',enabled:true},{platform:'win32',hkaStatusProbe:async()=>({deviceConnected:true,responseReceived:true,ready:true,modelSupported:false,diagnosticOnly:true}),bridgeProbe:async()=>{bridgeCalled=true;return{deviceConnected:true,fiscalReady:true,canEmitFiscalDocuments:true};}});
 assert.equal(result.ready,false);
 assert.equal(result.deviceConnected,true);
 assert.equal(result.canEmitFiscalDocuments,false);
 assert.equal(result.diagnosticOnly,true);
 assert.equal(bridgeCalled,false,'HKA diagnóstico no depende de un puente ni debe confundirlo con aprobación del perfil');
 assert.match(result.message,/perfil exacto de modelo y firmware/);
});
test('HKA incomplete tax/payment data is blocked before any hardware call',async()=>{
 const invoice={idempotencyKey:'SIFER-HKA-TEST-02',customer:{name:'Cliente'},lines:[{description:'Producto',quantity:1,unitPriceVes:10,netVes:10,taxRate:12}],totals:{taxableBaseVes:10,totalVes:10},payments:[{id:'cash',amount:10}]};
 await assert.rejects(()=>manager.emitInvoice({provider:'hka',model:'HKA80',port:'COM4',enabled:true},invoice,{platform:'win32',execFileAsync:async()=>{throw new Error('No debe llamar hardware');}}),error=>{
  assert.match(error.message,/Emisión HKA bloqueada de forma preventiva/);
  assert.equal(error.outcomeUnknown,false);
  return true;
 });
});

test('PNP emission rejects a disabled fiscal printer before any serial I/O',async()=>{
 await assert.rejects(()=>manager.emitInvoice({provider:'pnp',model:'PF-220A',port:'COM4',enabled:false},{idempotencyKey:'disabled-pnp-01',customer:{name:'Cliente'},lines:[{quantity:1,unitPriceVes:10,netVes:10,taxRate:0}],totals:{taxableBaseVes:10,totalVes:10},payments:[]},{platform:'win32',serialExchange:async()=>{throw new Error('No debe transmitir');}}),error=>error.doNotRetry===true&&error.outcomeUnknown===false&&/no está habilitada/.test(error.message));
});
test('PNP mapping rejects invalid quantities before status probe',()=>{
 for(const quantity of [0,-1,NaN,Infinity]){
  assert.throws(()=>manager.mapInvoiceToPnp({idempotencyKey:'qty-invalid',customer:{name:'Cliente'},lines:[{quantity,unitPriceVes:10,netVes:10,taxRate:0}],totals:{taxableBaseVes:10,totalVes:10}}),/Cantidad inválida/);
 }
});
test('PNP IGTF reconciliation rejects malformed or negative payment amounts and currencies',()=>{
 const base={idempotencyKey:'igtf-invalid-payment',customer:{name:'Cliente'},exchangeRate:10,lines:[{quantity:1,unitPriceVes:100,netVes:100,taxRate:0}],totals:{taxableBaseVes:100,totalVes:100,totalUsd:10,igtfVes:0.30}};
 for(const payment of [{id:'efUSD',cur:'USD',amount:-1},{id:'efUSD',cur:'USD',amount:'not-a-number'},{id:'efUSD',cur:'EUR',amount:10}]){
  assert.throws(()=>manager.mapInvoiceToPnp({...base,payments:[payment]}),/Pago inválido para conciliar IGTF/);
 }
});
