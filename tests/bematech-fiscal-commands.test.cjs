'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Bematech=require('../electron/bematech-fiscal-commands.cjs');
const manager=require('../electron/fiscal-printer-manager.cjs');
const profile={provider:'bematech',model:'MP-4200 TH FI',port:'COM4',bematechPaymentLabel:'Dinheiro'};
const invoice={idempotencyKey:'SIFER-BEMA-01',customer:{rif:'J-12345678-9'},lines:[{code:'A-01',description:'Articulo fiscal',quantity:2,unitPriceVes:12.5,taxRate:16,bematechTaxCode:'T1600'}],totals:{taxableBaseVes:25,totalVes:29},payments:[{id:'cash',amount:29}]};
test('construye plan de factura Bematech con funciones documentadas y formato fiscal DLL',()=>{
 const plan=Bematech.buildInvoiceCalls(profile,invoice);
 assert.equal(plan.sdk,'BemaFI32.dll');assert.equal(plan.requireReturnCode,1);
 assert.deepEqual(plan.calls.map(x=>x.method),['Bematech_FI_AbreCupom','Bematech_FI_VendeItem','Bematech_FI_FechaCupomResumido']);
 const args=plan.calls[1].args;
 assert.equal(args[2],'T1600');assert.equal(args[3],'I');assert.equal(args[4],'2');assert.equal(args[6],'12,50');
 assert.equal(args[1].length<=29,true);assert.equal(args[8],'0000');
 assert.equal(plan.verifyFiscalNumber,true);assert.equal(plan.doNotRetryOnUnknownOutcome,true);
});
test('serializa cantidad fraccionaria y descuento sin truncar ni ignorar',()=>{
 const inv=structuredClone(invoice);inv.lines[0].quantity=1.25;inv.lines[0].discountPercent=10;
 const args=Bematech.buildInvoiceCalls(profile,inv).calls[1].args;
 assert.equal(args[3],'F');assert.equal(args[4],'1,250');assert.equal(args[7],'%');assert.equal(args[8],'10,0');
});
test('rechaza descripción superior al campo fiscal de 29 caracteres',()=>{
 const inv=structuredClone(invoice);inv.lines[0].description='Descripción demasiado extensa para campo fiscal Bematech';
 assert.equal(Bematech.buildInvoiceCalls(profile,inv).calls[1].args[1].length,29);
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
 await assert.rejects(()=>manager.emitInvoice({...profile,enabled:true},invoice),/Puente fiscal local no encontrado/);
});

test('limpia controles de texto sin borrar ceros de código fiscal',()=>{
 const inv=structuredClone(invoice);inv.lines[0].description='Item\\nFiscal';inv.lines[0].bematechTaxCode='T1600';
 const args=Bematech.buildInvoiceCalls(profile,inv).calls[1].args;
 assert.equal(args[1],'Item Fiscal');assert.equal(args[2],'T1600');
});
