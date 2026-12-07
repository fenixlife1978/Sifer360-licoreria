'use strict';
const Protocol=require('./hka-fiscal-protocol.cjs');
function cleanPort(value){const port=String(value||'').trim().toUpperCase();if(!/^COM[1-9]\\d{0,2}$/.test(port))throw new Error('HKA requiere un puerto COM válido.');return port;}
async function queryStatus(profile,options={}){
 if(profile.provider!=='hka')throw new Error('El controlador HKA solo aplica al fabricante HKA.');
 const port=cleanPort(profile.port);if((options.platform||process.platform)!=='win32')throw new Error('El transporte serial HKA directo requiere Windows.');
 const baud=Number(profile.baudRate||9600);if(!Number.isInteger(baud)||baud<300||baud>921600)throw new Error('Baud rate HKA inválido.');
 const exec=options.execFileAsync||require('node:util').promisify(require('node:child_process').execFile);
 const hex=Protocol.statusQuery().toString('hex');
 const script="$ErrorActionPreference='Stop'; $p=[System.IO.Ports.SerialPort]::new('"+port+"',"+baud+",[System.IO.Ports.Parity]::None,8,[System.IO.Ports.StopBits]::One); try { $p.ReadTimeout="+Math.min(30000,Math.max(1000,Number(profile.timeoutMs)||5000))+"; $p.WriteTimeout=$p.ReadTimeout; $p.Open(); $p.DiscardInBuffer(); $p.Write([byte[]]@("+parseInt(hex.slice(0,2),16)+"),0,1); $b=New-Object byte[] 5; $n=0; while($n -lt 5){ $r=$p.Read($b,$n,5-$n); if($r -le 0){break}; $n+=$r }; if($n -ne 5){ throw ('Respuesta HKA incompleta: '+$n+' bytes') }; [Convert]::ToBase64String($b) } finally { if($p -and $p.IsOpen){$p.Close();$p.Dispose()} }";
 const {stdout}=await exec('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-Command',script],{windowsHide:true,timeout:Math.min(35000,Math.max(5000,Number(profile.timeoutMs)||5000)+3000),maxBuffer:65536});
 const response=Buffer.from(String(stdout||'').trim(),'base64');const decoded=Protocol.decodeStatusFrame(response);
 return {...decoded,ok:true,deviceConnected:true,responseReceived:true,brand:'The Factory HKA',model:String(profile.model||'unknown'),port,baudRate:baud,canEmitFiscalDocuments:false,message:decoded.message+' La lectura es de solo consulta; emisión fiscal aún requiere la secuencia certificada del modelo/firmware.'};
}
module.exports={queryStatus,cleanPort};
