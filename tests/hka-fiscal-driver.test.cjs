'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const HKA=require('../electron/hka-fiscal-driver.cjs');
const Protocol=require('../electron/hka-fiscal-protocol.cjs');
test('HKA serial driver queries status over selected COM without sending invoice commands',async()=>{
 const body=Buffer.from([0x02,0x01,0x02,0x03]);const response=Buffer.concat([body,Buffer.from([Protocol.lrc(body)])]);
 let scriptSeen='';
 const result=await HKA.queryStatus({provider:'hka',model:'HKA80',port:'COM8',baudRate:9600},{platform:'win32',execFileAsync:async(_cmd,args)=>{scriptSeen=args.at(-1);return{stdout:response.toString('base64')}}});
 assert.match(scriptSeen,/SerialPort/);assert.match(scriptSeen,/DiscardInBuffer/);assert.ok(scriptSeen.includes('$p.Write([byte[]]@(5),0,1)'));
 assert.equal(result.deviceConnected,true);assert.equal(result.responseReceived,true);assert.equal(result.sts1,1);assert.equal(result.sts2,2);assert.equal(result.canEmitFiscalDocuments,false);assert.equal(result.ready,false);assert.equal(result.modelSupported,false);assert.equal(result.diagnosticOnly,true);assert.match(result.modelProfileReason,/no catalogado/);
});
test('HKA serial driver refuses non-HKA profiles and malformed COM ports before I/O',async()=>{
 await assert.rejects(HKA.queryStatus({provider:'pnp',port:'COM1'},{platform:'win32'}),/solo aplica/);
 await assert.rejects(HKA.queryStatus({provider:'hka',port:'COM0'},{platform:'win32'}),/puerto COM válido/);
});
test('HKA direct status transport is Windows-only',async()=>{
 await assert.rejects(HKA.queryStatus({provider:'hka',port:'COM1'},{platform:'linux'}),/requiere Windows/);
});

test('HKA vendor IntTFHKA wrapper allows read-only status and rejects generic command execution',async()=>{
 const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'inttfhka-'));
 try{
  const exe=path.join(dir,'IntTFHKA.exe');const status=path.join(dir,'STATUS_ERROR.txt');fs.writeFileSync(exe,'vendor fixture');
  const result=await HKA.invokeIntTFHKA({provider:'hka',sdkPaths:{'IntTFHKA.exe':exe}},'ReadFpStatus','',{execFileAsync:async(_exe,args,opts)=>{
   assert.deepEqual(args,['ReadFpStatus']);assert.equal(opts.cwd,dir);fs.writeFileSync(status,'TRUE|0|0');return{stdout:'',stderr:''};
  }});
  assert.equal(result.ok,true);assert.equal(result.statusCode,'0');assert.equal(result.errorCode,'0');
  for(const method of ['SendCmd','SendFileCmd','UnknownCommand']){
   await assert.rejects(HKA.invokeIntTFHKA({provider:'hka',sdkPaths:{'IntTFHKA.exe':exe}},method,'3',{execFileAsync:async()=>{throw new Error('must not run')}}),/no permitida|deshabilitados/);
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('HKA vendor wrapper rejects stale STATUS_ERROR.txt when SDK returns no fresh status',async()=>{
 const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'inttfhka-stale-'));
 try{
  const exe=path.join(dir,'IntTFHKA.exe');const status=path.join(dir,'STATUS_ERROR.txt');
  fs.writeFileSync(exe,'vendor fixture');fs.writeFileSync(status,'TRUE|0|0');
  const oldTime=new Date(Date.now()-60000);fs.utimesSync(status,oldTime,oldTime);
  await assert.rejects(HKA.invokeIntTFHKA({provider:'hka',sdkPaths:{'IntTFHKA.exe':exe}},'ReadFpStatus','',{execFileAsync:async()=>({stdout:'',stderr:''})}),/resultado no verificable/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('HKA vendor wrapper requires official local executable and rejects generic fiscal commands',async()=>{
 await assert.rejects(HKA.invokeIntTFHKA({provider:'hka'},'ReadFpStatus'),/No se encontró IntTFHKA/);
 const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'inttfhka-'));
 try{const exe=path.join(dir,'IntTFHKA.exe');fs.writeFileSync(exe,'fixture');await assert.rejects(HKA.invokeIntTFHKA({provider:'hka',sdkPaths:{'IntTFHKA.exe':exe}} ,'SendCmd','Factura\\n2'),/Función IntTFHKA no permitida/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
