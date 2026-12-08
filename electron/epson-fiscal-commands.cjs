'use strict';
const ALLOWED_TAX=Object.freeze({exempt:1,standard:5,reduced:4});
function clean(value,max=120){return String(value==null?'':value).replace(/[\r\n\0]/g,' ').trim().slice(0,max);}
function amount(value,label,max=9999999.99){const n=Number(value);if(!Number.isFinite(n)||n<0||n>max)throw new Error(label+' Epson inválido.');return n.toFixed(2);}
function buildInvoiceCalls(profile,invoice){
 if(!profile||profile.provider!=='epson')throw new Error('El plan Epson solo aplica a Epson fiscal.');
 if(!invoice||!Array.isArray(invoice.lines)||invoice.lines.length===0)throw new Error('Factura Epson sin líneas.');
 const model=clean(profile.model,100);
 if(!/TM-U220AFII|TM-T900FA/i.test(model))throw new Error('Modelo Epson no homologado por este plan (TM-U220AFII Hera/Demeter o TM-T900FA Ceres).');
 const customer=invoice.customer||{},customerDoc=clean(customer.rif||customer.document,40);
 const type=Number(customer.epsonDocumentType),responsibility=Number(customer.epsonResponsibilityId);
 if(!Number.isInteger(type)||type<0||type>7)throw new Error('Debe configurar epsonDocumentType según la documentación oficial del país/modelo; no se infiere el tipo de documento venezolano.');
 if(!Number.isInteger(responsibility)||![0,1,3,4,5,6,7,8,9,10,11].includes(responsibility))throw new Error('Debe configurar epsonResponsibilityId con un código oficial Epson válido; 2 no está definido y no se infiere la categoría tributaria venezolana.');
 const calls=[{method:'Conectar',args:[]},{method:'CargarDatosCliente',args:[clean(customer.name||'Consumidor final',80),'','','','',type,customerDoc,responsibility]},{method:'AbrirComprobante',args:[1]}];
 for(const [i,line] of invoice.lines.entries()){
  const description=clean(line.description||line.desc||line.code||('Item '+(i+1)),40);
  const qty=Number(line.quantity),price=Number(line.unitPriceVes);
  if(!description||!Number.isFinite(qty)||qty<=0||qty>99999.9999||!Number.isFinite(price)||price<0||price>9999999.9999)throw new Error('Renglón '+(i+1)+' no válido para Epson.');
  const taxRate=Number(line.taxRate||0);let taxId;
  if(line.epsonTaxId===undefined)throw new Error('Debe asignarse epsonTaxId desde la tabla fiscal oficial del modelo; no se infiere desde porcentajes de Venezuela.');
  taxId=Number(line.epsonTaxId);
  if(![0,1,4,5].includes(taxId))throw new Error('Código de tasa Epson fuera de especificación.');
  calls.push({method:'ImprimirItem',args:[200,description,qty.toFixed(4),price.toFixed(4),taxId,0,'',1,clean(line.code||String(i+1),40),'',Number(line.epsonUnitCode||7)]});
 }
 const payments=Array.isArray(invoice.payments)?invoice.payments:[];
 if(!payments.length)throw new Error('Factura Epson sin pagos.');
 const total=Number(invoice.totals&&invoice.totals.totalVes);
 if(!Number.isFinite(total)||Math.abs(payments.reduce((s,p)=>s+Number(p.amount||0),0)-total)>0.02)throw new Error('Pagos Epson no concilian con el total fiscal.');
 for(const p of payments){
  const code=Number(p.epsonPaymentCode);
  if(!Number.isInteger(code)||code<=0)throw new Error('Cada forma de pago requiere código fiscal Epson específico del modelo.');
  const paid=Number(p.amount);if(!Number.isFinite(paid)||paid<0)throw new Error('Monto de pago Epson inválido.');
  calls.push({method:'CargarPago',args:[200,code,0,amount(paid,'Pago'),'',clean(p.label||p.id,80),'','']});
 }
 calls.push({method:'CerrarComprobante',args:[]},{method:'ConsultarNumeroComprobanteActual',args:[80]},{method:'ObtenerEstadoFiscal',args:[]},{method:'ObtenerEstadoImpresora',args:[]},{method:'Desconectar',args:[]});
 return{sdk:'EpsonFiscalInterface.dll',sdkVersion:'01.09.00 API documented',model,calls,requireReturnCode:0,stopOnFirstNonSuccess:true,verifyFiscalNumber:true,verifyMachineSerial:false,doNotRetryOnUnknownOutcome:true,hardwareValidationRequired:true,unsupportedInVenezuelaUntilModelTaxAndRifMappingVerified:true};
}
module.exports={buildInvoiceCalls,ALLOWED_TAX};
