'use strict';

function clean(value,max=120){return String(value==null?'':value).replaceAll(String.fromCharCode(13),' ').replaceAll(String.fromCharCode(10),' ').replaceAll(String.fromCharCode(0),' ').trim().slice(0,max);}
function money(value,label){const n=Number(value);if(!Number.isFinite(n)||n<0||n>999999.99)throw new Error(label+' inválido.');return n.toFixed(2).replace('.',',');}
function quantity(value,type){const n=Number(value);if(!Number.isFinite(n)||n<=0||n>999999)throw new Error('Cantidad Bematech inválida.');return type==='I'?String(n):n.toFixed(3).replace('.',',');}
function buildInvoiceCalls(profile,invoice){
 if(!profile||profile.provider!=='bematech')throw new Error('El plan Bematech solo aplica a ese fabricante.');
 if(!invoice||!Array.isArray(invoice.lines)||invoice.lines.length===0)throw new Error('Factura sin líneas.');
 const customer=clean(invoice.customer&&(invoice.customer.rif||invoice.customer.document),29);
 const calls=[{method:'Bematech_FI_AbreCupom',args:[customer]}];
 for(const [index,line] of invoice.lines.entries()){
  const code=clean(line.code||String(index+1),13),description=clean(line.description||line.desc||code,29);
  if(!description)throw new Error('Descripción fiscal vacía en renglón '+(index+1)+'.');
  const taxCode=clean(line.bematechTaxCode,8);
  if(!taxCode)throw new Error('Debe configurar el código de alícuota fiscal Bematech programado en el equipo para cada artículo.');
  const qtyNumber=Number(line.quantity),qtyType=Number.isInteger(qtyNumber)?'I':'F',qty=quantity(qtyNumber,qtyType),price=money(line.unitPriceVes,'Precio unitario');
  const discount=Number(line.discountPercent||0);
  if(!Number.isFinite(discount)||discount<0||discount>99.9)throw new Error('Descuento porcentual inválido (máximo 99,9).');
  const discountValue=discount.toFixed(1).replace('.',',');
  if(discount&&discountValue.length>4)throw new Error('El descuento porcentual excede el formato admitido por BemaFI32.');
  calls.push({method:'Bematech_FI_VendeItem',args:[code,description,taxCode,qtyType,qty,2,price,discount?'%':'$',discount?discountValue:'0000']});
 }
 const payments=Array.isArray(invoice.payments)?invoice.payments:[];
 if(payments.length!==1)throw new Error('Bematech_FI_FechaCupomResumido requiere una única forma de pago; pagos múltiples necesitan el cierre completo del modelo.');
 const paymentLabel=clean(profile.bematechPaymentLabel||payments[0].bematechFiscalLabel||payments[0].fiscalLabel||payments[0].label||payments[0].id,16);
 if(!paymentLabel)throw new Error('Falta la descripción fiscal de forma de pago Bematech (máximo 16 caracteres).');
 const total=Number(invoice.totals&&invoice.totals.totalVes),paid=Number(payments[0].amount);
 if(!Number.isFinite(total)||!Number.isFinite(paid)||Math.abs(total-paid)>0.02)throw new Error('El pago único no concilia con el total de la factura.');
 calls.push({method:'Bematech_FI_FechaCupomResumido',args:[paymentLabel,clean(profile.bematechFooter||'Gracias por su compra',320)]});
 return{sdk:'BemaFI32.dll',sdkFunctionsVersion:'BemaFI32 documented ECF API',model:clean(profile.model,80),calls,requireReturnCode:1,stopOnFirstNonSuccess:true,verifyFiscalNumber:true,verifyMachineSerial:true,doNotRetryOnUnknownOutcome:true};
}
module.exports={buildInvoiceCalls};
