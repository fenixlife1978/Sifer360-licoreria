'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Profiles=require('../electron/hka-model-profiles.cjs');

test('HKA accepts any manufacturer model name for identification but keeps unknown models diagnostic-only',()=>{
 const result=Profiles.resolveModel('HKA CR-9000','FW 9.4');
 assert.equal(result.supported,false);
 assert.equal(result.diagnosticOnly,true);
 assert.equal(result.canEmitFiscalDocuments,false);
 assert.match(result.reason,/no catalogado/);
});

test('HKA model normalization handles spaces, hyphens and underscores',()=>{
 assert.equal(Profiles.normalizeModel('HKA-80 PP_9'),'HKA80PP9');
});

test('HKA emission profile requires exact model, firmware, protocol, command/payment/status maps and physical approval',()=>{
 const incomplete={
  id:'hka-test-profile',model:'HKA TEST',protocol:'mia-cint-01',
  firmware:{verifiedVersions:['1.0']},
  serial:{baudRate:9600,dataBits:8,parity:'even',stopBits:1},
  evidence:'manual section 4',
  commands:{invoice:'documented'},paymentMethods:{cash:'01'},statusMap:{ready:'00'},
  capabilities:{invoice:true},
  validation:{physicalTested:true,approved:true,testedAt:'2026-12-11',testEvidence:'bench-test-001'}
 };
 const profile=Profiles.validateProfile(incomplete);
 const exact=Profiles.resolveModel('HKA TEST','1.0',[profile]);
 assert.equal(exact.supported,true);
 assert.equal(exact.canEmitFiscalDocuments,true);
 assert.equal(exact.profile.capabilities.invoice,true);
 const otherFirmware=Profiles.resolveModel('HKA TEST','1.1',[profile]);
 assert.equal(otherFirmware.supported,false);
 assert.equal(otherFirmware.canEmitFiscalDocuments,false);
});

test('HKA refuses a profile without physical test approval or a complete payment map',()=>{
 const base={
  id:'hka-test-profile',model:'HKA TEST',protocol:'mia-cint-01',
  firmware:{verifiedVersions:['1.0']},
  serial:{baudRate:9600,dataBits:8,parity:'even',stopBits:1},
  evidence:'manual section 4',
  commands:{invoice:'documented'},paymentMethods:{cash:'01'},statusMap:{ready:'00'},
  capabilities:{invoice:true},
  validation:{physicalTested:false,approved:false,testedAt:'',testEvidence:''}
 };
 assert.throws(()=>Profiles.validateProfile(base),/validación física/);
 const missingPayments={...base,validation:{physicalTested:true,approved:true,testedAt:'2026-12-11',testEvidence:'test-1'},paymentMethods:null};
 assert.throws(()=>Profiles.validateProfile(missingPayments),/comandos, medios de pago y mapa de estados/);
});

test('HKA profile rejects duplicate firmware versions',()=>{
 const base={
  id:'hka-duplicate-fw',model:'HKA DUPLICATE',protocol:'mia-cint-01',
  firmware:{verifiedVersions:['1.0','1.0']},
  serial:{baudRate:9600,dataBits:8,parity:'even',stopBits:1},
  evidence:'manual section 4',
  commands:{invoice:'documented'},paymentMethods:{cash:'01'},statusMap:{ready:'00'},
  capabilities:{invoice:true},
  validation:{physicalTested:true,approved:true,testedAt:'2026-12-11',testEvidence:'test-duplicate'}
 };
 assert.throws(()=>Profiles.validateProfile(base),/no puede repetir versiones/);
});

test('HKA capabilities are independent per model profile and never inherited from the brand',()=>{
 const profile={
  id:'hka-status-only',model:'HKA STATUS',protocol:'mia-cint-01',
  firmware:{verifiedVersions:['2.0']},
  serial:{baudRate:9600,dataBits:8,parity:'even',stopBits:1},
  evidence:'vendor manual section 2',
  commands:{reportX:'documented'},paymentMethods:{},statusMap:{ready:'00'},
  capabilities:{invoice:false,reportX:true},
  validation:{physicalTested:true,approved:true,testedAt:'2026-12-11',testEvidence:'test-2'}
 };
 const result=Profiles.resolveModel('HKA STATUS','2.0',[profile]);
 assert.equal(result.supported,true);
 assert.equal(result.diagnosticOnly,false);
 assert.equal(result.canEmitFiscalDocuments,false);
 assert.equal(result.profile.capabilities.reportX,true);
});

test('HKA rejects a capability when its own command is missing',()=>{
 const incomplete={
  id:'hka-missing-command',model:'HKA MISSING COMMAND',protocol:'mia-cint-01',
  firmware:{verifiedVersions:['3.0']},
  serial:{baudRate:9600,dataBits:8,parity:'even',stopBits:1},
  evidence:'vendor manual section 3',
  commands:{status:'documented'},paymentMethods:{cash:'01'},statusMap:{ready:'00'},
  capabilities:{invoice:true},
  validation:{physicalTested:true,approved:true,testedAt:'2026-12-11',testEvidence:'test-missing-command'}
 };
 assert.throws(()=>Profiles.validateProfile(incomplete),/no tiene un comando específico documentado/);
});
