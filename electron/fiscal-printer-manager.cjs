'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const PnpProtocol = require('./pnp-protocol.cjs');
const PnpSerialTransport = require('./pnp-serial-transport.cjs');
const FiscalBridgeClient = require('./fiscal-bridge-client.cjs');
const BematechInvoiceCommands = require('./bematech-fiscal-commands.cjs');
const EpsonInvoiceCommands = require('./epson-fiscal-commands.cjs');
const HkaFiscalDriver = require('./hka-fiscal-driver.cjs');
const BinaryArchitecture = require('./binary-architecture.cjs');
const execFileAsync = promisify(execFile);

const PROVIDERS = Object.freeze({
  cgtechs:{id:'cgtechs',label:'CGtechs / Máquina Fiscal CG',sdkFiles:[],sdkGroups:[],models:['Máquina Fiscal CG Serie Profesional (confirmar modelo y firmware exactos)']},
  hka:{id:'hka',label:'The Factory HKA',sdkFiles:['TfhkaNet.dll','tfhkaif.dll','IntTFHKA.exe'],sdkGroups:[['TfhkaNet.dll','tfhkaif.dll']],models:['HKA80','HKA112','HKA80PP9','HKA112PP9','HKA CR2050','Bixolon SRP-812','Bixolon SRP-270','Bixolon SRP-350','Dascom Tally','Star Micronics','Citizen','Custom']},
  bematech:{id:'bematech',label:'Bematech',sdkFiles:['BemaFI32.dll','BemaFI64.dll','BemaFI32.ini'],sdkGroups:[['BemaFI32.dll','BemaFI64.dll']],models:['MP-4000 TH FI','MP-4200 TH FI','MP-4000 FI']},
  epson:{id:'epson',label:'Epson Fiscal',sdkFiles:['EpsonFiscalInterface.dll'],sdkGroups:[['EpsonFiscalInterface.dll']],models:['Epson Fiscal compatible (confirmar modelo exacto)']},
  quorion:{id:'quorion',label:'Quorion',sdkFiles:[],sdkGroups:[],models:['Confirmar modelo fiscal autorizado y SDK específico']},
  aclas:{id:'aclas',label:'Aclas',sdkFiles:[],sdkGroups:[],models:['Confirmar modelo fiscal autorizado y SDK específico']},
  pnp:{id:'pnp',label:'PNP / Desarrollos PNP',sdkFiles:['pnpdll.dll','pnpdll64.dll'],sdkGroups:[['pnpdll.dll','pnpdll64.dll']],models:['PF-SUNMI','PF-220A','PF-220DA','PF-220II','PF-300A','PF-300II','PF-950A','PF-675A','PFT88A']}
  ,hasar:{id:'hasar',label:'Hasar',sdkFiles:[],sdkGroups:[],models:['Hasar fiscal compatible (confirmar modelo y SDK con distribuidor)']}
});
const USB_SERIAL_DRIVERS = Object.freeze([
  {id:'prolific',label:'Prolific PL2303 probable',vendorId:'067B',productIds:['2303']},
  {id:'ftdi',label:'FTDI VCP probable',vendorId:'0403',productIds:['6001']},
  {id:'silabs',label:'Silicon Labs CP210x probable',vendorId:'10C4',productIds:['EA60']}
]);
function cleanText(value,max=160){return String(value==null?'':value).trim().slice(0,max);}
function providerInfo(id){const p=PROVIDERS[cleanText(id,30).toLowerCase()];if(!p)throw new Error('Fabricante fiscal no reconocido.');return p;}
function normalizeProfile(input={}){
  const provider=providerInfo(input.provider);
  const port=cleanText(input.port,12).toUpperCase();
  if(port&&!/^COM[1-9]\d{0,2}$/.test(port))throw new Error('El puerto debe tener formato COM1, COM2, etc.');
  const baudRate=Number(input.baudRate||9600);
  if(!Number.isInteger(baudRate)||baudRate<300||baudRate>921600)throw new Error('Velocidad serial no válida.');
  const dataBits=Number(input.dataBits||8);if(![7,8].includes(dataBits))throw new Error('Bits de datos no válidos.');
  const stopBits=Number(input.stopBits||1);if(![1,2].includes(stopBits))throw new Error('Bits de parada no válidos.');
  const parity=cleanText(input.parity||(provider.id==='hka'?'even':'none'),10).toLowerCase();if(!['none','even','odd','mark','space'].includes(parity))throw new Error('Paridad serial no válida.');
  const sdkPaths={};for(const filename of provider.sdkFiles){const candidate=cleanText(input.sdkPaths&&input.sdkPaths[filename],1024);if(candidate)sdkPaths[filename]=path.resolve(candidate);}
  const bridgePath=cleanText(input.bridgePath,1024);
  return {provider:provider.id,model:cleanText(input.model,120),firmwareVersion:cleanText(input.firmwareVersion,80),port,baudRate,dataBits,stopBits,parity,timeoutMs:Math.min(60000,Math.max(1000,Number(input.timeoutMs)||8000)),bridgePath:bridgePath?path.resolve(bridgePath):'',sdkPaths,enabled:input.enabled===true};
}
function getSdkStatus(profile){
  const normalized=normalizeProfile(profile),provider=providerInfo(normalized.provider);
  const files=provider.sdkFiles.map(filename=>{
    const filePath=normalized.sdkPaths[filename]||'';let exists=false;
    try{exists=!!filePath&&fs.statSync(filePath).isFile();}catch{}
    const binary=/\.(dll|exe)$/i.test(filename);
    const architecture=exists&&binary?BinaryArchitecture.inspectBinaryArchitecture(filePath):null;
    return{filename,path:filePath,exists,binary,architecture};
  });
  let bridgeExists=false,bridgeArchitecture=null;
  try{
    bridgeExists=!!normalized.bridgePath&&fs.statSync(normalized.bridgePath).isFile();
    if(bridgeExists)bridgeArchitecture=BinaryArchitecture.inspectBinaryArchitecture(normalized.bridgePath);
  }catch{}
  const osArchitecture=BinaryArchitecture.detectWindowsArchitecture();
  const bridgeRuntimeArchitecture=bridgeArchitecture?BinaryArchitecture.resolveBridgeRuntimeArchitecture(osArchitecture,bridgeArchitecture.architecture):'unknown';
  const groups=(provider.sdkGroups||[]).map(group=>{
    const candidates=group.map(filename=>files.find(file=>file.filename===filename)).filter(file=>file&&file.exists&&file.binary);
    const compatible=candidates.filter(file=>bridgeArchitecture&&bridgeArchitecture.architecture!=='unknown'&&BinaryArchitecture.canLoadSdk(bridgeRuntimeArchitecture,file.architecture.architecture)===true);
    const incompatible=candidates.filter(file=>bridgeArchitecture&&bridgeArchitecture.architecture!=='unknown'&&BinaryArchitecture.canLoadSdk(bridgeRuntimeArchitecture,file.architecture.architecture)===false);
    return{alternatives:group,present:candidates.length>0,compatible:candidates.length>0&&compatible.length>0,compatibleFiles:compatible.map(file=>file.filename),incompatibleFiles:incompatible.map(file=>file.filename)};
  });
  const bridgeRunnable=bridgeArchitecture&&bridgeArchitecture.architecture!=='unknown'?BinaryArchitecture.canRunBridge(osArchitecture,bridgeArchitecture.architecture):null;
  const architectureVerified=!!bridgeArchitecture&&bridgeArchitecture.architecture!=='unknown'&&bridgeRunnable===true&&groups.every(group=>group.compatible);
  const architectureIssues=[];
  if(bridgeExists&&(!bridgeArchitecture||bridgeArchitecture.architecture==='unknown'))architectureIssues.push('No se pudo identificar la arquitectura del puente fiscal.');
  else if(bridgeExists&&bridgeRunnable!==true)architectureIssues.push('El puente fiscal no coincide con la arquitectura de Windows o esta combinación no está verificada.');
  for(const group of groups){
    if(!group.present)architectureIssues.push('No hay una DLL SDK PE válida seleccionada para: '+group.alternatives.join(' / ')+'.');
    else if(!group.compatible)architectureIssues.push('La arquitectura de las DLL SDK no coincide o no puede verificarse frente al puente fiscal: '+group.alternatives.join(' / ')+'.');
  }
  const sdkReady=groups.every(group=>group.present);
  const configured=!!normalized.port&&bridgeExists&&sdkReady;
  const ready=configured&&architectureVerified;
  const note=ready
    ?'Puente y SDK localizados. Arquitectura PE comprobada y compatible entre el adaptador y al menos una DLL de cada grupo.'
    :architectureIssues.length
      ?architectureIssues.join(' ')
      :bridgeExists
        ?'Puente localizado; falta comprobar que implemente sifer-fiscal-bridge/v1.'
        :'No hay adaptador fiscal ejecutable configurado. Seleccione el puente oficial o autorizado del fabricante.';
  return{
    provider:provider.id,providerLabel:provider.label,model:normalized.model,files,groups,
    bridgePath:normalized.bridgePath,bridgeExists,bridgeArchitecture,
    hostProcessArchitecture:BinaryArchitecture.normalizeRuntimeArchitecture(process.arch),osArchitecture,bridgeRuntimeArchitecture,bridgeRunnable,
    architectureVerified,architectureIssues,configured,ready,note
  };
}
async function listSerialPorts(options={}){
  const platform=options.platform||process.platform;if(platform!=='win32')return{supported:false,ports:[],message:'La detección de puertos COM está disponible en Windows.'};
  const exec=options.execFileAsync||execFileAsync;
  const script="$ErrorActionPreference='Stop'; $ports=@(); try { $ports=Get-CimInstance Win32_PnPEntity | Where-Object { $_.Name -match '\\(COM\\d+\\)' } | ForEach-Object { [PSCustomObject]@{ port=([regex]::Match($_.Name,'COM\\d+').Value); name=$_.Name; status=$_.Status; instanceId=$_.PNPDeviceID } } } catch {}; if($ports.Count -eq 0){ $ports=[System.IO.Ports.SerialPort]::GetPortNames() | ForEach-Object { [PSCustomObject]@{port=$_;name=$_;status='Unknown';instanceId=''} } }; ConvertTo-Json -InputObject @($ports) -Compress";
  try{const{stdout}=await exec('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-Command',script],{windowsHide:true,timeout:8000,maxBuffer:1048576});let parsed=JSON.parse(String(stdout||'[]').trim()||'[]');if(!Array.isArray(parsed))parsed=[parsed];const seen=new Set();const ports=parsed.filter(x=>x&&/^COM[1-9]\d{0,2}$/i.test(String(x.port||''))).map(x=>{const instanceId=String(x.instanceId||'');const match=instanceId.match(/VID_([0-9A-F]{4})/i);const pidMatch=instanceId.match(/PID_([0-9A-F]{4})/i);const vendorId=match?match[1].toUpperCase():'';const productId=pidMatch?pidMatch[1].toUpperCase():'';const driver=USB_SERIAL_DRIVERS.find(d=>d.vendorId===vendorId&&d.productIds.includes(productId));return{port:String(x.port).toUpperCase(),name:cleanText(x.name||x.port,240),status:cleanText(x.status||'Unknown',40),vendorId,productId,driverId:driver?driver.id:'',driverLabel:driver?driver.label:'Controlador USB-Serial no identificado'};}).filter(x=>!seen.has(x.port)&&seen.add(x.port));return{supported:true,ports,message:ports.length?'':'Windows no detectó puertos seriales. Compruebe el cable y el controlador USB-Serial.'};}catch(error){return{supported:true,ports:[],message:'No se pudieron enumerar los puertos COM: '+(error.message||String(error))};}
}
async function testSerialPort(profile,options={}){
  const p=normalizeProfile(profile);if(!p.port)throw new Error('Seleccione un puerto COM antes de probar la conexión.');if((options.platform||process.platform)!=='win32')throw new Error('La prueba directa de puertos COM requiere Windows.');
  const exec=options.execFileAsync||execFileAsync;
  const parityName=p.parity[0].toUpperCase()+p.parity.slice(1);
  const stopName=p.stopBits===1?'One':'Two';
  const script="$ErrorActionPreference='Stop'; " +
    "$p=[System.IO.Ports.SerialPort]::new('"+p.port+"',"+p.baudRate+",[System.IO.Ports.Parity]::"+parityName+","+p.dataBits+",[System.IO.Ports.StopBits]::"+stopName+"); " +
    "try { $p.ReadTimeout="+p.timeoutMs+"; $p.WriteTimeout="+p.timeoutMs+"; $p.Open(); if(-not $p.IsOpen){ throw 'El puerto no abrió.' }; $p.Close(); 'OK' } " +
    "finally { if($p -and $p.IsOpen){$p.Close();$p.Dispose()} }";
  try{const{stdout}=await exec('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-Command',script],{windowsHide:true,timeout:p.timeoutMs+3000,maxBuffer:65536});if(!String(stdout).includes('OK'))throw new Error('Windows no confirmó la apertura del puerto.');return{ok:true,port:p.port,baudRate:p.baudRate,message:'Puerto abierto y cerrado correctamente. No se enviaron comandos fiscales.'};}catch(error){throw new Error('No se pudo abrir '+p.port+': '+(error.message||String(error)));}
}
async function runBridge(profile,action,payload={},options={}){
  const p=normalizeProfile(profile);
  const request={protocol:'sifer-fiscal-bridge/v1',action,requestId:cleanText(payload.requestId||crypto.randomUUID(),120),config:p,payload};
  return FiscalBridgeClient.invoke(p.bridgePath,request,{timeoutMs:options.timeoutMs||p.timeoutMs});
}

function mapInvoiceToPnp(invoice) {
  const customer = invoice.customer || {};
  const origin = invoice.origin || {};
  const cashbox = String(origin.cashbox || invoice.cashbox || '').replace(/\s+/g,' ').trim();
  const cashier = String(origin.cashier || invoice.cashier || '').replace(/\s+/g,' ').trim();
  const terminal = String(origin.terminal || '').replace(/\s+/g,' ').trim();
  const footerLines = [
    cashbox ? 'CAJA: '+cashbox : '',
    cashier ? 'CAJERO: '+cashier : '',
    terminal ? 'TERMINAL: '+terminal : ''
  ].filter(Boolean).map(value=>value.slice(0,40));
  const lines = Array.isArray(invoice.lines) ? invoice.lines : [];
  if (!lines.length) throw new Error('La factura no contiene renglones para la impresora PNP.');
  const items = lines.map((line,index) => {
    const quantity = Number(line.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Cantidad inválida en renglón ' + (index + 1) + '.');
    const unitPrice = Number(line.unitPriceVes);
    let rate = Number(line.taxRate || 0);
    if (rate > 0 && rate <= 1) rate *= 100;
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new Error('Alícuota inválida en renglón ' + (index + 1) + '.');
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error('Precio en bolívares inválido en renglón ' + (index + 1) + '.');
    const netAmount = Number(line.netVes);
    if (!Number.isFinite(netAmount) || netAmount < 0) throw new Error('Base neta en bolívares inválida en renglón ' + (index + 1) + '.');
    return {
      description:line.description || line.desc || line.code || ('Producto ' + (index + 1)),
      quantity, unitPrice, netAmount,
      taxRate:'.' + String(Math.round(rate * 100)).padStart(4,'0')
    };
  });
  const totals = invoice.totals || {};
  const expectedBase = Number(totals.taxableBaseVes);
  const expectedTotal = Number(totals.totalVes);
  if (!Number.isFinite(expectedBase) || !Number.isFinite(expectedTotal)) throw new Error('La factura no contiene totales en bolívares para conciliación PNP.');
  const igtfVes = Number(totals.igtfVes || 0);
  const payments = Array.isArray(invoice.payments) ? invoice.payments : [];
  if (igtfVes > 0.01) {
    for (const [index,payment] of payments.entries()) {
      const amount=Number(payment&&payment.amount);
      const currency=String(payment&&payment.cur||'').toUpperCase();
      if (!Number.isFinite(amount) || amount < 0 || !['VES','USD'].includes(currency)) {
        throw new Error('Pago inválido para conciliar IGTF PNP en el renglón de pago ' + (index + 1) + '.');
      }
    }
  }
  const foreignCurrencyAmount = payments.reduce((sum,payment) => {
    const id = String(payment.id || '').toLowerCase();
    if (String(payment.cur||'').toUpperCase() !== 'USD' || !['efusd','zelle'].includes(id)) return sum;
    return sum + Number(payment.amount);
  },0);
  if (igtfVes > 0.01) {
    const rate = Number(invoice.exchangeRate);
    const totalUsd = Number(totals.totalUsd);
    if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(totalUsd)) throw new Error('No se puede verificar la tasa y el total USD necesarios para calcular el IGTF PNP.');
    const nonIgtfUsd = payments.reduce((sum,payment) => {
      const id = String(payment.id || '').toLowerCase();
      if (['efusd','zelle'].includes(id)) return sum;
      if (payment.cur === 'USD') return sum + Math.max(0,Number(payment.amount) || 0);
      if (payment.cur === 'VES') return sum + Math.max(0,Number(payment.amount) || 0) / rate;
      return sum;
    },0);
    const usdApplied = Math.min(foreignCurrencyAmount / 1.03,Math.max(0,totalUsd - nonIgtfUsd));
    const expectedIgtfVes = Math.round((usdApplied * 0.03 * rate + Number.EPSILON) * 100) / 100;
    if (foreignCurrencyAmount <= 0 || Math.abs(expectedIgtfVes - igtfVes) > 0.02) {
      throw new Error('El IGTF calculado por el POS no coincide con el monto en divisas que recibirá la impresora PNP. Emisión bloqueada para evitar una percepción fiscal incorrecta.');
    }
  }
  return {
    idempotencyKey:invoice.idempotencyKey,
    customerName:customer.name || customer.razonSocial || 'Consumidor final',
    customerRif:customer.rif || '',
    items, expectedBase, expectedTotal, footerLines,
    closeMode:igtfVes > 0.01 ? 'U' : 'T',
    foreignCurrencyAmount:foreignCurrencyAmount.toFixed(2)
  };
}

async function emitInvoice(profile,invoice,options={}){
  if(!invoice||typeof invoice!=='object'||Array.isArray(invoice))throw new Error('Datos de factura inválidos.');
  const requestId=cleanText(invoice.idempotencyKey,120);
  if(!requestId){const error=new Error('La emisión fiscal exige una clave de idempotencia persistida antes del envío.');error.outcomeUnknown=false;throw error;}
  let normalized;
  try { normalized = normalizeProfile(profile); }
  catch(error) { if(typeof error.outcomeUnknown!=='boolean')error.outcomeUnknown=false;throw error; }
  if (normalized.provider === 'pnp') {
    if (normalized.enabled !== true) {
      const error = new Error('Emisión PNP no disponible: la impresora no está habilitada para esta caja.');
      error.outcomeUnknown = false;
      error.doNotRetry = true;
      throw error;
    }
    let pnpInvoice;
    try {
      pnpInvoice = mapInvoiceToPnp(invoice);
      const status = await testPnpFiscalStatus(normalized, options);
      if (!status.ready) throw new Error('Emisión fiscal bloqueada por el estado de la impresora PNP: ' + status.statusDescription +
        (status.warnings.length ? ' ' + status.warnings.join(' ') : '') + ' No se envió la factura.');
    } catch (error) {
      // Mapping and the read-only readiness probe happen before any invoice command.
      if (typeof error.outcomeUnknown !== 'boolean') error.outcomeUnknown = false;
      throw error;
    }
    const issued = await PnpSerialTransport.emitFiscalInvoice(pnpInvoice,{
      exchange:(frame,meta)=>exchangePnpFrame(normalized,frame,{...options,timeoutMs:meta.timeoutMs})
    },options);
    if (!issued.fiscalDocumentNumber || !issued.fiscalSerial) {
      const error = new Error('La impresora PNP no confirmó número de factura y serial fiscal.');
      error.outcomeUnknown = true;
      throw error;
    }
    return {ok:true,fiscalDocumentNumber:issued.fiscalDocumentNumber,fiscalSerial:issued.fiscalSerial,authorization:'',raw:issued};
  }
  if (normalized.provider === 'hka') {
    const error = new Error(
      'Emisión HKA bloqueada de forma preventiva: falta completar y validar el cierre fiscal, ' +
      'la identificación de cada medio de pago por modelo/firmware y la conciliación S2. ' +
      'La conexión o respuesta del puente no autoriza a emitir ni a reintentar esta factura.'
    );
    error.outcomeUnknown = false;
    error.doNotRetry = true;
    throw error;
  }
  if (normalized.provider === 'epson') {
    const error = new Error(
      'Emisión Epson no habilitada todavía: el plan de comandos no sustituye el puente SDK ejecutable ni la homologación fiscal venezolana del modelo, firmware, RIF, tasas y medios de pago. ' +
      'Se conserva la configuración y el diagnóstico; no se envía ningún comando de facturación hasta validar esos elementos con el fabricante y el equipo físico.'
    );
    error.outcomeUnknown = false;
    error.doNotRetry = true;
    throw error;
  }
  const bematechCalls=normalized.provider==='bematech'?BematechInvoiceCommands.buildInvoiceCalls(normalized,invoice):undefined;
  const epsonCalls=normalized.provider==='epson'?EpsonInvoiceCommands.buildInvoiceCalls(normalized,invoice):undefined;
  const response=await runBridge(normalized,'emitInvoice',{...invoice,requestId,...(bematechCalls?{bematechCalls,bematechSdk:'BemaFI32.dll',bematechProtocol:'BemaFI32-ECF'}:{}),...(epsonCalls?{epsonCalls,epsonSdk:'EpsonFiscalInterface.dll',epsonProtocol:'EpsonFiscalInterface-01.09.00'}:{})},options);
  if(response&&response.ok===false){const error=new Error(cleanText(response.error||response.message,500)||'El puente fiscal rechazó la emisión.');error.outcomeUnknown=response.outcomeUnknown===true;error.doNotRetry=response.doNotRetry===true;throw error;}
  const fiscalDocumentNumber=cleanText(response.fiscalDocumentNumber||response.documentNumber,80),fiscalSerial=cleanText(response.fiscalSerial||response.serialNumber,100);
  if(!fiscalDocumentNumber||!fiscalSerial)throw new Error('El adaptador no confirmó número de documento fiscal y serial de máquina. No se considera emitida.');
  return{ok:true,fiscalDocumentNumber,fiscalSerial,authorization:cleanText(response.authorization,200),raw:response};
}

let pnpSequence = 0x20;
const PNP_CURRENT_STATUS = Object.freeze({
  0x00: 'Lista para abrir una factura, documento no fiscal o reporte.',
  0x01: 'Hay una factura fiscal abierta; requiere completar o conciliar ese documento.',
  0x02: 'Hay un documento no fiscal abierto; requiere cerrarlo.',
  0x03: 'El modo SLIP está activo.',
  0x04: 'La jornada fiscal requiere un Reporte Z antes de emitir otra factura.',
  0x05: 'La factura fiscal ya inició la impresión de líneas descriptivas.',
  0x08: 'El equipo está bloqueado por una incidencia durante un Reporte Z; requiere revisión del equipo.',
  0x10: 'Error crítico de BCC en RAM; requiere servicio técnico.',
  0x11: 'Error crítico de BCC en ROM; requiere servicio técnico.',
  0x12: 'Error crítico de fecha en RAM; requiere servicio técnico.',
  0x13: 'Error crítico de datos de Reporte Z; requiere servicio técnico.',
  0x14: 'Límite de memoria fiscal alcanzado; requiere servicio técnico.'
});

function interpretPnpStatus(fields) {
  if (!Array.isArray(fields) || fields.length < 12) throw new Error('La respuesta de estado PNP está incompleta.');
  const printerStatus = String(fields[0] || '');
  const fiscalStatus = String(fields[1] || '');
  if (!/^[0-9A-Fa-f]{4}$/.test(printerStatus) || !/^[0-9A-Fa-f]{4}$/.test(fiscalStatus)) {
    throw new Error('La impresora devolvió estados no válidos.');
  }
  const currentStatusText = String(fields[3] || '').trim();
  if (!/^[0-9A-Fa-f]{1,2}$/.test(currentStatusText)) throw new Error('El código de estado actual PNP no es válido.');
  const currentStatusCode = Number.parseInt(currentStatusText, 16);
  const printerFlags = Number.parseInt(printerStatus, 16);
  const fiscalFlags = Number.parseInt(fiscalStatus, 16);
  const statusDescription = PNP_CURRENT_STATUS[currentStatusCode] || ('Estado PNP no documentado: 0x' + currentStatusCode.toString(16).toUpperCase().padStart(2, '0'));
  const printerFaults = printerFlags & 0x400c; // bits 2 (falla), 3 (fuera de línea), 14 (sin papel)
  const fiscalFaults = fiscalFlags & 0x08ff; // bits 0–7 y 11: errores/condiciones que impiden facturar
  const fiscalMemoryNearFull = (fiscalFlags & 0x0100) !== 0; // bit 8: advertencia de memoria casi llena
  const ready = currentStatusCode === 0 && printerFaults === 0 && fiscalFaults === 0;
  const warnings = [];
  if (fiscalMemoryNearFull) warnings.push('La memoria fiscal está próxima a llenarse.');
  if (printerFaults & 0x0004) warnings.push('La impresora informa falla.');
  if (printerFaults & 0x0008) warnings.push('La impresora está fuera de línea.');
  if (printerFaults & 0x4000) warnings.push('La impresora no tiene papel.');
  if (fiscalFaults) warnings.push('El estado fiscal contiene indicadores de error (0x' + fiscalStatus + ').');
  return { printerStatus, fiscalStatus, currentStatusCode, statusDescription, printerFlags, fiscalFlags, printerFaults, fiscalFaults, fiscalMemoryNearFull, ready, warnings };
}

async function exchangePnpFrame(profile, frame, options = {}) {
  const p = normalizeProfile(profile);
  if (p.provider !== 'pnp') throw new Error('El transporte serial PNP solo aplica al ecosistema PNP.');
  if (!p.port) throw new Error('Seleccione el puerto COM de la impresora PNP.');
  if ((options.platform || process.platform) !== 'win32') throw new Error('La comunicación serial PNP directa requiere Windows.');
  const bytes = Buffer.isBuffer(frame) ? frame : Buffer.from(frame || []);
  if (bytes.length < 8 || bytes[0] !== PnpProtocol.STX) throw new Error('La trama PNP que se va a transmitir no es válida.');
  const hex = bytes.toString('hex');
  const parityName = p.parity[0].toUpperCase() + p.parity.slice(1);
  const stopName = p.stopBits === 1 ? 'One' : 'Two';
  const timeoutMs = Math.min(60000, Math.max(1000, Number(options.timeoutMs) || p.timeoutMs));
  const script = "$ErrorActionPreference='Stop'; " +
    "$p=[System.IO.Ports.SerialPort]::new('" + p.port + "'," + p.baudRate + ",[System.IO.Ports.Parity]::" + parityName + "," + p.dataBits + ",[System.IO.Ports.StopBits]::" + stopName + "); " +
    "try { $p.ReadTimeout=250; $p.WriteTimeout=" + timeoutMs + "; $p.Open(); $p.DiscardInBuffer(); " +
    "$hex='" + hex + "'; $bytes=New-Object byte[] ($hex.Length/2); for($i=0;$i -lt $bytes.Length;$i++){ $bytes[$i]=[Convert]::ToByte($hex.Substring($i*2,2),16) }; " +
    "$p.Write($bytes,0,$bytes.Length); $stream=New-Object System.IO.MemoryStream; $deadline=[DateTime]::UtcNow.AddMilliseconds(" + timeoutMs + "); $etxEnd=-1; " +
    "while([DateTime]::UtcNow -lt $deadline){ try{$v=$p.ReadByte()}catch [System.TimeoutException]{continue}; " +
    "if($v -eq 18){$deadline=$deadline.AddMilliseconds(800);continue}; " +
    "if($v -eq 2 -and $stream.Length -gt 0){$stream.SetLength(0);$etxEnd=-1}; " +
    "$stream.WriteByte([byte]$v); if($v -eq 3 -and $etxEnd -lt 0){$etxEnd=$stream.Length}; " +
    "if($etxEnd -ge 0 -and $stream.Length -ge ($etxEnd+4)){break} }; " +
    "if($etxEnd -lt 0 -or $stream.Length -lt ($etxEnd+4)){throw 'La impresora no devolvió una trama PNP completa.'}; " +
    "[Console]::WriteLine([Convert]::ToBase64String($stream.ToArray())) } finally { if($p -and $p.IsOpen){$p.Close()}; if($p){$p.Dispose()} }";
  if (typeof options.serialExchange === 'function') {
    try { return Buffer.from(await options.serialExchange(p, bytes, { timeoutMs })); }
    catch (error) { throw new Error('Error de transporte serial PNP en ' + p.port + ': ' + (error.message || String(error)) + '. No se reenvió el comando.'); }
  }
  const exec = options.execFileAsync || execFileAsync;
  try {
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const { stdout } = await exec('powershell.exe', ['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-EncodedCommand',encoded], {
      windowsHide:true, timeout:timeoutMs+4000, maxBuffer:65536
    });
    const output = String(stdout || '').trim().split(/\r?\n/).filter(Boolean).pop();
    if (!output) throw new Error('Windows no devolvió una respuesta de la impresora.');
    return Buffer.from(output,'base64');
  } catch (error) {
    throw new Error('Error de transporte serial PNP en ' + p.port + ': ' + (error.message || String(error)) + '. No se reenvió el comando.');
  }
}

async function testPnpFiscalStatus(profile, options = {}) {
  const p = normalizeProfile(profile);
  if (p.provider !== 'pnp') throw new Error('La consulta de estado PNP solo aplica al ecosistema PNP.');
  if (!p.port) throw new Error('Seleccione el puerto COM de la impresora PNP.');
  const previousSequence = pnpSequence;
  pnpSequence = crypto.randomInt(0x20, 0x80);
  if (pnpSequence === previousSequence) pnpSequence = pnpSequence >= 0x7f ? 0x20 : pnpSequence + 1;
  const sequence = pnpSequence;
  const request = PnpProtocol.createStatusQuery(sequence);
  try {
    const raw = await exchangePnpFrame(p, request, options);
    const response = PnpProtocol.decodeFrame(raw);
    PnpProtocol.validateResponse(response, { sequence, command:0x38 });
    const interpreted = interpretPnpStatus(response.fields);
    return {
      ok:true, provider:'pnp', model:p.model, port:p.port, sequence,
      ...interpreted,
      lastSequence:response.fields[2], currentStatus:response.fields[3],
      lastCommand:response.fields[4], fiscalDate:response.fields[5],
      fiscalTime:response.fields[6], invoicesSinceZ:response.fields[7],
      currentInvoice:response.fields[9], lastZ:response.fields[11],
      message: interpreted.ready
        ? 'La impresora PNP respondió y su estado permite iniciar una factura. La consulta fue de solo lectura; no se emitió factura ni reporte.'
        : 'La comunicación PNP funciona, pero el equipo no está listo para iniciar una factura: ' + interpreted.statusDescription + (interpreted.warnings.length ? ' ' + interpreted.warnings.join(' ') : '') + ' No se emitió factura ni reporte.'
    };
  } catch (error) {
    throw new Error('No se pudo consultar el estado fiscal PNP: ' + (error.message || String(error)));
  }
}

async function getPnpFiscalIdentity(profile,options={}) {
  const p=normalizeProfile(profile);
  if(p.provider!=='pnp')throw new Error('La consulta de serial fiscal solo aplica a PNP.');
  const sequence=crypto.randomInt(0x20,0x80);
  const frame=PnpProtocol.createFiscalSerialQuery(sequence);
  const raw=await exchangePnpFrame(p,frame,options);
  const response=PnpProtocol.decodeFrame(raw);
  PnpProtocol.validateResponse(response,{sequence});
  return PnpSerialTransport.parseFiscalSerial(response);
}

async function testBridge(profile,options={}) {
  const p=normalizeProfile(profile);
  if(p.provider==='pnp') {
    const status=await testPnpFiscalStatus(p,options);
    if(!status.ready)throw new Error('La impresora PNP no está lista: '+status.statusDescription);
    const identity=await getPnpFiscalIdentity(p,options);
    return {ok:true,protocol:'pnp-native-v5.4',deviceConnected:true,fiscalReady:true,canEmitFiscalDocuments:true,serial:identity.machineSerial,rif:identity.taxpayerRif,message:'Comunicación serial PNP y serial fiscal verificados.'};
  }
  return runBridge(p,'status',{requestId:crypto.randomUUID()},options);
}

async function checkFiscalReadiness(profile,options={}){
 try {
  const p=normalizeProfile(profile);
  if(!p.enabled)return{ready:false,message:'La impresora fiscal no está habilitada para esta caja.'};
  if(p.provider==='pnp') {
    const probe=options.pnpStatusProbe||testPnpFiscalStatus;
    const physical=await probe(p,options);
    if(!physical||physical.ready!==true)return{ready:false,message:physical&&physical.message?physical.message:'La impresora PNP no confirmó estado fiscal listo.'};
    const identityProbe=options.pnpIdentityProbe||getPnpFiscalIdentity;
    const identity=await identityProbe(p,options);
    if(!identity||!identity.machineSerial)return{ready:false,message:'La impresora PNP no confirmó su serial fiscal.'};
    return{ready:true,provider:p.provider,model:p.model,port:p.port,serial:identity.machineSerial,deviceConnected:true,fiscalReady:true,canEmitFiscalDocuments:true,message:'Impresora PNP conectada por protocolo nativo v5.4, lista y con serial fiscal confirmado.'};
  }
  if(p.provider==='hka') {
    const hkaProbe=options.hkaStatusProbe||HkaFiscalDriver.queryStatus;
    const diagnostic=await hkaProbe(p,options);
    if(!diagnostic||diagnostic.deviceConnected!==true||diagnostic.responseReceived!==true) {
      return {ready:false,provider:'hka',model:p.model,port:p.port,deviceConnected:false,fiscalReady:false,canEmitFiscalDocuments:false,diagnosticOnly:true,message:diagnostic&&diagnostic.message?diagnostic.message:'HKA no confirmó respuesta al diagnóstico serial.'};
    }
    return {
      ready:false,provider:'hka',model:p.model,port:p.port,
      deviceConnected:true,fiscalReady:diagnostic.ready===true,
      canEmitFiscalDocuments:false,diagnosticOnly:true,
      modelSupported:diagnostic.modelSupported===true,
      firmwareVersion:diagnostic.firmwareVersion||'',
      modelProfileReason:diagnostic.modelProfileReason||'Perfil HKA pendiente de validación.',
      message:'Comunicación HKA confirmada. El equipo está identificado para diagnóstico, pero la emisión fiscal permanece deshabilitada hasta aprobar el perfil exacto de modelo y firmware, incluidos pagos y conciliación S2.'
    };
  }
  const sdk=getSdkStatus(p);
  if(!sdk.configured)return{ready:false,message:'Falta configuración básica para probar la impresora fiscal: seleccione el puerto, el puente y los archivos SDK requeridos. '+sdk.note};
  // La arquitectura PE es un diagnóstico preventivo, no una barrera de emisión.
  // La prueba real del puente decide si el hardware responde y puede emitir.
  const bridgeProbe=options.bridgeProbe||((normalized)=>runBridge(normalized,'status',{requestId:crypto.randomUUID()},options));
  const bridge=await bridgeProbe(p,options);
  if(!bridge||bridge.deviceConnected!==true||bridge.fiscalReady!==true||bridge.canEmitFiscalDocuments!==true)return{ready:false,message:'El puente fiscal no confirmó dispositivo conectado, estado fiscal listo y capacidad real de emitir documentos fiscales.'};
  if(p.provider==='hka')return{ready:false,provider:p.provider,model:p.model,port:p.port,deviceConnected:true,fiscalReady:true,canEmitFiscalDocuments:false,message:'HKA responde al diagnóstico, pero SIFER360 mantiene bloqueada la emisión fiscal hasta completar el cierre/pagos por modelo y validar la conciliación S2. La conexión no equivale a disponibilidad de emisión.'};
  return{ready:true,provider:p.provider,model:p.model,port:p.port,architectureVerified:sdk.architectureVerified,architectureIssues:sdk.architectureIssues,message:sdk.architectureVerified?'Impresora fiscal conectada, operativa y habilitada para emitir documentos fiscales.':'La comunicación real confirmó la impresora y la capacidad de emisión. Advertencia de arquitectura: '+(sdk.architectureIssues||[]).join(' ')};
 } catch(error) {
  return{ready:false,message:'No se pudo validar la impresora fiscal: '+(error&&error.message?error.message:String(error))};
 }
}
module.exports={PROVIDERS,USB_SERIAL_DRIVERS,normalizeProfile,getSdkStatus,listSerialPorts,testSerialPort,exchangePnpFrame,testPnpFiscalStatus,getPnpFiscalIdentity,testBridge,interpretPnpStatus,runBridge,emitInvoice,checkFiscalReadiness,mapInvoiceToPnp};
