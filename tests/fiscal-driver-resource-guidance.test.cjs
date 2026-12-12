'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Catalog=require('../electron/fiscal-driver-catalog.cjs');
const {drivers}=Catalog.list();
const byId=id=>drivers.find(item=>item.id===id);
test('fiscal vendor resources distinguish direct downloads, official portals and third-party sources',()=>{
 for(const driver of drivers){
  assert.ok(Array.isArray(driver.resources)&&driver.resources.length,driver.id+' must explain how to obtain its SDK');
  for(const resource of driver.resources){
   assert.match(resource.url,/^https:\/\//);
   assert.ok(['direct-download','official-portal','official-documentation','third-party-distributor'].includes(resource.urlType));
   assert.equal(resource.directDownload,resource.urlType==='direct-download');
   assert.ok(Array.isArray(resource.steps)&&resource.steps.length>=2);
   assert.ok(resource.verifiedAt);
   assert.ok(resource.verification);
  }
 }
});
test('only PNP files are marked as confirmed direct downloads; HKA, Epson, CGtechs and Quorion remain guided access',()=>{
 const direct=drivers.flatMap(d=>d.resources.filter(r=>r.directDownload));
 assert.deepEqual(direct.map(r=>r.id).sort(),['protocol','sdk32','sdk64']);
 for(const id of ['hka-ve','epson-fiscal','cgtechs-ve','quorion-fiscal','aclas-fiscal']){
  assert.ok(byId(id).resources.every(r=>!r.directDownload),id+' must not imply a direct SDK download');
 }
 assert.ok(byId('bematech-ve').resources.every(r=>r.urlType==='third-party-distributor'));
});
test('HKA documentation link is explicitly separate from local printer SDK access',()=>{
 const hka=byId('hka-ve');
 const docs=hka.resources.find(r=>r.id==='integration-docs');
 assert.ok(docs);
 assert.equal(docs.url,'https://wiki.thefactoryhka.com.ve/doku.php?id=start');
 assert.match(docs.verification,/no equivale al SDK local IntTFHKA/);
});
