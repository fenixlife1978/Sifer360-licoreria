'use strict';
const Catalog=require('./fiscal-driver-catalog.cjs');
const Contract=require('./fiscal-device-contract.cjs');
const Bridge=require('./fiscal-bridge-client.cjs');
const Manager=require('./fiscal-printer-manager.cjs');
const HKA=require('./hka-fiscal-driver.cjs');
const Acceptance=require('./fiscal-acceptance-workflow.cjs');

/**
 * Facade for the automatic fiscal setup wizard.
 * It reuses the existing serial/PNP manager rather than introducing a second
 * transport or probing unknown printers with write commands.
 */
function catalog(){return Catalog.list();}
function getDriver(id){return Catalog.get(id);}
async function scanPorts(options={}){return Manager.listSerialPorts(options);}
async function testPort(profile,options={}){return Manager.testSerialPort(profile,options);}
async function diagnose(profile,options={}){
 const basic=Manager.getSdkStatus(profile);
 let physical=null;
 if(profile&&profile.provider==='hka'){
  try{physical=profile.sdkPaths&&profile.sdkPaths['IntTFHKA.exe']?await HKA.invokeIntTFHKA(profile,'ReadFpStatus','',options):await HKA.queryStatus(profile,options);if(physical&&physical.ok===true&&physical.method==='ReadFpStatus'){physical={...physical,ready:false,deviceConnected:true,responseReceived:true,canEmitFiscalDocuments:false,message:'IntTFHKA ejecutó ReadFpStatus; el status/error y la disponibilidad fiscal deben verificarse para el modelo antes de permitir emisión.'};}}
  catch(error){physical={ok:false,ready:false,message:error.message};}
 }else if(profile&&profile.provider==='pnp'){
  try{physical=await Manager.testPnpFiscalStatus(profile,options);}
  catch(error){physical={ok:false,ready:false,message:error.message};}
 }else if(basic.configured){
  try{
   const response=await Bridge.invoke(profile.bridgePath,{protocol:'sifer-fiscal-bridge/v1',action:'status',requestId:require('node:crypto').randomUUID(),config:Manager.normalizeProfile(profile)},options);
   physical=Contract.normalizeStatus(response,{driverId:profile.provider,model:profile.model,port:profile.port});
  }catch(error){physical={ok:false,ready:false,message:error.message};}
 }
 return {catalogVersion:Catalog.list().catalogVersion,configuration:basic,physical,ready:!!(physical&&(physical.ready===true||physical.status&&physical.status.readyToPrint===true))};
}
function buildAcceptanceReport(input={}){return Acceptance.buildAcceptanceReport(input);}
function verifyPackage(file,manifest){if(!manifest||!manifest.sha256||!Number.isFinite(Number(manifest.sizeBytes)))throw new Error('El manifiesto debe incluir SHA-256 y tamaño exacto; no se acepta instalación sin integridad.');return Bridge.verifyPackage(file,manifest.sha256,manifest.sizeBytes);}
function validateFiscalPayload(payload){return Contract.validatePayload(payload);}
function normalizeDeviceStatus(raw,context){return Contract.normalizeStatus(raw,context);}
module.exports={catalog,getDriver,scanPorts,testPort,diagnose,buildAcceptanceReport,verifyPackage,validateFiscalPayload,normalizeDeviceStatus};
