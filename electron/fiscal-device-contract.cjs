'use strict';
const VERSION='sifer-fiscal-device/v1';
const DOCUMENT_TYPES=new Set(['none','invoice','credit_note','report_x','report_z','unknown']);
function normalizeStatus(raw={},context={}){
 const bool=(v)=>v===true;
 const open=DOCUMENT_TYPES.has(raw.openDocumentType)?raw.openDocumentType:'unknown';
 const ready=bool(raw.deviceConnected)&&bool(raw.fiscalReady)&&!bool(raw.paperOut)&&!bool(raw.coverOpen)&&!bool(raw.fiscalMemoryFull)&&open==='none';
 return {protocol:VERSION,ok:bool(raw.ok),requestId:String(context.requestId||raw.requestId||''),timestamp:new Date().toISOString(),
 driver:{id:String(context.driverId||raw.driverId||''),version:String(context.driverVersion||raw.driverVersion||''),architecture:String(context.architecture||raw.architecture||'unknown'),loaded:bool(raw.driverLoaded),sdkVerified:bool(raw.sdkVerified)},
 connection:{type:String(context.connectionType||raw.connectionType||'unknown'),port:String(context.port||raw.port||''),baudRate:Number(context.baudRate||raw.baudRate||0)||null,connected:bool(raw.deviceConnected),responseReceived:bool(raw.responseReceived),latencyMs:Number(raw.latencyMs)||null},
 device:{brand:String(raw.brand||''),model:String(raw.model||''),fiscalSerial:String(raw.fiscalSerial||''),rif:String(raw.rif||''),businessName:String(raw.businessName||''),registrationNumber:String(raw.registrationNumber||''),firmwareVersion:String(raw.firmwareVersion||'')},
 status:{readyToPrint:ready,paperOut:bool(raw.paperOut),paperNearEnd:bool(raw.paperNearEnd),coverOpen:bool(raw.coverOpen),fiscalMemoryFull:bool(raw.fiscalMemoryFull),fiscalMemoryNearFull:bool(raw.fiscalMemoryNearFull),workMemoryFull:bool(raw.workMemoryFull),openDocumentType:open,lastInvoiceNumber:String(raw.lastInvoiceNumber||''),lastCreditNoteNumber:String(raw.lastCreditNoteNumber||''),error:raw.statusError||null},
 lastZReport:raw.lastZReport&&typeof raw.lastZReport==='object'?raw.lastZReport:null,
 capabilities:{invoice:bool(raw.capabilities&&raw.capabilities.invoice)&&ready,creditNote:bool(raw.capabilities&&raw.capabilities.creditNote)&&ready,reportX:bool(raw.capabilities&&raw.capabilities.reportX),reportZ:bool(raw.capabilities&&raw.capabilities.reportZ),cancelOpenReceipt:bool(raw.capabilities&&raw.capabilities.cancelOpenReceipt),readLastZReport:bool(raw.capabilities&&raw.capabilities.readLastZReport)},
 error:raw.error?{code:String(raw.error.code||'DEVICE_ERROR'),message:String(raw.error.message||raw.error),recoverable:bool(raw.error.recoverable),action:String(raw.error.action||'CHECK_DEVICE')}:null};
}
function validatePayload(payload){
 if(!payload||!['invoice','credit_note'].includes(payload.documentType))throw new Error('Tipo de documento fiscal inválido.');
 if(!payload.requestId||!payload.posSaleId)throw new Error('requestId y posSaleId son obligatorios para idempotencia.');
 if(!Array.isArray(payload.items)||!payload.items.length)throw new Error('El documento debe incluir artículos.');
 for(const item of payload.items){if(!Number.isFinite(Number(item.quantity))||Number(item.quantity)<=0||!Number.isFinite(Number(item.unitPrice))||Number(item.unitPrice)<0)throw new Error('Cantidad o precio inválido.');if(!['general','reduced','additional','exempt'].includes(item.taxCategory))throw new Error('Categoría fiscal no reconocida: '+item.taxCategory);}
 if(payload.documentType==='credit_note'&&(!payload.referenceDocument||!payload.referenceDocument.invoiceNumber))throw new Error('La nota de crédito debe identificar la factura original.');
 return payload;
}
module.exports={VERSION,normalizeStatus,validatePayload};