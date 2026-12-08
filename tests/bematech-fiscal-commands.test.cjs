'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Bematech=require('../electron/bematech-fiscal-commands.cjs');
const manager=require('../electron/fiscal-printer-manager.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const profile={provider:'bematech',model:'MP-4200 TH FI',port:'COM4',bematechPaymentLabel:'Dinheiro'};
const invoice={idempotencyKey:'SIFER-BEMA-01',customer:{rif:'J-12345678-9'},lines:[{code:'A-01',description:'Articulo fiscal',quantity:2,unitPriceVes:12.5,taxRate:16,bematechTaxCode:'T1600'}],totals:{taxableBaseVes:25,totalVes:29},payments:[{id:'cash',amount:29}]};
test('construye plan de factura Bematech con funciones documentadas y no inventa código de alícuota',()=>{
 const plan=Bematech.buildInvoiceCalls(profile,invoice);
 assert.equal(plan.sdk,'BemaFI32.dll');assert.equal(plan.requireReturnCode,1);
 assert.deepEqual(plan.calls.map(x=>x.method),['Bematech_FI_AbreCupom','Bematech_FI_VendeItem','Bematech_FI_FechaCupomResumido']);
 assert.equal(plan.calls[1].args[2],'T1600');assert.equal(plan.calls[1].args[3],'I');assert.equal(plan.calls[1].args[4],'2,000');assert.equal(plan.calls[1].args[6],'12,50');
 assert.equal(plan.verifyFiscalNumber,true);assert.equal(plan.doNotRetryOnUnknownOutcome,true);
});
test('exige código de alícuota del equipo y no asume la equivalencia de impuestos POS',()=>{
 const bad=structuredClone(invoice);delete bad.lines[0].bematechTaxCode;
 assert.throws(()=>Bematech.buildInvoiceCalls(profile,bad),/código de alícuota fiscal Bematech/);
});
test('rechaza varios pagos y pagos que no concilian para cierre resumido',()=>{
 const multi=structuredClone(invoice);multi.payments=[{amount:14},{amount:15}];
 assert.throws(()=>Bematech.buildInvoiceCalls(profile,multi),/una única forma de pago/);
 const diff=structuredClone(invoice);diff.payments[0].amount=20;
 assert.throws(()=>Bematech.buildInvoiceCalls(profile,diff),/no concilia/);
});
test('el manager adjunta plan Bematech al puente fiscal local, no marca emisión si falta puente',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sifer-bema-'));
 try{
  const bridge=path.join(dir,'bridge.exe');fs.writeFileSync(bridge,'not-an-executable-fixture');
  await assert.rejects(()=>manager.emitInvoice({...profile,enabled:true,bridgePath:bridge},invoice),/Puente fiscal local/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
