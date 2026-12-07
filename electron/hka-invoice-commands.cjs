'use strict';
const HKA_RATE_COMMAND=Object.freeze({0:'d0',8:'d2',16:'d1',31:'d3'});
const HKA_SUPPORTED_GENERAL_MODELS=new Set(['HKA80','HKA112','HKA80PP9','HKA112PP9','PP9','PP9 PLUS','ACLAS PP9 PLUS','SRP-812','SRP-350','HSP7000','KUBE','TD1140','TALLY1125','TALLY1140','P3100DL','DT-230']);
function text(value,max,label){const s=String(value==null?'':value).trim();if(!s||s.length>max||/[\\r\\n\\x00-\\x1f]/.test(s))throw new Error(label+' inválido o contiene caracteres de control.');return s;}
function decimal(value,scale,label){const n=Number(value);if(!Number.isFinite(n)||n<0)throw new Error(label+' debe ser un monto/cantidad no negativo.');return n.toFixed(scale);}
function fixedDigits(value,width,label){const s=String(value);if(!/^\\d+$/.test(s)||s.length>width)throw new Error(label+' supera el formato numérico del protocolo HKA.');return s.padStart(width,'0');}
function buildInvoiceItemCommands(profile,invoice){
 const model=String(profile.model||'').trim().toUpperCase();
 if(!HKA_SUPPORTED_GENERAL_MODELS.has(model))throw new Error('El protocolo de factura general HKA no está habilitado para el modelo '+(profile.model||'desconocido')+'. Confirme compatibilidad en el manual del fabricante.');
 if(!invoice||!Array.isArray(invoice.lines)||!invoice.lines.length)throw new Error('La factura HKA necesita al menos un renglón.');
 const customer=invoice.customer||{},commands=[];
 if(customer.rif)commands.push('iR*'+text(customer.rif,20,'RIF/C.I.'));
 if(customer.name)commands.push('iS*'+text(customer.name,80,'Razón social'));
 for(const line of invoice.lines){
  const rate=Number(line.taxRate||0);const ratePercent=rate<=1?rate*100:rate;
  const command=HKA_RATE_COMMAND[Math.round(ratePercent)];
  if(!command)throw new Error('Alícuota '+ratePercent+'% sin código HKA documentado (exenta, reducida 8%, general 16%, adicional 31%). Emisión bloqueada.');
  const price=decimal(line.unitPriceVes,2,'Precio unitario');
  const quantity=decimal(line.quantity,3,'Cantidad');
  const code=fixedDigits(String(line.code||'0').replace(/[^0-9]/g,''),6,'Código de producto');
  const description=text(line.description||line.desc||line.code||'Producto',40,'Descripción');
  commands.push(command+price.padStart(15,'0')+quantity.padStart(15,'0')+code+description);
 }
 // General command protocol accepts documented payment/close tokens, but payment mapping
 // varies with model and enabled fiscal flags. Do not synthesize the payment command.
 if(!Array.isArray(invoice.payments)||!invoice.payments.length)throw new Error('La factura HKA necesita pagos explícitos para construir el cierre fiscal.');
 throw new Error('Cierre/pagos HKA aún requieren mapear cada medio POS al ID fiscal del modelo y validar la respuesta S2 antes de habilitar emisión. Se bloqueó antes de enviar comandos.');
}
module.exports={HKA_RATE_COMMAND,HKA_SUPPORTED_GENERAL_MODELS,buildInvoiceCommands};
