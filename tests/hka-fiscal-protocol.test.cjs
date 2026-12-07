'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const HKA=require('../electron/hka-fiscal-protocol.cjs');

test('HKA sends documented ENQ for read-only status query',()=>{
 assert.deepEqual(HKA.statusQuery(),Buffer.from([0x05]));
});
test('HKA command framing adds STX, ASCII command, ETX and LRC',()=>{
 const frame=HKA.encodeCommand('PF');
 assert.equal(frame[0],0x02);assert.equal(frame.subarray(1,-2).toString('ascii'),'PF');
 assert.equal(frame.at(-2),0x03);assert.equal(frame.at(-1),HKA.lrc(frame.subarray(0,-1)));
});
test('HKA rejects empty and unsafe command strings',()=>{
 assert.throws(()=>HKA.encodeCommand(''),/vacío/);
 assert.throws(()=>HKA.encodeCommand('P\nF'),/caracteres de control/);
});
test('HKA status frame validates envelope and LRC but never claims fiscal ready by generic code',()=>{
 const body=Buffer.from([0x02,0x01,0x00,0x03]);
 const frame=Buffer.concat([body,Buffer.from([HKA.lrc(body)])]);
 const result=HKA.decodeStatusFrame(frame);
 assert.equal(result.sts1,1);assert.equal(result.sts2,0);assert.equal(result.ready,false);
 assert.match(result.message,/modelo y firmware exactos/);
});
test('HKA status rejects bad frame length, framing and checksum',()=>{
 assert.throws(()=>HKA.decodeStatusFrame(Buffer.from([0x02,0,0,0x03])),/trama inválida/);
 const frame=Buffer.from([0x02,0x01,0x00,0x03,0xff]);
 assert.throws(()=>HKA.decodeStatusFrame(frame),/LRC inválido/);
});
test('HKA control reply parser recognizes ACK/NAK/EOT and rejects unknown response',()=>{
 assert.equal(HKA.decodeControlResponse(Buffer.from([0x06])).name,'ACK');
 assert.equal(HKA.decodeControlResponse(Buffer.from([0x15])).name,'NAK');
 assert.equal(HKA.decodeControlResponse(Buffer.from([0x04])).name,'EOT');
 assert.throws(()=>HKA.decodeControlResponse(Buffer.from([0x00])),/no reconocida/);
});

test('HKA LRC matches published MIA-CINT-01 example STX-I0X-ETX-LRC 22',()=>{
 const frame=HKA.encodeCommand('I0X');
 assert.deepEqual(frame,Buffer.from([0x02,0x49,0x30,0x58,0x03,0x22]));
});
