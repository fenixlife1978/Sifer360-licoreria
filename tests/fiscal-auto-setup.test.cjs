const test=require('node:test');const assert=require('node:assert/strict');
const Contract=require('../electron/fiscal-device-contract.cjs');
const Catalog=require('../electron/fiscal-driver-catalog.cjs');
const Bridge=require('../electron/fiscal-bridge-client.cjs');
test('normaliza respuesta real status al contrato común y nunca declara listo si desconectado',()=>{
 const r=Contract.normalizeStatus({ok:true,deviceConnected:true,fiscalReady:true,driverLoaded:true,sdkVerified:true,responseReceived:true,openDocumentType:'none',capabilities:{invoice:true,creditNote:true,reportX:true,reportZ:true}}, {driverId:'hka-ve',port:'COM3',baudRate:9600});
 assert.equal(r.protocol,'sifer-fiscal-device/v1');assert.equal(r.status.readyToPrint,true);assert.equal(r.capabilities.invoice,true);
 const bad=Contract.normalizeStatus({ok:true,fiscalReady:true,openDocumentType:'none'});assert.equal(bad.status.readyToPrint,false);
});
test('valida payload de factura y exige factura original para nota de crédito',()=>{
 assert.throws(()=>Contract.validatePayload({documentType:'invoice',items:[]}));
 assert.throws(()=>Contract.validatePayload({requestId:'r',posSaleId:'s',documentType:'credit_note',items:[{quantity:1,unitPrice:2,taxCategory:'general'}]}),/factura original/);
 assert.equal(Contract.validatePayload({requestId:'r',posSaleId:'s',documentType:'invoice',items:[{quantity:1,unitPrice:2,taxCategory:'general'}]}).documentType,'invoice');
});
test('catálogo identifica PNP nativo y no declara SDK de terceros verificados',()=>{
 const c=Catalog.list();assert.ok(c.drivers.some(d=>d.id==='pnp-native'&&d.bridgeRequired===false));assert.ok(c.drivers.filter(d=>d.id!=='pnp-native').every(d=>d.verifiedPackage===false));
});
test('bridge rechaza protocolo y acción desconocidos antes de ejecutar binario',async()=>{
 await assert.rejects(()=>Bridge.invoke('/missing.exe',{protocol:'bad',action:'status'}),/Comando\/contrato del puente inválido/);
});
