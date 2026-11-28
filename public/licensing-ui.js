(function(){
'use strict';
const api=window.posDesktop;
if(!api||!api.licenseStatus)return;
let status=null,refreshing=false;
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const root=document.createElement('div');root.id='licenseUI';
root.innerHTML='<button class="license-launch" id="licenseOpen" type="button">Licencia</button><section class="license-overlay" id="licenseOverlay" hidden role="dialog" aria-modal="true" aria-labelledby="licenseTitle"><div class="license-card"><div class="license-logo">SIFER 360 <span>LICORERÍA</span></div><h1 id="licenseTitle">Licencia del sistema</h1><p class="license-status" id="licenseStatus">Verificando estado…</p><p class="license-message" id="licenseMessage"></p><div class="license-trial" id="licenseTrial"></div><label class="license-label" for="licenseKey">Clave de licencia</label><input id="licenseKey" type="text" maxlength="120" autocomplete="off" placeholder="Introduce tu clave de activación"><div class="license-actions"><button id="licenseActivate" type="button">Activar</button><button id="licenseRefresh" type="button" class="secondary">Revalidar</button><button id="licensePlans" type="button" class="secondary">Comprar licencia</button><button id="licenseClose" type="button" class="secondary">Cerrar</button></div><label class="license-telemetry"><input id="licenseTelemetry" type="checkbox"> Permitir telemetría anónima</label><p class="license-foot">La licencia se valida con CRM-SICOVEN. La autorización offline depende del token firmado.</p></div></section>';
document.body.appendChild(root);
const $=id=>document.getElementById(id);
function remaining(ms){ms=Math.max(0,Number(ms)||0);const d=Math.floor(ms/86400000),h=Math.floor(ms%86400000/3600000),m=Math.floor(ms%3600000/60000);return d+'d '+h+'h '+m+'m';}
function blocked(){return !status||status.blocked===true||['licensing_error','licensing_unavailable'].includes(status.state);}
function render(){
 const s=status||{};const overlay=$('licenseOverlay');overlay.hidden=!blocked();
 $('licenseStatus').textContent=({trial:'Prueba gratuita activa',trial_expired:'Prueba gratuita vencida',licensed:'Licencia activa',licensed_offline:'Licencia activa (offline)',revoked:'Licencia revocada',license_expired:'Licencia vencida',clock_error:'Error de fecha del sistema',licensing_error:'Error de licenciamiento',licensing_unavailable:'Licencia no disponible'}[s.state]||'Estado de licencia');
 $('licenseMessage').textContent=s.message||({trial:'Puedes continuar usando SIFER 360 durante la prueba gratuita.',licensed:'Licencia validada por CRM-SICOVEN.',licensed_offline:'CRM no disponible; el token offline mantiene el acceso temporal.'}[s.state]||'');
 $('licenseTrial').textContent=s.state==='trial'?'Tiempo restante de prueba: '+remaining(s.remainingMs):s.state==='licensed_offline'&&s.offlineRemainingMs?'Tiempo offline restante: '+remaining(s.offlineRemainingMs):s.trialStartedAt?'Inicio de prueba: '+new Date(s.trialStartedAt).toLocaleString():'';
 $('licenseOpen').hidden=blocked();
 if(s.state==='trial') $('licenseOpen').textContent='Licencia · '+remaining(s.remainingMs);
 else if(s.state==='licensed'||s.state==='licensed_offline') $('licenseOpen').textContent='Licencia · Activa';
 if(s.telemetryEnabled!==undefined)$('licenseTelemetry').checked=s.telemetryEnabled===true;
}
async function refresh(force){if(refreshing)return;refreshing=true;$('licenseRefresh').disabled=true;$('licenseActivate').disabled=true;try{status=force?await api.licenseRefresh():await api.licenseStatus();render();}catch(e){status={state:'licensing_error',blocked:true,message:e.message||String(e)};render();}finally{refreshing=false;$('licenseRefresh').disabled=false;$('licenseActivate').disabled=false;}}
$('licenseOpen').addEventListener('click',()=>{$('licenseOverlay').hidden=false;});
$('licenseClose').addEventListener('click',()=>{if(!blocked())$('licenseOverlay').hidden=true;});
$('licenseActivate').addEventListener('click',async()=>{const key=$('licenseKey').value.trim();if(!key){$('licenseMessage').textContent='Introduce la clave de licencia.';return;}refreshing=true;$('licenseActivate').disabled=true;try{status=await api.licenseActivate(key);$('licenseKey').value='';render();if(!blocked())$('licenseOverlay').hidden=true;}catch(e){$('licenseMessage').textContent=e.message||String(e);}finally{refreshing=false;$('licenseActivate').disabled=false;}});
$('licenseRefresh').addEventListener('click',()=>refresh(true));
$('licensePlans').addEventListener('click',()=>api.licenseOpenPlans().catch(e=>$('licenseMessage').textContent=e.message||String(e)));
$('licenseTelemetry').addEventListener('change',async e=>{try{const r=await api.licenseTelemetry(e.target.checked);status={...status,...r};render();}catch(err){$('licenseMessage').textContent=err.message||String(err);}});
refresh(false);
setInterval(()=>refresh(false),60000);
})();