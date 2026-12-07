'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const HKA=require('../electron/hka-invoice-commands.cjs');
const profile={provider:'hka',model:'HKA80'};
const invoice={customer:{rif:'J-12345678-9',name:'Cliente Prueba'},lines:[
 {code:'123',description:'Producto Exento',quantity:1,unitPriceVes:10,taxRate:0},
 {code:'456',description:'Producto General',quantity:2.5,unitPriceVes:100,taxRate:16},
 {code:'789',description:'Producto Reducido',quantity:1,unitPriceVes:50,taxRate:8},
 {code:'900',description:'Producto Adicional',quantity:1,unitPriceVes:20,taxRate:31}
],payments:[{id:'cash',amount:330}]};
test('HKA invoice builder maps Venezuelan tax rates and customer fields to documented command tokens',()=>{
 const commands=HKA.buildInvoiceItemCommands(profile,invoice);
 assert.equal(commands[0],'iR*J-12345678-9');assert.equal(commands[1],'iS*Cliente Prueba');
 assert.match(commands[2],/^d0/);assert.match(commands[3],/^d1/);assert.match(commands[4],/^d2/);assert.match(commands[5],/^d3/);
 assert.match(commands[3],/0000000000100\.00/);assert.match(commands[3],/0000000000002\.500/);
});
test('HKA builder refuses model not verified for general invoice commands and unknown tax rate',()=>{
 assert.throws(()=>HKA.buildInvoiceItemCommands({...profile,model:'unknown' },invoice),/no está habilitado/);
 assert.throws(()=>HKA.buildInvoiceItemCommands(profile,{...invoice,lines:[{quantity:1,unitPriceVes:5,taxRate:12}]}),/Alícuota 12%/);
});
test('HKA emission command assembly remains blocked until fiscal payment model mapping is proven',()=>{
 assert.throws(()=>HKA.buildInvoiceCommands(profile,invoice),/Cierre\/pagos HKA aún requieren mapear/);
 assert.throws(()=>HKA.buildInvoiceCommands(profile,{...invoice,payments:[]}),/pagos explícitos/);
});
test('HKA item command builder rejects unsafe description and invalid price/quantity',()=>{
 assert.throws(()=>HKA.buildInvoiceItemCommands(profile,{...invoice,lines:[{description:'Producto\nHack',quantity:1,unitPriceVes:1,taxRate:0}]}),/caracteres de control/);
 assert.throws(()=>HKA.buildInvoiceItemCommands(profile,{...invoice,lines:[{description:'Producto',quantity:-1,unitPriceVes:1,taxRate:0}]}),/no negativo/);
});
