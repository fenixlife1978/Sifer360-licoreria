'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {identityFingerprint,createFiscalAcceptanceStore}=require('../electron/fiscal-acceptance-store.cjs');
function fixture(){
 const rows=[];const store=createFiscalAcceptanceStore({
  run(sql,p=[]){if(sql.startsWith('UPDATE')){for(const r of rows)if(r.cashbox===p[2]&&r.active===1){r.active=0;r.invalidated_at=p[0];r.invalidation_reason=p[1];}}else if(sql.startsWith('INSERT')){const keys=['id','cashbox','provider','brand','model','serial','firmware','sdk_version','bridge_version','profile_revision','identity_fingerprint','report_hash','report_json','accepted_at','active'];const row=Object.fromEntries(keys.map((k,i)=>[k,p[i]]));if(row.active===undefined)row.active=1;rows.push(row);}},
  one(sql,p=[]){if(sql.includes('COUNT(*)'))return{total:rows.filter(r=>r.cashbox===p[0]&&r.active===1).length};if(sql.includes('WHERE cashbox=? AND active=1'))return rows.find(x=>x.cashbox===p[0]&&x.active===1)||null;const r=rows.find(x=>x.id===p[0]||(x.cashbox===p[0]&&x.identity_fingerprint===p[1]&&x.active===1));return r||null;},
  all(){return rows;},persistMutation(fn){fn();}
 });
 return {store,rows};
}
const identity={provider:'pnp',brand:'Desarrollos PNP',model:'PF-220A',serial:'PNP-0001',firmware:'5.4.1',sdkVersion:'sha256-sdk',bridgeVersion:'native-pnp-v5.4',profileRevision:'profile-r7'};
const report={enabled:true,status:'accepted',identity:{brand:identity.brand,model:identity.model,serial:identity.serial,firmware:identity.firmware},acceptedAt:'2026-12-12T00:00:00.000Z',checks:['identity','dependencies','connection','fiscalStatus','capabilities','physicalTest','profileApproval'].map(key=>({key,passed:true,evidence:key==='physicalTest'?{realHardware:true,simulated:false,reconciled:true,fiscalDocumentNumber:'F-0001',fiscalSerial:identity.serial}:{source:'verified-test'}}))};
test('fingerprint is stable and changes when firmware, SDK, bridge or profile revision changes',()=>{
 const base=identityFingerprint(identity);assert.equal(base,identityFingerprint({...identity}));
 for(const key of ['firmware','sdkVersion','bridgeVersion','profileRevision','serial','model'])assert.notEqual(base,identityFingerprint({...identity,[key]:identity[key]+'-changed'}));
});
test('acceptance is saved locally and only matches the exact device identity and cashbox',()=>{
 const {store,rows}=fixture();store.save({cashbox:'Caja 1',identity,report});
 assert.equal(store.isAccepted('Caja 1',identity),true);
 assert.equal(store.isAccepted('Caja 2',identity),false);
 assert.equal(store.isAccepted('Caja 1',{...identity,firmware:'5.4.2'}),false);
 assert.equal(rows[0].active,0);
 assert.equal(store.isAccepted('Caja 1',{...identity,sdkVersion:'other-sdk'}),false);
});
test('a report with no required physical evidence cannot be persisted as accepted',()=>{ const {store}=fixture();assert.throws(()=>store.save({cashbox:'Caja 1',identity,report:{...report,checks:[]}}),/evidencia verificable/); });
test('a pending or rejected report cannot be persisted as accepted',()=>{
 const {store}=fixture();assert.throws(()=>store.save({cashbox:'Caja 1',identity,report:{...report,enabled:false,status:'pending'}}),/todos los requisitos aprobados/);
});
test('identity fields are mandatory and report identity must match the hardware identity',()=>{
 assert.throws(()=>identityFingerprint({...identity,serial:''}),/serial/);
 const {store}=fixture();assert.throws(()=>store.save({cashbox:'Caja 1',identity,report:{...report,identity:{...report.identity,serial:'OTHER'}}}),/no coincide/);
});
test('a replacement acceptance invalidates the previous active record for that cashbox',()=>{
 const {store,rows}=fixture();store.save({cashbox:'Caja 1',identity,report});
 const next={...identity,firmware:'5.4.2'};const nextReport={...report,identity:{...report.identity,firmware:'5.4.2'}};
 store.save({cashbox:'Caja 1',identity:next,report:nextReport});
 assert.equal(rows.filter(r=>r.cashbox==='Caja 1'&&r.active===1).length,1);
 assert.equal(store.isAccepted('Caja 1',identity),false);
 assert.equal(store.isAccepted('Caja 1',next),true);
});
test('administrator invalidation revokes active acceptance',()=>{
 const {store}=fixture();store.save({cashbox:'Caja 1',identity,report});
 assert.deepEqual(store.invalidate('Caja 1'),{invalidated:1});
 assert.equal(store.isAccepted('Caja 1',identity),false);
});

test('a modified or unreadable stored acceptance report is revoked before it can authorize fiscal emission',()=>{
 const {store,rows}=fixture();
 store.save({cashbox:'Caja 1',identity,report});
 assert.equal(store.isAccepted('Caja 1',identity),true);
 rows[0].report_json=JSON.stringify({...report,checks:[]});
 assert.equal(store.isAccepted('Caja 1',identity),false);
 assert.equal(rows[0].active,0);
 assert.match(rows[0].invalidation_reason,/Integridad del informe/);
});
test('a corrupted acceptance report hash is revoked fail-closed',()=>{
 const {store,rows}=fixture();
 store.save({cashbox:'Caja 1',identity,report});
 rows[0].report_hash='0'.repeat(64);
 assert.equal(store.isAccepted('Caja 1',identity),false);
 assert.equal(rows[0].active,0);
});
