'use strict';

/**
 * The Factory HKA Venezuela serial protocol primitives.
 * Based on MIA-CINT-01 v8.5.0: ENQ read-status and STX/DATA/ETX/LRC framing.
 * This module intentionally does not guess model-specific status bits or invoice
 * sequencing. A clear serial response proves communication, not fiscal readiness.
 */
const STX=0x02, ETX=0x03, ENQ=0x05, ACK=0x06, NAK=0x15, EOT=0x04, ETB=0x17;
const PROTOCOL='hka-ve-direct/v1';
function lrc(bytes){
 let value=0;
 for(const byte of bytes.subarray(bytes[0]===STX?1:0))value^=byte;
 return value&0xff;
}
function encodeCommand(command){
 const text=String(command||'');
 if(!text||/[\r\n\x00-\x1f\x7f]/.test(text))throw new Error('Comando HKA vacío o contiene caracteres de control no permitidos.');
 const data=Buffer.from(text,'ascii');
 if(data.toString('ascii')!==text)throw new Error('El comando HKA debe ser ASCII.');
 const body=Buffer.concat([Buffer.from([STX]),data,Buffer.from([ETX])]);
 return Buffer.concat([body,Buffer.from([lrc(body)])]);
}
function decodeStatusFrame(frame){
 const bytes=Buffer.from(frame||[]);
 if(bytes.length!==5||bytes[0]!==STX||bytes[3]!==ETX)throw new Error('Respuesta HKA de estado con trama inválida; se esperaba STX-STS1-STS2-ETX-LRC.');
 if(lrc(bytes.subarray(0,4))!==bytes[4])throw new Error('Checksum LRC inválido en respuesta de estado HKA.');
 return {protocol:PROTOCOL,sts1:bytes[1],sts2:bytes[2],sts1Hex:bytes[1].toString(16).padStart(2,'0').toUpperCase(),sts2Hex:bytes[2].toString(16).padStart(2,'0').toUpperCase(),ready:false,rawHex:bytes.toString('hex').toUpperCase(),message:'Respuesta HKA recibida y checksum validado. La disponibilidad fiscal requiere interpretación del status/error para el modelo y firmware exactos.'};
}
function statusQuery(){return Buffer.from([ENQ]);}
function decodeControlResponse(frame){
 const bytes=Buffer.from(frame||[]);
 if(bytes.length===1&&[ACK,NAK,EOT].includes(bytes[0]))return{control:bytes[0],name:bytes[0]===ACK?'ACK':bytes[0]===NAK?'NAK':'EOT'};
 if(bytes.length>=4&&bytes[0]===STX&&[ETX,ETB].includes(bytes[bytes.length-2])&&lrc(bytes.subarray(0,-1))===bytes[bytes.length-1])return{control:'data',frame:bytes};
 throw new Error('Respuesta de control HKA no reconocida o LRC incorrecto.');
}
module.exports={PROTOCOL,STX,ETX,ENQ,ACK,NAK,EOT,ETB,lrc,encodeCommand,statusQuery,decodeStatusFrame,decodeControlResponse};
