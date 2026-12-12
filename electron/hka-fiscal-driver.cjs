'use strict';
const Protocol=require('./hka-fiscal-protocol.cjs');
const ModelProfiles=require('./hka-model-profiles.cjs');
const fs=require('node:fs');const path=require('node:path');const {execFile}=require('node:child_process');const {promisify}=require('node:util');const execFileAsync=promisify(execFile);
function cleanPort(value){const port=String(value||'').trim().toUpperCase();if(!/^COM[1-9]\d{0,2}$/.test(port))throw new Error('HKA requiere un puerto COM válido.');return port;}
async function queryStatus(profile,options={}){
 if(profile.provider!=='hka')throw new Error('El controlador HKA solo aplica al fabricante HKA.');
 const port=cleanPort(profile.port);if((options.platform||process.platform)!=='win32')throw new Error('El transporte serial HKA directo requiere Windows.');
 const baud=Number(profile.baudRate||9600);if(!Number.isInteger(baud)||baud<300||baud>921600)throw new Error('Baud rate HKA inválido.');
 const exec=options.execFileAsync||require('node:util').promisify(require('node:child_process').execFile);
 const hex=Protocol.statusQuery().toString('hex');
 const parityMap={none:'None',even:'Even',odd:'Odd'};
 const parity=parityMap[String(profile.parity||'even').toLowerCase()];
 if(!parity)throw new Error('Paridad serial HKA inválida.');
 const dataBits=Number(profile.dataBits||8);if(![7,8].includes(dataBits))throw new Error('Bits de datos HKA inválidos.');
 const stopBits=Number(profile.stopBits||1);if(![1,2].includes(stopBits))throw new Error('Bits de parada HKA inválidos.');
 const stopBitsName=stopBits===1?'One':'Two';
 const script="$ErrorActionPreference='Stop'; $p=[System.IO.Ports.SerialPort]::new('"+port+"',"+baud+",[System.IO.Ports.Parity]::"+parity+","+dataBits+",[System.IO.Ports.StopBits]::"+stopBitsName+"); try { $p.ReadTimeout="+Math.min(30000,Math.max(1000,Number(profile.timeoutMs)||5000))+"; $p.WriteTimeout=$p.ReadTimeout; $p.Open(); $p.DiscardInBuffer(); $p.Write([byte[]]@("+parseInt(hex.slice(0,2),16)+"),0,1); $b=New-Object byte[] 5; $n=0; while($n -lt 5){ $r=$p.Read($b,$n,5-$n); if($r -le 0){break}; $n+=$r }; if($n -ne 5){ throw ('Respuesta HKA incompleta: '+$n+' bytes') }; [Convert]::ToBase64String($b) } finally { if($p -and $p.IsOpen){$p.Close();$p.Dispose()} }";
 const {stdout}=await exec('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-Command',script],{windowsHide:true,timeout:Math.min(35000,Math.max(5000,Number(profile.timeoutMs)||5000)+3000),maxBuffer:65536});
 const response=Buffer.from(String(stdout||'').trim(),'base64');const decoded=Protocol.decodeStatusFrame(response);
 const modelResolution=ModelProfiles.resolveModel(profile.model,profile.firmwareVersion,options.modelProfiles||ModelProfiles.BUILTIN_PROFILES);
 return {...decoded,ok:true,deviceConnected:true,responseReceived:true,brand:'The Factory HKA',model:String(profile.model||'unknown'),firmwareVersion:String(profile.firmwareVersion||''),modelSupported:modelResolution.supported,diagnosticOnly:true,modelProfileReason:modelResolution.reason||'Perfil detectado; la emisión HKA permanece deshabilitada hasta habilitación explícita por modelo.',port,baudRate:baud,canEmitFiscalDocuments:false,message:decoded.message+' '+(modelResolution.reason||'La consulta es de solo lectura; la emisión fiscal sigue deshabilitada por seguridad.')};
}
async function invokeIntTFHKA(profile,method,parameter='',options={}){
 if(profile.provider!=='hka')throw new Error('IntTFHKA solo aplica al fabricante HKA.');
 const exe=String(profile.sdkPaths&&profile.sdkPaths['IntTFHKA.exe']||profile.intTfhkaPath||'').trim();
 if(!exe||!path.isAbsolute(exe)||!fs.existsSync(exe))throw new Error('No se encontró IntTFHKA.exe oficial configurado. Descargue el paquete del fabricante y seleccione su ejecutable.');
 const allowed=new Set(['CheckFprinter','ReadFpStatus']);
 if(!allowed.has(method))throw new Error('Función IntTFHKA no permitida.');
 if(method==='SendCmd'||method==='SendFileCmd'||method==='UploadReportCmdSplit'||method==='UploadStatusCmdSplit')throw new Error('Los comandos HKA de escritura, archivo o reporte están deshabilitados; solo se permiten consultas de diagnóstico de solo lectura.');
 const timeout=Math.min(180000,Math.max(5000,Number(options.timeoutMs)||30000));
 const before=(()=>{try{return fs.statSync(path.join(path.dirname(exe),'STATUS_ERROR.txt')).mtimeMs;}catch{return 0;}})();
 const args=[method];if(parameter!=='')args.push(String(parameter));
 const {stdout,stderr}=await (options.execFileAsync||execFileAsync)(exe,args,{cwd:path.dirname(exe),windowsHide:true,timeout,maxBuffer:1024*1024});
 let statusFile=null;try{const file=path.join(path.dirname(exe),'STATUS_ERROR.txt');const stat=fs.statSync(file);if(stat.mtimeMs>=before)statusFile=fs.readFileSync(file,'utf8').trim();}catch{}
 if(!statusFile&&!String(stdout||'').trim())throw new Error('IntTFHKA no devolvió stdout ni STATUS_ERROR.txt actualizado; resultado no verificable.');
 const status=statusFile?statusFile.split(/[|;\\t]/).map(x=>x.trim()):[];
 const ok=/^(true|1)$/i.test(status[0]||String(stdout||'').trim());
 const statusCode=status.length>1?status[1]:null;const errorCode=status.length>2?status[2]:null;
 return {ok,method,statusCode,errorCode,statusFile:statusFile||'',stdout:String(stdout||'').slice(0,2000),stderr:String(stderr||'').slice(0,1000),message:ok?'IntTFHKA informó ejecución exitosa; confirme el resultado fiscal y el número de documento antes de contabilizar.':'IntTFHKA no confirmó ejecución exitosa. No reintentar automáticamente comandos fiscales.'};
}
module.exports={queryStatus,cleanPort,invokeIntTFHKA};
