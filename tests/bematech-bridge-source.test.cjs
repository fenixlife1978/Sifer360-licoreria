'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../fiscal-bridges/bematech-x86/Program.cs'),'utf8');
const manager=fs.readFileSync(path.join(__dirname,'../electron/fiscal-printer-manager.cjs'),'utf8');

test('Bematech bridge is explicitly x86 and does not ship proprietary SDK',()=>{
 const project=fs.readFileSync(path.join(__dirname,'../fiscal-bridges/bematech-x86/BematechBridge.csproj'),'utf8');
 assert.match(project,/<PlatformTarget>x86<\/PlatformTarget>/);
 assert.match(source,/Environment\.Is64BitProcess/);
 assert.match(source,/File\.Exists\(dll\)/);
 assert.doesNotMatch(source,/BemaFI32\.dll\s*=/);
});

test('Bematech bridge restricts fiscal methods and sequence',()=>{
 assert.match(source,/new\[\] \{ "status", "test", "emitInvoice", "readSerial" \}/);
 assert.match(source,/Bematech_FI_AbreCupom/);
 assert.match(source,/Bematech_FI_VendeItem/);
 assert.match(source,/Bematech_FI_FechaCupomResumido/);
 assert.match(source,/default: throw new Exception\("Método DLL bloqueado/);
 assert.match(source,/if \(rc != 1\)/);
 assert.match(source,/ReadStatus\(lib\)/);
});

test('bridge never reports successful emission without coupon number and fiscal serial',()=>{
 assert.match(source,/ReadIdentity\(lib, "Bematech_FI_NumeroCupom", 7\)/);
 assert.match(source,/ReadIdentity\(lib, "Bematech_FI_NumeroSerie", 15\)/);
 assert.match(source,/String\.IsNullOrWhiteSpace\(number\).*String\.IsNullOrWhiteSpace\(serialNo\)/s);
 assert.match(source,/outcomeUnknown=true, doNotRetry=true/);
 assert.match(manager,/response\.ok===false/);
 assert.match(manager,/error\.outcomeUnknown=response\.outcomeUnknown===true/);
});
