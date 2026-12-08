
/* ---------- ventanas (diálogos) ---------- */
let W=null;
function openWin(o){
  closeWin(true);
  const bd=h('<div class="backdrop"><div class="dlg" role="dialog" aria-modal="true" aria-label="'+esc(o.title)+'" style="--w:'+(o.w||520)+'px"><div class="dhead"><span class="ttl">'+esc(o.title)+'</span><button class="xbtn" data-close aria-label="Cerrar">&#10005;</button></div><div class="body"></div><div class="foot"><div class="foot-l"></div><div class="foot-r"></div></div></div></div>');
  const body=$('.body',bd);
  if(typeof o.body==='string')body.innerHTML=o.body;else body.appendChild(o.body);
  const footL=$('.foot-l',bd), footR=$('.foot-r',bd);
  if(o.footLeft){
    if(typeof o.footLeft==='string')footL.innerHTML=o.footLeft;else footL.appendChild(o.footLeft);
  }
  (o.foot||[]).forEach(b=>{
    const el=document.createElement('button');
    el.className='btn'+(b.primary?' primary':'');el.textContent=b.label;if(b.id)el.id=b.id;
    el.addEventListener('click',async()=>{
      if(b.fn){
        el.disabled=true;
        try{
          const result=b.fn();
          const resolved=result&&typeof result.then==='function'?await result:result;
          if(resolved===false)return;
        }catch(error){msg('No se pudo completar la operación: '+String(error&&error.message||error),'bad');return;}
        finally{el.disabled=false;}
      }
      if(W&&W.el===bd)closeWin();
    });
    (b.left?footL:footR).appendChild(el);
  });
  bd.addEventListener('click',e=>{if(e.target.closest('[data-close]')){if(o.onClose)o.onClose();else closeWin();}});
  bd.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.tagName==='INPUT'&&(e.target.type==='text'||!e.target.type)){
      e.preventDefault();
      if(o.onEnter)o.onEnter(e);
      else{const p=$('.btn.primary',footR);if(p&&!p.disabled)p.click();}
    }
  });
  W={el:bd,prev:document.activeElement};
  // El backdrop ya bloquea la interacción con el POS. No marcar todo #win
  // como inert: si un flujo de error retira el diálogo fuera de closeWin(),
  // Chromium puede dejar toda la aplicación sin campos editables.
  // Limpia únicamente el bloqueo heredado del contenedor principal antes de
  // mostrar un modal nuevo; los campos readonly/disabled de negocio se respetan.
  const appRoot=$('#win');
  if(appRoot){appRoot.inert=false;appRoot.removeAttribute('inert');if(appRoot.style.pointerEvents==='none')appRoot.style.pointerEvents='auto';}
  bd.inert=false;bd.removeAttribute('inert');
  document.body.appendChild(bd);
  try{if(o.onOpen)o.onOpen(bd);}
  catch(error){
    console.error('SIFER360: error al preparar diálogo '+o.title,error);
    msg('No se pudo preparar la ventana: '+String(error&&error.message||error)+'. Puede cerrar e intentarlo nuevamente.','bad');
  }
  if(!bd.contains(document.activeElement)){const f=$('input:not([readonly]),select',body)||$('.btn.primary',footR);if(f)f.focus();}
}
function closeWin(silent){
  const current=W;
  W=null;
  const appRoot=$('#win');
  if(appRoot){appRoot.inert=false;appRoot.removeAttribute('inert');if(appRoot.style.pointerEvents==='none')appRoot.style.pointerEvents='auto';}
  if(current&&current.el&&current.el.isConnected)current.el.remove();
  // Recovery guard: remove orphaned modal backdrops left by interrupted flows.
  // A pending cashier may remain locked, but an authenticated non-cashier must never
  // inherit the global interaction block after an unrelated modal closes.
  document.querySelectorAll('.backdrop').forEach(el=>el.remove());
  const session=activeUser();
  if(session&&session.role!=='cajero')document.body.classList.remove('cashier-pending');
  const prev=current&&current.prev;
  if(!silent&&prev&&prev.focus&&document.contains(prev))prev.focus();
}
function ask(title,text,okLabel,fn){
  openWin({title,w:420,body:h('<p style="margin:0">'+esc(text)+'</p>'),foot:[{label:'Cancelar'},{label:okLabel,primary:true,fn:()=>fn()}]});
}

/* ---------- carrito ---------- */
function presentationPickDlg(p,qty,selectedIndex){
  const rows=productPresentations(p);let selected=Number.isInteger(selectedIndex)?selectedIndex:0;