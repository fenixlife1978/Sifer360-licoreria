'use strict';
const {spawn}=require('node:child_process');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const Contract=require('./fiscal-device-contract.cjs');
const MAX_OUTPUT=1024*1024;
const MAX_REQUEST=256*1024;
function uncertainError(message,cause){const error=new Error(message);if(cause)error.cause=cause;error.outcomeUnknown=true;error.doNotRetry=true;return error;}
function sha256File(file){const hash=crypto.createHash('sha256');hash.update(fs.readFileSync(file));return hash.digest('hex');}
function verifyPackage(file,expectedHash,expectedSize){const stat=fs.statSync(file);if(stat.size!==Number(expectedSize))throw new Error('Tamaño de paquete fiscal no coincide.');const actual=sha256File(file);if(!/^[a-f0-9]{64}$/i.test(expectedHash)||actual.toLowerCase()!==expectedHash.toLowerCase())throw new Error('SHA-256 del paquete fiscal no coincide.');return {sizeBytes:stat.size,sha256:actual};}
function invoke(bridgePath,request,options={}){
 if(!request||request.protocol!=='sifer-fiscal-bridge/v1'||!['status','test','emitInvoice','creditNote','reportX','reportZ','cancelOpenReceipt','readSerial','readRif','readLastZReport'].includes(request.action)||typeof request.requestId!=='string'||!request.requestId.trim())return Promise.reject(new Error('Comando/contrato del puente inválido.'));
 let requestLine;
 try{requestLine=JSON.stringify(request)+'\n';}catch(error){return Promise.reject(new Error('Solicitud del puente no serializable.'));}
 if(Buffer.byteLength(requestLine,'utf8')>MAX_REQUEST)return Promise.reject(new Error('Solicitud del puente excede el límite.'));
 if(!path.isAbsolute(bridgePath)||!fs.existsSync(bridgePath))return Promise.reject(new Error('Puente fiscal local no encontrado.'));
 const timeout=Math.min(60000,Math.max(1000,Number(options.timeoutMs)||15000));
 return new Promise((resolve,reject)=>{let output='',done=false;const child=(options.spawn||spawn)(bridgePath,[],{windowsHide:true,stdio:['pipe','pipe','pipe']});const finish=(err,value)=>{if(done)return;done=true;clearTimeout(timer);if(err){child.kill();reject(err);}else resolve(value);};const timer=setTimeout(()=>finish(uncertainError('Timeout del puente fiscal; la operación pudo haber llegado a la impresora y su resultado es incierto.')),timeout);
 child.stdout.setEncoding('utf8');child.stdout.on('data',chunk=>{output+=chunk;if(Buffer.byteLength(output,'utf8')>MAX_OUTPUT)finish(uncertainError('La respuesta del puente excede el límite; no se puede determinar el resultado físico.'));});child.stderr.on('data',()=>{});child.stdin.on('error',e=>finish(uncertainError('No se pudo completar el envío al puente fiscal; el resultado puede ser incierto.',e)));child.on('error',e=>finish(e));child.on('close',code=>{if(done)return;if(code!==0)return finish(uncertainError('Puente fiscal terminó con código '+code+'; no se puede confirmar si la impresora recibió la operación.'));try{const lines=output.trim().split(/\r?\n/);if(lines.length!==1)throw new Error('El puente debe devolver una única línea JSON.');const result=JSON.parse(lines[0]);if(!result||typeof result!=='object'||Array.isArray(result)||result.protocol!=='sifer-fiscal-bridge/v1'||typeof result.ok!=='boolean')throw new Error('Respuesta del puente no cumple contrato.');if(result.requestId!==request.requestId)throw new Error('La respuesta del puente no corresponde al requestId enviado.');finish(null,result);}catch(e){finish(uncertainError(e.message+' El resultado físico no se puede confirmar; no reintentar automáticamente.',e));}});
 child.stdin.end(requestLine);});
}
module.exports={invoke,verifyPackage,sha256File};