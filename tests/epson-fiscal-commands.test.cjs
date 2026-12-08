'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Epson=require('../electron/epson-fiscal-commands.cjs');
const profile={provider:'epson',model:'TM-T900FA'};
const invoice={customer:{name:'Cliente',epsonDocumentType:0,epsonResponsibilityId:5},lines:[{code:'ABC',description:'Producto',quantity:2,unitPriceVes:10,taxRate:0.16,epsonTaxId:5}],payments:[{id:'cash',label:'Efectivo',amount:20,epsonPaymentCode:8}],totals:{totalVes:20}};
test('Epson API plan uses only documented calls and explicit fiscal tax/payment mappings',()=>{
 const plan=Epson.buildInvoiceCalls(profile,invoice);
 assert.equal(plan.sdk,'EpsonFiscalInterface.dll');
 assert.equal(plan.calls[0].method,'Conectar');
 assert.equal(plan.calls[1].method,'CargarDatosCliente');
 assert.deepEqual(plan.calls[1].args,['Cliente','','','','',0,'',5]);
 assert.equal(plan.calls[2].method,'AbrirComprobante');
 assert.equal(plan.calls[3].method,'ImprimirItem');
 assert.equal(plan.calls[4].method,'CargarPago');
 assert.equal(plan.calls[5].method,'CerrarComprobante');
 assert.equal(plan.calls[6].method,'ConsultarNumeroComprobanteActual');
 assert.equal(plan.calls[7].method,'ObtenerEstadoFiscal');
 assert.equal(plan.calls[8].method,'ObtenerEstadoImpresora');
 assert.equal(plan.calls[9].method,'Desconectar');
 assert.equal(plan.hardwareValidationRequired,true);
 assert.equal(plan.unsupportedInVenezuelaUntilModelTaxAndRifMappingVerified,true);
});
test('Epson refuses inferred Venezuelan tax mapping and unknown payment code',()=>{
 const badTax={...invoice,lines:[{...invoice.lines[0],epsonTaxId:undefined}]};
 assert.throws(()=>Epson.buildInvoiceCalls(profile,badTax),/epsonTaxId/);
 const badDoc={...invoice,customer:{name:'Cliente'}};
 assert.throws(()=>Epson.buildInvoiceCalls(profile,badDoc),/epsonDocumentType/);
 const badPay={...invoice,payments:[{...invoice.payments[0],epsonPaymentCode:undefined}]};
 assert.throws(()=>Epson.buildInvoiceCalls(profile,badPay),/código fiscal Epson/);
 const badResponsibility={...invoice,customer:{name:'Cliente',epsonDocumentType:0,epsonResponsibilityId:2}};
 assert.throws(()=>Epson.buildInvoiceCalls(profile,badResponsibility),/código oficial Epson válido/);
});
test('Epson rejects totals mismatch and unapproved models',()=>{
 assert.throws(()=>Epson.buildInvoiceCalls(profile,{...invoice,totals:{totalVes:30}}),/no concilian/);
 assert.throws(()=>Epson.buildInvoiceCalls({...profile,model:'TM-T88'},invoice),/Modelo Epson no homologado/);
});
