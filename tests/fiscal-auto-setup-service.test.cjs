'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const crypto=require('node:crypto');
const Setup=require('../electron/fiscal-auto-setup-service.cjs');
test('catalog returns vendor SDKs as unverified and PNP native adapter separately',()=>{
 const c=Setup.catalog();assert.ok(c.drivers.length>=5);assert.equal(c.drivers.find(x=>x.id==='hka-ve').verifiedPackage,false);assert.equal(c.drivers.find(x=>x.id==='pnp-native').bridgeRequired,false);
});
test('unknown catalog driver is rejected',()=>assert.throws(()=>Setup.getDriver('inventado'),/no catalogado/));
test('invoice payload validates required POS idempotency and known tax categories',()=>{
 const payload={documentType:'invoice',requestId:'req-1',posSaleId:'sale-1',items:[{quantity:1,unitPrice:10,taxCategory:'general'}]};assert.equal(Setup.validateFiscalPayload(payload),payload);
 assert.throws(()=>Setup.validateFiscalPayload({...payload,posSaleId:''}),/requestId y posSaleId/);
 assert.throws(()=>Setup.validateFiscalPayload({...payload,items:[{quantity:1,unitPrice:10,taxCategory:'misterio'}]}),/Categoría fiscal/);
});
test('credit note must reference original invoice',()=>{
 const payload={documentType:'credit_note',requestId:'req-2',posSaleId:'sale-2',items:[{quantity:1,unitPrice:10,taxCategory:'general'}]};
 assert.throws(()=>Setup.validateFiscalPayload(payload),/factura original/);
 assert.equal(Setup.validateFiscalPayload({...payload,referenceDocument:{invoiceNumber:'0001'}}).documentType,'credit_note');
});
test('status contract does not report ready with open receipt or paper out',()=>{
 const raw={ok:true,deviceConnected:true,fiscalReady:true,driverLoaded:true,sdkVerified:true,openDocumentType:'invoice',paperOut:false,capabilities:{invoice:true}};
 assert.equal(Setup.normalizeDeviceStatus(raw).status.readyToPrint,false);
 assert.equal(Setup.normalizeDeviceStatus({...raw,openDocumentType:'none',paperOut:true}).status.readyToPrint,false);
 assert.equal(Setup.normalizeDeviceStatus({...raw,openDocumentType:'none',paperOut:false}).status.readyToPrint,true);
});
test('package integrity checks both exact size and SHA-256',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fiscal-manifest-'));try{const file=path.join(dir,'driver.zip');fs.writeFileSync(file,'authorized test fixture');const size=fs.statSync(file).size;const sha=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');assert.equal(Setup.verifyPackage(file,{sizeBytes:size,sha256:sha}).sha256,sha);assert.throws(()=>Setup.verifyPackage(file,{sizeBytes:size+1,sha256:sha}),/Tamaño/);assert.throws(()=>Setup.verifyPackage(file,{sizeBytes:size,sha256:'0'.repeat(64)}),/SHA-256/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
