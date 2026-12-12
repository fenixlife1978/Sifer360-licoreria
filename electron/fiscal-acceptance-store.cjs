'use strict';
const crypto=require('node:crypto');
const REQUIRED=['provider','brand','model','serial','firmware','sdkVersion','bridgeVersion','profileRevision'];
function normalizeIdentity(input={}){
 const identity={};
 for(const key of REQUIRED)identity[key]=String(input[key]||'').trim().slice(0,300);
 return identity;
}
function identityFingerprint(input){
 const identity=normalizeIdentity(input);
 const missing=REQUIRED.filter(key=>!identity[key]);
 if(missing.length)throw new Error('No se puede identificar de forma inequívoca la impresora fiscal. Faltan: '+missing.join(', ')+'.');
 return crypto.createHash('sha256').update(JSON.stringify(identity)).digest('hex');
}
function createFiscalAcceptanceStore({run,one,all,persistMutation,now=()=>new Date().toISOString()}){
 if([run,one,all,persistMutation].some(fn=>typeof fn!=='function'))throw new Error('Faltan operaciones SQLite para el registro de aceptación fiscal.');
 function save({cashbox,identity,report}){
  const box=String(cashbox||'').trim();if(!box)throw new Error('Debe indicar la caja asociada a la impresora fiscal.');
  if(!report||report.enabled!==true||report.status!=='accepted')throw new Error('SQLite solo puede registrar una aceptación con todos los requisitos aprobados.');
  const required=['identity','dependencies','connection','fiscalStatus','capabilities','physicalTest','profileApproval'];
  const checks=new Map((Array.isArray(report.checks)?report.checks:[]).map(check=>[check.key,check]));
  if(required.some(key=>{const check=checks.get(key);return !check||check.passed!==true||!check.evidence||typeof check.evidence!=='object'||!Object.keys(check.evidence).length;}))throw new Error('El informe no contiene evidencia verificable para cada requisito fiscal obligatorio.');
  const physical=checks.get('physicalTest').evidence;
  if(physical.realHardware!==true||physical.simulated===true||physical.reconciled!==true||!String(physical.fiscalDocumentNumber||'').trim()||String(physical.fiscalSerial||'').trim()!==String(identity.serial||'').trim())throw new Error('La aceptación exige una prueba fiscal real, no simulada, conciliada y vinculada al serial físico.');
  const normalized=normalizeIdentity(identity);
  const fingerprint=identityFingerprint(normalized);
  const reportIdentity=report.identity||{};
  for(const key of ['brand','model','serial','firmware']){
   if(String(reportIdentity[key]||'').trim()!==normalized[key])throw new Error('La identidad del informe no coincide con el dispositivo actual ('+key+').');
  }
  const acceptedAt=String(report.acceptedAt||now());
  const acceptanceId=crypto.randomUUID();
  const reportJson=JSON.stringify(report);
  const reportHash=crypto.createHash('sha256').update(reportJson).digest('hex');
  persistMutation(()=>{
   run('UPDATE fiscal_device_acceptances SET active=0,invalidated_at=?,invalidation_reason=? WHERE cashbox=? AND active=1',[now(),'Sustituida por una nueva aceptación',box]);
   run('INSERT INTO fiscal_device_acceptances (id,cashbox,provider,brand,model,serial,firmware,sdk_version,bridge_version,profile_revision,identity_fingerprint,report_hash,report_json,accepted_at,active) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)',[
    acceptanceId,box,normalized.provider,normalized.brand,normalized.model,normalized.serial,normalized.firmware,normalized.sdkVersion,normalized.bridgeVersion,normalized.profileRevision,fingerprint,reportHash,reportJson,acceptedAt
   ]);
  });
  return getById(acceptanceId);
 }
 function getById(id){const row=one('SELECT * FROM fiscal_device_acceptances WHERE id=?',[String(id||'')]);return row?publicRow(row):null;}
 function getCurrent(cashbox,identity){
  const box=String(cashbox||'');
  const fingerprint=identityFingerprint(identity);
  const row=one('SELECT * FROM fiscal_device_acceptances WHERE cashbox=? AND active=1 ORDER BY accepted_at DESC LIMIT 1',[box]);
  if(!row)return null;
  let reportIntegrity=false;
  try{
   const parsed=JSON.parse(row.report_json||'');
   reportIntegrity=!!parsed&&crypto.createHash('sha256').update(row.report_json).digest('hex')===String(row.report_hash||'');
  }catch{}
  if(!reportIntegrity){
   persistMutation(()=>run('UPDATE fiscal_device_acceptances SET active=0,invalidated_at=?,invalidation_reason=? WHERE cashbox=? AND active=1',[now(),'Integridad del informe de aceptación alterada o ilegible; se revocó por seguridad',box]));
   return null;
  }
  if(row.identity_fingerprint!==fingerprint){
   persistMutation(()=>run('UPDATE fiscal_device_acceptances SET active=0,invalidated_at=?,invalidation_reason=? WHERE cashbox=? AND active=1',[now(),'Cambió la identidad física, firmware, SDK, puente o revisión del perfil',box]));
   return null;
  }
  return publicRow(row);
 }
 function isAccepted(cashbox,identity){return !!getCurrent(cashbox,identity);}
 function invalidate(cashbox,reason='Invalidada por el administrador'){
  const box=String(cashbox||'').trim();if(!box)throw new Error('Caja no válida.');
  const changed=one('SELECT COUNT(*) AS total FROM fiscal_device_acceptances WHERE cashbox=? AND active=1',[box]);
  persistMutation(()=>run('UPDATE fiscal_device_acceptances SET active=0,invalidated_at=?,invalidation_reason=? WHERE cashbox=? AND active=1',[now(),String(reason).slice(0,300),box]));
  return {invalidated:Number(changed&&changed.total||0)};
 }
 function publicRow(row){return {id:row.id,cashbox:row.cashbox,provider:row.provider,brand:row.brand,model:row.model,serial:row.serial,firmware:row.firmware,sdkVersion:row.sdk_version,bridgeVersion:row.bridge_version,profileRevision:row.profile_revision,identityFingerprint:row.identity_fingerprint,reportHash:row.report_hash,report:JSON.parse(row.report_json),acceptedAt:row.accepted_at,active:row.active===1,invalidatedAt:row.invalidated_at||null,invalidationReason:row.invalidation_reason||''};}
 return {save,getById,getCurrent,isAccepted,invalidate};
}
module.exports={REQUIRED,normalizeIdentity,identityFingerprint,createFiscalAcceptanceStore};
