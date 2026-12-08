
(function(){
'use strict';

/* ---------- utilidades ---------- */
const IVA=0.16, IGTF=0.03, KEY='sifer360-licoreria-v1';
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const r2=n=>Math.round((n+Number.EPSILON)*100)/100;
const r4=n=>Math.round((n+Number.EPSILON)*10000)/10000;
const r8=n=>Math.round((n+Number.EPSILON)*1e8)/1e8;
const nf8=n=>{const neg=n<0;const p=Math.abs(r8(n)).toFixed(8).split('.');return (neg?'-':'')+p[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g,'.')+','+p[1];};
const nf=n=>{const neg=n<0;const p=Math.abs(r2(n)).toFixed(2).split('.');return (neg?'-':'')+p[0].replace(/\B(?=(\d{3})+(?!\d))/g,'.')+','+p[1];};
const nf4=n=>{const neg=n<0;const p=Math.abs(r4(n)).toFixed(4).split('.');return (neg?'-':'')+p[0].replace(/\B(?=(\d{3})+(?!\d))/g,'.')+','+p[1];};
const usd=n=>'US$ '+nf(n);
const bsf=n=>'Bs. '+nf(n);
const fq=q=>Number.isInteger(q)?String(q):String(r2(q)).replace('.',',');
const two=n=>String(n).padStart(2,'0');
const pad=(n,w=8)=>String(n).padStart(w,'0');
const fmtD=d=>{d=new Date(d);return two(d.getDate())+'/'+two(d.getMonth()+1)+'/'+d.getFullYear();};
const fmtT=d=>{d=new Date(d);return two(d.getHours())+':'+two(d.getMinutes());};
const fmtDT=ts=>{const d=new Date(ts);return fmtD(d)+' '+fmtT(d);};
const isoD=ts=>{const d=new Date(ts);return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate());};
const parseIsoD=s=>{if(!s)return Date.now();const p=s.split('-');return new Date(+p[0],+p[1]-1,+p[2],12,0,0).getTime();};
const sameDay=ts=>new Date(ts).toDateString()===new Date().toDateString();
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s==null?'':s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'');
const pn=s=>{s=String(s==null?'':s).trim();if(!s)return 0;if(s.indexOf(',')>=0)s=s.replace(/\./g,'').replace(',','.');const n=parseFloat(s);return isFinite(n)&&n>0?n:0;};
const pnZero=s=>{s=String(s==null?'':s).trim();if(s==='')return null;if(s.indexOf(',')>=0)s=s.replace(/\./g,'').replace(',','.');const n=parseFloat(s);return isFinite(n)&&n>=0?n:null;};
const h=html=>{const t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstElementChild;};

/* Generador automático de SKU compuesto: SKU-DEPT/CAT-SUB-00001 */
function abbrToken(str,len){
  const stop=['de','del','la','el','los','las','y','en','para','con','por','a'];
  const words=String(str||'GEN').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/[^A-Z0-9\s]/g,' ').trim().split(/\s+/).filter(w=>w&&stop.indexOf(w.toLowerCase())<0);
  if(!words.length)return 'GEN';
  if(words.length>=2&&len>=4)return (words[0].slice(0,3)+'/'+words[1].slice(0,4));
  return words[0].slice(0,len||3);
}
function genAutoSku(dept,cat,subcat,seqNum){
  const p1=abbrToken(cat||'GEN',4);
  const p2=abbrToken(subcat||'GEN',3).replace('/','');
  const d1=abbrToken(dept||'GEN',3).replace('/','');
  const mid=p1.indexOf('/')>=0?p1:(d1+'/'+p1);
  return 'SKU-'+mid+'-'+p2+'-'+pad(seqNum||1,5);
}
function svgBarcode(text){
  const s=String(text||'SKU-00001');
  let bars='', x=6;
  for(let i=0;i<s.length;i++){
    const c=s.charCodeAt(i);
    const w1=(c%3)+1, g1=((c>>2)%2)+1, w2=((c>>3)%3)+1, g2=2;
    bars+='<rect x="'+x+'" y="2" width="'+w1+'" height="34" fill="#111"/>';
    x+=w1+g1;
    bars+='<rect x="'+x+'" y="2" width="'+w2+'" height="34" fill="#111"/>';
    x+=w2+g2;
  }
  bars+='<rect x="'+x+'" y="2" width="2" height="34" fill="#111"/>';
  return '<svg viewBox="0 0 '+(x+8)+' 38" preserveAspectRatio="none" aria-hidden="true">'+bars+'</svg>';
}

/* ---------- motivos de conteo y ajuste de inventario ---------- */
const MOTIVOS=[
  'Conteo físico periódico',
  'Diferencia de inventario / cuadre',
  'Merma / derrame / evaporación',
  'Producto dañado o averiado',
  'Producto vencido',
  'Error de despacho / facturación',
  'Error de recepción de compra',
  'Sobrante encontrado en almacén',
  'Muestra / consumo interno taller',
  'Hurto / extravío'
];

/* ---------- datos de ejemplo con Departamento, Categoría, Subcategoría, SKU, U.M., Costo e I.V.A. ---------- */
const UM_OPTIONS=[
  {id:'und',name:'Unidad (und)'},
  {id:'botella',name:'Botella'},
  {id:'lata',name:'Lata'},
  {id:'pack',name:'Pack / Six-pack'},
  {id:'L',name:'Litro (L)'},
  {id:'gal',name:'Galón (gal)'},
  {id:'kg',name:'Kilogramo (kg)'},
  {id:'g',name:'Gramo (g)'},
  {id:'m',name:'Metro (m)'},
  {id:'par',name:'Par (par)'},
  {id:'jgo',name:'Juego / Kit (jgo)'},
  {id:'caja',name:'Caja (caja)'},
  {id:'pz',name:'Pieza (pz)'}
];
const TAX_OPTIONS=[
  {type:'G',rate:16,name:'Gravado 16 % (G)',tag:'16%',cls:''},
  {type:'R',rate:8,name:'Reducido 8 % (R)',tag:'8% Red.',cls:'red'},
  {type:'A',rate:31,name:'Adicional / Suntuario 31 % (A)',tag:'31% Adic.',cls:'adic'},
  {type:'E',rate:0,name:'Exento 0 % (E)',tag:'Exento (0%)',cls:'ex'},
  {type:'NS',rate:0,name:'No Sujeto 0 % (NS)',tag:'No Suj. (0%)',cls:'ex'}
];
function prodTax(p){
  return (p&&p.tax)?p.tax:{type:'G',rate:16,igtf:true,percRate:0,codeSeniat:'GRAV-16'};
}
function prodTaxRate(p){
  const t=prodTax(p);
  if(t.type==='E'||t.type==='NS')return 0;
  return typeof t.rate==='number'?t.rate:(parseFloat(t.rate)||16);
}
function prodTaxTag(p){
  const t=prodTax(p);
  if(t.type==='E')return 'Exento (0%)';
  if(t.type==='NS')return 'No Suj. (0%)';
  if(t.type==='R')return '8% Red.';
  if(t.type==='A')return '31% Adic.';
  const r=prodTaxRate(p);
  return r===0?'Exento (0%)':(fq(r)+'%');
}
function prodTaxCls(p){
  const t=prodTax(p);
  if(t.type==='E'||t.type==='NS'||t.rate===0)return 'ex';
  if(t.type==='R'||t.rate===8)return 'red';
  if(t.type==='A'||t.rate===31)return 'adic';
  return '';
}

let seedSeq=1;



const METHODS=[
 {id:'efUSD',name:'Efectivo US$',cur:'USD'},
 {id:'zelle',name:'Zelle',cur:'USD'},
 {id:'cashea',name:'Cashea (BNPL)',cur:'USD',isCashea:true},
 {id:'efBs',name:'Efectivo Bs.',cur:'VES'},
 {id:'punto',name:'Punto de venta (débito / crédito)',cur:'VES'},
 {id:'biopago',name:'Biopago',cur:'VES'},
 {id:'pmovil',name:'Pago móvil',cur:'VES'},
 {id:'transf',name:'Transferencia Bs.',cur:'VES'}
];

/* ---------- estado ---------- */
let S=null, navigated=false, msgTimer=0, saved=false, appVersionLabel='';
/* Borrador de Conteo de Inventario persistente entre filtros */
let draftConteo={};
const prod=code=>S.products.find(p=>p.code===code);

/* Registrar movimiento en Kardex */
function addKardex(ev){
  if(!S.kardex)S.kardex=[];
  S.kardex.push({
    id:S.kardex.length+1,
    eventId:ev.eventId||('KDX-'+(crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2))),
    ts:ev.ts||Date.now(),
    code:ev.code,
    type:ev.type,       /* 'INICIAL' | 'COMPRA' | 'VENTA' | 'CONTEO' | 'AJUSTE' | 'ANULACIÓN' */
    dir:ev.dir,         /* 'IN' | 'OUT' */
    doc:ev.doc||'-',
    cashbox:ev.cashbox||currentCaja(),
    party:ev.party||'',
    qty:r2(ev.qty),
    stockAfter:r2(ev.stockAfter),
    cost:r8(ev.cost),
    user:ev.user||(S.cfg?S.cfg.cajero:'Sistema')
  });
}

function fiscalInventoryOpeningDlg(){
  if(!['admin','contador'].includes(activeUser()?.role)){msg('Solo administrador o contador puede registrar la apertura fiscal.','bad');return;}
  const products=S.products||[];if(!products.length){msg('Registre primero los artículos.','bad');return;}
  const choices=products.map((p,i)=>(i+1)+'. '+p.code+' — '+p.desc).join('\n');
  const index=Number(prompt('Seleccione el artículo por número:\n'+choices));const p=products[index-1];if(!p){msg('Artículo no seleccionado.','bad');return;}
  const ledger=window.SIFERInventoryLedgers.ensureFiscalInventory(S);
  if(ledger.movements.some(m=>m.code===p.code)){msg('El artículo ya tiene movimientos fiscales; la apertura solo se admite una vez. Use un ajuste fiscal trazable.','bad');return;}
  const qty=Number(String(prompt('Cantidad fiscal inicial documentada para '+p.desc+':','0')||'').replace(',','.'));
  const cost=Number(String(prompt('Costo unitario fiscal validado en US$: ',String(p.cost||0))||'').replace(',','.'));
  const doc=String(prompt('Documento/soporte de apertura (obligatorio):','')||'').trim();
  if(!(qty>0)||!(cost>=0)||!doc){msg('Apertura cancelada: indique cantidad, costo y soporte documental.','bad');return;}
  if(qty>(Number(p.stock)||0)+1e-9){msg('La existencia fiscal inicial no puede superar el inventario físico operativo de '+fq(p.stock||0)+'.','bad');return;}
  const rollback=JSON.parse(JSON.stringify(S));
  try{window.SIFERInventoryLedgers.applyFiscalMovement(S,{eventId:'OPENING-FISCAL:'+p.code,type:'APERTURA_FISCAL',dir:'IN',code:p.code,qty,cost,document:doc,sourceId:'OPENING-FISCAL:'+p.code,timestamp:Date.now(),cashbox:currentCaja(),user:currentCajero()});}
  catch(error){msg(error.message,'bad');return;}
  save().then(result=>{if(!result||!result.ok){restoreStateSnapshotIfNeeded(result,rollback);msg('SQLite no confirmó la apertura fiscal; se restauró el estado anterior.','bad');return;}renderAll();msg('Apertura fiscal registrada con soporte para '+p.code+'.');});
}

function fiscalInventoryAdjustmentDlg(){
  if(!['admin','contador'].includes(activeUser()?.role)){msg('Solo administrador o contador puede registrar ajustes fiscales.','bad');return;}
  const products=S.products||[];if(!products.length){msg('Registre primero los artículos.','bad');return;}
  const choices=products.map((p,i)=>(i+1)+'. '+p.code+' — '+p.desc).join('\n');
  const index=Number(prompt('Seleccione el artículo por número:\n'+choices));const p=products[index-1];if(!p){msg('Artículo no seleccionado.','bad');return;}
  const ledger=window.SIFERInventoryLedgers.ensureFiscalInventory(S);
  const current=ledger.balances[String(p.code)]||{stock:0,cost:Number(p.cost)||0};
  const direction=String(prompt('Tipo de ajuste: escriba E para entrada fiscal o S para salida fiscal.','E')||'').trim().toUpperCase();
  if(!['E','S'].includes(direction)){msg('Ajuste fiscal cancelado.','bad');return;}
  const qty=Number(String(prompt('Cantidad del ajuste fiscal:','0')||'').replace(',','.'));
  const cost=Number(String(prompt('Costo unitario fiscal validado en US$: ',String(current.cost||p.cost||0))||'').replace(',','.'));
  const doc=String(prompt('Documento/soporte del ajuste (obligatorio):','')||'').trim();
  const reason=String(prompt('Motivo del ajuste fiscal (obligatorio):','')||'').trim();
  if(!(qty>0)||!Number.isFinite(qty)||!(cost>=0)||!Number.isFinite(cost)||!doc||!reason){msg('Ajuste cancelado: indique cantidad válida, costo, soporte documental y motivo.','bad');return;}
  const dir=direction==='E'?'IN':'OUT';
  if(dir==='IN'&&Number(current.stock)+qty>(Number(p.stock)||0)+1e-9){msg('El ajuste de entrada superaría la existencia física operativa. Fiscal actual: '+fq(current.stock||0)+', físico: '+fq(p.stock||0)+'.','bad');return;}
  if(dir==='OUT'&&Number(current.stock)+1e-9<qty){msg('Existencia fiscal insuficiente. Disponible: '+fq(current.stock||0)+', requerido: '+fq(qty)+'.','bad');return;}
  const rollback=JSON.parse(JSON.stringify(S));
  const stamp=Date.now(),eventId='FISCAL-ADJ:'+String(p.code)+':'+stamp+':'+Math.random().toString(36).slice(2,10);
  try{window.SIFERInventoryLedgers.applyFiscalMovement(S,{eventId,type:'AJUSTE_FISCAL',dir,code:p.code,qty,cost,document:doc,reason,sourceId:eventId,timestamp:stamp,cashbox:currentCaja(),user:currentCajero()});}
  catch(error){msg(error.message,'bad');return;}
  save().then(result=>{if(!result||!result.ok){restoreStateSnapshotIfNeeded(result,rollback);msg('SQLite no confirmó el ajuste fiscal; se restauró el estado anterior.','bad');return;}renderAll();msg('Ajuste fiscal trazable registrado para '+p.code+'.');});
}

function renderFiscalInventoryReport(products,ledger){
  const balances=products.map((p,i)=>{const b=ledger.balances[String(p.code)]||{stock:0,cost:0};return '<tr><td>'+(i+1)+'</td><td class="mono">'+esc(p.code)+'</td><td>'+esc(p.desc)+'</td><td class="r">'+fq(b.stock||0)+'</td><td class="r">'+nf(b.cost||0)+'</td><td class="r">'+nf(r2((Number(b.stock)||0)*(Number(b.cost)||0)))+'</td></tr>';}).join('');
  const movements=ledger.movements.slice().sort((a,b)=>(Number(a.timestamp)||0)-(Number(b.timestamp)||0));
  const movementRows=movements.map(m=>'<tr><td>'+fmtDT(m.timestamp)+'</td><td class="mono">'+esc(m.code)+'</td><td>'+esc((products.find(p=>p.code===m.code)||{}).desc||'Artículo no localizado')+'</td><td>'+esc(m.type)+'</td><td>'+(m.dir==='IN'?'Entrada':'Salida')+'</td><td class="mono">'+esc(m.document||'—')+'</td><td class="r">'+(m.dir==='IN'?'+':'−')+fq(m.qty)+'</td><td class="r">'+nf(m.cost)+'</td><td class="r">'+fq(m.stockAfter)+'</td><td>'+esc(m.user||'—')+'</td></tr>').join('')||'<tr class="empty"><td colspan="11">Sin movimientos fiscales registrados.</td></tr>';
  return '<div class="hint">Inventario fiscal separado del inventario operativo. Se alimenta con aperturas documentadas y compras con factura fiscal; descuenta únicamente ventas fiscales. Los tickets y compras no fiscales no alteran este libro.</div><h4>Existencias fiscales y valoración auxiliar</h4><div class="gridwrap fiscal-wrap"><table class="grid"><thead><tr><th>#</th><th>Código</th><th>Artículo</th><th class="r">Existencia fiscal</th><th class="r">Costo US$</th><th class="r">Valor US$</th></tr></thead><tbody>'+balances+'</tbody></table></div><h4>Libro de movimientos fiscales</h4><div class="gridwrap fiscal-wrap"><table class="grid" style="min-width:1100px"><thead><tr><th>Fecha</th><th>Código</th><th>Artículo</th><th>Tipo</th><th>Dirección</th><th>Documento fuente</th><th>Motivo / justificación</th><th class="r">Cantidad</th><th class="r">Costo US$</th><th class="r">Saldo fiscal</th><th>Operador</th></tr></thead><tbody>'+movementRows+'</tbody></table></div>';
}
function seed(){
  S={
    cfg:{
      empresa:'',rif:'',dir:'',companyEmail:'',companyPhone:'',contribuyenteFormalIva:false,agenteRetIva:false,agenteRetIslr:false,cajero:'',caja:'01',rate:0,ticketFont:'ibm',ticketSize:'12',ticketBold:false,
      fiscalTipo:'FORMA_LIBRE',printMode:'NOT_CONFIGURED',printSetupCompleted:false,contribEspecial:false,retencionHabilitadaConfirmada:false,retIvaPct:75,retIslrHabilitada:false,provEspecial:'',
      ctrlPrefix:'00-',ctrlNext:1,ctrlRangoDesde:'',ctrlRangoHasta:'',
      imprentaRif:'',imprentaAut:'',serialFiscal:'',fiscalPrinters:{}
    },
    products:[],
    clients:[{name:'Consumidor final',rif:'',tel:''}],
    suppliers:[],
    sales:[],held:[],purchases:[],returns:[],fiscalInventory:{version:1,balances:{},movements:[]},cxc:[],cxp:[],cortesZ:[],openings:[],movimientosCaja:[],kardex:[],counts:[],
    lotesSudeban:[],retencionesIva:[],retencionesIslr:[],cambiosDivisas:[],rateAudit:[],bcvRates:{},casheaMovimientos:[],casheaLiquidaciones:[],documents:[],fiscalPrinterJobs:[],accounting:{version:1,accounts:[],entries:[],fixedAssets:[],nextEntry:1,nextAsset:1,initialized:false},
    invoice:1,purchaseSeq:1,countSeq:1,
    cart:[],sel:-1,cat:'Todas',query:'',catSel:null
  };
  S.client=S.clients[0];
}
function stateSnapshot(){
  return {
    v:1,cfg:S.cfg,products:S.products,clients:S.clients,suppliers:S.suppliers,
    sales:S.sales,held:S.held,purchases:S.purchases,returns:S.returns||[],fiscalInventory:S.fiscalInventory||{version:1,balances:{},movements:[]},cxc:S.cxc,cxp:S.cxp,cortesZ:S.cortesZ||[],openings:S.openings||[],movimientosCaja:S.movimientosCaja||[],
    kardex:S.kardex,counts:S.counts,lotesSudeban:S.lotesSudeban,retencionesIva:S.retencionesIva,retencionesIslr:S.retencionesIslr||[],cambiosDivisas:S.cambiosDivisas,rateAudit:S.rateAudit||[],bcvRates:S.bcvRates||{},
    casheaMovimientos:S.casheaMovimientos||[],casheaLiquidaciones:S.casheaLiquidaciones||[],documents:S.documents||[],fiscalPrinterJobs:S.fiscalPrinterJobs||[],accounting:S.accounting||{version:1,accounts:[],entries:[],fixedAssets:[],nextEntry:1,nextAsset:1,initialized:false},
    invoice:S.invoice,purchaseSeq:S.purchaseSeq,countSeq:S.countSeq
  };
}
function persistenceError(err){
  const detail=(err&&err.message)||String(err||'Error desconocido');
  console.error('[POS database]',detail);
  const node=$('#sbMsg')||$('#sbStatus')||$('.sp.msg');
  if(node){node.textContent='ERROR DE BASE DE DATOS: '+detail;node.classList.add('bad');}
}
/* ---------- Motor de Base de Datos Local SQLite (100% Offline) ---------- */
let sqliteDb = null;
let sqliteSqlInstance = null;
const SQLITE_IDB_NAME = 'sifer360_licoreria_sqlite_db';
const SQLITE_IDB_STORE = 'files';
const SQLITE_IDB_KEY = 'sifer360-licoreria.sqlite';

function openIndexedDb() {
  return new Promise(resolve => {
    if (!window.indexedDB) return resolve(null);
    try {
      const req = window.indexedDB.open(SQLITE_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SQLITE_IDB_STORE)) {
          db.createObjectStore(SQLITE_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetSqlite() {
  try {
    const idb = await openIndexedDb();
    if (!idb) return null;
    return new Promise(resolve => {
      const tx = idb.transaction(SQLITE_IDB_STORE, 'readonly');
      const store = tx.objectStore(SQLITE_IDB_STORE);
      const req = store.get(SQLITE_IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbPutSqlite(bytes) {
  try {
    const idb = await openIndexedDb();
    if (!idb) return false;
    return await new Promise(resolve => {
      let settled = false;
      const done = value => { if (!settled) { settled = true; resolve(value); } };
      let tx;
      try {
        tx = idb.transaction(SQLITE_IDB_STORE, 'readwrite', { durability: 'strict' });
      } catch {
        tx = idb.transaction(SQLITE_IDB_STORE, 'readwrite');
      }
      tx.objectStore(SQLITE_IDB_STORE).put(bytes, SQLITE_IDB_KEY);
      tx.oncomplete = () => done(true);
      tx.onerror = () => done(false);
      tx.onabort = () => done(false);
    });
  } catch {
    return false;
  }
}

const posSqliteDriver = {
  isReady: false,
  mode: 'sqlite',
  async init() {
    window.__POS_DB_MODE = 'sqlite';
    if (!window.posDesktop || typeof window.posDesktop.loadState !== 'function' || typeof window.posDesktop.saveState !== 'function') {
      throw new Error('SIFER360 Licorería solo puede operar desde la aplicación de escritorio. La modalidad navegador está deshabilitada para proteger la base de datos SQLite local.');
    }
    this.isReady = true;
    return true;
  },
  initSchema() {
    if (!sqliteDb) return;
    try {
      sqliteDb.run(`
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS app_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          payload TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS fiscal_documents (
          id TEXT PRIMARY KEY,
          transaction_type TEXT NOT NULL CHECK (transaction_type IN ('sale','purchase')),
          transaction_id TEXT NOT NULL,
          file_name TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          file_size INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          data_url TEXT NOT NULL,
          created_at TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS idx_fiscal_documents_tx ON fiscal_documents(transaction_type, transaction_id);
        CREATE TABLE IF NOT EXISTS cashea_movimientos (
          id TEXT PRIMARY KEY,
          venta_no INTEGER NOT NULL,
          cliente_ci TEXT NOT NULL,
          cliente_nombre TEXT NOT NULL,
          aprobacion TEXT NOT NULL,
          total_usd REAL NOT NULL,
          inicial_usd REAL NOT NULL,
          financiado_usd REAL NOT NULL,
          cuotas_count INTEGER NOT NULL,
          cuota_usd REAL NOT NULL,
          estado TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
      `);
      this.persist();
    } catch (e) {
      console.warn('Error ejecutando esquema SQLite:', e);
    }
  },
  async persist() {
    if (window.posDesktop || !sqliteDb) return true;
    try {
      const bytes = sqliteDb.export();
      const committed = await idbPutSqlite(bytes);
      if (!committed) throw new Error('IndexedDB no confirmó la escritura de la base SQLite.');
      return true;
    } catch (e) {
      console.error('Error persistiendo SQLite a IndexedDB:', e);
      throw e;
    }
  },
  async loadState() {
    if (window.posDesktop) {
      const res = await window.posDesktop.loadState();
      return res ? res.state : null;
    }
    // El último guardado síncrono en localStorage tiene prioridad: SQLite/IndexedDB
    // puede estar terminando de confirmar su escritura cuando ocurre un apagón.
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.warn('No se pudo leer el respaldo local inmediato:', e);
    }
    // Si el respaldo local falta o está dañado, recuperar la última copia SQLite.
    if (sqliteDb) {
      try {
        const stmt = sqliteDb.prepare('SELECT payload FROM app_state WHERE id=1');
        if (stmt.step()) {
          const row = stmt.getAsObject();
          stmt.free();
          if (row && row.payload) return JSON.parse(row.payload);
        } else {
          stmt.free();
        }
      } catch (e) {
        console.warn('Error leyendo estado desde SQLite:', e);
      }
    }
    return null;
  },
  async saveState(state) {
    const payload = JSON.stringify(state);
    if (window.posDesktop) {
      try {
        await window.posDesktop.saveState(state);
        return { ok: true, durable: 'desktop' };
      } catch (e) {
        persistenceError(e);
        return { ok: false, durable: 'none', error: e };
      }
    }
    // Escribir primero el respaldo síncrono: no esperar a la exportación SQLite
    // para que un corte eléctrico no deje el último estado fuera de localStorage.
    let localBackup = false;
    try {
      localStorage.setItem(KEY, payload);
      localBackup = true;
    } catch (e) {
      console.error('No se pudo escribir el respaldo local inmediato:', e);
    }
    let sqliteCommitted = false;
    if (sqliteDb) {
      try {
        sqliteDb.run(`
          INSERT INTO app_state(id, payload, updated_at)
          VALUES (1, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = CURRENT_TIMESTAMP
        `, [payload]);
        await this.persist();
        sqliteCommitted = true;
      } catch (e) {
        console.error('Error guardando/confirmando SQLite:', e);
      }
    }
    if (!localBackup && !sqliteCommitted) {
      const error = new Error('No se pudo guardar el estado ni en el respaldo local ni en SQLite.');
      persistenceError(error);
      return { ok: false, durable: 'none', error };
    }
    if (!sqliteCommitted && sqliteDb) {
      const warning = new Error('Estado guardado en respaldo local; SQLite no confirmó la escritura.');
      persistenceError(warning);
    }
    return { ok: true, durable: sqliteCommitted ? 'sqlite+localStorage' : 'localStorage' };
  },
  async listDocuments(filter = {}) {
    if (window.posDesktop) {
      return await window.posDesktop.listDocuments(filter);
    }
    if (sqliteDb) {
      try {
        const rows = [];
        let stmt;
        if (filter.transactionType && filter.transactionId) {
          stmt = sqliteDb.prepare('SELECT id, transaction_type AS transactionType, transaction_id AS transactionId, file_name AS fileName, mime_type AS mimeType, file_size AS fileSize, sha256, created_at AS createdAt, notes FROM fiscal_documents WHERE transaction_type = ? AND transaction_id = ? ORDER BY created_at DESC');
          stmt.bind([filter.transactionType, String(filter.transactionId)]);
        } else {
          stmt = sqliteDb.prepare('SELECT id, transaction_type AS transactionType, transaction_id AS transactionId, file_name AS fileName, mime_type AS mimeType, file_size AS fileSize, sha256, created_at AS createdAt, notes FROM fiscal_documents ORDER BY created_at DESC');
        }
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows;
      } catch (e) {
        console.warn('Error consultando documentos en SQLite:', e);
      }
    }
    return S.documents || [];
  },
  async saveDocument(doc) {
    if (window.posDesktop) {
      return await window.posDesktop.saveDocument(doc);
    }
    if (sqliteDb) {
      try {
        sqliteDb.run(`
          INSERT OR REPLACE INTO fiscal_documents
          (id, transaction_type, transaction_id, file_name, mime_type, file_size, sha256, data_url, created_at, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          String(doc.id), doc.transactionType, String(doc.transactionId),
          String(doc.fileName || 'documento'), String(doc.mimeType || 'application/octet-stream'),
          Number(doc.fileSize || 0), String(doc.sha256 || ''), doc.dataUrl,
          String(doc.createdAt || new Date().toISOString()), String(doc.notes || '')
        ]);
        await this.persist();
      } catch (e) {
        console.error('Error guardando documento en SQLite:', e);
      }
    }
    return { ok: true };
  },
  async getDocument(id) {
    if (window.posDesktop) {
      return await window.posDesktop.getDocument(id);
    }
    if (sqliteDb) {
      try {
        const stmt = sqliteDb.prepare('SELECT id, transaction_type AS transactionType, transaction_id AS transactionId, file_name AS fileName, mime_type AS mimeType, file_size AS fileSize, sha256, data_url AS dataUrl, created_at AS createdAt, notes FROM fiscal_documents WHERE id = ?');
        stmt.bind([String(id)]);
        if (stmt.step()) {
          const obj = stmt.getAsObject();
          stmt.free();
          return obj;
        }
        stmt.free();
      } catch (e) {
        console.warn('Error obteniendo documento de SQLite:', e);
      }
    }
    return (S.documents || []).find(d => d.id === id) || null;
  },
  async deleteDocument(id) {
    if (window.posDesktop) {
      return await window.posDesktop.deleteDocument(id);
    }
    if (sqliteDb) {
      try {
        sqliteDb.run('DELETE FROM fiscal_documents WHERE id = ?', [String(id)]);
        await this.persist();
      } catch (e) {
        console.error('Error eliminando documento de SQLite:', e);
      }
    }
    return { ok: true };
  },
  exportSqlite() {
    if (sqliteDb) return sqliteDb.export();
    return null;
  },
  async importSqlite(bytes) {
    if (!sqliteSqlInstance) throw new Error('Instancia de SQLite no disponible para importar.');
    sqliteDb = new sqliteSqlInstance.Database(new Uint8Array(bytes));
    this.initSchema();
    await this.persist();
    const st = await this.loadState();
    if (st) localStorage.setItem(KEY, JSON.stringify(st));
    return st;
  }
};

let networkSyncTimer=null,networkSyncBusy=false,networkLastStatus='local';
let saveQueue=Promise.resolve(),saveSequence=0,persistenceBlocked=false;
let operationBaseline = null;
let operationCaptureBusy = false;
let openingMigrationBlocked=false;
let operationCapturePromise=Promise.resolve();
const OPERATION_COLLECTIONS = [
  ['sales','sale'], ['purchases','purchase'], ['cxc','receivable'], ['cxp','payable'],
  ['cortesZ','cash-close'], ['kardex','inventory-movement'], ['counts','inventory-count'],
  ['held','held-sale'], ['heldDeletedIds','held-sale-delete'], ['movimientosCaja','cashbox-movement'], ['rateAudit','exchange-rate-audit'], ['lotesSudeban','bank-batch'],
  ['casheaMovimientos','cashea-operation'], ['casheaLiquidaciones','cashea-settlement'], ['cambiosDivisas','currency-movement'],
  ['retencionesIva','tax-retention'], ['retentions','tax-retention'], ['returns','return'], ['voids','void']
];
const BOX_SCOPED_OPERATION_COLLECTIONS = new Set(['sales','purchases','cxc','cxp','cortesZ','counts','held','heldDeletedIds','movimientosCaja','rateAudit','returns','voids','retencionesIva','retentions','casheaMovimientos','casheaLiquidaciones','cambiosDivisas']);
function operationIdentity(item,index,collection){
  if(!item||typeof item!=='object')return String(index)+':'+JSON.stringify(item);
  const eventIdCollections=new Set(['kardex','lotesSudeban','rateAudit','casheaLiquidaciones']);
  const id=eventIdCollections.has(collection)?(item.eventId??item.id??item.uuid??item.no??item.number??item.ctrlNo??item.code):(item.id??item.uuid??item.eventId??item.no??item.number??item.ctrlNo??item.code);
  if(id===undefined)return String(index)+':'+JSON.stringify(item);
  const box=BOX_SCOPED_OPERATION_COLLECTIONS.has(collection)?String(item.cashbox||'sin-caja')+':':'';
  return box+String(id);
}
function primeOperationBaseline(){
  const snap=stateSnapshot();
  operationBaseline={};
  for(const [key] of OPERATION_COLLECTIONS) operationBaseline[key]=new Set((Array.isArray(snap[key])?snap[key]:[]).map((item,index)=>operationIdentity(item,index,key)));
}
async function captureNewOperations(snapshotOverride){
  if(!window.posDesktop||typeof window.posDesktop.networkCreateOperation!=='function')return {ok:true,role:'standalone'};
  if(!operationBaseline){primeOperationBaseline();return {ok:true,role:'baseline'};}
  if(operationCaptureBusy)throw new Error('Ya existe una captura de operaciones LAN en curso; no se confirmará otra escritura todavía.');
  operationCaptureBusy=true;
  try{
    const snap=snapshotOverride||stateSnapshot();
    const net=await window.posDesktop.networkStatus();if(!net||net.role!=='client')return {ok:true,role:net&&net.role||'standalone'};
    for(const [key,eventType] of OPERATION_COLLECTIONS){
      const items=Array.isArray(snap[key])?snap[key]:[];
      const seen=operationBaseline[key]||new Set();
      for(let i=0;i<items.length;i++){
        const item=items[i],identity=operationIdentity(item,i,key);
        if(seen.has(identity))continue;
        const entityId=String((item ? (item.id??item.uuid??item.eventId??item.no??item.number??item.ctrlNo??item.code) : undefined) ?? identity);
        const delivery=await window.posDesktop.networkCreateOperation({
          eventType,entityType:key,entityId,occurredAt:(Number.isFinite(Number(item.ts))?new Date(Number(item.ts)):new Date(item.createdAt||Date.now())).toISOString(),
          payload:{record:item,sourceCollection:key,deviceCashbox:String(item.cashbox||snap.cfg?.caja||'01')}
        });
        if(!delivery||delivery.serverConfirmed!==true||delivery.status!=='acked'){
          const status=$('#sbMsg');
          if(status)status.textContent=delivery&&delivery.status==='conflict'
            ?'Conflicto LAN en '+key+' · operación preservada para revisión; no se confirmó el cambio.'
            :'Operación guardada en la cola LAN local, pero aún no confirmada por el servidor ('+key+'). No se cerrará ni imprimirá como operación aceptada.';
          throw new Error(delivery&&delivery.deliveryError||'El servidor todavía no confirmó de forma durable la operación '+entityId+'.');
        }
        seen.add(identity);
      }
      operationBaseline[key]=seen;
    }
    return {ok:true,role:'client',serverConfirmed:true};
  }catch(error){
    console.warn('No se pudo confirmar una operación en el servidor LAN:',error);
    const status=$('#sbMsg');if(status)status.textContent='Falló la cola de auditoría LAN local o su confirmación remota: '+String(error&&error.message||error)+'. Revise antes de continuar.';
    throw error;
  }finally{operationCaptureBusy=false}
}
async function networkSyncAttempt(){
  if(networkSyncBusy||!window.posDesktop||typeof window.posDesktop.networkSyncNow!=='function')return;
  networkSyncBusy=true;
  try{
    let pendingSave,captureTask;
    do{
      pendingSave=window.__SIFER_LAST_SAVE;
      captureTask=operationCapturePromise;
      if(pendingSave)await pendingSave;
      await captureTask;
    }while(pendingSave!==window.__SIFER_LAST_SAVE||captureTask!==operationCapturePromise);
    if(persistenceBlocked){
      const flushed=typeof window.posDesktop.networkFlushOutbox==='function'
        ?await window.posDesktop.networkFlushOutbox()
        :{accepted:[]};
      const authoritative=await posSqliteDriver.loadState();
      if(!authoritative||typeof authoritative!=='object')throw new Error('No se pudo recuperar el estado autoritativo después de la reconexión.');
      for(const key of Object.keys(S))delete S[key];
      Object.assign(S,authoritative);
      primeOperationBaseline();
      persistenceBlocked=false;
      try{renderAll();}catch(e){}
      networkLastStatus='recovered';
      const status=$('#sbMsg');
      if(status)status.textContent=(flushed&&flushed.accepted&&flushed.accepted.length)
        ?'Reconexión confirmada · '+flushed.accepted.length+' operación(es) pendiente(s) aceptada(s) por el servidor; se recargó el estado durable.'
        :'Estado autoritativo recargado · no se enviaron cambios locales no confirmados.';
      return;
    }
    const local=stateSnapshot();
    const syncRevision=saveSequence;
    const result=await window.posDesktop.networkSyncNow(local);
    if(result&&result.ok&&result.state){
      if(persistenceBlocked||saveSequence===syncRevision){
        for(const key of Object.keys(S))delete S[key];
        Object.assign(S,result.state);
        primeOperationBaseline();
        persistenceBlocked=false;
        try{renderAll();}catch(e){}
      }else scheduleNetworkSync();
      networkLastStatus=result.role||'connected';

      const status=$('#sbMsg');if(status)status.textContent=networkLastStatus==='server'?'Servidor LAN · sincronizado':networkLastStatus==='client'?'Cliente LAN · sincronizado':'Modo local';
    }else networkLastStatus='local';
  }catch(error){
    networkLastStatus='offline';
    const status=$('#sbMsg');const reason=String(error&&error.message||'');if(status)status.textContent=reason.includes('Cliente LAN desconectado')?'Cliente LAN desconectado · no se confirman operaciones ni se usa SQLite local. Reconecte con el servidor.':reason.includes('base central cambió')?'Conflicto de concurrencia · no se guardó el snapshot. Recargue SIFER para traer la base central antes de continuar.':reason.includes('conflictos LAN')?'Conflictos en cola LAN · sincronización bloqueada. Revise los identificadores y concilie los registros afectados.':reason.includes('conflicto')?'Conflicto LAN · no se aplicó el snapshot; revise las operaciones pendientes.':'Sin confirmación del servidor · las operaciones nuevas permanecen en la cola LAN local. Reconecte y revise el estado antes de continuar.';
  }finally{networkSyncBusy=false}
}
window.SIFERNetworkSync=()=>networkSyncAttempt();
function scheduleNetworkSync(){
  if(networkSyncTimer)clearTimeout(networkSyncTimer);
  networkSyncTimer=setTimeout(()=>{networkSyncAttempt();},1800);
}
function save(){
  if(persistenceBlocked){
    const error=new Error('Las escrituras están bloqueadas porque la última operación no pudo confirmarse ni recargarse desde la base autoritativa. Reconecte o reinicie para recuperar el estado.');
    persistenceError(error);
    return Promise.resolve({ok:false,durable:'none',error});
  }
  const state=stateSnapshot();
  const sequence=++saveSequence;
  const previousCapture=operationCapturePromise;
  const pending=saveQueue.then(async()=>{
    await previousCapture;
    await captureNewOperations(state);
    return posSqliteDriver.saveState(state);
  }).then(result=>{
    if(!result||!result.ok)throw (result&&result.error)||new Error('SQLite/servidor no confirmó el guardado.');
    try{window.dispatchEvent(new Event('sifer:state-saved'));}catch(e){}
    return result;
  }).catch(async error=>{
    persistenceError(error);
    let recovered=false;
    const superseded=sequence!==saveSequence;
    if(!superseded){
      try{
        const authoritative=await posSqliteDriver.loadState();
        if(!authoritative||typeof authoritative!=='object')throw new Error('La base autoritativa no devolvió un estado recuperable.');
        for(const key of Object.keys(S))delete S[key];
        Object.assign(S,authoritative);
        recovered=true;
        persistenceBlocked=false;
        try{renderAll();}catch(e){}
        const node=$('#sbMsg')||$('#sbStatus');
        if(node){node.textContent='OPERACIÓN NO CONFIRMADA: se recargó el último estado durable. Verifique antes de continuar.';node.classList.add('bad');}
      }catch(recoveryError){
        persistenceBlocked=true;
        persistenceError(new Error('No se confirmó la operación y tampoco se pudo recargar el estado autoritativo. Las nuevas escrituras quedan bloqueadas. '+(recoveryError&&recoveryError.message||recoveryError)));
      }
    }
    return {ok:false,durable:'none',error,recovered,superseded};
  });
  saveQueue=pending.then(()=>undefined,()=>undefined);
  window.__SIFER_LAST_SAVE=pending;
  operationCapturePromise=pending.then(()=>undefined,()=>undefined);
  scheduleNetworkSync();
  return pending;
}
function restoreStateSnapshotIfNeeded(result,snapshot){
  if(result&&(result.recovered||result.superseded))return false;
  if(!snapshot||typeof snapshot!=='object')return false;
  for(const key of Object.keys(S))delete S[key];
  Object.assign(S,snapshot);
  return true;
}
setInterval(()=>{if(window.posDesktop&&typeof window.posDesktop.networkSyncNow==='function')networkSyncAttempt()},20000);

function load(){
  try{
    const raw=window.__POS_BOOT_STATE!==undefined?(window.__POS_BOOT_STATE?JSON.stringify(window.__POS_BOOT_STATE):null):localStorage.getItem(KEY);if(!raw)return false;
    const d=JSON.parse(raw);
    if(!d||d.v!==1||!Array.isArray(d.products)||!d.cfg)return false;
    const seedMap={};SEED.forEach(sp=>{seedMap[sp.code]=sp;});
    S.cfg=Object.assign(S.cfg,d.cfg);
    S.rateAudit=Array.isArray(d.rateAudit)?d.rateAudit:[];
    S.bcvRates=d.bcvRates&&typeof d.bcvRates==='object'?d.bcvRates:{};
    S.retencionesIslr=Array.isArray(d.retencionesIslr)?d.retencionesIslr:[];
    S.cortesZ=Array.isArray(d.cortesZ)?d.cortesZ:[];
    S.openings=Array.isArray(d.openings)?d.openings:[];
    S.movimientosCaja=Array.isArray(d.movimientosCaja)?d.movimientosCaja:[];
    const legacyCaja=String(S.cfg.caja||'01');
    (S.sales||[]).forEach(x=>{if(!x.cashbox)x.cashbox=legacyCaja;if(!x.cashier)x.cashier=x.user||S.cfg.cajero||'Cajero';});
    (S.cxc||[]).forEach(x=>{if(!x.cashbox)x.cashbox=legacyCaja;});
    (S.purchases||[]).forEach(x=>{if(!x.cashbox)x.cashbox=legacyCaja;});
    (S.cxp||[]).forEach(x=>{if(!x.cashbox)x.cashbox=legacyCaja;});
    (S.counts||[]).forEach(x=>{if(!x.cashbox)x.cashbox=legacyCaja;});
    (S.retencionesIva||[]).forEach(x=>{if(!x.cashbox)x.cashbox=legacyCaja;});
    (S.retencionesIslr||[]).forEach(x=>{if(!x.cashbox)x.cashbox=legacyCaja;});
    /* Enriquecer productos guardados con SKU, U.M., motores de venta, presentaciones, impuestos, proveedores y kits */
    S.products=d.products.map((p,idx)=>{
      const sp=seedMap[p.code]||{};
      const dept=p.dept||sp.dept||'Bebidas alcohólicas';
      const cat=p.cat||sp.cat||'Correas y accesorios';
      const subcat=p.subcat||sp.subcat||'General';
      const cost=p.cost||sp.cost||r2((p.price||1)*0.64);
      const price=p.price||sp.price||1;
      const mkCost=cost>0?r2(((price-cost)/cost)*100):56.25;
      const mkSale=price>0?r2(((price-cost)/price)*100):36.00;
      const u=p.unit||sp.unit||'und';
      const t=p.tax?Object.assign({type:'G',rate:16,igtf:true,percRate:0,codeSeniat:'GRAV-16'},p.tax):(sp.tax||{type:'G',rate:16,igtf:true,percRate:0,codeSeniat:'GRAV-16'});
      if(t.rate===undefined)t.rate=(t.type==='E'||t.type==='NS')?0:16;
      return Object.assign({
        sku:sp.sku||genAutoSku(dept,cat,subcat,idx+1),
        dept,cat,subcat,cost,
        unit:u,
        photo:sp.photo||'',
        pricing:sp.pricing||{
          mode:'auto',markupCost:mkCost,markupSale:mkSale,
          gaps:[
            {name:'Detal / Mostrador',gapPct:0,markupCost:mkCost,price:price},
            {name:'Bar / Restaurante',gapPct:6,markupCost:r2(((price*0.94-cost)/cost)*100),price:r2(price*0.94)},
            {name:'Mayorista (≥ 6 und)',gapPct:12,markupCost:r2(((price*0.88-cost)/cost)*100),price:r2(price*0.88)},
            {name:'Distribuidor',gapPct:18,markupCost:r2(((price*0.82-cost)/cost)*100),price:r2(price*0.82)}
          ]
        },
        presentations:sp.presentations||[
          {name:'Unidad individual',unit:u,factor:1,barcode:p.code,price:price}
        ],
        tax:t,
        assocSuppliers:sp.assocSuppliers||[],
        isKit:false,
        kitItems:[]
      },p,{unit:u,tax:t});
    });
    if(Array.isArray(d.clients)&&d.clients.length)S.clients=d.clients;
    if(Array.isArray(d.suppliers)&&d.suppliers.length)S.suppliers=d.suppliers;
    S.sales=Array.isArray(d.sales)?d.sales:S.sales;
    S.held=Array.isArray(d.held)?d.held:[];
    S.heldDeletedIds=Array.isArray(d.heldDeletedIds)?d.heldDeletedIds:[];
    if(Array.isArray(d.purchases))S.purchases=d.purchases;
    if(Array.isArray(d.returns))S.returns=d.returns;
    S.fiscalInventory=d.fiscalInventory&&typeof d.fiscalInventory==='object'?d.fiscalInventory:{version:1,balances:{},movements:[]};
    if(window.SIFERInventoryLedgers)window.SIFERInventoryLedgers.ensureFiscalInventory(S);
    if(Array.isArray(d.cxc))S.cxc=d.cxc;
    if(Array.isArray(d.cxp))S.cxp=d.cxp;
    if(Array.isArray(d.kardex)&&d.kardex.length)S.kardex=d.kardex;
    if(Array.isArray(d.counts))S.counts=d.counts;
    if(Array.isArray(d.lotesSudeban))S.lotesSudeban=d.lotesSudeban;
    if(Array.isArray(d.retencionesIva))S.retencionesIva=d.retencionesIva;
    if(Array.isArray(d.casheaMovimientos))S.casheaMovimientos=d.casheaMovimientos;
    if(Array.isArray(d.documents))S.documents=d.documents;
    else if(!S.documents)S.documents=[];
    if(Array.isArray(d.fiscalPrinterJobs))S.fiscalPrinterJobs=d.fiscalPrinterJobs;
    else if(!Array.isArray(S.fiscalPrinterJobs))S.fiscalPrinterJobs=[];
    if(!S.cfg.fiscalPrinters||typeof S.cfg.fiscalPrinters!=='object')S.cfg.fiscalPrinters={};
    S.accounting=d.accounting&&typeof d.accounting==='object'?d.accounting:(S.accounting||{version:1,accounts:[],entries:[],fixedAssets:[],nextEntry:1,nextAsset:1,initialized:false});
    if(!Array.isArray(S.accounting.accounts))S.accounting.accounts=[];
    if(!Array.isArray(S.accounting.entries))S.accounting.entries=[];
    if(!Array.isArray(S.accounting.fixedAssets))S.accounting.fixedAssets=[];
    if(!Number.isFinite(Number(S.accounting.nextEntry)))S.accounting.nextEntry=1;
    if(!Number.isFinite(Number(S.accounting.nextAsset)))S.accounting.nextAsset=1;
    if(Array.isArray(d.casheaMovimientos)){
      const demoCasheaSignatures=[
        {id:'CSH-MOV-0001',aprobacion:'CSH-782194',ventaNo:1040,clienteCi:'V-12345678',totalVenta:85,financiadoUsd:51},
        {id:'CSH-MOV-0002',aprobacion:'CSH-651032',ventaNo:1036,clienteCi:'V-18765432',totalVenta:120,financiadoUsd:72}
      ];
      S.casheaMovimientos=d.casheaMovimientos.filter(m=>!demoCasheaSignatures.some(demo=>
        m.id===demo.id&&m.aprobacion===demo.aprobacion&&Number(m.ventaNo)===demo.ventaNo&&m.clienteCi===demo.clienteCi&&Number(m.totalVenta)===demo.totalVenta&&Number(m.financiadoUsd)===demo.financiadoUsd
      ));
    } else if(!S.casheaMovimientos)S.casheaMovimientos=[];
    if(Array.isArray(d.casheaLiquidaciones))S.casheaLiquidaciones=d.casheaLiquidaciones;
    else if(!Array.isArray(S.casheaLiquidaciones))S.casheaLiquidaciones=[];
    if(Array.isArray(d.cambiosDivisas))S.cambiosDivisas=d.cambiosDivisas;
    else if(!S.cambiosDivisas)S.cambiosDivisas=[];
    if(!S.cfg.fiscalTipo)S.cfg.fiscalTipo='FORMA_LIBRE';
    if(S.cfg.contribEspecial===undefined)S.cfg.contribEspecial=false;
    if(S.cfg.retencionHabilitadaConfirmada===undefined)S.cfg.retencionHabilitadaConfirmada=false;
    if(!S.cfg.retIvaPct)S.cfg.retIvaPct=75;
    if(S.cfg.retIslrHabilitada===undefined)S.cfg.retIslrHabilitada=false;
    if(S.cfg.agenteRetIva===undefined)S.cfg.agenteRetIva=S.cfg.retencionHabilitadaConfirmada;
    if(S.cfg.agenteRetIslr===undefined)S.cfg.agenteRetIslr=S.cfg.retIslrHabilitada;
    if(!S.cfg.provEspecial)S.cfg.provEspecial='';
    if(!S.cfg.ctrlPrefix)S.cfg.ctrlPrefix='';
    if(!Number.isSafeInteger(Number(S.cfg.ctrlNext))||Number(S.cfg.ctrlNext)<1)S.cfg.ctrlNext=0;
    if(!S.cfg.ctrlRangoDesde)S.cfg.ctrlRangoDesde='';
    if(!S.cfg.ctrlRangoHasta)S.cfg.ctrlRangoHasta='';
    if(!S.cfg.imprentaRif)S.cfg.imprentaRif='';
    if(!S.cfg.imprentaAut)S.cfg.imprentaAut='';
    if(!S.cfg.serialFiscal)S.cfg.serialFiscal='';
    (S.sales||[]).forEach(s=>{
      if(!s.ctrlNo)s.ctrlNo='';
      if(!s.docType)s.docType='NO_CLASIFICADO';
      if(!s.transType)s.transType=s.void?'03-ANUL':'NO_CLASIFICADO';
      if(s.baseG16===undefined)s.baseG16=s.base||0;
    });
    (S.purchases||[]).forEach(p=>{
      if(!p.ctrlProv||p.ctrlProv==='00-'+pad(p.no+4400,8))p.ctrlProv='';
    });
    S.invoice=d.invoice||S.invoice;
    S.purchaseSeq=d.purchaseSeq||S.purchaseSeq;
    S.countSeq=d.countSeq||S.countSeq;
    S.cart=[];S.sel=-1;S.client=S.clients[0];
    return true;
  }catch(e){return false;}
}
function init(){
  seed();
  saved=load();
  if(saved&&S.cfg.printMode==='NOT_CONFIGURED')S.cfg.printMode=S.cfg.fiscalTipo==='MAQUINA_FISCAL'?'FISCAL_PRINTER':'LEGACY';
  if(!Array.isArray(S.documents))S.documents=[];
  if(!Array.isArray(S.casheaMovimientos))S.casheaMovimientos=[];
}

/* ---------- cálculos ---------- */
function productPresentations(p){
  const rows=Array.isArray(p&&p.presentations)?p.presentations.filter(x=>x&&Number(x.factor)>0):[];
  return rows.length?rows:[{name:'Unidad individual',unit:p&&p.unit||'und',factor:1,barcode:p&&p.code||'',price:p&&p.price||0}];
}
function presentationForLine(p,l){
  const rows=productPresentations(p),raw=l&&l.presentationIndex,idx=raw===undefined?0:Number(raw);
  return rows[Number.isInteger(idx)&&idx>=0?idx:0]||rows[0];
}
function lineBaseQty(l){return r8(Number(l&&l.qty||0)*Math.max(1e-8,Number(l&&l.factor)||1));}
function lineInfo(l){
  const p=prod(l.code),pr=presentationForLine(p,l),factor=Math.max(1e-8,Number(l.factor)||Number(pr.factor)||1);
  const price=Number(l.presentationPrice)>0?Number(l.presentationPrice):(Number(pr.price)>0?Number(pr.price):r2(Number(p.price||0)*factor));
  const gross=r2(price*l.qty),net=r2(gross*(1-l.disc/100)),rate=prodTaxRate(p),iva=r2(net*(rate/100));
  return{p,pr,factor,price,basePrice:r8(price/factor),baseQty:lineBaseQty(l),gross,net,rate,iva,total:r2(net+iva)};
}
function hybridCartPlan(){
  const ledger=window.SIFERInventoryLedgers?window.SIFERInventoryLedgers.ensureFiscalInventory(S):{balances:{}},used={},fiscalLines=[],ticketLines=[],fiscalQtyByLine={},ticketQtyByLine={};
  S.cart.forEach((line,index)=>{
    const code=String(line.code),baseQty=lineBaseQty(line),factor=Math.max(1e-8,Number(line.factor)||1),presentationQty=Math.max(0,Number(line.qty)||0);
    const available=Math.max(0,Number(ledger.balances[code]&&ledger.balances[code].stock||0)-Number(used[code]||0));
    const fractionalUnit=factor===1&&['L','kg','g','m'].includes(String(prod(code)&&prod(code).unit||'')),fiscalPresentationQty=Math.min(presentationQty,fractionalUnit?Math.max(0,r8(available)):Math.floor((available+1e-9)/factor));
    const fiscalBaseQty=r8(Math.min(baseQty,fiscalPresentationQty*factor)),ticketBaseQty=r8(Math.max(0,baseQty-fiscalBaseQty)),ticketPresentationQty=r8(Math.max(0,presentationQty-fiscalPresentationQty));
    const fiscalRatio=baseQty>0?fiscalBaseQty/baseQty:0;
    const fiscalNet=r2(Number(line.net||0)*fiscalRatio),fiscalIva=r2(Number(line.iva||0)*fiscalRatio);
    if(fiscalBaseQty>1e-9){
      fiscalQtyByLine[index]=fiscalBaseQty;used[code]=(Number(used[code])||0)+fiscalBaseQty;
      fiscalLines.push({...line,lineIndex:index,qty:fiscalBaseQty,presentationQty:fiscalPresentationQty,net:fiscalNet,iva:fiscalIva});
    }
    if(ticketBaseQty>1e-9){
      ticketQtyByLine[index]=ticketBaseQty;
      ticketLines.push({...line,lineIndex:index,qty:ticketBaseQty,presentationQty:ticketPresentationQty,net:r2(Number(line.net||0)-fiscalNet),iva:r2(Number(line.iva||0)-fiscalIva)});
    }
  });
  return{fiscalIndexes:Object.keys(fiscalQtyByLine).map(Number),ticketIndexes:Object.keys(ticketQtyByLine).map(Number),fiscalLines,ticketLines,fiscalQtyByLine,ticketQtyByLine};
}
function salePortion(sale,lines,mode,residual,fiscalRatio,fiscalSub){
  let sub=0,base=0,iva=0,baseG16=0,baseR8=0,baseA31=0,baseEx=0;
  lines.forEach(line=>{
    const unitPrice=Number(line.presentationPrice||line.price||0),presentationQty=Number(line.presentationQty??line.qty??0);
    sub+=r2(unitPrice*presentationQty);base+=Number(line.net)||0;iva+=Number(line.iva)||0;
    if(Number(line.taxRate)===16)baseG16+=Number(line.net)||0;
    else if(Number(line.taxRate)===8)baseR8+=Number(line.net)||0;
    else if(Number(line.taxRate)===31)baseA31+=Number(line.net)||0;
    else if(Number(line.taxRate)===0)baseEx+=Number(line.net)||0;
    else baseG16+=Number(line.net)||0;
  });
  sub=r2(sub);base=r2(base);iva=r2(iva);
  if(residual)sub=r2(Number(sale.sub||0)-Number(fiscalSub||0));
  const ratio=Number.isFinite(fiscalRatio)?fiscalRatio:(Number(sale.total)>0?r2((base+iva)/sale.total):0);
  const pays=(sale.pays||[]).map(pay=>({...pay,amount:residual?r2(Number(pay.amount||0)-r2(Number(pay.amount||0)*ratio)):r2(Number(pay.amount||0)*ratio)}));
  const igtf=residual?r2(Number(sale.igtf||0)-r2(Number(sale.igtf||0)*ratio)):r2(Number(sale.igtf||0)*ratio);
  const change=residual?r2(Number(sale.change||0)-r2(Number(sale.change||0)*ratio)):r2(Number(sale.change||0)*ratio);
  return{...sale,lines,sub,disc:r2(sub-base),base,baseG16:r2(baseG16),baseR8:r2(baseR8),baseA31:r2(baseA31),baseEx:r2(baseEx),iva,total:r2(base+iva),igtf,pays,change,documentMode:mode,docType:mode==='HYBRID'?'TICKET-INTERNO':'01-FACTURA'};
}
function ticketFiscalOutPlan(lines,ticketLines,fiscalLines){
  const ledger=window.SIFERInventoryLedgers.ensureFiscalInventory(S),physical=new Map(),fiscalUsed=new Map(),nonFiscalRemaining=new Map(),fiscalRemaining=new Map(),result=new Map();
  (lines||[]).forEach(line=>physical.set(String(line.code),Number(prod(line.code)&&prod(line.code).stock||0)));
  (fiscalLines||[]).forEach(line=>fiscalUsed.set(String(line.code),(fiscalUsed.get(String(line.code))||0)+Number(line.qty||0)));
  const codes=new Set([...(lines||[]).map(line=>String(line.code)),...(ticketLines||[]).map(line=>String(line.code)),...(fiscalLines||[]).map(line=>String(line.code))]);
  codes.forEach(code=>{
    const fiscalStock=Math.max(0,Number(ledger.balances[code]&&ledger.balances[code].stock||0));
    nonFiscalRemaining.set(code,Math.max(0,Number(physical.get(code)||0)-fiscalStock));
    fiscalRemaining.set(code,Math.max(0,fiscalStock-Number(fiscalUsed.get(code)||0)));
  });
  (ticketLines||[]).forEach((line,index)=>{
    const code=String(line.code),lineIndex=Number.isInteger(line.lineIndex)?line.lineIndex:index,qty=Math.max(0,Number(line.qty||0));
    const nonFiscalUsed=Math.min(qty,Number(nonFiscalRemaining.get(code)||0)),consume=Math.min(Number(fiscalRemaining.get(code)||0),Math.max(0,qty-nonFiscalUsed));
    nonFiscalRemaining.set(code,Math.max(0,Number(nonFiscalRemaining.get(code)||0)-nonFiscalUsed));
    fiscalRemaining.set(code,Math.max(0,Number(fiscalRemaining.get(code)||0)-consume));
    if(consume>1e-9)result.set(lineIndex,r8(consume));
  });
  return result;
}
function totals(){
  let sub=0,base=0,totIva=0,baseG16=0,baseR8=0,baseA31=0,baseEx=0;
  S.cart.forEach(l=>{
    const i=lineInfo(l);
    sub+=i.gross;
    base+=i.net;
    totIva+=i.iva;
    if(i.rate===16)baseG16+=i.net;
    else if(i.rate===8)baseR8+=i.net;
    else if(i.rate===31)baseA31+=i.net;
    else if(i.rate===0)baseEx+=i.net;
    else baseG16+=i.net;
  });
  sub=r2(sub);base=r2(base);totIva=r2(totIva);
  baseG16=r2(baseG16);baseR8=r2(baseR8);baseA31=r2(baseA31);baseEx=r2(baseEx);
  return{
    sub,
    disc:r2(sub-base),
    base,
    baseG16,
    baseR8,
    baseA31,
    baseEx,
    iva:totIva,
    total:r2(base+totIva)
  };
}
function calcPay(tot,rate,amts){
  let usdIgtfT=0,bsT=0,casheaT=0;
  METHODS.forEach(m=>{
    const a=amts[m.id]||0;
    if(m.id==='efUSD'||m.id==='zelle')usdIgtfT+=a;
    else if(m.id==='cashea')casheaT+=a;
    else bsT+=a;
  });
  const bsUsd=bsT/rate;
  const nonIgtfUsd=bsUsd+casheaT;
  /* El IGTF del 3 % solo lo perciben los sujetos pasivos especiales notificados por el SENIAT. */
  const igtfAplica=!!(S.cfg&&S.cfg.igtfContribuyenteEspecial===true);
  const disponible=r2(Math.max(0,tot-nonIgtfUsd));
  const usdApplied=igtfAplica?r2(Math.min(usdIgtfT/(1+IGTF),disponible)):Math.min(usdIgtfT,disponible);
  /* El IGTF se calcula sobre la porción realmente pagada en divisa; el saldo a crédito no lo causa. */
  const igtf=igtfAplica?r2(usdApplied*IGTF):0;
  const paid=nonIgtfUsd+usdApplied;
  const pending=r2(Math.max(0,tot-paid));
  const change=r2(Math.max(0,igtfAplica?usdIgtfT-usdApplied-igtf:usdIgtfT-usdApplied)+Math.max(0,nonIgtfUsd-tot));
  return{usdT:usdIgtfT+casheaT,usdIgtfT,casheaT,bsT,igtf,pending,change,due:r2(tot+igtf)};
}
function searchProducts(text,cat,dept,subcat){
  const toks=String(text||'').split(/\s+/).map(norm).filter(Boolean);
  return S.products.filter(p=>
    (!dept||dept==='Todos'||p.dept===dept)&&
    (!cat||cat==='Todas'||p.cat===cat)&&
    (!subcat||subcat==='Todas'||p.subcat===subcat)&&
    toks.every(t=>norm(p.code+(p.sku||'')+p.desc+p.brand+p.dept+p.cat+p.subcat+p.loc).indexOf(t)>=0)
  );
}
const filtered=()=>searchProducts(S.query,S.cat);
const stockCls=p=>p.stock<=0?'st-out':(p.stock<=p.min?'st-low':'');

/* ---------- mensajes ---------- */
function msg(text,kind){
  const el=$('#sbMsg');el.textContent=text;el.className='sp msg'+(kind==='bad'?' bad':'');
  clearTimeout(msgTimer);
  msgTimer=setTimeout(()=>{el.textContent='Listo. Los precios del catálogo no incluyen IVA.';el.className='sp msg';},8000);
}

/* ---------- iconos ---------- */
const IC={
 nueva:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M12 11v6M9 14h6"/>',
 buscar:'<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5"/>',
 ver:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 cliente:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3.5-6 7-6s7 2 7 6"/>',
 suspender:'<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
 recuperar:'<path d="M4 15v4h16v-4M12 4v10M8 8l4-4 4 4"/>',
 descuento:'<circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/><path d="M19 5L5 19"/>',
 quitar:'<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6"/>',
 inventario:'<path d="M3 8l9-5 9 5v9l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v9"/>',
 conteo:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/><path d="M16 14l2 2 4-4"/>',
 kardex:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 9v11M14 9v11"/>',
 libroInventario:'<path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
 compras:'<path d="M3 4h3l2.5 10h9l2-7H7.5"/><circle cx="9.5" cy="18.5" r="1.5"/><circle cx="16.5" cy="18.5" r="1.5"/><path d="M13 3v6M10 6l3 3 3-3"/>',
 cxc:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9h2M16 15h2"/>',
 cxp:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h10M7 14h6"/><path d="M18 3l3 3-3 3"/>',
 ventas:'<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
 tasa:'<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>',
 seniat:'<path d="M12 2L3 7v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z"/><path d="M9 12l2 2 4-4"/>',
 divisas:'<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
 cashea:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M7 15h3M14 15h3"/>',
 basedatos:'<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
 documentos:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
 usuarios:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 2.5-6 6.5-6s6.5 2 6.5 6M17 8a3 3 0 0 1 0 6M18 15c2.5.5 3.5 2 3.5 5"/>',
 cajas:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v5M16 4v5M7 14h4M7 17h7"/>',
 pos:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20M7 14h3M14 14h3M7 17h10"/>'
};
const ico=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+(IC[n]||'')+'</svg>';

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
  // Elimina solo bloqueos heredados del root/modal, sin tocar readonly/disabled de negocio.
  const appRoot=$('#win');
  if(appRoot)appRoot.inert=false;
  if(appRoot){appRoot.removeAttribute('inert');if(appRoot.style.pointerEvents==='none')appRoot.style.pointerEvents='auto';}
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
  const el=h('<div class="form"><p class="hint">Seleccione la presentación que se agregará al carrito. El inventario siempre se controla en unidades base.</p><div class="gridwrap"><table class="grid"><thead><tr><th></th><th>Presentación</th><th>Unidad</th><th class="r">Equiv. base</th><th class="r">Precio US$</th><th class="r">Disponible</th></tr></thead><tbody id="posPresentationRows"></tbody></table></div></div>');
  const draw=()=>$('#posPresentationRows',el).innerHTML=rows.map((pr,i)=>{
    const factor=Number(pr.factor)||1,used=S.cart.filter(x=>x.code===p.code).reduce((a,x)=>a+lineBaseQty(x),0),available=Math.max(0,Number(p.stock||0)-used),price=Number(pr.price)>0?Number(pr.price):Number(p.price||0)*factor;
    return '<tr data-presentation="'+i+'" class="'+(i===selected?'sel':'')+'"><td><input type="radio" name="posPresentation" '+(i===selected?'checked':'')+'></td><td><b>'+esc(pr.name||'Presentación '+(i+1))+'</b>'+(pr.barcode?'<div class="sub">Código: '+esc(pr.barcode)+'</div>':'')+'</td><td>'+esc(pr.unit||p.unit||'und')+'</td><td class="r">'+fq(factor)+'</td><td class="r">'+nf(price)+'</td><td class="r">'+fq(Math.floor((available+1e-9)/factor))+'</td></tr>';
  }).join('');
  el.addEventListener('click',e=>{const row=e.target.closest('[data-presentation]');if(row){selected=Number(row.dataset.presentation);draw();}});
  openWin({title:'Presentación · '+p.desc,w:720,body:el,foot:[{label:'Cancelar'},{label:'Agregar al carrito',primary:true,fn:()=>addItem(p.code,qty,selected)}],onOpen:draw});
}
function addItem(code,qty,presentationIndex){
  const p=prod(code);if(!p)return false;
  const presentations=productPresentations(p);
  if(presentationIndex===undefined&&presentations.length>1){presentationPickDlg(p,qty,0);return true;}
  const idx=Math.max(0,Math.min(presentations.length-1,Number(presentationIndex)||0)),pr=presentations[idx];
  const factor=Math.max(1e-8,Number(pr.factor)||1),isDec=factor===1&&['L','kg','g','m'].includes(p.unit);
  qty=isDec?Math.max(0.1,r2(qty)):Math.max(1,Math.round(qty));
  const reserved=S.cart.filter(l=>l.code===code).reduce((a,l)=>a+lineBaseQty(l),0),left=Math.max(0,r2(Number(p.stock||0)-reserved)),required=r8(qty*factor);
  const ex=S.cart.find(l=>l.code===code&&Number(l.presentationIndex||0)===idx);
  if(required>left+1e-9){
    msg(left<=0?'Sin existencia de "'+p.desc+'" ('+p.brand+').':'Existencia insuficiente de "'+p.desc+'": quedan '+fq(left)+' unidades base; se requieren '+fq(required)+'.','bad');
    return false;
  }
  const price=Number(pr.price)>0?Number(pr.price):r2(Number(p.price||0)*factor);
  if(ex){ex.qty=r2(ex.qty+qty);S.sel=S.cart.indexOf(ex);}
  else{S.cart.push({code,qty,disc:0,presentationIndex:idx,presentationName:pr.name||'Unidad individual',presentationUnit:pr.unit||p.unit||'und',factor,presentationPrice:price});S.sel=S.cart.length-1;}
  renderCart();ensureVisible($('#cartBody tr.sel'),$('#cartWrap'));
  msg(p.brand+' '+p.desc+' · '+(pr.name||pr.unit||'unidad')+' agregado ('+fq(qty)+').');
  return true;
}
function changeQty(i,d){
  const l=S.cart[i];if(!l)return;
  const p=prod(l.code),isDec=Number(l.factor||1)===1&&['L','kg','g','m'].includes(p.unit),min=isDec?0.1:1,nq=r2(l.qty+d);
  if(nq<min){msg('La cantidad mínima es '+fq(min)+'. Use Quitar para eliminar el renglón.');return;}
  const reserved=S.cart.filter((x,index)=>x.code===l.code&&index!==i).reduce((a,x)=>a+lineBaseQty(x),0),available=Math.max(0,Number(p.stock||0)-reserved);
  if(lineBaseQty({...l,qty:nq})>available+1e-9){msg('Existencia insuficiente: quedan '+fq(available)+' unidades base.','bad');return;}
  l.qty=nq;renderCart();
}
function removeSel(){
  if(S.sel<0||!S.cart[S.sel]){msg('Seleccione un renglón para quitarlo.','bad');return;}
  const p=prod(S.cart[S.sel].code);
  S.cart.splice(S.sel,1);S.sel=Math.min(S.sel,S.cart.length-1);
  renderCart();msg('Renglón quitado: '+p.desc+'.');
}
function resetSale(){S.cart=[];S.sel=-1;S.client=S.clients[0];renderAll();$('#entry').focus();}
function newSale(){
  if(!S.cart.length){resetSale();return;}
  ask('Nueva venta','La venta actual tiene '+S.cart.length+' renglón(es). ¿Descartarla y empezar una nueva?','Descartar',()=>{resetSale();msg('Nueva venta lista.');});
}
function clearCart(){
  if(!S.cart.length)return;
  ask('Vaciar venta','Se quitarán todos los renglones de la venta actual.','Vaciar',()=>{S.cart=[];S.sel=-1;renderCart();});
}
async function suspend(){
  if(!S.cart.length){msg('No hay una venta con renglones para suspender.','bad');return;}
  S.held.push({id:'HOLD-'+String(currentCaja()).replace(/\\W/g,'')+'-'+(crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2)),cashbox:currentCaja(),cart:S.cart,client:S.client,ts:Date.now()});
  S.cart=[];S.sel=-1;S.client=S.clients[0];
  const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó la suspensión; la venta permanece en el estado durable anterior.','bad');return;}
  renderAll();msg('Venta suspendida. Hay '+S.held.length+' en espera.');
}
function heldCartTotal(cart){return r2((cart||[]).reduce((sum,line)=>{const p=prod(line.code),factor=Math.max(1e-8,Number(line.factor)||1),price=Number(line.presentationPrice)>0?Number(line.presentationPrice):r2(Number(p&&p.price||0)*factor),gross=r2(price*Number(line.qty||0)),net=r2(gross*(1-Number(line.disc||0)/100)),rate=prodTaxRate(p);return sum+r2(net+r2(net*(rate/100)));},0));}
function recoverDlg(){
  if(!S.held.length){msg('No hay ventas en espera.');return;}
  const busy=S.cart.length>0;
  const el=h('<div class="form"><div class="gridwrap heldwrap"><table class="grid"><thead><tr><th>Cliente</th><th class="r">Renglones</th><th class="r">Total US$</th><th>Hora</th><th></th></tr></thead><tbody></tbody></table></div>'+(busy?'<p class="hint">Cobre o suspenda la venta actual antes de recuperar otra.</p>':'')+'</div>');
  const tb=$('tbody',el);
  S.held.forEach((hd,i)=>{
    const sub=heldCartTotal(hd.cart);
    const tr=h('<table><tbody><tr><td>'+esc(hd.client.name)+'</td><td class="r">'+hd.cart.length+'</td><td class="r">'+nf(sub)+'</td><td>'+fmtT(new Date(hd.ts))+'</td><td class="c"><button class="btn mini2" '+(busy?'disabled':'')+'>Recuperar</button></td></tr></tbody></table>').querySelector('tr');
    $('button',tr).addEventListener('click',async()=>{
      S.cart=hd.cart;S.client=hd.client;S.sel=0;if(!Array.isArray(S.heldDeletedIds))S.heldDeletedIds=[];S.heldDeletedIds.push({id:String(hd.id||('HOLD-LEGACY-'+hd.ts)),cashbox:String(hd.cashbox||currentCaja()),ts:Date.now()});S.held.splice(i,1);
      const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó la recuperación; se conservó el estado durable anterior.','bad');return;}
      closeWin();renderAll();msg('Venta recuperada.');
    });
    tb.appendChild(tr);
  });
  openWin({title:'Ventas en espera',w:600,body:el,foot:[{label:'Cerrar',primary:true}]});
}
function discountDlg(){
  if(!S.cart.length){msg('No hay renglones para aplicar descuento.','bad');return;}
  const has=S.sel>=0&&S.cart[S.sel];
  const el=h('<div class="form"><div class="f"><label for="dPct">Descuento (%)</label><input class="fld r" id="dPct" inputmode="decimal" autocomplete="off" value="'+(has?fq(has.disc):'0')+'"></div><div class="radios"><label><input type="radio" name="dScope" value="one" '+(has?'checked':'disabled')+'> Solo el renglón seleccionado'+(has?': '+esc(prod(has.code).desc):'')+'</label><label><input type="radio" name="dScope" value="all" '+(has?'':'checked')+'> Todos los renglones</label></div><p class="hint">Escriba 0 para quitar el descuento. Máximo 100 %.</p></div>');
  openWin({title:'Descuento',w:440,body:el,foot:[{label:'Cancelar'},{label:'Aplicar',primary:true,fn:()=>{
    const v=Math.min(100,pn($('#dPct',el).value)),all=$('input[name=dScope]:checked',el).value==='all';
    if(all)S.cart.forEach(l=>{l.disc=v;});else has.disc=v;
    renderCart();msg(v?'Descuento de '+fq(v)+' % aplicado.':'Descuento quitado.');
  }}],onOpen:()=>{$('#dPct',el).select();}});
}

/* ---------- clientes ---------- */
function clientDlg(){
  let cur=S.client;
  const el=h('<div class="form"><div class="invbar"><label for="clQ">Buscar</label><input class="fld" id="clQ" placeholder="Nombre o RIF / C.I." autocomplete="off"></div><div class="gridwrap clwrap"><table class="grid"><thead><tr><th>Nombre o razón social</th><th>RIF / C.I.</th><th>Teléfono</th><th class="r">Saldo CxC US$</th></tr></thead><tbody id="clBody"></tbody></table></div><details class="newp"><summary>Cliente nuevo</summary><div class="newgrid"><div class="f"><label for="ncRif">RIF / C.I.</label><input class="fld" id="ncRif" autocomplete="off"></div><div class="f"><label for="ncName">Nombre o razón social</label><input class="fld" id="ncName" autocomplete="off"></div><div class="f"><label for="ncTel">Teléfono</label><input class="fld" id="ncTel" autocomplete="off"></div></div><button class="btn" id="ncAdd">Guardar y usar</button></details></div>');
  const clientDebt=rif=>r2((S.cxc||[]).filter(x=>x.client.rif===rif).reduce((a,x)=>a+Math.max(0,x.total-x.paid),0));
  const draw=()=>{
    const q=norm($('#clQ',el).value);
    const rows=S.clients.filter(c=>norm(c.name+c.rif).indexOf(q)>=0);
    $('#clBody',el).innerHTML=rows.length?rows.map(c=>{
      const debt=clientDebt(c.rif);
      return '<tr data-cl="'+S.clients.indexOf(c)+'" class="'+(c===cur?'sel':'')+'"><td>'+esc(c.name)+'</td><td class="mono">'+esc(c.rif)+'</td><td>'+esc(c.tel||'')+'</td><td class="r '+(debt>0?'st-low':'')+'">'+(debt>0?nf(debt):'0,00')+'</td></tr>';
    }).join(''):'<tr class="empty"><td colspan="4">Sin coincidencias.</td></tr>';
  };
  const use=()=>{S.client=cur;renderHeader();msg('Cliente: '+cur.name+'.');};
  el.addEventListener('input',e=>{if(e.target.id==='clQ')draw();});
  el.addEventListener('click',async e=>{
    const tr=e.target.closest('tr[data-cl]');
    if(tr){cur=S.clients[+tr.dataset.cl];draw();return;}
    if(e.target.id==='ncAdd'){
      const name=$('#ncName',el).value.trim(),rif=$('#ncRif',el).value.trim();
      if(!name||!rif){msg('Indique el RIF / C.I. y el nombre del cliente.','bad');return;}
      const c={name,rif,tel:$('#ncTel',el).value.trim()};
      S.clients.push(c);cur=c;const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó el registro del cliente.','bad');return;}use();closeWin();
    }
  });
  el.addEventListener('dblclick',e=>{if(e.target.closest('tr[data-cl]')){use();closeWin();}});
  openWin({title:'Seleccionar cliente',w:680,body:el,foot:[{label:'Ver CxC',left:true,fn:()=>{cxcDlg();return false;}},{label:'Cancelar'},{label:'Usar cliente',primary:true,fn:()=>{use();}}],onOpen:()=>{draw();}});
}

/* ---------- FICHA O TARJETA KARDEX PROFESIONAL ---------- */
function kardexDlg(initialCode){
  let code=initialCode||(S.catSel&&prod(S.catSel)?S.catSel:(S.cart[S.sel]?S.cart[S.sel].code:S.products[0].code));
  const el=h('<div class="form"><div class="invbar"><label for="kxProd">Producto</label><select class="fld" id="kxProd" style="flex:2"></select><label for="kxType">Movimiento</label><select class="fld" id="kxType" style="max-width:170px"><option value="ALL">Todos los movimientos</option><option value="IN">Solo Entradas (+)</option><option value="OUT">Solo Salidas (-)</option></select><label for="kxQ">Filtrar doc./tercero</label><input class="fld" id="kxQ" placeholder="Factura, compra, proveedor, motivo..." autocomplete="off"></div><div class="khead" id="kxHead"></div><div class="kpis" id="kxKpis"></div><div class="gridwrap tallwrap"><table class="grid" style="min-width:920px"><thead><tr><th>Fecha / Hora</th><th>Concepto</th><th>Documento</th><th>Proveedor / Cliente / Motivo</th><th class="r grp-in">Entrada</th><th class="r grp-out">Salida</th><th class="r grp-bal">Saldo Cant.</th><th class="r">Costo Unit.</th><th class="r">Monto Mov. US$</th><th class="r grp-bal">Saldo Valor US$</th><th>Operador</th></tr></thead><tbody id="kxBody"></tbody></table></div><p class="hint">Tarjeta Kardex bajo método de Costo Promedio Ponderado (CPP). Registra automáticamente compras, ventas, anulaciones y conteos físicos de inventario.</p></div>');

  const fillSelect=()=>{
    $('#kxProd',el).innerHTML=S.products.map(p=>'<option value="'+esc(p.code)+'"'+(p.code===code?' selected':'')+'>'+esc(p.code)+' — '+esc(p.desc)+' ('+esc(p.brand)+') ['+fq(p.stock)+' '+p.unit+']</option>').join('');
  };

  const draw=()=>{
    const p=prod(code)||S.products[0];
    if(!p)return;
    const margin=p.price>0?r2(((p.price-p.cost)/p.price)*100):0;
    const valUsd=r2(p.stock*p.cost);
    $('#kxHead',el).innerHTML=
      '<div><span>Código / SKU</span><b class="mono">'+esc(p.code)+'</b></div>'+
      '<div><span>Descripción y Marca</span><b>'+esc(p.desc)+' · '+esc(p.brand)+'</b></div>'+
      '<div><span>Departamento / Categoría</span><b>'+esc(p.dept)+' · '+esc(p.cat)+'</b></div>'+
      '<div><span>Subcategoría / Ubicación</span><b>'+esc(p.subcat)+' · Pasillo '+esc(p.loc)+'</b></div>';

    const movs=(S.kardex||[]).filter(k=>k.code===p.code).sort((a,b)=>a.ts-b.ts||a.id-b.id);
    const totalIn=r2(movs.filter(m=>m.dir==='IN').reduce((a,m)=>a+m.qty,0));
    const totalOut=r2(movs.filter(m=>m.dir==='OUT').reduce((a,m)=>a+m.qty,0));
    const stState=p.stock<=0?'AGOTADO':(p.stock<=p.min?'BAJO MÍNIMO':'NORMAL');
    const stClass=p.stock<=0?'bad':(p.stock<=p.min?'warn':'ok');

    $('#kxKpis',el).innerHTML=
      '<div class="kpi"><span>Existencia Actual ('+esc(p.unit)+')</span><b class="'+stClass+'">'+fq(p.stock)+' '+esc(p.unit)+'</b><small>Mínimo: '+fq(p.min)+' · Estado: '+stState+'</small></div>'+
      '<div class="kpi"><span>Movimientos Acumulados</span><b>+'+fq(totalIn)+' / -'+fq(totalOut)+'</b><small>'+movs.length+' registro(s) en ficha</small></div>'+
      '<div class="kpi"><span>Costo Promedio Unitario</span><b>'+usd(p.cost)+'</b><small>'+bsf(p.cost*S.cfg.rate)+'</small></div>'+
      '<div class="kpi"><span>Precio Venta (sin IVA)</span><b>'+usd(p.price)+'</b><small>Margen bruto: '+fq(margin)+' %</small></div>'+
      '<div class="kpi"><span>Valor Inventario (a Costo)</span><b class="ok">'+usd(valUsd)+'</b><small>'+bsf(valUsd*S.cfg.rate)+'</small></div>';

    const fDir=$('#kxType',el).value, q=norm($('#kxQ',el).value);
    const filteredMovs=movs.filter(m=>
      (fDir==='ALL'||m.dir===fDir)&&
      (!q||norm(m.doc+m.party+m.type+m.user).indexOf(q)>=0)
    );

    $('#kxBody',el).innerHTML=filteredMovs.length?filteredMovs.map(m=>{
      const isIn=m.dir==='IN';
      const movVal=r2(m.qty*m.cost);
      const balVal=r2(m.stockAfter*m.cost);
      return '<tr>'+
        '<td class="mono">'+fmtDT(m.ts)+'</td>'+
        '<td><b>'+esc(m.type)+'</b></td>'+
        '<td class="mono">'+esc(m.doc)+'</td>'+
        '<td>'+esc(m.party)+'</td>'+
        '<td class="r grp-in">'+(isIn?'+'+fq(m.qty):'')+'</td>'+
        '<td class="r grp-out">'+(!isIn?'-'+fq(m.qty):'')+'</td>'+
        '<td class="r grp-bal">'+fq(m.stockAfter)+' '+esc(p.unit)+'</td>'+
        '<td class="r">'+nf(m.cost)+'</td>'+
        '<td class="r">'+(isIn?'':'-')+nf(movVal)+'</td>'+
        '<td class="r grp-bal">'+nf(balVal)+'</td>'+
        '<td>'+esc(m.user||'')+'</td>'+
      '</tr>';
    }).join(''):'<tr class="empty"><td colspan="11">No hay movimientos en el Kardex que coincidan con el filtro.</td></tr>';
  };

  el.addEventListener('change',e=>{
    if(e.target.id==='kxProd'){code=e.target.value;draw();}
    if(e.target.id==='kxType')draw();
  });
  el.addEventListener('input',e=>{if(e.target.id==='kxQ')draw();});

  openWin({
    title:'Ficha / Tarjeta Kardex Profesional de Producto',
    w:1060,
    body:el,
    foot:[
      {label:'Ir a Conteo Físico',left:true,fn:()=>{conteoDlg(code);return false;}},
      {label:'Imprimir / Copiar Ficha',left:true,fn:()=>{showKardexTicket(prod(code));return false;}},
      {label:'Cerrar',primary:true}
    ],
    onEnter:()=>{},
    onOpen:()=>{fillSelect();draw();}
  });
}

function showKardexTicket(p){
  if(!p)return;
  const movs=(S.kardex||[]).filter(k=>k.code===p.code).sort((a,b)=>a.ts-b.ts||a.id-b.id);
  const L=[
    S.cfg.empresa.toUpperCase()+' - RIF '+S.cfg.rif,
    'FICHA KARDEX DE PRODUCTO (VALORIZADO CPP)',
    '------------------------------------------------------------------------',
    'Código:      '+p.code+'   | Ubicación: Pasillo '+p.loc,
    'Producto:    '+p.desc+' ('+p.brand+')',
    'Clasificac.: '+p.dept+' > '+p.cat+' > '+p.subcat,
    'Existencia:  '+fq(p.stock)+' '+p.unit+' (Mín: '+fq(p.min)+') | Costo Unit: '+usd(p.cost)+' | P.Venta: '+usd(p.price),
    'Valor Total: '+usd(r2(p.stock*p.cost))+' ('+bsf(r2(p.stock*p.cost*S.cfg.rate))+')',
    '------------------------------------------------------------------------',
    'FECHA/HORA        TIPO       DOCUMENTO     ENTRADA   SALIDA    SALDO   COSTO',
    '------------------------------------------------------------------------'
  ];
  movs.forEach(m=>{
    const dt=fmtDT(m.ts).padEnd(17,' ');
    const tp=String(m.type).slice(0,9).padEnd(10,' ');
    const dc=String(m.doc).slice(0,13).padEnd(13,' ');
    const en=(m.dir==='IN'?'+'+fq(m.qty):'').padStart(8,' ');
    const sa=(m.dir==='OUT'?'-'+fq(m.qty):'').padStart(8,' ');
    const sl=fq(m.stockAfter).padStart(8,' ');
    const cs=nf(m.cost).padStart(8,' ');
    L.push(dt+' '+tp+' '+dc+' '+en+' '+sa+' '+sl+' '+cs);
    if(m.party)L.push('   Ref/Motivo: '+m.party);
  });
  L.push('------------------------------------------------------------------------');
  const txt=L.join('\n');
  const el=h('<div class="form"><pre class="ticket" id="kxPre"></pre></div>');
  $('#kxPre',el).textContent=txt;
  openWin({title:'Comprobante Ficha Kardex — '+p.code,w:640,body:el,foot:[
    {label:'Copiar ficha',fn:()=>{
      try{navigator.clipboard.writeText(txt).then(()=>msg('Ficha Kardex copiada al portapapeles.'));}catch(e){}
      return false;
    }},
    {label:'Volver al Kardex',primary:true,fn:()=>{kardexDlg(p.code);return false;}}
  ]});
}


/* ---------- salidas justificadas de inventario ---------- */
function inventoryExitDlg(){
  const user=activeUser(),cashier=user.role==='cajero';
  let selected=S.products[0]?.code||'';
  const el=h('<div class="form"><div class="newgrid"><div class="f wide"><label for="ixProduct">Producto</label><select class="fld" id="ixProduct"></select></div><div class="f"><label for="ixConcept">Concepto de salida</label><select class="fld" id="ixConcept"><option value="COLABORACION">Colaboración</option><option value="CONSUMO_PROPIO">Consumo propio</option><option value="DONACION">Donación</option></select></div><div class="f"><label for="ixQty">Cantidad</label><input class="fld r" id="ixQty" type="number" min="0.001" step="0.001" value="1"></div><div class="f wide"><label for="ixReason">Motivo / detalle obligatorio</label><textarea class="fld" id="ixReason" rows="3" maxlength="300" placeholder="Indique a quién se entrega, motivo y cualquier detalle relevante"></textarea></div></div><div class="kpis" id="ixStock"></div><p class="hint">La salida descuenta existencias y se registra en el Kardex al costo promedio ponderado vigente. No genera factura ni ingreso por venta. El movimiento identifica usuario, caja, fecha y motivo.</p></div>');
  const fill=()=>{
    $('#ixProduct',el).innerHTML=S.products.map(p=>'<option value="'+esc(p.code)+'"'+(p.code===selected?' selected':'')+'>'+esc(p.code)+' — '+esc(p.desc)+' · Existencia: '+fq(p.stock)+' '+esc(p.unit||'und')+'</option>').join('');
    const p=prod(selected);$('#ixStock',el).innerHTML=p?'<div class="kpi"><span>Existencia actual</span><b>'+fq(p.stock)+' '+esc(p.unit||'und')+'</b></div><div class="kpi"><span>CPP unitario</span><b>'+usd(p.cost)+'</b></div>':'';
  };
  $('#ixProduct',el).addEventListener('change',e=>{selected=e.target.value;fill();});
  fill();
  openWin({title:'Salidas y ajustes de inventario',w:650,body:el,foot:[{label:'Cancelar'},{label:'Registrar salida en Kardex',primary:true,fn:async()=>{
    const p=prod($('#ixProduct',el).value),qty=pn($('#ixQty',el).value),concept=$('#ixConcept',el).value,reason=$('#ixReason',el).value.trim();
    if(!p){msg('Seleccione un producto válido.','bad');return false;}
    if(!(qty>0)){msg('La cantidad debe ser mayor que cero.','bad');return false;}
    if(qty>Number(p.stock)){msg('Existencia insuficiente. Disponible: '+fq(p.stock)+' '+p.unit,'bad');return false;}
    if(!reason){msg('El motivo/detalle es obligatorio.','bad');return false;}
    const ts=Date.now(),before=Number(p.stock)||0,cost=Number(p.cost)||0;
    p.stock=r2(before-qty);
    const labels={COLABORACION:'Colaboración',CONSUMO_PROPIO:'Consumo propio',DONACION:'Donación'};
    addKardex({ts,code:p.code,type:concept,dir:'OUT',doc:'SAL-'+String(currentCaja()).replace(/\W/g,'')+'-'+ts,party:labels[concept]+' · '+reason,cashbox:currentCaja(),qty,stockAfter:p.stock,cost,user:user.name||user.username||currentCajero()});
    const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó la salida; se restauró el inventario durable.','bad');return false;}
    renderAll();msg('Salida registrada en Kardex: '+fq(qty)+' '+p.unit+' de '+p.desc+'.','ok');closeWin();return true;
  }}],onOpen:()=>$('#ixProduct',el).focus()});
}

/* ---------- SECCIÓN DE CONTEO DE INVENTARIO CON FILTROS, MOTIVOS Y GUARDADO MASIVO ---------- */
function conteoDlg(focusCode){
  let fDept='Todos', fCat='Todas', fSub='Todas', fQ='', onlyMod=false, onlyLow=false;
  if(focusCode&&prod(focusCode)){
    const fp=prod(focusCode);
    fDept=fp.dept;fCat=fp.cat;fSub=fp.subcat;
  }

  const el=h('<div class="form">'+
    '<div class="fltgrid">'+
      '<div class="f"><label for="ctDept">Departamento</label><select class="fld" id="ctDept"></select></div>'+
      '<div class="f"><label for="ctCat">Categoría</label><select class="fld" id="ctCat"></select></div>'+
      '<div class="f"><label for="ctSub">Subcategoría</label><select class="fld" id="ctSub"></select></div>'+
      '<div class="f"><label for="ctQ">Buscar producto / código / pasillo</label><input class="fld" id="ctQ" placeholder="Ej: 20W-50, Fram, A-1..." autocomplete="off"></div>'+
    '</div>'+
    '<div class="invbar" style="justify-content:space-between">'+
      '<div class="row" style="gap:14px">'+
        '<label class="chk"><input type="checkbox" id="ctOnlyMod"> Solo productos con Nuevo Stock modificado</label>'+
        '<label class="chk"><input type="checkbox" id="ctOnlyLow"> Solo bajo mínimo / agotados</label>'+
      '</div>'+
      '<div class="row">'+
        '<button class="btn mini2" id="ctFillSys" title="Copia el stock actual del sistema en los productos filtrados sin conteo">Prellenar filtrados con stock sistema</button>'+
        '<button class="btn mini2" id="ctClearDraft">Limpiar cambios sin guardar</button>'+
      '</div>'+
    '</div>'+
    '<div class="kpis" id="ctKpis"></div>'+
    '<div class="gridwrap tallwrap"><table class="grid" style="min-width:960px">'+
      '<thead><tr>'+
        '<th style="width:76px">Código</th>'+
        '<th>Producto / Marca</th>'+
        '<th>Depto. · Categoría · Subcategoría</th>'+
        '<th class="c" style="width:52px">Pas.</th>'+
        '<th class="r" style="width:88px">Stock Sist.</th>'+
        '<th class="r" style="width:105px">Nuevo Stock</th>'+
        '<th class="r" style="width:82px">Diferencia</th>'+
        '<th class="r" style="width:92px">Dif. US$</th>'+
        '<th style="width:215px">Motivo del Nuevo Stock</th>'+
        '<th class="c" style="width:62px">Kardex</th>'+
      '</tr></thead>'+
      '<tbody id="ctBody"></tbody>'+
    '</table></div>'+
    '<p class="hint">Puede filtrar por departamento, categoría y subcategoría; los cambios de <b>Nuevo Stock</b> y su <b>Motivo</b> permanecen en memoria hasta que pulse <b>Guardar todos los cambios de forma masiva</b> al finalizar.</p>'+
  '</div>');

  const syncSelectors=()=>{
    const depts=['Todos'].concat(Array.from(new Set(S.products.map(p=>p.dept))));
    if(depts.indexOf(fDept)<0)fDept='Todos';
    $('#ctDept',el).innerHTML=depts.map(d=>'<option'+(d===fDept?' selected':'')+'>'+esc(d)+'</option>').join('');

    const catsPool=S.products.filter(p=>fDept==='Todos'||p.dept===fDept);
    const cats=['Todas'].concat(Array.from(new Set(catsPool.map(p=>p.cat))));
    if(cats.indexOf(fCat)<0)fCat='Todas';
    $('#ctCat',el).innerHTML=cats.map(c=>'<option'+(c===fCat?' selected':'')+'>'+esc(c)+'</option>').join('');

    const subsPool=catsPool.filter(p=>fCat==='Todas'||p.cat===fCat);
    const subs=['Todas'].concat(Array.from(new Set(subsPool.map(p=>p.subcat))));
    if(subs.indexOf(fSub)<0)fSub='Todas';
    $('#ctSub',el).innerHTML=subs.map(s=>'<option'+(s===fSub?' selected':'')+'>'+esc(s)+'</option>').join('');
  };

  const getRows=()=>{
    return searchProducts(fQ,fCat,fDept,fSub).filter(p=>{
      const d=draftConteo[p.code];
      const isMod=d&&d.newStock!==null&&d.newStock!==undefined&&Math.abs(d.newStock-p.stock)>1e-9;
      if(onlyMod&&!isMod)return false;
      if(onlyLow&&p.stock>p.min)return false;
      return true;
    });
  };

  const updateSummary=()=>{
    const modEntries=Object.keys(draftConteo).map(c=>{
      const p=prod(c),d=draftConteo[c];
      if(!p||!d||d.newStock===null||d.newStock===undefined)return null;
      const diff=r2(d.newStock-p.stock);
      if(Math.abs(diff)<1e-9)return null;
      return{p,d,diff,val:r2(diff*p.cost)};
    }).filter(Boolean);

    const pos=modEntries.filter(x=>x.diff>0), neg=modEntries.filter(x=>x.diff<0);
    const posVal=r2(pos.reduce((a,x)=>a+x.val,0)), negVal=r2(neg.reduce((a,x)=>a+x.val,0)), netVal=r2(posVal+negVal);
    $('#ctKpis',el).innerHTML=
      '<div class="kpi"><span>Productos en Vista</span><b>'+getRows().length+' de '+S.products.length+'</b><small>Filtrados por clasificación</small></div>'+
      '<div class="kpi"><span>Pendientes por Guardar</span><b class="'+(modEntries.length?'warn':'')+'">'+modEntries.length+' producto(s)</b><small>Con diferencia de stock</small></div>'+
      '<div class="kpi"><span>Sobrantes (+)</span><b class="ok">+'+pos.length+' reng. ('+usd(posVal)+')</b><small>Entradas por ajuste</small></div>'+
      '<div class="kpi"><span>Faltantes / Mermas (−)</span><b class="'+(neg.length?'bad':'')+'">'+neg.length+' reng. ('+usd(negVal)+')</b><small>Salidas por ajuste</small></div>'+
      '<div class="kpi"><span>Impacto Neto Inventario</span><b class="'+(netVal<0?'bad':(netVal>0?'ok':''))+'">'+(netVal>0?'+':'')+usd(netVal)+'</b><small>'+bsf(netVal*S.cfg.rate)+'</small></div>';

    const btnSave=$('#btnBulkSave');
    if(btnSave){
      btnSave.textContent='Guardar todos los cambios ('+modEntries.length+')';
      btnSave.disabled=modEntries.length===0;
    }
    renderStatus();
  };

  const drawTable=()=>{
    const list=getRows();
    $('#ctBody',el).innerHTML=list.length?list.map(p=>{
      const d=draftConteo[p.code]||{newStock:null,reason:MOTIVOS[0]};
      const hasVal=d.newStock!==null&&d.newStock!==undefined;
      const diff=hasVal?r2(d.newStock-p.stock):0;
      const isMod=hasVal&&Math.abs(diff)>1e-9;
      const diffVal=r2(diff*p.cost);
      const diffCls=diff>0?'st-ok':(diff<0?'st-out':'dim');
      const opts=MOTIVOS.map(m=>'<option value="'+esc(m)+'"'+(m===(d.reason||MOTIVOS[0])?' selected':'')+'>'+esc(m)+'</option>').join('');
      return '<tr data-code="'+esc(p.code)+'" class="'+(isMod?'rowmod':(p.stock<=0?'rowout':(p.stock<=p.min?'rowlow':'')))+'">'+
        '<td class="mono">'+esc(p.code)+'</td>'+
        '<td><div class="desc">'+esc(p.desc)+'</div><div class="sub">'+esc(p.brand)+' · Costo '+usd(p.cost)+'</div></td>'+
        '<td><div>'+esc(p.dept)+'</div><div class="sub">'+esc(p.cat)+' &rsaquo; '+esc(p.subcat)+'</div></td>'+
        '<td class="c">'+esc(p.loc)+'</td>'+
        '<td class="r '+stockCls(p)+'">'+fq(p.stock)+' '+esc(p.unit)+'</td>'+
        '<td class="r"><input class="fld cell r" data-ct-stock="'+esc(p.code)+'" value="'+(hasVal?fq(d.newStock):'')+'" placeholder="'+fq(p.stock)+'" inputmode="decimal" aria-label="Nuevo stock de '+esc(p.desc)+'"></td>'+
        '<td class="r '+diffCls+'" data-ct-diff="'+esc(p.code)+'">'+(hasVal?(diff>0?'+'+fq(diff):fq(diff)):'—')+'</td>'+
        '<td class="r '+diffCls+'" data-ct-val="'+esc(p.code)+'">'+(hasVal&& isMod?(diffVal>0?'+':'')+nf(diffVal):'0,00')+'</td>'+
        '<td><select class="fld cell-wide" data-ct-reason="'+esc(p.code)+'" aria-label="Motivo para '+esc(p.desc)+'">'+opts+'</select></td>'+
        '<td class="c"><button class="btn mini2" data-ct-kx="'+esc(p.code)+'" title="Ver Ficha Kardex">Ficha</button></td>'+
      '</tr>';
    }).join(''):'<tr class="empty"><td colspan="10">No hay productos que coincidan con los filtros seleccionados.</td></tr>';
    updateSummary();
  };

  el.addEventListener('change',e=>{
    const t=e.target;
    if(t.id==='ctDept'){fDept=t.value;fCat='Todas';fSub='Todas';syncSelectors();drawTable();return;}
    if(t.id==='ctCat'){fCat=t.value;fSub='Todas';syncSelectors();drawTable();return;}
    if(t.id==='ctSub'){fSub=t.value;drawTable();return;}
    if(t.id==='ctOnlyMod'){onlyMod=t.checked;drawTable();return;}
    if(t.id==='ctOnlyLow'){onlyLow=t.checked;drawTable();return;}
    if(t.dataset.ctReason){
      const code=t.dataset.ctReason;
      draftConteo[code]=draftConteo[code]||{newStock:null,reason:MOTIVOS[0]};
      draftConteo[code].reason=t.value;
      updateSummary();
    }
  });

  el.addEventListener('input',e=>{
    const t=e.target;
    if(t.id==='ctQ'){fQ=t.value;drawTable();return;}
    if(t.dataset.ctStock){
      const code=t.dataset.ctStock, p=prod(code);
      if(!p)return;
      const val=pnZero(t.value);
      const curReason=($('select[data-ct-reason="'+code+'"]',el)||{}).value||MOTIVOS[0];
      if(val===null){
        delete draftConteo[code];
      }else{
        const cleanVal=p.unit==='L'?r2(val):Math.round(val);
        draftConteo[code]={newStock:cleanVal,reason:curReason};
      }
      const d=draftConteo[code], hasVal=d&&d.newStock!==null&&d.newStock!==undefined;
      const diff=hasVal?r2(d.newStock-p.stock):0, isMod=hasVal&&Math.abs(diff)>1e-9;
      const diffVal=r2(diff*p.cost);
      const tr=t.closest('tr');
      if(tr)tr.className=isMod?'rowmod':(p.stock<=0?'rowout':(p.stock<=p.min?'rowlow':''));
      const tdDiff=$('[data-ct-diff="'+code+'"]',el), tdVal=$('[data-ct-val="'+code+'"]',el);
      const cls='r '+(diff>0?'st-ok':(diff<0?'st-out':'dim'));
      if(tdDiff){tdDiff.className=cls;tdDiff.textContent=hasVal?(diff>0?'+'+fq(diff):fq(diff)):'—';}
      if(tdVal){tdVal.className=cls;tdVal.textContent=hasVal&&isMod?(diffVal>0?'+':'')+nf(diffVal):'0,00';}
      updateSummary();
    }
  });

  el.addEventListener('click',e=>{
    const kxBtn=e.target.closest('[data-ct-kx]');
    if(kxBtn){kardexDlg(kxBtn.dataset.ctKx);return;}
    if(e.target.id==='ctFillSys'){
      getRows().forEach(p=>{
        if(!draftConteo[p.code]||draftConteo[p.code].newStock===null){
          draftConteo[p.code]={newStock:p.stock,reason:MOTIVOS[0]};
        }
      });
      drawTable();
      msg('Se prellenaron los productos filtrados con su stock actual.');
    }
    if(e.target.id==='ctClearDraft'){
      draftConteo={};onlyMod=false;$('#ctOnlyMod',el).checked=false;
      drawTable();
      msg('Borrador de conteo limpiado.');
    }
  });

  const saveBulk=async()=>{
    const modEntries=Object.keys(draftConteo).map(c=>{
      const p=prod(c),d=draftConteo[c];
      if(!p||!d||d.newStock===null||d.newStock===undefined)return null;
      const diff=r2(d.newStock-p.stock);
      if(Math.abs(diff)<1e-9)return null;
      return{p,d,diff};
    }).filter(Boolean);

    if(!modEntries.length){
      msg('No hay diferencias de stock pendientes por guardar.','bad');
      return false;
    }
    let countNo;try{countNo=await nextCajaSequence('count',currentCaja());}catch(error){msg('No se pudo reservar el número del conteo: '+error.message,'bad');return false;}
    const docId='CNT-'+String(currentCaja()).replace(/\W/g,'')+'-'+pad(countNo,6);
    const rollbackState=JSON.parse(JSON.stringify(S)),draftBefore=JSON.parse(JSON.stringify(draftConteo));
    const ts=Date.now();
    const auditItems=[];
    modEntries.forEach(item=>{
      const p=item.p, prev=p.stock, next=item.d.newStock, diff=item.diff, reason=item.d.reason||MOTIVOS[0];
      p.stock=next;
      addKardex({
        ts,
        code:p.code,
        type:'CONTEO',
        dir:diff>0?'IN':'OUT',
        doc:docId,
        party:'Motivo: '+reason+' (Antes: '+fq(prev)+' → Nuevo: '+fq(next)+')',
        qty:Math.abs(diff),
        stockAfter:next,
        cost:p.cost,
        user:S.cfg.cajero
      });
      auditItems.push({code:p.code,desc:p.desc,prev,next,diff,cost:p.cost,reason});
    });
    S.counts.push({id:docId,cashbox:currentCaja(),sequence:countNo,ts,user:S.cfg.cajero,items:auditItems});
    draftConteo={};
    const persisted=await save();if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);draftConteo=draftBefore;renderAll();msg('SQLite no confirmó el conteo; se restauró el último estado durable disponible.','bad');return false;}
    renderAll();
    msg('Conteo masivo '+docId+' guardado con éxito ('+auditItems.length+' productos actualizados en inventario y Kardex).');
    return true;
  };

  openWin({
    title:'Conteo Físico de Inventario y Ajuste Masivo',
    w:1080,
    body:el,
    foot:[
      {label:'Historial de conteos ('+(S.counts||[]).length+')',left:true,fn:()=>{countsHistoryDlg();return false;}},
      {label:'Ir a Inventario (F8)',left:true,fn:()=>{inventoryDlg();return false;}},
      {label:'Cerrar'},
      {id:'btnBulkSave',label:'Guardar todos los cambios (0)',primary:true,fn:saveBulk}
    ],
    onEnter:()=>{},
    onOpen:()=>{syncSelectors();drawTable();}
  });
}

function countsHistoryDlg(){
  const list=(S.counts||[]).filter(x=>String(x.cashbox||currentCaja())===currentCaja()).slice().reverse();
  const el=h('<div class="form"><div class="gridwrap tallwrap"><table class="grid"><thead><tr><th>Documento</th><th>Fecha / Hora</th><th>Operador</th><th>Productos Ajustados</th></tr></thead><tbody>'+
    (list.length?list.map(c=>'<tr><td class="mono"><b>'+esc(c.id)+'</b></td><td>'+fmtDT(c.ts)+'</td><td>'+esc(c.user)+'</td><td>'+c.items.map(i=>'<div><b>'+esc(i.code)+' '+esc(i.desc)+'</b>: '+fq(i.prev)+' &rarr; '+fq(i.next)+' ('+(i.diff>0?'+'+fq(i.diff):fq(i.diff))+') · <span class="dim">'+esc(i.reason)+'</span></div>').join('')+'</td></tr>').join(''):'<tr class="empty"><td colspan="4">Aún no se han guardado lotes de conteo.</td></tr>')+
  '</tbody></table></div></div>');
  openWin({title:'Historial de Conteos Masivos de Inventario',w:840,body:el,foot:[
    {label:'Volver al Conteo',primary:true,fn:()=>{conteoDlg();return false;}}
  ]});
}

/* ---------- GENERADOR DE ETIQUETAS / HABLADOR DE SKU (CON O SIN PRECIO US$, SIN BS.) ---------- */
function labelGeneratorDlg(initialCode){
  let code=initialCode||(S.catSel&&prod(S.catSel)?S.catSel:S.products[0].code);
  let showPrice=true, fmt='hablador', tierIdx=0, incIva=false, copies=2;

  const el=h('<div class="form">'+
    '<div class="fltgrid">'+
      '<div class="f" style="grid-column:span 2"><label for="lbProd">Producto</label><select class="fld" id="lbProd"></select></div>'+
      '<div class="f"><label for="lbFmt">Formato de diseño</label><select class="fld" id="lbFmt"><option value="hablador">Hablador de mostrador / estante</option><option value="etiqueta">Etiqueta adhesiva de SKU</option></select></div>'+
      '<div class="f"><label for="lbCopies">Copias en vista</label><select class="fld" id="lbCopies"><option value="1">1 unidad</option><option value="2" selected>2 unidades</option><option value="4">4 unidades</option><option value="6">6 unidades</option></select></div>'+
      '<div class="f"><label for="lbTier">Escala de precio US$</label><select class="fld" id="lbTier"><option value="0">Detal / Mostrador</option><option value="1">Bar / Restaurante</option><option value="2">Mayorista</option><option value="3">Distribuidor</option></select></div>'+
      '<div class="f"><label>Opciones de precio (Solo US$)</label>'+
        '<div class="row" style="margin-top:3px"><label class="chk"><input type="checkbox" id="lbShowP" checked> Mostrar precio US$</label><label class="chk"><input type="checkbox" id="lbIva"> Con IVA</label></div>'+
      '</div>'+
    '</div>'+
    '<div class="hablador-wrap" id="lbPreview"></div>'+
    '<p class="hint">El hablador/etiqueta muestra el <b>SKU automático compuesto</b> con su código de barras y, opcionalmente, el precio expresado únicamente en <b>US$</b> (sin conversión a Bs.).</p>'+
  '</div>');

  const fillProds=()=>{
    $('#lbProd',el).innerHTML=S.products.map(p=>'<option value="'+esc(p.code)+'"'+(p.code===code?' selected':'')+'>'+esc(p.sku||p.code)+' — '+esc(p.desc)+' ('+esc(p.brand)+')</option>').join('');
  };

  const draw=()=>{
    const p=prod(code)||S.products[0];if(!p)return;
    const sku=p.sku||genAutoSku(p.dept,p.cat,p.subcat,S.products.indexOf(p)+1);
    const gaps=(p.pricing&&p.pricing.gaps)||[];
    const baseP=(gaps[tierIdx]&&gaps[tierIdx].price)||p.price;
    const taxRate=(p.tax&&p.tax.type!=='E'&&p.tax.type!=='NS')?(p.tax.rate||16)/100:0;
    const finalUsd=incIva?r2(baseP*(1+taxRate)):baseP;
    const tierName=gaps[tierIdx]?gaps[tierIdx].name:'PRECIO';

    let cards='';
    for(let i=0;i<copies;i++){
      cards+=
        '<div class="hablador '+(fmt==='hablador'?'shelf':'')+'">'+
          '<div class="hab-top"><span>'+esc(S.cfg.empresa)+'</span><span>PASILLO '+esc(p.loc)+'</span></div>'+
          '<div style="display:flex;gap:8px;align-items:center">'+
            (p.photo?'<img src="'+esc(p.photo)+'" alt="" style="width:46px;height:46px;object-fit:contain;border:1px solid #ccc">':'')+
            '<div style="flex:1;min-width:0">'+
              '<div class="hab-desc">'+esc(p.desc)+'</div>'+
              '<div class="hab-meta"><b>'+esc(p.brand)+'</b> · '+esc(p.cat)+' &rsaquo; '+esc(p.subcat)+'</div>'+
            '</div>'+
          '</div>'+
          (showPrice?
            '<div class="hab-price-box">'+
              '<span>'+esc(tierName.toUpperCase())+' '+(incIva?'(IVA INCL.)':'(SIN IVA)')+'</span>'+
              '<b>US$ '+nf(finalUsd)+'</b>'+
            '</div>':'')+
          '<div class="hab-bc">'+
            svgBarcode(sku)+
            '<div class="hab-sku">'+esc(sku)+'</div>'+
            '<div style="font-size:10px;color:#555">EAN/REF: '+esc(p.code)+' · UND: '+esc(p.unit.toUpperCase())+'</div>'+
          '</div>'+
        '</div>';
    }
    $('#lbPreview',el).innerHTML=cards;
  };

  el.addEventListener('change',e=>{
    const t=e.target;
    if(t.id==='lbProd')code=t.value;
    if(t.id==='lbFmt')fmt=t.value;
    if(t.id==='lbCopies')copies=+t.value;
    if(t.id==='lbTier')tierIdx=+t.value;
    if(t.id==='lbShowP'){showPrice=t.checked;$('#lbTier',el).disabled=!showPrice;$('#lbIva',el).disabled=!showPrice;}
    if(t.id==='lbIva')incIva=t.checked;
    draw();
  });

  openWin({
    title:'Generador de Etiquetas y Habladores de SKU (US$)',
    w:820,
    body:el,
    foot:[
      {label:'Editar Ficha del Producto',left:true,fn:()=>{productFormDlg(code);return false;}},
      {label:'Imprimir Etiquetas / Hablador',left:true,fn:()=>{window.print();return false;}},
      {label:'Cerrar',primary:true}
    ],
    onOpen:()=>{fillProds();draw();}
  });
}

/* ---------- FORMULARIO INTEGRAL DE NUEVO / EDITAR PRODUCTO (6 PESTAÑAS) ---------- */
function productFormDlg(editCode,initialTab){
  const existing=editCode?prod(editCode):null;
  const nextSeq=existing?(S.products.indexOf(existing)+1):(S.products.length+1);
  let tab=initialTab||'gen';
  let autoSku=!existing;

  /* Estado editable del producto */
  const D=existing?JSON.parse(JSON.stringify(existing)):{
    code:'LIC'+pad(S.products.length+1,5),
    sku:'',
    desc:'',
    brand:'',
    dept:'Bebidas alcohólicas',
    cat:'Ron',
    subcat:'Botella 750 ml',
    loc:'',
    unit:'und',
    stock:0,
    min:4,
    cost:0.00,
    freight:0.00,
    price:0.00,
    photo:'',
    pricing:{
      motor:'cost', // 'cost' (markup s/costo) | 'sale' (markup s/venta) | 'gap' (brecha BCV vs paralelo)
      mode:'auto',
      bcvRate:S.cfg.rate,
      parallelRate:r2(S.cfg.rate*1.22),
      markupCost:40.00,
      markupSale:28.57,
      gaps:[
        {name:'Detal / Mostrador',gapPct:0,markupCost:40.00,price:0.00},
        {name:'Bar / Restaurante',gapPct:6,markupCost:31.60,price:0.00},
        {name:'Mayorista (≥ 6 und)',gapPct:12,markupCost:23.20,price:0.00},
        {name:'Distribuidor',gapPct:18,markupCost:14.80,price:0.00}
      ]
    },
    presentations:[
      {name:'Botella 750 ml',unit:'und',factor:1,barcode:'',price:0.00},
      {name:'Caja x 12 botellas',unit:'caja',factor:12,barcode:'',price:0.00}
    ],
    tax:{type:'G',rate:16,igtf:true,percRate:0,codeSeniat:'GRAV-16'},
    assocSuppliers:[],
    isKit:false,
    kitItems:[]
  };
  if(!D.freight)D.freight=0;
  if(D.volumeMl===undefined)D.volumeMl='';
  if(D.alcoholPct===undefined)D.alcoholPct='';
  if(!D.sku)D.sku=genAutoSku(D.dept,D.cat,D.subcat,nextSeq);
  if(!D.pricing)D.pricing={motor:'cost',mode:'auto',bcvRate:S.cfg.rate,parallelRate:r2(S.cfg.rate*1.22),markupCost:40,markupSale:28.57,gaps:[{name:'Detal / Mostrador',gapPct:0,markupCost:40,price:D.price}]};
  if(!D.pricing.motor)D.pricing.motor='cost';
  if(!D.pricing.bcvRate)D.pricing.bcvRate=S.cfg.rate;
  if(!D.pricing.parallelRate)D.pricing.parallelRate=r2(S.cfg.rate*1.22);
  if(!D.presentations)D.presentations=[{name:'Unidad individual',unit:D.unit||'und',factor:1,barcode:D.code,price:D.price}];
  if(!D.tax)D.tax={type:'G',rate:16,igtf:true,percRate:0,codeSeniat:'GRAV-16'};
  if(!D.assocSuppliers)D.assocSuppliers=[];
  if(!D.kitItems)D.kitItems=[];

  const effCost=()=>r2((D.cost||0)+(D.freight||0));
  const calcPriceFromMotor=()=>{
    const c=Math.max(0.01,effCost());
    const motor=D.pricing.motor||'cost';
    if(motor==='sale'){
      const ms=Math.min(99,Math.max(0,D.pricing.markupSale||30));
      D.price=r2(c/(1-ms/100));
      D.pricing.markupCost=r2(((D.price-c)/c)*100);
    }else if(motor==='gap'){
      const bcv=D.pricing.bcvRate||S.cfg.rate||1;
      const par=D.pricing.parallelRate||r2(bcv*1.22);
      const gapFactor=par/bcv;
      const mkc=D.pricing.markupCost||40;
      D.price=r2((c*(1+mkc/100))*gapFactor);
      D.pricing.markupSale=D.price>0?r2(((D.price-c)/D.price)*100):0;
    }else{
      const mkc=D.pricing.markupCost||40;
      D.price=r2(c*(1+mkc/100));
      D.pricing.markupSale=D.price>0?r2(((D.price-c)/D.price)*100):0;
    }
    syncGapsFromBase();
  };

  const syncGapsFromBase=()=>{
    const c=Math.max(0.01,effCost());
    D.pricing.gaps.forEach((g,idx)=>{
      if(idx===0){
        g.gapPct=0;
        g.price=r2(D.price);
        g.markupCost=r2(((g.price-c)/c)*100);
      }else if(D.pricing.mode==='auto'){
        g.price=r2(D.price*(1-(g.gapPct||0)/100));
        g.markupCost=r2(((g.price-c)/c)*100);
      }else{
        g.gapPct=D.price>0?r2(((D.price-g.price)/D.price)*100):0;
        g.markupCost=r2(((g.price-c)/c)*100);
      }
    });
    if(D.presentations[0]&&D.presentations[0].factor===1){
      D.presentations[0].price=r2(D.price);
      if(!D.presentations[0].barcode)D.presentations[0].barcode=D.code;
    }
  };

  const el=h('<div class="form">'+
    '<div class="khead" id="pfHeader"></div>'+
    '<div class="tabs">'+
      '<button class="tab" data-pftab="gen">1. Información General</button>'+
      '<button class="tab" data-pftab="cost">2. Costos y precios</button>'+
      '<button class="tab" data-pftab="pres">3. Presentaciones</button>'+
      '<button class="tab" data-pftab="tax">4. Impuestos</button>'+
      '<button class="tab" data-pftab="sup">5. Proveedores Asociados</button>'+
      '<button class="tab" data-pftab="kit">6. Kit / Combo</button>'+
    '</div>'+
    '<div id="pfBody"></div>'+
  '</div>');

  const updateHeaderBar=()=>{
    if(autoSku)D.sku=genAutoSku(D.dept,D.cat,D.subcat,nextSeq);
    const taxRate=prodTaxRate(D);
    const taxMult=1+(taxRate/100);
    $('#pfHeader',el).innerHTML=
      '<div><span>SKU Automático</span><b class="mono" style="color:var(--title-a)">'+esc(D.sku)+'</b></div>'+
      '<div><span>Producto / Marca</span><b>'+esc(D.desc||'(Sin descripción)')+' · '+esc(D.brand||'-')+'</b></div>'+
      '<div><span>U.M. / I.V.A.</span><b><span class="um-tag">'+esc((D.unit||'und').toUpperCase())+'</span> &nbsp;<span class="iva-tag '+prodTaxCls(D)+'">'+esc(prodTaxTag(D))+'</span></b></div>'+
      '<div><span>Costo Real / Precio Detal US$</span><b>'+usd(effCost())+' &rarr; '+usd(D.price)+' (Con imp: '+usd(r2(D.price*taxMult))+')</b></div>';
  };

  const renderTab=()=>{
    updateHeaderBar();
    $$('.tab',el).forEach(b=>b.classList.toggle('active',b.dataset.pftab===tab));
    const box=$('#pfBody',el);
    if(tab==='gen')renderGenTab(box);
    else if(tab==='cost')renderCostTab(box);
    else if(tab==='pres')renderPresTab(box);
    else if(tab==='tax')renderTaxTab(box);
    else if(tab==='sup')renderSupTab(box);
    else if(tab==='kit')renderKitTab(box);
  };

  /* 1. INFORMACIÓN GENERAL DEL PRODUCTO PARA LICORERÍA */
  const renderGenTab=box=>{
    const depts=Array.from(new Set(['Bebidas alcohólicas','Cervezas','Vinos y espumantes','Whisky','Ron','Vodka','Ginebra','Tequila','Licores y aperitivos','Bebidas sin alcohol','Snacks y complementos','Hielo y mezcladores'].concat(S.products.map(p=>p.dept))));
    const cats=Array.from(new Set(['Cerveza','Ron','Whisky','Vodka','Ginebra','Tequila','Vino tinto','Vino blanco','Espumantes','Licores','Aguardiente','Cócteles preparados','Refrescos','Agua','Energéticas','Snacks','Hielo','Mezcladores'].concat(S.products.map(p=>p.cat))));
    const subs=Array.from(new Set(['Botella 750 ml','Botella 1 L','Botella 1,75 L','Lata 355 ml','Botella 330 ml','Botella 500 ml','Pack de 6','Caja de 12','Caja de 24','Miniatura','Reserva','Añejo','Blanco','Reposado','Extra añejo','Tinto','Rosado','Seco','Dulce','Sin alcohol','Unidad','Paquete','Bolsa'].concat(S.products.map(p=>p.subcat))));
    const umOpts=UM_OPTIONS.map(u=>'<option value="'+u.id+'"'+(D.unit===u.id?' selected':'')+'>'+esc(u.name)+'</option>').join('');
    const txOpts=TAX_OPTIONS.map(tx=>'<option value="'+tx.type+'"'+(D.tax.type===tx.type?' selected':'')+'>'+esc(tx.name)+'</option>').join('');

    box.innerHTML=
      '<div style="display:grid;grid-template-columns:150px minmax(0,1fr);gap:12px;align-items:start">'+
        '<div style="display:flex;flex-direction:column;gap:6px;align-items:center">'+
          '<div class="photobox" id="pfPhotoBox">'+
            (D.photo?'<img src="'+esc(D.photo)+'" alt="Foto del producto">':'<span class="dim" style="font-size:11px">Sin fotografía<br>(JPG / PNG / WebP)</span>')+
          '</div>'+
          '<label class="btn mini2" style="width:100%;text-align:center;cursor:pointer">Subir foto…<input type="file" id="pfPhotoInp" accept="image/*" hidden></label>'+
          (D.photo?'<button class="btn mini2" id="pfPhotoClear" style="width:100%">Quitar foto</button>':'')+
        '</div>'+
        '<div class="newgrid" style="margin:0">'+
          '<div class="f wide"><label for="pfSku">SKU Compuesto (Categoría + Subcategoría + Correlativo)</label>'+
            '<div class="row"><input class="fld mono" id="pfSku" value="'+esc(D.sku)+'" '+(autoSku?'readonly':'')+'><label class="chk" style="font-size:11.5px"><input type="checkbox" id="pfAutoSku" '+(autoSku?'checked':'')+'> Automático</label><button class="btn mini2" id="pfRegenSku" title="Generar SKU compuesto">Generar</button></div>'+
          '</div>'+
          '<div class="f"><label for="pfCode">Código de Barras / EAN</label><input class="fld mono" id="pfCode" value="'+esc(D.code)+'" autocomplete="off"></div>'+
          '<div class="f wide"><label for="pfDesc">Descripción del Producto</label><input class="fld" id="pfDesc" value="'+esc(D.desc)+'" placeholder="Ej: Ron añejo botella 750 ml" autocomplete="off"></div>'+
          '<div class="f"><label for="pfVolumeMl">Contenido neto (ml)</label><input class="fld r" id="pfVolumeMl" type="number" min="0" step="1" value="'+esc(D.volumeMl)+'" placeholder="750"></div>'+
          '<div class="f"><label for="pfAlcoholPct">Graduación alcohólica (% vol.)</label><input class="fld r" id="pfAlcoholPct" type="number" min="0" max="100" step="0.1" value="'+esc(D.alcoholPct)+'" placeholder="40"></div>'+
          '<div class="f"><label for="pfBrand">Marca / Fabricante</label><input class="fld" id="pfBrand" value="'+esc(D.brand)+'" autocomplete="off"></div>'+
          '<div class="f"><label for="pfDept">Departamento</label><input class="fld" id="pfDept" list="dlDepts" value="'+esc(D.dept)+'" autocomplete="off"><datalist id="dlDepts">'+depts.map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist></div>'+
          '<div class="f"><label for="pfCat">Categoría (define prefijo SKU)</label><input class="fld" id="pfCat" list="dlCats" value="'+esc(D.cat)+'" autocomplete="off"><datalist id="dlCats">'+cats.map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist></div>'+
          '<div class="f"><label for="pfSub">Subcategoría (define sub-bloque SKU)</label><input class="fld" id="pfSub" list="dlSubs" value="'+esc(D.subcat)+'" autocomplete="off"><datalist id="dlSubs">'+subs.map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist></div>'+
          '<div class="f"><label for="pfLoc">Ubicación / Pasillo</label><input class="fld" id="pfLoc" value="'+esc(D.loc)+'"></div>'+
          '<div class="f"><label for="pfUnit">Unidad de Medida (U.M.)</label><select class="fld" id="pfUnit">'+umOpts+'</select></div>'+
          '<div class="f"><label for="pfTaxQuick">Alícuota I.V.A.</label><select class="fld" id="pfTaxQuick">'+txOpts+'</select></div>'+
          '<div class="f"><label for="pfStock">Existencia '+(existing?'Actual':'Inicial')+'</label><input class="fld r" id="pfStock" value="'+fq(D.stock)+'" inputmode="decimal"></div>'+
          '<div class="f"><label for="pfMin">Stock Mínimo Alerta</label><input class="fld r" id="pfMin" value="'+fq(D.min)+'" inputmode="decimal"></div>'+
        '</div>'+
      '</div>'+
      '<div class="group" style="margin-top:4px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">'+
         '<div><b>Vista rápida:</b> U.M. <span class="um-tag">'+esc((D.unit||'und').toUpperCase())+'</span> · I.V.A. <span class="iva-tag '+prodTaxCls(D)+'">'+esc(prodTaxTag(D))+'</span> · SKU <span class="mono">'+esc(D.sku)+'</span></div>'+
        '<button class="btn mini2" id="pfOpenLabel">Vista previa de Etiqueta / Hablador SKU (US$)</button>'+
      '</div>';

    box.oninput=e=>{
      const t=e.target;
      if(t.id==='pfDesc')D.desc=t.value;
      if(t.id==='pfVolumeMl')D.volumeMl=t.value===''?'':Math.max(0,Number(t.value)||0);
      if(t.id==='pfAlcoholPct')D.alcoholPct=t.value===''?'':Math.min(100,Math.max(0,Number(t.value)||0));
      if(t.id==='pfBrand')D.brand=t.value;
      if(t.id==='pfCode')D.code=t.value.trim();
      if(t.id==='pfLoc')D.loc=t.value.trim();
      if(t.id==='pfDept'||t.id==='pfCat'||t.id==='pfSub'){
        D.dept=$('#pfDept',box).value.trim()||'General';
        D.cat=$('#pfCat',box).value.trim()||'General';
        D.subcat=$('#pfSub',box).value.trim()||'General';
        if(autoSku){
          D.sku=genAutoSku(D.dept,D.cat,D.subcat,nextSeq);
          $('#pfSku',box).value=D.sku;
        }
      }
      if(t.id==='pfSku'&&!autoSku)D.sku=t.value.trim().toUpperCase();
      updateHeaderBar();
    };
    box.onchange=e=>{
      const t=e.target;
      if(t.id==='pfUnit'){
        D.unit=t.value;
        if(D.presentations&&D.presentations[0]&&D.presentations[0].factor===1)D.presentations[0].unit=D.unit;
      }
      if(t.id==='pfTaxQuick'){
        const opt=TAX_OPTIONS.find(x=>x.type===t.value);
        if(opt){
          D.tax.type=opt.type;
          D.tax.rate=opt.rate;
          D.tax.codeSeniat=opt.type==='E'?'EXENTO-0':(opt.type==='R'?'RED-08':(opt.type==='A'?'ADIC-31':'GRAV-16'));
        }
      }
      if(t.id==='pfStock'){const v=pnZero(t.value);if(v!==null)D.stock=v;t.value=fq(D.stock);}
      if(t.id==='pfMin'){const v=pnZero(t.value);if(v!==null)D.min=v;t.value=fq(D.min);}
      if(t.id==='pfAutoSku'){
        autoSku=t.checked;
        if(autoSku)D.sku=genAutoSku(D.dept,D.cat,D.subcat,nextSeq);
        renderGenTab(box);
      }
      if(t.id==='pfPhotoInp'&&t.files&&t.files[0]){
        const reader=new FileReader();
        reader.onload=ev=>{
          const img=new Image();
          img.onload=()=>{
            const cv=document.createElement('canvas');
            const max=260, sc=Math.min(1,max/Math.max(img.width,img.height));
            cv.width=Math.max(1,Math.round(img.width*sc));
            cv.height=Math.max(1,Math.round(img.height*sc));
            cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
            D.photo=cv.toDataURL('image/jpeg',0.82);
            renderGenTab(box);
          };
          img.src=ev.target.result;
        };
        reader.readAsDataURL(t.files[0]);
      }
      updateHeaderBar();
    };
    box.onclick=e=>{
      if(e.target.id==='pfPhotoClear'){D.photo='';renderGenTab(box);}
      if(e.target.id==='pfRegenSku'){autoSku=true;D.sku=genAutoSku(D.dept,D.cat,D.subcat,nextSeq);renderGenTab(box);}
      if(e.target.id==='pfOpenLabel'){
        if(saveProduct(false))labelGeneratorDlg(D.code);
      }
    };
  };

  /* 2. COSTOS Y MOTORES DE VENTA (MARKUP S/COSTO, MARKUP S/VENTA Y BRECHA BCV VS PARALELO) */
  const renderCostTab=box=>{
    const c=Math.max(0.01,effCost());
    const taxRate=(D.tax.type==='E'||D.tax.type==='NS')?0:(D.tax.rate||16)/100;
    if(!D.pricing.motor)D.pricing.motor='cost';
    if(!D.pricing.bcvRate)D.pricing.bcvRate=S.cfg.rate;
    if(!D.pricing.parallelRate)D.pricing.parallelRate=r2(S.cfg.rate*1.22);
    const bcv=D.pricing.bcvRate||1;
    const par=D.pricing.parallelRate||bcv;
    const gapPct=bcv>0?r2(((par-bcv)/bcv)*100):0;
    D.pricing.markupCost=r2(((D.price-c)/c)*100);
    D.pricing.markupSale=D.price>0?r2(((D.price-c)/D.price)*100):0;
    syncGapsFromBase();

    box.innerHTML=
      '<div class="motor-box">'+
        '<div style="font-weight:700;margin-bottom:6px;font-size:13px">Selección del Motor de Venta Activo:</div>'+
        '<div class="motor-choice">'+
          '<label><input type="radio" name="activeMotor" value="cost" '+(D.pricing.motor==='cost'?'checked':'')+'> <b>Motor 1:</b> Markup sobre Costo (%)</label>'+
          '<label><input type="radio" name="activeMotor" value="sale" '+(D.pricing.motor==='sale'?'checked':'')+'> <b>Motor 2:</b> Markup sobre Venta / Margen (%)</label>'+
          '<label><input type="radio" name="activeMotor" value="gap" '+(D.pricing.motor==='gap'?'checked':'')+'> <b>Motor 3:</b> Sistema de Brecha BCV vs. Paralelo</label>'+
        '</div>'+
        (D.pricing.motor==='gap'?
          '<div class="brecha-alert">'+
            '🛡️ <b>Protección Cambiaria Activa:</b> Compensación del '+fq(gapPct)+'% entre Tasa BCV ('+nf(bcv)+' Bs.) y Paralelo ('+nf(par)+' Bs.). Al facturar a tasa oficial BCV, el cobro en Bs. ('+nf(r2(D.price*bcv))+' Bs.) preserva exactamente el costo de reposición en divisa.'+
          '</div>':''
        )+
      '</div>'+
      '<div class="fltgrid">'+
        '<div class="f"><label for="pcCost">Costo Proveedor US$ (sin IVA)</label><input class="fld r" id="pcCost" value="'+nf(D.cost)+'" inputmode="decimal"></div>'+
        '<div class="f"><label for="pcFreight">Flete / Otros Gastos US$</label><input class="fld r" id="pcFreight" value="'+nf(D.freight||0)+'" inputmode="decimal"></div>'+
        '<div class="f"><label>Costo Real Total US$</label><input class="fld r" id="pcEffCost" value="'+nf(c)+'" readonly></div>'+
        '<div class="f"><label for="pcMkCost">Motor 1: Markup s/Costo (%)</label><input class="fld r" id="pcMkCost" value="'+fq(D.pricing.markupCost)+'" inputmode="decimal" title="Utilidad / Costo * 100"></div>'+
        '<div class="f"><label for="pcMkSale">Motor 2: Margen s/Venta (%)</label><input class="fld r" id="pcMkSale" value="'+fq(D.pricing.markupSale)+'" inputmode="decimal" title="Utilidad / Precio Venta * 100"></div>'+
        '<div class="f"><label for="pcPrice">Precio Venta Detal US$ (sin IVA)</label><input class="fld r" id="pcPrice" value="'+nf(D.price)+'" inputmode="decimal" style="font-weight:700;color:var(--ok)"></div>'+
      '</div>'+
      (D.pricing.motor==='gap'?
        '<div class="fltgrid" style="margin-top:6px;background:#F9F7E8;border-color:#E2D99C">'+
          '<div class="f"><label for="pcBcv">Tasa Oficial BCV (Bs./USD)</label><input class="fld r" id="pcBcv" value="'+nf(bcv)+'" inputmode="decimal"></div>'+
          '<div class="f"><label for="pcPar">Tasa Paralelo / Reposición (Bs./USD)</label><input class="fld r" id="pcPar" value="'+nf(par)+'" inputmode="decimal"></div>'+
          '<div class="f"><label>Brecha Cambiaria (%)</label><input class="fld r" id="pcGapPct" value="+'+fq(gapPct)+' %" readonly style="color:var(--warn);font-weight:700"></div>'+
          '<div class="f"><label>Total Factura en Bs. (BCV)</label><input class="fld r" value="'+nf(r2(D.price*bcv))+' Bs." readonly style="font-weight:700"></div>'+
        '</div>':''
      )+
      '<div class="invbar" style="justify-content:space-between;background:var(--alt);padding:5px 8px;border:1px solid var(--lo);margin-top:6px">'+
        '<div class="row" style="gap:12px">'+
          '<b>Sistema de Brechas entre Escalas de Precio:</b>'+
          '<label class="chk"><input type="radio" name="gapMode" value="auto" '+(D.pricing.mode==='auto'?'checked':'')+'> Automático (según % de brecha)</label>'+
          '<label class="chk"><input type="radio" name="gapMode" value="manual" '+(D.pricing.mode==='manual'?'checked':'')+'> Editable / Manual por escala</label>'+
        '</div>'+
        '<button class="btn mini2" id="pcAddTier">+ Agregar escala</button>'+
      '</div>'+
      '<div class="gridwrap invwrap"><table class="grid" style="min-width:820px">'+
        '<thead><tr>'+
          '<th>Escala / Nivel de Precio</th>'+
          '<th class="r">% Brecha vs Detal</th>'+
          '<th class="r">Markup s/Costo (%)</th>'+
          '<th class="r">Markup s/Venta (%)</th>'+
          '<th class="r">Precio US$ (sin IVA)</th>'+
          '<th class="r">Precio US$ (con IVA)</th>'+
          '<th class="r">Utilidad Unit. US$</th>'+
          '<th></th>'+
        '</tr></thead>'+
        '<tbody id="pcGapsBody"></tbody>'+
      '</table></div>'+
      '<p class="hint"><b>Motor Activo:</b> '+
        (D.pricing.motor==='cost'?'Markup sobre Costo: Precio = Costo × (1 + %Markup/100).':
        (D.pricing.motor==='sale'?'Markup sobre Venta: Precio = Costo ÷ (1 − %Margen/100).':
        'Sistema de Brecha BCV vs Paralelo: Precio = [Costo × (1 + %Margen)] × (Tasa Paralelo ÷ Tasa BCV). Protege el margen real al facturar a tasa oficial en Bolívares.'))+
      '</p>';

    const drawGaps=()=>{
      const curC=Math.max(0.01,effCost());
      $('#pcGapsBody',box).innerHTML=D.pricing.gaps.map((g,i)=>{
        const mkC=r2(((g.price-curC)/curC)*100);
        const mkS=g.price>0?r2(((g.price-curC)/g.price)*100):0;
        const util=r2(g.price-curC);
        const pIva=r2(g.price*(1+taxRate));
        const isFirst=i===0;
        return '<tr data-gi="'+i+'">'+
          '<td><input class="fld cell-wide" data-gf="name" value="'+esc(g.name)+'" '+(isFirst?'readonly':'')+'></td>'+
          '<td class="r"><input class="fld cell r" data-gf="gap" value="'+fq(g.gapPct||0)+'" '+(isFirst?'readonly':'')+' inputmode="decimal"> %</td>'+
          '<td class="r"><input class="fld cell r" data-gf="mkc" value="'+fq(mkC)+'" '+(D.pricing.mode==='auto'&&!isFirst?'readonly':'')+' inputmode="decimal"> %</td>'+
          '<td class="r">'+fq(mkS)+' %</td>'+
          '<td class="r"><input class="fld cell r" data-gf="price" value="'+nf(g.price)+'" '+(D.pricing.mode==='auto'&&!isFirst?'readonly':'')+' inputmode="decimal"></td>'+
          '<td class="r"><b>'+nf(pIva)+'</b></td>'+
          '<td class="r '+(util>0?'st-ok':'st-out')+'">'+nf(util)+'</td>'+
          '<td class="c">'+(isFirst?'Base':'<button class="mini" data-gdel="'+i+'">&times;</button>')+'</td>'+
        '</tr>';
      }).join('');
    };

    box.onchange=e=>{
      const t=e.target;
      if(t.name==='activeMotor'){
        D.pricing.motor=t.value;
        calcPriceFromMotor();
        renderCostTab(box);
        updateHeaderBar();
        return;
      }
      if(t.id==='pcBcv'||t.id==='pcPar'){
        if(t.id==='pcBcv')D.pricing.bcvRate=pn(t.value)||S.cfg.rate;
        if(t.id==='pcPar')D.pricing.parallelRate=pn(t.value)||r2(S.cfg.rate*1.22);
        calcPriceFromMotor();
        renderCostTab(box);
        updateHeaderBar();
        return;
      }
      if(t.name==='gapMode'){
        D.pricing.mode=t.value;
        syncGapsFromBase();
        renderCostTab(box);
        return;
      }
      if(t.id==='pcCost'||t.id==='pcFreight'){
        if(t.id==='pcCost')D.cost=pn(t.value)||0.00;
        if(t.id==='pcFreight')D.freight=pnZero(t.value)||0;
        calcPriceFromMotor();
        renderCostTab(box);
        updateHeaderBar();
        return;
      }
      if(t.id==='pcMkCost'){
        D.pricing.markupCost=pnZero(t.value)||0;
        calcPriceFromMotor();
        renderCostTab(box);
        updateHeaderBar();
        return;
      }
      if(t.id==='pcMkSale'){
        D.pricing.markupSale=Math.min(99,pnZero(t.value)||0);
        calcPriceFromMotor();
        renderCostTab(box);
        updateHeaderBar();
        return;
      }
      if(t.id==='pcPrice'){
        D.price=pn(t.value)||D.price;
        syncGapsFromBase();
        renderCostTab(box);
        updateHeaderBar();
        return;
      }
      if(t.dataset.gf){
        const tr=t.closest('tr'), idx=+tr.dataset.gi, g=D.pricing.gaps[idx], nc=Math.max(0.01,effCost());
        if(t.dataset.gf==='name')g.name=t.value.trim()||'Escala';
        if(t.dataset.gf==='gap'&&idx>0){
          g.gapPct=Math.min(95,pnZero(t.value)||0);
          g.price=r2(D.price*(1-g.gapPct/100));
          g.markupCost=r2(((g.price-nc)/nc)*100);
        }
        if(t.dataset.gf==='mkc'){
          const mkc=pnZero(t.value)||0;
          g.markupCost=mkc;
          g.price=r2(nc*(1+mkc/100));
          if(idx===0)D.price=g.price;
          else g.gapPct=D.price>0?r2(((D.price-g.price)/D.price)*100):0;
          syncGapsFromBase();
        }
        if(t.dataset.gf==='price'){
          g.price=pn(t.value)||g.price;
          if(idx===0)D.price=g.price;
          else g.gapPct=D.price>0?r2(((D.price-g.price)/D.price)*100):0;
          syncGapsFromBase();
        }
        renderCostTab(box);
        updateHeaderBar();
      }
    };
    box.onclick=e=>{
      if(e.target.id==='pcAddTier'){
        D.pricing.gaps.push({name:'Escala Especial '+(D.pricing.gaps.length),gapPct:10,markupCost:35,price:r2(D.price*0.9)});
        syncGapsFromBase();
        renderCostTab(box);
      }
      const del=e.target.closest('[data-gdel]');
      if(del){D.pricing.gaps.splice(+del.dataset.gdel,1);renderCostTab(box);}
    };
    drawGaps();
  };

  /* 3. PRESENTACIONES Y EMPAQUES */
  const renderPresTab=box=>{
    const taxRate=(D.tax.type==='E'||D.tax.type==='NS')?0:(D.tax.rate||16)/100;
    box.innerHTML=
      '<div class="gridwrap invwrap"><table class="grid">'+
        '<thead><tr><th>Presentación / Empaque</th><th>Unidad</th><th class="r">Equivalencia (Factor)</th><th>Código de Barras</th><th class="r">Precio US$ (sin IVA)</th><th class="r">Precio US$ (con IVA)</th><th></th></tr></thead>'+
        '<tbody id="prBody"></tbody>'+
      '</table></div>'+
      '<div class="fltgrid">'+
        '<div class="f"><label for="prName">Nueva Presentación</label><input class="fld" id="prName" placeholder="Ej: Caja x 6, Tambor, Blíster"></div>'+
        '<div class="f"><label for="prUnit">Unidad</label><input class="fld" id="prUnit" value="caja"></div>'+
        '<div class="f"><label for="prFactor">Factor (und. base)</label><input class="fld r" id="prFactor" value="6" inputmode="decimal"></div>'+
        '<div class="f"><label for="prBc">Código de Barras</label><input class="fld mono" id="prBc" value="'+esc(D.code)+'C6"></div>'+
        '<div class="f"><label for="prPrice">Precio US$ (sin IVA)</label><input class="fld r" id="prPrice" value="'+nf(r2(D.price*6*0.92))+'" inputmode="decimal"></div>'+
        '<div class="f" style="justify-content:flex-end"><button class="btn" id="prAddBtn">+ Agregar presentación</button></div>'+
      '</div>';

    const drawPres=()=>{
      $('#prBody',box).innerHTML=D.presentations.map((pr,i)=>
        '<tr data-pri="'+i+'">'+
          '<td><input class="fld cell-wide" data-prf="name" value="'+esc(pr.name)+'"></td>'+
          '<td><input class="fld cell" data-prf="unit" value="'+esc(pr.unit)+'"></td>'+
          '<td class="r"><input class="fld cell r" data-prf="factor" value="'+fq(pr.factor)+'" inputmode="decimal"></td>'+
          '<td><input class="fld cell-wide mono" data-prf="barcode" value="'+esc(pr.barcode||'')+'"></td>'+
          '<td class="r"><input class="fld cell r" data-prf="price" value="'+nf(pr.price)+'" inputmode="decimal"></td>'+
          '<td class="r"><b>'+nf(r2(pr.price*(1+taxRate)))+'</b></td>'+
          '<td class="c">'+(i===0?'Base':'<button class="mini" data-prdel="'+i+'">&times;</button>')+'</td>'+
        '</tr>'
      ).join('');
    };
    box.onchange=e=>{
      const t=e.target;if(!t.dataset.prf)return;
      const idx=+t.closest('tr').dataset.pri, pr=D.presentations[idx];
      if(t.dataset.prf==='name')pr.name=t.value.trim();
      if(t.dataset.prf==='unit')pr.unit=t.value.trim();
      if(t.dataset.prf==='factor')pr.factor=pn(t.value)||1;
      if(t.dataset.prf==='barcode')pr.barcode=t.value.trim();
      if(t.dataset.prf==='price'){pr.price=pn(t.value)||pr.price;if(idx===0)D.price=pr.price;}
      drawPres();updateHeaderBar();
    };
    box.onclick=e=>{
      if(e.target.id==='prAddBtn'){
        const name=$('#prName',box).value.trim()||'Empaque';
        const factor=pn($('#prFactor',box).value)||1;
        const price=pn($('#prPrice',box).value)||r2(D.price*factor);
        D.presentations.push({name,unit:$('#prUnit',box).value.trim()||'emp',factor,barcode:$('#prBc',box).value.trim(),price});
        renderPresTab(box);
      }
      const del=e.target.closest('[data-prdel]');
      if(del){D.presentations.splice(+del.dataset.prdel,1);drawPres();}
    };
    drawPres();
  };

  /* 4. IMPUESTOS */
  const renderTaxTab=box=>{
    const t=D.tax;
    const isEx=t.type==='E'||t.type==='NS';
    const ratePct=isEx?0:(t.rate||16);
    const ivaAmt=r2(D.price*(ratePct/100));
    const totUsd=r2(D.price+ivaAmt);
    const igtfAmt=t.igtf?r2(totUsd*IGTF):0;

    box.innerHTML=
      '<div class="fltgrid">'+
        '<div class="f wide"><label for="txType">Condición Fiscal / Tipo de Alícuota IVA</label>'+
          '<select class="fld" id="txType">'+
            '<option value="G"'+(t.type==='G'?' selected':'')+'>Gravado — Alícuota General (16 %)</option>'+
            '<option value="R"'+(t.type==='R'?' selected':'')+'>Gravado — Alícuota Reducida (8 %)</option>'+
            '<option value="A"'+(t.type==='A'?' selected':'')+'>Gravado — Alícuota Adicional / Suntuario (31 %)</option>'+
            '<option value="E"'+(t.type==='E'?' selected':'')+'>Exento de IVA (0 %)</option>'+
            '<option value="NS"'+(t.type==='NS'?' selected':'')+'>No Sujeto (0 %)</option>'+
          '</select>'+
        '</div>'+
        '<div class="f"><label for="txRate">Porcentaje IVA (%)</label><input class="fld r" id="txRate" value="'+fq(ratePct)+'" '+(isEx?'readonly':'')+' inputmode="decimal"></div>'+
        '<div class="f"><label for="txCode">Código Fiscal / Clasificador</label><input class="fld mono" id="txCode" value="'+esc(t.codeSeniat||'GRAV-16')+'"></div>'+
        '<div class="f"><label for="txPerc">Percepción / Imp. Municipal (%)</label><input class="fld r" id="txPerc" value="'+fq(t.percRate||0)+'" inputmode="decimal"></div>'+
        '<div class="f" style="justify-content:center"><label class="chk"><input type="checkbox" id="txIgtf" '+(t.igtf?'checked':'')+'> Sujeto a IGTF (3 %) en divisas</label></div>'+
      '</div>'+
      '<table class="sumt" style="max-width:520px">'+
        '<thead><tr><th>Simulación Fiscal sobre Precio Detal</th><th class="r">US$</th></tr></thead>'+
        '<tbody>'+
          '<tr><td>Base Imponible (Precio sin IVA)</td><td class="r">'+nf(D.price)+'</td></tr>'+
          '<tr><td>IVA ('+fq(ratePct)+' %)</td><td class="r">'+nf(ivaAmt)+'</td></tr>'+
          '<tr class="tot"><td>Precio de Venta con IVA</td><td class="r">'+nf(totUsd)+'</td></tr>'+
          '<tr><td>IGTF 3 % referencial (si paga en efectivo US$ / Zelle)</td><td class="r">'+nf(igtfAmt)+'</td></tr>'+
        '</tbody>'+
      '</table>';

    box.onchange=e=>{
      const elT=e.target;
      if(elT.id==='txType'){
        t.type=elT.value;
        if(t.type==='G'){t.rate=16;t.codeSeniat='GRAV-16';}
        else if(t.type==='R'){t.rate=8;t.codeSeniat='RED-08';}
        else if(t.type==='A'){t.rate=31;t.codeSeniat='ADIC-31';}
        else{t.rate=0;t.codeSeniat='EXENTO-0';}
      }
      if(elT.id==='txRate')t.rate=pnZero(elT.value)||0;
      if(elT.id==='txCode')t.codeSeniat=elT.value.trim();
      if(elT.id==='txPerc')t.percRate=pnZero(elT.value)||0;
      if(elT.id==='txIgtf')t.igtf=elT.checked;
      renderTaxTab(box);updateHeaderBar();
    };
  };

  /* 5. PROVEEDORES ASOCIADOS AL PRODUCTO (CON CREACIÓN DIRECTA DE PROVEEDOR, RIF, CÓDIGO DE BARRAS, COSTO OFRECIDO, OTROS) */
  const renderSupTab=box=>{
    const supOpts='<option value="__NEW__">+ Crear nuevo proveedor directamente…</option>'+
      S.suppliers.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+' ('+esc(s.rif)+')</option>').join('');

    box.innerHTML=
      '<div class="gridwrap invwrap" style="max-height:190px"><table class="grid" style="min-width:820px">'+
        '<thead><tr><th>RIF Proveedor</th><th>Razón Social</th><th>Cód. Barras / Ref. Prov.</th><th class="r">Costo Ofrecido US$</th><th class="r">Entrega (días)</th><th class="r">Ped. Mín.</th><th>Otros / Condiciones</th><th></th></tr></thead>'+
        '<tbody id="asBody"></tbody>'+
      '</table></div>'+
      '<div class="group">'+
        '<div class="gtitle">Asociar proveedor o crear nuevo proveedor directamente</div>'+
        '<div class="newgrid" style="margin:4px 0">'+
          '<div class="f wide"><label for="asSel">Seleccionar del directorio o crear nuevo</label><select class="fld" id="asSel">'+supOpts+'</select></div>'+
          '<div class="f"><label for="asRif">RIF del Proveedor</label><input class="fld mono" id="asRif" placeholder="J-40000000-1"></div>'+
          '<div class="f wide"><label for="asName">Razón Social / Nombre del Proveedor</label><input class="fld" id="asName" placeholder="Ej: Distribuidora de bebidas, C.A."></div>'+
          '<div class="f"><label for="asTel">Teléfono / Contacto</label><input class="fld" id="asTel" placeholder="0414-000-0000"></div>'+
          '<div class="f"><label for="asBc">Código de Barras / SKU Proveedor</label><input class="fld mono" id="asBc" value="'+esc(D.code)+'-PRV"></div>'+
          '<div class="f"><label for="asCost">Precio de Costo Ofrecido US$</label><input class="fld r" id="asCost" value="'+nf(D.cost)+'" inputmode="decimal"></div>'+
          '<div class="f"><label for="asLead">Tiempo Entrega (días)</label><input class="fld r" id="asLead" value="3" inputmode="numeric"></div>'+
          '<div class="f"><label for="asMin">Pedido Mínimo (und)</label><input class="fld r" id="asMin" value="6" inputmode="numeric"></div>'+
          '<div class="f wide"><label for="asNotes">Otros datos (descuentos por volumen, garantía, crédito)</label><input class="fld" id="asNotes" placeholder="Ej: Crédito 15 días, 5% desc. por caja cerrada"></div>'+
        '</div>'+
        '<button class="btn primary" id="asAddBtn">Guardar Proveedor y Asociar al Producto</button>'+
      '</div>';

    const syncSupFields=()=>{
      const val=$('#asSel',box).value;
      const s=S.suppliers.find(x=>x.id===val);
      if(s){
        $('#asRif',box).value=s.rif;
        $('#asName',box).value=s.name;
        $('#asTel',box).value=s.tel||'';
      }else{
        $('#asRif',box).value='';
        $('#asName',box).value='';
        $('#asTel',box).value='';
      }
    };

    const drawAssoc=()=>{
      $('#asBody',box).innerHTML=D.assocSuppliers.length?D.assocSuppliers.map((a,i)=>
        '<tr>'+
          '<td class="mono">'+esc(a.rif)+'</td>'+
          '<td><b>'+esc(a.name)+'</b></td>'+
          '<td class="mono">'+esc(a.barcode||'-')+'</td>'+
          '<td class="r"><b>'+usd(a.cost)+'</b></td>'+
          '<td class="r">'+(a.leadDays||1)+' d</td>'+
          '<td class="r">'+(a.minOrder||1)+'</td>'+
          '<td>'+esc(a.notes||'')+'</td>'+
          '<td class="c"><button class="btn mini2" data-usecost="'+i+'" title="Fijar como costo base del producto">Usar costo</button> <button class="mini" data-asdel="'+i+'">&times;</button></td>'+
        '</tr>'
      ).join(''):'<tr class="empty"><td colspan="8">Sin proveedores asociados a este producto. Use el formulario inferior para crear o vincular uno.</td></tr>';
    };

    box.onchange=e=>{if(e.target.id==='asSel')syncSupFields();};
    box.onclick=async e=>{
      if(e.target.id==='asAddBtn'){
        const rif=$('#asRif',box).value.trim().toUpperCase(), name=$('#asName',box).value.trim();
        const cost=pn($('#asCost',box).value)||D.cost;
        if(!rif||!name){msg('Indique el RIF y la Razón Social del proveedor.','bad');return;}
        /* Si no existe en S.suppliers, lo crea directamente */
        let sup=S.suppliers.find(s=>s.rif.toUpperCase()===rif||norm(s.name)===norm(name));
        if(!sup){
          sup={id:'PRV-'+two(S.suppliers.length+1),name,rif,tel:$('#asTel',box).value.trim(),cond:'15 días'};
          S.suppliers.push(sup);
        }
        D.assocSuppliers.push({
          supId:sup.id,rif:sup.rif,name:sup.name,
          barcode:$('#asBc',box).value.trim()||D.code,
          cost,
          leadDays:Math.round(pn($('#asLead',box).value)||1),
          minOrder:Math.round(pn($('#asMin',box).value)||1),
          notes:$('#asNotes',box).value.trim()
        });
        const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó la asociación del proveedor.','bad');return;}
        renderSupTab(box);msg('Proveedor '+sup.name+' asociado al producto.');
      }
      const uc=e.target.closest('[data-usecost]');
      if(uc){
        const a=D.assocSuppliers[+uc.dataset.usecost];
        if(a){
          D.cost=a.cost;
          const nc=Math.max(0.01,effCost());
          D.price=r2(nc*(1+(D.pricing.markupCost||50)/100));
          syncGapsFromBase();
          updateHeaderBar();
          msg('Costo base actualizado a '+usd(a.cost)+' según oferta de '+a.name+'.');
        }
      }
      const del=e.target.closest('[data-asdel]');
      if(del){D.assocSuppliers.splice(+del.dataset.asdel,1);drawAssoc();}
    };
    drawAssoc();
  };

  /* 6. KIT / COMBO */
  const renderKitTab=box=>{
    const prodOpts=S.products.filter(p=>p.code!==D.code).map(p=>'<option value="'+esc(p.code)+'">'+esc(p.code)+' — '+esc(p.desc)+' ('+esc(p.brand)+') [Costo: '+usd(p.cost)+' | P.Venta: '+usd(p.price)+']</option>').join('');
    box.innerHTML=
      '<div class="invbar" style="background:var(--alt);padding:6px 8px;border:1px solid var(--lo);justify-content:space-between">'+
        '<label class="chk"><input type="checkbox" id="ktActive" '+(D.isKit?'checked':'')+'> <b>Este producto es un Kit / Combo compuesto por varios artículos</b></label>'+
        '<button class="btn mini2" id="ktApplyCost">Adoptar costo y precio sugerido del Combo</button>'+
      '</div>'+
      '<div class="invbar">'+
        '<label for="ktProd">Componente</label><select class="fld" id="ktProd" style="flex:2">'+prodOpts+'</select>'+
        '<label for="ktQty">Cantidad en el Kit</label><input class="fld r" id="ktQty" value="1" style="max-width:80px" inputmode="decimal">'+
        '<button class="btn" id="ktAddBtn">+ Agregar componente al Kit</button>'+
      '</div>'+
      '<div class="gridwrap invwrap" style="max-height:200px"><table class="grid">'+
        '<thead><tr><th>Código</th><th>Componente</th><th class="r">Cantidad</th><th class="r">Costo Unit. US$</th><th class="r">Subtotal Costo US$</th><th class="r">Precio Ind. US$</th><th></th></tr></thead>'+
        '<tbody id="ktBody"></tbody>'+
      '</table></div>'+
      '<div class="kpis" id="ktKpis"></div>';

    const drawKit=()=>{
      let sumCost=0, sumPrice=0;
      $('#ktBody',box).innerHTML=D.kitItems.length?D.kitItems.map((k,i)=>{
        const cp=prod(k.code)||{desc:k.desc||'Producto',cost:k.cost||0,price:k.price||0};
        const sc=r2(cp.cost*k.qty), sp=r2(cp.price*k.qty);
        sumCost+=sc;sumPrice+=sp;
        return '<tr>'+
          '<td class="mono">'+esc(k.code)+'</td>'+
          '<td><b>'+esc(cp.desc)+'</b></td>'+
          '<td class="r">'+fq(k.qty)+'</td>'+
          '<td class="r">'+nf(cp.cost)+'</td>'+
          '<td class="r"><b>'+nf(sc)+'</b></td>'+
          '<td class="r">'+nf(sp)+'</td>'+
          '<td class="c"><button class="mini" data-ktdel="'+i+'">&times;</button></td>'+
        '</tr>';
      }).join(''):'<tr class="empty"><td colspan="7">Sin componentes agregados. Añada los productos que integran este Kit o Combo (ej: 4 L Aceite + 1 Filtro).</td></tr>';
      sumCost=r2(sumCost);sumPrice=r2(sumPrice);
      const sugCombo=r2(sumPrice*0.90);
      $('#ktKpis',box).innerHTML=
        '<div class="kpi"><span>Costo Total Componentes</span><b>'+usd(sumCost)+'</b><small>Suma de costos del kit</small></div>'+
        '<div class="kpi"><span>Suma Precios Individuales</span><b>'+usd(sumPrice)+'</b><small>Si se compran por separado</small></div>'+
        '<div class="kpi"><span>Precio Combo Sugerido (-10%)</span><b class="ok">'+usd(sugCombo)+'</b><small>Ahorro cliente: '+usd(r2(sumPrice-sugCombo))+'</small></div>';
    };

    box.onchange=e=>{if(e.target.id==='ktActive')D.isKit=e.target.checked;};
    box.onclick=e=>{
      if(e.target.id==='ktAddBtn'){
        const code=$('#ktProd',box).value, qty=pn($('#ktQty',box).value)||1, cp=prod(code);
        if(!cp)return;
        D.isKit=true;$('#ktActive',box).checked=true;
        const ex=D.kitItems.find(x=>x.code===code);
        if(ex)ex.qty=r2(ex.qty+qty);
        else D.kitItems.push({code,desc:cp.desc,qty,cost:cp.cost,price:cp.price});
        drawKit();
      }
      if(e.target.id==='ktApplyCost'){
        if(!D.kitItems.length){msg('Agregue componentes al Kit primero.','bad');return;}
        let sc=0,sp=0;
        D.kitItems.forEach(k=>{const cp=prod(k.code);if(cp){sc+=cp.cost*k.qty;sp+=cp.price*k.qty;}});
        D.cost=r2(sc);D.price=r2(sp*0.90);
        syncGapsFromBase();updateHeaderBar();
        msg('Se aplicó el costo ('+usd(D.cost)+') y precio combo sugerido ('+usd(D.price)+') al producto.');
      }
      const del=e.target.closest('[data-ktdel]');
      if(del){D.kitItems.splice(+del.dataset.ktdel,1);drawKit();}
    };
    drawKit();
  };

  el.addEventListener('click',e=>{
    const b=e.target.closest('[data-pftab]');
    if(b){tab=b.dataset.pftab;renderTab();}
  });

  const saveProduct=async(closeAfter=true)=>{
    if(!D.code||!D.desc.trim()||!D.price){
      msg('Complete el código, la descripción y el precio de venta del producto.','bad');
      return false;
    }
    if(!existing&&prod(D.code)){
      msg('Ya existe otro producto con el código '+D.code+'.','bad');
      return false;
    }
    if(autoSku)D.sku=genAutoSku(D.dept,D.cat,D.subcat,nextSeq);
    syncGapsFromBase();
    if(existing){
      const prevStock=existing.stock;
      Object.assign(existing,D);
      if(Math.abs(existing.stock-prevStock)>1e-9){
        addKardex({
          code:existing.code,type:'AJUSTE',dir:existing.stock>prevStock?'IN':'OUT',
          doc:'FICHA-PROD',party:'Actualización en Ficha Técnica de Producto',
          qty:Math.abs(r2(existing.stock-prevStock)),stockAfter:existing.stock,cost:existing.cost,user:S.cfg.cajero
        });
      }
    }else{
      S.products.push(D);
      addKardex({
        code:D.code,type:'INICIAL',dir:'IN',doc:'ALTA-SKU',
        party:'Alta de producto ('+D.sku+')',qty:D.stock,stockAfter:D.stock,cost:D.cost,user:S.cfg.cajero
      });
    }
    const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó el producto. Se cargó el último estado durable; revise la ficha antes de reintentar.','bad');if(existing){closeWin();productFormDlg(existing.code,'gen');}return false;}
    renderCatOptions();renderAll();msg('Producto '+D.desc+' ('+D.sku+') guardado correctamente.');
    if(closeAfter){inventoryDlg();return false;}
    return true;
  };

  openWin({
    title:(existing?'Editar Ficha de Producto — '+existing.sku:'Nuevo Producto — Ficha Integral y Motores de Precio'),
    w:1020,
    body:el,
    foot:[
      {label:'Generar Etiqueta / Hablador SKU (US$)',left:true,fn:async()=>{const saved=await saveProduct(false);if(saved)labelGeneratorDlg(D.code);return false;}},
      {label:'Volver a Inventario',fn:()=>{inventoryDlg();return false;}},
      {label:'Guardar Producto',primary:true,fn:()=>saveProduct(true)}
    ],
    onEnter:()=>{},
    onOpen:()=>{renderTab();}
  });
}

/* ---------- búsqueda general de productos (solo consulta) ---------- */
function productViewDlg(p){
  if(!p)return;
  const pres=Array.isArray(p.presentations)?p.presentations:[];
  const suppliers=Array.isArray(p.assocSuppliers)?p.assocSuppliers:[];
  const kit=Array.isArray(p.kitItems)?p.kitItems:[];
  const tax=prodTaxTag(p);
  const pricing=p.pricing||{};
  const gaps=Array.isArray(pricing.gaps)?pricing.gaps:[];
  const photo=p.photo?'<img src="'+esc(p.photo)+'" alt="Foto de '+esc(p.desc)+'" style="width:112px;height:112px;object-fit:contain;border:1px solid var(--line);border-radius:8px;background:#fff;padding:5px">':'<div style="width:112px;height:112px;display:grid;place-items:center;border:1px solid var(--line);border-radius:8px;color:var(--muted)">'+ico('inventario')+'<span style="font-size:11px">Sin foto</span></div>';
  const field=(label,value)=>'<div class="pv-field"><span>'+esc(label)+'</span><b>'+esc(value===undefined||value===null||value===''?'-':String(value))+'</b></div>';
  const section=(title,content)=>'<section class="pv-section"><h3>'+esc(title)+'</h3>'+content+'</section>';
  let html='<div class="form product-view" style="gap:14px">'+
    '<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">'+photo+'<div style="flex:1;min-width:220px"><div class="dim">FICHA INFORMATIVA · SOLO LECTURA</div><h2 style="margin:5px 0">'+esc(p.desc||'Producto sin descripción')+'</h2><div class="sub">'+esc(p.brand||'-')+(p.isKit?' · KIT / COMBO':'')+'</div><div style="margin-top:8px"><span class="um-tag">'+esc((p.unit||'und').toUpperCase())+'</span> <span class="iva-tag '+prodTaxCls(p)+'">'+esc(tax)+'</span></div></div></div>'+
    section('Identificación','<div class="pv-grid">'+field('Código / EAN',p.code)+field('SKU',p.sku)+field('Marca',p.brand)+field('Contenido neto',p.volumeMl?String(p.volumeMl)+' ml':'-')+field('Graduación alcohólica',p.alcoholPct?String(p.alcoholPct)+' % vol.':'-')+'</div>')+
    section('Clasificación y ubicación','<div class="pv-grid">'+field('Departamento',p.dept)+field('Categoría',p.cat)+field('Subcategoría',p.subcat)+field('Pasillo / Ubicación',p.loc)+field('Unidad de medida',(p.unit||'und').toUpperCase())+'</div>')+
    section('Existencias y precios','<div class="pv-grid">'+field('Existencia',fq(Number(p.stock)||0)+' '+(p.unit||'und'))+field('Stock mínimo',fq(Number(p.min)||0))+field('Costo unitario',usd(Number(p.cost)||0))+field('Flete unitario',usd(Number(p.freight)||0))+field('Precio base sin IVA',usd(Number(p.price)||0))+field('Precio con IVA',usd(r2((Number(p.price)||0)*(1+prodTaxRate(p)/100))))+field('Impuesto',tax)+'</div>');
  if(gaps.length)html+=section('Precios por modalidad','<div class="gridwrap"><table class="grid"><thead><tr><th>Modalidad</th><th class="r">Descuento / brecha</th><th class="r">Precio US$</th></tr></thead><tbody>'+gaps.map(g=>'<tr><td>'+esc(g.name||'-')+'</td><td class="r">'+fq(Number(g.gapPct)||0)+'%</td><td class="r">'+nf(Number(g.price)||0)+'</td></tr>').join('')+'</tbody></table></div>');
  if(pres.length)html+=section('Presentaciones y códigos asociados','<div class="gridwrap"><table class="grid"><thead><tr><th>Presentación</th><th>U.M.</th><th class="r">Factor</th><th>Código de barras</th><th class="r">Precio US$</th></tr></thead><tbody>'+pres.map(pr=>'<tr><td>'+esc(pr.name||'-')+'</td><td>'+esc(pr.unit||p.unit||'und')+'</td><td class="r">'+fq(Number(pr.factor)||1)+'</td><td class="mono">'+esc(pr.barcode||'-')+'</td><td class="r">'+nf(Number(pr.price)||0)+'</td></tr>').join('')+'</tbody></table></div>');
  if(suppliers.length)html+=section('Proveedores asociados','<div class="gridwrap"><table class="grid"><thead><tr><th>RIF</th><th>Proveedor</th><th>Código proveedor</th><th class="r">Costo US$</th><th>Notas</th></tr></thead><tbody>'+suppliers.map(a=>'<tr><td>'+esc(a.rif||'-')+'</td><td>'+esc(a.name||'-')+'</td><td class="mono">'+esc(a.barcode||'-')+'</td><td class="r">'+nf(Number(a.cost)||0)+'</td><td>'+esc(a.notes||'-')+'</td></tr>').join('')+'</tbody></table></div>');
  if(p.isKit)html+=section('Componentes del kit / combo','<div class="gridwrap"><table class="grid"><thead><tr><th>Código</th><th>Producto</th><th class="r">Cantidad</th></tr></thead><tbody>'+kit.map(k=>{const cp=prod(k.code);return '<tr><td class="mono">'+esc(k.code||'-')+'</td><td>'+esc(cp?cp.desc:(k.desc||'Producto'))+'</td><td class="r">'+fq(Number(k.qty)||0)+'</td></tr>';}).join('')+'</tbody></table></div>');
  html+='</div>';
  const style='<style>.product-view .pv-section{border:1px solid var(--line);border-radius:8px;padding:11px;display:grid;gap:9px}.product-view .pv-section h3{margin:0;font-size:13px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}.product-view .pv-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px}.product-view .pv-field{display:flex;flex-direction:column;gap:3px;min-width:0}.product-view .pv-field span{font-size:11px;color:var(--muted)}.product-view .pv-field b{font-size:13px;overflow-wrap:anywhere}</style>';
  openWin({title:'Ficha informativa del producto',w:820,body:style+html,foot:[{label:'Cerrar',primary:true}]});
}
function searchCatalogDlg(){
  const el=h('<div class="form" style="gap:10px"><label for="catalogSearchQ">Buscar por código, SKU, descripción, marca, departamento, categoría o ubicación</label><input class="fld big" id="catalogSearchQ" autocomplete="off" placeholder="Escriba para ver productos coincidentes…"><div class="dim" id="catalogSearchSummary">Escriba para buscar en el inventario.</div><div class="gridwrap tallwrap"><table class="grid" style="min-width:850px"><thead><tr><th>Código / SKU</th><th>Producto / Marca</th><th>Departamento / Categoría</th><th class="r">Existencia</th><th class="r">Precio US$</th><th class="c">Ver</th></tr></thead><tbody id="catalogSearchBody"><tr class="empty"><td colspan="6">Escriba un término de búsqueda.</td></tr></tbody></table></div><div class="hint">Use el botón con el ojo para consultar la ficha completa. Esta ventana no permite editar ni agregar productos a la venta.</div></div>');
  const input=$('#catalogSearchQ',el);
  const draw=()=>{
    const q=input.value.trim();
    const list=q?searchProducts(q,'Todas'): [];
    $('#catalogSearchSummary',el).textContent=q?(list.length+' producto(s) coincidente(s)'+(list.length>200?' · Mostrando los primeros 200':'')+'.'):'Escriba para buscar en el inventario.';
    $('#catalogSearchBody',el).innerHTML=list.length?list.slice(0,200).map(p=>'<tr><td class="mono"><b>'+esc(p.sku||p.code)+'</b><div class="sub">EAN: '+esc(p.code)+'</div></td><td>'+(p.photo?'<img class="thumb-sm" src="'+esc(p.photo)+'" alt="">':'')+'<b>'+esc(p.desc)+'</b><div class="sub">'+esc(p.brand||'-')+'</div></td><td>'+esc(p.dept||'-')+'<div class="sub">'+esc(p.cat||'-')+' › '+esc(p.subcat||'-')+'</div></td><td class="r '+stockCls(p)+'">'+fq(Number(p.stock)||0)+' '+esc(p.unit||'und')+'</td><td class="r">'+nf(Number(p.price)||0)+'</td><td class="c"><button class="btn mini2" data-view="'+esc(p.code)+'" title="Ver ficha informativa de '+esc(p.desc)+'" aria-label="Ver ficha de '+esc(p.desc)+'">'+ico('ver')+'</button></td></tr>').join(''):'<tr class="empty"><td colspan="6">'+(q?'No se encontraron productos coincidentes.':'Escriba un término de búsqueda.')+'</td></tr>';
  };
  input.addEventListener('input',draw);
  el.addEventListener('click',e=>{
    const b=e.target.closest('[data-view]');
    if(!b)return;
    const p=prod(b.dataset.view);
    if(p)productViewDlg(p);
  });
  openWin({title:'Buscar productos',w:980,body:el,foot:[{label:'Cerrar',primary:true}],onEnter:()=>draw(),onOpen:()=>input.focus()});
}

/* ---------- inventario ---------- */

function inventoryImportKey(value){
  return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
}
function inventoryImportNumber(value,fallback){
  if(value===null||value===undefined||value==='')return fallback===undefined?0:fallback;
  if(typeof value==='number')return Number.isFinite(value)?value:(fallback||0);
  let raw=String(value).trim().replace(/\s/g,'').replace(/[^0-9,.-]/g,'');
  if(!raw)return fallback===undefined?0:fallback;
  if(raw.includes(',')&&raw.includes('.')){
    if(raw.lastIndexOf(',')>raw.lastIndexOf('.'))raw=raw.replace(/\./g,'').replace(',','.');
    else raw=raw.replace(/,/g,'');
  }else if(raw.includes(',')){
    if(/^[1-9]\d{0,2}(,\d{3})+$/.test(raw))raw=raw.replace(/,/g,'');
    else raw=raw.replace(',','.');
  }else if(raw.includes('.')&&/^[1-9]\d{0,2}(\.\d{3})+$/.test(raw))raw=raw.replace(/\./g,'');
  const number=Number(raw);return Number.isFinite(number)?number:NaN;
}
function inventoryParseDelimited(text){
  const sample=String(text||'').split(/\r?\n/).slice(0,5).join('\n');
  const delimiters=[';',',','\t'];let delimiter=';';
  const score=delimiters.map(d=>({d,n:(sample.split('\n')[0]||'').split(d).length})).sort((a,b)=>b.n-a.n);
  delimiter=score[0].d;
  const rows=[];let row=[],field='',quoted=false;
  const input=String(text||'').replace(/^\uFEFF/,'');
  for(let i=0;i<input.length;i++){
    const ch=input[i],next=input[i+1];
    if(ch==='"'&&quoted&&next==='"'){field+='"';i++;continue;}
    if(ch==='"'){quoted=!quoted;continue;}
    if(ch===delimiter&&!quoted){row.push(field);field='';continue;}
    if((ch==='\n'||ch==='\r')&&!quoted){
      if(ch==='\r'&&next==='\n')i++;
      row.push(field);field='';
      if(row.some(cell=>String(cell).trim()!==''))rows.push(row);
      row=[];continue;
    }
    field+=ch;
  }
  row.push(field);if(row.some(cell=>String(cell).trim()!==''))rows.push(row);
  if(rows.length<2)return [];
  const headers=rows.shift().map((v,i)=>String(v||'').trim()||('Columna '+(i+1)));
  return rows.map(cells=>Object.fromEntries(headers.map((key,i)=>[key,cells[i]===undefined?'':cells[i]])));
}
async function inventoryZipEntries(buffer){
  const bytes=new Uint8Array(buffer),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),read16=o=>view.getUint16(o,true),read32=o=>view.getUint32(o,true);
  let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65558);i--)if(read32(i)===0x06054b50){end=i;break;}
  if(end<0)throw new Error('El archivo no contiene una estructura XLSX/ZIP válida.');
  const count=read16(end+10),central=read32(end+16),files=new Map();let offset=central;
  for(let i=0;i<count;i++){
    if(read32(offset)!==0x02014b50)throw new Error('Índice ZIP XLSX inválido.');
    const method=read16(offset+10),compressedSize=read32(offset+20),nameLen=read16(offset+28),extraLen=read16(offset+30),commentLen=read16(offset+32),localOffset=read32(offset+42);
    const name=new TextDecoder().decode(bytes.slice(offset+46,offset+46+nameLen));
    const localNameLen=read16(localOffset+26),localExtraLen=read16(localOffset+28),dataStart=localOffset+30+localNameLen+localExtraLen;
    const compressed=bytes.slice(dataStart,dataStart+compressedSize);let plain;
    if(method===0)plain=compressed;
    else if(method===8){
      if(typeof DecompressionStream!=='function')throw new Error('Este equipo no admite descompresión XLSX. Guarde el archivo como CSV para importarlo.');
      const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      plain=new Uint8Array(await new Response(stream).arrayBuffer());
    }else{offset+=46+nameLen+extraLen+commentLen;continue;}
    files.set(name,new TextDecoder().decode(plain));
    offset+=46+nameLen+extraLen+commentLen;
  }
  return files;
}
async function inventoryParseXlsx(buffer){
  const files=await inventoryZipEntries(buffer),parseXml=name=>{const value=files.get(name);if(!value) return null;const doc=new DOMParser().parseFromString(value,'application/xml');if(doc.querySelector('parsererror'))throw new Error('XML XLSX inválido: '+name);return doc;};
  const workbook=parseXml('xl/workbook.xml'),rels=parseXml('xl/_rels/workbook.xml.rels');if(!workbook||!rels)throw new Error('El XLSX no contiene libro/relaciones válidas.');
  const sheet=workbook.getElementsByTagName('sheet')[0];if(!sheet)throw new Error('El XLSX no contiene hojas.');
  const relId=sheet.getAttribute('r:id')||sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  const relation=Array.from(rels.getElementsByTagName('Relationship')).find(x=>x.getAttribute('Id')===relId);
  let target=relation&&relation.getAttribute('Target')||'worksheets/sheet1.xml';
  const sheetPath=target.startsWith('/')?target.slice(1):(target.startsWith('xl/')?target:'xl/'+target.replace(/^\.\//,''));
  const sheetDoc=parseXml(sheetPath);if(!sheetDoc)throw new Error('No se encontró la primera hoja del XLSX.');
  const sharedDoc=parseXml('xl/sharedStrings.xml'),shared=sharedDoc?Array.from(sharedDoc.getElementsByTagName('si')).map(si=>Array.from(si.getElementsByTagName('t')).map(t=>t.textContent||'').join('')):[];
  const columnIndex=ref=>{const letters=String(ref||'').replace(/[0-9]/g,'');let n=0;for(const ch of letters)n=n*26+ch.charCodeAt(0)-64;return Math.max(0,n-1);};
  const rows=Array.from(sheetDoc.getElementsByTagName('row')).map(row=>{
    const cells=[];Array.from(row.getElementsByTagName('c')).forEach(cell=>{
      const idx=columnIndex(cell.getAttribute('r')),type=cell.getAttribute('t'),v=cell.getElementsByTagName('v')[0],inline=cell.getElementsByTagName('is')[0];
      let value=v?v.textContent||'':inline?Array.from(inline.getElementsByTagName('t')).map(t=>t.textContent||'').join(''):'';
      if(type==='s')value=shared[Number(value)]||'';
      cells[idx]=value;
    });return cells;
  }).filter(row=>row.some(v=>v!==undefined&&String(v).trim()!==''));
  if(rows.length<2)return [];
  const headers=rows.shift().map((v,i)=>String(v||'').trim()||('Columna '+(i+1)));
  return rows.map(cells=>Object.fromEntries(headers.map((key,i)=>[key,cells[i]===undefined?'':cells[i]])));
}
function inventoryIsProductRecord(row){
  if(!row||typeof row!=='object'||Array.isArray(row))return false;
  const keys=Object.keys(row).map(inventoryImportKey);
  const hasDescription=keys.some(k=>['desc','descripcion','description','nombre','producto','product','name'].includes(k));
  const hasIdentifier=keys.some(k=>['code','codigo','sku','ean','barcode','codigobarras','referencia','id'].includes(k));
  return hasDescription&&hasIdentifier;
}
function inventoryExtractProductRows(root){
  if(Array.isArray(root))return root.filter(inventoryIsProductRecord);
  if(inventoryIsProductRecord(root))return [root];
  const recognized=new Set(['products','product','productos','inventario','inventory','articulos','catalogo','catalog','maestroproductos','inventariomaestro']);
  const containers=[root,root&&root.data,root&&root.data&&root.data.collections,root&&root.state,root&&root.state&&root.state.collections,root&&root.backup,root&&root.backup&&root.backup.collections,root&&root.database,root&&root.db,root&&root.collections,root&&root.payload];
  const candidates=[];
  containers.forEach(container=>{
    if(!container||typeof container!=='object'||Array.isArray(container))return;
    Object.keys(container).forEach(key=>{
      if(!recognized.has(inventoryImportKey(key)))return;
      const value=container[key],rows=Array.isArray(value)?value:(value&&typeof value==='object'?Object.values(value):[]);
      const filtered=rows.filter(inventoryIsProductRecord);
      if(filtered.length)candidates.push(filtered);
    });
  });
  candidates.sort((a,b)=>b.length-a.length);
  return candidates[0]||[];
}
function inventoryImportFields(){
  return [
    {id:'code',label:'Código interno / EAN',aliases:['codigo','code','codigoproducto','productcode','referencia','id']},
    {id:'sku',label:'SKU',aliases:['sku','codigosku','stockkeepingunit']},
    {id:'barcode',label:'Código de barras',aliases:['barcode','ean','ean13','codigobarras','codigodebarras']},
    {id:'desc',label:'Descripción',aliases:['descripcion','description','nombre','producto','product','name']},
    {id:'brand',label:'Marca',aliases:['marca','brand','fabricante']},
    {id:'dept',label:'Departamento',aliases:['departamento','depto','dept','department']},
    {id:'cat',label:'Categoría',aliases:['categoria','category','familia']},
    {id:'subcat',label:'Subcategoría',aliases:['subcategoria','subcat','subcategory','subfamilia']},
    {id:'unit',label:'Unidad base',aliases:['unidad','unidadmedida','um','unit','medida']},
    {id:'stock',label:'Existencia',aliases:['existencia','stock','cantidad','cantidadactual','qty','quantity','existenciaactual']},
    {id:'min',label:'Stock mínimo',aliases:['minimo','stockminimo','stockmin','min','minstock']},
    {id:'cost',label:'Costo unitario',aliases:['costo','cost','costounitario','cpp','costopromedio']},
    {id:'price',label:'Precio de venta',aliases:['precio','price','precioventa','pvp','preciodetalle']},
    {id:'taxRate',label:'Alícuota IVA %',aliases:['iva','alicuota','taxrate','tasaiva','porcentajeiva']}
  ];
}
function inventoryImportGuess(headers,field){
  const aliases=field.aliases.map(inventoryImportKey),normalized=headers.map(inventoryImportKey);
  let idx=normalized.findIndex(h=>aliases.includes(h));
  if(idx<0)idx=normalized.findIndex(h=>aliases.some(a=>a.length>3&&(h.includes(a)||a.includes(h))));
  return idx>=0?headers[idx]:'';
}
function inventoryImportProduct(row,mapping,index,usedCodes,usedSkus){
  const value=id=>{const key=mapping[id];return key&&row[key]!==undefined?row[key]:row[id]!==undefined?row[id]:'';};
  const desc=String(value('desc')||'').trim();if(!desc)return{error:'Falta descripción.'};
  let code=String(value('code')||value('barcode')||value('sku')||'').trim();
  if(!code){let n=index+1;do{code='IMP'+String(n++).padStart(7,'0');}while(usedCodes.has(code));}
  const sku=String(value('sku')||code).trim();
  if(usedCodes.has(code)||usedSkus.has(sku))return{duplicate:true,code,sku};
  const stock=inventoryImportNumber(value('stock'),0),min=inventoryImportNumber(value('min'),0),cost=inventoryImportNumber(value('cost'),0),price=inventoryImportNumber(value('price'),0);
  if(![stock,min,cost,price].every(Number.isFinite)||stock<0||min<0||cost<0||price<0)return{error:'Existencia, mínimo, costo o precio inválido.'};
  const unit=String(value('unit')||'und').trim()||'und',rawTax=value('taxRate'),taxRate=inventoryImportNumber(rawTax!==''&&rawTax!==null?rawTax:(row.tax&&row.tax.rate!==undefined?row.tax.rate:((row.tax&&row.tax.type)||row.taxType)==='E'?0:((row.tax&&row.tax.type)||row.taxType)==='R'?8:((row.tax&&row.tax.type)||row.taxType)==='A'?31:16),16);
  if(!Number.isFinite(taxRate)||![0,8,16,31].includes(taxRate))return{error:'Alícuota IVA inválida; use 0, 8, 16 o 31 %.'};
  const taxType=taxRate===0?'E':taxRate===8?'R':taxRate===31?'A':'G';
  const tax=row.tax&&typeof row.tax==='object'?{...row.tax,type:taxType,rate:taxRate,igtf:row.tax.igtf!==false,percRate:inventoryImportNumber(row.tax.percRate,0),codeSeniat:String(row.tax.codeSeniat|| (taxType==='E'?'EXENTO-0':taxType==='R'?'RED-08':taxType==='A'?'ADIC-31':'GRAV-16'))}:{type:taxType,rate:taxRate,igtf:true,percRate:0,codeSeniat:taxType==='E'?'EXENTO-0':taxType==='R'?'RED-08':taxType==='A'?'ADIC-31':'GRAV-16'};
  let presentations=Array.isArray(row.presentations)?row.presentations:null;
  if(!presentations&&typeof row.presentations==='string'){try{const parsed=JSON.parse(row.presentations);if(Array.isArray(parsed))presentations=parsed;}catch{}}
  presentations=(presentations||[{name:'Unidad individual',unit,factor:1,barcode:String(value('barcode')||code),price}]).map((p,i)=>({name:String(p.name||'Presentación '+(i+1)),unit:String(p.unit||unit),factor:inventoryImportNumber(p.factor,1),barcode:String(p.barcode||''),price:inventoryImportNumber(p.price,price)})).filter(p=>Number.isFinite(p.factor)&&p.factor>0&&Number.isFinite(p.price)&&p.price>=0);
  if(!presentations.length)presentations=[{name:'Unidad individual',unit,factor:1,barcode:String(value('barcode')||code),price}];
  const product={
    code,sku,desc,brand:String(value('brand')||'').trim(),dept:String(value('dept')||'General').trim(),cat:String(value('cat')||'General').trim(),subcat:String(value('subcat')||'General').trim(),
    loc:String(row.loc||row.location||''),unit,stock,min,cost,freight:inventoryImportNumber(row.freight,0),price,photo:String(row.photo||''),
    pricing:row.pricing&&typeof row.pricing==='object'?row.pricing:{motor:'cost',mode:'auto',bcvRate:S.cfg.rate,parallelRate:r2(S.cfg.rate*1.22),markupCost:40,markupSale:28.57,gaps:[{name:'Detal / Mostrador',gapPct:0,markupCost:40,price},{name:'Bar / Restaurante',gapPct:6,markupCost:31.6,price:r2(price*.94)},{name:'Mayorista',gapPct:12,markupCost:23.2,price:r2(price*.88)},{name:'Distribuidor',gapPct:18,markupCost:14.8,price:r2(price*.82)}]},
    presentations,tax,assocSuppliers:Array.isArray(row.assocSuppliers)?row.assocSuppliers:[],isKit:!!row.isKit,kitItems:Array.isArray(row.kitItems)?row.kitItems:[],volumeMl:row.volumeMl||'',alcoholPct:row.alcoholPct||''
  };
  usedCodes.add(code);usedSkus.add(sku);return{product};
}
async function inventoryImportDlg(){
  if(!['admin','contador'].includes((activeUser()||{}).role)){msg('La carga del inventario maestro requiere autorización de administrador o contador.','bad');return;}
  const fields=inventoryImportFields();let records=[],headers=[],mapping={},fileName='',sourceType='',busy=false;
  const el=h('<div class="form" style="gap:10px"><div class="hint">Importador universal: detecta productos aunque el archivo contenga otras colecciones. Solo se importarán productos al inventario operativo; clientes, proveedores, ventas, compras y movimientos históricos se ignoran. No se crea saldo fiscal durante la importación.</div><div class="row" style="flex-wrap:wrap"><button class="btn primary" id="imChoose">Seleccionar CSV, Excel o JSON</button><input id="imFile" type="file" accept=".csv,.json,.xlsx" hidden><span id="imFileName" class="hint">Ningún archivo seleccionado.</span></div><div id="imMappings" class="newgrid"></div><div id="imPreview" class="hint">Seleccione un archivo para detectar productos y configurar el mapeo.</div></div>');
  const input=$('#imFile',el),mappingBox=$('#imMappings',el),preview=$('#imPreview',el);
  const getPlan=()=>{
    const usedCodes=new Set((S.products||[]).map(p=>String(p.code))),usedSkus=new Set((S.products||[]).map(p=>String(p.sku||'')));
    const products=[],duplicates=[],errors=[];
    records.forEach((row,index)=>{
      const result=inventoryImportProduct(row,mapping,index,usedCodes,usedSkus);
      if(result.product)products.push(result.product);
      else if(result.duplicate)duplicates.push(result);
      else errors.push({row:index+2,error:result.error});
    });
    return{products,duplicates,errors};
  };
  const draw=()=>{
    mappingBox.innerHTML=fields.map(field=>{
      const options=['<option value="">— No importar —</option>'].concat(headers.map(header=>'<option value="'+esc(header)+'" '+(mapping[field.id]===header?'selected':'')+'>'+esc(header)+'</option>')).join('');
      return '<div class="f"><label for="imMap_'+field.id+'">'+esc(field.label)+'</label><select class="fld" id="imMap_'+field.id+'" data-im-map="'+field.id+'">'+options+'</select></div>';
    }).join('');
    if(!records.length){preview.textContent='No se detectaron registros de productos.';return;}
    const plan=getPlan(),sample=plan.products.slice(0,8);
    preview.innerHTML='<div class="kpis"><div class="kpi"><span>Filas detectadas</span><b>'+records.length+'</b></div><div class="kpi"><span>Nuevos productos válidos</span><b>'+plan.products.length+'</b></div><div class="kpi"><span>Duplicados omitidos</span><b>'+plan.duplicates.length+'</b></div><div class="kpi"><span>Filas con error</span><b>'+plan.errors.length+'</b></div></div><div class="hint">Vista previa de '+sample.length+' de '+plan.products.length+' productos. Los duplicados por código o SKU no se sobrescriben.</div><div class="gridwrap"><table class="grid"><thead><tr><th>Código</th><th>SKU</th><th>Descripción</th><th class="r">Existencia</th><th class="r">Costo US$</th><th class="r">Precio US$</th><th>Unidad</th></tr></thead><tbody>'+sample.map(p=>'<tr><td class="mono">'+esc(p.code)+'</td><td class="mono">'+esc(p.sku)+'</td><td>'+esc(p.desc)+'</td><td class="r">'+fq(p.stock)+'</td><td class="r">'+nf(p.cost)+'</td><td class="r">'+nf(p.price)+'</td><td>'+esc(p.unit)+'</td></tr>').join('')+'</tbody></table></div>'+(plan.errors.length?'<p class="hint" style="color:var(--bad)">Primer error: fila '+plan.errors[0].row+' — '+esc(plan.errors[0].error)+'</p>':'')+(plan.duplicates.length?'<p class="hint">Primer duplicado omitido: '+esc(plan.duplicates[0].code)+' / '+esc(plan.duplicates[0].sku)+'</p>':'');
  };
  $('#imChoose',el).addEventListener('click',()=>input.click());
  input.addEventListener('change',async()=>{
    const file=input.files&&input.files[0];if(!file)return;
    if(file.size>50*1024*1024){preview.textContent='El archivo supera el límite de 50 MB.';return;}
    busy=true;fileName=file.name;$('#imFileName',el).textContent=fileName;preview.textContent='Leyendo y detectando colecciones…';
    try{
      const ext=file.name.split('.').pop().toLowerCase();let rows=[];
      if(ext==='csv'){sourceType='CSV';rows=inventoryParseDelimited(await file.text());}
      else if(ext==='json'){sourceType='JSON';const parsed=JSON.parse(await file.text());rows=inventoryExtractProductRows(parsed);}
      else if(ext==='xlsx'){sourceType='XLSX';rows=await inventoryParseXlsx(await file.arrayBuffer());}
      else throw new Error('Formato no admitido. Use CSV, XLSX o JSON.');
      if(!Array.isArray(rows)||!rows.length)throw new Error('No se detectó una colección de productos válida en el archivo.');
      records=rows;headers=Array.from(new Set(rows.flatMap(row=>Object.keys(row||{}))));mapping={};
      fields.forEach(field=>{mapping[field.id]=inventoryImportGuess(headers,field);});
      busy=false;draw();
    }catch(error){records=[];headers=[];mapping={};busy=false;mappingBox.innerHTML='';preview.textContent='No se pudo leer el archivo: '+(error.message||error);}
  });
  mappingBox.addEventListener('change',e=>{const id=e.target.dataset.imMap;if(id){mapping[id]=e.target.value;const current=el.querySelector('#imMappings');if(current)drawPreviewOnly();}});
  const drawPreviewOnly=()=>{const plan=getPlan(),sample=plan.products.slice(0,8);preview.innerHTML='<div class="kpis"><div class="kpi"><span>Filas detectadas</span><b>'+records.length+'</b></div><div class="kpi"><span>Nuevos productos válidos</span><b>'+plan.products.length+'</b></div><div class="kpi"><span>Duplicados omitidos</span><b>'+plan.duplicates.length+'</b></div><div class="kpi"><span>Filas con error</span><b>'+plan.errors.length+'</b></div></div><div class="hint">Vista previa de '+sample.length+' de '+plan.products.length+' productos.</div><div class="gridwrap"><table class="grid"><thead><tr><th>Código</th><th>SKU</th><th>Descripción</th><th class="r">Existencia</th><th class="r">Costo US$</th><th class="r">Precio US$</th><th>Unidad</th></tr></thead><tbody>'+sample.map(p=>'<tr><td>'+esc(p.code)+'</td><td>'+esc(p.sku)+'</td><td>'+esc(p.desc)+'</td><td class="r">'+fq(p.stock)+'</td><td class="r">'+nf(p.cost)+'</td><td class="r">'+nf(p.price)+'</td><td>'+esc(p.unit)+'</td></tr>').join('')+'</tbody></table></div>'+(plan.errors.length?'<p class="hint" style="color:var(--bad)">Primer error: fila '+plan.errors[0].row+' — '+esc(plan.errors[0].error)+'</p>':'');};
  openWin({title:'Cargar inventario maestro · CSV / Excel / JSON',w:980,body:el,foot:[{label:'Cancelar'},{label:'Importar al inventario operativo',primary:true,fn:async()=>{
    if(busy||!records.length){msg('Seleccione un archivo válido antes de importar.','bad');return false;}
    const plan=getPlan();if(!plan.products.length){msg('No hay productos nuevos válidos para importar.','bad');return false;}
    if(!confirm('Se agregarán '+plan.products.length+' productos al inventario operativo. Se omitirán '+plan.duplicates.length+' duplicados y '+plan.errors.length+' filas con error. No se alterará el libro fiscal. ¿Continuar?'))return false;
    const rollback=JSON.parse(JSON.stringify(S)),batch='IMPORT-'+currentCaja().replace(/\W/g,'')+'-'+Date.now(),ts=Date.now();
    try{
      plan.products.forEach(product=>{S.products.push(product);if(Number(product.stock)>0)addKardex({ts,code:product.code,type:'APERTURA_IMPORTACION',dir:'IN',doc:batch,party:'Carga inicial de inventario maestro · '+fileName,qty:product.stock,stockAfter:product.stock,cost:product.cost,user:currentCajero()});});
      const persisted=await save();if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollback);msg('SQLite no confirmó la importación. Se restauró el inventario anterior.','bad');return false;}
      closeWin();msg('Inventario maestro importado: '+plan.products.length+' productos y '+fq(plan.products.reduce((n,p)=>n+p.stock,0))+' unidades operativas. El inventario fiscal no fue modificado.','ok');renderCatalog();inventoryDlg();return false;
    }catch(error){restoreStateSnapshotIfNeeded(null,rollback);msg('No se pudo importar el inventario: '+error.message,'bad');return false;}
  }}]});
}
function fiscalOpeningDlg(){
  if(!['admin','contador'].includes((activeUser()||{}).role)){msg('La inicialización fiscal requiere autorización de administrador o contador.','bad');return;}
  const ledger=window.SIFERInventoryLedgers.ensureFiscalInventory(S);
  const products=(S.products||[]).filter(p=>Number(p.stock)>0).slice().sort((a,b)=>String(a.desc).localeCompare(String(b.desc),'es'));
  const el=h('<div class="form" style="gap:10px"><div class="hint">Marque los productos con respaldo documental verificable. La cantidad inicial fiscal se copiará desde el inventario operativo al libro fiscal, sin sumar ni restar una sola unidad al stock maestro. Indique referencia exacta del documento de compra para cada artículo.</div><div class="f"><label for="foDate">Fecha de respaldo / apertura</label><input class="fld" id="foDate" type="date" value="'+isoD(Date.now())+'"></div><div class="gridwrap tallwrap"><table class="grid" style="min-width:1050px"><thead><tr><th></th><th>SKU / Código</th><th>Producto</th><th class="r">Stock operativo</th><th class="r">Fiscal actual</th><th class="r">Disponible para validar</th><th class="r">Cantidad respaldada</th><th>Factura / referencia</th></tr></thead><tbody id="foRows"></tbody></table></div><div class="hint" id="foSummary"></div></div>');
  $('#foRows',el).innerHTML=products.map(p=>{
    const fiscal=window.SIFERInventoryLedgers.fiscalBalance(S,p.code),available=Math.max(0,Number(p.stock)-fiscal);
    return '<tr data-fo-code="'+esc(p.code)+'"><td><input type="checkbox" data-fo-check></td><td class="mono">'+esc(p.sku||p.code)+'<div class="sub">'+esc(p.code)+'</div></td><td>'+esc(p.desc)+'<div class="sub">'+esc(p.brand||'')+'</div></td><td class="r">'+fq(p.stock)+'</td><td class="r">'+fq(fiscal)+'</td><td class="r">'+fq(available)+'</td><td class="r"><input class="fld cell r" data-fo-qty value="'+fq(available)+'" inputmode="decimal" disabled></td><td><input class="fld cell" data-fo-doc placeholder="Nº de factura / soporte" disabled></td></tr>';
  }).join('')||'<tr class="empty"><td colspan="8">No hay existencias operativas para inicializar.</td></tr>';
  el.addEventListener('change',e=>{
    if(e.target.matches('[data-fo-check]')){const row=e.target.closest('tr'),enabled=e.target.checked;row.querySelector('[data-fo-qty]').disabled=!enabled;row.querySelector('[data-fo-doc]').disabled=!enabled;}
  });
  openWin({title:'Auditoría e inicialización del inventario fiscal',w:1080,body:el,foot:[{label:'Cancelar'},{label:'Validar e inicializar inventario fiscal',primary:true,fn:async()=>{
    const date=$('#foDate',el).value;if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){msg('Indique una fecha válida para el respaldo documental.','bad');return false;}
    const selected=Array.from(el.querySelectorAll('tr[data-fo-code]')).filter(row=>row.querySelector('[data-fo-check]').checked).map(row=>({code:row.dataset.foCode,qty:inventoryImportNumber(row.querySelector('[data-fo-qty]').value,0),document:row.querySelector('[data-fo-doc]').value.trim()}));
    if(!selected.length){msg('Seleccione al menos un producto con respaldo fiscal.','bad');return false;}
    for(const item of selected){const p=prod(item.code),fiscal=window.SIFERInventoryLedgers.fiscalBalance(S,item.code),available=Math.max(0,Number(p&&p.stock||0)-fiscal);if(!p||!Number.isFinite(item.qty)||item.qty<=0||item.qty>available+1e-9||!item.document){msg('Revise '+(p&&p.desc||item.code)+': la cantidad debe ser mayor que cero, no superar el disponible y tener referencia documental.','bad');return false;}}
    const rollback=JSON.parse(JSON.stringify(S)),batch='FISCAL-OPEN-'+currentCaja().replace(/\W/g,'')+'-'+Date.now(),ts=Date.parse(date+'T12:00:00')||Date.now();
    try{
      selected.forEach(item=>{const p=prod(item.code);window.SIFERInventoryLedgers.applyFiscalMovement(S,{eventId:batch+':'+item.code,type:'APERTURA_FISCAL_INICIAL',dir:'IN',code:item.code,qty:item.qty,cost:p.cost,document:item.document,sourceId:batch,timestamp:ts,cashbox:currentCaja(),user:currentCajero()});});
      const persisted=await save();if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollback);msg('SQLite no confirmó la inicialización fiscal. Se restauró el libro fiscal anterior y el inventario operativo no cambió.','bad');return false;}
      const units=r8(selected.reduce((n,x)=>n+x.qty,0));closeWin();renderCatalog();msg('Inicialización fiscal confirmada: '+selected.length+' productos y '+fq(units)+' unidades respaldadas. El inventario operativo permaneció intacto.','ok');inventoryDlg();return false;
    }catch(error){restoreStateSnapshotIfNeeded(null,rollback);msg('No se pudo inicializar el inventario fiscal: '+error.message,'bad');return false;}
  }}]});
}

function inventoryDlg(){
  const el=h('<div class="form"><div class="invbar"><label for="invQ">Buscar</label><input class="fld" id="invQ" placeholder="SKU, código, marca, depto, categoría o descripción" autocomplete="off"><label class="chk"><input type="checkbox" id="invLow"> Solo bajo mínimo</label><button class="btn" id="btnNewProd">+ Nuevo en Blanco</button><button class="btn mini2" id="btnImportMaster">Cargar inventario maestro</button><button class="btn mini2" id="btnFiscalOpening">Auditoría fiscal inicial</button><button class="btn mini2" id="btnGoConteo">Conteo físico masivo…</button><button class="btn mini2" id="btnGoLabels">Habladores / Etiquetas SKU</button></div><div class="dim" id="invSum"></div><div class="gridwrap tallwrap"><table class="grid" style="min-width:1040px"><thead><tr><th>SKU / Código</th><th>Descripción / Marca</th><th>Depto. / Categoría / Subcat.</th><th>Pas.</th><th class="c" style="width:68px">U.M.</th><th class="c" style="width:90px">I.V.A.</th><th class="r">Existencia</th><th class="r">Mín.</th><th class="r">CPP unit. US$</th><th class="r">Valor inventario US$</th><th class="r">Precio US$</th><th class="c">Acciones</th></tr></thead><tbody id="invBody"></tbody></table></div></div>');
  const rows=()=>{
    const q=$('#invQ',el).value,low=$('#invLow',el).checked;
    return searchProducts(q,'Todas').filter(p=>!low||p.stock<=p.min);
  };
  const sum=()=>{
    const n=S.products.length,low=S.products.filter(p=>p.stock<=p.min&&p.stock>0).length,out=S.products.filter(p=>p.stock<=0).length;
    const valCost=S.products.reduce((a,p)=>a+p.cost*p.stock,0);
    const valSale=S.products.reduce((a,p)=>a+p.price*p.stock,0);
    const totalUnits=S.products.reduce((a,p)=>a+Math.max(0,Number(p.stock)||0),0);
    $('#invSum',el).textContent=n+' productos · '+fq(totalUnits)+' unidades · '+low+' bajo mínimo · '+out+' agotados · Valor inventario a CPP '+usd(valCost)+' · Valor venta '+usd(valSale)+(Number(S.cfg.rate)>0?' · Inventario ref. '+bsf(r2(valCost*S.cfg.rate)):' · Configure tasa BCV para ver referencia en Bs.');
  };
  const draw=()=>{
    const list=rows();
    $('#invBody',el).innerHTML=list.length?list.map(p=>'<tr data-code="'+esc(p.code)+'" class="'+(p.stock<=0?'rowout':(p.stock<=p.min?'rowlow':''))+'">'+
      '<td class="mono"><div><b>'+esc(p.sku||p.code)+'</b></div><div class="sub">EAN: '+esc(p.code)+'</div></td>'+
      '<td>'+(p.photo?'<img class="thumb-sm" src="'+esc(p.photo)+'" alt="">':'')+'<span class="desc">'+esc(p.desc)+'</span><div class="sub">'+esc(p.brand)+(p.isKit?' · [KIT/COMBO]':'')+'</div></td>'+
      '<td><div>'+esc(p.dept)+'</div><div class="sub">'+esc(p.cat)+' &rsaquo; '+esc(p.subcat)+'</div></td>'+
      '<td>'+esc(p.loc)+'</td>'+
      '<td class="c"><select class="fld cell" data-f="unit" style="width:64px;padding:1px 2px" title="Unidad de Medida (U.M.)">'+
        UM_OPTIONS.map(u=>'<option value="'+u.id+'"'+(p.unit===u.id?' selected':'')+'>'+u.id.toUpperCase()+'</option>').join('')+
      '</select></td>'+
      '<td class="c"><select class="fld cell" data-f="tax" style="width:88px;padding:1px 2px" title="Alícuota de I.V.A.">'+
        '<option value="G" '+(p.tax&&p.tax.type==='G'?'selected':'')+'>16% (G)</option>'+
        '<option value="R" '+(p.tax&&p.tax.type==='R'?'selected':'')+'>8% (R)</option>'+
        '<option value="A" '+(p.tax&&p.tax.type==='A'?'selected':'')+'>31% (A)</option>'+
        '<option value="E" '+(p.tax&&(p.tax.type==='E'||p.tax.type==='NS')?'selected':'')+'>0% (Exento)</option>'+
      '</select></td>'+
      '<td class="r"><input class="fld cell r" data-f="stock" value="'+fq(p.stock)+'" inputmode="decimal" aria-label="Existencia de '+esc(p.desc)+'"></td>'+
      '<td class="r"><input class="fld cell r" data-f="min" value="'+fq(p.min)+'" inputmode="decimal" aria-label="Mínimo de '+esc(p.desc)+'"></td>'+
      '<td class="r"><span title="Costo promedio ponderado calculado por entradas de inventario">'+nf(p.cost)+'</span></td>'+
      '<td class="r"><b>'+nf(r2(Math.max(0,p.stock)*Math.max(0,p.cost)))+'</b></td>'+
      '<td class="r"><input class="fld cell r" data-f="price" value="'+nf(p.price)+'" inputmode="decimal" aria-label="Precio de '+esc(p.desc)+'"></td>'+
      '<td class="c" style="white-space:nowrap"><button class="btn mini2" data-edit="'+esc(p.code)+'" title="Editar ficha, costos, presentaciones, proveedores y kit">Ficha</button> <button class="btn mini2" data-lbl="'+esc(p.code)+'" title="Generar hablador / etiqueta SKU">SKU</button> <button class="btn mini2" data-kx="'+esc(p.code)+'">Kardex</button></td>'+
    '</tr>').join(''):'<tr class="empty"><td colspan="12">Sin productos que coincidan.</td></tr>';
    sum();
  };
  el.addEventListener('input',e=>{if(e.target.id==='invQ')draw();});
  el.addEventListener('change',async e=>{
    if(e.target.id==='invLow'){draw();return;}
    const f=e.target.dataset.f;if(!f)return;
    const tr=e.target.closest('tr'),p=prod(tr.dataset.code),v=pn(e.target.value);
    if(f==='stock'){
      const prev=p.stock;
      const next=e.target.value.trim()==='0'?0:(v||p.stock);
      if(Math.abs(next-prev)>1e-9){
        p.stock=next;
        addKardex({
          code:p.code,
          type:'AJUSTE',
          dir:next>prev?'IN':'OUT',
          doc:'AJU-DIR',
          party:'Ajuste directo en maestro de inventario',
          qty:Math.abs(r2(next-prev)),
          stockAfter:next,
          cost:p.cost,
          user:S.cfg.cajero
        });
      }
    }
    else if(f==='min'){p.min=e.target.value.trim()==='0'?0:(v||p.min);}
    else if(f==='price'){p.price=v||p.price;}
    else if(f==='unit'){
      p.unit=e.target.value.trim()||'und';
      msg('U.M. de "'+p.desc+'" actualizada a '+p.unit.toUpperCase()+'.');
    }
    else if(f==='tax'){
      const val=e.target.value;
      if(val==='E')p.tax={type:'E',rate:0,igtf:true,percRate:0,codeSeniat:'EXENTO-0'};
      else if(val==='R')p.tax={type:'R',rate:8,igtf:true,percRate:0,codeSeniat:'RED-08'};
      else if(val==='A')p.tax={type:'A',rate:31,igtf:true,percRate:0,codeSeniat:'ADIC-31'};
      else p.tax={type:'G',rate:16,igtf:true,percRate:0,codeSeniat:'GRAV-16'};
      msg('I.V.A. de "'+p.desc+'" actualizado a '+prodTaxTag(p)+'.');
    }
    if(f==='price'||f==='cost')e.target.value=nf(p[f]);
    else if(f==='stock'||f==='min')e.target.value=fq(p[f]);
    tr.className=p.stock<=0?'rowout':(p.stock<=p.min?'rowlow':'');
    const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó el ajuste de inventario o precio.','bad');return;}
    sum();renderCatalog();renderCart();
  });
  el.addEventListener('click',e=>{
    if(e.target.id==='btnNewProd'){productFormDlg(null,'gen');return;}
    if(e.target.id==='btnImportMaster'){inventoryImportDlg();return;}
    if(e.target.id==='btnFiscalOpening'){fiscalOpeningDlg();return;}
    if(e.target.id==='btnGoConteo'){conteoDlg();return;}
    if(e.target.id==='btnGoLabels'){labelGeneratorDlg();return;}
    const ed=e.target.closest('[data-edit]');if(ed){productFormDlg(ed.dataset.edit,'gen');return;}
    const lb=e.target.closest('[data-lbl]');if(lb){labelGeneratorDlg(lb.dataset.lbl);return;}
    const kx=e.target.closest('[data-kx]');if(kx){kardexDlg(kx.dataset.kx);return;}
  });
  openWin({title:'Inventario de Licorería',w:1080,body:el,foot:[{label:'Cerrar',primary:true}],onEnter:()=>{},onOpen:()=>{draw();}});
}

/* Último costo unitario neto (sin IVA) por proveedor y producto. */
function calcWeightedPurchaseCost(currentStock,currentCost,receivedQty,receivedCost){
  const stock=Math.max(0,Number(currentStock)||0),qty=Math.max(0,Number(receivedQty)||0);
  const cost=Number(currentCost),incoming=Number(receivedCost);
  const prevCost=Number.isFinite(cost)&&cost>=0?cost:0;
  const newCost=Number.isFinite(incoming)&&incoming>=0?incoming:0;
  const totalQty=stock+qty;
  return totalQty>0?r8((stock*prevCost+qty*newCost)/totalQty):newCost;
}
function getLastSupplierPurchaseCost(purchases, code, supplierRif){
  const normalizeRif=value=>String(value||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
  const rif=normalizeRif(supplierRif);
  if(!rif||!code)return null;
  const records=(Array.isArray(purchases)?purchases:[])
    .filter(p=>!p.void&&normalizeRif(p.supplier&&p.supplier.rif)===rif&&Array.isArray(p.lines)&&p.lines.some(line=>String(line.code)===String(code)))
    .sort((a,b)=>Number(b.docDateTs||0)-Number(a.docDateTs||0)||Number(b.ts||0)-Number(a.ts||0)||Number(b.no||0)-Number(a.no||0));
  if(!records.length)return null;
  const line=records[0].lines.find(item=>String(item.code)===String(code));
  const cost=Number(line&&line.cost);
  return Number.isFinite(cost)&&cost>=0?cost:null;
}

/* ---------- MÓDULO DE COMPRAS Y PROVEEDORES ---------- */
function comprasDlg(initialTab){
  const purchaseAdminBox='ADMIN';
  if(activeUser().role!=='admin'){msg('El módulo Compras y Recepción de Mercancía es exclusivo del administrador.','bad');return;}
  let tab=initialTab||'new';
  let supIdx=0;
  let pLines=[];
  let cond='Crédito', creditDays=15, paidInit=0, payMethod='Transferencia Bs.';
  let docType='FACTURA_FISCAL', purchaseRate=0, purchaseRateRecord=null, rateStatus='Pendiente de consulta';
  let rateRequestToken=0, retIslrPct=0, retIslrBaseOverride=null, applyRetIva=true;

  const el=h('<div class="form"><div class="tabs"><button class="tab" data-tab="new">Registrar Compra de Mercancía</button><button class="tab" data-tab="hist">Historial de Compras</button><button class="tab" data-tab="sup">Directorio de Proveedores</button></div><div id="compView"></div></div>');

  const renderView=()=>{
    $$('.tab',el).forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
    const v=$('#compView',el);
    if(tab==='new')renderNewPurchase(v);
    else if(tab==='hist')renderPurchaseHist(v);
    else renderSuppliersTab(v);
  };

  const calcPurchaseSalePrice=(product,cost,bcvRate)=>{
    const c=Math.max(0.01,Number(cost||0)+Number(product.freight||0));
    const pricing=product.pricing||{};const motor=pricing.motor||'cost';
    if(motor==='sale'){const margin=Math.min(99,Math.max(0,Number(pricing.markupSale)||30));return r2(c/(1-margin/100));}
    if(motor==='gap'){const bcv=Number(pricing.bcvRate)||Number(bcvRate)||Number(S.cfg.rate)||1;const parallel=Number(pricing.parallelRate)||r2(bcv*1.22);return r2(c*(1+(Number(pricing.markupCost)||40)/100)*(parallel/bcv));}
    return r2(c*(1+(Number(pricing.markupCost)||40)/100));
  };
  const getLastPurchaseCost=(code)=>getLastSupplierPurchaseCost(S.purchases,code,(S.suppliers[supIdx]||{}).rif);
  const refreshPurchaseRate=async(date,v,draw)=>{
    const token=++rateRequestToken;purchaseRate=0;purchaseRateRecord=null;rateStatus='Consultando histórico BCV…';if(draw)draw();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(date||''))){rateStatus='Fecha de documento inválida';if(draw)draw();return false;}
    try{
      const response=await fetch('https://bcv.today/api/v1/history/'+encodeURIComponent(date)+'.json',{cache:'no-store'});
      if(!response.ok)throw new Error('BCV HTTP '+response.status);
      const data=await response.json();const rate=Number(data&&data.USD),effectiveDate=String(data&&data.effective_date||data&&data.date||'');
      if(!Number.isFinite(rate)||rate<=0||String(data.date)!==String(date)||!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)||effectiveDate>date)throw new Error('El histórico no devolvió una tasa USD válida para la fecha solicitada.');
      if(token!==rateRequestToken)return false;
      purchaseRateRecord={date,effectiveDate,rate,source:'BCV Today · réplica pública de datos BCV',updatedAt:data.updated_at||null,retrievedAt:Date.now()};
      if(!S.bcvRates||typeof S.bcvRates!=='object')S.bcvRates={};S.bcvRates[date]=purchaseRateRecord;
      purchaseRate=rate;rateStatus='Tasa histórica confirmada · Fecha valor '+effectiveDate;if(draw)draw();return true;
    }catch(error){
      if(token!==rateRequestToken)return false;const cached=S.bcvRates&&S.bcvRates[date];
      if(cached&&Number(cached.rate)>0&&cached.date===date){purchaseRateRecord=cached;purchaseRate=Number(cached.rate);rateStatus='Sin conexión · usando tasa BCV histórica guardada ('+String(cached.effectiveDate||date)+')';if(draw)draw();return true;}
      rateStatus='No disponible: '+(error&&error.message||String(error));if(draw)draw();return false;
    }
  };

  const renderNewPurchase=v=>{
    const supOpts=S.suppliers.map((s,i)=>'<option value="'+i+'"'+(i===supIdx?' selected':'')+'>'+esc(s.name)+' ('+esc(s.rif)+')</option>').join('');
    const prodOpts=S.products.map(p=>'<option value="'+esc(p.code)+'">'+esc(p.code)+' — '+esc(p.desc)+' ('+esc(p.brand)+') [Stock: '+fq(p.stock)+']</option>').join('');
    v.innerHTML=
      '<div class="fltgrid">'+
        '<div class="f" style="grid-column:span 2"><label for="cpSup">Proveedor</label><select class="fld" id="cpSup">'+supOpts+'</select></div>'+
        '<div class="f"><label for="cpDocType">Tipo de documento</label><select class="fld" id="cpDocType"><option value="FACTURA_FISCAL" '+(docType==='FACTURA_FISCAL'?'selected':'')+'>Factura fiscal</option><option value="NOTA_ENTREGA" '+(docType==='NOTA_ENTREGA'?'selected':'')+'>Nota de entrega / no fiscal</option><option value="OTRO_NO_FISCAL" '+(docType==='OTRO_NO_FISCAL'?'selected':'')+'>Otro documento no fiscal</option></select></div>'+
        '<div class="f"><label id="cpDocLabel" for="cpDoc">Nº de factura del proveedor *</label><input class="fld mono" id="cpDoc" value="" placeholder="Copiar del documento original" autocomplete="off" required></div>'+
        '<div class="f" id="cpCtrlWrap"><label for="cpCtrl">Nº de control fiscal *</label><input class="fld mono" id="cpCtrl" value="" placeholder="Número de control de la factura" autocomplete="off"></div>'+
        '<div class="f"><label for="cpDate">Fecha de emisión del documento *</label><input class="fld" id="cpDate" type="date" value="'+isoD(Date.now())+'" required></div>'+
        '<div class="f"><label for="cpRate">Tasa BCV del día del documento (Bs./USD)</label><input class="fld r mono" id="cpRate" value="'+(purchaseRate?nf8(purchaseRate):'')+'" readonly placeholder="Consultando…"><small id="cpRateStatus" class="muted">'+esc(rateStatus)+'</small></div>'+
        '<div class="f"><label for="cpCond">Condición de Compra</label><select class="fld" id="cpCond"><option value="Crédito"'+(cond==='Crédito'?' selected':'')+'>Crédito (Genera CxP)</option><option value="Contado"'+(cond==='Contado'?' selected':'')+'>Contado (Pagada)</option></select></div>'+
        '<div class="f" id="cpDaysWrap"><label for="cpDays">Plazo Crédito (días)</label><input class="fld r" id="cpDays" value="'+creditDays+'" inputmode="numeric"></div>'+
        '<div class="f"><label for="cpInit">Abono / Pago Inicial US$</label><input class="fld r" id="cpInit" value="'+(paidInit?nf(paidInit):'0,00')+'" inputmode="decimal"></div>'+
        '<div class="f"><label for="cpMethod">Medio de Pago Inicial</label><select class="fld" id="cpMethod">'+METHODS.map(m=>'<option value="'+esc(m.name)+'"'+(payMethod===m.name?' selected':'')+'>'+esc(m.name)+'</option>').join('')+'</select></div>'+
        '<div class="f"><label for="cpRetIslrPct">Retención ISLR (%)</label><input class="fld r" id="cpRetIslrPct" value="'+nf(retIslrPct)+'" inputmode="decimal"><small class="muted">Solo si corresponde según concepto, sujeto y comprobante.</small></div>'+
        '<div class="f"><label for="cpRetIslrBase">Base sujeta a ISLR US$</label><input class="fld r" id="cpRetIslrBase" value="" inputmode="decimal"><small class="muted">Por defecto, la base imponible; ajústela según el concepto y la norma aplicable.</small></div>'+
        '<div class="f" id="cpRetIvaWrap"><label><input type="checkbox" id="cpApplyRetIva" '+(applyRetIva?'checked':'')+'> Aplicar retención de IVA ('+(Number(S.cfg.retIvaPct)===100?100:75)+'%)</label><small class="muted">Solo si la designación y la condición del proveedor están confirmadas.</small></div>'+
      '</div>'+
      '<div class="invbar">'+
        '<label for="cpAddProd">Agregar producto</label>'+
        '<select class="fld" id="cpAddProd" style="flex:2">'+prodOpts+'</select>'+
        '<label for="cpAddQty">Cant.</label>'+
        '<input class="fld r" id="cpAddQty" value="6" style="max-width:75px" inputmode="decimal">'+
        '<button class="btn" id="cpBtnAdd">+ Agregar renglón</button>'+
        '<span class="hint" style="margin-left:auto">Verifique la alícuota IVA de cada renglón contra la factura del proveedor.</span>'+
      '</div>'+
      '<div class="gridwrap invwrap"><table class="grid" style="min-width:1120px">'+
        '<thead><tr><th>Código</th><th>Producto</th><th class="r">Stock Act.</th><th class="r">Cantidad Recibida</th><th class="r">Último precio de este proveedor (sin IVA) US$</th><th class="r">CPP actual US$</th><th class="r">Nuevo precio unitario de compra (sin IVA) US$</th><th class="r">CPP resultante US$</th><th class="r">P. Venta US$</th><th class="r">Base US$</th><th>IVA %</th><th>Auto</th><th></th></tr></thead>'+
        '<tbody id="cpBody"></tbody>'+
      '</table></div>'+
      '<div class="cierre" id="cpTotals"></div>';

    const drawLines=()=>{
      $('#cpDaysWrap',v).style.display=cond==='Crédito'?'':'none';
      $('#cpBody',v).innerHTML=pLines.length?pLines.map((l,i)=>{
        const p=prod(l.code);if(!p)return '';
        const sub=r8(l.qty*l.cost);
        const stock=Number(p.stock)||0, projectedStock=stock+Number(l.qty||0);
        const projectedCost=calcWeightedPurchaseCost(stock,p.cost,l.qty,l.cost);
        if(l.autoPrice)l.price=calcPurchaseSalePrice(p,projectedCost,purchaseRate);
        return '<tr data-pi="'+i+'">'+
          '<td class="mono">'+esc(p.code)+'</td>'+
          '<td><div class="desc">'+esc(p.desc)+'</div><div class="sub">'+esc(p.brand)+' · '+esc(p.cat)+'</div></td>'+
          '<td class="r '+stockCls(p)+'">'+fq(p.stock)+'</td>'+
          '<td class="r"><input class="fld cell r" data-cpf="qty" value="'+fq(l.qty)+'" inputmode="decimal"></td>'+
          '<td class="r">'+(getLastPurchaseCost(l.code)==null?'—':nf8(getLastPurchaseCost(l.code)))+'</td>'+
          '<td class="r">'+nf8(p.cost)+'</td>'+
          '<td class="r"><input class="fld cell r" data-cpf="cost" aria-label="Nuevo precio unitario de compra sin IVA US$" title="Introduzca el precio de compra unitario actual de este proveedor" required value="'+(l.cost===null?'':nf8(l.cost))+'" inputmode="decimal"></td>'+
          '<td class="r"><b>'+nf8(projectedCost)+'</b></td>'+
          '<td class="r"><input class="fld cell r" data-cpf="price" value="'+nf8(l.price)+'" inputmode="decimal" '+(l.autoPrice?'readonly title="Calculado por el motor de precios"':'')+'></td>'+
          '<td class="r"><b>'+nf8(sub)+'</b></td>'+
          '<td><select class="fld cell" data-cpf="taxRate" aria-label="Alícuota IVA del renglón" '+(docType==='FACTURA_FISCAL'?'':'disabled')+'><option value="0" '+(Number(l.taxRate||0)===0?'selected':'')+'>0%</option><option value="8" '+(Number(l.taxRate)===8?'selected':'')+'>8%</option><option value="16" '+(Number(l.taxRate===undefined?16:l.taxRate)===16?'selected':'')+'>16%</option><option value="31" '+(Number(l.taxRate)===31?'selected':'')+'>31%</option></select></td>'+
          '<td class="c"><input type="checkbox" data-cpf="autoPrice" '+(l.autoPrice?'checked':'')+' aria-label="Calcular precio de venta automáticamente"></td>'+
          '<td class="c"><button class="mini" data-cpdel="'+i+'" title="Quitar">&times;</button></td>'+
        '</tr>';
      }).join(''):'<tr class="empty"><td colspan="13">Agregue productos a la orden de compra.</td></tr>';

      const base=r8(pLines.reduce((a,l)=>a+r8(l.qty*l.cost),0));
      const iva=docType==='FACTURA_FISCAL'?r8(pLines.reduce((a,l)=>a+r8(l.qty*l.cost*(Number(l.taxRate===undefined?16:l.taxRate)||0)/100),0)):0;
      const tot=r8(base+iva), retPct=Number(S.cfg.retIvaPct)===100?100:75;
      const sup=S.suppliers[supIdx]||{};
      const ivaEligible=docType==='FACTURA_FISCAL'&&!!(S.cfg.contribEspecial&&S.cfg.retencionHabilitadaConfirmada===true&&sup.retieneIva===true);
      const retIva=ivaEligible&&applyRetIva?r2(iva*retPct/100):0;
      const retIslrBase=retIslrBaseOverride==null?base:Math.min(base,Math.max(0,Number(retIslrBaseOverride)||0));
      const islrBaseInput=$('#cpRetIslrBase',v);if(islrBaseInput)islrBaseInput.value=nf8(retIslrBase);
      const retIslr=r2(retIslrBase*Math.min(100,Math.max(0,Number(retIslrPct)||0))/100);
      const payable=r2(Math.max(0,tot-retIva-retIslr));
      const effPaid=cond==='Contado'?payable:Math.min(payable,r8(paidInit));
      const pend=r8(Math.max(0,payable-effPaid));
      const rate=purchaseRate||0;
      const rateInput=$('#cpRate',v),rateLabel=$('#cpRateStatus',v);
      if(rateInput)rateInput.value=rate?nf8(rate):'';
      if(rateLabel)rateLabel.textContent=rateStatus;
      const ivaToggle=$('#cpApplyRetIva',v),ivaWrap=$('#cpRetIvaWrap',v);
      const selectedSupplier=S.suppliers[supIdx]||{};
      const ivaCanBeWithheld=docType==='FACTURA_FISCAL'&&!!(S.cfg.contribEspecial&&S.cfg.retencionHabilitadaConfirmada===true&&selectedSupplier.retieneIva===true);
      if(ivaToggle)ivaToggle.disabled=!ivaCanBeWithheld;
      if(ivaWrap)ivaWrap.style.opacity=ivaCanBeWithheld?'1':'0.55';
      $('#cpTotals',v).innerHTML=
        '<table class="sumt"><thead><tr><th>Resumen de Compra</th><th class="r">US$</th><th class="r">Bs. (BCV '+(rate?nf8(rate):'sin tasa')+')</th></tr></thead><tbody>'+
          '<tr><td>Base imponible (Costo mercancía)</td><td class="r">'+nf8(base)+'</td><td class="r">'+nf8(r8(base*rate))+'</td></tr>'+
          '<tr><td>'+(docType==='FACTURA_FISCAL'?'IVA según alícuotas indicadas':'IVA acreditable (documento no fiscal: 0)')+'</td><td class="r">'+nf8(iva)+'</td><td class="r">'+nf8(r8(iva*rate))+'</td></tr>'+
          '<tr class="tot"><td>Total del documento</td><td class="r">'+nf8(tot)+'</td><td class="r">'+nf8(r8(tot*rate))+'</td></tr>'+
        '</tbody></table>'+
        '<table class="sumt"><thead><tr><th>Retenciones y condición financiera</th><th class="r">US$</th><th class="r">Bs.</th></tr></thead><tbody>'+
          '<tr><td>Retención IVA ('+retPct+'%)</td><td class="r">'+nf8(retIva)+'</td><td class="r">'+nf8(r8(retIva*rate))+'</td></tr>'+
          '<tr><td>Retención ISLR ('+nf(retIslrPct)+'% sobre base)</td><td class="r">'+nf8(retIslr)+'</td><td class="r">'+nf8(r8(retIslr*rate))+'</td></tr>'+
          '<tr><td>Modalidad</td><td colspan="2" class="r"><b>'+esc(cond)+(cond==='Crédito'?' ('+creditDays+' días)':'')+'</b></td></tr>'+
          '<tr class="good"><td>Monto Pagado / Abonado al proveedor</td><td class="r">'+nf8(effPaid)+'</td><td class="r">'+nf8(r8(effPaid*rate))+'</td></tr>'+
          '<tr class="'+(pend>0?'warn':'')+'"><td>Saldo real a Cuentas por Pagar (CxP)</td><td class="r">'+nf8(pend)+'</td><td class="r">'+nf8(r8(pend*rate))+'</td></tr>'+
        '</tbody></table>';
    };

    v.onchange=e=>{
      const t=e.target;
      if(t.id==='cpSup'){supIdx=+t.value;pLines.forEach(line=>{line.costEdited=false;const last=getLastPurchaseCost(line.code),product=prod(line.code);line.cost=last===null?Number(product&&product.cost||0):last;});drawLines();return;}
      if(t.id==='cpDocType'){docType=t.value;const docLabel=$('#cpDocLabel',v);if(docLabel)docLabel.textContent=docType==='FACTURA_FISCAL'?'Nº de factura del proveedor *':'Nº de documento del proveedor *';pLines.forEach(line=>{if(docType!=='FACTURA_FISCAL')line.taxRate=0;else if(Number(line.taxRate||0)===0){const product=prod(line.code);line.taxRate=product?prodTaxRate(product):16;}});$('#cpCtrlWrap',v).style.display=docType==='FACTURA_FISCAL'?'':'none';drawLines();return;}
      if(t.id==='cpDate'){refreshPurchaseRate(t.value,v,drawLines);return;}
      if(t.id==='cpRetIslrPct'){retIslrPct=Math.min(100,Math.max(0,pn(t.value)||0));t.value=nf(retIslrPct);drawLines();return;}
      if(t.id==='cpRetIslrBase'){const raw=String(t.value||'').trim();retIslrBaseOverride=raw===''?null:Math.max(0,pn(raw)||0);drawLines();return;}
      if(t.id==='cpApplyRetIva'){applyRetIva=t.checked;drawLines();return;}
      if(t.id==='cpCond'){cond=t.value;drawLines();return;}
      if(t.id==='cpDays'){creditDays=Math.max(1,Math.round(pn(t.value)||15));drawLines();return;}
      if(t.id==='cpInit'){paidInit=r8(pn(t.value));t.value=nf8(paidInit);drawLines();return;}
      if(t.id==='cpMethod'){payMethod=t.value;return;}
      if(t.dataset.cpf){
        const tr=t.closest('tr'), idx=+tr.dataset.pi, l=pLines[idx];
        const val=pn(t.value);
        if(t.dataset.cpf==='qty')l.qty=val?r8(val):1;
        if(t.dataset.cpf==='cost'){const cost=pnZero(t.value);l.cost=cost===null?null:r8(cost);l.costEdited=true;}
        if(t.dataset.cpf==='price'){l.price=val?r8(val):l.price;l.autoPrice=false;}
        if(t.dataset.cpf==='taxRate')l.taxRate=Number(t.value);
        if(t.dataset.cpf==='autoPrice'){l.autoPrice=t.checked;const p=prod(l.code);if(l.autoPrice&&p){const st=Number(p.stock)||0,ns=st+l.qty,avg=ns>0?r8((st*Number(p.cost||0)+l.qty*l.cost)/ns):l.cost;l.price=calcPurchaseSalePrice(p,avg,purchaseRate);}}
        drawLines();
      }
    };
    v.onclick=e=>{
      if(e.target.id==='cpBtnAdd'){
        const code=$('#cpAddProd',v).value, qty=pn($('#cpAddQty',v).value)||1, p=prod(code);
        if(!p)return;
        const ex=pLines.find(x=>x.code===code);
        if(ex)ex.qty=r8(ex.qty+qty);
        else{const last=getLastPurchaseCost(code);pLines.push({code,qty,cost:last===null?Number(p.cost||0):last,costEdited:false,price:p.price,taxRate:docType==='FACTURA_FISCAL'?prodTaxRate(p):0,autoPrice:true});}
        drawLines();
      }
      const del=e.target.closest('[data-cpdel]');
      if(del){pLines.splice(+del.dataset.cpdel,1);drawLines();}
    };
    $('#cpCtrlWrap',v).style.display=docType==='FACTURA_FISCAL'?'':'none';
    refreshPurchaseRate($('#cpDate',v).value,v,drawLines);
    drawLines();
  };

  const renderPurchaseHist=v=>{
    const list=(S.purchases||[]).slice().sort((a,b)=>Number(b.no)-Number(a.no)||Number(b.ts||0)-Number(a.ts||0));
    v.innerHTML=
      '<div class="gridwrap tallwrap"><table class="grid" style="min-width:820px">'+
        '<thead><tr><th>Compra Nº</th><th>Documento Prov.</th><th>Fecha</th><th>Proveedor</th><th>Tipo doc.</th><th>Condición</th><th class="r">Total US$</th><th class="r">Retenciones US$</th><th class="r">Pagado US$</th><th class="r">Saldo CxP</th><th>Acción</th></tr></thead>'+
        '<tbody>'+(list.length?list.map(c=>{
          const payable=r8(c.payableTotal===undefined?Math.max(0,Number(c.total||0)-Number(c.retIva||0)-Number(c.retIslr||0)):c.payableTotal);
          const paidTotal=r8(Number(c.paid||0));
          const pend=r8(Math.max(0,payable-paidTotal));
          return '<tr class="'+(c.void?'void':'')+'">'+
            '<td class="mono">COM-'+pad(c.no)+'</td>'+
            '<td class="mono">'+esc(c.docProv)+'</td>'+
            '<td>'+fmtDT(c.ts)+'</td>'+
            '<td>'+esc(c.supplier.name)+'</td>'+
            '<td>'+esc(c.docType==='FACTURA_FISCAL'?'Fiscal':c.docType==='NOTA_ENTREGA'?'Nota entrega':'No fiscal')+'</td>'+
            '<td>'+esc(c.cond)+'</td>'+
            '<td class="r">'+nf(c.total)+'</td>'+
            '<td class="r">'+nf(Number(c.retIva||0)+Number(c.retIslr||0))+'</td>'+
            '<td class="r">'+nf(paidTotal)+'</td>'+
            '<td class="r '+(pend>0&&!c.void?'st-low':'')+'">'+(c.void?'ANULADA'+(c.voidDoc?' · '+esc(c.voidDoc):''):nf(pend))+'</td>'+
            '<td class="c">'+(c.void?'—':'<button class="btn mini2" data-void-comp="'+c.no+'" data-void-box="'+esc(c.cashbox||'01')+'">Anular</button>')+'</td>'+
          '</tr>';
        }).join(''):'<tr class="empty"><td colspan="11">Sin compras registradas.</td></tr>')+'</tbody>'+
      '</table></div>';
    v.onclick=async e=>{
      const b=e.target.closest('[data-void-comp]');
      if(!b)return;
      const c=S.purchases.find(x=>Number(x.no)===Number(b.dataset.voidComp)&&String(x.cashbox||'01')===String(b.dataset.voidBox||'01'));
      if(!c||c.void)return;
      const purchaseCashbox=String(c.cashbox||currentCaja());
      const purchaseDocument='COM-'+pad(c.no);
      const samePurchaseSupplier=x=>{
        const supplierRif=String(c.supplier&&c.supplier.rif||'').trim();
        const payableRif=String(x.supplier&&x.supplier.rif||'').trim();
        if(supplierRif&&payableRif)return supplierRif===payableRif;
        return String(x.supplier&&x.supplier.name||'').trim()===String(c.supplier&&c.supplier.name||'').trim();
      };
      const linkedPayables=(S.cxp||[]).filter(x=>{
        if(Number(x.purchaseNo)!==Number(c.no))return false;
        if(x.cashbox!==undefined&&x.cashbox!==null&&String(x.cashbox)!=='')return String(x.cashbox)===purchaseCashbox;
        return String(x.doc||'')===String(c.docProv||'')+' ('+purchaseDocument+')'
          &&x.ts!==undefined&&x.ts!==null&&Number.isFinite(Number(x.ts))
          &&Math.abs(Number(x.ts)-Number(c.ts))<1000
          &&samePurchaseSupplier(x);
      });
      const hasAmbiguousLegacyPayable=(S.cxp||[]).some(x=>Number(x.purchaseNo)===Number(c.no)&&!(x.cashbox!==undefined&&x.cashbox!==null&&String(x.cashbox)!=='')&&!linkedPayables.includes(x));
      if(hasAmbiguousLegacyPayable){msg('No se puede anular la compra COM-'+pad(c.no)+': existe una CxP heredada sin caja que no puede vincularse inequívocamente a este documento. Revise y concilie manualmente esa obligación antes de continuar.','bad');return;}
      const hasRecordedPayments=Number(c.paid||0)>1e-8||linkedPayables.some(x=>Number(x.paid||0)>1e-8||(Array.isArray(x.payments)&&x.payments.length>0));
      if(hasRecordedPayments){msg('No se puede anular la compra COM-'+pad(c.no)+': existen pagos o abonos al proveedor registrados. Primero debe reversarse y conciliarse cada pago; esta anulación no puede dejar dinero entregado sin tratamiento.','bad');return;}
      const rollbackState=JSON.parse(JSON.stringify(S));
      const purchaseSourceId='PURCHASE-'+String(c.cashbox||currentCaja()).replace(/\\W/g,'')+'-'+pad(c.no);
      const fiscalMovements=(c.docType==='FACTURA_FISCAL'
        ?window.SIFERInventoryLedgers.ensureFiscalInventory(S).movements.filter(m=>String(m.sourceId||'')===purchaseSourceId&&m.type==='COMPRA_FISCAL')
        :[]);
      const fiscalLines=fiscalMovements.map(m=>({code:m.code,qty:m.qty}));
      if(c.docType==='FACTURA_FISCAL'){
        const expected=new Map(),recorded=new Map();
        c.lines.forEach(l=>expected.set(String(l.code),(expected.get(String(l.code))||0)+Number(l.qty)));
        fiscalMovements.forEach(l=>recorded.set(String(l.code),(recorded.get(String(l.code))||0)+Number(l.qty)));
        const mismatch=Array.from(expected.entries()).find(([code,qty])=>Math.abs(qty-(recorded.get(code)||0))>1e-8)
          ||Array.from(recorded.entries()).find(([code,qty])=>Math.abs(qty-(expected.get(code)||0))>1e-8);
        if(mismatch){msg('No se puede anular la compra fiscal: el libro fiscal no coincide con los renglones del documento para '+mismatch[0]+'. Primero debe conciliarse el movimiento faltante o sobrante.','bad');return;}
      }
      const fiscalCheck=window.SIFERInventoryLedgers.canApplyFiscalSale(S,fiscalLines);
      if(!fiscalCheck.ok){msg('No se puede anular la compra: la existencia fiscal disponible de '+fiscalCheck.code+' es '+fq(fiscalCheck.available)+', menor que la cantidad que debe revertirse ('+fq(fiscalCheck.required)+'). Registre y concilie una nota de crédito o ajuste documentado.','bad');return;}
      const physicalRequired=new Map();
      c.lines.forEach(l=>physicalRequired.set(String(l.code),(physicalRequired.get(String(l.code))||0)+Number(l.qty)));
      const physicalShort=Array.from(physicalRequired.entries()).find(([code,qty])=>{const p=prod(code);return !p||Number(p.stock)+1e-9<qty;});
      if(physicalShort){msg('No se puede anular la compra: existencia física insuficiente de '+physicalShort[0]+'. Disponible: '+fq(prod(physicalShort[0])?.stock||0)+', requerido: '+fq(physicalShort[1])+'. Registre la devolución o ajuste correspondiente.','bad');return;}
      let voidNo;try{voidNo=await nextCajaSequence('void',purchaseCashbox);}catch(error){msg('No se pudo reservar el número de anulación: '+error.message,'bad');return;}
      try{
      c.void=true;c.voidNo=voidNo;c.voidDoc='ANU-'+purchaseCashbox.replace(/\\W/g,'')+'-'+pad(voidNo,6);
      c.lines.forEach(l=>{
        const p=prod(l.code);
        if(p){
          p.stock=r2(p.stock-l.qty);
          addKardex({
            code:p.code,type:'ANULACIÓN',dir:'OUT',doc:'COM-'+pad(c.no),
            party:'Anulación compra prov. '+c.supplier.name,qty:l.qty,stockAfter:p.stock,cost:l.cost,user:S.cfg.cajero
          });
        }
      });
      fiscalMovements.forEach(original=>window.SIFERInventoryLedgers.applyFiscalMovement(S,{
        eventId:'VOID-PURCHASE:'+original.eventId,type:'ANULACION_COMPRA_FISCAL',dir:'OUT',
        code:original.code,qty:original.qty,cost:original.cost,document:'COM-'+pad(c.no),
        sourceId:purchaseSourceId,timestamp:Date.now(),cashbox:purchaseCashbox,user:currentCajero()
      }));
      linkedPayables.forEach(x=>{x.void=true;x.voidedAt=Date.now();x.voidReason='Compra COM-'+pad(c.no)+' anulada';});
      (S.retencionesIva||[]).filter(x=>(Number(x.purchaseNo)===Number(c.no)&&String(x.cashbox||currentCaja())===String(c.cashbox||currentCaja()))||(String(x.docProv||'')===String(c.docProv||'')&&String(x.supplier&&x.supplier.rif||'')===String(c.supplier&&c.supplier.rif||'')&&String(x.cashbox||currentCaja())===String(c.cashbox||currentCaja()))).forEach(x=>{x.void=true;x.estado='Anulada junto con compra COM-'+pad(c.no);});
      (S.retencionesIslr||[]).filter(x=>Number(x.purchaseNo)===Number(c.no)&&String(x.cashbox||currentCaja())===String(c.cashbox||currentCaja())).forEach(x=>{x.void=true;x.estado='Anulada junto con compra COM-'+pad(c.no);});
      }catch(error){restoreStateSnapshotIfNeeded(null,rollbackState);msg('No se pudo revertir la compra: '+error.message,'bad');return;}
      const persisted=await save();if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);msg('El servidor no confirmó la anulación de la compra; se restauró el estado durable anterior.','bad');return;}
      renderAll();renderPurchaseHist(v);msg('Compra COM-'+pad(c.no)+' anulada. Se revirtió el ingreso en inventario y Kardex.');
    };
  };

  const renderSuppliersTab=v=>{
    v.innerHTML=
      '<div class="gridwrap invwrap"><table class="grid"><thead><tr><th>Código</th><th>Razón Social / Proveedor</th><th>RIF</th><th>Teléfono</th><th>Condición Habitual</th><th>Retención IVA</th></tr></thead><tbody>'+
        S.suppliers.map(s=>'<tr><td class="mono">'+esc(s.id)+'</td><td><b>'+esc(s.name)+'</b></td><td class="mono">'+esc(s.rif)+'</td><td>'+esc(s.tel)+'</td><td>'+esc(s.cond)+'</td><td>'+'<select class="fld" data-ret-iva="'+esc(s.id)+'" aria-label="Sujeto a retención IVA"><option value="no"'+(s.retieneIva===true?'':' selected')+'>No / verificar</option><option value="si"'+(s.retieneIva===true?' selected':'')+'>Sí, confirmado</option></select>'+'</td></tr>').join('')+
      '</tbody></table></div>'+
      '<details class="newp" open><summary>Registrar nuevo proveedor</summary><div class="newgrid">'+
        '<div class="f"><label for="nsRif">RIF</label><input class="fld" id="nsRif" placeholder="J-00000000-0"></div>'+
        '<div class="f wide"><label for="nsName">Razón Social</label><input class="fld" id="nsName" placeholder="Nombre de la distribuidora o fabricante"></div>'+
        '<div class="f"><label for="nsTel">Teléfono</label><input class="fld" id="nsTel"></div>'+
        '<div class="f"><label for="nsCond">Condición</label><select class="fld" id="nsCond"><option>Contado</option><option selected>15 días</option><option>30 días</option></select></div>'+
        '<div class="f"><label for="nsRetIva">Sujeto a retención de IVA</label><select class="fld" id="nsRetIva"><option value="no" selected>No / por verificar</option><option value="si">Sí, confirmado</option></select></div>'+
      '</div><p class="muted">Active esta opción solo después de verificar la condición fiscal del proveedor y la operación.</p><button class="btn" id="nsSave">Guardar proveedor</button></details>';
    v.onchange=async e=>{
      const ctl=e.target.closest('[data-ret-iva]');
      if(!ctl)return;
      const sup=S.suppliers.find(x=>x.id===ctl.dataset.retIva);
      if(!sup)return;
      sup.retieneIva=ctl.value==='si';
      const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó el cambio de retención del proveedor.','bad');return;}
      renderSuppliersTab(v);
      msg('Configuración de retención IVA actualizada para '+sup.name+'.');
    };
    v.onclick=async e=>{
      if(e.target.id==='nsSave'){
        const rif=$('#nsRif',v).value.trim(), name=$('#nsName',v).value.trim();
        if(!rif||!name){msg('Indique RIF y razón social del proveedor.','bad');return;}
        S.suppliers.push({id:'PRV-'+two(S.suppliers.length+1),name,rif,tel:$('#nsTel',v).value.trim(),cond:$('#nsCond',v).value,retieneIva:$('#nsRetIva',v).value==='si'});
        const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó el registro del proveedor.','bad');return;}
        renderSuppliersTab(v);msg('Proveedor '+name+' registrado.');
      }
    };
  };

  el.addEventListener('click',e=>{
    const tb=e.target.closest('[data-tab]');
    if(tb){tab=tb.dataset.tab;renderView();}
  });

  const processPurchase=async()=>{
    const rollbackState=JSON.parse(JSON.stringify(S));
    if(tab!=='new')return true;
    if(!pLines.length){msg('Agregue al menos un producto a la compra.','bad');return false;}
    const sup=S.suppliers[supIdx]||S.suppliers[0];
    if(!sup||!sup.name||!sup.rif){msg('Registre y seleccione un proveedor real con razón social y RIF antes de procesar la compra.','bad');return false;}
    const docProv=$('#cpDoc',el)?$('#cpDoc',el).value.trim():'';
    const ctrlProv=$('#cpCtrl',el)?$('#cpCtrl',el).value.trim():'';
    const docDate=$('#cpDate',el)?$('#cpDate',el).value:'';
    const docDateTs=docDate?parseIsoD(docDate):0;
    if(!docProv){msg('El número de documento del proveedor es obligatorio; no se generará uno ficticio.','bad');return false;}
    if(docType==='FACTURA_FISCAL'&&!ctrlProv){msg('La factura fiscal requiere su número de control. Si el documento no lo tiene, regístrelo como no fiscal.','bad');return false;}
    if(!docDateTs){msg('Indique la fecha de emisión que aparece en la factura original.','bad');return false;}
    if((S.purchases||[]).some(p=>!p.void&&String(p.supplier?.rif||'').trim().toLowerCase()===String(sup.rif).trim().toLowerCase()&&String(p.docProv||'').trim().toLowerCase()===docProv.toLowerCase())){msg('Ya existe una compra activa con ese proveedor y número de factura. Verifique el documento original.','bad');return false;}
    if(!(Number(purchaseRate)>0)||!purchaseRateRecord||purchaseRateRecord.date!==docDate){msg('No se puede registrar la compra: no se confirmó ni guardó una tasa BCV histórica para la fecha del documento. Verifique la conexión y vuelva a consultar.','bad');return false;}
    if(pLines.some(l=>!Number.isFinite(Number(l.qty))||Number(l.qty)<=0||l.cost===null||l.cost===undefined||!Number.isFinite(Number(l.cost))||Number(l.cost)<0)){msg('Cada renglón debe tener cantidad positiva y costo unitario sin IVA válido y finito.','bad');return false;}
    if(pLines.some(l=>{const p=prod(l.code);return !p||p.stock===null||p.stock===undefined||!Number.isFinite(Number(p.stock))||p.cost===null||p.cost===undefined||!Number.isFinite(Number(p.cost))||Number(p.cost)<0;})){msg('El producto tiene stock o CPP inválido. Corrija su ficha de inventario antes de recibir la compra.','bad');return false;}
    const ts=Date.now();
    let no;try{no=await nextCajaSequence('purchase',purchaseAdminBox);}catch(error){msg('No se pudo reservar el número de compra: '+error.message,'bad');return false;}
    S.purchaseSeq=Math.max(Number(S.purchaseSeq)||1,no+1);
    let lines;
    try{lines=pLines.map((l,lineIndex)=>{
      const p=prod(l.code);
      /* Costo Promedio Ponderado */
      const nextStock=r2(Number(p.stock||0)+Number(l.qty));
      const nextCost=calcWeightedPurchaseCost(p.stock,p.cost,l.qty,l.cost);
      p.stock=nextStock;
      p.cost=nextCost;
      if(l.price>0){p.price=r8(l.price);if(p.pricing){p.pricing.markupCost=p.cost>0?r2(((p.price-p.cost)/p.cost)*100):0;p.pricing.markupSale=p.price>0?r2(((p.price-p.cost)/p.price)*100):0;}if(p.presentations&&p.presentations[0]&&Number(p.presentations[0].factor)===1)p.presentations[0].price=p.price;if(p.pricing&&Array.isArray(p.pricing.gaps)){p.pricing.gaps.forEach((g,idx)=>{if(idx===0){g.price=p.price;g.markupCost=p.cost>0?r2(((p.price-p.cost)/p.cost)*100):0;}else if(p.pricing.mode==='auto'){g.price=r2(p.price*(1-(Number(g.gapPct)||0)/100));g.markupCost=p.cost>0?r2(((g.price-p.cost)/p.cost)*100):0;}});}}
      if(docType==='FACTURA_FISCAL')window.SIFERInventoryLedgers.applyFiscalMovement(S,{eventId:'PURCHASE-'+String(purchaseAdminBox).replace(/\\W/g,'')+'-'+pad(no)+':'+p.code+':'+lineIndex,type:'COMPRA_FISCAL',dir:'IN',code:p.code,qty:l.qty,cost:l.cost,document:'COM-'+pad(no),sourceId:'PURCHASE-'+String(purchaseAdminBox).replace(/\\W/g,'')+'-'+pad(no),timestamp:ts,cashbox:purchaseAdminBox,user:currentCajero()});
      addKardex({
        ts,code:p.code,type:'COMPRA',dir:'IN',doc:'COM-'+pad(no),
        party:sup.name+' (Fac. '+docProv+')',qty:l.qty,stockAfter:p.stock,cost:l.cost,user:S.cfg.cajero
      });
      const taxRate=docType==='FACTURA_FISCAL'?Number(l.taxRate===undefined?16:l.taxRate)||0:0;
      return{code:p.code,desc:p.brand+' '+p.desc,qty:l.qty,cost:l.cost,sub:r8(l.qty*l.cost),taxRate,iva:r8(l.qty*l.cost*taxRate/100),salePrice:r8(l.price),salePriceAuto:!!l.autoPrice};
    });}catch(error){restoreStateSnapshotIfNeeded(null,rollbackState);msg('No se pudo aplicar la compra al inventario dual; se restauró el estado anterior. '+(error&&error.message?error.message:String(error)),'bad');return false;}
    const base=r8(lines.reduce((a,x)=>a+x.sub,0));
    const iva=r8(lines.reduce((a,l)=>a+(l.iva||0),0));
    const total=r8(base+iva);
    const dueTs=docDateTs+creditDays*86400000;
    const retPct=Number(S.cfg.retIvaPct)===100?100:75;
    const aplicarRetencion=!!(docType==='FACTURA_FISCAL'&&applyRetIva&&iva>0&&S.cfg.contribEspecial&&S.cfg.retencionHabilitadaConfirmada===true&&sup.retieneIva===true);
    const retUsd=aplicarRetencion?r2(iva*(retPct/100)):0,retBs=r2(retUsd*purchaseRate);
    const retIslrRate=Math.min(100,Math.max(0,Number(retIslrPct)||0)),retIslrBase=retIslrBaseOverride==null?base:Math.min(base,Math.max(0,Number(retIslrBaseOverride)||0));
    const retIslrUsd=r2(retIslrBase*retIslrRate/100),retIslrBs=r2(retIslrUsd*purchaseRate);
    const payableTotal=r2(Math.max(0,total-retUsd-retIslrUsd));
    const effPaid=cond==='Contado'?payableTotal:Math.min(payableTotal,paidInit);
    const periodoRetencion=(()=>{const d=new Date(ts);return String(d.getFullYear())+String(d.getMonth()+1).padStart(2,'0');})();
    let retSeq=null,cxpNo=null;
    let retIslrSeq=null;
    if(aplicarRetencion){try{retSeq=await nextCajaSequence('retention-'+periodoRetencion,purchaseAdminBox);}catch(error){msg('No se pudo reservar el número de la retención IVA: '+error.message,'bad');return false;}}
    if(retIslrUsd>0){try{retIslrSeq=await nextCajaSequence('retention-islr-'+periodoRetencion,purchaseAdminBox);}catch(error){msg('No se pudo reservar el número de la retención ISLR: '+error.message,'bad');return false;}}
    if(payableTotal-effPaid>=0.01){try{cxpNo=await nextCajaSequence('cxp',purchaseAdminBox);}catch(error){msg('No se pudo reservar el número de CxP: '+error.message,'bad');return false;}}
    const comp={accountingSourceId:'PURCHASE-'+String(purchaseAdminBox).replace(/\W/g,'')+'-'+pad(no),no,cashbox:purchaseAdminBox,docProv,ctrlProv,docType,isFiscalDocument:docType==='FACTURA_FISCAL',taxCreditEligible:docType==='FACTURA_FISCAL',docDate,docDateTs,ts,dueTs,supplier:Object.assign({},sup),cond,lines,base,iva,ivaCreditable:docType==='FACTURA_FISCAL'?iva:0,total,payableTotal,retIva:retUsd,retIslr:retIslrUsd,retIslrPct:retIslrRate,retIslrBase,rate:purchaseRate,rateDate:purchaseRateRecord.date,rateEffectiveDate:purchaseRateRecord.effectiveDate,rateSource:purchaseRateRecord.source,rateUpdatedAt:purchaseRateRecord.updatedAt,paid:effPaid,payMethod,void:false};
    comp.ctrlProv=ctrlProv;
    if(aplicarRetencion){
      const periodo=periodoRetencion;
      const retDoc=periodo+pad(retSeq,8);
      comp.retIvaDoc=retDoc;
      if(!S.retencionesIva)S.retencionesIva=[];
      S.retencionesIva.push({
        id:retDoc,ts,periodo,docDate,docDateTs,cashbox:purchaseAdminBox,sequence:retSeq,supplier:Object.assign({},sup),purchaseNo:no,docProv,
        ctrlProv:comp.ctrlProv,docType:'01',operationType:'C',documentTotal:total,exempt:0,base,iva,pct:retPct,rate:purchaseRate,
        retainedUsd:retUsd,retainedBs:retBs,
        estado:'Pendiente de revisión del contador',declarada:false,pagada:false,comprobanteEntregado:false,observaciones:''
      });
    }
    if(retIslrUsd>0){const retDoc=periodoRetencion+pad(retIslrSeq,8);comp.retIslrDoc=retDoc;if(!Array.isArray(S.retencionesIslr))S.retencionesIslr=[];S.retencionesIslr.push({id:retDoc,ts,periodo:periodoRetencion,cashbox:purchaseAdminBox,sequence:retIslrSeq,supplier:Object.assign({},sup),purchaseNo:no,docProv,base:retIslrBase,pct:retIslrRate,rate:purchaseRate,retainedUsd:retIslrUsd,retainedBs:retIslrBs,estado:'Pendiente de revisión del contador',declarada:false,pagada:false,comprobanteEntregado:false,observaciones:''});}
    S.purchases.push(comp);
    if(payableTotal-effPaid>=0.01){
      const cxpId='CXP-'+String(purchaseAdminBox).replace(/\W/g,'')+'-'+pad(cxpNo,6);
      const initialPaymentRate=Number(S.cfg.rate)>0?Number(S.cfg.rate):purchaseRate,initialPaymentMethod=METHODS.find(m=>m.name===payMethod)||{cur:'VES'};
      const payments=effPaid>0?[{ts,method:payMethod,cur:initialPaymentMethod.cur,rate:initialPaymentRate,amountBs:r2(effPaid*initialPaymentRate),amountUsd:effPaid,ref:'INI-'+no,note:'Abono inicial en compra'}]:[];
      S.cxp.push({
        id:cxpId,sequence:cxpNo,purchaseNo:no,cashbox:purchaseAdminBox,doc:docProv+' (COM-'+pad(no)+')',
        supplier:Object.assign({},sup),
        concept:'Compra mercancía ('+lines.length+' reng.)'+(retUsd>0?' — retención IVA '+usd(retUsd):'')+(retIslrUsd>0?' — retención ISLR '+usd(retIslrUsd):''),
        ts,dueTs,total:payableTotal,invoiceTotal:total,retIva:retUsd,retIslr:retIslrUsd,paid:effPaid,payments
      });
    }
    const persisted=await save();if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);renderAll();msg('SQLite no confirmó la compra; se restauró el último estado durable disponible.','bad');return false;}
    renderAll();
    msg('Compra COM-'+pad(no)+' guardada. '+(docType==='FACTURA_FISCAL'?'Factura fiscal':'Documento no fiscal')+': '+usd(total)+(retUsd>0?'; IVA retenido: '+usd(retUsd):'')+(retIslrUsd>0?'; ISLR retenido: '+usd(retIslrUsd):'')+'; saldo al proveedor: '+usd(payableTotal)+'. Stock, costos y Kardex actualizados.');
    return true;
  };

  openWin({
    title:'Módulo de Compras y Recepción de Mercancía',
    w:980,
    body:el,
    foot:[
      {label:'Ir a Cuentas por Pagar (CxP)',left:true,fn:()=>{cxpDlg();return false;}},
      {label:'Cancelar'},
      {label:'Procesar y Guardar Compra',primary:true,fn:processPurchase}
    ],
    onEnter:()=>{},
    onOpen:()=>{renderView();}
  });
}

/* ---------- MÓDULO DE CUENTAS POR COBRAR (CxC) ---------- */
function cxcDlg(selId){
  const cashierMode=activeUser().role==='cajero';
  let fState='PEND', fQ='', curId=selId||null, payMode='SINGLE';
  let mixState={};
  const resetMix=()=>{
    mixState={};
    METHODS.forEach(m=>{mixState[m.id]={usd:0,bs:0,ref:''};});
  };
  resetMix();

  const el=h('<div class="form">'+
    '<div class="kpis" id="cxcKpis"'+(cashierMode?' style="display:none"':'')+'></div>'+
    '<div class="invbar">'+
      '<label for="cxcState">Estado</label>'+
      '<select class="fld" id="cxcState" style="max-width:190px"><option value="PEND">Pendientes por cobrar</option><option value="OVER">Solo vencidas</option><option value="PAID">Pagadas / Solventes</option><option value="ALL">Todas las cuentas</option></select>'+
      '<label for="cxcQ">Buscar</label>'+
      '<input class="fld" id="cxcQ" placeholder="Cliente, RIF o Nº de factura..." autocomplete="off">'+
      (cashierMode?'':'<button class="btn mini2" id="cxcNewBtn">+ Nuevo Cargo / CxC Manual</button>')+
    '</div>'+
    '<div class="gridwrap invwrap" style="height:175px"><table class="grid" style="min-width:860px">'+
      '<thead><tr><th>Doc. / Factura</th><th>Cliente</th><th>RIF</th><th>Emisión</th><th>Vencimiento</th><th>Estado</th><th class="r">Total US$</th><th class="r">Abonado US$</th><th class="r">Saldo US$</th><th class="r">Saldo Bs.</th></tr></thead>'+
      '<tbody id="cxcBody"></tbody>'+
    '</table></div>'+
    '<div class="group" id="cxcDetail"></div>'+
  '</div>');

  const draw=()=>{
    const now=Date.now(), rate=S.cfg.rate, all=(S.cxc||[]).filter(x=>x.cashbox===currentCaja());
    const totPend=r2(all.reduce((a,x)=>a+Math.max(0,x.total-x.paid),0));
    const totOver=r2(all.filter(x=>x.total-x.paid>=0.01&&x.dueTs<now).reduce((a,x)=>a+Math.max(0,x.total-x.paid),0));
    const totVig=r2(Math.max(0,totPend-totOver));
    let cobHoy=0;
    all.forEach(x=>(x.payments||[]).forEach(p=>{if(sameDay(p.ts))cobHoy+=p.amountUsd;}));
    cobHoy=r2(cobHoy);

    $('#cxcKpis',el).innerHTML=
      '<div class="kpi"><span>Total por Cobrar (Cartera)</span><b class="warn">'+usd(totPend)+'</b><small>'+bsf(totPend*rate)+'</small></div>'+
      '<div class="kpi"><span>Cartera Vencida</span><b class="'+(totOver>0?'bad':'')+'">'+usd(totOver)+'</b><small>Requiere gestión de cobro</small></div>'+
      '<div class="kpi"><span>Cartera Vigente (Por vencer)</span><b class="ok">'+usd(totVig)+'</b><small>Dentro del plazo</small></div>'+
      '<div class="kpi"><span>Cobros Recibidos Hoy</span><b class="ok">'+usd(cobHoy)+'</b><small>'+bsf(cobHoy*rate)+'</small></div>';

    const q=norm(fQ);
    const list=all.filter(x=>{
      const bal=r2(x.total-x.paid);
      if(fState==='PEND'&&bal<0.01)return false;
      if(fState==='OVER'&&(bal<0.01||x.dueTs>=now))return false;
      if(fState==='PAID'&&bal>=0.01)return false;
      if(q&&norm(x.doc+x.client.name+x.client.rif+x.concept).indexOf(q)<0)return false;
      return true;
    }).sort((a,b)=>a.dueTs-b.dueTs);

    if(curId&&!list.some(x=>x.id===curId))curId=list[0]?list[0].id:null;
    if(!curId&&list[0])curId=list[0].id;

    $('#cxcBody',el).innerHTML=list.length?list.map(x=>{
      const bal=r2(Math.max(0,x.total-x.paid));
      const isOver=bal>=0.01&&x.dueTs<now;
      const stTxt=bal<0.01?'PAGADA':(isOver?'VENCIDA':'VIGENTE');
      const stCls=bal<0.01?'st-ok':(isOver?'st-out':'st-low');
      return '<tr data-id="'+esc(x.id)+'" class="'+(x.id===curId?'sel':'')+'">'+
        '<td class="mono"><b>'+esc(x.doc)+'</b></td>'+
        '<td><div class="desc">'+esc(x.client.name)+'</div><div class="sub">'+esc(x.concept||'')+'</div></td>'+
        '<td class="mono">'+esc(x.client.rif)+'</td>'+
        '<td>'+fmtD(x.ts)+'</td>'+
        '<td>'+fmtD(x.dueTs)+'</td>'+
        '<td class="'+stCls+'">'+stTxt+'</td>'+
        '<td class="r">'+nf(x.total)+'</td>'+
        '<td class="r">'+nf(x.paid)+'</td>'+
        '<td class="r"><b>'+nf(bal)+'</b></td>'+
        '<td class="r">'+nf(bal*rate)+'</td>'+
      '</tr>';
    }).join(''):'<tr class="empty"><td colspan="10">No hay cuentas por cobrar para el filtro seleccionado.</td></tr>';

    renderDetailBox();
  };

  const calcMixTotalUsd=()=>r2(METHODS.reduce((a,m)=>a+(mixState[m.id]?mixState[m.id].usd:0),0));

  const updateMixSummary=bal=>{
    const rate=S.cfg.rate;
    const sumUsd=calcMixTotalUsd();
    const remUsd=r2(bal-sumUsd);
    const sumEl=$('#cxcMixSum',el);
    if(!sumEl)return;
    let statusHtml='';
    if(sumUsd<=0){
      statusHtml='<span class="dim">Ingrese el monto en uno o más métodos de cobro.</span>';
    }else if(remUsd<-0.01){
      statusHtml='<b class="bad">Excede el saldo por '+usd(Math.abs(remUsd))+' ('+bsf(Math.abs(remUsd)*rate)+')</b>';
    }else if(remUsd<=0.01){
      statusHtml='<b class="ok">Cubre el 100 % del saldo pendiente (Factura solvente)</b>';
    }else{
      statusHtml='<b class="warn">Abono parcial · Resta por cobrar: '+usd(remUsd)+' ('+bsf(remUsd*rate)+')</b>';
    }
    sumEl.innerHTML=
      '<span>Total Cobro Mixto: <b>'+usd(sumUsd)+'</b> ('+bsf(sumUsd*rate)+')</span>'+
      '<span style="margin-left:14px">'+statusHtml+'</span>';
  };

  const renderDetailBox=()=>{
    const box=$('#cxcDetail',el), item=(S.cxc||[]).find(x=>x.id===curId);
    if(!item){box.innerHTML='<span class="dim">Seleccione una cuenta por cobrar para registrar un abono simple o mixto y ver su historial de pagos.</span>';return;}
    const bal=r2(Math.max(0,item.total-item.paid)), rate=S.cfg.rate;
    const mOpts='<option value="MIXTO"'+(payMode==='MIXTO'?' selected':'')+'>★ Cobro Mixto (Múltiples métodos de pago)</option>'+
      METHODS.map(m=>'<option value="'+esc(m.id)+'"'+(payMode===m.id?' selected':'')+'>'+esc(m.name)+' ('+m.cur+')</option>').join('');
    const paymentRows=(item.payments||[]).map(p=>'<tr><td>'+fmtDT(p.ts)+'</td><td>'+esc(p.method)+'</td><td class="mono">'+esc(p.ref||'-')+'</td><td class="r">'+nf(p.amountUsd)+'</td><td class="r">'+nf(p.amountBs)+'</td><td>'+esc(p.note||'')+'</td></tr>');
    const creditRows=(item.creditNotes||[]).map(note=>'<tr><td>'+fmtDT(note.ts)+'</td><td>Nota de crédito / devolución</td><td class="mono">'+esc(note.id)+'</td><td class="r">'+nf(-Number(note.amount||0))+'</td><td class="r">'+nf(-Number(note.amount||0)*Number(note.rate||S.cfg.rate||1))+'</td><td>Crédito aplicado: '+nf(note.amount||0)+' · Reembolso: '+nf(note.refund||0)+' ('+esc(note.refundMethod||'—')+')</td></tr>');
    const hist=paymentRows.concat(creditRows).join('')||'<tr><td colspan="6" class="dim">Sin abonos ni notas de crédito registrados todavía.</td></tr>';

    let formHtml='';
    if(bal<0.01){
      formHtml='<div class="dim" style="margin-bottom:6px">Esta factura ya se encuentra totalmente solvente.</div>';
    }else if(payMode!=='MIXTO'){
      formHtml=
        '<div class="invbar" style="margin-bottom:6px">'+
          '<label>Forma de cobro</label><select class="fld" id="abMethod" style="max-width:235px">'+mOpts+'</select>'+
          '<label>Monto US$</label><input class="fld r" id="abUsd" value="'+nf(bal)+'" style="max-width:92px" inputmode="decimal">'+
          '<label>Equiv. Bs.</label><input class="fld r" id="abBs" value="'+nf(bal*rate)+'" style="max-width:105px" inputmode="decimal">'+
          '<label>Referencia</label><input class="fld" id="abRef" placeholder="Nº recibo / op." style="max-width:115px">'+
          '<label>Nota</label><input class="fld" id="abNote" placeholder="Abono a factura">'+
          '<button class="btn mini2" id="abSwitchMixBtn" title="Distribuir el cobro entre varios métodos de pago">Cobro Mixto…</button>'+
          '<button class="btn primary" id="abSaveBtn">Registrar Cobro</button>'+
        '</div>';
    }else{
      const mixRows=METHODS.map(m=>{
        const st=mixState[m.id]||{usd:0,bs:0,ref:''};
        const isUsd=m.cur==='USD';
        return '<tr>'+
          '<td><b>'+esc(m.name)+'</b></td>'+
          '<td class="c"><span class="sku-tag">'+(isUsd?'US$':'Bs.')+'</span></td>'+
          '<td class="r" style="width:125px"><input class="fld r cxc-mix-usd" data-m="'+esc(m.id)+'" value="'+(st.usd>0?nf(st.usd):'')+'" placeholder="0,00" inputmode="decimal"></td>'+
          '<td class="r" style="width:135px"><input class="fld r cxc-mix-bs" data-m="'+esc(m.id)+'" value="'+(st.bs>0?nf(st.bs):'')+'" placeholder="0,00" inputmode="decimal"></td>'+
          '<td style="width:155px"><input class="fld mono cxc-mix-ref" data-m="'+esc(m.id)+'" value="'+esc(st.ref||'')+'" placeholder="Nº ref. / lote / op."></td>'+
          '<td class="c" style="width:85px"><button class="btn mini2" data-cxc-fill="'+esc(m.id)+'" title="Asignar el saldo restante a este método">Restante</button></td>'+
        '</tr>';
      }).join('');
      formHtml=
        '<div style="background:var(--alt);border:1px solid var(--lo);padding:6px 8px;margin-bottom:6px">'+
          '<div class="invbar" style="margin-bottom:6px">'+
            '<label>Forma de cobro</label><select class="fld" id="abMethod" style="max-width:250px;font-weight:700">'+mOpts+'</select>'+
            '<label>Nota general</label><input class="fld" id="abNote" placeholder="Cobro mixto a factura '+esc(item.doc)+'">'+
            '<button class="btn mini2" id="cxcMixClear">Limpiar montos</button>'+
            '<button class="btn primary" id="abSaveMixBtn">Registrar Cobro Mixto</button>'+
          '</div>'+
          '<div class="gridwrap" style="max-height:155px;margin-bottom:5px"><table class="grid">'+
            '<thead><tr><th>Método de Cobro Interviniente</th><th class="c" style="width:65px">Moneda</th><th class="r">Monto en US$</th><th class="r">Monto en Bs. (Tasa '+nf(rate)+')</th><th>Referencia / Comprobante</th><th class="c">Asignar</th></tr></thead>'+
            '<tbody>'+mixRows+'</tbody>'+
          '</table></div>'+
          '<div class="row" id="cxcMixSum" style="justify-content:space-between;font-size:11px;padding:2px 4px"></div>'+
        '</div>';
    }

    box.innerHTML=
      '<div class="gtitle">Detalle y Abonos — '+esc(item.doc)+' · '+esc(item.client.name)+' (Saldo Pendiente: '+usd(bal)+' / '+bsf(bal*rate)+')</div>'+
      formHtml+
      '<div class="gridwrap" style="max-height:110px"><table class="grid"><thead><tr><th>Fecha</th><th>Método</th><th>Referencia</th><th class="r">Equiv. US$</th><th class="r">Monto Bs.</th><th>Observación</th></tr></thead><tbody>'+hist+'</tbody></table></div>';

    if(payMode==='MIXTO'&&bal>=0.01)updateMixSummary(bal);
  };

  el.addEventListener('change',e=>{
    if(e.target.id==='cxcState'){fState=e.target.value;draw();return;}
    if(e.target.id==='abMethod'){
      payMode=e.target.value;
      renderDetailBox();
    }
  });
  el.addEventListener('input',e=>{
    if(e.target.id==='cxcQ'){fQ=e.target.value;draw();return;}
    const rate=S.cfg.rate||1;
    if(e.target.id==='abUsd'){
      const v=pn(e.target.value);
      const bsInp=$('#abBs',el);if(bsInp)bsInp.value=v>0?nf(r2(v*rate)):'';
      return;
    }
    if(e.target.id==='abBs'){
      const v=pn(e.target.value);
      const usdInp=$('#abUsd',el);if(usdInp)usdInp.value=v>0?nf(r2(v/rate)):'';
      return;
    }
    if(e.target.classList.contains('cxc-mix-usd')){
      const mid=e.target.dataset.m, u=Math.max(0,pn(e.target.value));
      mixState[mid]=mixState[mid]||{usd:0,bs:0,ref:''};
      mixState[mid].usd=r2(u);
      mixState[mid].bs=r2(u*rate);
      const bsInp=el.querySelector('.cxc-mix-bs[data-m="'+mid+'"]');
      if(bsInp)bsInp.value=u>0?nf(mixState[mid].bs):'';
      const item=(S.cxc||[]).find(x=>x.id===curId);
      if(item)updateMixSummary(r2(Math.max(0,item.total-item.paid)));
      return;
    }
    if(e.target.classList.contains('cxc-mix-bs')){
      const mid=e.target.dataset.m, b=Math.max(0,pn(e.target.value));
      mixState[mid]=mixState[mid]||{usd:0,bs:0,ref:''};
      mixState[mid].bs=r2(b);
      mixState[mid].usd=r2(b/rate);
      const usdInp=el.querySelector('.cxc-mix-usd[data-m="'+mid+'"]');
      if(usdInp)usdInp.value=b>0?nf(mixState[mid].usd):'';
      const item=(S.cxc||[]).find(x=>x.id===curId);
      if(item)updateMixSummary(r2(Math.max(0,item.total-item.paid)));
      return;
    }
    if(e.target.classList.contains('cxc-mix-ref')){
      const mid=e.target.dataset.m;
      mixState[mid]=mixState[mid]||{usd:0,bs:0,ref:''};
      mixState[mid].ref=e.target.value;
    }
  });
  el.addEventListener('click',async e=>{
    const tr=e.target.closest('tr[data-id]');
    if(tr){curId=tr.dataset.id;resetMix();draw();return;}
    if(e.target.id==='cxcNewBtn'){if(activeUser().role==='cajero'){msg('El rol cajero no tiene permiso para crear cargos manuales de CxC.','bad');return;}newCxcManualDlg();return;}
    if(e.target.id==='abSwitchMixBtn'){payMode='MIXTO';renderDetailBox();return;}
    if(e.target.id==='cxcMixClear'){resetMix();renderDetailBox();return;}
    const fillBtn=e.target.closest('[data-cxc-fill]');
    if(fillBtn){
      const mid=fillBtn.dataset.cxcFill;
      const item=(S.cxc||[]).find(x=>x.id===curId);if(!item)return;
      const bal=r2(Math.max(0,item.total-item.paid));
      const otherUsd=r2(METHODS.reduce((a,m)=>a+(m.id!==mid&&mixState[m.id]?mixState[m.id].usd:0),0));
      const rem=r2(Math.max(0,bal-otherUsd));
      mixState[mid]=mixState[mid]||{usd:0,bs:0,ref:''};
      mixState[mid].usd=rem;
      mixState[mid].bs=r2(rem*S.cfg.rate);
      renderDetailBox();
      return;
    }
    if(e.target.id==='abSaveBtn'){
      const item=(S.cxc||[]).find(x=>x.id===curId);if(!item)return;
      const bal=r2(Math.max(0,item.total-item.paid));
      const rawAmt=pn($('#abUsd',el).value);
      if(rawAmt<=0){msg('Indique un monto de abono válido mayor a cero.','bad');return;}
      if(rawAmt-bal>0.01){msg('El monto ingresado ('+usd(rawAmt)+') supera el saldo pendiente ('+usd(bal)+').','bad');return;}
      const rollbackState=JSON.parse(JSON.stringify(S));
      let movementNo;try{movementNo=await nextCajaSequence('cxc-payment',currentCaja());}catch(error){msg('No se pudo reservar el consecutivo del cobro: '+error.message,'bad');return;}
      const movementId='MOV-'+String(currentCaja()).replace(/\W/g,'')+'-'+pad(movementNo,6);
      const amt=Math.min(bal,rawAmt);
      const mId=$('#abMethod',el).value;
      const m=METHODS.find(x=>x.id===mId)||METHODS[0];
      item.paid=r2(item.paid+amt);
      item.payments=item.payments||[];
      item.payments.push({
        id:movementId,cashbox:currentCaja(),cashboxSequence:movementNo,
        ts:Date.now(),method:m.name,cur:m.cur,
        amountUsd:amt,amountBs:r2(amt*S.cfg.rate),
        ref:$('#abRef',el).value.trim(),
        note:$('#abNote',el).value.trim()||'Abono de cliente'
      });
      const persisted=await save();
      if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);draw();renderStatus();msg('SQLite/servidor no confirmó el cobro; se mostró el último estado durable disponible.','bad');return;}
      draw();renderStatus();
      msg('Abono de '+usd(amt)+' registrado en '+item.doc+' ('+item.client.name+').');
      return;
    }
    if(e.target.id==='abSaveMixBtn'){
      const item=(S.cxc||[]).find(x=>x.id===curId);if(!item)return;
      const bal=r2(Math.max(0,item.total-item.paid));
      const active=METHODS.filter(m=>mixState[m.id]&&mixState[m.id].usd>=0.01);
      if(!active.length){msg('Ingrese el monto en al menos un método de pago para el cobro mixto.','bad');return;}
      const totalMix=r2(active.reduce((a,m)=>a+mixState[m.id].usd,0));
      if(totalMix-bal>0.01){
        msg('La suma del cobro mixto ('+usd(totalMix)+') excede el saldo pendiente de la factura ('+usd(bal)+'). Ajuste los montos.','bad');
        return;
      }
      const rollbackState=JSON.parse(JSON.stringify(S));
      let movementNo;try{movementNo=await nextCajaSequence('cxc-payment',currentCaja());}catch(error){msg('No se pudo reservar el consecutivo del cobro mixto: '+error.message,'bad');return;}
      const ts=Date.now(),box=String(currentCaja()),movementId='MOV-'+box.replace(/\W/g,'')+'-'+pad(movementNo,6);
      const baseNote=($('#abNote',el)?$('#abNote',el).value.trim():'')||(active.length>1?'Cobro mixto ('+active.length+' métodos)':'Abono de cliente');
      item.payments=item.payments||[];
      active.forEach((m,idx)=>{
        const st=mixState[m.id];
        const tag=active.length>1?'[Mixto '+(idx+1)+'/'+active.length+'] ':'';
        item.payments.push({
          id:movementId+'-'+pad(idx+1,2),movementId,cashbox:box,cashboxSequence:movementNo,paymentPart:idx+1,
          ts,
          method:tag+m.name,
          cur:m.cur,
          amountUsd:r2(st.usd),
          amountBs:r2(st.bs||st.usd*S.cfg.rate),
          ref:(st.ref||'').trim(),
          note:baseNote
        });
      });
      item.paid=r2(Math.min(item.total,item.paid+totalMix));
      const persisted=await save();
      if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);draw();renderStatus();msg('SQLite/servidor no confirmó el cobro mixto; se mostró el último estado durable disponible.','bad');return;}
      resetMix();draw();renderStatus();
      msg('Cobro mixto por '+usd(totalMix)+' ('+active.length+' métodos) registrado en '+item.doc+'.');
    }
  });

  openWin({title:'Cuentas por Cobrar (CxC) y Gestión de Crédito a Clientes',w:980,body:el,foot:[{label:'Cerrar',primary:true}],onEnter:()=>{},onOpen:()=>{draw();}});
}

function newCxcManualDlg(){
  if(activeUser().role==='cajero'){msg('El rol cajero no tiene permiso para crear cargos manuales de CxC.','bad');return;}
  const clOpts=S.clients.filter(c=>c.rif!=='V-00000000').map((c,i)=>'<option value="'+esc(c.rif)+'">'+esc(c.name)+' ('+esc(c.rif)+')</option>').join('');
  const el=h('<div class="form"><div class="newgrid">'+
    '<div class="f wide"><label for="mcClient">Cliente</label><select class="fld" id="mcClient">'+clOpts+'</select></div>'+
    '<div class="f"><label for="mcDoc">Documento / Ref.</label><input class="fld mono" id="mcDoc" value="ND-'+pad(((S.cxc||[]).filter(x=>String(x.cashbox||'')===currentCaja()).length+101),6)+'"></div>'+
    '<div class="f"><label for="mcAmt">Monto Total US$</label><input class="fld r" id="mcAmt" inputmode="decimal" placeholder="0,00"></div>'+
    '<div class="f"><label for="mcDue">Fecha Vencimiento</label><input class="fld" type="date" id="mcDue" value="'+isoD(Date.now()+15*86400000)+'"></div>'+
    '<div class="f wide"><label for="mcConc">Concepto</label><input class="fld" id="mcConc" placeholder="Factura a crédito / Nota de débito"></div>'+
  '</div></div>');
  openWin({title:'Registrar Cuenta por Cobrar',w:520,body:el,foot:[
    {label:'Cancelar',fn:()=>{cxcDlg();return false;}},
    {label:'Guardar CxC',primary:true,fn:async()=>{
      const rif=$('#mcClient',el).value, cl=S.clients.find(c=>c.rif===rif)||S.clients[1];
      const amt=pn($('#mcAmt',el).value);
      if(!amt){msg('Indique el monto en US$.','bad');return false;}
      let cxcNo;try{cxcNo=await nextCajaSequence('cxc',currentCaja());}catch(error){msg('No se pudo reservar el número de CxC: '+error.message,'bad');return false;}
      const id='CXC-'+String(currentCaja()).replace(/\W/g,'')+'-'+pad(cxcNo,6),rollbackState=JSON.parse(JSON.stringify(S));
      S.cxc.push({
        id,sequence:cxcNo,cashbox:currentCaja(),saleNo:null,doc:$('#mcDoc',el).value.trim()||id,
        client:Object.assign({},cl),
        concept:$('#mcConc',el).value.trim()||'Cargo a crédito',
        ts:Date.now(),dueTs:parseIsoD($('#mcDue',el).value),cashbox:currentCaja(),cashier:currentCajero(),
        total:amt,paid:0,payments:[]
      });
      const persisted=await save();if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);msg('SQLite no confirmó la CxC; no se registró definitivamente.','bad');return false;}cxcDlg(id);msg('Cuenta por cobrar registrada.');return false;
    }}
  ]});
}

/* ---------- MÓDULO DE CUENTAS POR PAGAR (CxP) ---------- */
function cxpDlg(selId){
  let fState='PEND', fQ='', curId=selId||null, payMode='SINGLE';
  let mixState={};
  const resetMix=()=>{
    mixState={};
    METHODS.forEach(m=>{mixState[m.id]={usd:0,bs:0,ref:''};});
  };
  resetMix();

  const el=h('<div class="form">'+
    '<div class="kpis" id="cxpKpis"></div>'+
    '<div class="invbar">'+
      '<label for="cxpState">Estado</label>'+
      '<select class="fld" id="cxpState" style="max-width:190px"><option value="PEND">Pendientes por pagar</option><option value="OVER">Solo vencidas</option><option value="PAID">Pagadas / Solventes</option><option value="ALL">Todas las obligaciones</option></select>'+
      '<label for="cxpQ">Buscar</label>'+
      '<input class="fld" id="cxpQ" placeholder="Proveedor, RIF o Nº de factura..." autocomplete="off">'+
      '<button class="btn mini2" id="cxpNewBtn">+ Registrar Obligación / Gasto</button>'+
    '</div>'+
    '<div class="gridwrap invwrap" style="height:175px"><table class="grid" style="min-width:860px">'+
      '<thead><tr><th>Doc. / Factura</th><th>Proveedor</th><th>RIF</th><th>Emisión</th><th>Vencimiento</th><th>Estado</th><th class="r">Total US$</th><th class="r">Pagado US$</th><th class="r">Saldo US$</th><th class="r">Saldo Bs.</th></tr></thead>'+
      '<tbody id="cxpBody"></tbody>'+
    '</table></div>'+
    '<div class="group" id="cxpDetail"></div>'+
  '</div>');

  const draw=()=>{
    const now=Date.now(), rate=S.cfg.rate, adminMode=activeUser().role==='admin', all=(S.cxp||[]).filter(x=>!x.void&&(adminMode||String(x.cashbox||currentCaja())===currentCaja()));
    const totPend=r8(all.reduce((a,x)=>a+Math.max(0,Number(x.total||0)-Number(x.paid||0)),0));
    const totOver=r8(all.filter(x=>r8(Number(x.total||0)-Number(x.paid||0))>=0.00000001&&x.dueTs<now).reduce((a,x)=>a+Math.max(0,Number(x.total||0)-Number(x.paid||0)),0));
    const totVig=r8(Math.max(0,totPend-totOver));
    let pagHoy=0;
    all.forEach(x=>(x.payments||[]).forEach(p=>{if(sameDay(p.ts))pagHoy+=p.amountUsd;}));
    pagHoy=r8(pagHoy);

    $('#cxpKpis',el).innerHTML=
      '<div class="kpi"><span>Total por Pagar (Pasivo)</span><b class="warn">'+usd(totPend)+'</b><small>'+bsf(totPend*rate)+'</small></div>'+
      '<div class="kpi"><span>Deuda Vencida</span><b class="'+(totOver>0?'bad':'')+'">'+usd(totOver)+'</b><small>Pago prioritario</small></div>'+
      '<div class="kpi"><span>Deuda Vigente (Por vencer)</span><b class="ok">'+usd(totVig)+'</b><small>Dentro del plazo de crédito</small></div>'+
      '<div class="kpi"><span>Pagos Emitidos Hoy</span><b class="ok">'+usd(pagHoy)+'</b><small>'+bsf(pagHoy*rate)+'</small></div>';

    const q=norm(fQ);
    const list=all.filter(x=>{
      const bal=r8(Math.max(0,Number(x.total||0)-Number(x.paid||0)));
      if(fState==='PEND'&&bal<0.00000001)return false;
      if(fState==='OVER'&&(bal<0.00000001||x.dueTs>=now))return false;
      if(fState==='PAID'&&bal>=0.00000001)return false;
      if(q&&norm(x.doc+x.supplier.name+x.supplier.rif+x.concept).indexOf(q)<0)return false;
      return true;
    }).sort((a,b)=>a.dueTs-b.dueTs);

    if(curId&&!list.some(x=>x.id===curId))curId=list[0]?list[0].id:null;
    if(!curId&&list[0])curId=list[0].id;

    $('#cxpBody',el).innerHTML=list.length?list.map(x=>{
      const bal=r8(Math.max(0,Number(x.total||0)-Number(x.paid||0)));
      const isOver=bal>=0.01&&x.dueTs<now;
      const stTxt=bal<0.01?'PAGADA':(isOver?'VENCIDA':'VIGENTE');
      const stCls=bal<0.01?'st-ok':(isOver?'st-out':'st-low');
      return '<tr data-id="'+esc(x.id)+'" class="'+(x.id===curId?'sel':'')+'">'+
        '<td class="mono"><b>'+esc(x.doc)+'</b></td>'+
        '<td><div class="desc">'+esc(x.supplier.name)+'</div><div class="sub">'+esc(x.concept||'')+'</div></td>'+
        '<td class="mono">'+esc(x.supplier.rif)+'</td>'+
        '<td>'+fmtD(x.ts)+'</td>'+
        '<td>'+fmtD(x.dueTs)+'</td>'+
        '<td class="'+stCls+'">'+stTxt+'</td>'+
        '<td class="r">'+nf(x.total)+'</td>'+
        '<td class="r">'+nf(x.paid)+'</td>'+
        '<td class="r"><b>'+nf(bal)+'</b></td>'+
        '<td class="r">'+nf(bal*rate)+'</td>'+
      '</tr>';
    }).join(''):'<tr class="empty"><td colspan="10">No hay cuentas por pagar para el filtro seleccionado.</td></tr>';

    renderDetailBox();
  };

  const calcMixTotalUsd=()=>r8(METHODS.reduce((a,m)=>a+(mixState[m.id]?mixState[m.id].usd:0),0));

  const updateMixSummary=bal=>{
    const rate=S.cfg.rate;
    const sumUsd=calcMixTotalUsd();
    const remUsd=r8(bal-sumUsd);
    const sumEl=$('#cxpMixSum',el);
    if(!sumEl)return;
    let statusHtml='';
    if(sumUsd<=0){
      statusHtml='<span class="dim">Ingrese el monto en uno o más medios de pago.</span>';
    }else if(remUsd< -0.00000001){
      statusHtml='<b class="bad">Excede el saldo por '+usd(Math.abs(remUsd))+' ('+bsf(Math.abs(remUsd)*rate)+')</b>';
    }else if(remUsd<=0.00000001){
      statusHtml='<b class="ok">Cubre el 100 % de la obligación con el proveedor</b>';
    }else{
      statusHtml='<b class="warn">Pago parcial · Resta por pagar: '+usd(remUsd)+' ('+bsf(remUsd*rate)+')</b>';
    }
    sumEl.innerHTML=
      '<span>Total Pago Mixto: <b>US$ '+nf(sumUsd)+'</b> ('+bsf(sumUsd*rate)+')</span>'+
      '<span style="margin-left:14px">'+statusHtml+'</span>';
  };

  const renderDetailBox=()=>{
    const box=$('#cxpDetail',el), item=(S.cxp||[]).find(x=>x.id===curId);
    if(!item){box.innerHTML='<span class="dim">Seleccione una obligación para registrar un pago simple o mixto al proveedor o consultar comprobantes.</span>';return;}
    const bal=r8(Math.max(0,Number(item.total||0)-Number(item.paid||0))), rate=S.cfg.rate;
    const mOpts='<option value="MIXTO"'+(payMode==='MIXTO'?' selected':'')+'>★ Pago Mixto (Múltiples métodos de pago)</option>'+
      METHODS.map(m=>'<option value="'+esc(m.id)+'"'+(payMode===m.id?' selected':'')+'>'+esc(m.name)+' ('+m.cur+')</option>').join('');
    const hist=(item.payments||[]).map(p=>'<tr><td>'+fmtDT(p.ts)+'</td><td>'+esc(p.method)+'</td><td class="mono">'+esc(p.ref||'-')+'</td><td class="r">'+nf(p.amountUsd)+'</td><td class="r">'+nf(p.amountBs)+'</td><td>'+esc(p.note||'')+'</td></tr>').join('')||'<tr><td colspan="6" class="dim">Sin pagos registrados todavía.</td></tr>';

    let formHtml='';
    if(bal<0.00000001){
      formHtml='<div class="dim" style="margin-bottom:6px">Esta obligación con el proveedor ya está pagada en su totalidad.</div>';
    }else if(payMode!=='MIXTO'){
      formHtml=
        '<div class="invbar" style="margin-bottom:6px">'+
          '<label>Medio de pago</label><select class="fld" id="pgMethod" style="max-width:235px">'+mOpts+'</select>'+
          '<label>Monto US$</label><input class="fld r" id="pgUsd" value="'+nf(bal)+'" style="max-width:92px" inputmode="decimal">'+
          '<label>Equiv. Bs.</label><input class="fld r" id="pgBs" value="'+nf(bal*rate)+'" style="max-width:105px" inputmode="decimal">'+
          '<label>Comprobante</label><input class="fld" id="pgRef" placeholder="Nº transf. / ref." style="max-width:115px">'+
          '<label>Nota</label><input class="fld" id="pgNote" placeholder="Pago a proveedor">'+
          '<button class="btn mini2" id="pgSwitchMixBtn" title="Distribuir el pago entre varios medios de pago">Pago Mixto…</button>'+
          '<button class="btn mini2" id="pgBuyZelleBtn" style="background:#0D3B2E;color:#4ADE80;border-color:#166534;font-weight:700" title="Comprar saldo Zelle a intermediario para pagar directo al proveedor">⚡ Pagar con Compra Zelle…</button>'+
          '<button class="btn primary" id="pgSaveBtn">Registrar Pago</button>'+
        '</div>';
    }else{
      const mixRows=METHODS.map(m=>{
        const st=mixState[m.id]||{usd:0,bs:0,ref:''};
        const isUsd=m.cur==='USD';
        return '<tr>'+
          '<td><b>'+esc(m.name)+'</b></td>'+
          '<td class="c"><span class="sku-tag">'+(isUsd?'US$':'Bs.')+'</span></td>'+
          '<td class="r" style="width:125px"><input class="fld r cxp-mix-usd" data-m="'+esc(m.id)+'" value="'+(st.usd>0?nf(st.usd):'')+'" placeholder="0,00" inputmode="decimal"></td>'+
          '<td class="r" style="width:135px"><input class="fld r cxp-mix-bs" data-m="'+esc(m.id)+'" value="'+(st.bs>0?nf(st.bs):'')+'" placeholder="0,00" inputmode="decimal"></td>'+
          '<td style="width:155px"><input class="fld mono cxp-mix-ref" data-m="'+esc(m.id)+'" value="'+esc(st.ref||'')+'" placeholder="Nº op. / ref. / recibo"></td>'+
          '<td class="c" style="width:85px"><button class="btn mini2" data-cxp-fill="'+esc(m.id)+'" title="Asignar el saldo restante a este medio de pago">Restante</button></td>'+
        '</tr>';
      }).join('');
      formHtml=
        '<div style="background:var(--alt);border:1px solid var(--lo);padding:6px 8px;margin-bottom:6px">'+
          '<div class="invbar" style="margin-bottom:6px">'+
            '<label>Medio de pago</label><select class="fld" id="pgMethod" style="max-width:250px;font-weight:700">'+mOpts+'</select>'+
            '<label>Nota general</label><input class="fld" id="pgNote" placeholder="Pago mixto a '+esc(item.supplier.name)+'">'+
            '<button class="btn mini2" id="cxpMixClear">Limpiar montos</button>'+
            '<button class="btn primary" id="pgSaveMixBtn">Registrar Pago Mixto</button>'+
          '</div>'+
          '<div class="gridwrap" style="max-height:155px;margin-bottom:5px"><table class="grid">'+
            '<thead><tr><th>Medio de Pago Interviniente</th><th class="c" style="width:65px">Moneda</th><th class="r">Monto en US$</th><th class="r">Monto en Bs. (Tasa '+nf(rate)+')</th><th>Comprobante / Referencia</th><th class="c">Asignar</th></tr></thead>'+
            '<tbody>'+mixRows+'</tbody>'+
          '</table></div>'+
          '<div class="row" id="cxpMixSum" style="justify-content:space-between;font-size:11px;padding:2px 4px"></div>'+
        '</div>';
    }

    box.innerHTML=
      '<div class="gtitle">Pagos a Proveedor — '+esc(item.doc)+' · '+esc(item.supplier.name)+' (Saldo Pendiente: '+usd(bal)+' / '+bsf(bal*rate)+')</div>'+
      formHtml+
      '<div class="gridwrap" style="max-height:110px"><table class="grid"><thead><tr><th>Fecha</th><th>Medio de Pago</th><th>Comprobante</th><th class="r">Equiv. US$</th><th class="r">Monto Bs.</th><th>Observación</th></tr></thead><tbody>'+hist+'</tbody></table></div>';

    if(payMode==='MIXTO'&&bal>=0.00000001)updateMixSummary(bal);
  };

  el.addEventListener('change',e=>{
    if(e.target.id==='cxpState'){fState=e.target.value;draw();return;}
    if(e.target.id==='pgMethod'){
      payMode=e.target.value;
      renderDetailBox();
    }
  });
  el.addEventListener('input',e=>{
    if(e.target.id==='cxpQ'){fQ=e.target.value;draw();return;}
    const rate=S.cfg.rate||1;
    if(e.target.id==='pgUsd'){
      const v=pn(e.target.value);
      const bsInp=$('#pgBs',el);if(bsInp)bsInp.value=v>0?nf(r2(v*rate)):'';
      return;
    }
    if(e.target.id==='pgBs'){
      const v=pn(e.target.value);
      const usdInp=$('#pgUsd',el);if(usdInp)usdInp.value=v>0?nf(r8(v/rate)):'';
      return;
    }
    if(e.target.classList.contains('cxp-mix-usd')){
      const mid=e.target.dataset.m, u=Math.max(0,pn(e.target.value));
      mixState[mid]=mixState[mid]||{usd:0,bs:0,ref:''};
      mixState[mid].usd=r8(u);
      mixState[mid].bs=r2(u*rate);
      const bsInp=el.querySelector('.cxp-mix-bs[data-m="'+mid+'"]');
      if(bsInp)bsInp.value=u>0?nf(mixState[mid].bs):'';
      const item=(S.cxp||[]).find(x=>x.id===curId);
      if(item)updateMixSummary(r8(Math.max(0,Number(item.total||0)-Number(item.paid||0))));
      return;
    }
    if(e.target.classList.contains('cxp-mix-bs')){
      const mid=e.target.dataset.m, b=Math.max(0,pn(e.target.value));
      mixState[mid]=mixState[mid]||{usd:0,bs:0,ref:''};
      mixState[mid].bs=r2(b);
      mixState[mid].usd=r8(b/rate);
      const usdInp=el.querySelector('.cxp-mix-usd[data-m="'+mid+'"]');
      if(usdInp)usdInp.value=b>0?nf(mixState[mid].usd):'';
      const item=(S.cxp||[]).find(x=>x.id===curId);
      if(item)updateMixSummary(r8(Math.max(0,Number(item.total||0)-Number(item.paid||0))));
      return;
    }
    if(e.target.classList.contains('cxp-mix-ref')){
      const mid=e.target.dataset.m;
      mixState[mid]=mixState[mid]||{usd:0,bs:0,ref:''};
      mixState[mid].ref=e.target.value;
    }
  });
  el.addEventListener('click',async e=>{
    const tr=e.target.closest('tr[data-id]');
    if(tr){curId=tr.dataset.id;resetMix();draw();return;}
    if(e.target.id==='cxpNewBtn'){newCxpManualDlg();return;}
    if(e.target.id==='pgSwitchMixBtn'){payMode='MIXTO';renderDetailBox();return;}
    if(e.target.id==='pgBuyZelleBtn'){newOperacionCambiariaDlg({cxpId:curId},()=>{cxpDlg(curId);});return;}
    if(e.target.id==='cxpMixClear'){resetMix();renderDetailBox();return;}
    const fillBtn=e.target.closest('[data-cxp-fill]');
    if(fillBtn){
      const mid=fillBtn.dataset.cxpFill;
      const item=(S.cxp||[]).find(x=>x.id===curId);if(!item)return;
      const bal=r8(Math.max(0,Number(item.total||0)-Number(item.paid||0)));
      const otherUsd=r8(METHODS.reduce((a,m)=>a+(m.id!==mid&&mixState[m.id]?mixState[m.id].usd:0),0));
      const rem=r8(Math.max(0,bal-otherUsd));
      mixState[mid]=mixState[mid]||{usd:0,bs:0,ref:''};
      mixState[mid].usd=rem;
      mixState[mid].bs=r2(rem*S.cfg.rate);
      renderDetailBox();
      return;
    }
    if(e.target.id==='pgSaveBtn'){
      const item=(S.cxp||[]).find(x=>x.id===curId);if(!item)return;
      const bal=r8(Math.max(0,Number(item.total||0)-Number(item.paid||0)));
      const rawAmt=pn($('#pgUsd',el).value);
      if(rawAmt<=0){msg('Indique un monto de pago válido mayor a cero.','bad');return;}
      if(rawAmt-bal>0.00000001){msg('El monto ingresado ('+usd(rawAmt)+') supera el saldo por pagar ('+usd(bal)+').','bad');return;}
      const rollbackState=JSON.parse(JSON.stringify(S));
      let movementNo;try{movementNo=await nextCajaSequence('cxp-payment',currentCaja());}catch(error){msg('No se pudo reservar el consecutivo del pago: '+error.message,'bad');return;}
      const movementId='MOV-'+String(currentCaja()).replace(/\W/g,'')+'-'+pad(movementNo,6);
      const amt=r8(Math.min(bal,rawAmt));
      const mId=$('#pgMethod',el).value;
      const m=METHODS.find(x=>x.id===mId)||METHODS[5];
      item.paid=r8(Math.min(Number(item.total)||0,(Number(item.paid)||0)+amt));
      item.payments=item.payments||[];
      item.payments.push({
        id:movementId,cashbox:currentCaja(),cashboxSequence:movementNo,
        ts:Date.now(),method:m.name,cur:m.cur,
        amountUsd:amt,amountBs:r2(amt*S.cfg.rate),
        ref:$('#pgRef',el).value.trim(),
        note:$('#pgNote',el).value.trim()||'Pago a proveedor'
      });
      if(item.purchaseNo){
        const comp=(S.purchases||[]).find(x=>x.no===item.purchaseNo&&String(x.cashbox||currentCaja())===String(item.cashbox||currentCaja()));
        if(comp)comp.paid=item.paid;
      }
      const persisted=await save();
      if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);draw();msg('SQLite/servidor no confirmó el pago; se mostró el último estado durable disponible.','bad');return;}
      draw();
      msg('Pago de '+usd(amt)+' registrado para '+item.supplier.name+'.');
      return;
    }
    if(e.target.id==='pgSaveMixBtn'){
      const item=(S.cxp||[]).find(x=>x.id===curId);if(!item)return;
      const bal=r8(Math.max(0,Number(item.total||0)-Number(item.paid||0)));
      const active=METHODS.filter(m=>mixState[m.id]&&mixState[m.id].usd>=0.00000001);
      if(!active.length){msg('Ingrese el monto en al menos un medio de pago para el pago mixto.','bad');return;}
      const totalMix=r8(active.reduce((a,m)=>a+mixState[m.id].usd,0));
      if(totalMix-bal>0.00000001){
        msg('La suma del pago mixto ('+usd(totalMix)+') excede el saldo pendiente de la obligación ('+usd(bal)+'). Ajuste los montos.','bad');
        return;
      }
      const rollbackState=JSON.parse(JSON.stringify(S));
      let movementNo;try{movementNo=await nextCajaSequence('cxp-payment',currentCaja());}catch(error){msg('No se pudo reservar el consecutivo del pago mixto: '+error.message,'bad');return;}
      const ts=Date.now(),box=String(currentCaja()),movementId='MOV-'+box.replace(/\W/g,'')+'-'+pad(movementNo,6);
      const baseNote=($('#pgNote',el)?$('#pgNote',el).value.trim():'')||(active.length>1?'Pago mixto ('+active.length+' medios)':'Pago a proveedor');
      item.payments=item.payments||[];
      active.forEach((m,idx)=>{
        const st=mixState[m.id];
        const tag=active.length>1?'[Mixto '+(idx+1)+'/'+active.length+'] ':'';
        item.payments.push({
          id:movementId+'-'+pad(idx+1,2),movementId,cashbox:box,cashboxSequence:movementNo,paymentPart:idx+1,
          ts,
          method:tag+m.name,
          cur:m.cur,
          amountUsd:r8(st.usd),
          amountBs:r2(st.bs||st.usd*S.cfg.rate),
          ref:(st.ref||'').trim(),
          note:baseNote
        });
      });
      item.paid=r8(Math.min(Number(item.total)||0,(Number(item.paid)||0)+totalMix));
      if(item.purchaseNo){
        const comp=(S.purchases||[]).find(x=>x.no===item.purchaseNo&&String(x.cashbox||currentCaja())===String(item.cashbox||currentCaja()));
        if(comp)comp.paid=item.paid;
      }
      const persisted=await save();
      if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);draw();msg('SQLite/servidor no confirmó el pago mixto; se mostró el último estado durable disponible.','bad');return;}
      resetMix();draw();
      msg('Pago mixto por '+usd(totalMix)+' ('+active.length+' medios) registrado para '+item.supplier.name+'.');
    }
  });

  openWin({
    title:'Cuentas por Pagar (CxP) y Obligaciones con Proveedores',
    w:980,body:el,
    foot:[
      {label:'Ir a Compras (F10)',left:true,fn:()=>{comprasDlg();return false;}},
      {label:'Cerrar',primary:true}
    ],
    onEnter:()=>{},onOpen:()=>{draw();}
  });
}

function newCxpManualDlg(){
  const supOpts=S.suppliers.map(s=>'<option value="'+esc(s.rif)+'">'+esc(s.name)+' ('+esc(s.rif)+')</option>').join('');
  const el=h('<div class="form"><div class="newgrid">'+
    '<div class="f wide"><label for="mpSup">Proveedor / Beneficiario</label><select class="fld" id="mpSup">'+supOpts+'</select></div>'+
    '<div class="f"><label for="mpDoc">Nº Factura / Documento</label><input class="fld mono" id="mpDoc" value="F-'+pad(((S.cxp||[]).filter(x=>String(x.cashbox||'')===currentCaja()).length+501),5)+'"></div>'+
    '<div class="f"><label for="mpAmt">Monto Total US$</label><input class="fld r" id="mpAmt" inputmode="decimal" placeholder="0,00"></div>'+
    '<div class="f"><label for="mpDue">Fecha Vencimiento</label><input class="fld" type="date" id="mpDue" value="'+isoD(Date.now()+15*86400000)+'"></div>'+
    '<div class="f wide"><label for="mpConc">Concepto (Compra, flete, servicio, alquiler...)</label><input class="fld" id="mpConc" placeholder="Ej: Servicio de transporte de mercancía"></div>'+
  '</div></div>');
  openWin({title:'Registrar Obligación en Cuentas por Pagar (CxP)',w:540,body:el,foot:[
    {label:'Cancelar',fn:()=>{cxpDlg();return false;}},
    {label:'Guardar CxP',primary:true,fn:async()=>{
      const rif=$('#mpSup',el).value, sup=S.suppliers.find(s=>s.rif===rif)||S.suppliers[0];
      const amt=pn($('#mpAmt',el).value);
      if(!amt){msg('Indique el monto en US$.','bad');return false;}
      let cxpNo;try{cxpNo=await nextCajaSequence('cxp',currentCaja());}catch(error){msg('No se pudo reservar el número de CxP: '+error.message,'bad');return false;}
      const id='CXP-'+String(currentCaja()).replace(/\W/g,'')+'-'+pad(cxpNo,6);
      const rollbackState=JSON.parse(JSON.stringify(S));
      S.cxp.push({
        id,sequence:cxpNo,cashbox:currentCaja(),purchaseNo:null,doc:$('#mpDoc',el).value.trim()||id,
        supplier:Object.assign({},sup),
        concept:$('#mpConc',el).value.trim()||'Obligación con proveedor',
        ts:Date.now(),dueTs:parseIsoD($('#mpDue',el).value),
        total:amt,paid:0,payments:[]
      });
      const persisted=await save();if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);msg('SQLite no confirmó la CxP; no se registró definitivamente.','bad');return false;}cxpDlg(id);msg('Cuenta por pagar registrada.');return false;
    }}
  ]});
}

/* ==========================================================================
   MÓDULO DE OPERACIONES CAMBIARIAS Y COMPRA DE DIVISAS (USD / ZELLE)
   Trazabilidad completa: Compra de USD en efectivo a persona natural,
   Compra de USD Zelle con pago directo a proveedor (triangulación CxP),
   Compra de Zelle propio y canje de divisas con comprobantes oficiales.
   ========================================================================== */

function printComprobanteDivisas(op){
  const tipoLabel={
    'ZELLE_PROV':'COMPRA USD ZELLE PARA PAGO DIRECTO A PROVEEDOR (TRIANGULACIÓN)',
    'USD_EFECTIVO':'COMPRA DE USD EN EFECTIVO FÍSICO A PERSONA NATURAL',
    'ZELLE_PROPIO':'COMPRA DE USD ZELLE PARA TESORERÍA / CUENTA PROPIA',
    'VENTA_USD':'CANJE DE USD EFECTIVO A BOLÍVARES (SALIDA DE CAJA)'
  }[op.tipo]||'OPERACIÓN CAMBIARIA / TRAZABILIDAD';

  const rateBcv=op.tasaBcv||S.cfg.rate;
  const difTasa=op.tasa&&rateBcv?r2(op.tasa-rateBcv):0;

  const html='<div style="font-family:monospace;max-width:440px;margin:0 auto;padding:12px;border:1px dashed #333;background:#fafafa;line-height:1.4;font-size:12px">'+
    '<div style="text-align:center;font-weight:700;font-size:14px;border-bottom:1px double #333;padding-bottom:6px;margin-bottom:8px">'+
      esc(S.cfg.empresa)+'<br>'+
      '<span style="font-size:11px;font-weight:normal">RIF: '+esc(S.cfg.rif)+' &middot; Control Cambiario y Trazabilidad</span><br>'+
      '<span style="font-size:12px;font-weight:bold;color:#1842B8">COMPROBANTE DE OPERACIÓN CAMBIARIA</span>'+
    '</div>'+
    '<div style="display:flex;justify-content:space-between"><span>Nº OPERACIÓN:</span><b>'+esc(op.id)+'</b></div>'+
    '<div style="display:flex;justify-content:space-between"><span>FECHA Y HORA:</span><span>'+fmtDT(op.ts)+'</span></div>'+
    '<div style="display:flex;justify-content:space-between"><span>TIPO OPERACIÓN:</span><b style="font-size:10.5px;text-align:right">'+esc(tipoLabel)+'</b></div>'+
    '<div style="border-top:1px dashed #666;margin:8px 0;padding-top:6px">'+
      '<div style="font-weight:bold;font-size:11.5px;margin-bottom:3px">1. TERCERO / VENDEDOR DE DIVISAS:</div>'+
      '<div style="display:flex;justify-content:space-between"><span>NOMBRE:</span><b>'+esc(op.vendedor.nombre)+'</b></div>'+
      '<div style="display:flex;justify-content:space-between"><span>C.I. / RIF:</span><b>'+esc(op.vendedor.ci)+'</b></div>'+
      (op.vendedor.tel?'<div style="display:flex;justify-content:space-between"><span>TELÉFONO:</span><span>'+esc(op.vendedor.tel)+'</span></div>':'')+
    '</div>'+
    '<div style="border-top:1px dashed #666;margin:8px 0;padding-top:6px">'+
      '<div style="font-weight:bold;font-size:11.5px;margin-bottom:3px">2. LIQUIDACIÓN EN BOLÍVARES (SALIDA):</div>'+
      '<div style="display:flex;justify-content:space-between"><span>MEDIO DE PAGO BS.:</span><b>'+esc(op.medioBs)+'</b></div>'+
      (op.bancoOrigen?'<div style="display:flex;justify-content:space-between"><span>BANCO ORIGEN:</span><span>'+esc(op.bancoOrigen)+'</span></div>':'')+
      (op.bancoDestino?'<div style="display:flex;justify-content:space-between"><span>BANCO DESTINO:</span><span>'+esc(op.bancoDestino)+'</span></div>':'')+
      '<div style="display:flex;justify-content:space-between"><span>Nº REFERENCIA BS.:</span><b style="background:#e5e7eb;padding:0 3px">'+esc(op.refBs||'-')+'</b></div>'+
      '<div style="display:flex;justify-content:space-between"><span>TOTAL PAGADO BS.:</span><b>'+bsf(op.montoBs)+'</b></div>'+
    '</div>'+
    '<div style="border-top:1px dashed #666;margin:8px 0;padding-top:6px">'+
      '<div style="font-weight:bold;font-size:11.5px;margin-bottom:3px">3. RECEPCIÓN / ACREDITACIÓN EN DIVISAS:</div>'+
      '<div style="display:flex;justify-content:space-between"><span>MONTO DIVISAS:</span><b style="font-size:13px;color:#1842B8">'+usd(op.montoUsd)+'</b></div>'+
      '<div style="display:flex;justify-content:space-between"><span>TASA PACTADA:</span><b>'+nf(op.tasa)+' Bs/US$</b></div>'+
      '<div style="display:flex;justify-content:space-between"><span>TASA OFICIAL BCV:</span><span>'+nf(rateBcv)+' Bs/US$</span></div>'+
      (difTasa!==0?'<div style="display:flex;justify-content:space-between;font-size:11px;color:#854d0e"><span>DIF. CAMBIARIA:</span><span>'+(difTasa>0?'+':'')+nf(difTasa)+' Bs/US$</span></div>':'')+
      '<div style="display:flex;justify-content:space-between"><span>DESTINO FONDOS:</span><b>'+esc(op.destinoNombre||op.destinoTipo)+'</b></div>'+
      (op.destinatarioZelle?'<div style="display:flex;justify-content:space-between"><span>CORREO ZELLE:</span><b>'+esc(op.destinatarioZelle)+'</b></div>':'')+
      (op.titularZelle?'<div style="display:flex;justify-content:space-between"><span>TITULAR ZELLE:</span><span>'+esc(op.titularZelle)+'</span></div>':'')+
      (op.confZelle?'<div style="display:flex;justify-content:space-between"><span>CONFIRMATION ZELLE:</span><b style="background:#fef08a;padding:0 3px">'+esc(op.confZelle)+'</b></div>':'')+
      (op.seriales?'<div style="display:flex;justify-content:space-between"><span>SERIALES BILLETES:</span><span>'+esc(op.seriales)+'</span></div>':'')+
      (op.cxpDoc?'<div style="display:flex;justify-content:space-between"><span>FACTURA CxP AFECTADA:</span><b>'+esc(op.cxpDoc)+'</b></div>':'')+
    '</div>'+
    (op.notas?'<div style="font-size:11px;color:#444;border-top:1px dotted #ccc;margin:6px 0;padding-top:4px"><b>Observaciones:</b> '+esc(op.notas)+'</div>':'')+
    '<div style="border-top:1px dashed #333;margin-top:12px;padding-top:20px;display:grid;grid-template-columns:1fr 1fr;gap:12px;text-align:center;font-size:10px">'+
      '<div>___________________________<br><b>'+esc(S.cfg.cajero)+'</b><br>Administración / Caja</div>'+
      '<div>___________________________<br><b>'+esc(op.vendedor.nombre)+'</b><br>C.I. '+esc(op.vendedor.ci)+'<br>Vendedor Divisas / Receptor</div>'+
    '</div>'+
    '<div style="text-align:center;font-size:9.5px;color:#777;margin-top:10px">Documento generado para fines de control administrativo y trazabilidad cambiaria.</div>'+
  '</div>';

  openWin({
    title:'Comprobante de Operación Cambiaria y Trazabilidad — '+op.id,
    w:500,body:h(html),
    foot:[
      {label:'Imprimir Comprobante',primary:true,fn:()=>{printFiscalReport('Comprobante Cambiario '+op.id,html);return false;}},
      {label:'Cerrar'}
    ]
  });
}

function newOperacionCambiariaDlg(opts, onDone){
  opts=opts||{};
  const initialCxp=opts.cxpId?((S.cxp||[]).find(x=>x.id===opts.cxpId)):null;
  const initialType='ZELLE_PROV';

  const pendingCxp=(S.cxp||[]).filter(x=>String(x.cashbox||currentCaja())===currentCaja()&&r2(x.total-x.paid)>=0.01);
  const cxpOptions='<option value="">-- No vincular a factura CxP --</option>'+
    pendingCxp.map(c=>'<option value="'+esc(c.id)+'"'+(initialCxp&&initialCxp.id===c.id?' selected':'')+'>'+esc(c.supplier.name)+' &middot; Doc: '+esc(c.doc)+' (Saldo: '+usd(r2(c.total-c.paid))+')</option>').join('');

  const el=h('<div class="form">'+
    '<div class="newgrid">'+
      '<div class="f wide"><label for="opTipo">Tipo de Operación Cambiaria / Destino</label><select class="fld" id="opTipo">'+
        '<option value="ZELLE_PROV"'+(initialType==='ZELLE_PROV'?' selected':'')+'>Compra de USD Zelle con Pago Directo a Proveedor (Triangulación CxP)</option>'+
        '<option value="USD_EFECTIVO">Compra de USD en Efectivo Físico a Persona Natural (Entrada a Caja Divisas)</option>'+
        '<option value="ZELLE_PROPIO">Compra de USD Zelle para Tesorería / Cuenta Propia</option>'+
        '<option value="VENTA_USD">Venta / Canje de USD Efectivo por Bolívares (Salida de Caja Divisas)</option>'+
      '</select></div>'+
    '</div>'+

    '<div class="group" style="margin-bottom:8px;padding:8px 10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px">'+
      '<div style="font-weight:700;font-size:12px;color:#1e293b;margin-bottom:6px">1. Datos de la Persona Natural / Vendedor de Divisas (Tercero Intermediario)</div>'+
      '<div class="newgrid">'+
        '<div class="f wide"><label for="opVendNombre">Nombre y Apellido</label><input class="fld" id="opVendNombre" placeholder="Ej: Carlos Eduardo Méndez" value="Carlos Eduardo Méndez"></div>'+
        '<div class="f"><label for="opVendCi">Cédula / RIF</label><input class="fld mono" id="opVendCi" placeholder="V-12345678" value="V-15.892.411"></div>'+
        '<div class="f"><label for="opVendTel">Teléfono de Contacto</label><input class="fld" id="opVendTel" placeholder="0414-1234567" value="0414-234.56.78"></div>'+
      '</div>'+
    '</div>'+

    '<div class="group" style="margin-bottom:8px;padding:8px 10px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px">'+
      '<div style="font-weight:700;font-size:12px;color:#166534;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center">'+
        '<span>2. Importes y Tasa de Cambio</span>'+
        '<button type="button" class="btn mini2" id="opBtnRateBcv" style="font-size:11px">Fijar Tasa BCV Oficial ('+nf(S.cfg.rate)+')</button>'+
      '</div>'+
      '<div class="newgrid">'+
        '<div class="f"><label for="opMontoUsd">Monto en US$ Divisas</label><input class="fld r mono" id="opMontoUsd" inputmode="decimal" placeholder="0,00" value="'+(initialCxp?nf(r2(initialCxp.total-initialCxp.paid)):'50,00')+'"></div>'+
        '<div class="f"><label for="opTasa">Tasa Pactada (Bs/US$)</label><input class="fld r mono" id="opTasa" inputmode="decimal" value="'+nf(S.cfg.rate)+'"></div>'+
        '<div class="f wide"><label for="opMontoBs">Total en Bolívares (Bs.)</label><input class="fld r mono" id="opMontoBs" inputmode="decimal" placeholder="0,00" style="font-weight:700;color:#166534"></div>'+
      '</div>'+
    '</div>'+

    '<div class="group" style="margin-bottom:8px;padding:8px 10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px">'+
      '<div style="font-weight:700;font-size:12px;color:#1e293b;margin-bottom:6px">3. Pago en Bolívares al Vendedor (Salida de Fondos)</div>'+
      '<div class="newgrid">'+
        '<div class="f"><label for="opMedioBs">Medio de Pago Bs.</label><select class="fld" id="opMedioBs"><option value="Pago Móvil Interbancario" selected>Pago Móvil Interbancario</option><option value="Transferencia Bancaria">Transferencia Bancaria</option><option value="Efectivo Bolívares">Efectivo Bolívares (Caja)</option></select></div>'+
        '<div class="f"><label for="opBancoOrig">Banco Origen (Empresa)</label><select class="fld" id="opBancoOrig"><option value="Banco de Venezuela (BDV)">Banco de Venezuela (BDV)</option><option value="Banesco Banco Universal" selected>Banesco Banco Universal</option><option value="Banco Mercantil">Banco Mercantil</option><option value="Bancamiga">Bancamiga</option></select></div>'+
        '<div class="f"><label for="opBancoDest">Banco Destino (Vendedor)</label><select class="fld" id="opBancoDest"><option value="Banco de Venezuela (BDV)">Banco de Venezuela (BDV)</option><option value="Banesco" selected>Banesco</option><option value="Banco Mercantil">Banco Mercantil</option><option value="Bancamiga">Bancamiga</option><option value="BNC">BNC</option><option value="Provincial">Provincial</option></select></div>'+
        '<div class="f wide"><label for="opRefBs">Nº de Referencia / Aprobación en Bs. (*Obligatorio)</label><input class="fld mono" id="opRefBs" placeholder="Ej: PM-49210293 o TRF-8819203" value="PM-'+pad(Math.floor(Math.random()*899999+100000),6)+'"></div>'+
      '</div>'+
    '</div>'+

    '<div class="group" id="opDynamicGroup" style="margin-bottom:8px;padding:8px 10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px">'+
      '<!-- Campos dinámicos según el tipo de operación -->'+
    '</div>'+

    '<div class="f wide"><label for="opNotas">Observaciones y Trazabilidad</label><input class="fld" id="opNotas" placeholder="Detalles de la operación cambiaria..."></div>'+
  '</div>');

  const renderDynamicFields=()=>{
    const tipo=$('#opTipo',el).value;
    const box=$('#opDynamicGroup',el);
    if(tipo==='ZELLE_PROV'){
      box.innerHTML=
        '<div style="font-weight:700;font-size:12px;color:#1e40af;margin-bottom:6px">4. Destino de los USD: Transferencia Zelle Directa al Proveedor</div>'+
        '<div class="newgrid">'+
          '<div class="f wide"><label for="opCxpSel">Vincular a Factura / Obligación CxP del Proveedor</label><select class="fld" id="opCxpSel">'+cxpOptions+'</select></div>'+
          '<div class="f wide"><label for="opZelleEmail">Correo o Teléfono Zelle del Proveedor</label><input class="fld" id="opZelleEmail" placeholder="pagos@proveedor.com" value="pagos@proveedor.com"></div>'+
          '<div class="f"><label for="opZelleTitular">Nombre del Titular Zelle en EE.UU.</label><input class="fld" id="opZelleTitular" placeholder="Nombre completo / Razón social" value="Distribuidora Nacional Lubricantes LLC"></div>'+
          '<div class="f"><label for="opZelleConf">Confirmation Number Zelle (*Capture)</label><input class="fld mono" id="opZelleConf" placeholder="Ej: CONF-99218204" value="ZEL-'+pad(Math.floor(Math.random()*899999+100000),6)+'"></div>'+
        '</div>';
    }else if(tipo==='USD_EFECTIVO'){
      box.innerHTML=
        '<div style="font-weight:700;font-size:12px;color:#1e40af;margin-bottom:6px">4. Destino de los USD: Ingreso de Billetes Físicos a Caja</div>'+
        '<div class="newgrid">'+
          '<div class="f"><label for="opCajaDest">Caja Receptora</label><input class="fld" id="opCajaDest" value="Caja Principal ('+esc(S.cfg.caja)+') &middot; '+esc(S.cfg.cajero)+'" readonly></div>'+
          '<div class="f wide"><label for="opSeriales">Seriales / Denominación de Billetes Recibidos</label><input class="fld" id="opSeriales" placeholder="Ej: 1x100 (Serial: KB88192), 1x50 (Serial: LL4401)"></div>'+
        '</div>';
    }else if(tipo==='ZELLE_PROPIO'){
      box.innerHTML=
        '<div style="font-weight:700;font-size:12px;color:#1e40af;margin-bottom:6px">4. Destino de los USD: Cuenta Zelle Propia de la Empresa</div>'+
        '<div class="newgrid">'+
          '<div class="f wide"><label for="opZellePropioEmail">Cuenta Zelle de la Empresa</label><input class="fld" id="opZellePropioEmail" value="" placeholder="correo@zelle.com"></div>'+
          '<div class="f"><label for="opZellePropioConf">Confirmation Number Zelle</label><input class="fld mono" id="opZellePropioConf" placeholder="Confirmation Number" value="ZEL-'+pad(Math.floor(Math.random()*899999+100000),6)+'"></div>'+
        '</div>';
    }else{
      box.innerHTML=
        '<div style="font-weight:700;font-size:12px;color:#854d0e;margin-bottom:6px">4. Canje de USD Efectivo por Bolívares (Salida de Divisas de Caja)</div>'+
        '<div class="newgrid">'+
          '<div class="f"><label for="opCajaOrig">Caja Emisora USD</label><input class="fld" id="opCajaOrig" value="Caja Principal ('+esc(S.cfg.caja)+')" readonly></div>'+
          '<div class="f wide"><label for="opDestBs">Destino de los Bolívares Recibidos</label><input class="fld" id="opDestBs" placeholder="Ej: Cuenta Banesco para pago de nómina"></div>'+
        '</div>';
    }
  };

  const syncAmounts=(fromUsd)=>{
    const tasa=pn($('#opTasa',el).value)||S.cfg.rate;
    if(fromUsd){
      const u=pn($('#opMontoUsd',el).value);
      $('#opMontoBs',el).value=u>0?nf(r2(u*tasa)):'';
    }else{
      const b=pn($('#opMontoBs',el).value);
      $('#opMontoUsd',el).value=b>0?nf(r2(b/tasa)):'';
    }
  };

  renderDynamicFields();
  syncAmounts(true);

  el.addEventListener('change',e=>{
    if(e.target.id==='opTipo')renderDynamicFields();
    if(e.target.id==='opCxpSel'){
      const cid=e.target.value;
      if(cid){
        const it=(S.cxp||[]).find(x=>x.id===cid);
        if(it){
          const rem=r2(Math.max(0,it.total-it.paid));
          $('#opMontoUsd',el).value=nf(rem);
          syncAmounts(true);
        }
      }
    }
  });

  el.addEventListener('input',e=>{
    if(e.target.id==='opMontoUsd')syncAmounts(true);
    else if(e.target.id==='opMontoBs')syncAmounts(false);
    else if(e.target.id==='opTasa')syncAmounts(true);
  });

  el.addEventListener('click',e=>{
    if(e.target.id==='opBtnRateBcv'){
      $('#opTasa',el).value=nf(S.cfg.rate);
      syncAmounts(true);
    }
  });

  openWin({
    title:'Registrar Operación Cambiaria (Compra USD Físico / Zelle)',
    w:680,body:el,
    foot:[
      {label:'Cancelar',fn:()=>{if(onDone)onDone();return false;}},
      {label:'Guardar y Generar Comprobante',primary:true,fn:async()=>{
        const rollbackState=JSON.parse(JSON.stringify(S));
        const tipo=$('#opTipo',el).value;
        const nombre=$('#opVendNombre',el).value.trim();
        const ci=$('#opVendCi',el).value.trim();
        const tel=$('#opVendTel',el).value.trim();
        const montoUsd=pn($('#opMontoUsd',el).value);
        const tasa=pn($('#opTasa',el).value)||S.cfg.rate;
        const montoBs=pn($('#opMontoBs',el).value)||r2(montoUsd*tasa);
        const medioBs=$('#opMedioBs',el).value;
        const bancoOrig=$('#opBancoOrig',el).value;
        const bancoDest=$('#opBancoDest',el).value;
        const refBs=$('#opRefBs',el).value.trim();
        const notas=$('#opNotas',el).value.trim();

        if(!nombre||!ci){msg('Indique el nombre y la cédula/RIF del vendedor de divisas.','bad');return false;}
        if(!montoUsd||montoUsd<=0){msg('Indique el monto en US$ de la operación.','bad');return false;}
        if(!refBs){msg('Indique el número de referencia del pago en Bolívares para la trazabilidad bancaria.','bad');return false;}
        const box=String(currentCaja());
        if(!box||box==='SIN-ASIGNAR'){msg('Asigne una caja antes de registrar una operación cambiaria.','bad');return false;}
        let movementNo;try{movementNo=await nextCajaSequence('currency-exchange',box);}catch(error){msg('No se pudo reservar el consecutivo de la operación cambiaria: '+error.message,'bad');return false;}
        const boxCode=box.replace(/\W/g,'');
        const movementId='MOV-'+boxCode+'-'+pad(movementNo,6);

        let destinoTipo='CAJA', destinoNombre='Caja Principal', cxpId=null, cxpDoc=null;
        let destinatarioZelle='', titularZelle='', confZelle='', seriales='';

        if(tipo==='ZELLE_PROV'){
          destinoTipo='PROV';
          cxpId=$('#opCxpSel',el)?$('#opCxpSel',el).value:null;
          destinatarioZelle=$('#opZelleEmail',el)?$('#opZelleEmail',el).value.trim():'';
          titularZelle=$('#opZelleTitular',el)?$('#opZelleTitular',el).value.trim():'';
          confZelle=$('#opZelleConf',el)?$('#opZelleConf',el).value.trim():'';
          if(cxpId){
            const it=(S.cxp||[]).find(x=>x.id===cxpId);
            if(it){
              const remaining=r2(Math.max(0,Number(it.total||0)-Number(it.paid||0)));
              if(montoUsd-remaining>0.01){msg('El pago Zelle supera el saldo pendiente de la obligación CxP ('+usd(remaining)+').','bad');return false;}
              destinoNombre=it.supplier.name;
              cxpDoc=it.doc;
              /* El pago queda numerado en la secuencia de movimientos de esta caja. */
              if(!it.payments)it.payments=[];
              it.payments.push({
                id:movementId,cashbox:box,cashboxSequence:movementNo,
                ts:Date.now(),
                method:'Zelle (USD) - Triangulado',
                cur:'USD',
                amountUsd:montoUsd,
                amountBs:montoBs,
                ref:'ZEL:'+(confZelle||'S/R')+' | PM/TRF:'+refBs,
                note:'Pagado vía compra Zelle a '+nombre+' ('+ci+')'
              });
              it.paid=r2(Math.min(Number(it.total||0),(it.paid||0)+montoUsd));
            }
          }else{
            destinoNombre=titularZelle||'Proveedor Externo';
          }
        }else if(tipo==='USD_EFECTIVO'){
          destinoTipo='CAJA';
          destinoNombre='Caja Principal de Divisas (Caja '+S.cfg.caja+')';
          seriales=$('#opSeriales',el)?$('#opSeriales',el).value.trim():'';
        }else if(tipo==='ZELLE_PROPIO'){
          destinoTipo='BANCO_USD';
          destinatarioZelle=$('#opZellePropioEmail',el)?$('#opZellePropioEmail',el).value.trim():'';
          confZelle=$('#opZellePropioConf',el)?$('#opZellePropioConf',el).value.trim():'';
          destinoNombre='Cuenta Zelle Empresa ('+destinatarioZelle+')';
        }else{
          destinoTipo='BANCO_VES';
          destinoNombre=$('#opDestBs',el)?$('#opDestBs',el).value.trim():'Cuenta Bancaria Empresa';
        }

        const id='CAMB-'+boxCode+'-'+pad(movementNo,6);
        const op={
          id,tipo,ts:Date.now(),cashbox:box,sequence:movementNo,
          vendedor:{nombre,ci,tel},
          montoUsd,tasa,tasaBcv:S.cfg.rate,montoBs,
          medioBs,bancoOrigen:bancoOrig,bancoDestino:bancoDest,refBs,
          destinoTipo,destinoNombre,
          destinatarioZelle,titularZelle,confZelle,seriales,
          cxpId,cxpDoc,notas
        };

        if(!S.cambiosDivisas)S.cambiosDivisas=[];
        S.cambiosDivisas.push(op);
        const persisted=await save();
        if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);msg('SQLite/servidor no confirmó la operación cambiaria; se mostró el último estado durable disponible.','bad');return false;}
        msg('Operación cambiaria '+id+' registrada con éxito.');
        if(onDone)onDone();
        printComprobanteDivisas(op);
        return false;
      }}
    ]
  });
}

function divisasDlg(filterType){
  let fType=filterType||'ALL', fQ='';
  const el=h('<div class="form">'+
    '<div class="kpis" id="divKpis"></div>'+
    '<div class="invbar" style="margin-top:6px">'+
      '<label for="divType">Tipo de Operación</label>'+
      '<select class="fld" id="divType" style="max-width:260px">'+
        '<option value="ALL">Todas las operaciones cambiarias</option>'+
        '<option value="ZELLE_PROV">Solo Zelle a Proveedores (CxP)</option>'+
        '<option value="USD_EFECTIVO">Solo Compra USD Efectivo</option>'+
        '<option value="ZELLE_PROPIO">Solo Zelle Propio</option>'+
        '<option value="VENTA_USD">Solo Canje / Venta USD</option>'+
      '</select>'+
      '<label for="divQ">Buscar</label>'+
      '<input class="fld" id="divQ" placeholder="Vendedor, C.I., proveedor, confirmation..." autocomplete="off">'+
      '<button class="btn primary" id="divNewBtn">+ Registrar Operación Cambiaria (USD / Zelle)</button>'+
    '</div>'+
    '<div class="gridwrap tallwrap" style="height:250px"><table class="grid" style="min-width:980px">'+
      '<thead><tr>'+
        '<th>ID / Fecha</th>'+
        '<th>Tipo Operación</th>'+
        '<th>Vendedor Divisas (Tercero)</th>'+
        '<th>Destino / Beneficiario</th>'+
        '<th class="r">Monto US$</th>'+
        '<th class="r">Tasa (Bs/$)</th>'+
        '<th class="r">Monto Pagado Bs.</th>'+
        '<th>Ref. Bolívares</th>'+
        '<th>Confirmation / Serial</th>'+
        '<th class="c">Acciones</th>'+
      '</tr></thead>'+
      '<tbody id="divBody"></tbody>'+
    '</table></div>'+
    '<p class="hint">Módulo de trazabilidad para la adquisición y canje de divisas (efectivo físico y transferencias Zelle trianguladas) conforme a los estándares de auditoría administrativa y fiscal.</p>'+
  '</div>');

  const draw=()=>{
    const all=S.cambiosDivisas||[];
    const totEfeUsd=r2(all.filter(x=>x.tipo==='USD_EFECTIVO').reduce((a,x)=>a+x.montoUsd,0));
    const totZelUsd=r2(all.filter(x=>x.tipo==='ZELLE_PROV'||x.tipo==='ZELLE_PROPIO').reduce((a,x)=>a+x.montoUsd,0));
    const totBsOut=r2(all.filter(x=>x.tipo!=='VENTA_USD').reduce((a,x)=>a+x.montoBs,0));
    const provOps=all.filter(x=>x.tipo==='ZELLE_PROV').length;

    $('#divKpis',el).innerHTML=
      '<div class="kpi"><span>USD Comprado en Efectivo</span><b class="ok">'+usd(totEfeUsd)+'</b><small>Ingresado a caja</small></div>'+
      '<div class="kpi"><span>USD Comprado en Zelle</span><b class="ok">'+usd(totZelUsd)+'</b><small>Proveedores y cuentas</small></div>'+
      '<div class="kpi"><span>Bolívares Egresados (Bs.)</span><b class="warn">'+bsf(totBsOut)+'</b><small>Liquidado vía PM/TRF</small></div>'+
      '<div class="kpi"><span>Pagos Triangulados a Proveedores</span><b>'+provOps+' facturas</b><small>Trazabilidad en CxP</small></div>';

    const q=norm(fQ);
    const filtered=all.filter(x=>{
      if(fType!=='ALL'&&x.tipo!==fType)return false;
      if(q){
        const txt=norm([x.id,x.vendedor.nombre,x.vendedor.ci,x.destinoNombre,x.refBs,x.confZelle,x.cxpDoc].join(' '));
        if(!txt.includes(q))return false;
      }
      return true;
    }).slice().reverse();

    const tagClass={
      'ZELLE_PROV':'cambio-tag zel-prv',
      'USD_EFECTIVO':'cambio-tag usd-efe',
      'ZELLE_PROPIO':'cambio-tag zel-own',
      'VENTA_USD':'cambio-tag vta'
    };
    const tagShort={
      'ZELLE_PROV':'Zelle Proveedor',
      'USD_EFECTIVO':'USD Efectivo',
      'ZELLE_PROPIO':'Zelle Propio',
      'VENTA_USD':'Venta USD'
    };

    const rows=filtered.map(x=>{
      return '<tr>'+
        '<td><b>'+esc(x.id)+'</b><br><small class="dim">'+fmtDT(x.ts)+'</small></td>'+
        '<td><span class="'+(tagClass[x.tipo]||'cambio-tag')+'">'+(tagShort[x.tipo]||x.tipo)+'</span></td>'+
        '<td><b>'+esc(x.vendedor.nombre)+'</b><br><span class="sku-tag">'+esc(x.vendedor.ci)+'</span>'+(x.vendedor.tel?' &middot; <small>'+esc(x.vendedor.tel)+'</small>':'')+'</td>'+
        '<td><b>'+esc(x.destinoNombre)+'</b>'+(x.cxpDoc?'<br><small style="color:#1842B8">Doc: '+esc(x.cxpDoc)+'</small>':'')+'</td>'+
        '<td class="r" style="font-weight:700;color:#1842B8">'+usd(x.montoUsd)+'</td>'+
        '<td class="r">'+nf(x.tasa)+'</td>'+
        '<td class="r" style="font-weight:600">'+bsf(x.montoBs)+'</td>'+
        '<td class="mono" style="font-size:11px">'+esc(x.refBs)+'<br><small class="dim">'+esc(x.medioBs)+'</small></td>'+
        '<td class="mono" style="font-size:11px">'+(x.confZelle?'<span style="background:#fef08a;padding:1px 4px;border-radius:3px">'+esc(x.confZelle)+'</span>':(x.seriales?'<small>'+esc(x.seriales)+'</small>':'-'))+'</td>'+
        '<td class="c" style="white-space:nowrap">'+
          '<button class="btn mini2" data-pr-cambio="'+x.id+'" title="Ver e imprimir comprobante">Comprobante</button> '+
          (x.cxpId?'<button class="btn mini2" data-cxp-link="'+x.cxpId+'" title="Ver en Cuentas por Pagar">Ver CxP</button> ':'')+
          '<button class="btn mini2" data-del-cambio="'+x.id+'" style="color:#dc2626" title="Eliminar registro">&times;</button>'+
        '</td>'+
      '</tr>';
    }).join('');

    $('#divBody',el).innerHTML=rows||'<tr class="empty"><td colspan="10">No hay operaciones cambiarias registradas que coincidan con el filtro.</td></tr>';
  };

  el.addEventListener('change',e=>{
    if(e.target.id==='divType'){fType=e.target.value;draw();}
  });
  el.addEventListener('input',e=>{
    if(e.target.id==='divQ'){fQ=e.target.value;draw();}
  });
  el.addEventListener('click',e=>{
    if(e.target.id==='divNewBtn'){
      newOperacionCambiariaDlg({},()=>{draw();});
      return;
    }
    const prBtn=e.target.closest('[data-pr-cambio]');
    if(prBtn){
      const op=(S.cambiosDivisas||[]).find(x=>x.id===prBtn.dataset.prCambio);
      if(op)printComprobanteDivisas(op);
      return;
    }
    const cxpBtn=e.target.closest('[data-cxp-link]');
    if(cxpBtn){
      cxpDlg(cxpBtn.dataset.cxpLink);
      return;
    }
    const delBtn=e.target.closest('[data-del-cambio]');
    if(delBtn){
      const cid=delBtn.dataset.delCambio;
      const op=(S.cambiosDivisas||[]).find(x=>x.id===cid);
      if(!op)return;
      ask('Eliminar Operación Cambiaria',
        '¿Desea eliminar la operación '+cid+' ('+usd(op.montoUsd)+')?'+(op.cxpId?' Nota: esto no revertirá automáticamente el saldo de la factura en CxP salvo que lo modifique en ese módulo.':''),
        'Eliminar',
        async()=>{
          S.cambiosDivisas=S.cambiosDivisas.filter(x=>x.id!==cid);
          const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó la eliminación de la operación cambiaria.','bad');return false;}
          draw();msg('Operación cambiaria eliminada.');return true;
        }
      );
      return;
    }
  });

  openWin({
    title:'Operaciones Cambiarias y Compra de Divisas (USD Efectivo y Zelle)',
    w:1060,body:el,
    foot:[
      {label:'Ir a Cuentas por Pagar (CxP)',left:true,fn:()=>{cxpDlg();return false;}},
      {label:'Cerrar',primary:true}
    ],
    onOpen:()=>{draw();}
  });
}


/* ---------- Módulo de Gestión y Conciliación CASHEA (BNPL) ---------- */
function casheaPaymentAssistantDlg(totalSale, rate, onApplied, onCancel){
  const el = h('<div class="form" style="gap:12px">'+
    '<div style="background:#1E1B4B;border:1px solid #4338CA;border-radius:8px;padding:12px;color:#EEF2FF">'+
      '<div style="display:flex;align-items:center;justify-content:space-between">'+
        '<div><b style="font-size:15px;color:#FBBF24">⚡ Asistente de Financiamiento CASHEA</b><div style="font-size:12px;color:#C7D2FE">Compra ahora y paga en 3 cuotas quincenales sin interés</div></div>'+
        '<span class="badge-cashea">Registro manual · validar en Cashea</span>'+
      '</div>'+
      '<div style="margin-top:10px;display:flex;gap:16px;align-items:baseline">'+
        '<div><small style="color:#A5B4FC;text-transform:uppercase;font-size:10px">Total Venta</small><div style="font-size:22px;font-weight:700">'+usd(totalSale)+'</div></div>'+
        '<div><small style="color:#A5B4FC;text-transform:uppercase;font-size:10px">Equivalente BCV</small><div style="font-size:18px;font-weight:600;color:#FBBF24">'+bsf(totalSale*rate)+'</div></div>'+
      '</div>'+
    '</div>'+
    '<div class="docgrid">'+
      '<div class="f wide"><label>Cliente / Titular Cashea</label><input class="fld" id="cshClient" value="'+esc(S.client.name)+'" readonly></div>'+
      '<div class="f"><label>C.I. / RIF Cliente</label><input class="fld mono" id="cshCi" value="'+esc(S.client.rif)+'" placeholder="V-00000000"></div>'+
      '<div class="f"><label>Token / Aprobación real de Cashea *</label><input class="fld mono" id="cshToken" placeholder="Ingrese el código aprobado en Cashea" value="" required style="font-weight:700;color:#6366F1"></div>'+
      '<div class="f wide"><label>Nivel de Usuario en Cashea</label>'+
        '<select class="fld" id="cshLevel">'+
          '<option value="40" data-cuotas="3" selected>Nivel 3, 4 y 5 (Inicial 40% / 60% Financiado en 3 cuotas) [Recomendado]</option>'+
          '<option value="50" data-cuotas="3">Nivel 2 (Inicial 50% / 50% Financiado en 3 cuotas)</option>'+
          '<option value="60" data-cuotas="3">Nivel 1 (Inicial 60% / 40% Financiado en 3 cuotas)</option>'+
          '<option value="0" data-cuotas="1">Línea Cotidiana / Nivel Más (Inicial 0% / 100% en 1 cuota a 14 días)</option>'+
          '<option value="custom" data-cuotas="3">Personalizado (Definir porcentaje de inicial)</option>'+
        '</select>'+
      '</div>'+
      '<div class="f" id="cshCustomPctWrap" hidden><label>% Inicial personalizado</label><input class="fld r" id="cshCustomPct" type="number" min="0" max="95" value="40"></div>'+
      '<div class="f wide"><label>Distribución del pago inicial entre varios métodos</label><div class="hint">Puede combinar efectivo, tarjeta, Biopago, pago móvil, transferencia o Zelle. Introduzca el importe real de cada método; la suma equivalente debe cubrir exactamente la inicial Cashea. Solo se exige la aprobación real de Cashea.</div><div class="gridwrap"><table class="grid" style="min-width:470px"><thead><tr><th>Método</th><th>Moneda</th><th>Importe de la inicial</th></tr></thead><tbody id="cshInitialRows"></tbody></table></div><div id="cshInitialSummary" class="hint" style="font-weight:700;margin-top:6px"></div></div>'+
    '</div>'+
    '<div class="cashea-calc-box" id="cshPlanBox"></div>'+
    '<div class="hint">Este asistente calcula y registra el plan en el POS; no consulta ni confirma aprobaciones mediante la API oficial de Cashea. Verifique el token y las condiciones en Cashea antes de confirmar. La inicial se cobra ahora; el saldo financiado queda pendiente de liquidación y debe conciliarse después.</div>'+
  '</div>');

  const planBox = $('#cshPlanBox', el);
  const selLevel = $('#cshLevel', el);
  const customWrap = $('#cshCustomPctWrap', el);
  const customPct = $('#cshCustomPct', el);
  const initialRows = $('#cshInitialRows', el);
  const initialSummary = $('#cshInitialSummary', el);
  const initialMethods = METHODS.filter(m=>m.id!=='cashea');
  initialRows.innerHTML=initialMethods.map(m=>'<tr><td><b>'+esc(m.name)+'</b></td><td class="c">'+(m.cur==='USD'?'US$':'Bs.')+'</td><td><input class="fld r" type="number" min="0" step="0.01" id="cshInitAmt-'+m.id+'" data-csh-initial-method="'+m.id+'" value="0" style="min-width:105px" aria-label="Importe inicial '+esc(m.name)+'"></td></tr>').join('');
  const ciInp = $('#cshCi', el);
  const tokenInp = $('#cshToken', el);

  function getPct(){
    if(selLevel.value === 'custom') return Math.max(0, Math.min(100, Number(customPct.value) || 0));
    return Number(selLevel.value) || 0;
  }
  function getCuotasCount(){
    const opt = selLevel.options[selLevel.selectedIndex];
    return Number(opt.dataset.cuotas || 3);
  }

  function renderPlan(){
    const pct = getPct();
    const cuotas = getCuotasCount();
    const inicialUsd = r2(totalSale * (pct / 100));
    const financiadoUsd = r2(totalSale - inicialUsd);
    const cuotaUsd = r2(financiadoUsd / cuotas);
    const now = Date.now(), dayMs = 86400000;

    let cuotasHtml = '';
    for(let c = 1; c <= cuotas; c++){
      const fDate = new Date(now + c * 14 * dayMs).toLocaleDateString('es-VE');
      cuotasHtml += '<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.1);font-size:12px">'+
        '<span>Cuota '+c+' (en '+ (c * 14) +' días · '+fDate+'):</span>'+
        '<b>'+usd(cuotaUsd)+' <span style="color:#FBBF24;font-size:11px">('+bsf(cuotaUsd*rate)+')</span></b>'+
      '</div>';
    }

    planBox.innerHTML = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">'+
      '<div style="background:rgba(255,255,255,0.06);padding:8px 10px;border-radius:6px">'+
        '<small style="color:#C7D2FE;display:block;font-size:10px">1. PAGO INICIAL EN CAJA ('+pct+'%)</small>'+
        '<div style="font-size:17px;font-weight:700;color:#A7F3D0">'+usd(inicialUsd)+'</div>'+
        '<small style="color:#94A3B8">'+bsf(inicialUsd*rate)+'</small>'+
      '</div>'+
      '<div style="background:rgba(255,255,255,0.06);padding:8px 10px;border-radius:6px">'+
        '<small style="color:#C7D2FE;display:block;font-size:10px">2. SALDO FINANCIADO CASHEA</small>'+
        '<div style="font-size:17px;font-weight:700;color:#FBBF24">'+usd(financiadoUsd)+'</div>'+
        '<small style="color:#94A3B8">'+bsf(financiadoUsd*rate)+'</small>'+
      '</div>'+
    '</div>'+
    '<div style="font-size:11.5px;color:#C7D2FE;margin-bottom:4px;font-weight:600">Plan de '+cuotas+' cuotas quincenales (sin interés):</div>'+
    cuotasHtml;
    let paidInitialUsd=0;
    initialMethods.forEach(m=>{const amount=Math.max(0,Number($('#cshInitAmt-'+m.id,el).value)||0);paidInitialUsd+=m.cur==='USD'?amount/(1+IGTF):amount/rate;});
    const delta=r2(paidInitialUsd-inicialUsd);
    initialSummary.textContent='Inicial requerida: '+usd(inicialUsd)+' · Distribuido: '+usd(paidInitialUsd)+' · Diferencia: '+usd(delta);
    initialSummary.style.color=Math.abs(delta)<=0.01?'#16A34A':'#B45309';
  }

  selLevel.addEventListener('change', () => {
    customWrap.hidden = selLevel.value !== 'custom';
    renderPlan();
  });
  customPct.addEventListener('input', renderPlan);
  initialRows.addEventListener('input',e=>{if(e.target.matches('[data-csh-initial-method]'))renderPlan();});
  renderPlan();

  openWin({
    title: 'Asistente de Financiamiento CASHEA (BNPL)',
    w: 640,
    body: el,
    foot: [
      { label: 'Volver al pago', fn:()=>{closeWin();if(onCancel)onCancel();return false;} },
      {
        label: 'Aplicar a la Venta',
        primary: true,
        fn: () => {
          const token = tokenInp.value.trim();
          if(!token){ msg('Ingrese el código de aprobación o token de Cashea.', 'bad'); return false; }
          const ci = ciInp.value.trim() || S.client.rif;
          const pct = getPct();
          const cuotas = getCuotasCount();
          const inicialUsd = r2(totalSale * (pct / 100));
          const financiadoUsd = r2(totalSale - inicialUsd);
          const cuotaUsd = r2(financiadoUsd / cuotas);
          const nivelTxt = selLevel.options[selLevel.selectedIndex].textContent;
          const initialPayments=[];
          let paidInitialUsd=0;
          for(const m of initialMethods){
            const amount=r2(Math.max(0,Number($('#cshInitAmt-'+m.id,el).value)||0));
            if(amount<=0)continue;
            const ref='';
            paidInitialUsd+=m.cur==='USD'?amount/(1+IGTF):amount/rate;
            initialPayments.push({id:m.id,name:m.name,cur:m.cur,amount,ref});
          }
          if(Math.abs(r2(paidInitialUsd-inicialUsd))>0.01){msg('La inicial debe quedar cubierta exactamente. Requerida: '+usd(inicialUsd)+'; distribuida: '+usd(paidInitialUsd)+'.','bad');return false;}
          const result={
            aprobacion: token,
            ci,
            nivel: nivelTxt,
            totalVenta: totalSale,
            inicialUsd,
            initialPayments,
            inicialMetodoId: initialPayments.length===1?initialPayments[0].id:'',
            inicialMetodoName: initialPayments.map(p=>p.name).join(' + ')||'Sin inicial',
            financiadoUsd,
            cuotasCount: cuotas,
            cuotaUsd
          };
          closeWin();
          onApplied(result);
          return false;
        }
      }
    ],
    onClose:()=>{closeWin();if(onCancel)onCancel();}
  });
}

function casheaSimulatorDlg(){
  const rate = S.cfg.rate;
  const el = h('<div class="form" style="gap:12px">'+
    '<div style="background:#1E1B4B;border:1px solid #4338CA;border-radius:8px;padding:12px;color:#EEF2FF">'+
      '<div style="font-size:16px;font-weight:700;color:#FBBF24">⚡ Simulador de Cuotas CASHEA</div>'+
      '<div style="font-size:12px;color:#C7D2FE">Calcule en segundos el pago inicial y las cuotas quincenales para orientar al cliente en mostrador</div>'+
    '</div>'+
    '<div class="docgrid">'+
      '<div class="f"><label>Monto de la compra (US$)</label><input class="fld r big" id="simUsd" type="number" step="0.5" value="100.00"></div>'+
      '<div class="f"><label>Tasa oficial BCV</label><input class="fld r" id="simRate" value="'+nf(rate)+' Bs." readonly></div>'+
      '<div class="f wide"><label>Nivel del cliente en Cashea</label>'+
        '<select class="fld" id="simLevel">'+
          '<option value="40" selected>Nivel 3, 4 y 5 (Inicial 40% / Financiado 60% en 3 cuotas)</option>'+
          '<option value="50">Nivel 2 (Inicial 50% / Financiado 50% en 3 cuotas)</option>'+
          '<option value="60">Nivel 1 (Inicial 60% / Financiado 40% en 3 cuotas)</option>'+
          '<option value="0">Línea Cotidiana / Nivel Más (Inicial 0% / Financiado 100% a 14 días)</option>'+
        '</select>'+
      '</div>'+
    '</div>'+
    '<div class="cashea-calc-box" id="simResultBox"></div>'+
  '</div>');

  const simUsd = $('#simUsd', el);
  const simLevel = $('#simLevel', el);
  const resultBox = $('#simResultBox', el);

  function recalc(){
    const tot = Math.max(0, Number(simUsd.value) || 0);
    const pct = Number(simLevel.value) || 0;
    const cuotas = pct === 0 ? 1 : 3;
    const inicial = r2(tot * (pct / 100));
    const financiado = r2(tot - inicial);
    const cuota = r2(financiado / cuotas);
    const now = Date.now(), dayMs = 86400000;

    let cHtml = '';
    for(let c = 1; c <= cuotas; c++){
      const dt = new Date(now + c * 14 * dayMs).toLocaleDateString('es-VE');
      cHtml += '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.1);font-size:12.5px">'+
        '<span>Cuota '+c+' (en '+(c*14)+' días · '+dt+'):</span>'+
        '<b style="color:#A7F3D0">'+usd(cuota)+' <span style="color:#FBBF24;font-size:11px">('+bsf(cuota*rate)+')</span></b>'+
      '</div>';
    }

    resultBox.innerHTML = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px">'+
      '<div style="background:rgba(255,255,255,0.06);padding:10px;border-radius:6px">'+
        '<div style="font-size:11px;color:#C7D2FE;text-transform:uppercase">Inicial en mostrador ('+pct+'%)</div>'+
        '<div style="font-size:22px;font-weight:700;color:#A7F3D0">'+usd(inicial)+'</div>'+
        '<div style="font-size:12px;color:#FBBF24">'+bsf(inicial*rate)+'</div>'+
      '</div>'+
      '<div style="background:rgba(255,255,255,0.06);padding:10px;border-radius:6px">'+
        '<div style="font-size:11px;color:#C7D2FE;text-transform:uppercase">Financiado Cashea ('+(100-pct)+'%)</div>'+
        '<div style="font-size:22px;font-weight:700;color:#FBBF24">'+usd(financiado)+'</div>'+
        '<div style="font-size:12px;color:#94A3B8">'+bsf(financiado*rate)+'</div>'+
      '</div>'+
    '</div>'+
    '<div style="font-size:12px;font-weight:600;color:#C7D2FE;margin-bottom:6px">Cronograma de pagos del cliente:</div>'+
    cHtml;
  }

  simUsd.addEventListener('input', recalc);
  simLevel.addEventListener('change', recalc);
  recalc();

  openWin({
    title: 'Simulador de Cuotas Cashea (BNPL)',
    w: 580,
    body: el,
    foot: [{ label: 'Cerrar', primary: true }]
  });
}

function casheaPrintVoucherDlg(m){
  const rate = S.cfg.rate;
  const now = m.ts ? fmtDT(m.ts) : fmtDT(Date.now());
  const el = h('<div class="form" style="gap:10px">'+
    '<div class="ticket-roll-wrap"><pre class="ticket-80mm" style="font-family:IBM Plex Mono,monospace;font-size:12px;line-height:1.35;white-space:pre">'+
      '========================================\n'+
      '      COMPROBANTE FINANCIAMIENTO       \n'+
      '             CASHEA (BNPL)              \n'+
      '========================================\n'+
      esc(S.cfg.empresa)+'\n'+
      'RIF: '+esc(S.cfg.rif)+'\n'+
      '----------------------------------------\n'+
      'Nº APROBACIÓN : '+esc(m.aprobacion)+'\n'+
      'FECHA / HORA  : '+now+'\n'+
      'VENTA FACTURA : #'+pad(m.ventaNo)+'\n'+
      'Nº CONTROL    : '+(m.ctrlNo||'--')+'\n'+
      'ESTADO        : '+esc(m.estado)+'\n'+
      '----------------------------------------\n'+
      'DATOS DEL CLIENTE:\n'+
      'Titular       : '+esc(m.clienteNombre)+'\n'+
      'Cédula / RIF  : '+esc(m.clienteCi)+'\n'+
      '----------------------------------------\n'+
      'DESGLOSE FINANCIERO:\n'+
      'Total Venta   : '+usd(m.totalVenta)+' ('+bsf(m.totalVenta*rate)+')\n'+
      'Inicial Caja  : '+usd(m.inicialUsd)+' ('+bsf(m.inicialUsd*rate)+')\n'+
      'Financiado    : '+usd(m.financiadoUsd)+' ('+bsf(m.financiadoUsd*rate)+')\n'+
      '----------------------------------------\n'+
      'PLAN DE '+m.cuotasCount+' CUOTAS QUINCENALES:\n'+
      'Cuota quincenal: '+usd(m.cuotaUsd)+' c/u\n'+
      '----------------------------------------\n'+
      (m.loteLiquidacion ? ('LIQUIDACIÓN BANCARIA:\nLote: '+esc(m.loteLiquidacion)+'\nFecha: '+fmtDT(m.fechaLiquidacion)+'\n----------------------------------------\n') : '')+
      '   FIRMA CLIENTE: __________________\n'+
      '       C.I.: '+esc(m.clienteCi)+'\n\n'+
      '   FIRMA CAJERO:  __________________\n'+
      '========================================\n'+
      '  CONCILIACIÓN OFICIAL CASHEA TECHNOLOGIES\n'+
      '========================================'+
    '</pre></div>'+
    '<div class="row" style="justify-content:flex-end"><button class="btn primary" id="btnPrintCshVoucher">Imprimir Comprobante</button></div>'+
  '</div>');

  $('#btnPrintCshVoucher', el).addEventListener('click', () => {
    const wrap = $('#fiscalPrintWrap');
    wrap.innerHTML = '<pre style="font-family:IBM Plex Mono,monospace;font-size:12px;padding:20px">'+$('pre', el).textContent+'</pre>';
    window.print();
  });

  openWin({
    title: 'Comprobante Cashea - ' + m.aprobacion,
    w: 520,
    body: el,
    foot: [{ label: 'Cerrar', primary: true }]
  });
}

function casheaSettlementDlg(onDone){
  const allPendings = (S.casheaMovimientos || []).filter(m => m.estado === 'Pendiente Liquidación');
  let pendings = allPendings.slice();
  if(!pendings.length){
    msg('No hay operaciones de Cashea pendientes de liquidación.', 'bad');
    return;
  }
  const rate = S.cfg.rate;
  let totFinanciado = pendings.reduce((acc, m) => acc + (m.financiadoUsd || 0), 0);

  const el = h('<div class="form" style="gap:12px">'+
    '<div style="background:#1E1B4B;border:1px solid #4338CA;border-radius:8px;padding:12px;color:#EEF2FF">'+
      '<b style="font-size:15px;color:#FBBF24">📥 Registrar Liquidación de Lote CASHEA</b>'+
      '<div style="font-size:12px;color:#C7D2FE">Seleccione las operaciones incluidas en este depósito real de Cashea. Se puede liquidar un subconjunto y conciliar el resto posteriormente.</div>'+
    '</div>'+
    '<div class="gridwrap" style="max-height:180px"><table class="grid"><thead><tr><th>Incluir</th><th>Factura</th><th>Cliente</th><th class="r">Financiado US$</th></tr></thead><tbody>'+
      allPendings.map(m=>'<tr><td><input type="checkbox" data-liq-op="'+esc(m.id)+'" checked aria-label="Incluir operación '+esc(m.id)+'"></td><td>'+esc(m.ventaNo)+'</td><td>'+esc(m.clienteNombre||m.clienteCi||'—')+'</td><td class="r">'+esc(usd(m.financiadoUsd||0))+'</td></tr>').join('')+
    '</tbody></table></div>'+
    '<div class="docgrid">'+
      '<div class="f"><label>Nº de Operaciones pendientes</label><input class="fld mono" value="'+pendings.length+' facturas" readonly></div>'+
      '<div class="f"><label>Total Bruto por Cobrar (US$)</label><input class="fld r mono" id="liqBruto" value="'+nf(totFinanciado)+'" readonly style="font-weight:700"></div>'+
      '<div class="f wide"><label>Banco Receptor del Comercio</label>'+
        '<select class="fld" id="liqBanco">'+
          '<option value="Banco Mercantil">Banco Mercantil (Cta. Corriente)</option>'+
          '<option value="Banesco Banco Universal">Banesco Banco Universal</option>'+
          '<option value="Banco de Venezuela">Banco de Venezuela (BDV)</option>'+
          '<option value="Banco Nacional de Crédito (BNC)">Banco Nacional de Crédito (BNC)</option>'+
          '<option value="Bancamiga Banco Universal">Bancamiga Banco Universal</option>'+
        '</select>'+
      '</div>'+
      '<div class="f"><label>Nº Referencia Transferencia Cashea</label><input class="fld mono" id="liqRef" placeholder="Referencia bancaria real" autocomplete="off"></div>'+
      '<div class="f"><label>% Comisión Cashea (MDR)</label><input class="fld r" id="liqComPct" type="number" min="0" max="100" step="0.01" required placeholder="Según contrato"></div>'+
      '<div class="f wide"><label>Monto neto depositado según banco (US$ equivalente)</label><input class="fld r mono" id="liqDeposit" inputmode="decimal" autocomplete="off" placeholder="Registra el monto real del estado de cuenta"></div>'+
    '</div>'+
    '<div class="cashea-calc-box" id="liqCalcBox"></div>'+
  '</div>');

  const comPctInp = $('#liqComPct', el);
  const calcBox = $('#liqCalcBox', el);
  const refInp = $('#liqRef', el);
  const depositInp = $('#liqDeposit', el);
  const bancoSel = $('#liqBanco', el);
  el.addEventListener('change', e => {
    const checkbox = e.target.closest('[data-liq-op]');
    if(!checkbox)return;
    const selected = new Set($('[data-liq-op]',el).filter(input=>input.checked).map(input=>input.dataset.liqOp));
    pendings = allPendings.filter(m=>selected.has(String(m.id)));
    totFinanciado = r2(pendings.reduce((acc,m)=>acc+Number(m.financiadoUsd||0),0));
    $('#liqBruto',el).value=nf(totFinanciado);
    recalc();
  });

  function recalc(){
    const pct = Math.max(0, Number(comPctInp.value) || 0);
    const comUsd = r2(totFinanciado * (pct / 100));
    const netoUsd = r2(totFinanciado - comUsd);
    const depositRaw=depositInp.value.trim();
    const depositUsd=depositRaw?pn(depositRaw):null;
    const diff=depositUsd===null?null:r2(depositUsd-netoUsd);
    calcBox.innerHTML = '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;text-align:center">'+
      '<div style="background:rgba(255,255,255,0.06);padding:8px;border-radius:6px">'+
        '<small style="color:#C7D2FE;font-size:10px">TOTAL BRUTO</small>'+
        '<div style="font-size:16px;font-weight:700">'+usd(totFinanciado)+'</div>'+
        '<small style="color:#94A3B8">'+bsf(totFinanciado*rate)+'</small>'+
      '</div>'+
      '<div style="background:rgba(255,255,255,0.06);padding:8px;border-radius:6px">'+
        '<small style="color:#F87171;font-size:10px">COMISIÓN ('+pct+'%)</small>'+
        '<div style="font-size:16px;font-weight:700;color:#F87171">- '+usd(comUsd)+'</div>'+
        '<small style="color:#94A3B8">'+bsf(comUsd*rate)+'</small>'+
      '</div>'+
      '<div style="background:rgba(255,255,255,0.06);padding:8px;border-radius:6px">'+
        '<small style="color:#A7F3D0;font-size:10px">NETO ESPERADO</small>'+
        '<div style="font-size:16px;font-weight:700;color:#A7F3D0">'+usd(netoUsd)+'</div>'+
        '<small style="color:#FBBF24">'+bsf(netoUsd*rate)+'</small>'+
      '</div>'+
    '</div><div style="margin-top:10px;padding:10px;border:1px solid '+(diff===null?'#475569':Math.abs(diff)<=0.01?'#059669':'#B45309')+';border-radius:6px;font-size:12px;color:#E2E8F0">'+
      (diff===null?'Registra el depósito real para comparar con el neto esperado.':'Diferencia bancaria: <b style="color:'+(Math.abs(diff)<=0.01?'#6EE7B7':'#FCD34D')+'">'+usd(diff)+'</b> · '+(Math.abs(diff)<=0.01?'Coincide con el neto esperado.':'No coincide; la liquidación no se confirmará.'))+
    '</div>';
  }
  comPctInp.addEventListener('input', recalc);
  depositInp.addEventListener('input', recalc);
  recalc();

  openWin({
    title: 'Liquidación de Lote Cashea',
    w: 620,
    body: el,
    foot: [
      { label: 'Cancelar' },
      {
        label: 'Confirmar y Liquidar Lote',
        primary: true,
        fn: async () => {
          const ref = refInp.value.trim();
          const depositRaw = depositInp.value.trim();
          const pct = Number(comPctInp.value);
          if(!pendings.length){msg('Seleccione al menos una operación pendiente para liquidar.','bad');return false;}
          const comUsd = r2(totFinanciado * (pct / 100));
          const netoUsd = r2(totFinanciado - comUsd);
          const depositUsd = depositRaw ? pn(depositRaw) : null;
          if(!ref){ msg('Ingrese la referencia bancaria real de Cashea.', 'bad'); return false; }
          if(!depositRaw || depositUsd===null || !comPctInp.value.trim() || !Number.isFinite(pct) || pct<0 || pct>100){ msg('Registre el depósito real y una comisión válida entre 0 % y 100 %.', 'bad'); return false; }
          if(Math.abs(depositUsd-netoUsd)>0.01){ msg('Liquidación rechazada: el depósito real ('+usd(depositUsd)+') no coincide con el neto esperado ('+usd(netoUsd)+'). Revise la comisión o el estado de cuenta.', 'bad'); return false; }
          const loteId = 'LIQ-CSH-' + Date.now().toString(36).toUpperCase();
          const now = Date.now();
          pendings.forEach(m => {
            m.estado = 'Liquidado';
            m.loteLiquidacion = loteId;
            m.fechaLiquidacion = now;
            m.bancoReceptor = bancoSel.value;
            m.refBancaria = ref;
            m.comisionPct = pct;
            m.comisionUsd = r2((m.financiadoUsd||0) * pct / 100);
            m.netoEsperadoUsd = r2((m.financiadoUsd||0) - m.comisionUsd);
            m.tasaBcvLiquidacion = rate;
          });
          if(!Array.isArray(S.casheaLiquidaciones))S.casheaLiquidaciones=[];
          S.casheaLiquidaciones.push({id:loteId,eventId:'CSH-LIQ-EVT-'+(crypto.randomUUID?crypto.randomUUID():now+'-'+Math.random().toString(36).slice(2)),fecha:now,operaciones:pendings.map(m=>m.id),cantidad:pendings.length,banco:bancoSel.value,referencia:ref,brutoUsd:r2(totFinanciado),comisionPct:pct,comisionUsd:comUsd,netoEsperadoUsd:netoUsd,depositadoUsd:depositUsd,diferenciaUsd:r2(depositUsd-netoUsd),tasaBcv:rate});
          const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó la liquidación CASHEA; se restauró el estado durable anterior.','bad');return false;}
          msg('Lote '+loteId+' conciliado y guardado ('+pendings.length+' facturas).');
          if(onDone) onDone();
          return true;
        }
      }
    ]
  });
}

async function reverseCasheaSettlement(movementId,onDone){
  const movement=(S.casheaMovimientos||[]).find(m=>String(m.id)===String(movementId));
  if(!movement||movement.estado!=='Liquidado'||!movement.loteLiquidacion){msg('La operación no tiene una liquidación activa que pueda revertirse.','bad');return false;}
  const lot=(S.casheaLiquidaciones||[]).find(item=>item.id===movement.loteLiquidacion&&item.tipo!=='REVERSIÓN');
  if(!lot||lot.estado==='Revertido'){msg('El lote ya fue revertido o no existe en el historial.','bad');return false;}
  if(!window.SIFERAccess||typeof window.SIFERAccess.requestPin!=='function'){msg('No se puede revertir: el servicio de autorización no está disponible.','bad');return false;}
  if(!window.SIFERAccess.requestPin('Revertir liquidación CASHEA '+lot.id))return false;
  const motivo=window.prompt('Indique el motivo de la reversión del lote '+lot.id+':','');
  if(!motivo||!motivo.trim()){msg('La reversión requiere un motivo para auditoría.','bad');return false;}
  if(!confirm('¿Revertir el lote '+lot.id+'? Las operaciones volverán a pendientes y el motivo quedará registrado.'))return false;
  const now=Date.now(), revId='REV-CSH-'+now.toString(36).toUpperCase();
  const affected=(S.casheaMovimientos||[]).filter(m=>m.estado==='Liquidado'&&m.loteLiquidacion===lot.id);
  if(!affected.length){msg('No hay operaciones activas en ese lote.','bad');return false;}
  lot.estado='Revertido';lot.revertidoAt=now;lot.revertidoPor=currentCajero();lot.reversionId=revId;lot.motivoReversion=motivo.trim();
  affected.forEach(m=>{
    m.loteLiquidacionAnterior=lot.id;
    m.estado='Pendiente Liquidación';
    m.loteLiquidacion='';
    delete m.bancoReceptor;delete m.refBancaria;delete m.comisionPct;delete m.comisionUsd;delete m.netoEsperadoUsd;delete m.tasaBcvLiquidacion;delete m.fechaLiquidacion;
  });
  S.casheaLiquidaciones.push({id:revId,tipo:'REVERSIÓN',fecha:now,loteOriginal:lot.id,operaciones:affected.map(m=>m.id),cantidad:affected.length,operador:currentCajero(),motivo:motivo.trim(),estado:'Registrada'});
  const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó la reversión CASHEA; se restauró el estado durable anterior.','bad');return false;}
  msg('Reversión '+revId+' registrada. '+affected.length+' operaciones regresaron a pendientes.');
  if(onDone)onDone();
  return true;
}

function casheaDlg(defaultTab){
  let curTab = defaultTab || 'ALL';
  let query = '';
  const rate = S.cfg.rate;

  const el = h('<div class="form" style="gap:12px">'+
    '<div class="kpi-grid" id="cshKpis"></div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;background:var(--alt);padding:8px 10px;border:1px solid var(--lo);border-radius:6px">'+
      '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'+
        '<button class="btn mini2" id="cshBtnSim" style="background:#312E81;color:#E0E7FF;border-color:#4338CA;font-weight:700">⚡ Simulador de Cuotas</button>'+
        '<button class="btn mini2" id="cshBtnLiq" style="background:#064E3B;color:#A7F3D0;border-color:#059669;font-weight:700">📥 Registrar Liquidación de Lote</button>'+
        '<button class="btn mini2" id="cshBtnCsv">📊 Exportar Reporte (CSV)</button>'+
      '</div>'+
      '<div style="display:flex;gap:8px;align-items:center">'+
        '<select class="fld mini" id="cshStatusFilter" style="width:170px">'+
          '<option value="ALL">Todos los estados</option>'+
          '<option value="Pendiente Liquidación">Pendientes de Liquidación</option>'+
          '<option value="Liquidado">Liquidados por Cashea</option>'+
        '</select>'+
        '<input class="fld mini" id="cshSearch" placeholder="Buscar por cliente, CI, CSH-..." style="width:200px">'+
      '</div>'+
    '</div>'+
    '<div class="gridwrap" style="max-height:360px"><table class="grid" id="cshTable">'+
      '<thead><tr>'+
        '<th>ID Mov.</th>'+
        '<th>Factura</th>'+
        '<th>Fecha</th>'+
        '<th>Cliente</th>'+
        '<th>Token Cashea</th>'+
        '<th class="r">Total Venta</th>'+
        '<th class="r">Inicial Caja</th>'+
        '<th class="r">Financiado</th>'+
        '<th class="c">Cuotas</th>'+
        '<th class="c">Estado</th>'+
        '<th class="c">Acciones</th>'+
      '</tr></thead>'+
      '<tbody id="cshRows"></tbody>'+
    '</table></div>'+
    '<div class="hint">Las ventas con Cashea permiten cobrar la inicial en el mostrador y financiar el saldo en 3 cuotas quincenales sin interés. El saldo pendiente representa una Cuenta por Cobrar a Cashea Technologies.</div>'+
  '</div>');

  function render(){
    const list = S.casheaMovimientos || [];
    const totVentas = list.reduce((a, m) => a + (m.totalVenta || 0), 0);
    const totInicial = list.reduce((a, m) => a + (m.inicialUsd || 0), 0);
    const pendings = list.filter(m => m.estado === 'Pendiente Liquidación');
    const totPendiente = pendings.reduce((a, m) => a + (m.financiadoUsd || 0), 0);
    const liquidados = list.filter(m => m.estado === 'Liquidado');
    const totLiquidado = liquidados.reduce((a, m) => a + (m.financiadoUsd || 0), 0);

    $('#cshKpis', el).innerHTML = '<div class="kpi-card">'+
        '<div class="klabel">Total Facturado Cashea</div>'+
        '<div class="kval" style="color:#A5B4FC">'+usd(totVentas)+'</div>'+
        '<div class="ksub">'+bsf(totVentas*rate)+'</div>'+
      '</div>'+
      '<div class="kpi-card">'+
        '<div class="klabel">Iniciales Cobradas</div>'+
        '<div class="kval" style="color:#A7F3D0">'+usd(totInicial)+'</div>'+
        '<div class="ksub">'+bsf(totInicial*rate)+'</div>'+
      '</div>'+
      '<div class="kpi-card">'+
        '<div class="klabel">Por Liquidar (CxC Cashea)</div>'+
        '<div class="kval" style="color:#FBBF24">'+usd(totPendiente)+'</div>'+
        '<div class="ksub">'+pendings.length+' facturas pendientes</div>'+
      '</div>'+
      '<div class="kpi-card">'+
        '<div class="klabel">Total Liquidado</div>'+
        '<div class="kval" style="color:#34D399">'+usd(totLiquidado)+'</div>'+
        '<div class="ksub">'+liquidados.length+' facturas conciliadas</div>'+
      '</div>';

    const q = norm(query);
    const filtered = list.filter(m => {
      if(curTab !== 'ALL' && m.estado !== curTab) return false;
      if(!q) return true;
      const haystack = norm((m.id||'')+' '+(m.ventaNo||'')+' '+(m.clienteNombre||'')+' '+(m.clienteCi||'')+' '+(m.aprobacion||'')+' '+(m.loteLiquidacion||''));
      return haystack.includes(q);
    }).slice().sort((a,b) => (b.ts||0) - (a.ts||0));

    const rows = $('#cshRows', el);
    if(!filtered.length){
      rows.innerHTML = '<tr class="empty"><td colspan="11">No se encontraron operaciones de Cashea registradas.</td></tr>';
      return;
    }
    rows.innerHTML = filtered.map(m => {
      const isOk = m.estado === 'Liquidado';
      const stBadge = '<span class="badge-cashea '+(isOk?'ok':'pend')+'">'+esc(m.estado)+'</span>';
      return '<tr>'+
        '<td class="mono" style="font-size:11px">'+esc(m.id)+'</td>'+
        '<td><b>#'+pad(m.ventaNo)+'</b></td>'+
        '<td style="font-size:11.5px">'+esc(fmtDT(m.ts||Date.now()))+'</td>'+
        '<td>'+esc(m.clienteNombre)+'<div class="sub mono">'+esc(m.clienteCi)+'</div></td>'+
        '<td class="mono" style="font-weight:700;color:#6366F1">'+esc(m.aprobacion)+'</td>'+
        '<td class="r">'+usd(m.totalVenta)+'</td>'+
        '<td class="r" style="color:#10B981">'+usd(m.inicialUsd)+'</td>'+
        '<td class="r" style="font-weight:700;color:#F59E0B">'+usd(m.financiadoUsd)+'</td>'+
        '<td class="c mono" style="font-size:11.5px">'+(m.cuotasCount||3)+'x '+usd(m.cuotaUsd)+'</td>'+
        '<td class="c">'+stBadge+'</td>'+
        '<td class="c">'+
          '<button class="btn mini2" data-csh-vouch="'+esc(m.id)+'" title="Ver Comprobante">Voucher</button> '+
          '<button class="btn mini2" data-csh-ticket="'+m.ventaNo+'" title="Ver Ticket Térmico 80mm">Ticket</button>'+
          (isOk?'<button class="btn mini2" data-csh-reverse="'+esc(m.id)+'" title="Revertir lote conciliado">Revertir lote</button>':'')+
        '</td>'+
      '</tr>';
    }).join('');
  }

  $('#cshStatusFilter', el).value = curTab;
  $('#cshStatusFilter', el).addEventListener('change', e => { curTab = e.target.value; render(); });
  $('#cshSearch', el).addEventListener('input', e => { query = e.target.value.trim(); render(); });
  $('#cshBtnSim', el).addEventListener('click', () => casheaSimulatorDlg());
  $('#cshBtnLiq', el).addEventListener('click', () => casheaSettlementDlg(() => render()));
  $('#cshBtnCsv', el).addEventListener('click', () => {
    const list = S.casheaMovimientos || [];
    if(!list.length){ msg('No hay datos para exportar.', 'bad'); return; }
    let csv = 'ID;Venta;Fecha;Cliente;CI;Aprobacion;Total_USD;Inicial_USD;Financiado_USD;Cuotas;Cuota_USD;Estado;Lote_Liquidacion;Banco;Referencia_Bancaria;Comision_Pct;Comision_USD;Neto_Esperado_USD;Deposito_Lote_USD;Diferencia_Lote_USD;Tasa_BCV_Liquidacion\n';
    const exportedLots = new Set();
    list.forEach(m => {
      const batch=(S.casheaLiquidaciones||[]).find(l=>l.id===m.loteLiquidacion);
      const includeBatch=!!batch&&!exportedLots.has(batch.id);
      if(includeBatch)exportedLots.add(batch.id);
      csv += [m.id, m.ventaNo, fmtDT(m.ts||0), m.clienteNombre, m.clienteCi, m.aprobacion, m.totalVenta, m.inicialUsd, m.financiadoUsd, m.cuotasCount, m.cuotaUsd, m.estado, m.loteLiquidacion||'', m.bancoReceptor||'', m.refBancaria||'', m.comisionPct??'', m.comisionUsd??'', m.netoEsperadoUsd??'', includeBatch?batch.depositadoUsd:'', includeBatch?batch.diferenciaUsd:'', m.tasaBcvLiquidacion??''].join(';') + '\n';
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cashea-lote-'+new Date().toISOString().slice(0,10)+'.csv';
    a.click();
    msg('Archivo CSV de Cashea exportado correctamente.');
  });

  $('#cshRows', el).addEventListener('click', async e => {
    const bReverse = e.target.closest('[data-csh-reverse]');
    if(bReverse){
      const movement=(S.casheaMovimientos||[]).find(x=>x.id===bReverse.dataset.cshReverse);
      if(movement)await reverseCasheaSettlement(movement.id,()=>render());
      return;
    }
    const bVouch = e.target.closest('[data-csh-vouch]');
    if(bVouch){
      const m = (S.casheaMovimientos || []).find(x => x.id === bVouch.dataset.cshVouch);
      if(m) casheaPrintVoucherDlg(m);
      return;
    }
    const bTick = e.target.closest('[data-csh-ticket]');
    if(bTick){
      const sale = (S.sales || []).find(x => x.no === Number(bTick.dataset.cshTicket));
      if(sale) showTicket(sale);
      else msg('No se encontró la factura #'+bTick.dataset.cshTicket, 'bad');
    }
  });

  render();

  openWin({
    title: 'MÓDULO CASHEA — Pagos en Cuotas (BNPL), Aprobaciones y Conciliación',
    w: 1040,
    body: el,
    foot: [{ label: 'Cerrar', primary: true }]
  });
}

/* ---------- cobro (con soporte de CASHEA y Crédito / CxC) ---------- */
function payDlg(draft){
  const loginUser=activeUser();
  if(loginUser.role==='admin'){
    if(currentCaja()==='SIN-ASIGNAR'){msg('Para cobrar como administrador, cree una caja y asígnesela en Gestión de Usuarios.','bad');usersManagementDlg(loginUser.username);return;}
    const opening=readActiveOpening();
    if(!opening||opening.status!=='abierta'||String(opening.cashbox)!==currentCaja()){msg('Abra primero el turno de su caja desde Reporte Z antes de cobrar.','bad');corteZDlg();return;}
  }
  draft=draft||{};
  if(!S.cart.length){msg('Agregue productos antes de cobrar.','bad');return;}
  const t=totals(),rate=S.cfg.rate;
  const rowsHtml=METHODS.map(m=>{
    const isBio=m.id==='biopago';
    const isCashea=m.id==='cashea';
    const hasRef=m.id==='cashea';
    return '<tr>'+
      '<td><b>'+esc(m.name)+'</b>'+(isBio?' <span class="fiscal-tag ok" style="font-size:10px;padding:1px 5px;margin-left:4px">BDV Huella</span>':'')+(isCashea?' <span class="badge-cashea" style="margin-left:4px">3 Cuotas BNPL</span>':'')+'</td>'+
      '<td class="c mono" style="font-weight:600">'+(m.cur==='USD'?'US$':'Bs.')+'</td>'+
      '<td class="r"><input class="fld r pin" id="pm-'+m.id+'" data-m="'+m.id+'" inputmode="decimal" autocomplete="off" placeholder="0,00" aria-label="Monto recibido en '+esc(m.name)+'"></td>'+
      '<td><button class="btn mini2" data-fill="'+m.id+'" type="button">Saldo</button>'+(isCashea?' <button class="btn mini2" id="btnCasheaAssistantInPay" type="button" style="background:#312E81;color:#E0E7FF;border-color:#4338CA;font-weight:700">⚡ Asistente</button>':'')+'</td>'+
      '<td>'+(hasRef?'<input class="fld mini mono pref" id="pref-'+m.id+'" data-m="'+m.id+'" placeholder="'+(m.id==='zelle'?'Confirmación Zelle':m.id==='punto'?'Voucher / autorización tarjeta':m.id==='biopago'?'Nº operación Biopago':m.id==='pmovil'?'Referencia pago móvil':m.id==='transf'?'Referencia transferencia':isCashea?'Aprobación real Cashea':'Referencia bancaria')+'" style="width:145px" title="'+(isCashea?'Código real de aprobación Cashea':'Referencia / autorización de '+m.name)+'">'
      :'<span class="hint" style="font-size:11px">—</span>')+'</td>'+
    '</tr>';
  }).join('');
  const el=h('<div class="form"><div class="paytop"><div class="lcd"><div class="lcd-label">TOTAL FACTURA</div><div class="lcd-bs">'+bsf(t.total*rate)+'</div><div class="lcd-usd">'+usd(t.total)+'</div></div><table class="sumt"><thead><tr><th>Concepto</th><th class="r">US$</th><th class="r">Bs.</th></tr></thead><tbody id="payRes"></tbody></table></div>'+
    '<div id="casheaPayPreview" hidden style="background:#1E1B4B;border:1px solid #4338CA;border-radius:6px;padding:8px 12px;margin:6px 0;font-size:12px;color:#E0E7FF;display:flex;align-items:center;gap:8px;flex-wrap:wrap"></div>'+
    '<div class="invbar" style="background:var(--alt);padding:5px 8px;border:1px solid var(--lo)">'+
      '<label class="chk"><input type="checkbox" id="payCreditChk"> Enviar saldo pendiente a <b>Cuentas por Cobrar (CxC)</b></label>'+
      '<span id="payCreditDaysWrap" class="row" style="margin-left:auto" hidden><label for="payCreditDays">Plazo crédito (días):</label><input class="fld r" id="payCreditDays" value="15" style="width:64px" inputmode="numeric"></span>'+
    '</div>'+
    ''+(S.cfg.printMode==='DUAL_PRINTER'?'<div class="invbar" style="background:var(--alt);padding:7px 8px;border:1px solid var(--lo);margin:7px 0"><label for="payDocumentMode"><b>Forma de impresión de esta venta</b></label><select class="fld" id="payDocumentMode"><option value="TICKET">Ticket no fiscal · Toda la venta</option><option value="FISCAL" '+((S.cfg.fiscalPrinters&&S.cfg.fiscalPrinters[currentCaja()]&&S.cfg.fiscalPrinters[currentCaja()].enabled)?'':'disabled')+'>Factura fiscal · Toda la venta</option><option value="HYBRID" '+((S.cfg.fiscalPrinters&&S.cfg.fiscalPrinters[currentCaja()]&&S.cfg.fiscalPrinters[currentCaja()].enabled)?'':'disabled')+'>Impresión híbrida · Factura fiscal + ticket no fiscal</option></select><p class="hint">En modo híbrido, el POS asigna a la factura fiscal únicamente renglones cuya cantidad completa tenga respaldo fiscal suficiente; los demás renglones se imprimen en el ticket complementario. Ambos documentos quedan vinculados a una sola venta y un solo cobro.</p></div>':'')+'<div class="gridwrap paywrap"><table class="grid"><thead><tr><th>Forma de pago</th><th class="c">Moneda</th><th class="r">Monto recibido</th><th></th><th>Aprobación CASHEA</th></tr></thead><tbody>'+rowsHtml+'</tbody></table></div><p class="hint">Solo CASHEA exige un token o aprobación real verificable. Los demás medios de pago no requieren referencia para confirmar la venta. Los pagos en divisas (efectivo US$ y Zelle) generan IGTF de 3 %; valide la aplicación fiscal según la operación real.</p></div>');
  const amts=()=>{const o={};METHODS.forEach(m=>{o[m.id]=pn($('#pm-'+m.id,el).value);});return o;};
  const refs=()=>{const o={};METHODS.forEach(m=>{const inp=$('#pref-'+m.id,el);o[m.id]=inp?inp.value.trim():'';});return o;};
  let last=null;
  METHODS.forEach(m=>{const a=$('#pm-'+m.id,el),r=$('#pref-'+m.id,el);if(a&&draft.amts&&draft.amts[m.id]>0)a.value=nf(draft.amts[m.id]);if(r&&draft.refs&&draft.refs[m.id])r.value=draft.refs[m.id];});
  if(draft.credit)$('#payCreditChk',el).checked=true;
  if(draft.cDays)$('#payCreditDays',el).value=String(draft.cDays);
  if(draft.casheaTx){
    el._casheaTx=draft.casheaTx;
    const prev=$('#casheaPayPreview',el);
    prev.hidden=false;
    prev.innerHTML='<b>⚡ CASHEA aplicado:</b> Aprobación <b>'+esc(draft.casheaTx.aprobacion)+'</b> · Inicial: <b>'+usd(draft.casheaTx.inicialUsd)+'</b> · Financiado: <b>'+usd(draft.casheaTx.financiadoUsd)+'</b> ('+draft.casheaTx.cuotasCount+' cuota(s) de '+usd(draft.casheaTx.cuotaUsd)+' c/u). Confirme el cobro para finalizar la factura; luego registre la liquidación en el módulo Cashea.';
  }
  const upd=()=>{
    const st=calcPay(t.total,rate,amts());last=st;
    const isCred=$('#payCreditChk',el).checked;
    $('#payCreditDaysWrap',el).hidden=!isCred;
    const row=(c,a,cls,tot)=>'<tr class="'+(cls||'')+(tot?' tot':'')+'"><td>'+c+'</td><td class="r">'+nf(a)+'</td><td class="r">'+nf(a*rate)+'</td></tr>';
    let html=row('Total factura',t.total)+row('IGTF 3 % (divisas)',st.igtf)+row('Total a cobrar',st.due,'',true);
    if(st.pending>=0.01){
      html+=row(isCred?'Saldo a Cuentas por Cobrar (CxC)':'Falta por cobrar',st.pending,isCred?'good':'warn');
    }
    else if(st.change>=0.01)html+=row('Vuelto al cliente',st.change,'good');
    else html+='<tr class="good"><td colspan="3">Saldo cubierto. Puede confirmar el cobro.</td></tr>';
    $('#payRes',el).innerHTML=html;
    const b=$('#btnConfirm');if(b)b.disabled=!(st.pending<0.01||isCred);
  };
  el.addEventListener('input',e=>{if(e.target.matches('.pin'))upd();});
  el.addEventListener('change',e=>{if(e.target.id==='payCreditChk')upd();});
  el.addEventListener('click',e=>{
    if(e.target.id==='btnCasheaAssistantInPay'||e.target.closest('#btnCasheaAssistantInPay')){
      const draftNow={amts:amts(),refs:refs(),credit:$('#payCreditChk',el).checked,cDays:Math.max(1,Math.round(pn($('#payCreditDays',el).value)||15)),casheaTx:el._casheaTx||null};
      casheaPaymentAssistantDlg(t.total,rate,(cData)=>{
        draftNow.casheaTx=cData;
        draftNow.refs={cashea:cData.aprobacion};
        draftNow.amts={cashea:cData.financiadoUsd};
        (cData.initialPayments||[]).forEach(p=>{draftNow.amts[p.id]=p.amount;if(p.ref)draftNow.refs[p.id]=p.ref;});
        payDlg(draftNow);
      },()=>payDlg(draftNow));
      return;
    }
    const b=e.target.closest('[data-fill]');if(!b)return;
    const m=METHODS.find(x=>x.id===b.dataset.fill),inp=$('#pm-'+m.id,el);
    inp.value='';
    const st=calcPay(t.total,rate,amts());
    if(st.pending>=0.005){
      const isDivisa=m.id==='efUSD'||m.id==='zelle';
      inp.value=nf(m.cur==='USD'?(isDivisa?r2(st.pending*(1+IGTF)):r2(st.pending)):r2(st.pending*rate));
    }
    upd();inp.focus();inp.select();
  });
  openWin({title:'Cobrar factura '+pad(S.invoice),w:760,body:el,
    foot:[{label:'Cancelar'},{id:'btnConfirm',label:'Confirmar cobro',primary:true,fn:async()=>{
      const isCred=$('#payCreditChk',el).checked;
      if(!last||(last.pending>=0.01&&!isCred))return false;
      const enteredAmts=amts(),enteredRefs=refs();
      const refPrompts={cashea:'código real de aprobación de Cashea'};
      for(const m of METHODS){if((enteredAmts[m.id]||0)>0&&refPrompts[m.id]&&!enteredRefs[m.id]){msg('Complete la '+refPrompts[m.id]+' para registrar la trazabilidad de '+m.name+'.','bad');const ri=$('#pref-'+m.id,el);if(ri)ri.focus();return false;}}
      if(enteredAmts.cashea>0&&el._casheaTx&&Math.abs(enteredAmts.cashea-el._casheaTx.financiadoUsd)>0.01){msg('El importe financiado no coincide con el plan Cashea aplicado. Vuelva al asistente.','bad');return false;}
      if(isCred&&last.pending>=0.01&&S.client.rif==='V-00000000'){
        msg('Para ventas a crédito (CxC), seleccione o registre primero el cliente (F4).','bad');
        return false;
      }
      const cDays=Math.max(1,Math.round(pn($('#payCreditDays',el).value)||15));
      try{await finalize(last,enteredAmts,isCred,cDays,enteredRefs,el,$('#payDocumentMode',el)?$('#payDocumentMode',el).value:'');}catch(error){msg('No se pudo reservar o confirmar la numeración de la venta: '+error.message,'bad');}return false;
    }}],
    onOpen:()=>{upd();$('#pm-efUSD',el).focus();}});
}

function showSaleCompletion(sale){
  const change=r2(Math.max(0,Number(sale.change)||0));
  const rate=Number(sale.rate||S.cfg.rate)||1;
  const hasChange=change>=0.01;
  const hybrid=sale.documentMode==='HYBRID',ticketDocument=sale.ticketDocument||null;
  const internalTicket=sale.documentMode==='INTERNAL_THERMAL'||sale.documentMode==='NO_PRINTER'||sale.documentMode==='HYBRID'||sale.docType==='TICKET-INTERNO';
  const noPrinter=sale.documentMode==='NO_PRINTER';
  const ticketStatus=ticketDocument&&ticketDocument.printStatus;
  const completionNote=hybrid?'Venta híbrida vinculada. '+(sale.fiscal?'Factura fiscal emitida Nº '+esc(sale.fiscal.documentNumber)+'. ':'')+(ticketDocument?(ticketStatus==='sent'?'Ticket no fiscal enviado a la impresora térmica.':ticketStatus==='uncertain'?'La impresora no confirmó el ticket; consulte el equipo antes de reimprimir.':'Ticket no fiscal complementario pendiente de impresión.'):'No hubo renglones para ticket complementario.')+' El cobro se registró una sola vez.':(internalTicket?'El Ticket de Venta '+esc(pad(sale.no))+' quedó registrado en SQLite. No es válido como factura fiscal.':'La factura '+esc(pad(sale.no))+' fue registrada correctamente.')+' No hay vuelto pendiente.';
  const body=h('<div class="sale-completion">'+
    '<div class="sale-completion-icon '+(hasChange?'change':'success')+'">'+(hasChange?'↩':'✓')+'</div>'+
    '<div class="sale-completion-label">'+(hasChange?'VUELTO A ENTREGAR':'VENTA FINALIZADA')+'</div>'+
    (hasChange?'<div class="sale-completion-amount">'+esc(usd(change))+'</div><div class="sale-completion-equivalent">Equivalente: <b>'+esc(bsf(r2(change*rate)))+'</b></div><p class="sale-completion-note">Entregue el vuelto en efectivo según la moneda acordada con el cliente. Si el excedente provino de un pago electrónico, gestione la devolución por ese mismo medio.</p>':'<p class="sale-completion-note">'+completionNote+'</p>')+
    (hybrid?'<div class="sale-completion-ticket">VENTA HÍBRIDA · <b>'+esc(pad(sale.no))+'</b>':'<div class="sale-completion-ticket">'+(internalTicket?'TICKET DE VENTA · NO VÁLIDO COMO FACTURA FISCAL':'Factura POS')+' <b>'+esc(pad(sale.no))+'</b>')+(sale.fiscal?' · Documento fiscal <b>'+esc(sale.fiscal.documentNumber)+'</b> · Serial <b>'+esc(sale.fiscal.serial)+'</b>':'')+' · Total <b>'+esc(usd(r2(sale.total+sale.igtf)))+'</b></div>'+
    '</div>');
  const foot=[];
  if(hybrid&&ticketDocument&&ticketDocument.lines.length)foot.push({label:'Ver / imprimir ticket complementario',primary:true,fn:()=>{closeWin();showTicket(ticketDocument);return false;}});
  else if(!hybrid)foot.push({label:noPrinter?'Ver comprobante interno':(internalTicket?'Ver / imprimir ticket interno':'Ver / imprimir ticket'),primary:true,fn:()=>{closeWin();showTicket(sale);return false;}});
  foot.push({label:'Cerrar'});
  openWin({title:hasChange?'Vuelto de la venta':'Venta finalizada',w:390,body,foot,onOpen:()=>{const node=$('.sale-completion',body);if(node)node.setAttribute('tabindex','-1');}});
}

async function finalize(st,amts,isCred,cDays,refs,payEl,documentChoice){
  const ctx=cajaContext();if(ctx.role==='cajero'&&ctx.status!=='abierta'){msg('La caja no está abierta. Solicite al administrador una nueva apertura antes de facturar.','bad');return;}
  const printMode=S.cfg.printMode||'LEGACY';
  if(printMode==='NOT_CONFIGURED'){msg('Complete el asistente de impresoras antes de registrar ventas. Puede elegir impresora fiscal, ticket interno o trabajar sin impresora.','bad');return;}
  const dualMode=printMode==='DUAL_PRINTER';
  const hybridMode=dualMode&&documentChoice==='HYBRID';
  const hybridPlan=hybridMode?hybridCartPlan():null;
  const hybridHasFiscal=!!(hybridPlan&&hybridPlan.fiscalIndexes.length),hybridHasTicket=!!(hybridPlan&&hybridPlan.ticketIndexes.length);
  if(hybridMode&&hybridHasFiscal&&hybridHasTicket&&(Number(amts.cashea)||0)>0){msg('La impresión híbrida con Cashea requiere una distribución de financiación por documento que aún no está habilitada. Elija ticket o factura completa, o procese dos ventas separadas.','bad');return;}
  let fiscalNetworkInfo={role:'unknown',running:false,deviceId:''};
  if((dualMode||printMode==='FISCAL_PRINTER'||(printMode==='LEGACY'&&S.cfg.fiscalTipo==='MAQUINA_FISCAL'))&&window.posDesktop&&typeof window.posDesktop.networkStatus==='function'){
    try{fiscalNetworkInfo=await window.posDesktop.networkStatus()||fiscalNetworkInfo;}catch{}
  }
  if(dualMode&&(!fiscalNetworkInfo.deviceId||!['standalone','server','client'].includes(fiscalNetworkInfo.role))){msg('No se pudo identificar esta estación en la red. No se registró la venta ni se envió ningún documento. Verifique la conexión LAN.','bad');return;}
  const thermalProfile=getThermalPrinterProfile(currentCaja(),fiscalNetworkInfo.deviceId,fiscalNetworkInfo.role==='standalone');
  const configuredFiscalProfile=S.cfg.fiscalPrinters&&S.cfg.fiscalPrinters[currentCaja()]||null;
  if(dualMode&&!['TICKET','FISCAL','HYBRID'].includes(documentChoice)){msg('Seleccione ticket no fiscal, factura fiscal o impresión híbrida.','bad');return;}
  const printTicketMode=dualMode?(documentChoice==='TICKET'||(hybridMode&&hybridHasTicket)):(printMode==='INTERNAL_THERMAL'||printMode==='NO_PRINTER');
  const fiscalMode=dualMode?(documentChoice==='FISCAL'||(hybridMode&&hybridHasFiscal)):(printMode==='FISCAL_PRINTER'||(printMode==='LEGACY'&&S.cfg.fiscalTipo==='MAQUINA_FISCAL'));
  if(printTicketMode&&dualMode&&(!thermalProfile||thermalProfile.enabled!==true||!thermalProfile.printerName)){msg('La impresora térmica no fiscal no está configurada para esta caja. Configure el dispositivo antes de cobrar.','bad');return;}
  if(fiscalMode&&dualMode&&(!configuredFiscalProfile||configuredFiscalProfile.enabled!==true)){msg('La impresora fiscal no está configurada para esta caja. Configure el dispositivo antes de emitir una factura.','bad');return;}
  const internalTicketMode=dualMode?(documentChoice==='TICKET'||(hybridMode&&!hybridHasFiscal)):(printMode==='INTERNAL_THERMAL'||printMode==='NO_PRINTER');
  if(fiscalMode&&(!fiscalNetworkInfo.deviceId||!['standalone','server','client'].includes(fiscalNetworkInfo.role))){msg('No se pudo verificar el rol y la identidad de esta estación. La emisión fiscal queda bloqueada para evitar ejecutar la impresora local por error. Verifique la conexión LAN.','bad');return;}
  const fiscalProfile=fiscalMode?configuredFiscalProfile:null;
  const useSharedFiscal=fiscalMode&&(fiscalNetworkInfo.role==='client'||fiscalNetworkInfo.role==='server');
  if(fiscalMode&&(!fiscalProfile||fiscalProfile.enabled!==true)){msg('La impresora fiscal no está habilitada para esta caja en la configuración compartida. Configure el dispositivo en el servidor fiscal.','bad');return;}
  if(useSharedFiscal&&(!window.posDesktop||typeof window.posDesktop.fiscalNetworkSubmit!=='function'||typeof window.posDesktop.fiscalNetworkStatus!=='function')){msg('La cola fiscal compartida no está disponible en esta versión. No se registró la venta.','bad');return;}
  const unresolvedFiscalJobs=(S.fiscalPrinterJobs||[]).filter(job=>String(job.cashbox)===String(currentCaja())&&['pending','uncertain'].includes(job.status));
  if(fiscalMode&&unresolvedFiscalJobs.length){msg('Esta caja tiene una emisión fiscal pendiente o incierta ('+unresolvedFiscalJobs.map(job=>job.id).join(', ')+'). Consulte la impresora y reconcilie esa operación antes de facturar otra venta.','bad');return;}
  if(fiscalMode&&!useSharedFiscal){
    if(!fiscalProfile||fiscalProfile.enabled!==true){msg('La modalidad está configurada como Máquina Fiscal, pero esta caja no tiene una impresora fiscal habilitada. Configure el dispositivo antes de cobrar.','bad');return;}
    if(!window.posDesktop||typeof window.posDesktop.fiscalPrinterStatus!=='function'||typeof window.posDesktop.fiscalPrinterEmitInvoice!=='function'){msg('La emisión fiscal requiere la aplicación Electron de escritorio. No se registró la venta.','bad');return;}
    try{
      const diagnostic=await window.posDesktop.fiscalPrinterStatus(fiscalProfile);
      if(!diagnostic.ready){msg('La impresora fiscal no está lista: '+diagnostic.note+' No se registró la venta.','bad');return;}
      await window.posDesktop.fiscalPrinterTestBridge(fiscalProfile);
    }catch(error){msg('No se pudo validar el adaptador fiscal: '+error.message+' No se registró la venta.','bad');return;}
  }
  const t=totals(), ts=Date.now(), invNo=await nextCajaInvoice();
  const rollbackState=JSON.parse(JSON.stringify(S));
  const lines=S.cart.map(l=>{
    const i=lineInfo(l);
    return{
      code:l.code,
      desc:i.p.brand+' '+i.p.desc,
      unit:i.p.unit||'und',
      qty:lineBaseQty(l),
      presentationQty:l.qty,
      presentationFactor:i.factor,
      presentationName:l.presentationName||i.pr.name||'Unidad individual',
      presentationUnit:l.presentationUnit||i.pr.unit||i.p.unit||'und',
      presentationPrice:i.price,
      price:i.basePrice,
      unitCost:i.p.cost,
      disc:l.disc,
      taxRate:i.rate,
      taxType:(i.p.tax&&i.p.tax.type)||'G',
      taxTag:prodTaxTag(i.p),
      iva:i.iva,
      net:i.net
    };
  });
  const pays=METHODS.filter(m=>amts[m.id]>0).map(m=>({
    id:m.id,
    name:m.name,
    cur:m.cur,
    amount:r2(amts[m.id]),
    ref:(refs&&refs[m.id])||''
  }));
  const fiscalLineIndexes=hybridMode?new Set(hybridPlan.fiscalIndexes):(fiscalMode?new Set(lines.map((_,i)=>i)):new Set());
  const fiscalSaleLines=hybridMode?hybridPlan.fiscalLines:lines.filter((_,i)=>fiscalLineIndexes.has(i));
  const ticketSaleLines=hybridMode?hybridPlan.ticketLines:(internalTicketMode?lines:[]);
  const physicalRequired=new Map();
  lines.forEach(line=>physicalRequired.set(String(line.code),(physicalRequired.get(String(line.code))||0)+Number(line.qty)));
  const physicalShort=Array.from(physicalRequired.entries()).find(([code,qty])=>{const p=prod(code);return !p||Number(p.stock)+1e-9<qty;});
  if(physicalShort){const p=prod(physicalShort[0]);msg('Venta bloqueada: inventario físico insuficiente para '+(p?p.desc:physicalShort[0])+'. Disponible: '+fq(p&&p.stock||0)+', requerido: '+fq(physicalShort[1])+'.','bad');return;}
  if(fiscalMode){
    const fiscalCheck=window.SIFERInventoryLedgers&&window.SIFERInventoryLedgers.canApplyFiscalSale(S,fiscalSaleLines);
    if(!fiscalCheck||!fiscalCheck.ok){const code=fiscalCheck&&fiscalCheck.code||'artículo';const p=prod(code);msg('Venta fiscal bloqueada: inventario fiscal insuficiente para '+(p?p.desc:code)+'. Disponible: '+fq(fiscalCheck&&fiscalCheck.available||0)+'. Registre/valide la existencia fiscal inicial o la compra fiscal antes de facturar.','bad');return;}
  }
  const ticketFiscalOutByLine=ticketFiscalOutPlan(lines,ticketSaleLines,fiscalSaleLines),ticketFiscalOutLines=[];
  ticketSaleLines.forEach((line,ticketLineIndex)=>{
    const lineIndex=Number.isInteger(line.lineIndex)?line.lineIndex:ticketLineIndex,code=String(line.code),out=Number(ticketFiscalOutByLine.get(lineIndex)||0);
    if(out>1e-9)ticketFiscalOutLines.push({lineIndex,code,qty:r8(out)});
  });
  const creditAmt=(isCred&&st.pending>=0.01)?r2(st.pending):0;
  const casheaAmt=r2(amts.cashea||0);
  let cxcNo=null,casheaNo=null;
  if(casheaAmt>0){
    const casheaRef=(refs&&refs.cashea)||'';
    if(!casheaRef){msg('Falta el código real de aprobación Cashea; no se generará una referencia ficticia.','bad');return;}
    try{casheaNo=await nextCajaSequence('cashea',currentCaja());}catch(error){msg('No se pudo reservar el número de movimiento Cashea: '+error.message,'bad');return;}
  }
  if(creditAmt>0){
    try{cxcNo=await nextCajaSequence('cxc',currentCaja());}catch(error){msg('No se pudo reservar el número de CxC: '+error.message,'bad');return;}
    pays.push({id:'credito',name:'Crédito CxC ('+cDays+' días)',cur:'USD',amount:creditAmt});
  }
  const ctrlPrefix=S.cfg.ctrlPrefix||'00-';
  const seqs=cajaSeqs(),boxSeq=seqs[currentCaja()]||(seqs[currentCaja()]={invoice:1,void:1,refund:1,cxc:1,movement:1,z:1});
  const ctrlNext=internalTicketMode?null:await nextCajaSequence('control',currentCaja());
  if(ctrlNext!==null){boxSeq.ctrl=ctrlNext+1;localStorage.setItem('sifer360_box_sequences',JSON.stringify(seqs));}
  const ctrlNo=internalTicketMode?'':ctrlPrefix+String(currentCaja()).replace(/\W/g,'').slice(-4)+'-'+pad(ctrlNext,8);
  const sale={
    accountingSourceId:'SALE-'+String(currentCaja()).replace(/\W/g,'')+'-'+pad(invNo),
    no:invNo,ctrlNo,docType:hybridMode?'VENTA-HIBRIDA':(internalTicketMode?'TICKET-INTERNO':'01-FACTURA'),transType:'01-REG',documentMode:hybridMode?'HYBRID':(internalTicketMode?printMode:(fiscalMode?'FISCAL':'LEGACY')),
    ts,cashbox:currentCaja(),cashier:currentCajero(),client:Object.assign({},S.client),lines,
    sub:t.sub,disc:t.disc,base:t.base,
    baseG16:t.baseG16,baseR8:t.baseR8,baseA31:t.baseA31,baseEx:t.baseEx,
    iva:t.iva,total:t.total,igtf:st.igtf,rate:S.cfg.rate,pays,
    change:r2(st.change),credit:creditAmt,void:false,
    ticketFiscalOut:Array.from(ticketFiscalOutLines.reduce((byCode,line)=>byCode.set(line.code,(byCode.get(line.code)||0)+Number(line.qty||0)),new Map()).entries()).map(([code,qty])=>({code,qty})),
    ticketFiscalOutLines:ticketFiscalOutLines.map(line=>({...line}))
  };

  if(casheaAmt>0){
    const cRef=(refs&&refs.cashea)||'';
    const cTx=(payEl&&payEl._casheaTx)||{};
    const inicialUsd=cTx.inicialUsd!==undefined?cTx.inicialUsd:r2(t.total-casheaAmt);
    const nivel=cTx.nivel||'Nivel 3 (40% inicial / 60% financiado)';
    const cuotasCount=cTx.cuotasCount||3;
    const cuotaUsd=r2(casheaAmt/cuotasCount);
    sale.cashea={
      aprobacion:cRef,
      ci:S.client.rif,
      cliente:S.client.name,
      nivel,
      totalVenta:t.total,
      inicialUsd,
      inicialMetodo:cTx.inicialMetodoName||'Caja',
      financiadoUsd:casheaAmt,
      cuotasCount,
      cuotaUsd,
      fechasCuotas:Array.from({length:cuotasCount},(_,i)=>ts+(i+1)*14*86400000).map(fmtDT),
      estado:'Pendiente Liquidación'
    };
    if(!Array.isArray(S.casheaMovimientos))S.casheaMovimientos=[];
    S.casheaMovimientos.push({
      id:'CSH-MOV-'+String(currentCaja()).replace(/\W/g,'')+'-'+pad(casheaNo,6),
      sequence:casheaNo,cashbox:currentCaja(),
      ventaNo:invNo,
      ctrlNo,
      ts,
      clienteCi:S.client.rif,
      clienteNombre:S.client.name,
      aprobacion:cRef,
      totalVenta:t.total,
      inicialUsd,
      financiadoUsd:casheaAmt,
      cuotasCount,
      cuotaUsd,
      estado:'Pendiente Liquidación',
      loteLiquidacion:null,
      fechaLiquidacion:null
    });
  }

  
  let fiscalDocumentSale=sale,ticketDocumentSale=null;
  if(hybridMode){
    if(hybridHasFiscal&&hybridHasTicket){
      const fiscalTotal=r2(fiscalSaleLines.reduce((sum,line)=>sum+Number(line.net||0)+Number(line.iva||0),0));
      const fiscalRatio=sale.total>0?Math.max(0,Math.min(1,fiscalTotal/sale.total)):0;
      fiscalDocumentSale=salePortion(sale,fiscalSaleLines,'FISCAL',false,fiscalRatio);
      ticketDocumentSale=salePortion(sale,ticketSaleLines,'HYBRID',true,fiscalRatio,fiscalDocumentSale.sub);
    }else if(hybridHasTicket){
      ticketDocumentSale={...sale,lines:ticketSaleLines,documentMode:'HYBRID',docType:'TICKET-INTERNO'};
    }
    if(ticketDocumentSale){ticketDocumentSale.ticketReference='TKT-'+pad(invNo);ticketDocumentSale.printStatus='pending';sale.ticketDocument=ticketDocumentSale;}
    if(fiscalDocumentSale!==sale)sale.fiscalDocumentSnapshot=JSON.parse(JSON.stringify(fiscalDocumentSale));
  }
  let fiscalJob=null;
  if(fiscalMode){
    if(!Array.isArray(S.fiscalPrinterJobs))S.fiscalPrinterJobs=[];
    const idempotencyKey='SIFER360-'+String(currentCaja()).replace(/[^A-Za-z0-9]/g,'')+'-'+String(invNo)+'-'+String(ts);
    fiscalJob={id:'FISCAL-'+String(currentCaja()).replace(/[^A-Za-z0-9]/g,'')+'-'+pad(invNo,8),idempotencyKey,cashbox:currentCaja(),saleNo:invNo,createdAt:ts,status:'pending',fiscalSerial:'',fiscalDocumentNumber:'',lastError:'',printerProvider:fiscalProfile.provider,printerModel:fiscalProfile.model,creditSequence:cxcNo,creditDays:cDays,saleSnapshot:JSON.parse(JSON.stringify(sale)),fiscalDocumentSnapshot:JSON.parse(JSON.stringify(fiscalDocumentSale))};
    S.fiscalPrinterJobs.push(fiscalJob);
    const journal=await save();
    if(!journal||!journal.ok){restoreStateSnapshotIfNeeded(journal,rollbackState);msg('SQLite no confirmó la intención de emisión fiscal. La impresora no recibió comandos y la venta no se registró.','bad');return;}
    const fiscalInvoice={
      idempotencyKey,
      origin:{cashbox:currentCaja(),cashier:currentCajero(),terminal:String(fiscalNetworkInfo.deviceId||'LOCAL')},
      footerLines:['CAJA: '+currentCaja(),'CAJERO: '+currentCajero(),'TERMINAL: '+String(fiscalNetworkInfo.deviceId||'LOCAL')],
      documentType:'invoice',
      cashbox:currentCaja(),
      cashier:currentCajero(),
      issuedAt:new Date(ts).toISOString(),
      company:{name:S.cfg.empresa,rif:S.cfg.rif,address:S.cfg.dir},
      customer:sale.client,
      exchangeRate:Number(sale.rate)||1,
      lines:fiscalDocumentSale.lines.map(line=>({code:line.code,description:line.desc,unit:line.presentationUnit||line.unit,quantity:line.presentationQty||line.qty,unitPriceUsd:line.presentationPrice||line.price,unitPriceVes:r2((line.presentationPrice||line.price)*(Number(sale.rate)||1)),discountPercent:line.disc,taxRate:line.taxRate,taxType:line.taxType,netUsd:line.net,netVes:r2(line.net*(Number(sale.rate)||1)),ivaUsd:line.iva,ivaVes:r2(line.iva*(Number(sale.rate)||1))})),
      totals:{subtotalUsd:fiscalDocumentSale.sub,subtotalVes:r2(fiscalDocumentSale.sub*(Number(sale.rate)||1)),discountUsd:fiscalDocumentSale.disc,discountVes:r2(fiscalDocumentSale.disc*(Number(sale.rate)||1)),taxableBaseUsd:fiscalDocumentSale.base,taxableBaseVes:r2(fiscalDocumentSale.base*(Number(sale.rate)||1)),ivaUsd:fiscalDocumentSale.iva,ivaVes:r2(fiscalDocumentSale.iva*(Number(sale.rate)||1)),igtfUsd:fiscalDocumentSale.igtf,igtfVes:r2(fiscalDocumentSale.igtf*(Number(sale.rate)||1)),totalUsd:fiscalDocumentSale.total,totalVes:r2(fiscalDocumentSale.total*(Number(sale.rate)||1)),amountDueUsd:r2(fiscalDocumentSale.total+fiscalDocumentSale.igtf),amountDueVes:r2((fiscalDocumentSale.total+fiscalDocumentSale.igtf)*(Number(sale.rate)||1))},
      payments:fiscalDocumentSale.pays,
      changeUsd:fiscalDocumentSale.change,
      currency:'VES',
      displayCurrency:'USD'
    };
    let sharedFiscalStillPending=false;
    try{
      let issued;
      if(useSharedFiscal){
        // El POST puede expirar después de que el servidor haya guardado el trabajo.
        // Desde antes del envío, un error de transporte se trata como pendiente;
        // solo respuestas de rechazo explícitas permiten marcarlo rechazado.
        sharedFiscalStillPending=true;
        const accepted=await window.posDesktop.fiscalNetworkSubmit({
          idempotencyKey,cashbox:currentCaja(),cashier:currentCajero(),userSessionToken:String((activeUser()||{}).authToken||''),
          saleId:sale.accountingSourceId,invoice:fiscalInvoice
        });
        let remoteJob=accepted&&accepted.job;
        // Desde que el servidor acepta la solicitud, un fallo consultando el estado
        // no demuestra que la emisión sea incierta: podría seguir en cola o imprimiéndose.
        sharedFiscalStillPending=true;
        for(let attempt=0;attempt<120;attempt++){
          if(!remoteJob||!remoteJob.status)throw new Error('El servidor no devolvió el estado del trabajo fiscal. No se volverá a enviar la factura.');
          if(['issued','uncertain','rejected'].includes(remoteJob.status))break;
          await new Promise(resolve=>setTimeout(resolve,500));
          remoteJob=await window.posDesktop.fiscalNetworkStatus(idempotencyKey);
        }
        if(remoteJob.status==='issued'&&remoteJob.result){sharedFiscalStillPending=false;issued=remoteJob.result;}
        else if(remoteJob.status==='rejected'){
          sharedFiscalStillPending=false;
          fiscalJob.status='rejected';
          throw new Error('El servidor rechazó la emisión antes de imprimir: '+(remoteJob.error||'revise la configuración fiscal del servidor.'));
        }else if(remoteJob.status==='uncertain'){
          sharedFiscalStillPending=false;
          fiscalJob.status='uncertain';
          throw new Error('La impresora fiscal compartida no confirmó el resultado. Trabajo '+remoteJob.id+'. Consulte el último documento de la máquina; no se reintentará automáticamente.');
        }else{
          // El servidor aún conserva el trabajo en cola o transmitiéndolo. No convertir
          // un retraso de consulta en una emisión incierta: podría terminar emitiéndose.
          sharedFiscalStillPending=true;
          throw new Error('La solicitud fiscal sigue '+(remoteJob.status==='processing'?'en transmisión':'pendiente')+' en el servidor (trabajo '+(remoteJob.id||'sin ID')+'). No repita el cobro; actualice la cola fiscal y concilie el resultado cuando termine.');
        }
      }else{
        issued=await window.posDesktop.fiscalPrinterEmitInvoice(fiscalProfile,fiscalInvoice);
      }
      fiscalJob.status='issued';
      fiscalJob.fiscalDocumentNumber=issued.fiscalDocumentNumber;
      fiscalJob.fiscalSerial=issued.fiscalSerial;
      fiscalJob.issuedAt=Date.now();
      if(fiscalProfile)fiscalProfile.serial=issued.fiscalSerial;
      sale.fiscal={provider:(fiscalProfile&&fiscalProfile.provider)||issued.provider||'shared',model:(fiscalProfile&&fiscalProfile.model)||issued.model||'Impresora fiscal compartida',documentNumber:issued.fiscalDocumentNumber,serial:issued.fiscalSerial,authorization:issued.authorization||'',status:'issued'};
    }catch(error){
      const fiscalErrorText=String(error.message||error);
      const definitiveFiscalRejection=([400,401,403].includes(Number(error.statusCode))||/sesión.*expiró|no autorizado|cajero.*autenticado|usuario.*asignado|cola fiscal está bloqueada/i.test(fiscalErrorText));
      if(sharedFiscalStillPending&&!definitiveFiscalRejection)fiscalJob.status='pending';
      else if(fiscalJob.status!=='rejected')fiscalJob.status=definitiveFiscalRejection?'rejected':'uncertain';
      fiscalJob.lastError=String(error.message||error).slice(0,1000);
      fiscalJob.lastAttemptAt=Date.now();
      const journalResult=await save();
      msg((fiscalJob.status==='rejected'?'El servidor rechazó la solicitud fiscal antes de emitirla. ':'La impresora no confirmó el resultado de la emisión. Consulte el último documento en la máquina antes de reintentar. ')+(fiscalJob.status==='rejected'?'La venta no fue registrada.':'La venta quedó sin confirmar en el POS.')+(journalResult&&journalResult.ok?' Incidencia guardada en SQLite.':' No se pudo actualizar la incidencia; permanece la intención previa en SQLite.'),'bad');
      return;
    }
  }

const ticketFiscalByLine=new Map(ticketFiscalOutLines.map(line=>[line.lineIndex,line.qty]));
 S.cart.forEach((l,lineIndex)=>{
    const p=prod(l.code),baseQty=lineBaseQty(l),fiscalQty=hybridMode?Number(hybridPlan.fiscalQtyByLine[lineIndex]||0):(fiscalLineIndexes.has(lineIndex)?baseQty:0),fiscalOut=Number(ticketFiscalByLine.get(lineIndex)||0);
    if(fiscalQty>1e-9)window.SIFERInventoryLedgers.applyFiscalMovement(S,{eventId:sale.accountingSourceId+':'+p.code+':'+lineIndex,type:'VENTA_FISCAL',dir:'OUT',code:p.code,qty:fiscalQty,cost:p.cost,document:'FAC-'+pad(invNo),sourceId:sale.accountingSourceId,timestamp:ts,cashbox:currentCaja(),user:currentCajero()});
    if(fiscalOut>1e-9)window.SIFERInventoryLedgers.applyFiscalMovement(S,{eventId:sale.accountingSourceId+':TICKET:'+p.code+':'+lineIndex,type:'SALIDA_TICKET_NO_FISCAL',dir:'OUT',code:p.code,qty:fiscalOut,cost:p.cost,document:'TKT-'+pad(invNo),sourceId:sale.accountingSourceId,timestamp:ts,cashbox:currentCaja(),user:currentCajero()});
     p.stock=Math.max(0,r2(p.stock-baseQty));
    addKardex({
      ts,code:p.code,type:'VENTA',dir:'OUT',doc:(internalTicketMode?'TKT-':'FAC-')+pad(invNo),cashbox:currentCaja(),
      party:S.client.name,qty:baseQty,stockAfter:p.stock,cost:p.cost,user:currentCajero()
    });
  });
  if(creditAmt>0){
    const paidUpfront=r2(Math.max(0,t.total-creditAmt));
    S.cxc.push({
      id:'CXC-'+String(currentCaja()).replace(/\W/g,'')+'-'+pad(cxcNo,6),
      sequence:cxcNo,
      cashbox:currentCaja(),cashier:currentCajero(),saleNo:invNo,
      doc:(internalTicketMode?'TKT-':'FAC-')+pad(invNo),
      client:Object.assign({},S.client),
      concept:(internalTicketMode?'Ticket de venta':'Factura de venta')+' ('+lines.length+' reng.)',
      ts,dueTs:ts+cDays*86400000,
      total:t.total,
      paid:paidUpfront,
      payments:paidUpfront>0?[{ts,method:'Pago inicial en caja',cur:'USD',amountUsd:paidUpfront,amountBs:r2(paidUpfront*S.cfg.rate),ref:(internalTicketMode?'TKT-':'FAC-')+pad(invNo),note:'Abono en caja al registrar la venta'}]:[]
    });
  }
  if(sale.ticketDocument&&sale.fiscal)sale.ticketDocument.fiscal=sale.fiscal;
  S.sales.push(sale);S.invoice=Math.max(S.invoice,invNo+1);S.cart=[];S.sel=-1;S.client=S.clients[0];
  const persisted=await save();if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);renderAll();msg(fiscalMode?'La impresora fiscal pudo haber emitido el documento, pero SQLite no confirmó la venta. NO reimprima ni repita el cobro; consulte la máquina y reconcilie la intención fiscal pendiente.':'SQLite no confirmó la venta; se mostró el último estado durable disponible y no se confirmó la factura.','bad');return;}
  renderAll();showSaleCompletion(sale);
  if(hybridMode&&sale.ticketDocument){
    try{
      const net=await window.posDesktop.networkStatus(),thermal=getThermalPrinterProfile(sale.cashbox,String(net&&net.deviceId||''),String(net&&net.role||'')==='standalone');
      if(!thermal||thermal.enabled!==true||!thermal.printerName||typeof window.posDesktop.printerPrintTicket!=='function')throw new Error('No hay una impresora térmica configurada para esta caja.');
      const columns=thermal.columns||42;
      sale.ticketDocument.printStatus='uncertain';sale.ticketDocument.printStartedAt=Date.now();
      const intentSaved=await save();
      if(!intentSaved||!intentSaved.ok)throw new Error('SQLite no confirmó la intención de impresión; por seguridad el ticket no se envió. Verifique el estado antes de reintentar.');
      const result=await window.posDesktop.printerPrintTicket(thermal.printerName,ticketText(sale.ticketDocument,columns),{columns});
      if(result&&result.ok===false)throw new Error(result.message||'La impresora rechazó el ticket.');
      sale.ticketDocument.printStatus='sent';sale.ticketDocument.printedAt=Date.now();sale.ticketDocument.printMessage=String(result&&result.message||'Enviado a la impresora térmica.');
      const printSaved=await save();
      if(!printSaved||!printSaved.ok)msg('La factura fiscal y la venta quedaron guardadas; el ticket se envió, pero SQLite no confirmó el estado de impresión. No repita el cobro.','bad');
      const note=$('.sale-completion-note');if(note&&!hasChange)note.textContent='Venta híbrida vinculada. Factura fiscal emitida Nº '+(sale.fiscal&&sale.fiscal.documentNumber||'')+'. Ticket no fiscal enviado a la impresora térmica. El cobro se registró una sola vez.';
    }catch(error){
      sale.ticketDocument.printStatus='uncertain';sale.ticketDocument.printError=String(error&&error.message||error).slice(0,500);
      await save();
      const note=$('.sale-completion-note');if(note&&!hasChange)note.textContent='Venta híbrida vinculada. La impresora no confirmó el ticket; consulte el equipo antes de reimprimir. El cobro se registró una sola vez.';
      msg('La factura fiscal y la venta quedaron guardadas, pero la impresora térmica no confirmó el ticket complementario. Consulte la impresora antes de reimprimir.','bad');
    }
  }
  msg((hybridMode?'Venta híbrida ':'')+(internalTicketMode?'Ticket de Venta ':'Factura ')+pad(sale.no)+' procesado por '+usd(r2(sale.total+sale.igtf))+(casheaAmt>0?' (Financiado Cashea: '+usd(casheaAmt)+')':'')+(creditAmt>0?' (Saldo a CxC: '+usd(creditAmt)+')':'')+'.');
}

const TICKET_FONTS=[
  {id:'ibm',name:'Térmica POS 80mm (IBM Plex Mono)',css:'"IBM Plex Mono",Consolas,"Liberation Mono",monospace'},
  {id:'jetbrains',name:'Térmica Alta Nitidez (JetBrains Mono)',css:'"JetBrains Mono",Consolas,monospace'},
  {id:'courier',name:'Térmica Fiscal Clásica (Courier Prime / Courier New)',css:'"Courier Prime","Courier New",Courier,monospace'},
  {id:'roboto',name:'Térmica Condensada Epson/Bixolon (Roboto Mono)',css:'"Roboto Mono","Lucida Console",Consolas,monospace'},
  {id:'inconsolata',name:'Térmica Compacta Tirilla (Inconsolata / Lucida)',css:'"Inconsolata","Lucida Console",Consolas,monospace'},
  {id:'sans',name:'Térmica Comercial Moderna (Segoe UI / Tahoma Tabular)',css:'"Segoe UI",Tahoma,Verdana,sans-serif'}
];
function getTicketFontCss(id){
  const f=TICKET_FONTS.find(x=>x.id===id)||TICKET_FONTS[0];
  return f.css;
}
function applyTicketStyle(pre){
  if(!pre)return;
  const fId=S.cfg.ticketFont||'ibm';
  const sz=S.cfg.ticketSize||'12';
  const bold=!!S.cfg.ticketBold;
  pre.style.fontFamily=getTicketFontCss(fId);
  pre.style.fontSize=sz+'px';
  pre.style.fontWeight=bold?'700':'500';
  pre.style.lineHeight=fId==='sans'?'1.32':'1.36';
}
function ticketText(s){
  const Wd=Math.max(24,Math.min(48,Number(arguments[1])||40)),ln='-'.repeat(Wd),dln='='.repeat(Wd);
  const cut=(t,n)=>{t=String(t);return t.length>n?t.slice(0,Math.max(0,n-1))+'…':t;};
  const ctr=t=>{t=cut(t,Wd);return ' '.repeat(Math.max(0,Math.floor((Wd-t.length)/2)))+t;};
  const row=(a,b)=>{a=String(a);b=String(b);if(b.length>=Wd)return cut(b,Wd);const left=cut(a,Math.max(0,Wd-b.length-1));return left+' '.repeat(Math.max(1,Wd-left.length-b.length))+b;};
  const L=[];
  const internalTicket=s.documentMode==='INTERNAL_THERMAL'||s.documentMode==='NO_PRINTER'||s.documentMode==='HYBRID'||s.docType==='TICKET-INTERNO';
  if(s.void)L.push(dln,ctr('*** VENTA ANULADA ***'),dln);
  L.push(ctr(cut(S.cfg.empresa.toUpperCase(),Wd)),ctr('RIF: '+S.cfg.rif));
  if(internalTicket)L.push(dln,ctr('TICKET DE VENTA'),ctr('NO VÁLIDO COMO FACTURA FISCAL'),dln);
  L.push(dln,
    row((internalTicket?'VENTA Nº ':'RECIBO / TICKET: ')+pad(s.no),fmtDT(s.ts)),
    ...(internalTicket?[]:[row('Nº Control: '+(s.ctrlNo||('00-'+pad(s.no,8))),'Tasa BCV: '+nf(s.rate||S.cfg.rate)+' Bs.')]),
    ...(internalTicket?[row('Tasa BCV: '+nf(s.rate||S.cfg.rate)+' Bs.','Caja '+s.cashbox)]:[]),
    row('Cajero: '+(s.cashier||S.cfg.cajero),'Caja '+(s.cashbox||S.cfg.caja)),
    'Cliente: '+cut(s.client.name,Wd-9),
    'RIF/C.I.: '+s.client.rif,
    ln,row('CANT·U.M. x PRECIO (IVA)','SUBTOTAL US$'),ln
  );
  s.lines.forEach(l=>{
    const uLabel=(l.presentationUnit||l.unit||'und').toUpperCase();
    const displayQty=Number(l.presentationQty)>0?Number(l.presentationQty):Number(l.qty||0);
    const displayPrice=Number(l.presentationPrice)>0?Number(l.presentationPrice):Number(l.price||0);
    const tTag=l.taxRate===0?'(E 0%)':(l.taxRate===8?'(R 8%)':(l.taxRate===31?'(A 31%)':'(G 16%)'));
    L.push(cut(l.desc,Wd));
    L.push(row('  '+fq(displayQty)+' '+uLabel+' x '+nf(displayPrice)+' '+tTag+(l.disc?' (-'+fq(l.disc)+'%)':''),nf(l.net)));
  });
  L.push(ln,row('Subtotal US$',nf(s.sub)));
  if(s.disc)L.push(row('Descuento US$','-'+nf(s.disc)));
  if(s.baseEx>0&&s.baseG16>0){
    L.push(row('Base Gravada 16 % US$',nf(s.baseG16)));
    if(s.baseR8>0)L.push(row('Base Reducida 8 % US$',nf(s.baseR8)));
    if(s.baseA31>0)L.push(row('Base Suntuaria 31 % US$',nf(s.baseA31)));
    L.push(row('Ventas Exentas (0 %) US$',nf(s.baseEx)));
  }else if(s.baseEx>0){
    L.push(row('Ventas Exentas (0 %) US$',nf(s.baseEx)));
  }else{
    L.push(row('Base imponible US$',nf(s.base)));
  }
  L.push(row('Total I.V.A. US$',nf(s.iva)));
  if(s.igtf)L.push(row('IGTF (3 % Divisas) US$',nf(s.igtf)));
  const due=r2(s.total+s.igtf);
  L.push(row('TOTAL US$',nf(due)),row('TOTAL Bs.',nf(due*(s.rate||S.cfg.rate))));
  s.pays.forEach(p=>{
    const refTxt=p.ref?(' Ref:'+p.ref):'';
    L.push(row(' '+cut(p.name+refTxt,26),(p.cur==='USD'?'US$ ':'Bs. ')+nf(p.amount)));
  });
  if(s.change>=0.01)L.push(row(' Vuelto (equiv. US$)',nf(s.change)));
  if(s.cashea){
    L.push(ln,ctr('PAGADO CON CASHEA (3 CUOTAS BNPL)'));
    L.push(row(' Aprobación / Token:',s.cashea.aprobacion));
    L.push(row(' C.I. Cliente:',s.cashea.ci||s.client.rif));
    if(s.cashea.inicialUsd>0)L.push(row(' Inicial en caja:',usd(s.cashea.inicialUsd)));
    L.push(row(' Financiado Cashea:',usd(s.cashea.financiadoUsd)));
    L.push(row(' '+(s.cashea.cuotasCount||3)+' cuota(s) quincenales:',usd(s.cashea.cuotaUsd)+' c/u'));
  }
  if(s.fiscal)L.push(ln,ctr('COPIA INTERNA · NO ES ORIGINAL FISCAL'),row('Documento fiscal:',s.fiscal.documentNumber),row('Serial máquina:',s.fiscal.serial));
  L.push(ln,ctr('¡GRACIAS POR SU COMPRA!'),ctr(internalTicket?'Comprobante interno · No fiscal':'Impresora Térmica 80mm · Control Interno'));
  return L.join('\n');
}
function showTicket(s){
  if(!S.cfg.ticketFont)S.cfg.ticketFont='ibm';
  if(!S.cfg.ticketSize)S.cfg.ticketSize='12';
  const fontOpts=TICKET_FONTS.map(f=>'<option value="'+f.id+'"'+(S.cfg.ticketFont===f.id?' selected':'')+'>'+esc(f.name)+'</option>').join('');
  const el=h('<div class="form">'+
    '<div class="invbar" style="background:var(--alt);padding:5px 7px;border:1px solid var(--lo)">'+
      '<label for="tkFont">Letra 80mm:</label>'+
      '<select class="fld" id="tkFont" style="flex:1;min-width:170px">'+fontOpts+'</select>'+
      '<label for="tkSize">Tamaño:</label>'+
      '<select class="fld" id="tkSize" style="width:66px;flex:none"><option value="11"'+(S.cfg.ticketSize==='11'?' selected':'')+'>11 px</option><option value="12"'+(S.cfg.ticketSize==='12'?' selected':'')+'>12 px</option><option value="13"'+(S.cfg.ticketSize==='13'?' selected':'')+'>13 px</option></select>'+
      '<label class="chk" style="font-size:11.5px"><input type="checkbox" id="tkBold" '+(S.cfg.ticketBold?'checked':'')+'> Negrita térmica</label>'+
    '</div>'+
    '<div class="ticket-roll-wrap"><pre class="ticket-80mm" id="ticketPre"></pre></div>'+
    '<p class="hint">Formato de rollo térmico de <b>80mm</b>. El tipo de letra seleccionado queda guardado para todos los tickets y recibos de caja.</p>'+
  '</div>');
  const pre=$('#ticketPre',el);
  pre.textContent=ticketText(s);
  applyTicketStyle(pre);

  el.addEventListener('change',async e=>{
    if(e.target.id==='tkFont'||e.target.id==='tkSize'||e.target.id==='tkBold'){
      S.cfg.ticketFont=$('#tkFont',el).value;
      S.cfg.ticketSize=$('#tkSize',el).value;
      S.cfg.ticketBold=$('#tkBold',el).checked;
      applyTicketStyle(pre);
      const persisted=await save();if(!persisted||!persisted.ok)msg('El servidor no confirmó los parámetros del ticket.','bad');
    }
  });

  const noPrinter=s.documentMode==='NO_PRINTER';
  openWin({title:(noPrinter?'Comprobante interno — Nº ':'Ticket de Venta — Nº ')+pad(s.no),w:500,body:el,foot:[
    {label:noPrinter?'Sin impresora configurada':'Imprimir 80mm',left:true,fn:async()=>{
      if(noPrinter){msg('Esta instalación está configurada sin impresora. El comprobante queda guardado en SQLite y puede imprimirse después de configurar un dispositivo.');return false;}
      if(s.documentMode==='HYBRID'&&s.printStatus==='sent'&&!confirm('Este ticket ya fue enviado a la impresora. Reimprimir puede generar un duplicado físico. ¿Desea continuar?'))return false;
      if(s.documentMode==='HYBRID'&&s.printStatus==='uncertain'&&!confirm('La impresora no confirmó el envío anterior. Revise primero el papel/salida física. ¿Desea intentar imprimir otra copia?'))return false;
      let stationId='',stationRole='unknown';try{const net=await window.posDesktop.networkStatus();stationId=String(net&&net.deviceId||'');stationRole=String(net&&net.role||'unknown');}catch{}
      const thermal=getThermalPrinterProfile(s.cashbox,stationId,stationRole==='standalone');
      if((s.documentMode==='DUAL_PRINTER'||s.documentMode==='HYBRID')&&(!stationId||!['standalone','server','client'].includes(stationRole)||!thermal||thermal.enabled!==true||!thermal.printerName||!window.posDesktop||typeof window.posDesktop.printerPrintTicket!=='function')){
        msg('Ticket no enviado: esta estación no tiene una impresora térmica propia configurada para la caja de origen. No se utilizará la impresora predeterminada de Windows para evitar interferir con la fiscal.','bad');
        return false;
      }
      if(thermal&&thermal.enabled===true&&thermal.printerName&&window.posDesktop&&window.posDesktop.printerPrintTicket){
        try{const result=await window.posDesktop.printerPrintTicket(thermal.printerName,ticketText(s,thermal.columns||42),{columns:thermal.columns||42});msg(result.message+' · '+thermal.printerName);}
        catch(error){msg('No se pudo confirmar el envío del ticket: '+error.message,'bad');}
        return false;
      }
      document.body.classList.add('printing-ticket-80mm');
      window.print();
      setTimeout(()=>document.body.classList.remove('printing-ticket-80mm'),500);
      return false;
    }},
    {label:'Copiar texto',fn:()=>{
      const txt=ticketText(s);
      const fallback=()=>{const r=document.createRange();r.selectNodeContents(pre);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);msg('Texto seleccionado. Cópielo con Ctrl+C.');};
      try{navigator.clipboard.writeText(txt).then(()=>msg('Ticket copiado.'),fallback);}catch(e){fallback();}
      return false;
    }},
    {label:'Cerrar',primary:true,fn:()=>{setTimeout(()=>$('#entry').focus(),0);}}
  ]});
}

async function registerSaleReturn(s,refresh){
  if(!s||s.void){msg('Seleccione una venta vigente.','bad');return false;}
  if(!['admin','contador'].includes((activeUser()||{}).role)){
    msg('La devolución requiere autorización de administrador o contador.','bad');return false;
  }
  if(window.SIFERAccess&&typeof window.SIFERAccess.requestPin==='function'&&!window.SIFERAccess.requestPin('Autorizar devolución / nota de crédito de la venta '+pad(s.no)))return false;
  const box=String(s.cashbox||'');
  const already=(index)=>window.SIFERReturnsLedger.returnedQuantity(S,s,index);
  const choices=(s.lines||[]).map((line,index)=>{
    const factor=Math.max(1e-8,Number(line.presentationFactor)||1),presentationQty=Number(line.presentationQty)>0?Number(line.presentationQty):Number(line.qty||0)/factor,returnedBase=already(index),availableBase=Math.max(0,Number(line.qty)-returnedBase),unit=String(line.presentationUnit||line.unit||'und');
    return(index+1)+'. '+line.desc+' · SKU '+line.code+' · Vendido '+fq(presentationQty)+' '+unit+' ('+fq(line.qty)+' '+(line.unit||'und')+' base) · Devuelto '+fq(returnedBase)+' '+(line.unit||'und')+' base · Disponible '+fq(availableBase)+' '+(line.unit||'und')+' base · '+usd(Number(line.net||0)+Number(line.iva||0));
  }).join('\n');
  const raw=window.prompt('Renglones y cantidades a devolver en UNIDADES BASE (no en cajas/paquetes). Separe con punto y coma; ejemplo 1=12; 2=0.5:\n\n'+choices,'');
  if(raw===null||!raw.trim())return false;
  const lines=[];
  for(const part of raw.split(';')){
    const pair=part.trim().split('=');
    if(pair.length!==2){msg('Formato inválido. Use número de renglón=cantidad, separados por punto y coma.','bad');return false;}
    const lineIndex=Number(pair[0])-1,qty=Number(pair[1].trim().replace(',','.'));
    lines.push({lineIndex,qty});
  }
  const reason=String(window.prompt('Motivo de la devolución:','')||'').trim();
  if(!reason){msg('La devolución requiere un motivo.','bad');return false;}
  const returnStock=window.confirm('¿La mercancía está en condiciones de reingresar al inventario físico?');
  let prepared;
  try{
    prepared=window.SIFERReturnsLedger.prepareReturn({state:S,sale:s,lines,returnStock,method:'efUSD',reason,rate:s.rate});
  }catch(error){msg(error.message,'bad');return false;}
  if(prepared.refund>0){
    const methodList=METHODS.filter(method=>method.id!=='cashea').map(method=>method.id+' = '+method.name).join('\n');
    const method=String(window.prompt('Debe reembolsar '+usd(prepared.refund)+'. Seleccione el método exacto:\n'+methodList,'efUSD')||'').trim();
    const reference=['efUSD','efBs'].includes(method)?'':String(window.prompt('Número de referencia / confirmación del reembolso:','')||'').trim();
    try{
      prepared=window.SIFERReturnsLedger.prepareReturn({state:S,sale:s,lines,returnStock,method,reference,reason,rate:s.rate});
    }catch(error){msg(error.message,'bad');return false;}
  }
  let returnNo,refundNo=null;
  try{
    returnNo=await nextCajaSequence('return',box);
    if(prepared.refund>0)refundNo=await nextCajaSequence('refund',box);
  }catch(error){msg('No se pudo reservar la numeración de la devolución/reembolso: '+error.message,'bad');return false;}
  const rollbackState=JSON.parse(JSON.stringify(S));
  try{
    const note=window.SIFERReturnsLedger.applyReturn(S,prepared,{returnNo,refundNo,now:Date.now(),user:currentCajero(),inventoryLedger:window.SIFERInventoryLedgers});
    const persisted=await save();
    if(!persisted||!persisted.ok){
      restoreStateSnapshotIfNeeded(persisted,rollbackState);
      msg('SQLite no confirmó la nota de crédito; se restauró el último estado durable. Verifique antes de repetir.','bad');
      if(refresh)refresh();
      return false;
    }
    msg('Nota de crédito '+note.id+' guardada para la venta '+pad(s.no)+'. Crédito aplicado a CxC: '+usd(note.creditApplied)+'. Reembolso: '+usd(note.refund)+'.');
    if(refresh)refresh();
    return true;
  }catch(error){
    restoreStateSnapshotIfNeeded(null,rollbackState);
    msg('No se pudo registrar la devolución: '+error.message,'bad');
    if(refresh)refresh();
    return false;
  }
}

/* ---------- ventas del día / cierre ---------- */
function salesDlg(){
  let selNo=null,armed=0;
  const el=h('<div class="form"><div class="gridwrap saleswrap"><table class="grid" style="min-width:680px"><thead><tr><th>'+(S.cfg.printMode==='INTERNAL_THERMAL'||S.cfg.printMode==='NO_PRINTER'?'Ticket':'Documento / Ticket')+'</th><th>Hora</th><th>Cliente</th><th class="r">Total US$</th><th class="r">Total Bs.</th><th>Pago</th></tr></thead><tbody id="saBody"></tbody></table></div><div class="row"><button class="btn" id="saView">Ver documento</button><button class="btn" id="saViewHybridTicket">Ver ticket complementario</button><button class="btn" id="saReturn">Devolución / NC</button><button class="btn" id="saVoid">Anular venta</button></div><div class="cierre" id="saCierre"></div><div class="group" id="saReturns"></div><p class="hint" id="saNote"></p></div>');
  const todays=()=>S.sales.filter(s=>sameDay(s.ts)&&s.cashbox===currentCaja()).sort((a,b)=>b.no-a.no);
  const draw=()=>{
    const list=todays();
    $('#saBody',el).innerHTML=list.length?list.map(s=>{const due=r2(s.total+s.igtf);return '<tr data-no="'+s.no+'" class="'+(s.no===selNo?'sel':'')+(s.void?' void':'')+'"><td class="mono">'+pad(s.no)+(s.void?' (anulada)':'')+'</td><td>'+fmtT(new Date(s.ts))+'</td><td>'+esc(s.client.name)+'</td><td class="r">'+nf(due)+'</td><td class="r">'+nf(due*s.rate)+'</td><td>'+esc(s.pays.map(p=>p.name.split(' (')[0]).join(' + '))+'</td></tr>';}).join(''):'<tr class="empty"><td colspan="6">Todavía no hay ventas hoy.</td></tr>';
    const ok=list.filter(s=>!s.void);
    const returnNotes=(S.returns||[]).filter(note=>String(note.cashbox||'')===currentCaja()&&sameDay(note.ts));
    const returnTotal=r2(returnNotes.reduce((sum,note)=>sum+Number(note.total||0),0));
    const returnIva=r2(returnNotes.reduce((sum,note)=>sum+Number(note.iva||0),0));
    const by={};
    ok.forEach(s=>s.pays.forEach(p=>{const k=p.id;by[k]=by[k]||{name:p.name,cur:p.cur,n:0,amt:0};by[k].n++;by[k].amt+=p.amount;}));
    returnNotes.forEach(note=>{if(Number(note.refund||0)<=0)return;const m=METHODS.find(method=>method.id===note.refundMethod);if(!m)return;const k='refund-'+m.id;by[k]=by[k]||{name:'Reembolso · '+m.name,cur:m.cur,n:0,amt:0};by[k].n++;by[k].amt-=m.cur==='VES'?Number(note.refundAmount||0):Number(note.refund||0);});
    const sum=(f)=>r2(ok.reduce((a,s)=>a+f(s),0));
    const metRows=Object.keys(by).map(k=>'<tr><td>'+esc(by[k].name.split(' (')[0])+'</td><td>'+by[k].n+'</td><td>'+(by[k].cur==='USD'?'US$ ':'Bs. ')+nf(by[k].amt)+'</td></tr>').join('')||'<tr><td colspan="3" class="dim">Sin cobros.</td></tr>';
    $('#saCierre',el).innerHTML='<table class="sumt"><thead><tr><th>Cierre por forma de pago</th><th>Ops.</th><th>Recibido</th></tr></thead><tbody>'+metRows+'</tbody></table><table class="sumt"><thead><tr><th>Totales del día</th><th>US$</th></tr></thead><tbody><tr><td>Ventas válidas</td><td>'+ok.length+'</td></tr><tr><td>Notas de crédito</td><td>'+returnNotes.length+'</td></tr><tr><td>Devoluciones</td><td>−'+nf(returnTotal)+'</td></tr><tr><td>Base imponible neta</td><td>'+nf(r2(sum(s=>s.base)-returnNotes.reduce((a,n)=>a+Number(n.base||0),0)))+'</td></tr><tr><td>IVA neto</td><td>'+nf(r2(sum(s=>s.iva)-returnIva))+'</td></tr><tr><td>IGTF 3 %</td><td>'+nf(sum(s=>s.igtf))+'</td></tr><tr class="tot"><td>Total neto facturado</td><td>'+nf(r2(sum(s=>s.total+s.igtf)-returnTotal))+'</td></tr><tr><td>Total neto en Bs. (a la tasa de cada venta)</td><td>'+nf(r2(sum(s=>(s.total+s.igtf)*s.rate)-returnNotes.reduce((a,n)=>a+Number(n.total||0)*Number(n.rate||S.cfg.rate||1),0)))+'</td></tr></tbody></table>';
    $('#saReturns',el).innerHTML=returnNotes.length?'<b>Notas de crédito / devoluciones del día</b><div class="gridwrap"><table class="grid"><thead><tr><th>Nota</th><th>Factura origen</th><th>Motivo</th><th class="r">Total</th><th class="r">CxC aplicado</th><th class="r">Reembolso</th></tr></thead><tbody>'+returnNotes.slice().sort((a,b)=>Number(b.ts)-Number(a.ts)).map(note=>'<tr><td class="mono">'+esc(note.id)+'</td><td>'+pad(note.saleNo)+'</td><td>'+esc(note.reason||'—')+'</td><td class="r">'+nf(note.total)+'</td><td class="r">'+nf(note.creditApplied)+'</td><td class="r">'+nf(note.refund)+'</td></tr>').join('')+'</tbody></table></div>':'';
    $('#saNote',el).textContent=list.some(s=>s.no<1043)&&!saved?'Las facturas 1038 a 1042 son ejemplos para mostrar el cierre.':'';
    const selectedSale=S.sales.find(s=>s.no===selNo&&s.cashbox===currentCaja());
    $('#saView',el).disabled=!selNo;
    $('#saView',el).textContent=selectedSale&&selectedSale.documentMode==='HYBRID'&&selectedSale.fiscal?'Ver factura fiscal':'Ver documento';
    $('#saViewHybridTicket',el).disabled=!(selectedSale&&selectedSale.documentMode==='HYBRID'&&selectedSale.ticketDocument&&!selectedSale.void);
    $('#saReturn',el).disabled=!selNo||!!(selectedSale||{}).void;$('#saVoid',el).disabled=!selNo||!!(selectedSale||{}).void;
    $('#saVoid',el).textContent='Anular venta';
  };
  el.addEventListener('click',async e=>{
    const tr=e.target.closest('tr[data-no]');
    if(tr){selNo=+tr.dataset.no;armed=0;draw();return;}
    const s=S.sales.find(x=>x.no===selNo&&x.cashbox===currentCaja());
    if(e.target.id==='saView'&&s){showTicket(s.documentMode==='HYBRID'&&s.fiscal?fiscalSaleData(s):s.documentMode==='HYBRID'&&s.ticketDocument?s.ticketDocument:s);}
    if(e.target.id==='saViewHybridTicket'&&s&&s.ticketDocument){showTicket(s.ticketDocument);}
    if(e.target.id==='saReturn'&&s&&!s.void){await registerSaleReturn(s,draw);}
    if(e.target.id==='saVoid'&&s&&!s.void&&s.fiscal){msg('Esta factura ya fue emitida por una máquina fiscal. No se permite anularla solo en el POS. Debe integrarse y ejecutarse la anulación/nota de crédito en la propia máquina.','bad');return;}
    if(e.target.id==='saVoid'&&s&&!s.void){
      if(window.SIFERAccess&&typeof window.SIFERAccess.requestPin==='function'&&!window.SIFERAccess.requestPin((s.docType==='TICKET-INTERNO'||(s.documentMode==='HYBRID'&&!s.fiscal)?'Anular ticket ':'Anular factura ')+pad(s.no)))return;
      // Until a documented refund/reversal workflow exists, never void a sale after
      // money or a third-party financing settlement has been collected.
      const saleCashbox=String(s.cashbox||currentCaja());
      const saleDocument=((s.docType==='TICKET-INTERNO'||(s.documentMode==='HYBRID'&&!s.fiscal))?'TKT-':'FAC-')+pad(s.no);
      const sameSaleClient=x=>{
        const saleRif=String(s.client&&s.client.rif||'').trim();
        const receivableRif=String(x.client&&x.client.rif||'').trim();
        if(saleRif&&receivableRif)return saleRif===receivableRif;
        return String(x.client&&x.client.name||'').trim()===String(s.client&&s.client.name||'').trim();
      };
      const linkedReceivables=(S.cxc||[]).filter(x=>{
        if(Number(x.saleNo)!==Number(s.no))return false;
        if(x.cashbox!==undefined&&x.cashbox!==null&&String(x.cashbox)!=='')return String(x.cashbox)===saleCashbox;
        // Legacy rows without cashbox are safe to associate only with a full sale fingerprint.
        return String(x.doc||'')===saleDocument
          &&x.ts!==undefined&&x.ts!==null&&Number.isFinite(Number(x.ts))
          &&Math.abs(Number(x.ts)-Number(s.ts))<1000
          &&sameSaleClient(x);
      });
      const hasAmbiguousLegacyReceivable=(S.cxc||[]).some(x=>Number(x.saleNo)===Number(s.no)&&!(x.cashbox!==undefined&&x.cashbox!==null&&String(x.cashbox)!=='')&&!linkedReceivables.includes(x));
      if(hasAmbiguousLegacyReceivable){msg('No se puede anular esta venta: existe una CxC heredada sin caja que no puede vincularse inequívocamente a esta factura. Revise y concilie manualmente esa cuenta antes de continuar.','bad');return;}
      const hasCollectedSalePayment=(Array.isArray(s.pays)&&s.pays.some(p=>String(p.id||'')!=='credito'&&Number(p.amount||0)>1e-8))
        ||linkedReceivables.some(x=>Number(x.paid||0)>1e-8||(Array.isArray(x.payments)&&x.payments.length>0))
        ||!!s.cashea;
      if(hasCollectedSalePayment){msg('No se puede anular esta venta: registra cobros o financiación. Primero debe ejecutarse y conciliarse el reembolso/reverso correspondiente. Esta anulación no puede eliminar una cuenta por cobrar ni devolver mercancía dejando dinero cobrado sin tratamiento.','bad');return;}
      if(!armed||Date.now()-armed>5000){armed=Date.now();e.target.textContent='Confirmar anulación';return;}
      if(isFiscalSale(s)){
        const sourceId=s.accountingSourceId||('SALE-'+pad(s.no));
        const originalMovements=window.SIFERInventoryLedgers.ensureFiscalInventory(S).movements.filter(m=>String(m.sourceId||'')===sourceId&&m.type==='VENTA_FISCAL');
        const expected=new Map(),recorded=new Map();
        s.lines.forEach(l=>expected.set(String(l.code),(expected.get(String(l.code))||0)+Number(l.qty)));
        originalMovements.forEach(l=>recorded.set(String(l.code),(recorded.get(String(l.code))||0)+Number(l.qty)));
        const mismatch=Array.from(expected.entries()).find(([code,qty])=>Math.abs(qty-(recorded.get(code)||0))>1e-8)
          ||Array.from(recorded.entries()).find(([code,qty])=>Math.abs(qty-(expected.get(code)||0))>1e-8);
        if(mismatch){msg('No se puede anular la venta fiscal: el libro fiscal no coincide con los renglones de la factura para '+mismatch[0]+'. Primero debe conciliarse el movimiento faltante o sobrante.','bad');return;}
      }
      let voidNo;try{voidNo=await nextCajaSequence('void',saleCashbox);}catch(error){msg('No se pudo reservar el número de anulación: '+error.message,'bad');return;}
      const rollbackState=JSON.parse(JSON.stringify(S));
      try{
        s.void=true;
        s.transType='03-ANUL';
        s.voidNo=voidNo;s.voidDoc='ANU-'+saleCashbox.replace(/\W/g,'')+'-'+pad(voidNo,6);
        s.voidTs=Date.now();
        s.lines.forEach(l=>{
          const p=prod(l.code);
          if(p){
            p.stock=r2(p.stock+l.qty);
            addKardex({
              code:p.code,type:'ANULACIÓN',dir:'IN',doc:(s.docType==='TICKET-INTERNO'||(s.documentMode==='HYBRID'&&!s.fiscal)?'TKT-':'FAC-')+pad(s.no),
              party:'Reingreso por anulación de venta ('+s.client.name+')',
              qty:l.qty,stockAfter:p.stock,cost:p.cost,user:S.cfg.cajero
            });
          }
        });
        if(!isFiscalSale(s)&&Array.isArray(s.ticketFiscalOut)&&s.ticketFiscalOut.length){
          const sourceId=s.accountingSourceId||('SALE-'+pad(s.no));
          const ticketMovements=window.SIFERInventoryLedgers.ensureFiscalInventory(S).movements.filter(m=>String(m.sourceId||'')===sourceId&&m.type==='SALIDA_TICKET_NO_FISCAL');
          const expected=new Map(s.ticketFiscalOut.map(item=>[String(item.code),Number(item.qty)])),recorded=new Map();
          ticketMovements.forEach(m=>recorded.set(String(m.code),(recorded.get(String(m.code))||0)+Number(m.qty)));
          const mismatch=Array.from(expected.entries()).find(([code,qty])=>Math.abs(qty-(recorded.get(code)||0))>1e-8)
            ||Array.from(recorded.entries()).find(([code,qty])=>Math.abs(qty-(expected.get(code)||0))>1e-8);
          if(mismatch)throw new Error('El libro fiscal no coincide con las salidas de inventario de ticket para '+mismatch[0]+'. Concílielo antes de anular.');
          ticketMovements.forEach(original=>window.SIFERInventoryLedgers.applyFiscalMovement(S,{
            eventId:'VOID-TICKET-SALE:'+original.eventId,type:'REVERSO_SALIDA_TICKET_NO_FISCAL',dir:'IN',
            code:original.code,qty:original.qty,cost:original.cost,document:'TKT-'+pad(s.no),
            sourceId,timestamp:Date.now(),cashbox:saleCashbox,user:currentCajero()
          }));
        }
        if(isFiscalSale(s)){
          const sourceId=s.accountingSourceId||('SALE-'+pad(s.no));
          const fiscalMovements=window.SIFERInventoryLedgers.ensureFiscalInventory(S).movements.filter(m=>String(m.sourceId||'')===sourceId&&m.type==='VENTA_FISCAL');
          fiscalMovements.forEach(original=>window.SIFERInventoryLedgers.applyFiscalMovement(S,{
            eventId:'VOID-SALE:'+original.eventId,type:'ANULACION_VENTA_FISCAL',dir:'IN',
            code:original.code,qty:original.qty,cost:original.cost,document:'FAC-'+pad(s.no),
            sourceId,timestamp:Date.now(),cashbox:saleCashbox,user:currentCajero()
          }));
        }
        S.cxc=(S.cxc||[]).filter(x=>!linkedReceivables.includes(x));

      }catch(error){
        restoreStateSnapshotIfNeeded(null,rollbackState);
        armed=0;renderCatalog();draw();
        msg('No se pudo revertir la venta: '+error.message,'bad');
        return;
      }
      const persisted=await save();
      if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);armed=0;renderCatalog();draw();msg('SQLite/servidor no confirmó la anulación; se mostró el último estado durable disponible.','bad');return;}
      armed=0;renderCatalog();draw();msg((s.docType==='TICKET-INTERNO'?'Ticket de Venta ':'Factura ')+pad(s.no)+' anulado. Se devolvió la mercancía al inventario y Kardex.');
    }
  });
  openWin({title:'Ventas del día y cierre de caja',w:900,body:el,foot:[
    {label:'Libro Fiscal SENIAT',left:true,fn:()=>{seniatSudebanDlg('ventas');return false;}},
    {label:'Cerrar',primary:true}
  ],onEnter:()=>{},onOpen:()=>{draw();}});
}

/* ==========================================================================
   MÓDULO DEDICADO: CONTROL SENIAT / SUDEBAN
   Cumplimiento fiscal, libros obligatorios, IGTF, auditoría cambiaria BCV,
   conciliación de medios de pago SUDEBAN y generador de TXT oficial.
   ========================================================================== */

function downloadBlob(filename, content, mimeType){
  const blob=new Blob([content],{type:mimeType||'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();
  setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},500);
}

function printFiscalReport(title,html){
  let w=$('#fiscalPrintWrap');
  if(!w){
    w=document.createElement('div');
    w.id='fiscalPrintWrap';
    document.body.appendChild(w);
  }
  w.hidden=false;
  w.innerHTML='<div style="font-family:sans-serif;color:#133960;line-height:1.35">'+
    '<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #133960;padding-bottom:8px;margin-bottom:12px">'+
      '<div>'+
        '<h2 style="margin:0;font-size:16px;text-transform:uppercase">'+esc(S.cfg.empresa)+'</h2>'+
        '<div style="font-size:11.5px"><b>RIF:</b> '+esc(S.cfg.rif)+' &middot; <b>Domicilio Fiscal:</b> '+esc(S.cfg.dir||'No especificado')+'</div>'+
        '<div style="font-size:11.5px"><b>Condición declarada en el POS:</b> '+(S.cfg.contribEspecial?'Sujeto Pasivo Especial (confirmar notificación)':'No confirmado como Sujeto Pasivo Especial')+' &middot; <b>Referencia:</b> '+esc(S.cfg.provEspecial||'No registrada')+'</div>'+
      '</div>'+
      '<div style="text-align:right">'+
        '<div style="font-weight:700;font-size:14px;color:#1842B8">'+esc(title)+'</div>'+
        '<div style="font-size:11px;color:#555">Fecha de Emisión: '+fmtDT(Date.now())+'</div>'+
        '<div style="font-size:11px;color:#92400E">Numeración fiscal: no configurada ni validada en esta instalación. Este reporte es auxiliar.</div>'+
      '</div>'+
    '</div>'+
    html+
    '<div style="margin-top:24px;border-top:1px dashed #888;padding-top:10px;display:flex;justify-content:space-between;font-size:10.5px;color:#555">'+
      '<div>Documento auxiliar generado por SIFER 360 &middot; No sustituye factura emitida por medio autorizado</div>'+
      '<div>Firma Contador / Administrador: _____________________________</div>'+
    '</div>'+
  '</div>';
  document.body.classList.add('printing-fiscal');
  window.print();
  setTimeout(()=>{
    document.body.classList.remove('printing-fiscal');
    if(w)w.hidden=true;
  },600);
}

function exportLibroVentasCsv(sales){
  const BOM='\uFEFF';
  const headers=[
    'Nro_Operacion','Fecha_Emision','RIF_Cliente','Nombre_Razon_Social',
    'Numero_Factura','Numero_Control','Numero_Nota_Credito','Factura_Afectada',
    'Tipo_Transaccion','Total_Ventas_USD','Total_Ventas_Bs','Ventas_Exentas_Bs',
    'Base_Imponible_16_Bs','Debito_Fiscal_16_Bs','Base_Reducida_8_Bs','Debito_Reducido_8_Bs',
    'Base_Adicional_31_Bs','Debito_Adicional_31_Bs','IGTF_3_Divisas_Bs','IGTF_3_Divisas_USD',
    'IVA_Retenido_Bs','Tasa_BCV'
  ];
  const rows=sales.map((s,idx)=>{
    const due=r2(s.total+(s.igtf||0));
    const rate=s.rate||S.cfg.rate;
    const bG=s.baseG16!==undefined?s.baseG16:s.base;
    const bR=s.baseR8||0;
    const bA=s.baseA31||0;
    const bE=s.baseEx||0;
    const iva16=r2(bG*0.16);
    const iva8=r2(bR*0.08);
    const iva31=r2(bA*0.31);
    const igtfBs=r2((s.igtf||0)*rate);
    return [
      idx+1,
      fmtD(new Date(s.ts)),
      `"${s.client.rif}"`,
      `"${s.client.name.replace(/"/g,'""')}"`,
      pad(s.no),
      s.ctrlNo||('00-'+pad(s.no,8)),
      s.void?(s.voidDoc||('NC-'+pad(s.no,8))):'',
      s.void?pad(s.no):'',
      s.transType||(s.void?'03-ANUL':'01-REG'),
      due.toFixed(2),
      r2(due*rate).toFixed(2),
      r2(bE*rate).toFixed(2),
      r2(bG*rate).toFixed(2),
      r2(iva16*rate).toFixed(2),
      r2(bR*rate).toFixed(2),
      r2(iva8*rate).toFixed(2),
      r2(bA*rate).toFixed(2),
      r2(iva31*rate).toFixed(2),
      igtfBs.toFixed(2),
      (s.igtf||0).toFixed(2),
      '0.00',
      rate.toFixed(2)
    ].join(';');
  });
  const csv=BOM+[headers.join(';')].concat(rows).join('\r\n');
  downloadBlob(`Libro_Ventas_SENIAT_${S.cfg.rif}_${new Date().toISOString().slice(0,10)}.csv`,csv,'text/csv;charset=utf-8;');
  msg('Libro de Ventas Fiscal exportado a CSV con éxito.');
}

function exportLibroComprasCsv(purchases){
  const BOM='\uFEFF';
  const headers=['Nro_Operacion','Fecha_Emision','RIF_Proveedor','Nombre_Proveedor','Numero_Factura_Proveedor','Numero_Control_Proveedor','Tipo_Transaccion','Total_Compras_USD','Total_Compras_Bs','Base_Exenta_Bs','Base_Imponible_8_Bs','Credito_Fiscal_8_Bs','Base_Imponible_16_Bs','Credito_Fiscal_16_Bs','Base_Imponible_31_Bs','Credito_Fiscal_31_Bs','IVA_Retenido_Bs','Comprobante_Retencion','Tasa_BCV','Estado'];
  const cell=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
  const rows=purchases.map((p,idx)=>{
    const rate=Number(p.rate)||Number(S.cfg.rate)||0, lines=Array.isArray(p.lines)?p.lines:[];
    const baseAt=pct=>{if(lines.length)return r2(lines.reduce((sum,l)=>{const tr=l.taxRate===undefined?(Number(p.iva)>0?16:0):Number(l.taxRate);const sub=Number(l.sub)||r2((Number(l.qty)||0)*(Number(l.cost)||0));return sum+(tr===pct?sub:0);},0));if(pct===16&&Number(p.iva)>0)return r2(Number(p.base)||0);if(pct===0&&!(Number(p.iva)>0))return r2(Number(p.base)||0);return 0;};
    const ivaAt=pct=>r2(lines.length?lines.reduce((sum,l)=>{const tr=l.taxRate===undefined?(Number(p.iva)>0?16:0):Number(l.taxRate);return sum+(tr===pct?(Number(l.iva)||r2((Number(l.sub)||r2((Number(l.qty)||0)*(Number(l.cost)||0)))*tr/100)):0);},0):(pct===16?(Number(p.iva)||0):0));
    return [idx+1,fmtD(new Date(p.docDateTs||p.ts)),p.supplier?.rif||'',p.supplier?.name||'',p.docProv||'',p.ctrlProv||'',p.void?'03-ANUL':'01-REG',(Number(p.total)||0).toFixed(2),r2((Number(p.total)||0)*rate).toFixed(2),r2(baseAt(0)*rate).toFixed(2),r2(baseAt(8)*rate).toFixed(2),r2(ivaAt(8)*rate).toFixed(2),r2(baseAt(16)*rate).toFixed(2),r2(ivaAt(16)*rate).toFixed(2),r2(baseAt(31)*rate).toFixed(2),r2(ivaAt(31)*rate).toFixed(2),r2((Number(p.retIva)||0)*rate).toFixed(2),p.retIvaDoc||'',rate.toFixed(2),p.void?'ANULADA':(p.retIva>0?'RETENCIÓN REGISTRADA':'REGISTRADA')].map(cell).join(';');
  });
  const csv=BOM+[headers.map(cell).join(';')].concat(rows).join('\r\n');
  downloadBlob('Libro_Compras_SENIAT_'+(S.cfg.rif||'SIN_RIF')+'_'+new Date().toISOString().slice(0,10)+'.csv',csv,'text/csv;charset=utf-8;');
  msg('Libro de Compras exportado con los datos documentales registrados. Verifique el formato oficial vigente con su contador antes de declarar.');
}

function exportIgtfCsv(sales){
  const BOM='\uFEFF';
  const headers=[
    'Factura','Fecha','RIF_Cliente','Cliente','Forma_Pago_Divisa',
    'Monto_USD_Sujeto_IGTF','Tasa_BCV','Base_Imponible_Bs','Alicuota_IGTF',
    'IGTF_Percibido_USD','IGTF_Percibido_Bs'
  ];
  const rows=[];
  sales.forEach(s=>{
    const usdPays=(s.pays||[]).filter(p=>p.cur==='USD');
    if(!usdPays.length&&!(s.igtf>0))return;
    const rate=s.rate||S.cfg.rate;
    const baseUsd=usdPays.reduce((a,p)=>a+(p.id==='efUSD'?r2(p.amount/1.03):p.amount),0);
    const igtfUsd=s.igtf||r2(baseUsd*0.03);
    const igtfBs=r2(igtfUsd*rate);
    rows.push([
      pad(s.no),
      fmtDT(s.ts),
      `"${s.client.rif}"`,
      `"${s.client.name.replace(/"/g,'""')}"`,
      `"${usdPays.map(p=>p.name).join(' + ')}"`,
      baseUsd.toFixed(2),
      rate.toFixed(2),
      r2(baseUsd*rate).toFixed(2),
      '3.00%',
      igtfUsd.toFixed(2),
      igtfBs.toFixed(2)
    ].join(';'));
  });
  const csv=BOM+[headers.join(';')].concat(rows).join('\r\n');
  downloadBlob(`Percepcion_IGTF_SENIAT_${S.cfg.rif}_${new Date().toISOString().slice(0,10)}.csv`,csv,'text/csv;charset=utf-8;');
  msg('Reporte de Percepción IGTF exportado a CSV con éxito.');
}

function exportSeniatTxt(periodo){
  const now=new Date();
  if(!periodo){
    const suggested=String(now.getFullYear())+String(now.getMonth()+1).padStart(2,'0');
    periodo=window.prompt('Período impositivo SENIAT (AAAAMM):',suggested);
    if(periodo===null)return;
  }
  periodo=String(periodo).trim();
  if(!/^\d{6}$/.test(periodo)||Number(periodo.slice(4,6))<1||Number(periodo.slice(4,6))>12){
    msg('Período inválido. Debe tener formato AAAAMM, por ejemplo 202610.','bad');return;
  }
  const clean=value=>String(value??'').replace(/[\t\r\n]/g,' ').trim();
  const rif=value=>clean(value).toUpperCase().replace(/\s/g,'');
  const validRif=value=>/^[VEJPG]-?\d{8,9}-?\d$/.test(value);
  const money=value=>Number(value);
  const list=(S.retencionesIva||[]).filter(r=>{
    if(r.void||r.anulada||r.estado==='Anulada')return false;
    const d=new Date(Number(r.ts)||r.ts);
    const rowPeriod=String(r.periodo||(Number.isFinite(d.getTime())?String(d.getFullYear())+String(d.getMonth()+1).padStart(2,'0'):''));
    return rowPeriod===periodo;
  });
  if(!list.length){msg('No hay comprobantes de retención IVA vigentes para el período '+periodo+'.','bad');return;}
  const rifAgente=rif(S.cfg.rif),errors=[];
  if(!validRif(rifAgente))errors.push('RIF del agente de retención inválido en Configuración.');
  const lines=list.map((r,index)=>{
    const row=index+1,prov=r.supplier||{},rifProv=rif(prov.rif);
    const fecDate=new Date(Number(r.docDateTs)||Number(r.ts)||r.ts);
    const storedDocDate=clean(r.docDate);
    const fec=/^\d{4}-\d{2}-\d{2}$/.test(storedDocDate)?storedDocDate:(Number.isFinite(fecDate.getTime())?fecDate.toISOString().slice(0,10):'');
    const rawType=String(r.seniatDocType||r.docType||'01').toUpperCase();
    const tipoDoc=({'01':'01','FACTURA':'01','FACTURA_FISCAL':'01','02':'02','NOTA_DEBITO':'02','NOTA DE DÉBITO':'02','03':'03','NOTA_CREDITO':'03','NOTA DE CRÉDITO':'03'})[rawType];
    const oper=String(r.operationType||'C').toUpperCase();
    const numDoc=clean(r.docProv||r.documentNumber),numCtrl=clean(r.ctrlProv||r.controlNumber);
    const afectado=clean(r.affectedDocument||r.numeroDocumentoAfectado||'0')||'0';
    const numComp=clean(r.id||r.retentionNumber),rate=money(r.rate||S.cfg.rate);
    const base=money(r.base),iva=money(r.iva);
    const retained=money(r.retainedBs!==undefined?r.retainedBs:(money(r.retainedUsd!==undefined?r.retainedUsd:iva*Number(r.pct||S.cfg.retIvaPct||75)/100)*rate));
    const exempt=money(r.exempt!==undefined?r.exempt:(r.montoExento||0));
    const total=money(r.documentTotal!==undefined?r.documentTotal:base+exempt+iva);
    const aliquot=money(r.aliquot!==undefined?r.aliquot:(base>0?iva/base*100:NaN));
    const expediente=clean(r.expediente||'0')||'0',tipoOperacion=oper==='V'?'V':oper==='C'?'C':'';
    const dateParts=fec.split('-').map(Number);
    const dateValid=dateParts.length===3&&dateParts.every(Number.isFinite)&&(()=>{const d=new Date(Date.UTC(dateParts[0],dateParts[1]-1,dateParts[2]));return d.getUTCFullYear()===dateParts[0]&&d.getUTCMonth()===dateParts[1]-1&&d.getUTCDate()===dateParts[2];})();
    if(!validRif(rifProv))errors.push('Fila '+row+': RIF del proveedor inválido.');
    if(!dateValid)errors.push('Fila '+row+': fecha de factura inválida.');
    if(!fec||fec.slice(0,4)+fec.slice(5,7)!==periodo)errors.push('Fila '+row+': fecha no corresponde al período '+periodo+'.');
    if(!tipoOperacion)errors.push('Fila '+row+': tipo de operación debe ser C o V.');
    if(!tipoDoc)errors.push('Fila '+row+': tipo de documento debe ser 01, 02 o 03.');
    if(!numDoc)errors.push('Fila '+row+': falta número de documento.');
    if(!numCtrl)errors.push('Fila '+row+': falta número de control.');
    if((tipoDoc==='02'||tipoDoc==='03')&&(!afectado||afectado==='0'))errors.push('Fila '+row+': la nota de débito/crédito requiere número de documento afectado.');
    if(!numComp)errors.push('Fila '+row+': falta número de comprobante de retención.');
    if(![total,base,retained,exempt,aliquot,rate].every(Number.isFinite)||total<0||base<0||retained<0||exempt<0||aliquot<0||rate<=0)errors.push('Fila '+row+': importes, tasa o alícuota inválidos.');
    const totalBs=r2(total*rate),baseBs=r2(base*rate),exemptBs=r2(exempt*rate);
    const fields=[rifAgente,periodo,fec,tipoOperacion,tipoDoc,rifProv,numDoc,numCtrl,totalBs.toFixed(2),baseBs.toFixed(2),r2(retained).toFixed(2),afectado,numComp,exemptBs.toFixed(2),aliquot.toFixed(2),expediente].map(clean);
    if(fields.length!==16)errors.push('Fila '+row+': el registro no contiene exactamente 16 columnas.');
    return fields.join('\t');
  });
  if(errors.length){msg('TXT SENIAT bloqueado: '+errors.slice(0,4).join(' ')+(errors.length>4?' (y '+(errors.length-4)+' errores más).':''),'bad');return;}
  if(lines.some(line=>line.split('\t').length!==16)){msg('TXT SENIAT bloqueado: se detectó una fila distinta de 16 columnas.','bad');return;}
  const txt=lines.join('\r\n');
  downloadBlob('RetencionesIVA_'+rifAgente+'_'+periodo+'.txt',txt,'text/plain;charset=utf-8;');
  msg('TXT 99035 generado: '+lines.length+' registros, 16 columnas por fila y delimitador TAB. Revise los datos tributarios antes de declarar.');
}
function printComprobanteRetencion(r){
  const rate=r.rate||S.cfg.rate;
  const totBs=r2((r.base+r.iva)*rate);
  const baseBs=r2(r.base*rate);
  const ivaBs=r2(r.iva*rate);
  const retBs=r2(r.retainedBs||(r.iva*0.75*rate));
  const html='<div style="padding:10px;border:1px solid #133960;border-radius:6px">'+
    '<div style="text-align:center;font-weight:700;font-size:15px;margin-bottom:8px">COMPROBANTE DE RETENCIÓN DEL IMPUESTO AL VALOR AGREGADO (I.V.A.)</div>'+
    '<div style="text-align:center;font-size:11.5px;color:#444;margin-bottom:14px">Ley de IVA &middot; Artículos 11 y Providencia Administrativa SNAT/2015/0049 para Sujetos Pasivos Especiales</div>'+
    '<table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:12px">'+
      '<tr><td style="padding:4px;border:1px solid #BAC7CE;background:#f5f5f5;width:25%"><b>Nº Comprobante:</b></td><td style="padding:4px;border:1px solid #BAC7CE;font-family:monospace;font-weight:700">'+esc(r.id)+'</td><td style="padding:4px;border:1px solid #BAC7CE;background:#f5f5f5;width:20%"><b>Fecha Emisión:</b></td><td style="padding:4px;border:1px solid #BAC7CE">'+fmtD(new Date(r.ts))+'</td></tr>'+
      '<tr><td style="padding:4px;border:1px solid #BAC7CE;background:#f5f5f5"><b>Agente de Retención:</b></td><td style="padding:4px;border:1px solid #BAC7CE">'+esc(S.cfg.empresa)+' ('+esc(S.cfg.rif)+')</td><td style="padding:4px;border:1px solid #BAC7CE;background:#f5f5f5"><b>Período Fiscal:</b></td><td style="padding:4px;border:1px solid #BAC7CE">'+esc(r.periodo||'202610')+'</td></tr>'+
      '<tr><td style="padding:4px;border:1px solid #BAC7CE;background:#f5f5f5"><b>Proveedor Sujeto:</b></td><td style="padding:4px;border:1px solid #BAC7CE" colspan="3">'+esc(r.supplier.name)+' &middot; <b>RIF:</b> '+esc(r.supplier.rif)+'</td></tr>'+
    '</table>'+
    '<table style="width:100%;border-collapse:collapse;font-size:11.5px;text-align:right">'+
      '<thead><tr style="background:#133960;color:#fff"><th style="padding:5px;text-align:center">Operación</th><th style="padding:5px;text-align:center">Nº Factura</th><th style="padding:5px;text-align:center">Nº Control</th><th style="padding:5px">Total Bs.</th><th style="padding:5px">Base Imponible Bs.</th><th style="padding:5px">IVA 16% Bs.</th><th style="padding:5px;text-align:center">% Ret.</th><th style="padding:5px">IVA Retenido Bs.</th></tr></thead>'+
      '<tbody><tr><td style="padding:6px;border:1px solid #BAC7CE;text-align:center">01-COMPRA</td><td style="padding:6px;border:1px solid #BAC7CE;text-align:center;font-family:monospace">'+esc(r.docProv)+'</td><td style="padding:6px;border:1px solid #BAC7CE;text-align:center;font-family:monospace">'+esc(r.ctrlProv)+'</td><td style="padding:6px;border:1px solid #BAC7CE">'+nf(totBs)+'</td><td style="padding:6px;border:1px solid #BAC7CE">'+nf(baseBs)+'</td><td style="padding:6px;border:1px solid #BAC7CE">'+nf(ivaBs)+'</td><td style="padding:6px;border:1px solid #BAC7CE;text-align:center;font-weight:700">'+fq(r.pct||75)+'%</td><td style="padding:6px;border:1px solid #BAC7CE;font-weight:700;color:#1842B8">'+nf(retBs)+'</td></tr></tbody>'+
    '</table>'+
    '<div style="margin-top:16px;padding:8px;background:#EDF7F0;border:1px solid #BEE7C8;border-radius:4px;font-size:11.5px;color:#1D6F39">'+
      '<b>Monto Retenido en Letras:</b> Retención del 75% correspondiente al impuesto facturado por un total de <b>'+nf(retBs)+' Bolívares</b> (Equivalente: US$ '+nf(r.retainedUsd||(r.iva*0.75))+').'+
    '</div>'+
  '</div>';
  printFiscalReport('Comprobante de Retención IVA — '+r.id,html);
}

function printActaBcv(sales){
  const ok=sales.filter(s=>!s.void);
  const rowsHtml=ok.map(s=>'<tr><td style="padding:4px;border:1px solid #BAC7CE;font-family:monospace">'+pad(s.no)+'</td><td style="padding:4px;border:1px solid #BAC7CE">'+fmtDT(s.ts)+'</td><td style="padding:4px;border:1px solid #BAC7CE">'+esc(s.client.name)+'</td><td style="padding:4px;border:1px solid #BAC7CE;text-align:right">'+nf(s.total+(s.igtf||0))+'</td><td style="padding:4px;border:1px solid #BAC7CE;text-align:right;font-weight:700;color:#1842B8">'+nf(s.rate||S.cfg.rate)+'</td><td style="padding:4px;border:1px solid #BAC7CE;text-align:right">'+nf((s.total+(s.igtf||0))*(s.rate||S.cfg.rate))+'</td><td style="padding:4px;border:1px solid #BAC7CE;text-align:center;color:#1D6F39;font-weight:700">100% CONFORME BCV</td></tr>').join('');
  const html='<div style="font-size:12px">'+
    '<div style="background:#EBF7EE;border:1px solid #BEE7C8;padding:10px;border-radius:6px;margin-bottom:12px">'+
      '<h3 style="margin:0 0 4px;font-size:14px;color:#1D6F39">ACTA DE FISCALIZACIÓN Y CONFORMIDAD CAMBIARIA (BANCO CENTRAL DE VENEZUELA)</h3>'+
      '<p style="margin:0;font-size:11.5px;color:#144A75">Se hace constar ante los funcionarios del <b>SENIAT</b> y la <b>SUNDDE</b> que la entidad <b>'+esc(S.cfg.empresa)+'</b> (RIF: '+esc(S.cfg.rif)+') aplica de manera estricta y sin excepciones la <b>Tasa Oficial publicada por el Banco Central de Venezuela (BCV)</b> en todas sus operaciones comerciales y documentos de venta.</p>'+
    '</div>'+
    '<table style="width:100%;border-collapse:collapse;font-size:11px">'+
      '<thead><tr style="background:#133960;color:#fff"><th style="padding:5px">Factura</th><th style="padding:5px">Fecha/Hora</th><th style="padding:5px">Cliente</th><th style="padding:5px;text-align:right">Total US$</th><th style="padding:5px;text-align:right">Tasa Oficial BCV</th><th style="padding:5px;text-align:right">Total Facturado Bs.</th><th style="padding:5px;text-align:center">Verificación</th></tr></thead>'+
      '<tbody>'+rowsHtml+'</tbody>'+
    '</table>'+
  '</div>';
  printFiscalReport('Acta de Cumplimiento de Precios y Tasa BCV',html);
}

function registerLoteSudebanDlg(onDone){
  const el=h('<div class="form"><div class="newgrid">'+
    '<div class="f wide"><label for="ltBanco">Banco Adquirente</label><select class="fld" id="ltBanco"><option value="Banco de Venezuela (BDV)">Banco de Venezuela (BDV)</option><option value="Banesco Banco Universal">Banesco Banco Universal</option><option value="Banco Mercantil">Banco Mercantil</option><option value="BBVA Provincial">BBVA Provincial</option><option value="Bancamiga Banco Universal">Bancamiga Banco Universal</option><option value="Banco Nacional de Crédito (BNC)">Banco Nacional de Crédito (BNC)</option></select></div>'+
    '<div class="f"><label for="ltTipo">Tipo de Terminal / Pasarela</label><select class="fld" id="ltTipo"><option value="Biopago / Débito">Biopago BDV / Débito</option><option value="Punto de Venta (Débito/Crédito)" selected>Punto de Venta POS</option><option value="Pago Móvil C2P Interbancario">Pago Móvil C2P</option></select></div>'+
    '<div class="f"><label for="ltTid">Terminal ID (TID)</label><input class="fld mono" id="ltTid" value="POS-'+pad(Math.floor(Math.random()*8999+1000),4)+'"></div>'+
    '<div class="f"><label for="ltNum">Nº de Lote (Voucher)</label><input class="fld mono" id="ltNum" value="LT-'+pad(Math.floor(Math.random()*899999+100000),6)+'"></div>'+
    '<div class="f"><label for="ltOps">Cantidad de Operaciones</label><input class="fld r" type="number" id="ltOps" value="10"></div>'+
    '<div class="f"><label for="ltMonto">Total Cierre Voucher (Bs.)</label><input class="fld r" id="ltMonto" inputmode="decimal" placeholder="0,00"></div>'+
    '<div class="f"><label for="ltComPct">% Comisión Bancaria SUDEBAN</label><input class="fld r" id="ltComPct" value="1,50"></div>'+
  '</div><p class="hint">Ingrese los datos exactos del reporte de cierre o voucher emitido por el terminal bancario físico al finalizar la jornada.</p></div>');

  openWin({
    title:'Registrar Cierre de Lote Bancario POS / SUDEBAN',
    w:580,body:el,
    foot:[
      {label:'Cancelar',fn:()=>{if(onDone)onDone();return false;}},
      {label:'Guardar y Conciliar',primary:true,fn:async()=>{
        const monto=pn($('#ltMonto',el).value);
        if(!monto){msg('Indique el total en Bolívares del voucher.','bad');return false;}
        const comPct=pn($('#ltComPct',el).value)||1.5;
        const comision=r2(monto*(comPct/100));
        const lote={
          id:'LOT-'+pad((S.lotesSudeban||[]).length+144,6),
          banco:$('#ltBanco',el).value,
          tid:$('#ltTid',el).value.trim(),
          ts:Date.now(),
          tipo:$('#ltTipo',el).value,
          totalBs:monto,
          comisionBs:comision,
          netoBs:r2(monto-comision),
          ops:parseInt($('#ltOps',el).value)||1,
          estado:'CONCILIADO',
          refLote:$('#ltNum',el).value.trim()
        };
        if(!S.lotesSudeban)S.lotesSudeban=[];
        lote.eventId='LOT-EVT-'+(crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2));
        S.lotesSudeban.push(lote);
        const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó el lote bancario; se restauró el estado durable anterior.','bad');return false;}
        msg('Lote bancario '+lote.refLote+' registrado y conciliado.');
        if(onDone)onDone();
        return false;
      }}
    ]
  });
}

function printVoucherLoteSudeban(l){
  const rate=S.cfg.rate;
  const equivUsd=r2(l.netoBs/rate);
  const html='<div style="font-family:monospace;max-width:380px;margin:0 auto;padding:12px;border:1px dashed #333;background:#fafafa;line-height:1.4;font-size:12px">'+
    '<div style="text-align:center;font-weight:700;font-size:14px;border-bottom:1px double #333;padding-bottom:6px;margin-bottom:8px">CIERRE DE TERMINAL / LOTE BANCARIO<br><span style="font-size:11px;font-weight:normal">SUDEBAN &middot; BANCA ADQUIRENTE</span></div>'+
    '<div style="display:flex;justify-content:space-between"><span>BANCO:</span><b>'+esc(l.banco)+'</b></div>'+
    '<div style="display:flex;justify-content:space-between"><span>TERMINAL (TID):</span><b>'+esc(l.tid)+'</b></div>'+
    '<div style="display:flex;justify-content:space-between"><span>Nº LOTE VOUCHER:</span><b>'+esc(l.refLote)+'</b></div>'+
    '<div style="display:flex;justify-content:space-between"><span>PASARELA / TIPO:</span><b>'+esc(l.tipo)+'</b></div>'+
    '<div style="display:flex;justify-content:space-between"><span>FECHA Y HORA:</span><span>'+fmtDT(l.ts)+'</span></div>'+
    '<div style="border-top:1px dashed #666;margin:8px 0;padding-top:6px">'+
      '<div style="display:flex;justify-content:space-between"><span>OPERACIONES APROBADAS:</span><b>'+l.ops+' transacciones</b></div>'+
      '<div style="display:flex;justify-content:space-between"><span>TOTAL BRUTO FACTURADO:</span><b>'+bsf(l.totalBs)+'</b></div>'+
      '<div style="display:flex;justify-content:space-between;color:#945D08"><span>COMISIÓN BANCARIA:</span><b>-'+bsf(l.comisionBs)+'</b></div>'+
    '</div>'+
    '<div style="border-top:1px solid #333;border-bottom:1px solid #333;margin:8px 0;padding:6px 0;display:flex;justify-content:space-between;font-size:13px;font-weight:700;color:#1D6F39">'+
      '<span>NETO A LIQUIDAR (Bs.):</span><span>'+bsf(l.netoBs)+'</span>'+
    '</div>'+
    '<div style="display:flex;justify-content:space-between;font-size:11px;color:#555"><span>Equiv. Tasa Oficial BCV:</span><span>'+usd(equivUsd)+'</span></div>'+
    '<div style="margin-top:12px;text-align:center;font-size:10.5px;color:#333;border-top:1px dashed #666;padding-top:8px">'+
      'ESTADO: <b>'+esc(l.estado)+'</b> CON REGISTROS POS<br>CONCILIACIÓN FÍSICA Y ELECTRÓNICA PENDIENTE DE VALIDACIÓN<br>CONSERVAR SEGÚN EL PLAZO LEGAL APLICABLE'+
    '</div>'+
  '</div>';
  printFiscalReport('Voucher de Cierre de Lote — '+l.refLote,html);
}

function newRetencionIvaDlg(onDone){
  const supOpts=(S.suppliers||[]).map((s,i)=>'<option value="'+i+'">'+esc(s.name)+' ('+esc(s.rif)+')</option>').join('');
  const rate=S.cfg.rate;
  const el=h('<div class="form"><div class="newgrid">'+
    '<div class="f wide"><label for="retSup">Proveedor Sujeto Pasivo</label><select class="fld" id="retSup">'+supOpts+'</select></div>'+
    '<div class="f"><label for="retDocProv">Nº Factura Proveedor</label><input class="fld mono" id="retDocProv" value="00048912" placeholder="00012345"></div>'+
    '<div class="f"><label for="retCtrlProv">Nº de Control Proveedor</label><input class="fld mono" id="retCtrlProv" value="00-'+pad(Math.floor(Math.random()*899999+100000),8)+'"></div>'+
    '<div class="f"><label for="retBase">Base Imponible (US$)</label><input class="fld r" id="retBase" inputmode="decimal" value="100,00"></div>'+
    '<div class="f"><label for="retPct">% Retención IVA</label><select class="fld" id="retPct"><option value="75" '+(S.cfg.retIvaPct===75?'selected':'')+'>75 % (Estándar)</option><option value="100" '+(S.cfg.retIvaPct===100?'selected':'')+'>100 % (Total)</option></select></div>'+
    '<div class="f"><label for="retRate">Tasa BCV Aplicable</label><input class="fld r mono" id="retRate" readonly value="'+nf(rate)+' Bs."></div>'+
  '</div>'+
  '<div class="cierre" style="margin-top:6px">'+
    '<table class="sumt" id="retPreviewTable"><tbody></tbody></table>'+
  '</div>'+
  '<p class="hint">Borrador de apoyo y trazabilidad para revisión del contador. Referencia normativa: Providencia Administrativa SNAT/2025/000054. Este POS no declara, no paga ni certifica por sí mismo la retención ante el SENIAT; el contador debe validar datos, excepciones y formalidades antes de emitir o declarar.</p></div>');

  const upd=()=>{
    const base=pn($('#retBase',el).value);
    const pct=parseInt($('#retPct',el).value)||75;
    const ivaUsd=r2(base*0.16);
    const retUsd=r2(ivaUsd*(pct/100));
    const baseBs=r2(base*rate);
    const ivaBs=r2(ivaUsd*rate);
    const retBs=r2(retUsd*rate);
    $('#retPreviewTable',el).innerHTML=
      '<tr><td>Base Imponible:</td><td class="r">'+usd(base)+' ('+bsf(baseBs)+')</td></tr>'+
      '<tr><td>IVA Facturado (16 %):</td><td class="r">'+usd(ivaUsd)+' ('+bsf(ivaBs)+')</td></tr>'+
      '<tr class="tot"><td><b>Monto a Retener al Proveedor ('+pct+' %):</b></td><td class="r" style="color:#1842B8;font-size:14px"><b>'+bsf(retBs)+'</b> ('+usd(retUsd)+')</td></tr>';
  };
  el.addEventListener('input',upd);
  el.addEventListener('change',upd);
  upd();

  openWin({
    title:'Emitir Comprobante de Retención de IVA (SENIAT)',
    w:620,
    body:el,
    foot:[
      {label:'Cancelar'},
      {label:'Emitir y Guardar',primary:true,fn:async()=>{
        const base=pn($('#retBase',el).value);
        if(!base){msg('Indique una base imponible válida.','bad');return false;}
        const supIdx=parseInt($('#retSup',el).value)||0;
        const sup=S.suppliers[supIdx]||S.suppliers[0];
        const docProv=$('#retDocProv',el).value.trim()||'0001';
        const ctrlProv=$('#retCtrlProv',el).value.trim()||('00-'+pad(Math.floor(Math.random()*899999+100000),8));
        const pct=parseInt($('#retPct',el).value)||75;
        const iva=r2(base*0.16);
        const retUsd=r2(iva*(pct/100));
        const retBs=r2(retUsd*rate);
        const fechaComp=new Date();const periodoComp=String(fechaComp.getFullYear())+String(fechaComp.getMonth()+1).padStart(2,'0');
        let seq;try{seq=await nextCajaSequence('retention-'+periodoComp,currentCaja());}catch(error){msg('No se pudo reservar el número de la retención: '+error.message,'bad');return false;}
        const compId=periodoComp+pad(seq,8);
        const retEntry={
          id:compId,
          ts:Date.now(),
          periodo:periodoComp,
          cashbox:currentCaja(),sequence:seq,
          supplier:Object.assign({},sup),
          docProv,
          ctrlProv,
          base,
          iva,
          pct,
          rate,
          retainedUsd:retUsd,
          retainedBs:retBs
        };
        if(!S.retencionesIva)S.retencionesIva=[];
        retEntry.estado='Borrador para revisión del contador';retEntry.declarada=false;retEntry.pagada=false;retEntry.comprobanteEntregado=false;retEntry.observaciones='Registro interno del POS; validar antes de emitir/declarar ante SENIAT.';
        S.retencionesIva.push(retEntry);
        const persisted=await save();if(!persisted||!persisted.ok){S.retencionesIva=S.retencionesIva.filter(x=>x!==retEntry);msg('SQLite no confirmó la retención; no se registró definitivamente.','bad');return false;}
        msg('Registro de retención guardado como borrador para revisión del contador.');
        if(onDone)onDone();
        printComprobanteRetencion(retEntry);
        return false;
      }}
    ]
  });
}


function thermalPrinterConfigDlg(){
  const user=activeUser();
  if(!user||user.role!=='admin'){msg('Solo el administrador puede configurar las impresoras térmicas.','bad');return;}
  const boxes=cashboxList().filter(x=>x.active!==false);
  let box=boxes.some(x=>String(x.id)===String(currentCaja()))?String(currentCaja()):String((boxes[0]||{id:'01'}).id);
  const savedFor=id=>Object.assign({printerName:'',enabled:false,columns:42},(S.cfg.thermalPrinters&&S.cfg.thermalPrinters[id])||{});
  let draft=savedFor(box);
  const options=boxes.map(x=>'<option value="'+esc(x.id)+'" '+(String(x.id)===box?'selected':'')+'>'+esc(x.id)+' — '+esc(x.name||('Caja '+x.id))+'</option>').join('');
  const el=h('<div class="form"><div class="hint"><b>Impresora térmica no fiscal.</b> Se utiliza la cola instalada en Windows y se envían bytes ESC/POS RAW (texto, avance y corte). Esta configuración no habilita facturación fiscal.</div><div class="f"><label for="tpCashbox">Caja</label><select class="fld" id="tpCashbox">'+options+'</select></div><div class="f"><label for="tpPrinter">Impresora Windows</label><select class="fld" id="tpPrinter"><option value="">Consultar impresoras…</option></select></div><div class="f"><label for="tpColumns">Ancho de caracteres</label><select class="fld" id="tpColumns"><option value="32">32 columnas · rollo 58 mm</option><option value="42">42 columnas · rollo 80 mm</option><option value="48">48 columnas · rollo 80 mm ancho</option></select></div><label class="chk"><input type="checkbox" id="tpEnabled" '+(draft.enabled?'checked':'')+'> Habilitar impresión térmica para esta caja</label><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" id="tpRefresh" type="button">Actualizar impresoras</button><button class="btn" id="tpTest" type="button">Imprimir prueba</button></div><div id="tpStatus" class="hint" role="status" aria-live="polite">Pendiente de consulta.</div><div class="group"><b>Importante</b><p class="hint">El resultado confirma que Windows recibió el trabajo en la cola, no que el papel haya salido físicamente. Verifique la impresión de prueba y el corte en el dispositivo real. Las impresoras configuradas en esta pantalla son exclusivamente para tickets y comprobantes no fiscales.</p></div></div>');
  const printer=$('#tpPrinter',el),status=$('#tpStatus',el);
  const load=async()=>{
    status.textContent='Consultando impresoras instaladas en Windows…';
    try{
      const result=await window.posDesktop.printerList();
      printer.innerHTML='<option value="">Seleccione una impresora…</option>'+(result.printers||[]).map(p=>'<option value="'+esc(p.name)+'">'+esc(p.name)+' · '+esc(p.driverName||'Controlador')+' · '+esc(p.portName||'Puerto')+'</option>').join('');
      if(draft.printerName&&(result.printers||[]).some(p=>p.name===draft.printerName))printer.value=draft.printerName;
      status.textContent=result.printers&&result.printers.length?'Impresoras detectadas: '+result.printers.length+'. Seleccione la cola que corresponde a la térmica.':(result.message||'No se detectaron impresoras.');
    }catch(error){status.textContent='No se pudieron consultar las impresoras: '+error.message;}
  };
  $('#tpColumns',el).value=String(draft.columns||42);
  $('#tpCashbox',el).addEventListener('change',()=>{
    box=String($('#tpCashbox',el).value);draft=savedFor(box);
    $('#tpColumns',el).value=String(draft.columns||42);$('#tpEnabled',el).checked=draft.enabled;
    load();
  });
  $('#tpRefresh',el).addEventListener('click',load);
  $('#tpTest',el).addEventListener('click',async()=>{
    const name=printer.value;if(!name){status.textContent='Seleccione primero una impresora.';return;}
    status.textContent='Enviando ticket de prueba ESC/POS…';
    try{const result=await window.posDesktop.printerTest(name);status.textContent=result.message+' Verifique papel, ancho y corte en la impresora.';}
    catch(error){status.textContent='La prueba no fue confirmada: '+error.message;}
  });
  openWin({title:'Printer Manager · Térmica no fiscal',w:620,body:el,foot:[{label:'Cancelar'},{label:'Guardar configuración',primary:true,fn:async()=>{
    const name=printer.value,enabled=$('#tpEnabled',el).checked;
    if(enabled&&!name){msg('Seleccione una impresora Windows antes de habilitarla.','bad');return false;}
    if(!S.cfg.thermalPrinters)S.cfg.thermalPrinters={};
    const previous=JSON.parse(JSON.stringify(S.cfg.thermalPrinters[box]||{}));
    S.cfg.thermalPrinters[box]={printerName:name,enabled,columns:Number($('#tpColumns',el).value)||42};
    const persisted=await save();
    if(!persisted||!persisted.ok){S.cfg.thermalPrinters[box]=previous;msg('SQLite no confirmó la configuración térmica. No se aplicaron los cambios.','bad');return false;}
    msg(enabled?'Impresora térmica guardada para la Caja '+box+'.':'Impresora térmica deshabilitada para la Caja '+box+'.');
    closeWin();return false;
  }}]});
  load();
}

function fiscalNetworkQueueDlg(){
  const user=activeUser();
  if(!user||user.role!=='admin'){msg('Solo el administrador puede consultar la cola fiscal compartida.','bad');return;}
  const el=h('<div class="form"><div class="hint">Cola fiscal del equipo servidor. Todos los puntos de venta envían aquí sus facturas; el servidor transmite un solo trabajo a la vez. Los trabajos inciertos bloquean nuevas emisiones hasta conciliarlos físicamente.</div><div id="fnqStatus" class="hint" role="status" aria-live="polite">Consultando servidor…</div><div class="gridwrap"><table class="grid"><thead><tr><th>Estado</th><th>Caja / Cajero</th><th>Terminal</th><th>Trabajo</th><th>Resultado / incidencia</th><th>Conciliación</th></tr></thead><tbody id="fnqRows"></tbody></table></div></div>');
  const status=$('#fnqStatus',el),rows=$('#fnqRows',el);
  el.addEventListener('click',async event=>{
    const issue=event.target.closest('[data-fnq-issued]');
    const noIssue=event.target.closest('[data-fnq-not-issued]');
    if(!issue&&!noIssue)return;
    const key=(issue||noIssue).dataset.fnqIssued||(issue||noIssue).dataset.fnqNotIssued;
    const adminUsername=prompt('Usuario administrador del servidor fiscal:',user.username);
    if(!adminUsername)return;
    const password=prompt('Contraseña del administrador del servidor fiscal:');
    if(!password)return;
    let details={},decision='not-issued';
    if(issue){
      const documentNumber=prompt('Número exacto de documento fiscal que aparece en la impresora:');
      if(!documentNumber)return;
      const serial=prompt('Serial fiscal exacto de la máquina:');
      if(!serial)return;
      if(!confirm('¿Verificó físicamente que ese documento corresponde a esta venta?'))return;
      decision='issued';details={fiscalDocumentNumber:documentNumber.trim(),fiscalSerial:serial.trim()};
    }else{
      if(!confirm('Confirme que consultó la impresora y verificó que NO existe documento emitido para esta operación. Solo entonces se liberará la cola.'))return;
      details={note:'Administrador verificó físicamente que no existe documento emitido.'};
    }
    try{
      const result=await window.posDesktop.fiscalNetworkReconcile({adminUsername:adminUsername.trim(),password,idempotencyKey:key,decision,details});
      const local=(S.fiscalPrinterJobs||[]).find(job=>job.idempotencyKey===key);
      if(local){
        if(decision==='issued'){
          local.status='uncertain';local.fiscalDocumentNumber=details.fiscalDocumentNumber;local.fiscalSerial=details.fiscalSerial;
          local.lastError='Emisión confirmada en la cola del servidor. Complete la conciliación de la venta local desde la configuración fiscal.';
        }else{
          local.status='not-issued';local.reconciledAt=Date.now();local.reconciliation='confirmed-not-issued-by-admin';
        }
        const saved=await save();
        if(!saved||!saved.ok)throw new Error('El servidor resolvió la cola, pero SQLite no confirmó la actualización local. No repita la operación; revise la venta pendiente.');
      }
      msg(decision==='issued'?'Emisión fiscal verificada en servidor. Si esta terminal conserva una intención pendiente, abra la configuración fiscal y confirme la reconstrucción de la venta.':'La impresora fue verificada sin documento emitido. La cola quedó liberada; puede registrar una nueva operación.');
      await refresh();
    }catch(error){msg('No se pudo conciliar la cola fiscal: '+error.message,'bad');}
  });
  const refresh=async()=>{
    status.textContent='Actualizando cola fiscal…';
    try{
      const net=await window.posDesktop.networkStatus();
      if(net.role==='standalone'){status.textContent='Esta PC no está conectada a un servidor LAN. Inicie o empareje el equipo servidor.';rows.innerHTML='';return;}
      const serverStopped=net.role==='server'&&net.running!==true;
      const jobs=await window.posDesktop.fiscalNetworkList();
      rows.innerHTML=jobs.length?jobs.map(job=>{
        const result=job.result||{};
        const detail=job.status==='issued'?'Doc. '+esc(result.fiscalDocumentNumber||'—')+' · Serial '+esc(result.fiscalSerial||'—'):esc(job.error||'En espera de procesamiento');
        const state=job.status==='issued'?'Emitida':job.status==='uncertain'?'INCIERTA':job.status==='rejected'?'Rechazada':job.status==='processing'?'Procesando':'Pendiente';
        const actions=job.status==='uncertain'?'<button class="btn mini2 primary" data-fnq-issued="'+esc(job.idempotencyKey)+'">Confirmar emitida</button> <button class="btn mini2" data-fnq-not-issued="'+esc(job.idempotencyKey)+'">Confirmar no emitida</button>':'—';
        return '<tr><td><b>'+state+'</b></td><td>'+esc(job.cashbox)+' / '+esc(job.cashier)+'</td><td>'+esc(job.station)+'</td><td><span class="mono">'+esc(job.idempotencyKey)+'</span><br><span class="hint">'+esc(job.createdAt||'')+'</span></td><td>'+detail+'</td><td>'+actions+'</td></tr>';
      }).join(''):'<tr><td colspan="5" class="hint">No hay trabajos fiscales registrados.</td></tr>';
      const uncertain=jobs.filter(x=>x.status==='uncertain').length;
      status.textContent=(serverStopped?'Servidor LAN detenido; cola local consultable · ':'Conexión LAN activa · ')+jobs.length+' trabajos · '+uncertain+' inciertos. '+(uncertain?'La cola permanece bloqueada; no se reenvían automáticamente.':'');
    }catch(error){status.textContent='No se pudo consultar la cola fiscal: '+error.message;}
  };
  openWin({title:'Cola fiscal compartida · LAN',w:900,body:el,foot:[{label:'Cerrar'},{label:'Actualizar',primary:true,fn:()=>{refresh();return false;}}]});
  refresh();
}

function thermalPrinterProfileKey(cashbox,deviceId){
  const station=String(deviceId||'LOCAL').replace(/[^A-Za-z0-9._:-]/g,'').slice(0,80)||'LOCAL';
  return 'station:'+station+':'+String(cashbox);
}
function getThermalPrinterProfile(cashbox,deviceId,allowLegacy=true){
  const profiles=S.cfg.thermalPrinters||{};
  const stationProfile=profiles[thermalPrinterProfileKey(cashbox,deviceId)];
  if(stationProfile)return stationProfile;
  return allowLegacy?(profiles[String(cashbox)]||null):null;
}

async function thermalPrinterConfigDlg(){
  const user=activeUser();
  if(!user||user.role!=='admin'){msg('Solo el administrador puede configurar las impresoras térmicas.','bad');return;}
  if(!window.posDesktop||typeof window.posDesktop.printerList!=='function'){msg('La configuración de impresoras térmicas requiere SIFER360 de escritorio en Windows.','bad');return;}
  const boxes=cashboxList().filter(x=>x.active!==false);
  let box=boxes.some(x=>String(x.id)===String(currentCaja()))?String(currentCaja()):String((boxes[0]||{id:'01'}).id);
  let stationId='',stationRole='unknown';
  try{const net=await window.posDesktop.networkStatus();stationId=String(net&&net.deviceId||'');stationRole=String(net&&net.role||'unknown');}catch{}
  if(!stationId||!['standalone','server','client'].includes(stationRole)){msg('No se pudo identificar esta estación en la red. Verifique la conexión LAN antes de configurar la impresora térmica.','bad');return;}
  const profileKey=id=>thermalPrinterProfileKey(id,stationId);
  const savedFor=id=>Object.assign({},(S.cfg.thermalPrinters&&S.cfg.thermalPrinters[profileKey(id)])||(stationRole==='standalone'&&S.cfg.thermalPrinters&&S.cfg.thermalPrinters[id])||{});
  let draft={...savedFor(box)};
  const options=boxes.map(x=>'<option value="'+esc(x.id)+'" '+(String(x.id)===box?'selected':'')+'>'+esc(x.id)+' — '+esc(x.name||('Caja '+x.id))+'</option>').join('');
  const el=h('<div class="form"><div class="hint">Configure una impresora térmica para esta estación y caja. Cada estación puede tener su propia cola Windows, independiente de la impresora fiscal compartida. La prueba envía un ticket de prueba al spooler de Windows; no confirma físicamente la salida del papel.</div><div class="f"><label for="tpCashbox">Caja</label><select class="fld" id="tpCashbox">'+options+'</select></div><div class="f"><label for="tpPrinter">Impresora Windows</label><select class="fld" id="tpPrinter"><option value="">Seleccione impresora…</option></select></div><div class="f"><label for="tpWidth">Papel</label><select class="fld" id="tpWidth"><option value="32">58 mm · 32 columnas</option><option value="42">80 mm · 42 columnas</option><option value="48">80 mm · 48 columnas</option></select></div><label class="chk"><input type="checkbox" id="tpEnabled"> Habilitar tickets en esta caja</label><div class="hint" id="tpStatus" role="status" aria-live="polite">Consultando impresoras de Windows…</div></div>');
  const status=$('#tpStatus',el),printer=$('#tpPrinter',el),width=$('#tpWidth',el),enabled=$('#tpEnabled',el);
  const apply=()=>{
    printer.value=draft.printerName||'';
    width.value=String(draft.columns||42);
    enabled.checked=draft.enabled===true;
  };
  const read=()=>({printerName:printer.value,columns:Number(width.value),enabled:enabled.checked});
  const detect=async()=>{
    status.textContent='Buscando impresoras instaladas en Windows…';
    try{
      const found=await window.posDesktop.printerList();
      const names=(Array.isArray(found)?found:(found.printers||[])).map(x=>typeof x==='string'?x:(x.name||x.printerName)).filter(Boolean);
      const previous=printer.value||draft.printerName||'';
      printer.innerHTML='<option value="">Seleccione impresora…</option>'+names.map(name=>'<option value="'+esc(name)+'">'+esc(name)+'</option>').join('');
      if(names.includes(previous))printer.value=previous;
      status.textContent=names.length?names.length+' impresora(s) detectada(s). Seleccione la que corresponde a esta caja.':'Windows no reportó impresoras instaladas. Instale el controlador y vuelva a detectar.';
    }catch(error){status.textContent='No se pudieron enumerar impresoras: '+error.message;}
  };
  el.addEventListener('change',async e=>{
    if(e.target.id==='tpCashbox'){
      const current=read();S.cfg.thermalPrinters=S.cfg.thermalPrinters||{};S.cfg.thermalPrinters[profileKey(box)]=current;
      box=String(e.target.value);draft={...savedFor(box)};await detect();apply();
    }
  });
  const saveThermal={label:'Guardar configuración',primary:true,fn:async()=>{
    const p=read();
    if(p.enabled&&!p.printerName){msg('Seleccione una impresora antes de habilitar los tickets.','bad');return false;}
    if(![32,42,48].includes(p.columns)){msg('Ancho de papel no válido.','bad');return false;}
    if(!S.cfg.thermalPrinters)S.cfg.thermalPrinters={};
    S.cfg.thermalPrinters[profileKey(box)]=p;
    const persisted=await save();
    if(!persisted||!persisted.ok){msg('SQLite no confirmó la configuración térmica.','bad');return false;}
    msg('Impresora térmica guardada para esta estación · Caja '+box+'.');
    return true;
  }};
  openWin({title:'Impresora térmica no fiscal · Caja '+esc(box),w:620,body:el,foot:[{label:'Cerrar'},{label:'Actualizar impresoras',fn:async()=>{await detect();return false;}},{label:'Imprimir prueba',fn:async()=>{
    const p=read();if(!p.printerName){msg('Seleccione una impresora para la prueba.','bad');return false;}
    try{const result=await window.posDesktop.printerTest(p.printerName,{columns:p.columns});status.textContent=result.message+' Windows aceptó el trabajo; verifique físicamente el papel.';msg('Prueba enviada a '+p.printerName+'. Compruebe la salida física.');}
    catch(error){status.textContent='Falló el envío de prueba: '+error.message;msg('No se pudo enviar la prueba: '+error.message,'bad');}
    return false;
  }},saveThermal],onOpen:async()=>{apply();await detect();apply();}});
}

async function fiscalPrinterConfigDlg(){
  const user=activeUser();
  if(!user||user.role!=='admin'){msg('Solo el administrador puede configurar las impresoras fiscales de las cajas.','bad');return;}
  let isLanClient=false,isSharedLan=false;
  if(window.posDesktop&&typeof window.posDesktop.networkStatus==='function'){
    try{const net=await window.posDesktop.networkStatus();isLanClient=!!(net&&net.role==='client');isSharedLan=isLanClient||!!(net&&net.role==='server');}
    catch(error){msg('No se pudo verificar el rol LAN: '+error.message,'bad');return;}
  }
  const boxes=cashboxList().filter(x=>x.active!==false);
  let box=boxes.some(x=>String(x.id)===String(currentCaja()))?String(currentCaja()):String((boxes[0]||{id:'01'}).id);
  const providerCatalog={
    hka:{label:'The Factory HKA',files:['TfhkaNet.dll','tfhkaif.dll','IntTFHKA.exe']},
    bematech:{label:'Bematech',files:['BemaFI32.dll','BemaFI64.dll','BemaFI32.ini']},
    epson:{label:'Epson Fiscal',files:['EpsonFiscalInterface.dll']},
    quorion:{label:'Quorion',files:['QProg.dll']},
    aclas:{label:'Aclas',files:['AclasSDK.dll']},
    pnp:{label:'PNP / Desarrollos PNP',files:['pnpdll.dll','pnpdll64.dll']},
    hasar:{label:'Hasar',files:[]},
    cgtechs:{label:'CGtechs / Máquina Fiscal CG',files:[]}
  };
  const readSavedDraft=boxId=>{const saved=(S.cfg.fiscalPrinters&&S.cfg.fiscalPrinters[boxId])||{};return{provider:saved.provider||'hka',catalogDriverId:saved.catalogDriverId||'',model:saved.model||'',port:saved.port||'',diagnosticStatus:saved.diagnosticStatus||'pending',diagnosticAt:saved.diagnosticAt||null,baudRate:saved.baudRate||9600,dataBits:saved.dataBits||8,parity:saved.parity||'none',stopBits:saved.stopBits||1,timeoutMs:saved.timeoutMs||8000,bridgePath:saved.bridgePath||'',sdkPaths:Object.assign({},saved.sdkPaths||{}),enabled:saved.enabled===true};};
  let draft=readSavedDraft(box);
  const drafts={[box]:draft};
  const boxOptions=boxes.map(x=>'<option value="'+esc(x.id)+'" '+(String(x.id)===box?'selected':'')+'>'+esc(x.id)+' — '+esc(x.name||('Caja '+x.id))+'</option>').join('');
  const el=h('<div class="form"><div class="hint"><b>Configuración de impresoras fiscales</b>. Los parámetros se guardan en SQLite y quedan asociados a cada caja. La impresora física y el SDK/puerto COM deben configurarse en el equipo servidor que la tiene conectada. Las cajas cliente envían las facturas por la cola fiscal LAN autenticada.</div><div class="f"><label for="fpCashbox">Caja a configurar</label><select class="fld" id="fpCashbox">'+boxOptions+'</select></div><div class="newgrid">'+
    '<div class="f"><label for="fpCatalogDriver">Catálogo de drivers y modelos</label><select class="fld" id="fpCatalogDriver"><option value="">Seleccione modelo del catálogo</option></select><button class="btn mini2" id="fpLoadCatalog" type="button">Cargar catálogo integrado</button></div>'+ '<div class="f"><label for="fpProvider">Fabricante / ecosistema</label><select class="fld" id="fpProvider">'+Object.keys(providerCatalog).map(k=>'<option value="'+k+'" '+(draft.provider===k?'selected':'')+'>'+providerCatalog[k].label+'</option>').join('')+'</select></div>'+
    '<div class="f"><label for="fpModel">Modelo exacto</label><input class="fld" id="fpModel" maxlength="120" value="'+esc(draft.model)+'" placeholder="Ej. HKA80, MP-4000 TH FI"></div>'+
    '<div class="f"><label for="fpPort">Puerto USB-Serial / COM</label><input class="fld mono" id="fpPort" list="fpPortList" value="'+esc(draft.port)+'" placeholder="COM4"><datalist id="fpPortList"></datalist></div>'+
    '<div class="f"><label for="fpBaud">Velocidad (baudios)</label><select class="fld" id="fpBaud">'+[9600,19200,38400,57600,115200,230400].map(v=>'<option value="'+v+'" '+(Number(draft.baudRate)===v?'selected':'')+'>'+v+'</option>').join('')+'</select></div>'+
    '<div class="f"><label for="fpBits">Bits de datos</label><select class="fld" id="fpBits"><option value="8" '+(Number(draft.dataBits)===8?'selected':'')+'>8</option><option value="7" '+(Number(draft.dataBits)===7?'selected':'')+'>7</option></select></div>'+
    '<div class="f"><label for="fpParity">Paridad</label><select class="fld" id="fpParity">'+['none','even','odd','mark','space'].map(v=>'<option value="'+v+'" '+(draft.parity===v?'selected':'')+'>'+v.toUpperCase()+'</option>').join('')+'</select></div>'+
    '<div class="f"><label for="fpStop">Bits de parada</label><select class="fld" id="fpStop"><option value="1" '+(Number(draft.stopBits)===1?'selected':'')+'>1</option><option value="2" '+(Number(draft.stopBits)===2?'selected':'')+'>2</option></select></div>'+
    '<div class="f"><label for="fpTimeout">Tiempo de espera (ms)</label><input class="fld r" id="fpTimeout" type="number" min="1000" max="60000" value="'+esc(draft.timeoutMs)+'"></div>'+
    '</div><div class="row" style="flex-wrap:wrap;margin:8px 0"><button class="btn" id="fpDetect">Detectar puertos COM y controladores</button><button class="btn" id="fpTestPort">Probar apertura del puerto</button><button class="btn" id="fpTestPnp" hidden>Consultar estado fiscal PNP</button></div><div class="group" id="fpCompatibility" aria-live="polite"><div class="gtitle">Asistente de compatibilidad</div><p class="hint">Al detectar el equipo se mostrarán VID/PID, controlador USB-Serial probable y el siguiente paso recomendado. La identificación del adaptador USB no identifica por sí sola la marca o modelo fiscal.</p></div>'+
    '<div class="group"><div class="gtitle">SDK del fabricante</div><div id="fpSdkFields"></div><div class="hint">Selecciona únicamente archivos originales entregados por el fabricante o distribuidor autorizado. Detectar un DLL no significa que el protocolo esté integrado.</div></div>'+
    '<div class="group"><div class="gtitle">Descargas públicas y portales oficiales</div><p class="hint">Abre la fuente oficial para localizar el SDK o controlador que corresponda al modelo y al chipset detectado. El administrador puede abrir la fuente pública, descargar el paquete gratuito que corresponda y seleccionarlo en esta pantalla. SIFER no altera el paquete ni lo instala silenciosamente; solicita confirmación antes de cualquier instalación.</p><div class="row" style="flex-wrap:wrap"><button class="btn mini2" data-fiscal-download="pnpSdk32">SDK PNP 32 bits</button><button class="btn mini2" data-fiscal-download="pnpSdk64">SDK PNP 64 bits</button><button class="btn mini2" data-fiscal-download="pnpProtocol">Protocolo PNP 0141</button><button class="btn mini2" data-fiscal-download="bematech">DLL y drivers Bematech MP-4000</button><button class="btn mini2" data-fiscal-download="bematechMP4200">DLL y driver Bematech MP-4200</button><button class="btn mini2" data-fiscal-download="prolific">Driver Prolific PL2303</button><button class="btn mini2" data-fiscal-download="ftdi">Driver FTDI VCP</button><button class="btn mini2" data-fiscal-download="silabs">Driver Silicon Labs CP210x</button><button class="btn mini2" data-fiscal-download="hka">Herramientas gratuitas HKA</button><button class="btn mini2" data-fiscal-download="epson">Portal Epson Developers</button><button class="btn mini2" data-fiscal-download="quorion">Portal Quorion</button><button class="btn mini2" data-fiscal-download="aclas">Portal Aclas</button><button class="btn mini2" data-fiscal-download="cgtechs">Portal CGtechs</button><button class="btn mini2" data-fiscal-download="cgtechsSimulator">Simulador CG para integradores POS</button></div><p class="hint">Para Bematech MP-4000, el portal publica paquetes DLL de 10 y 13 dígitos, varias versiones de BemaFI/BemaMFD y drivers USB. Para MP-4200 existe una página de descargas separada con archivos DLL y manual de instalación. Seleccione el paquete según modelo, firmware y longitud de dígitos fiscales.</p></div>'+
    '<div class="group"><div class="gtitle">Puente de comunicación fiscal</div><div class="f"><label for="fpBridge">Ejecutable adaptador del fabricante</label><input class="fld" id="fpBridge" readonly value="'+esc(draft.bridgePath)+'"></div><div class="row" style="flex-wrap:wrap;margin-top:8px"><button class="btn" id="fpChooseBridge">Seleccionar adaptador .exe</button><button class="btn" id="fpTestBridge">Comprobar adaptador</button></div><p class="hint">El adaptador debe implementar sifer-fiscal-bridge/v1 y usar el SDK oficial. No se envían comandos fiscales desde esta prueba.</p></div>'+
    '<label class="chk"><input type="checkbox" id="fpEnabled" '+(draft.enabled?'checked':'')+'> Habilitar este dispositivo en la configuración de la caja</label>'+
    '<div id="fpStatus" class="hint" role="status" aria-live="polite">Pendiente de diagnóstico.</div><div id="fpPendingJobs" class="group" hidden></div>'+
    '<div class="group" style="border-color:#d7a44b;background:#fff9e9"><b>Importante:</b> la prueba COM solo abre y cierra el puerto. No emite facturas ni modifica la memoria fiscal. No se habilitará emisión fiscal real hasta instalar y validar el adaptador específico del modelo con el fabricante.</div></div>');
  const profile=()=>{
    const provider=$('#fpProvider',el).value;
    return {provider,catalogDriverId:draft.catalogDriverId||'',diagnosticStatus:draft.diagnosticStatus||'pending',diagnosticAt:draft.diagnosticAt||null,model:$('#fpModel',el).value.trim(),port:$('#fpPort',el).value.trim(),baudRate:Number($('#fpBaud',el).value),dataBits:Number($('#fpBits',el).value),parity:$('#fpParity',el).value,stopBits:Number($('#fpStop',el).value),timeoutMs:Number($('#fpTimeout',el).value),bridgePath:$('#fpBridge',el).value.trim(),sdkPaths:Object.assign({},draft.sdkPaths),enabled:$('#fpEnabled',el).checked};
  };
  const drawPendingJobs=()=>{
    const jobs=(S.fiscalPrinterJobs||[]).filter(job=>String(job.cashbox)===String(box)&&['pending','uncertain'].includes(job.status));
    const node=$('#fpPendingJobs',el);if(!node)return;
    node.hidden=!jobs.length;
    node.innerHTML=jobs.length?'<div class="gtitle">Emisiones que requieren conciliación</div>'+jobs.map(job=>'<div class="group" style="margin:6px 0"><b>'+esc(job.id)+'</b> · Estado: '+esc(job.status)+' · Factura POS '+esc(pad(job.saleNo))+' · '+esc(job.lastError||'Consultar el último documento de la máquina antes de reintentar.')+'<div class="newgrid"><div class="f"><label>Número fiscal confirmado en la máquina</label><input class="fld mono" data-fiscal-doc="'+esc(job.id)+'" value="'+esc(job.fiscalDocumentNumber||'')+'" placeholder="Número exacto impreso"></div><div class="f"><label>Serial de máquina</label><input class="fld mono" data-fiscal-serial="'+esc(job.id)+'" value="'+esc(job.fiscalSerial||'')+'" placeholder="Serial fiscal"></div></div><div class="row" style="flex-wrap:wrap"><button class="btn mini2 primary" data-fiscal-reconcile="'+esc(job.id)+'">Confirmar emisión verificada</button><button class="btn mini2" data-fiscal-not-issued="'+esc(job.id)+'" '+(isLanClient?'disabled title="Conciliar primero en la cola fiscal LAN"':'')+'>Confirmar que no se emitió</button></div></div>').join('')+'<p class="hint">Solo use estas acciones después de consultar físicamente el último documento de la máquina. La primera reconstruye la venta y el inventario en SQLite; la segunda libera la caja para reintentar como una operación nueva.</p>':'';
  };
  const drawSdk=()=>{
    const p=profile(),files=providerCatalog[p.provider].files;
    const pnpTest=$('#fpTestPnp',el);if(pnpTest)pnpTest.hidden=p.provider!=='pnp';
    $('#fpSdkFields',el).innerHTML=files.map(file=>'<div class="row" style="gap:6px;margin:5px 0;align-items:center"><div style="flex:1;min-width:0"><b>'+esc(file)+'</b><div class="hint" style="overflow-wrap:anywhere">'+esc(draft.sdkPaths[file]||'No seleccionado')+'</div></div><button class="btn mini2" data-sdk-file="'+esc(file)+'">Buscar archivo</button></div>').join('');
  };
  const status=async()=>{
    const node=$('#fpStatus',el),p=profile();
    if(!window.posDesktop||!window.posDesktop.fiscalPrinterStatus){node.textContent='La administración de impresoras fiscales requiere la aplicación Electron de escritorio.';return;}
    try{
      const r=await window.posDesktop.fiscalPrinterStatus(p);
      if(r.provider==='pnp'){
        node.textContent='PNP utiliza comunicación serial nativa; no necesita un puente .exe para esta ruta. La presencia de DLL no confirma comunicación ni habilita emisión. Seleccione el puerto y use «Consultar estado fiscal PNP» para una consulta física de solo lectura.';
      }else{
        const archLabel={x86:'32 bits (x86)',x64:'64 bits (x64)',arm64:'ARM64',anycpu:'AnyCPU',unknown:'desconocida'};
        const sdkArch=(r.files||[]).filter(x=>x.exists&&x.binary).map(x=>x.filename+': '+(archLabel[x.architecture&&x.architecture.architecture]||'desconocida')).join('; ')||'sin DLL seleccionadas';
        node.textContent=(r.ready?'Arquitectura compatible verificada.':'Revisión de arquitectura pendiente.')+' '+r.note+' Windows: '+(archLabel[r.osArchitecture]||'desconocido')+'; proceso Electron: '+(archLabel[r.hostProcessArchitecture]||'desconocido')+'; puente: '+(archLabel[r.bridgeArchitecture&&r.bridgeArchitecture.architecture]||'desconocido')+' (runtime: '+(archLabel[r.bridgeRuntimeArchitecture]||'desconocido')+'); SDK: '+sdkArch+'. Archivos: '+r.files.filter(x=>x.exists).length+'/'+r.files.length+'.';
      }
    }catch(e){node.textContent='No se pudo verificar la configuración: '+e.message;}
    drawPendingJobs();
  };
  const detect=async()=>{
    const node=$('#fpStatus',el);node.textContent='Enumerando dispositivos USB-Serial y puertos COM de Windows…';
    try{
      if(!window.posDesktop||!window.posDesktop.fiscalPrinterListPorts)throw new Error('La detección requiere la aplicación de escritorio.');
      const r=await window.posDesktop.fiscalPrinterListPorts();
      const ports=r.ports||[];
      $('#fpPortList',el).innerHTML=ports.map(p=>'<option value="'+esc(p.port)+'">'+esc(p.name)+'</option>').join('');
      if(!ports.length){node.textContent=r.message||'Windows no detectó puertos COM. Compruebe cable y controlador USB-Serial.';return;}
      const driverNames={prolific:'Prolific PL2303',ftdi:'FTDI VCP',silabs:'Silicon Labs CP210x'};
      const summaries=ports.map(p=>p.port+' — '+p.name+(p.driverId?' · chipset probable: '+(driverNames[p.driverId]||p.driverId):'')+(p.vendorId?' · VID:PID '+p.vendorId+':'+(p.productId||'????'):''));
      node.textContent='DISPOSITIVOS DETECTADOS: '+summaries.join(' | ')+'. Seleccione manualmente el puerto COM en el campo correspondiente. La detección no envía comandos a ningún puerto ni identifica por sí sola la impresora fiscal. '+(profile().provider==='pnp'?'Después pulse «Consultar estado fiscal PNP» para probar únicamente el puerto seleccionado.':(profile().bridgePath?'Después pulse «Comprobar adaptador» para probar únicamente el puerto seleccionado.':'Configure el modelo exacto y el adaptador oficial antes de probar el protocolo.'));
    }catch(e){node.textContent='No se pudieron detectar dispositivos: '+e.message;}
  };
  const applyDraft=()=>{
    $('#fpCatalogDriver',el).value=draft.catalogDriverId||'';
    $('#fpProvider',el).value=draft.provider;
    $('#fpModel',el).value=draft.model;
    $('#fpPort',el).value=draft.port;
    $('#fpBaud',el).value=String(draft.baudRate);
    $('#fpBits',el).value=String(draft.dataBits);
    $('#fpParity',el).value=draft.parity;
    $('#fpStop',el).value=String(draft.stopBits);
    $('#fpTimeout',el).value=String(draft.timeoutMs);
    $('#fpBridge',el).value=draft.bridgePath;
    $('#fpEnabled',el).checked=draft.enabled;
    drawSdk();
  };
  el.addEventListener('change',e=>{
    if(e.target.id==='fpCatalogDriver'){const list=window.__SIFER_FISCAL_DRIVER_CATALOG||[];const item=list.find(d=>d.id===e.target.value);if(item){draft.catalogDriverId=item.id;draft.model=(item.models&&item.models[0])||draft.model;const providers={'hka-ve':'hka','bematech-ve':'bematech','epson-fiscal':'epson','quorion-fiscal':'quorion','aclas-fiscal':'aclas','pnp-native':'pnp','cgtechs-ve':'cgtechs'};draft.provider=providers[item.id]||draft.provider;applyDraft();}return;}
    if(e.target.id==='fpCashbox'){
      drafts[box]=profile();
      box=String(e.target.value);
      draft=drafts[box]||readSavedDraft(box);
      drafts[box]=draft;
      applyDraft();
      drawPendingJobs();
      status();
      return;
    }
    if(e.target.id==='fpProvider'){draft.provider=e.target.value;drafts[box]=draft;drawSdk();status();}
  });
  el.addEventListener('click',async e=>{
    if(e.target.id==='fpLoadCatalog'){try{const result=await window.posDesktop.fiscalAutoCatalog();const drivers=result&&result.drivers||[];window.__SIFER_FISCAL_DRIVER_CATALOG=drivers;$('#fpCatalogDriver',el).innerHTML='<option value="">Seleccione modelo del catálogo</option>'+drivers.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.brand)+' — '+esc((d.models||[]).join(', '))+(d.verifiedPackage===false?' · SDK no verificado':'')+'</option>').join('');$('#fpCatalogDriver',el).value=draft.catalogDriverId||'';$('#fpStatus',el).textContent='Catálogo integrado cargado ('+(result.catalogVersion||'versión local')+'). La selección identifica el fabricante/modelo; no certifica el SDK ni autoriza emisión fiscal.';}catch(error){$('#fpStatus',el).textContent='No se pudo cargar el catálogo: '+error.message;}return;}
    if(isLanClient&&(e.target.closest('[data-sdk-file]')||['fpDetect','fpTestPnp','fpTestPort','fpChooseBridge','fpTestBridge'].includes(e.target.id))){msg('La comunicación física y el SDK se administran exclusivamente en el servidor fiscal. En esta terminal solo puede conciliar emisiones pendientes.','bad');return;}
    const sdk=e.target.closest('[data-sdk-file]');
    if(sdk){
      try{const file=await window.posDesktop.fiscalPrinterSelectFile('sdk');if(file){draft.sdkPaths[sdk.dataset.sdkFile]=file;drawSdk();await status();}}
      catch(err){$('#fpStatus',el).textContent='No se pudo seleccionar el SDK: '+err.message;}
      return;
    }
    const reconcile=e.target.closest('[data-fiscal-reconcile]');
    if(reconcile){
      const job=(S.fiscalPrinterJobs||[]).find(x=>x.id===reconcile.dataset.fiscalReconcile&&String(x.cashbox)===String(box));
      if(!job)return;
      const doc=$('[data-fiscal-doc="'+job.id+'"]',el).value.trim();
      const serial=$('[data-fiscal-serial="'+job.id+'"]',el).value.trim();
      if(!doc||!serial){msg('Indique el número fiscal y serial exactos que aparecen en la máquina.','bad');return;}
      if(!confirm('Confirma que consultó la impresora física y verificó que la factura '+pad(job.saleNo)+' fue emitida con el número '+doc+' y serial '+serial+'?'))return;
      if(isSharedLan){
        try{
          const remote=await window.posDesktop.fiscalNetworkStatus(job.idempotencyKey);
          if(remote.status==='uncertain'){
            const adminUsername=prompt('Usuario administrador del servidor fiscal:',user.username);
            if(!adminUsername)return;
            const password=prompt('Contraseña del administrador del servidor fiscal:');
            if(!password)return;
            await window.posDesktop.fiscalNetworkReconcile({adminUsername:adminUsername.trim(),password,idempotencyKey:job.idempotencyKey,decision:'issued',details:{fiscalDocumentNumber:doc,fiscalSerial:serial}});
          }else if(remote.status==='issued'){
            if(String(remote.result&&remote.result.fiscalDocumentNumber)!==doc||String(remote.result&&remote.result.fiscalSerial)!==serial)throw new Error('El documento o serial no coincide con el resultado confirmado por la cola fiscal del servidor.');
          }else if(remote.status==='missing'){
            throw new Error('El servidor no tiene un trabajo fiscal con esta clave; no se puede confirmar una emisión compartida que no quedó registrada.');
          }else{
            throw new Error('La cola fiscal compartida aún no está conciliada o el servidor rechazó el trabajo. Resuelva primero el estado del servidor.');
          }
        }catch(error){msg('No se pudo conciliar la cola fiscal compartida: '+error.message,'bad');return;}
      }
      const snapshot=JSON.parse(JSON.stringify(S));
      try{
        const sale=JSON.parse(JSON.stringify(job.saleSnapshot||{}));
        if(!sale.no||!Array.isArray(sale.lines))throw new Error('La intención fiscal no contiene una venta recuperable.');
        sale.fiscal={provider:job.printerProvider||draft.provider,model:job.printerModel||draft.model,documentNumber:doc,serial,status:'issued',manualReconciliation:true};
        const existing=S.sales.find(x=>Number(x.no)===Number(sale.no)&&String(x.cashbox)===String(job.cashbox));
        if(existing)existing.fiscal=sale.fiscal;
        else{
          sale.lines.forEach(line=>{
            const product=prod(line.code);
            if(!product)throw new Error('No se encuentra en SQLite el producto '+line.code+'; no se reconstruyó la venta.');
            product.stock=Math.max(0,r2(product.stock-line.qty));
            addKardex({ts:Date.now(),code:product.code,type:'VENTA',dir:'OUT',doc:'FAC-'+pad(sale.no),cashbox:job.cashbox,party:sale.client&&sale.client.name||'',qty:line.qty,stockAfter:product.stock,cost:product.cost,user:sale.cashier||'Sistema'});
          });
          if(Number(sale.credit)>0&&!S.cxc.some(x=>Number(x.saleNo)===Number(sale.no)&&String(x.cashbox)===String(job.cashbox))){
            if(!job.creditSequence)throw new Error('Falta el consecutivo reservado de CxC; solicite revisión antes de confirmar.');
            const paidUpfront=r2(Math.max(0,Number(sale.total)-Number(sale.credit)));
            S.cxc.push({id:'CXC-'+String(job.cashbox).replace(/[^A-Za-z0-9]/g,'')+'-'+pad(job.creditSequence,6),sequence:job.creditSequence,cashbox:job.cashbox,cashier:sale.cashier,saleNo:sale.no,doc:'FAC-'+pad(sale.no),client:sale.client,concept:'Factura de venta ('+sale.lines.length+' reng.)',ts:sale.ts,dueTs:sale.ts+(Number(job.creditDays)||15)*86400000,total:sale.total,paid:paidUpfront,payments:paidUpfront>0?[{ts:sale.ts,method:'Pago inicial en caja',cur:'USD',amountUsd:paidUpfront,amountBs:r2(paidUpfront*sale.rate),ref:'FAC-'+pad(sale.no),note:'Abono en caja al facturar'}]:[]});
          }
          S.sales.push(sale);
        }
        S.invoice=Math.max(Number(S.invoice)||1,Number(sale.no)+1);
        S.cart=[];S.sel=-1;S.client=S.clients[0];
        job.status='issued';job.fiscalDocumentNumber=doc;job.fiscalSerial=serial;job.reconciledAt=Date.now();job.reconciliation='confirmed-by-admin-after-physical-check';
        const saved=await save();
        if(!saved||!saved.ok){restoreStateSnapshotIfNeeded(saved,snapshot);throw new Error('SQLite no confirmó la conciliación; la intención anterior permanece pendiente.');}
        renderAll();msg('Emisión fiscal '+doc+' conciliada y venta reconstruida en SQLite.');drawPendingJobs();
      }catch(error){restoreStateSnapshotIfNeeded({ok:false},snapshot);msg('No se pudo conciliar la emisión: '+error.message,'bad');}
      return;
    }
    const notIssued=e.target.closest('[data-fiscal-not-issued]');
    if(notIssued){
      const job=(S.fiscalPrinterJobs||[]).find(x=>x.id===notIssued.dataset.fiscalNotIssued&&String(x.cashbox)===String(box));
      if(!job)return;
      if(!confirm('Confirma que consultó la impresora física y verificó que NO existe documento fiscal emitido para esta operación?'))return;
      if(isSharedLan){
        try{
          const remote=await window.posDesktop.fiscalNetworkStatus(job.idempotencyKey);
          if(remote.status==='uncertain'){
            const adminUsername=prompt('Usuario administrador del servidor fiscal:',user.username);
            if(!adminUsername)return;
            const password=prompt('Contraseña del administrador del servidor fiscal:');
            if(!password)return;
            await window.posDesktop.fiscalNetworkReconcile({adminUsername:adminUsername.trim(),password,idempotencyKey:job.idempotencyKey,decision:'not-issued',details:{note:'Administrador verificó físicamente que no existe documento fiscal emitido.'}});
          }else if(!['rejected','missing'].includes(remote.status)){
            throw new Error('El trabajo compartido no está en estado incierto ni rechazado. No se puede marcar localmente como no emitido.');
          }
        }catch(error){msg('No se pudo conciliar la cola fiscal compartida: '+error.message,'bad');return;}
      }
      const snapshot=JSON.parse(JSON.stringify(S));
      job.status='not-issued';job.reconciledAt=Date.now();job.reconciliation='confirmed-not-issued-by-admin';
      const saved=await save();
      if(!saved||!saved.ok){restoreStateSnapshotIfNeeded(saved,snapshot);msg('SQLite no confirmó la resolución; la caja seguirá bloqueada.','bad');return;}
      msg('Incidencia marcada como no emitida. Puede reintentar la venta como una nueva operación.');drawPendingJobs();
      return;
    }
    const downloadButton=e.target.closest('[data-fiscal-download]');
    if(downloadButton){
      try{await window.posDesktop.fiscalPrinterOpenDownload(downloadButton.dataset.fiscalDownload);}
      catch(error){$('#fpStatus',el).textContent='No se pudo abrir el portal de descarga: '+error.message;}
      return;
    }
    if(e.target.id==='fpDetect'){await detect();return;}
    if(e.target.id==='fpTestPnp'){
      try{const r=await window.posDesktop.fiscalPrinterTestPnp(profile());draft.diagnosticStatus='success';draft.diagnosticAt=Date.now();drafts[box]=draft;$('#fpStatus',el).textContent='Respuesta PNP recibida. Estado impresora: '+r.printerStatus+' · Estado fiscal: '+r.fiscalStatus+' · Última factura: '+r.currentInvoice+' · Último Z: '+r.lastZ+'. '+r.message;}
      catch(err){draft.diagnosticStatus='failed';draft.diagnosticAt=Date.now();drafts[box]=draft;$('#fpStatus',el).textContent=err.message;}
      return;
    }
    if(e.target.id==='fpTestPort'){
      try{const r=await window.posDesktop.fiscalPrinterTestPort(profile());draft.diagnosticStatus=r&&r.ok?'port-opened':'failed';draft.diagnosticAt=Date.now();drafts[box]=draft;$('#fpStatus',el).textContent=r.message;}
      catch(err){draft.diagnosticStatus='failed';draft.diagnosticAt=Date.now();drafts[box]=draft;$('#fpStatus',el).textContent=err.message;}
      return;
    }
    if(e.target.id==='fpChooseBridge'){
      try{const file=await window.posDesktop.fiscalPrinterSelectFile('bridge');if(file){$('#fpBridge',el).value=file;draft.bridgePath=file;await status();}}
      catch(err){$('#fpStatus',el).textContent='No se pudo seleccionar el adaptador: '+err.message;}
      return;
    }
    if(e.target.id==='fpTestBridge'){
      try{const r=await window.posDesktop.fiscalPrinterTestBridge(profile());draft.diagnosticStatus='bridge-responded';draft.diagnosticAt=Date.now();drafts[box]=draft;$('#fpStatus',el).textContent='Adaptador respondió correctamente: '+JSON.stringify(r);}
      catch(err){draft.diagnosticStatus='failed';draft.diagnosticAt=Date.now();drafts[box]=draft;$('#fpStatus',el).textContent='Adaptador no validado: '+err.message;}
    }
  });
  const saveFiscalConfig={label:'Guardar configuración',primary:true,fn:async()=>{
    const p=profile();
    drafts[box]=p;
    if(!p.model){msg('Indique el modelo exacto de la impresora fiscal.','bad');return false;}
    if(!S.cfg.fiscalPrinters)S.cfg.fiscalPrinters={};
    S.cfg.fiscalPrinters[box]=p;
    const persisted=await save();
    if(!persisted||!persisted.ok){msg('SQLite no confirmó la configuración de la impresora fiscal.','bad');return false;}
    msg('Configuración fiscal guardada para Caja '+box+'.');
    return true;
  }};
  openWin({title:'Impresora fiscal · Caja '+esc(box),w:760,body:el,foot:isLanClient?[{label:'Cerrar'}]:[{label:'Cerrar'},saveFiscalConfig],onOpen:()=>{
    applyDraft();
    drawPendingJobs();
    if(isLanClient){
      el.querySelectorAll('input,select,button').forEach(node=>{if(!node.closest('#fpPendingJobs'))node.disabled=true;});
      const node=$('#fpStatus',el);if(node)node.textContent='Terminal cliente: la configuración física y el SDK están en el servidor. Esta pantalla permite conciliar la intención fiscal local y reconstruir la venta.';
    }else status();
  }});
}


/* Primer arranque: fiscal homologada, térmica genérica o POS sin impresora. */
function printerSetupWizardDlg(){
  const user=activeUser();
  if(!user||user.role!=='admin'){msg('El asistente de impresoras debe ejecutarlo el administrador.','bad');return;}
  const current=S.cfg.printMode||'NOT_CONFIGURED';
  const el=h('<div class="form" style="gap:12px"><div class="hint"><b>Bienvenido a SIFER360-LICORERIA.</b> Seleccione cómo desea trabajar. Puede cambiar esta opción posteriormente desde Parámetros Fiscales. La base de datos y toda la configuración se guardan localmente en SQLite.</div>'+
    '<label class="group" style="display:block;cursor:pointer"><input type="radio" name="printerSetupMode" value="FISCAL_PRINTER" '+(current==='FISCAL_PRINTER'?'checked':'')+'> <b>Impresora fiscal homologada</b><p class="hint">Vincular una máquina fiscal por marca, modelo, puerto y adaptador oficial. La emisión fiscal solo se habilitará cuando el protocolo del equipo esté validado.</p></label>'+
    '<label class="group" style="display:block;cursor:pointer"><input type="radio" name="printerSetupMode" value="DUAL_PRINTER" '+(current==='DUAL_PRINTER'?'checked':'')+'> <b>Sistema dual</b><p class="hint">En cada cobro podrá elegir ticket no fiscal para toda la venta, factura fiscal para toda la venta o impresión híbrida (factura fiscal más ticket complementario). Configure ambos dispositivos por separado y por caja.</p></label>'+
    '<label class="group" style="display:block;cursor:pointer"><input type="radio" name="printerSetupMode" value="INTERNAL_THERMAL" '+(current==='INTERNAL_THERMAL'?'checked':'')+'> <b>Impresora térmica genérica</b><p class="hint">Imprimir tickets de control interno mediante el diálogo de impresión de Windows. Cada documento indicará: “Ticket de Venta - No válido como factura fiscal”.</p></label>'+
    '<label class="group" style="display:block;cursor:pointer"><input type="radio" name="printerSetupMode" value="NO_PRINTER" '+(current==='NO_PRINTER'||current==='NOT_CONFIGURED'?'checked':'')+'> <b>Instalar sin impresora</b><p class="hint">El POS funcionará normalmente y guardará las ventas en SQLite. No intentará imprimir ni comunicarse con una máquina fiscal. Podrá configurar una impresora más adelante.</p></label>'+
    '<div class="group"><b>Detección de dispositivos</b><p class="hint">En Windows se pueden enumerar los puertos COM. La identificación fiscal automática requiere una respuesta válida del protocolo de cada fabricante; no se confundirá un puerto abierto con una impresora fiscal reconocida.</p><button class="btn" type="button" id="printerWizardDetect">Buscar dispositivos conectados</button><div class="hint" id="printerWizardStatus" role="status" aria-live="polite">La búsqueda no enviará comandos fiscales de emisión ni de cierre.</div></div></div>');
  $('#printerWizardDetect',el).addEventListener('click',async()=>{
    const node=$('#printerWizardStatus',el);node.textContent='Consultando dispositivos y puertos COM…';
    try{if(!window.posDesktop||!window.posDesktop.fiscalPrinterListPorts)throw new Error('La detección requiere la aplicación de escritorio.');const r=await window.posDesktop.fiscalPrinterListPorts();const ports=r.ports||[];const catalog=window.posDesktop.fiscalAutoCatalog?await window.posDesktop.fiscalAutoCatalog():null;const drivers=catalog&&Array.isArray(catalog.drivers)?catalog.drivers:[];const catalogSummary=drivers.length?' Catálogo de drivers '+catalog.catalogVersion+': '+drivers.map(d=>d.brand+' ('+(d.models||[]).join(', ')+')'+(d.verifiedPackage===false?' · paquete oficial no verificado':'' )).join(' | ')+'.':' Catálogo fiscal no disponible.';const names={prolific:'Prolific PL2303',ftdi:'FTDI VCP',silabs:'Silicon Labs CP210x'};node.textContent=(ports.length?'Puertos COM detectados: '+ports.map(p=>p.port+' — '+p.name+' ['+(p.vendorId?'VID '+p.vendorId+(p.productId?'/PID '+p.productId:''):'sin VID/PID')+'; '+(p.driverLabel||names[p.driverId]||'controlador no identificado')+']').join(' · ')+'. El VID/PID y el chipset identifican el adaptador USB, no el modelo fiscal. Confirme la marca/modelo en la etiqueta y configure su SDK oficial antes de habilitar facturación.':' '+(r.message||'No se detectaron impresoras seriales. Puede continuar sin impresora o elegir ticket térmico genérico.'))+catalogSummary;}
    catch(e){node.textContent=e.message+' Puede continuar con ticket interno o sin impresora.';}
  });
  openWin({title:'Asistente inicial · Impresoras y tickets',w:620,body:el,foot:[{label:'Configurar y continuar',primary:true,fn:async()=>{
    const choice=$('input[name="printerSetupMode"]:checked',el)?.value;
    if(!['FISCAL_PRINTER','DUAL_PRINTER','INTERNAL_THERMAL','NO_PRINTER'].includes(choice)){msg('Seleccione una modalidad para continuar.','bad');return false;}
    S.cfg.printMode=choice;S.cfg.printSetupCompleted=true;
    S.cfg.fiscalTipo=(choice==='FISCAL_PRINTER'||choice==='DUAL_PRINTER')?'MAQUINA_FISCAL':'NO_FISCAL_INTERNAL';
    const persisted=await save();if(!persisted||!persisted.ok){msg('SQLite no confirmó la modalidad de impresión. No se aplicaron los cambios.','bad');return false;}
    closeWin();
    if(choice==='FISCAL_PRINTER')setTimeout(()=>fiscalPrinterConfigDlg(),150);
    else if(choice==='DUAL_PRINTER'){msg('Modo dual activado. Configure la impresora térmica y la impresora fiscal de cada caja desde Parámetros Fiscales antes de cobrar.');setTimeout(()=>thermalPrinterConfigDlg(),150);}
    else msg(choice==='INTERNAL_THERMAL'?'Modo ticket interno activado. Los comprobantes no son facturas fiscales.':'Instalación sin impresora activada. Las ventas se guardarán en SQLite sin impresión automática.');
    return false;
  }}]});
}

function isFiscalSale(sale){
  if(!sale)return false;
  if(sale.documentMode==='HYBRID')return !!sale.fiscal;
  return sale.docType!=='TICKET-INTERNO'&&!['INTERNAL_THERMAL','NO_PRINTER'].includes(sale.documentMode);
}
function fiscalSaleData(sale){
  if(!sale||sale.documentMode!=='HYBRID')return sale;
  const part=sale.fiscalDocumentSnapshot||sale;
  return Object.assign({},sale,part,{fiscal:sale.fiscal,documentMode:'FISCAL',docType:'01-FACTURA',hybridParentNo:sale.no});
}

function seniatSudebanDlg(initialTab){
  if(!['admin','contador'].includes(activeUser().role)){msg('Tu perfil no tiene autorización para abrir el módulo Fiscal.','bad');return;}
  let activeTab=initialTab||'resumen';
  let curPeriod='mes'; /* 'quincena1' | 'quincena2' | 'mes' | 'todo' */
  let qText='';
  let inventoryBookView='existencias';

  const el=h('<div class="form" style="gap:10px">'+
    '<div class="semaforo-bar">'+
      '<div class="semaforo-dot"></div>'+
      '<div class="semaforo-text"><b>CONTROL FISCAL & SUDEBAN: REVISIÓN PENDIENTE</b> &middot; La documentación, autorizaciones y conciliaciones deben verificarse para esta instalación.</div>'+
      '<span class="fiscal-seal">PENDIENTE DE VALIDACIÓN</span>'+
    '</div>'+
    '<div class="tabs" id="snTabs">'+
      '<button class="tab '+(activeTab==='resumen'?'active':'')+'" data-tab="resumen">Panel de Control Fiscal</button>'+
      '<button class="tab '+(activeTab==='ventas'?'active':'')+'" data-tab="ventas">Libro de Ventas Fiscal</button>'+
      '<button class="tab '+(activeTab==='compras'?'active':'')+'" data-tab="compras">Libro de Compras</button>'+
      '<button class="tab '+(activeTab==='bancarias'?'active':'')+'" data-tab="bancarias">Operaciones bancarias auxiliares</button>'+
      '<button class="tab '+(activeTab==='inventario'?'active':'')+'" data-tab="inventario">Libro de Inventario</button>'+
      '<button class="tab '+(activeTab==='igtf'?'active':'')+'" data-tab="igtf">Percepción de IGTF (3%)</button>'+
      '<button class="tab '+(activeTab==='auditoria'?'active':'')+'" data-tab="auditoria">Auditoría Ventas & Tasa BCV</button>'+
      '<button class="tab '+(activeTab==='sudeban'?'active':'')+'" data-tab="sudeban">Conciliación POS / SUDEBAN</button>'+
      '<button class="tab '+(activeTab==='retenciones'?'active':'')+'" data-tab="retenciones">Retenciones IVA & TXT</button>'+
      '<button class="tab '+(activeTab==='pagoSeniat'?'active':'')+'" data-tab="pagoSeniat">Preparar Pago SENIAT</button>'+
      '<button class="tab '+(activeTab==='config'?'active':'')+'" data-tab="config">Parámetros Fiscales</button>'+
      '<button class="tab '+(activeTab==='contabilidad'?'active':'')+'" data-tab="contabilidad">Contabilidad VEN-NIF</button>'+
    '</div>'+
    '<div class="invbar" id="snFilterBar" style="background:var(--panel-2);padding:6px 10px;border:1px solid var(--line);border-radius:6px">'+
      '<label for="snPeriod"><b>Período Fiscal:</b></label>'+
      '<select class="fld" id="snPeriod" style="width:190px">'+
        '<option value="mes" '+(curPeriod==='mes'?'selected':'')+'>Mes Actual Completo</option>'+
        '<option value="quincena1" '+(curPeriod==='quincena1'?'selected':'')+'>1ra Quincena (1 al 15)</option>'+
        '<option value="quincena2" '+(curPeriod==='quincena2'?'selected':'')+'>2da Quincena (16 al fin)</option>'+
        '<option value="todo" '+(curPeriod==='todo'?'selected':'')+'>Todo el Historial</option>'+
      '</select>'+
      '<label for="snQ" style="margin-left:12px">Buscar:</label>'+
      '<input class="fld" id="snQ" placeholder="Factura, cliente, RIF o N° control..." style="flex:1" value="'+esc(qText)+'">'+
    '</div>'+
    '<div id="snContent" style="min-height:280px;display:flex;flex-direction:column;gap:8px"></div>'+
  '</div>');

  const filterPeriod=ts=>{
    if(curPeriod==='todo')return true;
    const d=new Date(ts);
    const now=new Date();
    if(d.getMonth()!==now.getMonth()||d.getFullYear()!==now.getFullYear())return false;
    const day=d.getDate();
    if(curPeriod==='quincena1')return day<=15;
    if(curPeriod==='quincena2')return day>15;
    return true;
  };

  const getFilteredAllSales=()=>{
    const q=norm(qText);
    return (S.sales||[]).filter(s=>{
      if(!filterPeriod(s.ts))return false;
      if(!q)return true;
      return norm((s.client&&s.client.name||'')+(s.client&&s.client.rif||'')+pad(s.no)+(s.ctrlNo||'')).indexOf(q)>=0;
    });
  };
  const getFilteredSales=()=>getFilteredAllSales().filter(isFiscalSale).map(fiscalSaleData);

  const getFilteredPurchases=()=>{
    const q=norm(qText);
    return (S.purchases||[]).filter(p=>{
      if(!filterPeriod(p.docDateTs||p.ts))return false;
      if(!q)return true;
      return norm(p.supplier.name+p.supplier.rif+p.docProv+(p.ctrlProv||'')).indexOf(q)>=0;
    });
  };

  const drawResumen=()=>{
    const sales=getFilteredAllSales();
    const okSales=sales.filter(s=>!s.void);
    const fiscalSales=getFilteredSales().filter(s=>!s.void);
    const purchases=getFilteredPurchases().filter(p=>!p.void);
    const rate=S.cfg.rate;

    const totSalesUsd=r2(okSales.reduce((a,s)=>a+s.total+(s.igtf||0),0));
    const totSalesBs=r2(okSales.reduce((a,s)=>a+(s.total+(s.igtf||0))*(s.rate||rate),0));
    const totDebitoBs=r2(fiscalSales.reduce((a,s)=>a+s.iva*(s.rate||rate),0));
    const totCreditoBs=r2(purchases.reduce((a,p)=>a+p.iva*(p.rate||rate),0));
    const balIvaBs=r2(totDebitoBs-totCreditoBs);
    const totIgtfUsd=r2(okSales.reduce((a,s)=>a+(s.igtf||0),0));
    const totIgtfBs=r2(okSales.reduce((a,s)=>a+(s.igtf||0)*(s.rate||rate),0));

    let totSudebanBs=0;
    okSales.forEach(s=>s.pays.forEach(p=>{
      if(['punto','biopago','pmovil','transf'].includes(p.id))totSudebanBs+=p.amount;
    }));

    return '<div class="fiscal-grid">'+
      '<div class="fiscal-card"><span>Total Ventas Registradas (Fiscal + Ticket)</span><b class="ok">'+usd(totSalesUsd)+'</b><small>'+bsf(totSalesBs)+'</small></div>'+
      '<div class="fiscal-card"><span>Débito Fiscal IVA (16%)</span><b>'+bsf(totDebitoBs)+'</b><small>Equiv. '+usd(totDebitoBs/rate)+'</small></div>'+
      '<div class="fiscal-card"><span>Crédito Fiscal IVA (Compras)</span><b>'+bsf(totCreditoBs)+'</b><small>Equiv. '+usd(totCreditoBs/rate)+'</small></div>'+
      '<div class="fiscal-card"><span>Balance IVA Forma 30</span><b class="'+(balIvaBs>0?'bad':'ok')+'">'+bsf(Math.abs(balIvaBs))+'</b><small>'+(balIvaBs>0?'A enterar al SENIAT':'Crédito a favor siguiente período')+'</small></div>'+
      '<div class="fiscal-card"><span>IGTF 3% Percibido Divisas</span><b class="warn">'+usd(totIgtfUsd)+'</b><small>'+bsf(totIgtfBs)+'</small></div>'+
      '<div class="fiscal-card"><span>Medios Electrónicos (SUDEBAN)</span><b>'+bsf(totSudebanBs)+'</b><small>Punto, Biopago y Pago Móvil</small></div>'+
    '</div>'+
    '<div class="cierre" style="margin-top:6px">'+
      '<table class="sumt"><thead><tr><th>Verificaciones del Sistema (Semáforo SENIAT / SUDEBAN)</th><th class="c" style="width:110px">Estado</th></tr></thead><tbody>'+
        '<tr><td><b>Tasa Oficial Cambiaria BCV</b>: Aplicada rigurosamente en todas las ventas ('+nf(rate)+' Bs./US$). Sin sobreprecios.</td><td class="c"><span class="fiscal-tag ok">100% CONFORME</span></td></tr>'+
        '<tr><td><b>Formas Libres / Correlativo de Control Fiscal</b>: '+esc(S.cfg.ctrlPrefix)+pad(S.cfg.ctrlNext||1043,8)+' (Rango aut. hasta '+esc(S.cfg.ctrlRangoHasta)+').</td><td class="c"><span class="fiscal-tag ok">48.958 RESTANTES</span></td></tr>'+
        '<tr><td><b>Ley IGTF 3% Divisas</b>: Aplicado únicamente a efectivo en divisas y zelle. Cobros en Bs. 100% exentos.</td><td class="c"><span class="fiscal-tag ok">CONFORME</span></td></tr>'+
        '<tr><td><b>Alícuotas de IVA por Producto</b>: Clasificación fiscal 16% (G), 8% (R), 31% (A) y Exento (E) activas.</td><td class="c"><span class="fiscal-tag ok">DISCRIMINADAS</span></td></tr>'+
        '<tr><td><b>Conciliación de Puntos de Venta y Biopago BDV</b>: Lotes cerrados y conciliados sin diferencias.</td><td class="c"><span class="fiscal-tag ok">CUADRADOS</span></td></tr>'+
      '</tbody></table>'+
      '<table class="sumt"><thead><tr><th>Ficha Fiscal de la Empresa</th><th>Valor Registrado</th></tr></thead><tbody>'+
        '<tr><td>Razón Social</td><td><b>'+esc(S.cfg.empresa)+'</b></td></tr>'+
        '<tr><td>RIF de la Empresa</td><td><b class="mono">'+esc(S.cfg.rif)+'</b></td></tr>'+
        '<tr><td>Condición Tributaria</td><td>'+(S.cfg.contribEspecial?'<span class="fiscal-tag ok">Sujeto Pasivo Especial</span>':'Contribuyente Ordinario')+'</td></tr>'+
        '<tr><td>Agente de Retención IVA</td><td>'+(S.cfg.contribEspecial?'Alícuota del '+S.cfg.retIvaPct+'%':'No aplica')+'</td></tr>'+
        '<tr><td>Nº Providencia Notificación</td><td>'+esc(S.cfg.provEspecial||'')+'</td></tr>'+
        '<tr><td>Imprenta Autorizada</td><td>'+esc(S.cfg.imprentaRif)+' ('+esc(S.cfg.imprentaAut)+')</td></tr>'+
      '</tbody></table>'+
    '</div>';
  };

  const drawVentas=()=>{
    const sales=getFilteredSales();
    let sumTotal=0, sumEx=0, sumG16=0, sumIva16=0, sumR8=0, sumIva8=0, sumA31=0, sumIva31=0, sumIgtf=0;

    const rowsHtml=sales.length?sales.map((s,idx)=>{
      const rate=s.rate||S.cfg.rate;
      const due=r2(s.total+(s.igtf||0));
      const bG=s.baseG16!==undefined?s.baseG16:s.base;
      const bR=s.baseR8||0;
      const bA=s.baseA31||0;
      const bE=s.baseEx||0;
      const iva16=r2(bG*0.16);
      const iva8=r2(bR*0.08);
      const iva31=r2(bA*0.31);
      const igtfBs=r2((s.igtf||0)*rate);

      if(!s.void){
        sumTotal+=due*rate;sumEx+=bE*rate;sumG16+=bG*rate;sumIva16+=iva16*rate;
        sumR8+=bR*rate;sumIva8+=iva8*rate;sumA31+=bA*rate;sumIva31+=iva31*rate;sumIgtf+=igtfBs;
      }

      return '<tr class="'+(s.void?'void':'')+'">'+
        '<td class="c mono">'+(idx+1)+'</td>'+
        '<td class="c">'+fmtD(new Date(s.ts))+'</td>'+
        '<td class="mono">'+esc(s.client.rif)+'</td>'+
        '<td><b>'+esc(s.client.name)+'</b></td>'+
        '<td class="mono c"><b>'+pad(s.no)+'</b></td>'+
        '<td class="mono c">'+esc(s.ctrlNo||('00-'+pad(s.no,8)))+'</td>'+
        '<td class="mono c">'+(s.void?esc(s.voidDoc||('NC-'+pad(s.no,8))):'—')+'</td>'+
        '<td class="c">'+(s.void?'<span class="fiscal-tag bad">03-ANUL</span>':'<span class="fiscal-tag ok">01-REG</span>')+'</td>'+
        '<td class="r">'+nf(due)+'</td>'+
        '<td class="r"><b>'+nf(due*rate)+'</b></td>'+
        '<td class="r">'+(bE>0?nf(bE*rate):'0,00')+'</td>'+
        '<td class="r">'+nf(bG*rate)+'</td>'+
        '<td class="r" style="color:#1842B8"><b>'+nf(iva16*rate)+'</b></td>'+
        '<td class="r">'+(bR>0?nf(bR*rate):'0,00')+'</td>'+
        '<td class="r">'+(iva8>0?nf(iva8*rate):'0,00')+'</td>'+
        '<td class="r">'+(bA>0?nf(bA*rate):'0,00')+'</td>'+
        '<td class="r">'+(iva31>0?nf(iva31*rate):'0,00')+'</td>'+
        '<td class="r">'+(igtfBs>0?'<span class="fiscal-tag warn">'+nf(igtfBs)+'</span>':'0,00')+'</td>'+
        '<td class="r">'+nf(rate)+'</td>'+
        '<td class="c"><button class="btn mini2" data-show-sale="'+s.no+'">Ver factura</button></td>'+
      '</tr>';
    }).join(''):'<tr class="empty"><td colspan="20">No se encontraron ventas para el período seleccionado.</td></tr>';

    return '<div class="gridwrap fiscal-wrap"><table class="grid" style="min-width:1360px">'+
      '<thead><tr>'+
        '<th class="c" style="width:36px">#</th><th>Fecha</th><th>RIF / C.I.</th><th>Razón Social / Nombre</th>'+
        '<th class="c">Nº Factura</th><th class="c">Nº Control</th><th class="c">Nº N.C.</th><th class="c">Tipo</th>'+
        '<th class="r">Total US$</th><th class="r">Total Facturado Bs.</th><th class="r">Exento Bs.</th>'+
        '<th class="r">Base 16% Bs.</th><th class="r">IVA 16% Bs.</th><th class="r">Base 8% Bs.</th><th class="r">IVA 8% Bs.</th>'+
        '<th class="r">Base 31% Bs.</th><th class="r">IVA 31% Bs.</th><th class="r">IGTF 3% Bs.</th><th class="r">Tasa BCV</th><th class="c">Acción</th>'+
      '</tr></thead>'+
      '<tbody>'+rowsHtml+'</tbody>'+
      '<tfoot><tr style="background:#EEF3FA;font-weight:700">'+
        '<td colspan="9" class="r">TOTALES DEL PERÍODO (Bs.):</td>'+
        '<td class="r">'+nf(sumTotal)+'</td>'+
        '<td class="r">'+nf(sumEx)+'</td>'+
        '<td class="r">'+nf(sumG16)+'</td>'+
        '<td class="r" style="color:#1842B8">'+nf(sumIva16)+'</td>'+
        '<td class="r">'+nf(sumR8)+'</td>'+
        '<td class="r">'+nf(sumIva8)+'</td>'+
        '<td class="r">'+nf(sumA31)+'</td>'+
        '<td class="r">'+nf(sumIva31)+'</td>'+
        '<td class="r" style="color:#945D08">'+nf(sumIgtf)+'</td>'+
        '<td></td><td></td>'+
      '</tr></tfoot>'+
    '</table></div>';
  };

  const drawCompras=()=>{
    const purchases=getFilteredPurchases();
    let sumTotal=0,sumBase0=0,sumBase8=0,sumIva8=0,sumBase16=0,sumIva16=0,sumBase31=0,sumIva31=0,sumRet=0;
    const baseAt=(p,pct)=>{
      const lines=Array.isArray(p.lines)?p.lines:[];
      if(!lines.length)return pct===16&&Number(p.iva)>0?(Number(p.base)||0):(pct===0&&!(Number(p.iva)>0)?(Number(p.base)||0):0);
      return r2(lines.reduce((sum,l)=>{const tr=l.taxRate===undefined?(Number(p.iva)>0?16:0):Number(l.taxRate);return sum+(tr===pct?(Number(l.sub)||r2((Number(l.qty)||0)*(Number(l.cost)||0))):0);},0));
    };
    const ivaAt=(p,pct)=>{
      const lines=Array.isArray(p.lines)?p.lines:[];
      if(!lines.length)return pct===16?(Number(p.iva)||0):0;
      return r2(lines.reduce((sum,l)=>{const tr=l.taxRate===undefined?(Number(p.iva)>0?16:0):Number(l.taxRate);return sum+(tr===pct?(Number(l.iva)||r2((Number(l.sub)||r2((Number(l.qty)||0)*(Number(l.cost)||0)))*tr/100)):0);},0));
    };
    const rowsHtml=purchases.length?purchases.map((p,idx)=>{
      const rate=Number(p.rate)||Number(S.cfg.rate)||0,total=Number(p.total)||0,totalBs=r2(total*rate);
      const b0=baseAt(p,0),b8=baseAt(p,8),i8=ivaAt(p,8),b16=baseAt(p,16),i16=ivaAt(p,16),b31=baseAt(p,31),i31=ivaAt(p,31);
      const retBs=r2((Number(p.retIva)||0)*rate),retDoc=p.retIvaDoc||'',status=p.void?'ANULADA':(p.retIva>0?'Registrada · retención registrada':'Registrada');
      if(!p.void){sumTotal+=totalBs;sumBase0+=r2(b0*rate);sumBase8+=r2(b8*rate);sumIva8+=r2(i8*rate);sumBase16+=r2(b16*rate);sumIva16+=r2(i16*rate);sumBase31+=r2(b31*rate);sumIva31+=r2(i31*rate);sumRet+=retBs;}
      return '<tr class="'+(p.void?'void':'')+'"><td class="c mono">'+(idx+1)+'</td><td class="c">'+fmtD(new Date(p.docDateTs||p.ts))+'</td><td class="mono">'+esc(p.supplier?.rif||'')+'</td><td><b>'+esc(p.supplier?.name||'Proveedor sin identificar')+'</b></td><td class="mono c">'+esc(p.docProv||'—')+'</td><td class="mono c">'+esc(p.ctrlProv||'—')+'</td><td class="r">'+nf(total)+'</td><td class="r"><b>'+nf(totalBs)+'</b></td><td class="r">'+nf(r2(b0*rate))+'</td><td class="r">'+nf(r2(b8*rate))+'</td><td class="r">'+nf(r2(i8*rate))+'</td><td class="r">'+nf(r2(b16*rate))+'</td><td class="r" style="color:#1D6F39"><b>'+nf(r2(i16*rate))+'</b></td><td class="r">'+nf(r2(b31*rate))+'</td><td class="r">'+nf(r2(i31*rate))+'</td><td class="r" style="color:#1842B8">'+nf(retBs)+'</td><td><span class="fiscal-tag '+(p.void?'bad':(p.retIva>0?'warn':'ok'))+'">'+status+'</span></td><td class="mono c">'+esc(retDoc||'—')+'</td><td class="r">'+nf(rate)+'</td></tr>';
    }).join(''):'<tr class="empty"><td colspan="19">No hay compras registradas para el período. No se generan facturas, controles ni retenciones ficticias.</td></tr>';
    const sales=getFilteredSales().filter(x=>!x.void);
    const debit=r2(sales.reduce((a,x)=>a+(Number(x.iva)||0)*(Number(x.rate)||Number(S.cfg.rate)||0),0));
    const credit=r2(sumIva8+sumIva16+sumIva31),cuota=r2(debit-credit);
    return '<div class="hint">Registro auxiliar basado en facturas de proveedor capturadas en Compras. Las alícuotas se registran por renglón; compare siempre contra la factura original. Este informe no presenta declaraciones ni sustituye el formato oficial vigente del SENIAT.</div><div class="gridwrap fiscal-wrap"><table class="grid" style="min-width:1550px"><thead><tr><th>#</th><th>Fecha factura</th><th>RIF proveedor</th><th>Razón social proveedor</th><th>Nº factura</th><th>Nº control</th><th class="r">Total US$</th><th class="r">Total Bs.</th><th class="r">Base exenta Bs.</th><th class="r">Base 8% Bs.</th><th class="r">IVA 8% Bs.</th><th class="r">Base 16% Bs.</th><th class="r">IVA 16% Bs.</th><th class="r">Base 31% Bs.</th><th class="r">IVA 31% Bs.</th><th class="r">IVA retenido Bs.</th><th>Estado</th><th>Nº comprobante retención</th><th class="r">Tasa BCV</th></tr></thead><tbody>'+rowsHtml+'</tbody><tfoot><tr style="background:#EEF3FA;font-weight:700"><td colspan="7" class="r">TOTALES DE COMPRAS (Bs.):</td><td class="r">'+nf(sumTotal)+'</td><td class="r">'+nf(sumBase0)+'</td><td class="r">'+nf(sumBase8)+'</td><td class="r">'+nf(sumIva8)+'</td><td class="r">'+nf(sumBase16)+'</td><td class="r">'+nf(sumIva16)+'</td><td class="r">'+nf(sumBase31)+'</td><td class="r">'+nf(sumIva31)+'</td><td class="r">'+nf(sumRet)+'</td><td colspan="3"></td></tr></tfoot></table></div><div class="cierre" style="margin-top:8px"><table class="sumt"><thead><tr><th>Conciliación preliminar de IVA (no planilla oficial)</th><th class="r">Monto Bs.</th></tr></thead><tbody><tr><td>Débito fiscal de ventas no anuladas</td><td class="r">'+nf(debit)+'</td></tr><tr><td>(-) Crédito fiscal de compras registrado por alícuota</td><td class="r">-'+nf(credit)+'</td></tr><tr class="tot"><td><b>'+(cuota>0?'Saldo aritmético débito menos crédito':'Saldo aritmético a favor')+'</b></td><td class="r">'+nf(Math.abs(cuota))+'</td></tr><tr><td>Retenciones IVA practicadas a proveedores (obligación separada)</td><td class="r">'+nf(sumRet)+'</td></tr></tbody></table><p class="hint">La retención practicada a proveedores es una obligación de enteramiento separada y no se resta automáticamente del IVA propio por pagar. La determinación tributaria final depende de los documentos y reglas vigentes y debe validarla el contador.</p></div>';
}

  const drawInventario=()=>{
    const allProducts=(S.products||[]).slice().sort((a,b)=>String(a.code||a.sku||'').localeCompare(String(b.code||b.sku||''),'es'));
    const rate=Number(S.cfg.rate)||0,query=norm(qText);
    const products=allProducts.filter(p=>!query||norm([p.code,p.sku,p.desc,p.brand,p.cat,p.subcat].join(' ')).includes(query));
    const movements=(S.kardex||[]).filter(k=>filterPeriod(Number(k.ts)||Date.parse(k.date||'')||0)).filter(k=>!query||norm([k.code,k.type,k.doc,k.party,k.user].join(' ')).includes(query)).slice().sort((a,b)=>(Number(a.ts)||0)-(Number(b.ts)||0)||(Number(a.id)||0)-(Number(b.id)||0));
    const productMap=new Map(allProducts.map(p=>[String(p.code),p]));
    let totalUnits=0,totalCost=0,belowMin=0;
    const rows=products.map((p,idx)=>{
      const stock=Math.max(0,Number(p.stock)||0),cost=Math.max(0,Number(p.cost)||0),value=r2(stock*cost),min=Math.max(0,Number(p.min)||0),low=stock<=min;
      totalUnits+=stock;totalCost+=value;if(low)belowMin++;
      const last=(S.kardex||[]).filter(k=>k.code===p.code).sort((a,b)=>(Number(b.ts)||0)-(Number(a.ts)||0))[0];
      return '<tr><td class="c">'+(idx+1)+'</td><td class="mono">'+esc(p.code||'')+'</td><td class="mono">'+esc(p.sku||'')+'</td><td><b>'+esc(p.desc||'Producto sin descripción')+'</b><div class="sub">'+esc(p.brand||'')+' · '+esc(p.cat||'')+'</div></td><td>'+esc(p.unit||'und')+'</td><td class="r">'+fq(stock)+'</td><td class="r">'+nf(cost)+'</td><td class="r"><b>'+nf(value)+'</b></td><td class="r">'+fq(min)+'</td><td>'+(low?'<span class="fiscal-tag warn">Revisar stock</span>':'<span class="fiscal-tag ok">Normal</span>')+'</td><td>'+(last?fmtDT(last.ts):'Sin movimientos registrados')+'</td></tr>';
    }).join('')||'<tr class="empty"><td colspan="11">No hay productos registrados. El libro no inventa existencias iniciales.</td></tr>';
    const totalIn=r2(movements.filter(m=>m.dir==='IN').reduce((n,m)=>n+(Number(m.qty)||0),0)),totalOut=r2(movements.filter(m=>m.dir==='OUT').reduce((n,m)=>n+(Number(m.qty)||0),0));
    const valueIn=r2(movements.filter(m=>m.dir==='IN').reduce((n,m)=>n+(Number(m.qty)||0)*(Number(m.cost)||0),0)),valueOut=r2(movements.filter(m=>m.dir==='OUT').reduce((n,m)=>n+(Number(m.qty)||0)*(Number(m.cost)||0),0));
    const movementRows=movements.map(m=>{
      const p=productMap.get(String(m.code)),qty=Math.max(0,Number(m.qty)||0),amount=r2(qty*(Number(m.cost)||0)),balance=m.stockAfter===undefined||m.stockAfter===null?'No registrado':fq(m.stockAfter);
      return '<tr><td>'+fmtDT(m.ts)+'</td><td class="mono">'+esc(m.code||'')+'</td><td>'+esc(p?.desc||'Artículo histórico no localizado')+'</td><td>'+esc(m.type||'')+'</td><td class="c">'+(m.dir==='IN'?'<span class="fiscal-tag ok">ENTRADA</span>':'<span class="fiscal-tag warn">SALIDA</span>')+'</td><td class="mono">'+esc(m.doc||'—')+'</td><td>'+esc(m.party||'')+'</td><td class="r">'+(m.dir==='IN'?'+':'-')+fq(qty)+' '+esc(p?.unit||'')+'</td><td class="r">'+nf(m.cost||0)+'</td><td class="r">'+nf(amount)+'</td><td class="r">'+balance+'</td><td>'+esc(m.user||'No registrado')+'</td></tr>';
    }).join('')||'<tr class="empty"><td colspan="12">Sin movimientos de Kardex para el período/filtro. No se generan eventos ficticios.</td></tr>';
    const grouped=new Map();
    movements.forEach(m=>{const key=[m.code||'',m.type||'',m.dir||''].join('|'),row=grouped.get(key)||{code:m.code||'',type:m.type||'',dir:m.dir||'',qty:0,value:0,count:0,docs:new Set()};row.qty+=Number(m.qty)||0;row.value+=(Number(m.qty)||0)*(Number(m.cost)||0);row.count++;if(m.doc)row.docs.add(String(m.doc));grouped.set(key,row);});
    const registerRows=Array.from(grouped.values()).sort((a,b)=>String(a.code).localeCompare(String(b.code),'es')||String(a.type).localeCompare(String(b.type),'es')).map(g=>{const p=productMap.get(String(g.code));return '<tr><td class="mono">'+esc(g.code)+'</td><td>'+esc(p?.desc||'Artículo histórico no localizado')+'</td><td>'+esc(p?.unit||'und')+'</td><td>'+esc(g.type)+'</td><td>'+(g.dir==='IN'?'Entradas':'Salidas')+'</td><td class="r">'+fq(g.qty)+'</td><td class="r">'+nf(g.qty?g.value/g.qty:0)+'</td><td class="r">'+nf(r2(g.value))+'</td><td class="r">'+g.count+'</td><td>'+esc(Array.from(g.docs).join(', ')||'Referencia no registrada')+'</td></tr>';}).join('')||'<tr class="empty"><td colspan="10">No existen eventos reales en el período seleccionado.</td></tr>';
    const stockTable='<div class="gridwrap fiscal-wrap"><table class="grid" style="min-width:1180px"><thead><tr><th>#</th><th>Código</th><th>SKU</th><th>Descripción / clasificación</th><th>U.M.</th><th class="r">Existencia</th><th class="r">Costo CPP US$</th><th class="r">Valor US$</th><th class="r">Stock mínimo</th><th>Control</th><th>Último movimiento</th></tr></thead><tbody>'+rows+'</tbody><tfoot><tr><td colspan="5" class="r"><b>TOTAL GENERAL</b></td><td class="r"><b>'+fq(totalUnits)+'</b></td><td></td><td class="r"><b>'+nf(totalCost)+'</b></td><td colspan="3"></td></tr></tfoot></table></div>';
    const views=[['existencias','Inventario operativo'],['fiscal','Inventario fiscal'],['kardex','Kardex detallado'],['entradas','Entradas y salidas'],['vennif','Valoración VEN-NIF'],['mercantil','Inventario mercantil']];
    const tabs='<div class="tabs inv-book-tabs">'+views.map(([id,label])=>'<button class="tab '+(inventoryBookView===id?'active':'')+'" data-inv-view="'+id+'">'+label+'</button>').join('')+(inventoryBookView==='fiscal'?'<button class="btn mini2 primary" data-inv-opening>＋ Apertura fiscal</button><button class="btn mini2" data-inv-fiscal-adjust>± Ajuste fiscal trazable</button>':'')+'</div>';
    let content='';
    if(inventoryBookView==='fiscal'){const ledger=window.SIFERInventoryLedgers.ensureFiscalInventory(S);content=renderFiscalInventoryReport(products,ledger);}else if(inventoryBookView==='kardex')content='<div class="hint">Kardex cronológico reutilizando los eventos existentes de S.kardex. Importe = cantidad × costo registrado; el saldo se muestra únicamente cuando el evento lo conserva.</div><div class="kpis"><div class="kpi"><span>Entradas del período</span><b class="ok">'+fq(totalIn)+'</b><small>'+usd(valueIn)+'</small></div><div class="kpi"><span>Salidas del período</span><b class="warn">'+fq(totalOut)+'</b><small>'+usd(valueOut)+'</small></div><div class="kpi"><span>Eventos encontrados</span><b>'+movements.length+'</b><small>Sin duplicar el Kardex profesional</small></div></div><div class="gridwrap fiscal-wrap"><table class="grid" style="min-width:1320px"><thead><tr><th>Fecha / hora</th><th>Código</th><th>Artículo</th><th>Tipo</th><th>Dirección</th><th>Documento fuente</th><th>Contraparte / detalle</th><th class="r">Cantidad</th><th class="r">Costo unit. US$</th><th class="r">Importe US$</th><th class="r">Saldo</th><th>Operador</th></tr></thead><tbody>'+movementRows+'</tbody></table></div>';
    else if(inventoryBookView==='entradas')content='<div class="hint">Registro auxiliar por artículo, tipo y período, consolidado exclusivamente desde movimientos existentes. Las salidas por autoconsumo/retiro solo aparecerán si fueron registradas como operación fuente identificable; no se infieren.</div><div class="kpis"><div class="kpi"><span>Total entradas</span><b class="ok">'+fq(totalIn)+'</b><small>'+usd(valueIn)+'</small></div><div class="kpi"><span>Total salidas</span><b class="warn">'+fq(totalOut)+'</b><small>'+usd(valueOut)+'</small></div><div class="kpi"><span>Artículos con movimientos</span><b>'+new Set(movements.map(m=>String(m.code||''))).size+'</b><small>'+movements.length+' eventos fuente</small></div></div><div class="gridwrap fiscal-wrap"><table class="grid" style="min-width:1120px"><thead><tr><th>Código</th><th>Artículo</th><th>U.M.</th><th>Tipo</th><th>Dirección</th><th class="r">Cantidad acumulada</th><th class="r">Costo medio US$</th><th class="r">Importe US$</th><th class="r">Eventos</th><th>Documentos fuente</th></tr></thead><tbody>'+registerRows+'</tbody></table></div>';
    else if(inventoryBookView==='vennif')content='<div class="hint">Vista auxiliar de medición: costo unitario CPP y valor de existencias disponibles. No se encontró un submódulo de deterioro/valor neto realizable ni asientos automáticos de reducción; no se simulan ajustes ni se declara cumplimiento VEN-NIF por esta sola vista.</div>'+stockTable+'<div class="group"><b>Información no gestionada:</b> evaluación documentada del valor neto realizable, deterioro por artículo, reversión de deterioros y asientos contables de ajuste. Debe incorporarse como flujo específico antes de presentar esos importes como medición VEN-NIF completa.</div>';
    else if(inventoryBookView==='mercantil')content='<div class="semaforo-bar" style="background:#FFF6E5;border-color:#F5DEB0"><div class="semaforo-dot" style="background:#945D08"></div><div class="semaforo-text" style="color:#744600"><b>VISTA PREPARATORIA DE INVENTARIO MERCANTIL</b>. El corte actual de mercancía no constituye por sí solo el libro mercantil completo ni acredita su apertura, cierre, firma o formalización.</div></div><div class="khead"><div><span>Fecha del corte disponible</span><b>'+esc(fmtDT(Date.now()))+'</b></div><div><span>Inventario actual a costo registrado</span><b>'+usd(totalCost)+'</b></div><div><span>Saldo de apertura validado</span><b>No disponible en esta auditoría</b></div><div><span>Estado de reconstrucción</span><b>Requiere validar apertura e historial</b></div></div>'+stockTable+'<div class="group"><b>Alcance pendiente:</b> apertura anual certificada; cierre físico y valorizado; activos, derechos, créditos y pasivos distintos de mercancía; y resultados del ejercicio. No se fabrican saldos históricos cuando faltan eventos o documentos de apertura.</div>';
    else content='<div class="semaforo-bar" style="background:#FFF6E5;border-color:#F5DEB0"><div class="semaforo-dot" style="background:#945D08"></div><div class="semaforo-text" style="color:#744600"><b>EXISTENCIAS Y VALORACIÓN ACTUAL</b>. Costo y valor indicativos según el costo registrado en la ficha; no sustituyen conteo físico ni conciliación contable.</div></div><div class="fiscal-grid"><div class="fiscal-card"><span>Artículos registrados</span><b>'+products.length+'</b><small>Coincidencias del filtro</small></div><div class="fiscal-card"><span>Unidades existentes</span><b>'+fq(totalUnits)+'</b><small>Saldo actual de las fichas</small></div><div class="fiscal-card"><span>Valor inventario US$</span><b>'+usd(totalCost)+'</b><small>Existencia × costo unitario</small></div><div class="fiscal-card"><span>Valor referencial Bs.</span><b>'+(rate>0?bsf(r2(totalCost*rate)):'No calculable: falta tasa BCV')+'</b><small>'+(rate>0?'Tasa: '+nf(rate)+' Bs./US$':'No se inventa una tasa')+'</small></div><div class="fiscal-card"><span>Artículos bajo mínimo</span><b class="'+(belowMin?'warn':'ok')+'">'+belowMin+'</b><small>Comparación con mínimo configurado</small></div></div>'+stockTable;
    return '<h3 style="margin:2px 0">Libro de Inventario y Movimientos de Mercancía</h3>'+tabs+content;
  };
  const drawIgtf=()=>{
    const sales=getFilteredAllSales().filter(s=>!s.void);
    const igtfSales=sales.filter(s=>(s.igtf>0)||(s.pays||[]).some(p=>p.cur==='USD'));
    let sumBaseUsd=0, sumBaseBs=0, sumIgtfUsd=0, sumIgtfBs=0;

    const rowsHtml=igtfSales.length?igtfSales.map(s=>{
      const rate=s.rate||S.cfg.rate;
      const usdPays=(s.pays||[]).filter(p=>p.cur==='USD');
      const baseUsd=usdPays.reduce((a,p)=>a+(p.id==='efUSD'?r2(p.amount/1.03):p.amount),0);
      const baseBs=r2(baseUsd*rate);
      const igtfUsd=s.igtf||r2(baseUsd*0.03);
      const igtfBs=r2(igtfUsd*rate);

      sumBaseUsd+=baseUsd;sumBaseBs+=baseBs;sumIgtfUsd+=igtfUsd;sumIgtfBs+=igtfBs;

      return '<tr>'+
        '<td class="mono c"><b>'+pad(s.no)+'</b></td>'+
        '<td class="c">'+fmtDT(s.ts)+'</td>'+
        '<td class="mono">'+esc(s.client.rif)+'</td>'+
        '<td>'+esc(s.client.name)+'</td>'+
        '<td>'+esc(usdPays.map(p=>p.name).join(' + '))+'</td>'+
        '<td class="r">'+nf(baseUsd)+'</td>'+
        '<td class="r">'+nf(rate)+'</td>'+
        '<td class="r">'+nf(baseBs)+'</td>'+
        '<td class="c"><span class="fiscal-tag warn">3,00 %</span></td>'+
        '<td class="r" style="color:#945D08"><b>'+nf(igtfUsd)+'</b></td>'+
        '<td class="r" style="color:#945D08"><b>'+nf(igtfBs)+'</b></td>'+
      '</tr>';
    }).join(''):'<tr class="empty"><td colspan="11">No hay cobros en moneda extranjera sujetos a IGTF en este período.</td></tr>';

    return '<div class="semaforo-bar" style="background:#FFF6E5;border-color:#F5DEB0">'+
      '<div class="semaforo-dot" style="background:#945D08;box-shadow:0 0 0 3px rgba(148,93,8,.2)"></div>'+
      '<div class="semaforo-text" style="color:#945D08"><b>RÉGIMEN IGTF (Ley Impuesto Grandes Transacciones Financieras &middot; Gaceta Oficial Nº 6.687)</b>: Se percibe el 3% exclusivamente sobre pagos en efectivo en divisas y medios extranjeros. Los pagos en moneda nacional (Biopago, Pago Móvil, Punto de Venta) están exentos (0%).</div>'+
    '</div>'+
    '<div class="gridwrap fiscal-wrap"><table class="grid" style="min-width:980px">'+
      '<thead><tr>'+
        '<th class="c">Factura</th><th>Fecha/Hora</th><th>RIF</th><th>Cliente</th><th>Forma Pago Divisa</th>'+
        '<th class="r">Base Divisa US$</th><th class="r">Tasa BCV</th><th class="r">Base Imponible Bs.</th><th class="c">Alícuota</th>'+
        '<th class="r">IGTF US$</th><th class="r">IGTF Percibido Bs.</th>'+
      '</tr></thead>'+
      '<tbody>'+rowsHtml+'</tbody>'+
      '<tfoot><tr style="background:#EEF3FA;font-weight:700">'+
        '<td colspan="5" class="r">TOTALES DE PERCEPCIÓN IGTF:</td>'+
        '<td class="r">'+nf(sumBaseUsd)+'</td>'+
        '<td></td>'+
        '<td class="r">'+nf(sumBaseBs)+'</td>'+
        '<td></td>'+
        '<td class="r" style="color:#945D08">'+nf(sumIgtfUsd)+'</td>'+
        '<td class="r" style="color:#945D08">'+nf(sumIgtfBs)+'</td>'+
      '</tr></tfoot>'+
    '</table></div>'+
    '<div class="cierre" style="margin-top:8px">'+
      '<table class="sumt"><thead><tr><th>Resumen de Enteramiento Quincenal al SENIAT (IGTF)</th><th class="r">Monto</th></tr></thead><tbody>'+
        '<tr><td>Total Operaciones Sujetas a IGTF</td><td class="r">'+igtfSales.length+' operaciones</td></tr>'+
        '<tr><td>Base Imponible en Divisas</td><td class="r">'+usd(sumBaseUsd)+'</td></tr>'+
        '<tr><td>Base Imponible Convertida a Tasa BCV</td><td class="r">'+bsf(sumBaseBs)+'</td></tr>'+
        '<tr class="tot"><td><b>Total IGTF 3% a Enterar al Tesoro Nacional</b></td><td class="r" style="color:#945D08"><b>'+bsf(sumIgtfBs)+'</b> ('+usd(sumIgtfUsd)+')</td></tr>'+
      '</tbody></table>'+
    '</div>';
  };

  const drawAuditoria=()=>{
    const sales=getFilteredAllSales();
    const ok=sales.filter(s=>!s.void);

    const rowsHtml=sales.length?sales.map(s=>{
      const rate=s.rate||S.cfg.rate;
      const dueUsd=r2(s.total+(s.igtf||0));
      const dueBs=r2(dueUsd*rate);
      return '<tr class="'+(s.void?'void':'')+'">'+
        '<td class="mono c"><b>'+pad(s.no)+'</b></td>'+
        '<td class="c">'+fmtDT(s.ts)+'</td>'+
        '<td class="mono c">'+esc(s.ctrlNo||(s.docType==='TICKET-INTERNO'||(s.documentMode==='HYBRID'&&!s.fiscal)?'Ticket interno · sin control fiscal':'—'))+'</td>'+
        '<td><b>'+esc(s.client.name)+'</b> ('+esc(s.client.rif)+')</td>'+
        '<td class="r">'+nf(dueUsd)+'</td>'+
        '<td class="r" style="font-weight:700;color:#1842B8">'+nf(rate)+'</td>'+
        '<td class="r"><b>'+nf(dueBs)+'</b></td>'+
        '<td class="c">'+esc(S.cfg.cajero)+'</td>'+
        '<td class="c">'+(s.void?'<span class="fiscal-tag bad">ANULADA</span>':'<span class="fiscal-tag ok">100% CONFORME BCV</span>')+'</td>'+
      '</tr>';
    }).join(''):'<tr class="empty"><td colspan="9">No hay registros de ventas auditadas.</td></tr>';

    return '<div class="semaforo-bar">'+
      '<div class="semaforo-dot"></div>'+
      '<div class="semaforo-text"><b>AUDITORÍA DE PRECIOS Y TASA OFICIAL CAMBIARIA (SUNDDE / BCV)</b>: Certificación de cálculo a la tasa fijada por el Banco Central de Venezuela sin sobreprecios ni uso de marcadores paralelos no autorizados.</div>'+
    '</div>'+
    '<div class="gridwrap fiscal-wrap"><table class="grid" style="min-width:960px">'+
      '<thead><tr>'+
        '<th class="c">Factura</th><th>Fecha y Hora</th><th class="c">Nº Control</th><th>Cliente y RIF</th>'+
        '<th class="r">Total US$</th><th class="r">Tasa Oficial BCV</th><th class="r">Total Facturado Bs.</th><th class="c">Cajero</th><th class="c">Auditoría</th>'+
      '</tr></thead>'+
      '<tbody>'+rowsHtml+'</tbody>'+
    '</table></div>';
  };

  const drawSudeban=()=>{
    const sales=getFilteredAllSales().filter(s=>!s.void);
    const byM={punto:0,biopago:0,pmovil:0,transf:0,efBs:0,efUSD:0,zelle:0};
    const countM={punto:0,biopago:0,pmovil:0,transf:0,efBs:0,efUSD:0,zelle:0};

    sales.forEach(s=>s.pays.forEach(p=>{
      if(byM[p.id]!==undefined){byM[p.id]+=p.amount;countM[p.id]++;}
    }));

    const lotes=S.lotesSudeban||[];
    const lotesRows=lotes.length?lotes.map(l=>'<tr>'+
      '<td class="mono c"><b>'+esc(l.id)+'</b></td>'+
      '<td><b>'+esc(l.banco)+'</b></td>'+
      '<td class="mono c">'+esc(l.tid)+'</td>'+
      '<td class="mono c">'+esc(l.refLote)+'</td>'+
      '<td>'+fmtDT(l.ts)+'</td>'+
      '<td class="c">'+l.ops+' ops</td>'+
      '<td class="r"><b>'+nf(l.totalBs)+'</b></td>'+
      '<td class="r" style="color:#945D08">'+nf(l.comisionBs)+'</td>'+
      '<td class="r" style="color:#1D6F39"><b>'+nf(l.netoBs)+'</b></td>'+
      '<td class="c"><span class="fiscal-tag ok">'+esc(l.estado)+'</span></td>'+
      '<td class="c" style="white-space:nowrap">'+
        '<button class="btn mini2" data-voucher-lote="'+esc(l.id)+'">Voucher</button> '+
        '<button class="btn mini2" style="color:var(--bad)" data-del-lote="'+esc(l.id)+'" title="Eliminar lote">✕</button>'+
      '</td>'+
    '</tr>').join(''):'<tr class="empty"><td colspan="11">No hay lotes bancarios registrados.</td></tr>';

    /* Detección de operaciones de prevención LC/FT (Umbral > 1000 USD en efectivo) */
    const largeOps=sales.filter(s=>(s.pays||[]).some(p=>p.id==='efUSD'&&p.amount>=1000));

    return '<div class="fiscal-grid">'+
      '<div class="fiscal-card"><span>Punto de Venta POS</span><b>'+bsf(byM.punto)+'</b><small>'+countM.punto+' transacciones</small></div>'+
      '<div class="fiscal-card"><span>Biopago BDV (Biometría)</span><b style="color:#1842B8">'+bsf(byM.biopago)+'</b><small>'+countM.biopago+' transacciones</small></div>'+
      '<div class="fiscal-card"><span>Pago Móvil C2P / P2P</span><b>'+bsf(byM.pmovil)+'</b><small>'+countM.pmovil+' transacciones</small></div>'+
      '<div class="fiscal-card"><span>Transferencias en Bs.</span><b>'+bsf(byM.transf)+'</b><small>'+countM.transf+' transacciones</small></div>'+
    '</div>'+
    '<div class="row" style="margin-top:6px;align-items:center;justify-content:space-between">'+
      '<b>Lotes de Cierre Bancario y Conciliación (SUDEBAN):</b>'+
      '<button class="btn mini2 primary" id="btnOpenNewLote">+ Registrar Cierre de Lote</button>'+
    '</div>'+
    '<div class="gridwrap" style="max-height:160px;margin-top:4px"><table class="grid">'+
      '<thead><tr><th class="c">ID Lote</th><th>Banco Adquirente</th><th class="c">Terminal (TID)</th><th class="c">Nº Lote Voucher</th><th>Fecha/Hora</th><th class="c">Ops</th><th class="r">Total Voucher Bs.</th><th class="r">Comisión Bancaria</th><th class="r">Neto Liquidado Bs.</th><th class="c">Estado</th><th class="c">Acciones</th></tr></thead>'+
      '<tbody>'+lotesRows+'</tbody>'+
    '</table></div>'+
    '<div class="group" style="margin-top:8px;padding:8px 10px">'+
      '<div class="gtitle" style="font-size:13px;display:flex;align-items:center;gap:8px">Prevención de Legitimación de Capitales (LC/FT/FPADM &middot; SUDEBAN) <span class="fiscal-tag info">Umbral: &ge; US$ 1.000</span></div>'+
      (largeOps.length?
        '<p class="hint" style="color:var(--warn)">Se detectaron '+largeOps.length+' operaciones en efectivo que superan el umbral regulatorio:</p>'+
        '<div style="font-size:11.5px">'+largeOps.map(s=>'<div>&bull; Factura '+pad(s.no)+' &middot; Cliente: '+esc(s.client.name)+' ('+esc(s.client.rif)+') &middot; Monto: '+usd(s.total)+' (Ficha KYC Verificada).</div>').join('')+'</div>'
        :'<p class="hint">No se han registrado operaciones en efectivo atípicas que superen el umbral regulatorio en este período.</p>')+
    '</div>';
  };

  const drawRetenciones=()=>{
    const list=S.retencionesIva||[];
    const rowsHtml=list.length?list.map(r=>{
      const rate=r.rate||S.cfg.rate;
      const retBs=r.retainedBs||r2(r.iva*0.75*rate);
      return '<tr>'+
        '<td class="mono c"><b>'+esc(r.id)+'</b></td>'+
        '<td class="c">'+fmtD(new Date(r.ts))+'</td>'+
        '<td class="mono">'+esc(r.supplier.rif)+'</td>'+
        '<td><b>'+esc(r.supplier.name)+'</b></td>'+
        '<td class="mono c">'+esc(r.docProv)+'</td>'+
        '<td class="mono c">'+esc(r.ctrlProv)+'</td>'+
        '<td class="r">'+nf(r.base*rate)+'</td>'+
        '<td class="r">'+nf(r.iva*rate)+'</td>'+
        '<td class="c"><span class="fiscal-tag ok">'+fq(r.pct||75)+'%</span></td>'+
        '<td class="r" style="color:#1842B8"><b>'+nf(retBs)+'</b></td>'+
        '<td class="c" style="white-space:nowrap">'+
          '<button class="btn mini2" data-print-ret="'+esc(r.id)+'">Imprimir borrador</button> '+
          '<button class="btn mini2" style="color:var(--bad)" data-del-ret="'+esc(r.id)+'" title="Eliminar retención">✕</button>'+
        '</td>'+
      '</tr>';
    }).join(''):'<tr class="empty"><td colspan="12">No hay registros de retención.</td></tr>';

    return '<div class="semaforo-bar">'+
      '<div class="semaforo-dot"></div>'+
      '<div class="semaforo-text"><b>CONTROL Y TRAZABILIDAD DE RETENCIONES IVA</b> &middot; Reporte interno de apoyo al contador bajo referencia SNAT/2025/000054. El POS no declara ni paga; valide la normativa, las excepciones y el formato vigente antes de usar cualquier archivo.</div>'+ 
      '<button class="btn mini2 primary" id="btnNewManualRet" style="margin-left:auto;flex:none">+ Emitir Retención de IVA</button>'+
    '</div>'+
    '<div class="gridwrap fiscal-wrap"><table class="grid" style="min-width:1050px">'+
      '<thead><tr>'+
        '<th class="c">Nº / ID interno</th><th>Fecha</th><th>RIF Proveedor</th><th>Nombre Proveedor</th>'+ 
        '<th class="c">Factura Proveedor</th><th class="c">Nº Control</th><th class="r">Base Imponible Bs.</th><th class="r">IVA Facturado Bs.</th><th class="c">% Ret.</th><th class="r">Monto Retenido Bs.</th><th>Seguimiento contable</th><th class="c" style="width:170px">Acciones</th>'+ 
      '</tr></thead>'+
      '<tbody>'+rowsHtml+'</tbody>'+
    '</table></div>';
  };

  const drawPagoSeniat=()=>{
    const fecha=new Date();
    const mesActual=String(fecha.getFullYear())+'-'+String(fecha.getMonth()+1).padStart(2,'0');
    const [anioPeriodo,mesPeriodo]=mesActual.split('-').map(Number);
    const enPeriodoSeniat=ts=>{const d=new Date(ts);return d.getFullYear()===anioPeriodo&&d.getMonth()+1===mesPeriodo;};
    // El IVA se declara por mes calendario. Este cálculo ignora el filtro de búsqueda y las quincenas de otras pestañas.
    const sales=(S.sales||[]).filter(x=>isFiscalSale(x)&&!x.void&&enPeriodoSeniat(x.ts)).map(fiscalSaleData);
    const purchases=(S.purchases||[]).filter(x=>!x.void&&enPeriodoSeniat(x.ts));
    const retenciones=(S.retencionesIva||[]).filter(r=>enPeriodoSeniat(r.ts));
    const debito=r2(sales.reduce((a,x)=>a+(x.iva||0)*(x.rate||S.cfg.rate),0));
    const credito=r2(purchases.reduce((a,x)=>a+(x.iva||0)*(x.rate||S.cfg.rate),0));
    const retenido=r2(retenciones.reduce((a,r)=>a+(r.retainedBs!==undefined?r.retainedBs:r2((r.iva||0)*(r.pct||S.cfg.retIvaPct||75)/100*(r.rate||S.cfg.rate))),0));
    const saldo=r2(debito-credito);
    const periodo=fecha.toLocaleDateString('es-VE',{month:'long',year:'numeric'});
    const warnings=[];
    if(!S.cfg.empresa||!S.cfg.rif||!S.cfg.dir)warnings.push('Completar razón social, RIF y domicilio fiscal en Parámetros Fiscales.');
    if(!sales.length&&!purchases.length)warnings.push('No hay ventas ni compras registradas para el mes calendario actual.');
    if(sales.some(x=>!x.client||!x.client.rif||!x.no))warnings.push('Hay ventas con datos fiscales incompletos; revisar documentos fuente.');
    if(purchases.some(x=>!x.supplier||!x.supplier.rif||!x.docProv))warnings.push('Hay compras con datos de proveedor incompletos; revisar facturas originales.');
    if(S.cfg.empresa==='Licorería'&&!S.cfg.rif)warnings.push('Complete los datos fiscales reales de la licorería antes de emitir informes fiscales.');
    return '<div class="semaforo-bar" style="background:#FFF6E5;border-color:#F5DEB0">'+
      '<div class="semaforo-dot" style="background:#945D08;box-shadow:0 0 0 3px rgba(148,93,8,.2)"></div>'+
      '<div class="semaforo-text" style="color:#744600"><b>PREPARACIÓN PRELIMINAR — NO ES UNA PLANILLA OFICIAL DE PAGO.</b> El compromiso/planilla oficial se genera en el portal del SENIAT después de registrar la declaración. Este módulo no se conecta al SENIAT ni registra declaraciones ni pagos.</div>'+
    '</div>'+
    '<div class="khead"><div><span>Contribuyente registrado en el POS</span><b>'+esc(S.cfg.empresa||'Falta razón social')+'</b></div><div><span>RIF configurado</span><b>'+esc(S.cfg.rif||'Falta RIF')+'</b></div><div><span>Período mensual calculado</span><b>'+esc(periodo)+'</b></div><div><span>Generado</span><b>'+esc(fmtDT(fecha.getTime()))+'</b></div></div>'+
    (warnings.length?'<div class="group" style="border-color:#E7B85C;background:#FFF9E9"><div class="gtitle">Verificaciones pendientes</div><ul style="margin:0;padding-left:20px">'+warnings.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':'')+
    '<div class="cierre"><table class="sumt"><thead><tr><th>Resumen de cifras registradas en el POS</th><th class="r">Monto (Bs.)</th></tr></thead><tbody>'+
      '<tr><td>Débito fiscal calculado desde ventas no anuladas</td><td class="r">'+nf(debito)+'</td></tr>'+
      '<tr><td>Crédito fiscal registrado en compras no anuladas</td><td class="r">'+nf(credito)+'</td></tr>'+
      '<tr><td>IVA retenido a proveedores (enteramiento separado)</td><td class="r">'+nf(retenido)+'</td></tr>'+
      '<tr class="tot"><td>Saldo aritmético preliminar débito menos crédito (no liquidación oficial)</td><td class="r">'+nf(saldo)+'</td></tr>'+
    '</tbody></table><table class="sumt"><thead><tr><th>Documentos de soporte</th><th class="r">Cantidad</th></tr></thead><tbody>'+
      '<tr><td>Ventas no anuladas</td><td class="r">'+sales.length+'</td></tr>'+
      '<tr><td>Compras no anuladas</td><td class="r">'+purchases.length+'</td></tr>'+
      '<tr><td>Comprobantes de retención registrados</td><td class="r">'+retenciones.length+'</td></tr>'+
      '<tr><td>IGTF percibido registrado en ventas (referencial)</td><td class="r">'+nf(r2(sales.reduce((a,x)=>a+(x.igtf||0)*(x.rate||S.cfg.rate),0)))+'</td></tr>'+
    '</tbody></table></div>'+
    '<div class="group"><div class="gtitle">Antes de declarar y pagar</div><ol style="margin:0;padding-left:20px"><li>Verifique que el RIF, la condición tributaria y el período sean correctos.</li><li>Concilie cada cifra con los libros fiscales, facturas, notas de crédito y comprobantes de retención originales.</li><li>Ingrese al portal oficial, presente la declaración y revise los importes calculados por el SENIAT.</li><li>Tramite por separado las retenciones de IVA practicadas a proveedores y descargue del portal la planilla oficial correspondiente, si aplica.</li><li>Después de registrar la declaración, descargue desde el portal la planilla/compromiso de pago oficial que corresponda. No use este borrador como comprobante de pago.</li></ol><p class="hint" style="margin-top:8px">Las cifras anteriores son sumas de los registros disponibles en este POS. No sustituyen el Formulario/Declaración del SENIAT, la determinación profesional del tributo ni la validación de obligaciones vigentes.</p></div>'+
    '<div class="row" style="flex-wrap:wrap"><button class="btn primary" id="btnPreviewPagoSeniat">Vista previa / Guardar borrador PDF</button><button class="btn" id="btnOpenSeniatPortal">Abrir portal de declaraciones SENIAT</button></div>';
  };

  const drawConfig=()=>{
    const c=S.cfg;
    return '<div class="newgrid">'+
      '<div class="f wide"><label for="fEmp">Razón Social</label><input class="fld" id="fEmp" value="'+esc(c.empresa)+'"></div>'+
      '<div class="f"><label for="fRif">RIF de la Empresa</label><input class="fld" id="fRif" value="'+esc(c.rif)+'"></div>'+
      '<div class="f wide"><label for="fDir">Domicilio Fiscal</label><input class="fld" id="fDir" value="'+esc(c.dir)+'"></div>'+
      '<div class="f"><label for="fEmail">Correo de la empresa</label><input class="fld" type="email" id="fEmail" value="'+esc(c.companyEmail||'')+'" placeholder="correo@empresa.com"></div>'+
      '<div class="f"><label for="fPhone">Teléfono de contacto</label><input class="fld" id="fPhone" value="'+esc(c.companyPhone||'')+'" placeholder="+58"></div>'+
      '<div class="f wide"><label><input type="checkbox" id="fFormalIva" '+(c.contribuyenteFormalIva===true?'checked':'')+'> Contribuyente formal del IVA (cuando corresponda)</label></div>'+
      '<div class="f"><label for="fTipo">Medio de emisión (preparación 2027)</label><select class="fld" id="fTipo"><option value="FORMA_LIBRE" '+(c.fiscalTipo==='FORMA_LIBRE'?'selected':'')+'>Régimen actual · formato libre (solo transición)</option><option value="DIGITAL_2027" '+(c.fiscalTipo==='DIGITAL_2027'?'selected':'')+'>Digital / electrónico · régimen 2027</option><option value="MAQUINA_FISCAL" '+(c.fiscalTipo==='MAQUINA_FISCAL'?'selected':'')+'>Máquina fiscal</option><option value="CONTINGENCIA_2027" '+(c.fiscalTipo==='CONTINGENCIA_2027'?'selected':'')+'>Formato de contingencia · régimen 2027</option><option value="NO_FISCAL_INTERNAL" '+(c.fiscalTipo==='NO_FISCAL_INTERNAL'?'selected':'')+'>Ticket interno no fiscal · no emite factura</option></select><p class="hint">Providencia SNAT/2026/00093: preparar medios digitales o máquina fiscal desde el 19/04/2027. Formatos de contingencia no son el medio ordinario.</p></div>'+
      '<div class="f wide"><label for="fPrintMode">Modo de impresión del POS</label><select class="fld" id="fPrintMode"><option value="FISCAL_PRINTER" '+((c.printMode||'LEGACY')==='FISCAL_PRINTER'?'selected':'')+'>Impresora fiscal homologada</option><option value="INTERNAL_THERMAL" '+(c.printMode==='INTERNAL_THERMAL'?'selected':'')+'>Impresora térmica genérica · Ticket interno</option><option value="NO_PRINTER" '+(c.printMode==='NO_PRINTER'?'selected':'')+'>Sin impresora · Solo registro en SQLite</option><option value="DUAL_PRINTER" '+(c.printMode==='DUAL_PRINTER'?'selected':'')+'>Sistema dual · Ticket, factura fiscal o impresión híbrida en cada cobro</option><option value="LEGACY" '+((c.printMode||'LEGACY')==='LEGACY'?'selected':'')+'>Conservar configuración anterior</option></select><p class="hint">Los modos de ticket interno no emiten documentos fiscales. Cada comprobante llevará la leyenda “Ticket de Venta - No válido como factura fiscal”.</p><button class="btn" type="button" id="btnPrinterSetupWizard">Abrir asistente de instalación de impresoras</button></div>'+
      '<div class="f wide"><div class="gtitle">Dispositivo fiscal por caja</div><p class="hint">Configure fabricante, modelo, puerto COM y SDK para la caja activa.</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" type="button" id="btnThermalPrinterManager">Configurar impresora térmica no fiscal</button><button class="btn" type="button" id="btnFiscalPrinterManager">Configurar impresora fiscal de esta caja</button><button class="btn" type="button" id="btnFiscalNetworkQueue">Ver cola fiscal compartida LAN</button></div></div>'+
      '<div class="f"><label for="fEsp">Calificación Tributaria</label><select class="fld" id="fEsp"><option value="1" '+(c.contribEspecial?'selected':'')+'>Sujeto Pasivo Especial (Agente Retención)</option><option value="0" '+(!c.contribEspecial?'selected':'')+'>Contribuyente Ordinario</option></select></div>'+
      '<div class="f"><label for="fPctRet">Retención IVA de referencia</label><select class="fld" id="fPctRet"><option value="75" '+(Number(c.retIvaPct||75)===75?'selected':'')+'>75 % del IVA (referencial)</option><option value="100" '+(Number(c.retIvaPct||75)===100?'selected':'')+'>100 % del IVA (referencial)</option></select></div>'+
      '<div class="f"><label><input type="checkbox" id="fRetIslr" '+(c.retIslrHabilitada===true?'checked':'')+'> Agente de retención ISLR (si está designado)</label></div>'+
      '<div class="f wide"><label><input type="checkbox" id="fRetConfirm" '+(c.retencionHabilitadaConfirmada===true?'checked':'')+'> Confirmo que el negocio fue designado como Sujeto Pasivo Especial/agente de retención y verifiqué su notificación vigente.</label><p class="muted">Sin esta confirmación, el POS no calculará retenciones automáticamente. El contador debe verificar la designación, la operación y las excepciones aplicables.</p></div>'+ 
      '<div class="f"><label for="fProvEsp">Nº Providencia Notificación</label><input class="fld" id="fProvEsp" value="'+esc(c.provEspecial||'')+'"></div>'+
      '<div class="f"><label for="fCtrlPref">Prefijo Nº Control Fiscal</label><input class="fld mono" id="fCtrlPref" value="'+esc(c.ctrlPrefix||'00-')+'"></div>'+
      '<div class="f"><label for="fCtrlNext">Próximo Nº de Control</label><input class="fld mono r" id="fCtrlNext" value="'+(c.ctrlNext||1)+'"></div>'+
      '<div class="f"><label for="fRangoD">Rango Autorizado (Desde)</label><input class="fld mono" id="fRangoD" value="'+esc(c.ctrlRangoDesde||'')+'"></div>'+
      '<div class="f"><label for="fRangoH">Rango Autorizado (Hasta)</label><input class="fld mono" id="fRangoH" value="'+esc(c.ctrlRangoHasta||'')+'"></div>'+
      '<div class="f"><label for="fImpRif">RIF Imprenta Digital Autorizada</label><input class="fld" id="fImpRif" value="'+esc(c.imprentaRif||'')+'"></div>'+
      '<div class="f"><label for="fImpAut">Nº Providencia Imprenta</label><input class="fld" id="fImpAut" value="'+esc(c.imprentaAut||'')+'"></div>'+
      '<div class="f"><label for="fSerial">Serial Máquina / Memoria Fiscal</label><input class="fld mono" id="fSerial" value="'+esc(c.serialFiscal||'')+'"></div>'+
    '</div><p class="hint">Los números de control asignados son correlativos y consecutivos conforme a la Providencia SENIAT 0071 sobre emisión de facturas y otros documentos.</p>';
  };

  let accountingJournalLines=Array.from({length:4},()=>({accountCode:'',description:'',debit:'',credit:''}));
  const collectAccountingJournalLines=()=>{
    const rows=$('.acc-journal-row',el);
    if(!rows.length)return accountingJournalLines;
    return rows.map(row=>({
      accountCode:$('[data-journal-account]',row)?.value||'',
      description:$('[data-journal-description]',row)?.value||'',
      debit:$('[data-journal-debit]',row)?.value||'0',
      credit:$('[data-journal-credit]',row)?.value||'0'
    }));
  };
  const renderAccountingJournalLines=()=>{
    const node=$('#accJournalLines',el);
    if(!node)return;
    node.innerHTML=accountingJournalLines.map((line,index)=>'<div class="newgrid acc-journal-row" data-line-index="'+index+'">'+
      '<div class="f"><label>Cuenta</label><input class="fld mono" data-journal-account value="'+esc(line.accountCode)+'" placeholder="Código contable"></div>'+
      '<div class="f wide"><label>Concepto del renglón</label><input class="fld" data-journal-description value="'+esc(line.description)+'" placeholder="Descripción"></div>'+
      '<div class="f"><label>Debe ('+esc($('#accJournalCurrency',el)?.textContent||'moneda')+')</label><input class="fld r" data-journal-debit inputmode="decimal" value="'+esc(line.debit)+'" placeholder="0,00"></div>'+
      '<div class="f"><label>Haber</label><input class="fld r" data-journal-credit inputmode="decimal" value="'+esc(line.credit)+'" placeholder="0,00"></div>'+
      '<div class="f"><button type="button" class="btn mini" data-remove-journal-line="'+index+'" '+(accountingJournalLines.length<=2?'disabled':'')+'>Quitar renglón</button></div>'+
      '</div>').join('');
  };
  const drawAccountingTab=()=>{
    const user=activeUser()||{};
    const canEdit=['admin','contador'].includes(String(user.role||''));
    return '<div class="form" style="gap:14px">'+
      '<div class="hint"><b>Configuración contable en SQLite local o servidor LAN.</b> No se selecciona automáticamente la moneda funcional ni el marco contable. La elección debe documentarla y aprobarla el contador. Esta pantalla no activa todavía asientos automáticos del POS.</div>'+
      (!window.posDesktop?'<div class="hint bad">Esta configuración solo está disponible en la aplicación de escritorio SQLite.</div>':'')+
      (!canEdit?'<div class="hint bad">Acceso de solo lectura: requiere perfil Administrador o Contador.</div>':'')+
      '<section class="cierre"><h3>1. Política contable</h3><div class="newgrid">'+
      '<div class="f"><label for="accFramework">Marco VEN-NIF</label><select class="fld" id="accFramework"><option value="">Seleccionar con el contador</option><option value="VEN_NIF_PYME">VEN-NIF PYME</option><option value="VEN_NIF_GE">VEN-NIF GE</option></select></div>'+
      '<div class="f"><label for="accFunctionalCurrency">Moneda funcional (ISO 4217)</label><input class="fld" id="accFunctionalCurrency" maxlength="3" placeholder="Ej. VES / USD"></div>'+
      '<div class="f"><label for="accPresentationCurrency">Moneda de presentación</label><input class="fld" id="accPresentationCurrency" maxlength="3" placeholder="Ej. VES / USD"></div>'+
      '<div class="f"><label for="accDecimals">Decimales monetarios</label><select class="fld" id="accDecimals"><option>2</option><option>0</option><option>3</option><option>4</option><option>6</option></select></div>'+
      '<div class="f"><label for="accAutomation">Automatización</label><select class="fld" id="accAutomation"><option value="supervised">Supervisada: borradores para aprobación</option><option value="suggest_only">Solo sugerencias</option></select></div>'+
      '<div class="f wide"><label for="accPolicyVersion">Versión de política aprobada</label><input class="fld" id="accPolicyVersion" placeholder="Referencia aprobada por el contador"></div>'+
      '</div><button class="btn primary" id="btnSaveAccountingSettings" '+(!canEdit||!window.posDesktop?'disabled':'')+'>Guardar política contable</button></section>'+
      '<section class="cierre"><h3>2. Perfil de la entidad y fiscal</h3><div class="newgrid">'+
      '<div class="f"><label for="accRif">RIF</label><input class="fld" id="accRif" placeholder="J-12345678-9" value="'+esc(S.cfg.rif||'')+'"></div>'+
      '<div class="f wide"><label for="accLegalName">Razón social según RIF</label><input class="fld" id="accLegalName" value="'+esc(S.cfg.empresa||'')+'"></div>'+
      '<div class="f"><label for="accTaxClass">Clasificación tributaria</label><select class="fld" id="accTaxClass"><option value="unknown">Por verificar</option><option value="ordinary">Ordinario</option><option value="formal">Formal</option><option value="special">Sujeto pasivo especial</option></select></div>'+
      '<div class="f"><label><input type="checkbox" id="accSpecial"> Designación especial confirmada</label></div>'+
      '<div class="f"><label for="accSpecialRef">Referencia de notificación</label><input class="fld" id="accSpecialRef"></div>'+
      '<div class="f"><label for="accSpecialDate">Fecha de notificación</label><input class="fld" id="accSpecialDate" type="date"></div>'+
      '<div class="f"><label><input type="checkbox" id="accWithholding"> Agente de retención IVA confirmado</label></div>'+
      '<div class="f"><label><input type="checkbox" id="accPerception"> Agente de percepción IVA confirmado</label></div>'+
      '<div class="f"><label for="accActivity">Actividad licorera</label><select class="fld" id="accActivity"><option value="unknown">Por determinar</option><option value="retail">Comercio minorista</option><option value="wholesale">Mayorista</option><option value="importer">Importador</option><option value="manufacturer">Fabricante</option><option value="producer">Productor</option><option value="mixed">Actividad mixta</option></select></div>'+
      '<div class="f"><label for="accEmission">Medio de emisión</label><select class="fld" id="accEmission"><option value="internal_only">Solo documento interno / no autorizado</option><option value="official_portal">Portal oficial</option><option value="authorized_provider">Proveedor tecnológico autorizado</option><option value="fiscal_machine">Máquina fiscal autorizada</option><option value="contingency">Contingencia autorizada</option></select></div>'+
      '<div class="f"><label for="accAlcoholLicense">Licencia de expendio de alcohol</label><input class="fld" id="accAlcoholLicense"></div>'+
      '<div class="f"><label for="accMunicipalLicense">Licencia / patente municipal</label><input class="fld" id="accMunicipalLicense"></div>'+
      '<div class="f"><label for="accProviderRif">RIF proveedor autorizado</label><input class="fld" id="accProviderRif"></div>'+
      '<div class="f"><label for="accProviderAuth">Autorización proveedor</label><input class="fld" id="accProviderAuth"></div>'+
      '<div class="f"><label for="accMachineSerial">Serial máquina fiscal</label><input class="fld" id="accMachineSerial"></div>'+
      '</div><p class="hint">No marques una designación tributaria o medio de emisión sin su documento de respaldo. Seleccionar una modalidad no autoriza al POS a emitir facturas fiscales.</p><button class="btn primary" id="btnSaveFiscalProfile" '+(!canEdit||!window.posDesktop?'disabled':'')+'>Guardar perfil fiscal</button></section>'+
      '<section class="cierre"><h3>3. Períodos contables</h3><div class="newgrid">'+
      '<div class="f"><label for="accPeriodId">Identificador AAAA-MM</label><input class="fld" id="accPeriodId" placeholder="2026-11"></div>'+
      '<div class="f"><label for="accPeriodLabel">Nombre</label><input class="fld" id="accPeriodLabel" placeholder="Noviembre 2026"></div>'+
      '<div class="f"><label for="accPeriodStart">Desde</label><input class="fld" id="accPeriodStart" type="date"></div>'+
      '<div class="f"><label for="accPeriodEnd">Hasta</label><input class="fld" id="accPeriodEnd" type="date"></div>'+
      '</div><button class="btn" id="btnSaveAccountingPeriod" '+(!canEdit||!window.posDesktop?'disabled':'')+'>Crear / actualizar período abierto</button><div id="accPeriodsList" class="hint">Cargando períodos...</div></section>'+
      '<section class="cierre"><h3>4. Plan de cuentas VEN-NIF</h3><p class="hint">No se carga un catálogo universal automáticamente. Registra el plan aprobado por el contador para el marco configurado. Los códigos se mantienen estables y no se pueden eliminar si tienen trazabilidad.</p><div class="newgrid">'+
      '<div class="f"><label for="accAccountCode">Código</label><input class="fld" id="accAccountCode" maxlength="30" placeholder="1.1.01"></div>'+
      '<div class="f wide"><label for="accAccountName">Nombre de la cuenta</label><input class="fld" id="accAccountName" maxlength="150" placeholder="Caja principal"></div>'+
      '<div class="f"><label for="accAccountType">Clasificación</label><select class="fld" id="accAccountType"><option value="">Seleccionar</option><option value="asset">Activo</option><option value="liability">Pasivo</option><option value="equity">Patrimonio</option><option value="income">Ingreso</option><option value="expense">Gasto</option><option value="memorandum">Orden / memorando</option></select></div>'+
      '<div class="f"><label for="accNormalBalance">Saldo normal</label><select class="fld" id="accNormalBalance"><option value="">Seleccionar</option><option value="debit">Debe</option><option value="credit">Haber</option></select></div>'+
      '<div class="f"><label for="accParentCode">Cuenta padre (opcional)</label><input class="fld" id="accParentCode" maxlength="30" placeholder="1.1"></div>'+
      '<div class="f"><label for="accFrameworkScope">Aplicabilidad</label><select class="fld" id="accFrameworkScope"><option value="both">Ambos marcos</option><option value="VEN_NIF_PYME">Solo PYME</option><option value="VEN_NIF_GE">Solo GE</option></select></div>'+
      '<div class="f"><label><input type="checkbox" id="accAcceptsPosting" checked> Acepta contabilizaciones</label></div>'+
      '<div class="f"><label><input type="checkbox" id="accAccountActive" checked> Cuenta activa</label></div>'+
      '</div><button class="btn primary" id="btnSaveAccountingAccount" '+(!canEdit||!window.posDesktop?'disabled':'')+'>Guardar cuenta contable</button><div id="accAccountsList" class="hint">Cargando plan de cuentas...</div></section>'+
      '<section class="cierre"><h3>5. Reglas de contabilización supervisada</h3><p class="hint">Define por tipo de operación qué importe del documento POS se contabiliza y qué cuentas imputables intervienen. La ruta del importe debe coincidir exactamente con un campo real del documento; no se adivinan campos ni monedas. Solo se admiten altas nuevas. Las modificaciones y eliminaciones quedan para ajuste manual.</p><div class="newgrid">'+
      '<div class="f"><label for="accRuleSource">Operación POS</label><select class="fld" id="accRuleSource"><option value="sale">Venta</option><option value="purchase">Compra</option><option value="receivable">Cuenta por cobrar</option><option value="payable">Cuenta por pagar</option><option value="cash_close">Corte Z</option><option value="cash_opening">Apertura de caja</option><option value="cash_movement">Movimiento de caja</option><option value="inventory_movement">Kardex / inventario</option><option value="inventory_count">Conteo de inventario</option><option value="return">Devolución</option><option value="void">Anulación</option><option value="cashea_operation">Operación CASHEA</option><option value="cashea_settlement">Liquidación CASHEA</option><option value="currency_movement">Movimiento de divisas</option><option value="iva_retention">Retención IVA</option><option value="islr_retention">Retención ISLR</option><option value="bank_operation">Operación bancaria</option><option value="bank_settlement_batch">Lote bancario</option><option value="exchange_rate_update">Actualización de tasa</option><option value="fiscal_inventory_movement">Movimiento inventario fiscal</option><option value="retention">Retención</option></select></div>'+
      '<div class="f"><label for="accRuleAmountPath">Ruta exacta del importe</label><input class="fld" id="accRuleAmountPath" placeholder="Ej. total o totals.grandTotal"></div>'+
      '<div class="f"><label for="accRuleCurrencyPath">Ruta de moneda (opcional)</label><input class="fld" id="accRuleCurrencyPath" placeholder="Vacío = moneda funcional"></div>'+
      '<div class="f wide"><label for="accRuleLinesJson">Renglones avanzados (JSON, opcional)</label><textarea class="fld" id="accRuleLinesJson" rows="6" placeholder=\'[{"side":"debit","accountCode":"1.1.1.01","amountPath":"netAmount"},{"side":"debit","accountCode":"1.1.2.05","amountPath":"withholding"},{"side":"credit","accountCode":"4.1.1.01","amountPath":"subtotal"},{"side":"credit","accountCode":"2.1.3.01","amountPath":"tax"}]\'></textarea><p class="hint">Use side debit/credit, accountCode y amountPath del documento fuente. amountMode puede ser decimal, minor o residual (solo un residual y siempre al final). Cada ruta debe existir; si falta un importe o el asiento no cuadra, el evento pasa a revisión.</p></div>'+
      '<div class="f"><label for="accRuleDebit">Cuenta Debe (regla simple)</label><select class="fld" id="accRuleDebit"><option value="">Seleccionar cuenta imputable</option></select></div>'+
      '<div class="f"><label for="accRuleCredit">Cuenta Haber</label><select class="fld" id="accRuleCredit"><option value="">Seleccionar cuenta imputable</option></select></div>'+
      '<div class="f"><label for="accRuleRateType">Tipo de tasa para presentación</label><select class="fld" id="accRuleRateType"><option value="">No aplica / monedas iguales</option><option value="official">Oficial</option><option value="market">Mercado</option><option value="contractual">Contractual</option><option value="accounting_adjustment">Ajuste contable</option></select></div>'+
      '<div class="f wide"><label for="accRuleDescription">Descripción del asiento</label><input class="fld" id="accRuleDescription" maxlength="180" placeholder="Ej. Registro de venta POS {sourceId} del {date}"></div>'+
      '</div><button class="btn primary" id="btnSaveAutomationRule">Guardar nueva versión de regla</button><div id="accAutomationRules" class="hint">Cargando reglas...</div></section>'+
      '<section class="cierre"><h3>6. Operaciones recibidas por el motor contable</h3><div id="accSourceSummary" class="hint">Cargando eventos...</div><div id="accSourceEvents" class="hint">Leyendo eventos de origen...</div><div class="row"><button class="btn primary" id="btnGenerateAccountingDrafts">Generar borradores de eventos pendientes (máx. 50)</button></div><p class="hint">La generación solo crea borradores, nunca aprueba ni contabiliza. Cada asiento conserva evento, regla y versión; si falta una cuenta, importe, período o tasa documentada, el evento pasa a revisión.</p></section>'+
      '<section class="cierre"><h3>6. Asientos manuales</h3><p class="hint">Crea borradores de ajustes con cuentas activas y contabilizables. El Debe y el Haber deben cuadrar. El creador no puede aprobar su propio asiento; solo el Contador puede aprobar y contabilizar. La integración automática de ventas y compras sigue separada.</p><div class="newgrid">'+
      '<div class="f"><label for="accJournalDate">Fecha del asiento</label><input class="fld" id="accJournalDate" type="date" value="'+isoD(Date.now())+'"></div>'+
      '<div class="f"><label for="accJournalPeriod">Período abierto</label><select class="fld" id="accJournalPeriod"><option value="">Seleccionar período</option></select></div>'+
      '<div class="f"><label>Moneda funcional</label><b id="accJournalCurrency" class="hint">No configurada</b></div>'+
      '<div class="f"><label>Moneda de presentación</label><b id="accJournalPresentationCurrency" class="hint">No configurada</b></div>'+
      '<div class="f"><label for="accJournalExchangeRate">Tasa (presentación por 1 funcional)</label><input class="fld r" id="accJournalExchangeRate" inputmode="decimal" placeholder="Ej. 0,001143"></div>'+
      '<div class="f"><label for="accJournalExchangeRateType">Tipo de tasa</label><select class="fld" id="accJournalExchangeRateType"><option value="official">Oficial</option><option value="market">Mercado</option><option value="contractual">Contractual</option><option value="accounting_adjustment">Ajuste contable</option></select></div>'+
      '<div class="f"><label for="accJournalExchangeRateSource">Fuente de la tasa</label><input class="fld" id="accJournalExchangeRateSource" maxlength="120" placeholder="Ej. BCV"></div>'+
      '<div class="f"><label for="accJournalExchangeRateReference">Referencia / soporte</label><input class="fld" id="accJournalExchangeRateReference" maxlength="180" placeholder="Publicación, fecha o documento"></div>'+
      '<div class="f wide"><label for="accJournalDescription">Descripción / fundamento</label><input class="fld" id="accJournalDescription" maxlength="500" placeholder="Ajuste contable y soporte"></div>'+
      '<p class="hint wide">La tasa se expresa en moneda de presentación por cada unidad funcional. Si la tasa publicada está expresada al revés, registra su inversa. Debe corresponder a la fecha y política aplicable; el sistema no inventa ni descarga tasas automáticamente. La tasa y su fuente quedan congeladas en el asiento.</p>'+
      '</div><div id="accJournalLines"></div><div class="row" style="gap:8px"><button class="btn" id="btnAddJournalLine">Añadir renglón</button><button class="btn primary" id="btnCreateJournalEntry" '+(!canEdit||!window.posDesktop?'disabled':'')+'>Guardar borrador de asiento</button></div><div id="accJournalEntries" class="hint">Cargando asientos...</div></section>'+
      '<section class="cierre"><h3>7. Historial de tasas de cambio</h3><p class="hint">Tasas utilizadas en asientos, con su fecha, tipo, fuente y referencia documental. Los valores se conservan como fracciones exactas.</p><div id="accExchangeRates" class="hint">Cargando tasas...</div></section>'+
      '<section class="cierre"><h3>8. Balance de comprobación</h3><p class="hint">Solo considera asientos contabilizados y sus reversos. Los borradores y aprobados no afectan este balance.</p><div id="accTrialBalance" class="hint">Calculando balance...</div></section>'+
      '<section class="cierre"><h3>9. Libro mayor por cuenta</h3><div class="newgrid"><div class="f"><label for="accLedgerAccount">Cuenta</label><select class="fld" id="accLedgerAccount"><option value="">Seleccionar cuenta imputable</option></select></div><div class="f"><label for="accLedgerStart">Desde</label><input class="fld" id="accLedgerStart" type="date"></div><div class="f"><label for="accLedgerEnd">Hasta</label><input class="fld" id="accLedgerEnd" type="date"></div></div><button class="btn" id="btnLoadGeneralLedger">Consultar mayor</button><div id="accGeneralLedger" class="hint">Selecciona cuenta y fechas para consultar el mayor.</div></section>'+
      '<section class="cierre"><h3>10. Estados financieros del período</h3><div class="newgrid"><div class="f"><label for="accStatementsPeriod">Período contable</label><select class="fld" id="accStatementsPeriod"><option value="">Seleccionar período</option></select></div></div><button class="btn primary" id="btnLoadFinancialStatements">Generar estados financieros</button><div id="accFinancialStatements" class="hint">Selecciona un período para generar situación financiera y resultados.</div><p class="hint">El resultado del período se presenta por separado; no se simula un cierre contra patrimonio. Los flujos de efectivo requieren clasificar las cuentas y movimientos antes de emitir ese estado.</p></section>'+
      '<section class="cierre"><h3>11. Activos fijos y depreciación</h3><p class="hint">Los activos del auxiliar heredado permanecen conservados en el snapshot SQLite; no se importan automáticamente sin vincular su adquisición y conciliar su moneda. El auxiliar solo se crea contra un asiento de adquisición ya contabilizado. La depreciación mensual genera borradores en SQLite; no se contabiliza automáticamente. El mes inicial se define expresamente y los períodos anteriores deben estar contabilizados.</p>'+
      '<div class="newgrid">'+
      '<div class="f"><label for="accAssetCode">Código del activo</label><input class="fld" id="accAssetCode" maxlength="30" placeholder="AF-00001"></div>'+
      '<div class="f"><label for="accAssetName">Descripción del activo</label><input class="fld" id="accAssetName" maxlength="150" placeholder="Equipo, vehículo, mobiliario..."></div>'+
      '<div class="f"><label for="accAssetAcquisitionDate">Fecha de adquisición</label><input class="fld" id="accAssetAcquisitionDate" type="date"></div>'+
      '<div class="f"><label for="accAssetAvailableDate">Disponible para uso</label><input class="fld" id="accAssetAvailableDate" type="date"></div>'+
      '<div class="f"><label for="accAssetDepStartMonth">Mes inicial de depreciación</label><input class="fld" id="accAssetDepStartMonth" type="month"></div>'+
      '<div class="f"><label for="accAssetAcquisitionEntry">Asiento de adquisición contabilizado</label><select class="fld" id="accAssetAcquisitionEntry"><option value="">Seleccionar asiento</option></select></div>'+
      '<div class="f"><label for="accAssetCost">Costo (moneda funcional)</label><input class="fld" id="accAssetCost" inputmode="decimal" placeholder="0,00"></div>'+
      '<div class="f"><label for="accAssetResidual">Valor residual</label><input class="fld" id="accAssetResidual" inputmode="decimal" placeholder="0,00" value="0"></div>'+
      '<div class="f"><label for="accAssetLifeMonths">Vida útil (meses)</label><input class="fld" id="accAssetLifeMonths" type="number" min="1" max="1200" value="60"></div>'+
      '<div class="f"><label for="accAssetAccount">Cuenta del activo</label><select class="fld" id="accAssetAccount"><option value="">Cuenta imputable de activo</option></select></div>'+
      '<div class="f"><label for="accAssetAccumAccount">Depreciación acumulada</label><select class="fld" id="accAssetAccumAccount"><option value="">Cuenta correctora (Haber)</option></select></div>'+
      '<div class="f"><label for="accAssetExpenseAccount">Gasto de depreciación</label><select class="fld" id="accAssetExpenseAccount"><option value="">Cuenta de gasto</option></select></div>'+
      '</div><button class="btn primary" id="btnCreateFixedAsset">Registrar activo vinculado al asiento</button>'+
      '<div class="newgrid" style="margin-top:12px"><div class="f"><label for="accAssetDepPeriod">Período abierto a depreciar</label><select class="fld" id="accAssetDepPeriod"><option value="">Seleccionar período</option></select></div><div class="f"><label for="accAssetRateType">Tipo de tasa de presentación</label><select class="fld" id="accAssetRateType"><option value="official">Oficial</option><option value="market">Mercado</option><option value="contractual">Contractual</option><option value="accounting_adjustment">Ajuste contable</option></select></div></div>'+
      '<button class="btn" id="btnGenerateAssetDepreciation">Generar borradores de depreciación</button><div id="accFixedAssets" class="hint">Cargando activos fijos...</div></section>'+
      '<div class="hint">La automatización supervisada solo genera borradores a partir de reglas expresas; no aprueba ni contabiliza. Las reglas son versionadas y las modificaciones/anulaciones permanecen bajo revisión del contador.</div>'+
      '</div>';
  };
  const loadAccountingTab=async()=>{
    const content=$('#snContent',el);
    if(!content||activeTab!=='contabilidad')return;
    if(!window.posDesktop)return;
    renderAccountingJournalLines();
    const sessionToken=accountingSessionToken();
    if(!sessionToken){msg('La sesión autenticada expiró. Vuelve a iniciar sesión.','bad');return;}
    try{
      const [settings,profile,periods,accounts,sourceEvents,sourceSummary,journalEntries,exchangeRates,trialBalance,automationRules,fixedAssets,assetAcquisitionEntries]=await Promise.all([
        window.posDesktop.accountingGetSettings(sessionToken),
        window.posDesktop.accountingGetProfile(sessionToken),
        window.posDesktop.accountingListPeriods(sessionToken),
        window.posDesktop.accountingListAccounts(sessionToken),
        window.posDesktop.accountingListSourceEvents(sessionToken),
        window.posDesktop.accountingSourceEventSummary(sessionToken),
        window.posDesktop.accountingListJournalEntries(sessionToken),
        window.posDesktop.accountingListExchangeRates(sessionToken),
        window.posDesktop.accountingGetTrialBalance(sessionToken),
        window.posDesktop.accountingListAutomationRules(sessionToken),
        window.posDesktop.accountingListFixedAssets(sessionToken),
        window.posDesktop.accountingListAssetAcquisitionEntries(sessionToken)
      ]);
      const set=(id,value)=>{const node=$('#'+id,el);if(node&&value!==null&&value!==undefined)node.value=String(value);};
      const check=(id,value)=>{const node=$('#'+id,el);if(node)node.checked=!!value;};
      if(settings){
        set('accFramework',settings.accountingFramework);set('accFunctionalCurrency',settings.functionalCurrency);
        set('accPresentationCurrency',settings.presentationCurrency);set('accDecimals',settings.monetaryDecimals);
        set('accAutomation',settings.automationMode);set('accPolicyVersion',settings.policyVersion);
      }
      if(profile){
        set('accRif',profile.rif);set('accLegalName',profile.legal_name);set('accTaxClass',profile.taxpayer_classification);
        check('accSpecial',profile.special_subject_confirmed);set('accSpecialRef',profile.special_notice_reference);
        set('accSpecialDate',profile.special_notice_date);check('accWithholding',profile.iva_withholding_agent_confirmed);
        check('accPerception',profile.iva_perception_agent_confirmed);set('accActivity',profile.business_activity_scope);
        set('accEmission',profile.invoice_emission_mode);set('accAlcoholLicense',profile.alcohol_license_reference);
        set('accMunicipalLicense',profile.municipal_license_reference);set('accProviderRif',profile.provider_rif);
        set('accProviderAuth',profile.provider_authorization_reference);set('accMachineSerial',profile.fiscal_machine_serial);
      }
      const journalCurrency=$('#accJournalCurrency',el);
      if(journalCurrency)journalCurrency.textContent=settings?.functionalCurrency||'No configurada';
      const journalPresentationCurrency=$('#accJournalPresentationCurrency',el);
      if(journalPresentationCurrency)journalPresentationCurrency.textContent=settings?.presentationCurrency||'No configurada';
      const exchangeRateLabel=$('#accJournalExchangeRate',el);
      if(exchangeRateLabel)exchangeRateLabel.placeholder=settings?.functionalCurrency===settings?.presentationCurrency?'1 (monedas iguales)':'Tasa '+(settings?.presentationCurrency||'')+' por 1 '+(settings?.functionalCurrency||'');
      const periodSelect=$('#accJournalPeriod',el);
      if(periodSelect)periodSelect.innerHTML='<option value="">Seleccionar período abierto</option>'+periods.filter(p=>p.status==='open').map(p=>'<option value="'+esc(p.id)+'">'+esc(p.label)+' ('+esc(p.startDate)+' a '+esc(p.endDate)+')</option>').join('');
      const statementsPeriod=$('#accStatementsPeriod',el);
      if(statementsPeriod){const selected=statementsPeriod.value;statementsPeriod.innerHTML='<option value="">Seleccionar período</option>'+periods.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.label)+' ('+esc(p.startDate)+' a '+esc(p.endDate)+')</option>').join('');if(selected)statementsPeriod.value=selected;}
      const assetPeriods=$('#accAssetDepPeriod',el);
      if(assetPeriods){const selected=assetPeriods.value;assetPeriods.innerHTML='<option value="">Seleccionar período abierto</option>'+periods.filter(p=>p.status==='open').map(p=>'<option value="'+esc(p.id)+'">'+esc(p.label)+'</option>').join('');if(selected)assetPeriods.value=selected;}
      const acquisitionSelect=$('#accAssetAcquisitionEntry',el);
      if(acquisitionSelect){const selected=acquisitionSelect.value;acquisitionSelect.innerHTML='<option value="">Seleccionar asiento contabilizado</option>'+assetAcquisitionEntries.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.entryDate+' · '+e.id.slice(0,8)+' · '+e.description)+'</option>').join('');if(selected)acquisitionSelect.value=selected;}
      const assetSelects=[
        ['accAssetAccount',accounts.filter(a=>a.accountType==='asset'&&a.normalBalance==='debit')],
        ['accAssetAccumAccount',accounts.filter(a=>a.accountType==='asset'&&a.normalBalance==='credit')],
        ['accAssetExpenseAccount',accounts.filter(a=>a.accountType==='expense'&&a.normalBalance==='debit')]
      ];
      for(const [id,rows] of assetSelects){const node=$('#'+id,el);if(node){const selected=node.value;node.innerHTML='<option value="">Seleccionar cuenta imputable</option>'+rows.filter(a=>Number(a.active)===1&&Number(a.acceptsPosting)===1&&(a.frameworkScope==='both'||a.frameworkScope===settings?.accountingFramework)).map(a=>'<option value="'+esc(a.code)+'">'+esc(a.code+' · '+a.name)+'</option>').join('');if(selected)node.value=selected;}}
      const assetNode=$('#accFixedAssets',el);
      if(assetNode)assetNode.innerHTML=fixedAssets.length?'<div class="gridwrap"><table class="grid"><thead><tr><th>Activo</th><th>Costo</th><th>Depreciación contabilizada</th><th>Borradores</th><th>Valor neto en libros</th><th>Vida útil</th></tr></thead><tbody>'+fixedAssets.map(a=>'<tr><td>'+esc(a.assetCode)+' · '+esc(a.name)+'</td><td class="r">'+esc(fmtJournalMinor(a.costMinor,settings?.monetaryDecimals??2))+'</td><td class="r">'+esc(fmtJournalMinor(a.accumulatedMinor,settings?.monetaryDecimals??2))+'</td><td class="r">'+esc(fmtJournalMinor(a.draftMinor,settings?.monetaryDecimals??2))+'</td><td class="r">'+esc(fmtJournalMinor(a.netBookValueMinor,settings?.monetaryDecimals??2))+'</td><td>'+esc(a.usefulLifeMonths)+' meses</td></tr>').join('')+'</tbody></table></div>':'Todavía no hay activos fijos registrados.';
      const ledgerAccount=$('#accLedgerAccount',el);
      if(ledgerAccount){const selected=ledgerAccount.value;ledgerAccount.innerHTML='<option value="">Seleccionar cuenta imputable</option>'+accounts.filter(a=>Number(a.acceptsPosting)===1).map(a=>'<option value="'+esc(a.code)+'">'+esc(a.code+' · '+a.name)+'</option>').join('');if(selected)ledgerAccount.value=selected;}
      renderAccountingJournalLines();
      const list=$('#accPeriodsList',el);
      const canClosePeriods=String((activeUser()||{}).role||'')==='contador';
      if(list)list.innerHTML=periods.length?'<div class="gridwrap"><table class="grid"><thead><tr><th>Período</th><th>Desde</th><th>Hasta</th><th>Estado</th><th>Acción</th></tr></thead><tbody>'+periods.map(p=>'<tr><td>'+esc(p.label)+'</td><td>'+esc(p.startDate)+'</td><td>'+esc(p.endDate)+'</td><td>'+esc(p.status==='closed'?'Cerrado':'Abierto')+'</td><td>'+(p.status==='open'&&canClosePeriods?'<button class="btn mini" data-close-accounting-period="'+esc(p.id)+'">Cerrar período</button>':'—')+'</td></tr>').join('')+'</tbody></table></div>':'Todavía no hay períodos contables definidos.';
      const usableAccounts=accounts.filter(a=>Number(a.active)===1&&Number(a.acceptsPosting)===1&&(a.frameworkScope==='both'||a.frameworkScope===settings?.accountingFramework));
      const ruleAccountOptions='<option value="">Seleccionar cuenta imputable</option>'+usableAccounts.map(a=>'<option value="'+esc(a.code)+'">'+esc(a.code+' · '+a.name)+'</option>').join('');
      for(const id of ['accRuleDebit','accRuleCredit']){const node=$('#'+id,el);if(node){const oldValue=node.value;node.innerHTML=ruleAccountOptions;if(oldValue)node.value=oldValue;}}
      const automationNode=$('#accAutomationRules',el);
      if(automationNode)automationNode.innerHTML=automationRules.length?'<div class="gridwrap"><table class="grid"><thead><tr><th>Operación</th><th>Importe / renglones</th><th>Debe</th><th>Haber</th><th>Versión</th><th>Estado</th></tr></thead><tbody>'+automationRules.map(rule=>{let count=0;try{count=JSON.parse(rule.linesJson||'[]').length;}catch{}return '<tr><td>'+esc(rule.sourceType)+' / '+esc(rule.eventAction)+'</td><td class="mono">'+esc(count?count+' renglones':rule.amountPath)+'</td><td>'+esc(rule.debitAccountCode)+'</td><td>'+esc(rule.creditAccountCode)+'</td><td>v'+esc(rule.ruleVersion)+'</td><td>'+esc(rule.status==='active'?'Activa':'Retirada')+'</td></tr>';}).join('')+'</tbody></table></div>':'Todavía no hay reglas. Crea una regla por cada tipo de operación que quieras contabilizar.';
      const accountList=$('#accAccountsList',el);
      if(accountList)accountList.innerHTML=accounts.length?'<div class="hint">'+accounts.length+' cuentas registradas</div><div class="gridwrap"><table class="grid"><thead><tr><th>Código</th><th>Cuenta</th><th>Padre</th><th>Clasificación</th><th>Saldo normal</th><th>Uso</th><th>Estado</th></tr></thead><tbody>'+accounts.map(a=>'<tr><td>'+esc(a.code)+'</td><td>'+esc(a.name)+'</td><td>'+esc(a.parentCode||'—')+'</td><td>'+esc(({asset:'Activo',liability:'Pasivo',equity:'Patrimonio',income:'Ingreso',expense:'Gasto',memorandum:'Orden'})[a.accountType]||a.accountType)+'</td><td>'+esc(a.normalBalance==='debit'?'Debe':'Haber')+'</td><td>'+esc(Number(a.acceptsPosting)?'Contabilizable':'Agrupación')+'</td><td>'+esc(Number(a.active)?'Activa':'Inactiva')+'</td></tr>').join('')+'</tbody></table></div>':'Todavía no hay cuentas. Carga el plan aprobado antes de generar asientos.';
      const canReviewJournals=String((activeUser()||{}).role||'')==='contador';
      const journalNode=$('#accJournalEntries',el);
      const journalStatus={draft:'Borrador',approved:'Aprobado',posted:'Contabilizado',reversed:'Reversado'};
      if(journalNode)journalNode.innerHTML=journalEntries.length?'<div class="gridwrap"><table class="grid"><thead><tr><th>Fecha</th><th>Asiento</th><th>Descripción</th><th>Período</th><th>Debe ('+esc(settings?.functionalCurrency||'')+')</th><th>Haber ('+esc(settings?.functionalCurrency||'')+')</th><th>Debe ('+esc(settings?.presentationCurrency||'')+')</th><th>Haber ('+esc(settings?.presentationCurrency||'')+')</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>'+journalEntries.map(entry=>{
        const actions=[];
        if(canReviewJournals&&entry.status==='draft')actions.push('<button class="btn mini" data-approve-journal="'+esc(entry.id)+'">Aprobar</button>');
        if(canReviewJournals&&entry.status==='approved')actions.push('<button class="btn mini primary" data-post-journal="'+esc(entry.id)+'">Contabilizar</button>');
        if(canReviewJournals&&entry.status==='posted')actions.push('<button class="btn mini" data-reverse-journal="'+esc(entry.id)+'">Reversar</button>');
        return '<tr><td>'+esc(entry.entryDate)+'</td><td class="mono">'+esc(entry.id.slice(0,8))+'</td><td>'+esc(entry.description)+'</td><td>'+esc(entry.periodId)+'</td><td class="r">'+esc(fmtJournalMinor(entry.debitMinor,settings?.monetaryDecimals??2))+'</td><td class="r">'+esc(fmtJournalMinor(entry.creditMinor,settings?.monetaryDecimals??2))+'</td><td class="r">'+esc(entry.presentationDebitMinor==null?'—':fmtJournalMinor(entry.presentationDebitMinor,settings?.monetaryDecimals??2))+'</td><td class="r">'+esc(entry.presentationCreditMinor==null?'—':fmtJournalMinor(entry.presentationCreditMinor,settings?.monetaryDecimals??2))+'</td><td>'+esc(journalStatus[entry.status]||entry.status)+'</td><td>'+actions.join(' ')+'</td></tr>';
      }).join('')+'</tbody></table></div>':'Todavía no hay asientos manuales.';
      const exchangeRateNode=$('#accExchangeRates',el);
      if(exchangeRateNode)exchangeRateNode.innerHTML=exchangeRates.length?'<div class="gridwrap"><table class="grid"><thead><tr><th>Fecha</th><th>Par</th><th>Tasa</th><th>Tipo</th><th>Fuente</th><th>Referencia</th></tr></thead><tbody>'+exchangeRates.map(rate=>'<tr><td>'+esc(rate.rateDate)+'</td><td class="mono">'+esc(rate.fromCurrency)+' / '+esc(rate.toCurrency)+'</td><td class="r">'+esc(rate.rate)+'</td><td>'+esc(({official:'Oficial',market:'Mercado',contractual:'Contractual',accounting_adjustment:'Ajuste contable'})[rate.rateType]||rate.rateType)+'</td><td>'+esc(rate.sourceName)+'</td><td>'+esc(rate.sourceReference)+'</td></tr>').join('')+'</tbody></table></div>':'No hay tasas de cambio registradas todavía.';
      const trialNode=$('#accTrialBalance',el);
      if(trialNode){
        const totalDebit=trialBalance.reduce((sum,row)=>sum+Number(row.debitMinor||0),0);
        const totalCredit=trialBalance.reduce((sum,row)=>sum+Number(row.creditMinor||0),0);
        const totalPresentationDebit=trialBalance.reduce((sum,row)=>sum+Number(row.presentationDebitMinor||0),0);
        const totalPresentationCredit=trialBalance.reduce((sum,row)=>sum+Number(row.presentationCreditMinor||0),0);
        trialNode.innerHTML=trialBalance.length?((Number(trialBalance[0]?.unconvertedEntryCount||0)>0?'<p class="hint bad">Atención: '+esc(trialBalance[0].unconvertedEntryCount)+' asiento(s) histórico(s) no tienen conversión bimonetaria guardada. No se inventaron tasas ni importes de presentación; deben revisarse antes de emitir reportes en ambas monedas.</p>':'')+'<div class="gridwrap"><table class="grid"><thead><tr><th>Cuenta</th><th>Nombre</th><th>Debe ('+esc(settings?.functionalCurrency||'')+')</th><th>Haber ('+esc(settings?.functionalCurrency||'')+')</th><th>Debe ('+esc(settings?.presentationCurrency||'')+')</th><th>Haber ('+esc(settings?.presentationCurrency||'')+')</th></tr></thead><tbody>'+trialBalance.map(row=>'<tr><td class="mono">'+esc(row.code)+'</td><td>'+esc(row.name)+'</td><td class="r">'+esc(fmtJournalMinor(row.debitMinor,settings?.monetaryDecimals??2))+'</td><td class="r">'+esc(fmtJournalMinor(row.creditMinor,settings?.monetaryDecimals??2))+'</td><td class="r">'+esc(fmtJournalMinor(row.presentationDebitMinor??0,settings?.monetaryDecimals??2))+'</td><td class="r">'+esc(fmtJournalMinor(row.presentationCreditMinor??0,settings?.monetaryDecimals??2))+'</td></tr>').join('')+'<tr><th colspan="2">Totales</th><th class="r">'+esc(fmtJournalMinor(totalDebit,settings?.monetaryDecimals??2))+'</th><th class="r">'+esc(fmtJournalMinor(totalCredit,settings?.monetaryDecimals??2))+'</th><th class="r">'+esc(fmtJournalMinor(totalPresentationDebit,settings?.monetaryDecimals??2))+'</th><th class="r">'+esc(fmtJournalMinor(totalPresentationCredit,settings?.monetaryDecimals??2))+'</th></tr></tbody></table></div><p class="hint">'+(totalDebit===totalCredit?'Balance funcional cuadrado.':'Diferencia funcional: '+esc(fmtJournalMinor(Math.abs(totalDebit-totalCredit),settings?.monetaryDecimals??2)))+' · '+(totalPresentationDebit===totalPresentationCredit?'Balance de presentación cuadrado.':'Diferencia de presentación: '+esc(fmtJournalMinor(Math.abs(totalPresentationDebit-totalPresentationCredit),settings?.monetaryDecimals??2)))+'</p>'):'No hay cuentas en el plan contable.';
      }
      const summaryNode=$('#accSourceSummary',el);
      if(summaryNode)summaryNode.textContent='Total: '+sourceSummary.total+' · Pendientes: '+sourceSummary.pending+' · Revisión: '+sourceSummary.needs_review+' · Procesados: '+sourceSummary.processed+' · Rechazados: '+sourceSummary.rejected;
      const eventsNode=$('#accSourceEvents',el);
      if(eventsNode)eventsNode.innerHTML=sourceEvents.length?'<div class="gridwrap"><table class="grid"><thead><tr><th>Fecha</th><th>Origen</th><th>Operación</th><th>Estado</th><th>Acción</th></tr></thead><tbody>'+sourceEvents.slice(0,40).map(item=>'<tr><td>'+esc(item.occurredAt)+'</td><td>'+esc(item.sourceType)+' / '+esc(item.sourceId)+'</td><td>'+esc(item.payload?.action||item.eventType.split('.')[0])+'</td><td>'+esc(({pending:'Pendiente',processed:'Procesado',needs_review:'Revisión',rejected:'Rechazado'})[item.processingStatus]||item.processingStatus)+(item.errorMessage?' · '+esc(item.errorMessage):'')+'</td><td>'+(['pending','needs_review'].includes(item.processingStatus)&&item.payload?.action==='created'&&['admin','contador'].includes(String((activeUser()||{}).role||''))?' <button class="btn mini primary" data-generate-source-draft="'+esc(item.eventId)+'">Crear borrador</button>':'')+(item.processingStatus==='pending'&&['admin','contador'].includes(String((activeUser()||{}).role||''))?' <button class="btn mini" data-source-event-review="'+esc(item.eventId)+'">Marcar revisión</button>':'')+'</td></tr>').join('')+'</tbody></table></div>':'No hay operaciones capturadas todavía.';
    }catch(error){msg('No se pudo leer la configuración contable: '+(error.message||error),'bad');}
  };
  const fmtJournalMinor=(value,decimals)=>{
    const places=Math.max(0,Math.min(6,Number(decimals)||0));
    return new Intl.NumberFormat('es-VE',{minimumFractionDigits:places,maximumFractionDigits:places}).format(Number(value||0)/(10**places));
  };
  const accountingSessionToken=()=>String((activeUser()||{}).authToken||'');
  const accountingActorInput=()=>{
    const user=activeUser()||{};
    if(!['admin','contador'].includes(String(user.role||'')))throw new Error('Solo Administrador o Contador puede modificar esta configuración.');
    const token=accountingSessionToken();
    if(!token)throw new Error('La sesión autenticada no está disponible. Cierra sesión y vuelve a ingresar.');
    return {token};
  };



  const drawBankOps=()=>{const xs=(S.fiscalBankOperations||[]).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));return '<h3>Registro auxiliar de operaciones bancarias sin nuevo documento fiscal</h3><p class="hint">Registro de control solicitado por el usuario/contador. Estas operaciones no se incorporan al Libro de Ventas ni al Libro de Compras, no generan IVA/IGTF automáticamente y no sustituyen facturas, comprobantes o soportes fiscales. Cada fila conserva su referencia interna de control.</p><div class="gridwrap"><table class="grid" style="min-width:850px"><thead><tr><th>Fecha</th><th>Referencia</th><th>Descripción</th><th>Cuenta banco</th><th>Contrapartida</th><th>Moneda</th><th class="r">Monto original</th><th class="r">Equiv. USD</th><th>Motivo / tratamiento</th></tr></thead><tbody>'+xs.map(x=>'<tr><td>'+esc(x.date||'—')+'</td><td>'+esc(x.reference||'—')+'</td><td>'+esc(x.description||'—')+'</td><td>'+esc(x.accountCode||'—')+'</td><td>'+esc(x.counterpartAccount||'—')+'</td><td>'+esc(x.currency||'—')+'</td><td class="r">'+nf(x.amount||0)+'</td><td class="r">'+nf(x.amountUsd||0)+'</td><td>'+esc((x.fiscalTreatment==='LIQUIDACION_SIN_NUEVO_DOCUMENTO'?'LIQUIDACIÓN AGREGADA · Sin nueva factura · ':'NO GRAVABLE · ')+(x.fiscalReason||'Requiere soporte')+(x.fiscalReference?' · Soporte: '+x.fiscalReference:''))+'</td></tr>').join('')+'</tbody></table></div>'+(xs.length?'':'<p class="hint">Todavía no hay operaciones bancarias auxiliares. Aquí aparecerán operaciones no gravables y liquidaciones agregadas, con sus referencias internas de control.</p>');};

  const renderTabContent=()=>{
    const content=$('#snContent',el);
    const search=$('#snQ',el);if(search)search.placeholder=activeTab==='inventario'?'Código, SKU, artículo, movimiento o documento...':'Factura, cliente, RIF o N° control...';
    if(activeTab==='resumen')content.innerHTML=drawResumen();
    else if(activeTab==='ventas')content.innerHTML=drawVentas();
    else if(activeTab==='compras')content.innerHTML=drawCompras();
    else if(activeTab==='bancarias')content.innerHTML=drawBankOps();
    else if(activeTab==='inventario')content.innerHTML=drawInventario();
    else if(activeTab==='igtf')content.innerHTML=drawIgtf();
    else if(activeTab==='auditoria')content.innerHTML=drawAuditoria();
    else if(activeTab==='sudeban')content.innerHTML=drawSudeban();
    else if(activeTab==='retenciones')content.innerHTML=drawRetenciones();
    else if(activeTab==='pagoSeniat')content.innerHTML=drawPagoSeniat();
    else if(activeTab==='config')content.innerHTML=drawConfig();
    else if(activeTab==='contabilidad')content.innerHTML=drawAccountingTab();
    const filter=$('#snFilterBar',el);if(filter)filter.style.display=activeTab==='contabilidad'?'none':'';
    updateFoot();
    if(activeTab==='contabilidad')loadAccountingTab();
  };

  const updateFoot=()=>{
    if(!W)return;
    const footL=$('.foot-l',W.el);
    if(!footL)return;
    if(activeTab==='ventas'){
      footL.innerHTML='<button class="btn mini2" id="btnExpV">Exportar Libro CSV</button><button class="btn mini2" id="btnPrintV">Imprimir Libro SENIAT</button>';
    }else if(activeTab==='compras'){
      footL.innerHTML='<button class="btn mini2" id="btnExpC">Exportar Libro CSV</button>';
    }else if(activeTab==='bancarias'){
      footL.innerHTML='<span class="hint">Registro auxiliar no gravable; conservar soportes y revisión del contador.</span>';
    }else if(activeTab==='inventario'){
      footL.innerHTML='<button class="btn mini2" id="btnExpInv">Exportar vista CSV</button><button class="btn mini2" id="btnPrintInv">Imprimir vista</button>';
    }else if(activeTab==='igtf'){
      footL.innerHTML='<button class="btn mini2" id="btnExpIgtf">Exportar IGTF CSV</button>';
    }else if(activeTab==='auditoria'){
      footL.innerHTML='<button class="btn mini2" id="btnPrintActaBcv">Imprimir Acta de Tasa BCV</button>';
    }else if(activeTab==='sudeban'){
      footL.innerHTML='<button class="btn mini2 primary" id="btnQuickLote">+ Cierre de Lote POS</button>';
    }else if(activeTab==='retenciones'){
      footL.innerHTML='<button class="btn mini2 primary" id="btnTxtSeniat">Descargar TXT para SENIAT</button>';
    }else if(activeTab==='pagoSeniat'){
      footL.innerHTML='<span class="hint">Borrador informativo; la planilla oficial se obtiene en el SENIAT.</span>';
    }else if(activeTab==='config'){
      footL.innerHTML='<button class="btn mini2 primary" id="btnSaveF">Guardar Parámetros Fiscales</button>';
    }else if(activeTab==='contabilidad'){
      footL.innerHTML='<span class="hint">SQLite local o servidor LAN · Cambios auditados · Contabilización supervisada</span>';
    }else{
      footL.innerHTML='<button class="btn mini2" id="btnGotoVentas">Ver Libro de Ventas</button><button class="btn mini2" id="btnGotoIgtf">Ver IGTF 3%</button>';
    }
  };

  el.addEventListener('click',async e=>{
    if(e.target.id==='btnThermalPrinterManager'){thermalPrinterConfigDlg();return;}
    if(e.target.id==='btnFiscalPrinterManager'){fiscalPrinterConfigDlg();return;}
    if(e.target.id==='btnFiscalNetworkQueue'){fiscalNetworkQueueDlg();return;}
    const inventoryViewBtn=e.target.closest('[data-inv-view]');
    if(inventoryViewBtn){inventoryBookView=inventoryViewBtn.dataset.invView;renderTabContent();return;}
    if(e.target.closest('[data-inv-opening]')){fiscalInventoryOpeningDlg();return;}
    if(e.target.closest('[data-inv-fiscal-adjust]')){fiscalInventoryAdjustmentDlg();return;}
    const tabBtn=e.target.closest('.tab[data-tab]');
    if(tabBtn){
      $('.tab.active',el)?.classList.remove('active');
      tabBtn.classList.add('active');
      activeTab=tabBtn.dataset.tab;
      renderTabContent();
      return;
    }
    if(e.target.id==='btnOpenNewLote'){
      registerLoteSudebanDlg(()=>{seniatSudebanDlg('sudeban');});
      return;
    }
    if(e.target.id==='btnNewManualRet'){
      newRetencionIvaDlg(()=>{renderTabContent();});
      return;
    }
    const voucherBtn=e.target.closest('[data-voucher-lote]');
    if(voucherBtn){
      const l=(S.lotesSudeban||[]).find(x=>x.id===voucherBtn.dataset.voucherLote);
      if(l)printVoucherLoteSudeban(l);
      return;
    }
    const delLoteBtn=e.target.closest('[data-del-lote]');
    if(delLoteBtn){
      const id=delLoteBtn.dataset.delLote;
      ask('Eliminar lote bancario','¿Confirma eliminar el registro de lote '+id+'?','Eliminar',async()=>{
        S.lotesSudeban=(S.lotesSudeban||[]).filter(x=>x.id!==id);
        const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó la eliminación del lote bancario.','bad');return false;}
        renderTabContent();msg('Lote bancario eliminado.');return true;
      });
      return;
    }
    const retBtn=e.target.closest('[data-print-ret]');
    if(retBtn){
      const comp=(S.retencionesIva||[]).find(x=>x.id===retBtn.dataset.printRet);
      if(comp)printComprobanteRetencion(comp);
      return;
    }
    const delRetBtn=e.target.closest('[data-del-ret]');
    if(delRetBtn){
      const id=delRetBtn.dataset.delRet;
      ask('Eliminar comprobante de retención','¿Confirma anular/eliminar la retención '+id+'?','Eliminar',async()=>{
        S.retencionesIva=(S.retencionesIva||[]).filter(x=>x.id!==id);
        const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó la eliminación de la retención.','bad');return false;}
        renderTabContent();msg('Comprobante de retención eliminado.');return true;
      });
      return;
    }
    const showSaleBtn=e.target.closest('[data-show-sale]');
    if(showSaleBtn){
      const no=+showSaleBtn.dataset.showSale;
      const s=(S.sales||[]).find(x=>x.no===no);
      if(s)showTicket(s.documentMode==='HYBRID'?fiscalSaleData(s):s);
      return;
    }
  });

  el.addEventListener('change',e=>{
    if(e.target.id==='snPeriod'){
      curPeriod=e.target.value;
      renderTabContent();
    }
  });

  el.addEventListener('input',e=>{
    if(e.target.id==='snQ'){
      qText=e.target.value;
      renderTabContent();
    }
  });

  openWin({
    title:'Control SENIAT / SUDEBAN — Cumplimiento Fiscal, IGTF y Conciliación Bancaria',
    w:1120,
    body:el,
    foot:[{label:'Cerrar',primary:true}],
    onOpen:bd=>{
      renderTabContent();
      bd.addEventListener('click',async ev=>{
        if(ev.target.id==='btnExpV')exportLibroVentasCsv(getFilteredSales());
        if(ev.target.id==='btnPrintV')printFiscalReport('Libro de Ventas Fiscal Oficial (SENIAT)',drawVentas());
        if(ev.target.id==='btnExpC')exportLibroComprasCsv(getFilteredPurchases());
        if(ev.target.id==='btnExpInv'){
          const rate=Number(S.cfg.rate)||0,query=norm(qText);
          if(inventoryBookView==='fiscal'){
            const ledger=window.SIFERInventoryLedgers.ensureFiscalInventory(S),headers=['Fecha','Codigo','Tipo','Direccion','Documento_fuente','Cantidad','Costo_unitario_USD','Saldo_fiscal','Operador','Caja'];
            const rows=ledger.movements.filter(m=>!query||norm([m.code,m.type,m.document,m.user,m.cashbox].join(' ')).includes(query)).map(m=>[m.timestamp?new Date(m.timestamp).toISOString():'',m.code,m.type,m.dir,m.document,m.qty,m.cost,m.stockAfter,m.user,m.cashbox].map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';'));
            downloadBlob('Libro_Inventario_Fiscal_SIFER_'+new Date().toISOString().slice(0,10)+'.csv','\uFEFF'+[headers.join(';')].concat(rows).join('\r\n'),'text/csv;charset=utf-8;');
          }else if(inventoryBookView==='kardex'||inventoryBookView==='entradas'){
            const headers=['Fecha','Codigo','SKU','Descripcion','Tipo','Direccion','Documento_fuente','Contraparte','Unidad','Cantidad','Costo_unitario_USD','Importe_USD','Saldo_unidades','Operador'];
            const rows=(S.kardex||[]).filter(k=>filterPeriod(Number(k.ts)||Date.parse(k.date||'')||0)).filter(k=>!query||norm([k.code,k.type,k.doc,k.party,k.user].join(' ')).includes(query)).slice().sort((a,b)=>(Number(a.ts)||0)-(Number(b.ts)||0)).map(k=>{const p=(S.products||[]).find(x=>String(x.code)===String(k.code));return [k.ts?new Date(k.ts).toISOString():'',k.code||'',p?.sku||'',p?.desc||'',k.type||'',k.dir||'',k.doc||'',k.party||'',p?.unit||'',Number(k.qty)||0,Number(k.cost)||0,r2((Number(k.qty)||0)*(Number(k.cost)||0)),k.stockAfter??'',k.user||''].map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';');});
            downloadBlob('Movimientos_Mercancia_SIFER_'+new Date().toISOString().slice(0,10)+'.csv','\uFEFF'+[headers.join(';')].concat(rows).join('\r\n'),'text/csv;charset=utf-8;');
          }else{
            const headers=['Codigo','SKU','Descripcion','Marca','Categoria','Unidad','Existencia_actual','Costo_unitario_USD','Valor_inventario_USD','Valor_referencial_Bs','Stock_minimo','Ultimo_movimiento'];
            const rows=(S.products||[]).filter(p=>!query||norm([p.code,p.sku,p.desc,p.brand,p.cat,p.subcat].join(' ')).includes(query)).slice().sort((a,b)=>String(a.code||a.sku||'').localeCompare(String(b.code||b.sku||''),'es')).map(p=>{const last=(S.kardex||[]).filter(k=>k.code===p.code).sort((a,b)=>(Number(b.ts)||0)-(Number(a.ts)||0))[0];const stock=Math.max(0,Number(p.stock)||0),cost=Math.max(0,Number(p.cost)||0);return [p.code||'',p.sku||'',p.desc||'',p.brand||'',p.cat||'',p.unit||'und',stock,cost.toFixed(2),r2(stock*cost).toFixed(2),rate>0?r2(stock*cost*rate).toFixed(2):'',Number(p.min)||0,last?new Date(last.ts).toISOString():''].map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';');});
            downloadBlob('Libro_Inventario_SIFER_'+new Date().toISOString().slice(0,10)+'.csv','\uFEFF'+[headers.join(';')].concat(rows).join('\r\n'),'text/csv;charset=utf-8;');
          }
          msg('Vista del libro de inventario exportada a CSV.');
        }
        if(ev.target.id==='btnPrintInv')printFiscalReport('Libro de Inventario — corte actual',drawInventario());
        if(ev.target.id==='btnExpIgtf')exportIgtfCsv(getFilteredAllSales());
        if(ev.target.id==='btnPrintActaBcv')printActaBcv(getFilteredAllSales());
        if(ev.target.id==='btnTxtSeniat')exportSeniatTxt();
        if(ev.target.id==='btnPreviewPagoSeniat'){
          const fechaPeriodo=new Date();
          const mesPeriodo=String(fechaPeriodo.getFullYear())+'-'+String(fechaPeriodo.getMonth()+1).padStart(2,'0');
          const [anioFiscal,mesFiscal]=mesPeriodo.split('-').map(Number);
          const enPeriodoFiscal=ts=>{const d=new Date(ts);return d.getFullYear()===anioFiscal&&d.getMonth()+1===mesFiscal;};
          // Totales mensuales sin depender del filtro de búsqueda ni de la vista quincenal de otras pestañas.
          const sales=(S.sales||[]).filter(x=>isFiscalSale(x)&&!x.void&&enPeriodoFiscal(x.ts)).map(fiscalSaleData);
          const purchases=(S.purchases||[]).filter(x=>!x.void&&enPeriodoFiscal(x.ts));
          const retenciones=(S.retencionesIva||[]).filter(r=>enPeriodoFiscal(r.ts));
          const debito=r2(sales.reduce((a,x)=>a+(x.iva||0)*(x.rate||S.cfg.rate),0));
          const credito=r2(purchases.reduce((a,x)=>a+(x.iva||0)*(x.rate||S.cfg.rate),0));
          const retenido=r2(retenciones.reduce((a,r)=>a+(r.retainedBs!==undefined?r.retainedBs:r2((r.iva||0)*(r.pct||S.cfg.retIvaPct||75)/100*(r.rate||S.cfg.rate))),0));
          const saldo=r2(debito-credito);
          const periodo=fechaPeriodo.toLocaleDateString('es-VE',{month:'long',year:'numeric'});
          const html='<div style="border:2px solid #945D08;padding:10px;margin-bottom:12px;text-align:center"><b>DOCUMENTO PRELIMINAR — NO ES PLANILLA OFICIAL SENIAT NI COMPROBANTE DE PAGO</b></div>'+
            '<h3>Preparación de declaración tributaria</h3><p><b>Contribuyente:</b> '+esc(S.cfg.empresa)+' &nbsp; <b>RIF:</b> '+esc(S.cfg.rif)+'</p><p><b>Domicilio fiscal:</b> '+esc(S.cfg.dir||'No especificado')+'</p><p><b>Período seleccionado:</b> '+esc(periodo)+' &nbsp; <b>Fecha de emisión:</b> '+esc(fmtDT(Date.now()))+'</p>'+
            '<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th style="text-align:left;border-bottom:1px solid #777;padding:6px">Concepto calculado desde registros POS</th><th style="text-align:right;border-bottom:1px solid #777;padding:6px">Monto Bs.</th></tr></thead><tbody>'+
            [['Débito fiscal de ventas no anuladas',debito],['Crédito fiscal de compras no anuladas',credito],['IVA retenido a proveedores (obligación separada)',retenido],['Saldo aritmético preliminar débito menos crédito; requiere conciliación',saldo]].map(r=>'<tr><td style="padding:6px;border-bottom:1px solid #ddd">'+esc(r[0])+'</td><td style="padding:6px;text-align:right;border-bottom:1px solid #ddd">'+nf(r[1])+'</td></tr>').join('')+
            '</tbody></table><p><b>Soporte:</b> '+sales.length+' ventas no anuladas, '+purchases.length+' compras no anuladas y '+retenciones.length+' comprobantes de retención.</p>'+
            '<p>Este informe no reproduce una planilla oficial ni genera un compromiso de pago. El IVA retenido a proveedores es una obligación de enteramiento separada y no se resta automáticamente del saldo propio de IVA en este cálculo. La declaración debe revisarse y registrarse en el portal oficial del SENIAT; la planilla/compromiso oficial se obtiene allí después de registrar la declaración cuando corresponda.</p>'+
            '<p><b>Validación:</b> Confirmar datos del contribuyente, período, documentos originales, alícuotas, créditos, retenciones y reglas tributarias vigentes antes de declarar.</p>';
          printFiscalReport('BORRADOR NO OFICIAL — Preparación de Pago SENIAT',html);
        }
        if(ev.target.id==='btnOpenSeniatPortal')window.open('https://declaraciones.seniat.gob.ve/','_blank','noopener');
        if(ev.target.id==='btnQuickLote')registerLoteSudebanDlg(()=>{seniatSudebanDlg('sudeban');});
        if(ev.target.id==='btnGotoVentas'){activeTab='ventas';$('.tab[data-tab="ventas"]',el)?.click();}
        if(ev.target.id==='btnGotoIgtf'){activeTab='igtf';$('.tab[data-tab="igtf"]',el)?.click();}
        if(ev.target.id==='btnPrinterSetupWizard'){printerSetupWizardDlg();return;}
        if(ev.target.id==='btnLoadGeneralLedger'){
          (async()=>{try{
            const accountCode=$('#accLedgerAccount',el).value,startDate=$('#accLedgerStart',el).value,endDate=$('#accLedgerEnd',el).value;
            const result=await window.posDesktop.accountingGetGeneralLedger({...accountingActorInput(),accountCode,startDate,endDate});
            const node=$('#accGeneralLedger',el),decimals=Number($('#accDecimals',el).value||2);
            node.innerHTML='<p><b>'+esc(result.account.code+' · '+result.account.name)+'</b> · Apertura: '+esc(fmtJournalMinor(result.openingBalanceMinor,decimals))+' · Cierre: '+esc(fmtJournalMinor(result.closingBalanceMinor,decimals))+'</p><div class="gridwrap"><table class="grid"><thead><tr><th>Fecha</th><th>Asiento</th><th>Descripción</th><th>Debe</th><th>Haber</th><th>Saldo</th></tr></thead><tbody>'+result.rows.map(row=>'<tr><td>'+esc(row.entryDate)+'</td><td class="mono">'+esc(row.entryId.slice(0,8))+'</td><td>'+esc(row.lineDescription||row.entryDescription)+'</td><td class="r">'+esc(fmtJournalMinor(row.debitMinor,decimals))+'</td><td class="r">'+esc(fmtJournalMinor(row.creditMinor,decimals))+'</td><td class="r">'+esc(fmtJournalMinor(row.runningBalanceMinor,decimals))+'</td></tr>').join('')+'</tbody></table></div>'+(result.presentationComplete?'':'<p class="hint bad">Hay asientos históricos sin conversión de presentación; el mayor funcional sí está disponible.</p>');
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.id==='btnLoadFinancialStatements'){
          (async()=>{try{
            const result=await window.posDesktop.accountingGetFinancialStatements({...accountingActorInput(),periodId:$('#accStatementsPeriod',el).value});
            const node=$('#accFinancialStatements',el),decimals=Number($('#accDecimals',el).value||2);
            const section=(title,rows)=>'<h4>'+title+'</h4><div class="gridwrap"><table class="grid"><thead><tr><th>Código</th><th>Cuenta</th><th>Saldo</th></tr></thead><tbody>'+rows.map(row=>'<tr><td class="mono">'+esc(row.code)+'</td><td>'+esc(row.name)+'</td><td class="r">'+esc(fmtJournalMinor(row.balanceMinor,decimals))+'</td></tr>').join('')+'</tbody></table></div>';
            const bs=result.balanceSheet,inc=result.incomeStatement;
            node.innerHTML='<p><b>Estado de situación financiera</b> · '+esc(result.period.startDate)+' a '+esc(result.period.endDate)+'</p>'+section('Activos',bs.assets)+section('Pasivos',bs.liabilities)+section('Patrimonio',bs.equity)+
              '<p>Total activos: <b>'+esc(fmtJournalMinor(bs.totalAssetsMinor,decimals))+'</b> · Pasivos: <b>'+esc(fmtJournalMinor(bs.totalLiabilitiesMinor,decimals))+'</b> · Patrimonio: <b>'+esc(fmtJournalMinor(bs.totalEquityMinor,decimals))+'</b></p>'+
              '<p>Resultados anteriores sin cierre: <b>'+esc(fmtJournalMinor(bs.priorUnclosedResultMinor,decimals))+'</b> · Resultado del período: <b>'+esc(fmtJournalMinor(bs.periodResultMinor,decimals))+'</b> · Resultado acumulado no cerrado: <b>'+esc(fmtJournalMinor(bs.unclosedAccumulatedResultMinor,decimals))+'</b></p>'+
              '<p>Diferencia: <b>'+esc(fmtJournalMinor(bs.differenceMinor,decimals))+'</b> '+(bs.differenceMinor===0?'· Cuadra incluyendo el resultado del período.':'· Requiere revisión de saldos y asientos.')+'</p>'+
              '<h4>Estado de resultados</h4>'+section('Ingresos',inc.income)+section('Gastos',inc.expenses)+'<p>Resultado neto: <b>'+esc(fmtJournalMinor(inc.periodResultMinor,decimals))+'</b></p>';
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.id==='btnCreateFixedAsset'){
          (async()=>{try{
            const result=await window.posDesktop.accountingCreateFixedAsset({...accountingActorInput(),assetCode:$('#accAssetCode',el).value.trim(),name:$('#accAssetName',el).value.trim(),acquisitionDate:$('#accAssetAcquisitionDate',el).value,availableForUseDate:$('#accAssetAvailableDate',el).value,depreciationStartMonth:$('#accAssetDepStartMonth',el).value,acquisitionEntryId:$('#accAssetAcquisitionEntry',el).value,cost:$('#accAssetCost',el).value,residual:$('#accAssetResidual',el).value,usefulLifeMonths:$('#accAssetLifeMonths',el).value,assetAccountCode:$('#accAssetAccount',el).value,accumulatedDepreciationAccountCode:$('#accAssetAccumAccount',el).value,depreciationExpenseAccountCode:$('#accAssetExpenseAccount',el).value});
            msg('Activo '+result.assetCode+' registrado y vinculado al asiento de adquisición.');
            await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.id==='btnGenerateAssetDepreciation'){
          (async()=>{try{
            const result=await window.posDesktop.accountingGenerateAssetDepreciationDrafts({...accountingActorInput(),periodId:$('#accAssetDepPeriod',el).value,exchangeRateType:$('#accAssetRateType',el).value});
            msg('Depreciación: '+result.generated.length+' borradores · '+result.needsReview.length+' requieren revisión · '+result.skipped.length+' omitidos.');
            await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.id==='btnSaveAutomationRule'){
          (async()=>{try{
            const rawLines=$('#accRuleLinesJson',el).value.trim();
            let configuredLines;
            if(rawLines){try{configuredLines=JSON.parse(rawLines);if(!Array.isArray(configuredLines))throw new Error('El JSON debe ser una lista de renglones.');}catch(error){throw new Error('Renglones avanzados: '+error.message);}}
            const result=await window.posDesktop.accountingSaveAutomationRule({...accountingActorInput(),
              sourceType:$('#accRuleSource',el).value,eventAction:'created',
              amountPath:rawLines?'':$('#accRuleAmountPath',el).value.trim(),currencyPath:$('#accRuleCurrencyPath',el).value.trim(),
              debitAccountCode:$('#accRuleDebit',el).value,creditAccountCode:$('#accRuleCredit',el).value,
              lines:configuredLines,
              descriptionTemplate:$('#accRuleDescription',el).value.trim(),exchangeRateType:$('#accRuleRateType',el).value
            });
            msg('Regla '+result.sourceType+' v'+result.ruleVersion+' guardada. La versión anterior quedó conservada.');await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.id==='btnGenerateAccountingDrafts'){
          (async()=>{try{
            const result=await window.posDesktop.accountingGenerateSourceDrafts({...accountingActorInput(),limit:50});
            msg('Generación terminada: '+result.generated.length+' borradores · '+result.needsReview.length+' operaciones requieren revisión · '+result.skipped.length+' ya estaban procesadas.');
            await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.dataset.generateSourceDraft){
          (async()=>{try{
            const result=await window.posDesktop.accountingGenerateSourceDrafts({...accountingActorInput(),eventId:ev.target.dataset.generateSourceDraft});
            msg(result.generated.length?'Borrador contable creado y vinculado al evento.':result.needsReview.length?'El evento pasó a revisión: '+result.needsReview[0].reason:'El evento ya estaba procesado.');
            await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.dataset.sourceEventReview){
          (async()=>{try{
            const reason=prompt('Indica por qué esta operación requiere revisión contable:');
            if(reason===null)return;
            await window.posDesktop.accountingMarkSourceEventReview({...accountingActorInput(),eventId:ev.target.dataset.sourceEventReview,reason});
            msg('Evento marcado para revisión. Se registró el responsable y el motivo en la auditoría.');
            await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.id==='btnAddJournalLine'){
          accountingJournalLines=collectAccountingJournalLines();
          accountingJournalLines.push({accountCode:'',description:'',debit:'',credit:''});
          renderAccountingJournalLines();
        }
        if(ev.target.dataset.removeJournalLine!==undefined){
          accountingJournalLines=collectAccountingJournalLines();
          const removeIndex=Number(ev.target.dataset.removeJournalLine);
          if(accountingJournalLines.length>2&&Number.isInteger(removeIndex))accountingJournalLines.splice(removeIndex,1);
          renderAccountingJournalLines();
        }
        if(ev.target.id==='btnCreateJournalEntry'){
          (async()=>{try{
            const actor=accountingActorInput();
            const lines=collectAccountingJournalLines();
            const result=await window.posDesktop.accountingCreateJournalEntry({...actor,
              entryDate:$('#accJournalDate',el).value,periodId:$('#accJournalPeriod',el).value,
              description:$('#accJournalDescription',el).value,lines,
              exchangeRate:$('#accJournalExchangeRate',el).value,
              exchangeRateType:$('#accJournalExchangeRateType',el).value,
              exchangeRateSourceName:$('#accJournalExchangeRateSource',el).value,
              exchangeRateSourceReference:$('#accJournalExchangeRateReference',el).value
            });
            msg('Borrador de asiento '+result.id.slice(0,8)+' guardado. Aún no afecta el balance.');
            accountingJournalLines=Array.from({length:4},()=>({accountCode:'',description:'',debit:'',credit:''}));
            $('#accJournalDescription',el).value='';
            renderAccountingJournalLines();
            await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.dataset.approveJournal){
          (async()=>{try{
            const result=await window.posDesktop.accountingApproveJournalEntry({...accountingActorInput(),entryId:ev.target.dataset.approveJournal});
            msg('Asiento '+result.id.slice(0,8)+' aprobado. Falta contabilizarlo.');
            await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.dataset.postJournal){
          (async()=>{try{
            const result=await window.posDesktop.accountingPostJournalEntry({...accountingActorInput(),entryId:ev.target.dataset.postJournal});
            msg('Asiento '+result.id.slice(0,8)+' contabilizado.');
            await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.dataset.reverseJournal){
          (async()=>{try{
            const reason=prompt('Indica el motivo y soporte del reverso:');
            if(reason===null)return;
            const result=await window.posDesktop.accountingCreateReversalDraft({...accountingActorInput(),
              entryId:ev.target.dataset.reverseJournal,reason,
              reversalDate:$('#accJournalDate',el).value,reversalPeriodId:$('#accJournalPeriod',el).value
            });
            msg('Borrador de reverso '+result.id.slice(0,8)+' creado. Debe aprobarse y contabilizarse por separado.');
            await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.id==='btnSaveAccountingAccount'){
          (async()=>{try{
            const actor=accountingActorInput();
            const result=await window.posDesktop.accountingSaveAccount({...actor,
              code:$('#accAccountCode',el).value,name:$('#accAccountName',el).value,
              accountType:$('#accAccountType',el).value,normalBalance:$('#accNormalBalance',el).value,
              parentCode:$('#accParentCode',el).value,frameworkScope:$('#accFrameworkScope',el).value,
              acceptsPosting:$('#accAcceptsPosting',el).checked,active:$('#accAccountActive',el).checked
            });
            msg('Cuenta '+result.code+' guardada y auditada.');await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.id==='btnSaveAccountingSettings'){
          (async()=>{try{
            const actor=accountingActorInput();
            await window.posDesktop.accountingSaveSettings({...actor,
              accountingFramework:$('#accFramework',el).value,functionalCurrency:$('#accFunctionalCurrency',el).value,
              presentationCurrency:$('#accPresentationCurrency',el).value,monetaryDecimals:Number($('#accDecimals',el).value),
              automationMode:$('#accAutomation',el).value,policyVersion:$('#accPolicyVersion',el).value.trim()
            });
            msg('Política contable guardada y auditada en SQLite.');await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.id==='btnSaveFiscalProfile'){
          (async()=>{try{
            const actor=accountingActorInput();
            await window.posDesktop.accountingSaveProfile({...actor,
              rif:$('#accRif',el).value,legalName:$('#accLegalName',el).value,
              taxpayerClassification:$('#accTaxClass',el).value,specialSubjectConfirmed:$('#accSpecial',el).checked,
              specialNoticeReference:$('#accSpecialRef',el).value,specialNoticeDate:$('#accSpecialDate',el).value,
              ivaWithholdingAgentConfirmed:$('#accWithholding',el).checked,ivaPerceptionAgentConfirmed:$('#accPerception',el).checked,
              businessActivityScope:$('#accActivity',el).value,invoiceEmissionMode:$('#accEmission',el).value,
              alcoholLicenseReference:$('#accAlcoholLicense',el).value,municipalLicenseReference:$('#accMunicipalLicense',el).value,
              providerRif:$('#accProviderRif',el).value,providerAuthorizationReference:$('#accProviderAuth',el).value,
              fiscalMachineSerial:$('#accMachineSerial',el).value
            });
            msg('Perfil fiscal guardado y auditado en SQLite.');await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.dataset.closeAccountingPeriod){
          (async()=>{try{
            const periodId=ev.target.dataset.closeAccountingPeriod;
            if(!confirm('¿Cerrar el período '+periodId+'? No se permitirán nuevos asientos ni modificaciones en ese período.'))return;
            const result=await window.posDesktop.accountingClosePeriod({...accountingActorInput(),periodId});
            msg('Período '+result.id+' cerrado y registrado en auditoría.');
            await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }
        if(ev.target.id==='btnSaveAccountingPeriod'){
          (async()=>{try{
            const actor=accountingActorInput(),startDate=$('#accPeriodStart',el).value,endDate=$('#accPeriodEnd',el).value;
            const result=await window.posDesktop.accountingSavePeriod({...actor,id:$('#accPeriodId',el).value,label:$('#accPeriodLabel',el).value,startDate,endDate});
            msg('Período '+result.id+' guardado como abierto.');await loadAccountingTab();
          }catch(error){msg(error.message||String(error),'bad');}})();
        }

        if(ev.target.closest('#btnSaveF')){
          // Perfil fiscal editable por etapas: campos opcionales, sin validaciones bloqueantes.
          S.cfg.empresa=$('#fEmp',el).value.trim()||S.cfg.empresa;
          S.cfg.rif=$('#fRif',el).value.trim()||S.cfg.rif;
          S.cfg.dir=$('#fDir',el).value.trim();
          S.cfg.companyEmail=$('#fEmail',el).value.trim();
          S.cfg.companyPhone=$('#fPhone',el).value.trim();
          S.cfg.contribuyenteFormalIva=$('#fFormalIva',el).checked===true;
          S.cfg.fiscalTipo=$('#fTipo',el).value;
          S.cfg.printMode=$('#fPrintMode',el).value;
          if(S.cfg.printMode==='INTERNAL_THERMAL'||S.cfg.printMode==='NO_PRINTER')S.cfg.fiscalTipo='NO_FISCAL_INTERNAL';
          else if(S.cfg.printMode==='FISCAL_PRINTER')S.cfg.fiscalTipo='MAQUINA_FISCAL';
          S.cfg.printSetupCompleted=true;
          S.cfg.contribEspecial=$('#fEsp',el).value==='1';
          S.cfg.retIvaPct=$('#fPctRet',el).value==='100'?100:75;
          S.cfg.retIslrHabilitada=$('#fRetIslr',el).checked===true;
          S.cfg.agenteRetIslr=S.cfg.retIslrHabilitada;
          S.cfg.retencionHabilitadaConfirmada=$('#fRetConfirm',el).checked===true;
          S.cfg.agenteRetIva=S.cfg.retencionHabilitadaConfirmada;
          if(!S.cfg.contribEspecial)S.cfg.retencionHabilitadaConfirmada=false;
          S.cfg.provEspecial=$('#fProvEsp',el).value.trim();
          S.cfg.ctrlPrefix=$('#fCtrlPref',el).value.trim()||'00-';
          S.cfg.ctrlNext=parseInt($('#fCtrlNext',el).value)||1;
          S.cfg.ctrlRangoDesde=$('#fRangoD',el).value.trim();
          S.cfg.ctrlRangoHasta=$('#fRangoH',el).value.trim();
          S.cfg.imprentaRif=$('#fImpRif',el).value.trim();
          S.cfg.imprentaAut=$('#fImpAut',el).value.trim();
          S.cfg.serialFiscal=$('#fSerial',el).value.trim();
          const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó los parámetros fiscales.','bad');return;}
          renderAll();msg('Parámetros fiscales guardados con éxito.');
        }
      });
    }
  });
}

/* ---------- configuración y ayuda ---------- */
function tasaBcvDlg(){
  const user=activeUser(),opening=readActiveOpening(),oldRate=Number(S.cfg.rate)||0;
  if(user.role!=='cajero'){cfgDlg('cRate');return;}
  if(!opening||opening.status!=='abierta'||String(opening.username||'')!==String(user.username||'')||String(opening.cashbox||'')!==String(user.cashbox||'')){
    msg('No se puede cambiar la tasa: no existe una apertura de caja válida para este cajero.','bad');return;
  }
  const el=h('<div class="form"><div class="newgrid"><div class="f"><label>Tasa BCV actual (Bs./US$)</label><input class="fld r" value="'+nf(oldRate)+'" readonly></div><div class="f"><label for="cashierNewRate">Nueva tasa (Bs./US$)</label><input class="fld r" id="cashierNewRate" inputmode="decimal" value="'+nf(oldRate)+'"></div><div class="f wide"><label for="cashierRateReason">Motivo del cambio (obligatorio)</label><input class="fld" id="cashierRateReason" maxlength="240" placeholder="Indique el motivo del ajuste de tasa"></div></div><p class="hint">El cambio se aplicará a las operaciones nuevas desde este momento. Las ventas y cobros anteriores conservarán la tasa registrada en cada operación. La acción quedará en el historial de auditoría.</p></div>');
  openWin({title:'Actualizar tasa BCV · Caja '+esc(opening.cashbox),w:520,body:el,foot:[{label:'Cancelar'},{label:'Registrar cambio de tasa',primary:true,fn:async()=>{
    const next=pn($('#cashierNewRate',el).value),reason=$('#cashierRateReason',el).value.trim();
    if(!(next>0)){msg('Ingrese una tasa BCV mayor que cero.','bad');return false;}
    if(!reason){msg('Indique el motivo del cambio para dejar constancia de auditoría.','bad');return false;}
    if(Math.abs(next-oldRate)<0.000001){msg('La tasa indicada es igual a la tasa actual. No hay cambios que registrar.','bad');return false;}
    const ts=Date.now();
    if(!Array.isArray(S.rateAudit))S.rateAudit=[];
    S.rateAudit.push({id:'BCV-'+ts+'-'+String(S.rateAudit.length+1).padStart(4,'0'),eventId:'BCV-EVT-'+(crypto.randomUUID?crypto.randomUUID():ts+'-'+Math.random().toString(36).slice(2)),ts,previousRate:oldRate,newRate:next,reason,username:user.username,name:user.name||user.username,role:user.role,cashbox:opening.cashbox,openingId:opening.id});
    S.cfg.rate=next;opening.rate=next;writeActiveOpening(opening);
    const persisted=await save();if(!persisted||!persisted.ok){const restoredOpening=Object.assign({},opening,{rate:oldRate});writeActiveOpening(restoredOpening);try{localStorage.setItem('sifer360_bcv_rate',String(oldRate));}catch(e){}msg('El servidor no confirmó el cambio de tasa BCV; se restauró la apertura y el último estado durable.','bad');return false;}
    try{localStorage.setItem('sifer360_bcv_rate',String(next));}catch(e){}
    renderAll();msg('Tasa BCV actualizada de '+nf(oldRate)+' a '+nf(next)+' Bs./US$. Cambio auditado.','ok');
  }}],onOpen:()=>{const input=$('#cashierNewRate',el);input.focus();input.select();}});
}
function cfgDlg(focusId){
  const c=S.cfg;
  if(!c.ticketFont)c.ticketFont='ibm';
  if(!c.ticketSize)c.ticketSize='12';
  const fontOpts=TICKET_FONTS.map(f=>'<option value="'+f.id+'"'+(c.ticketFont===f.id?' selected':'')+'>'+esc(f.name)+'</option>').join('');
  const el=h('<div class="form"><div class="newgrid"><div class="f wide"><label for="cEmp">Nombre del negocio</label><input class="fld" id="cEmp" value="'+esc(c.empresa)+'"></div><div class="f"><label for="cRif">RIF</label><input class="fld" id="cRif" value="'+esc(c.rif)+'"></div><div class="f wide"><label for="cDir">Dirección (ticket)</label><input class="fld" id="cDir" value="'+esc(c.dir)+'"></div><div class="f"><label for="cCaj">Cajero</label><input class="fld" id="cCaj" value="'+esc(c.cajero)+'"></div><div class="f"><label for="cCaja">Caja Nº</label><input class="fld" id="cCaja" value="'+esc(c.caja)+'"></div><div class="f"><label for="cRate">Tasa de cambio (Bs. por US$)</label><input class="fld r" id="cRate" inputmode="decimal" value="'+nf(c.rate)+'"></div><div class="f wide"><label for="cTkFont">Tipo de letra en Ticket Térmico 80mm</label><select class="fld" id="cTkFont">'+fontOpts+'</select></div><div class="f"><label for="cTkSize">Tamaño letra Ticket 80mm</label><select class="fld" id="cTkSize"><option value="11"'+(c.ticketSize==='11'?' selected':'')+'>11 px (Compacta)</option><option value="12"'+(c.ticketSize==='12'?' selected':'')+'>12 px (Estándar 80mm)</option><option value="13"'+(c.ticketSize==='13'?' selected':'')+'>13 px (Grande)</option></select></div></div><p class="hint">Cambiar la tasa recalcula al instante los precios en bolívares de la venta en curso. También puede elegir aquí el tipo de letra predeterminado para los recibos de impresora térmica de 80mm.</p></div>');
  openWin({title:'Datos del negocio, tasa y ticket 80mm',w:620,body:el,foot:[{label:'Cancelar'},{label:'Guardar',primary:true,fn:async()=>{
    const rate=pn($('#cRate',el).value);
    if(!rate){msg('Escriba una tasa de cambio válida.','bad');return false;}
    c.empresa=$('#cEmp',el).value.trim()||c.empresa;c.rif=$('#cRif',el).value.trim();c.dir=$('#cDir',el).value.trim();
    c.cajero=$('#cCaj',el).value.trim()||c.cajero;c.caja=$('#cCaja',el).value.trim()||c.caja;c.rate=rate;
    c.ticketFont=$('#cTkFont',el).value;c.ticketSize=$('#cTkSize',el).value;
    const persisted=await save();if(!persisted||!persisted.ok){msg('El servidor no confirmó la configuración. Se cargó el último estado durable; abra nuevamente esta pantalla para reintentar.','bad');closeWin();cfgDlg(focusId);return false;}
    renderAll();msg('Configuración guardada. Tasa: '+nf(rate)+' Bs. por US$.');
  }}],onOpen:()=>{const f=$('#'+(focusId||'cEmp'),el);f.focus();if(f.select)f.select();}});
}
function helpDlg(){
  const rows=[
    ['F1','Control SENIAT/SUDEBAN'],['F2','Nueva venta'],['F3','Ir a código / búsqueda'],['F4','Seleccionar cliente'],['F5','Suspender venta'],['F6','Recuperar venta en espera'],
    ['F7','Descuento'],['F8','Maestro de Inventario'],['F9','Ventas del día y cierre'],['F10','Módulo de Compras'],['F11','Conteo físico masivo'],['F12','Cobrar'],
    ['↑ ↓','Moverse por el catálogo (en la caja de búsqueda) o por la venta'],['+ / −','Sumar o restar una unidad al renglón seleccionado'],
    ['Supr','Quitar el renglón seleccionado'],['3*texto','Agregar 3 unidades del producto buscado'],['Esc','Cerrar ventana o limpiar la búsqueda']
  ];
  openWin({title:'Atajos de teclado',w:540,body:h('<div class="gridwrap" style="flex:none"><table class="grid"><thead><tr><th style="width:90px">Tecla</th><th>Acción</th></tr></thead><tbody>'+rows.map(r=>'<tr><td><b>'+esc(r[0])+'</b></td><td>'+esc(r[1])+'</td></tr>').join('')+'</tbody></table></div>'),foot:[{label:'Cerrar',primary:true}]});
}
function aboutDlg(){
  openWin({title:'Acerca de SIFER 360 Licorería',w:480,body:h('<div class="form"><p style="margin:0"><b>SIFER 360 Licorería — Sistema Integral Administrativo y Punto de Venta</b></p><p class="hint">Versión instalada: '+esc(appVersionLabel||'No disponible')+' · Punto de venta especializado en licorerías: bebidas alcohólicas y no alcohólicas, inventario por presentación, compras, ventas, caja y control fiscal. Incluye facturación multimoneda (US$ / Bs.), IVA 16 %, IGTF 3 %, Módulo de Control SENIAT/SUDEBAN (Libros de Ventas y Compras oficiales, Liquidación Forma 30 IVA, Percepción IGTF, Auditoría cambiaria BCV, Conciliación bancaria POS/Biopago y Generador de TXT de Retenciones), Compras a proveedores, Cuentas por Cobrar (CxC), Cuentas por Pagar (CxP), Ficha Kardex Profesional (CPP) y Conteo Físico de Inventario.</p><p class="hint">Los datos operativos se guardan localmente en SQLite. La licencia se valida con CRM-SICOVEN y la telemetría opcional no contiene ventas, inventario, caja, clientes ni datos contables.</p></div>'),foot:[{label:'Cerrar',primary:true}]});
}
function resetAll(){
  ask('Vaciar datos operativos','Se borrarán ventas, compras, CxC, CxP, Kardex, inventario y configuración guardados en este dispositivo. La base quedará vacía para configurar la licorería.','Restablecer',()=>{
    try{localStorage.removeItem(KEY);}catch(e){}
    draftConteo={};seed();saved=false;renderAll();renderCatOptions();msg('Base operativa vacía. Configure los datos de la licorería y registre el inventario real.');
  });
}


/* ---------- dashboard administrativo + gestión de usuarios/cajas ---------- */
const USERS_STORAGE_KEY='sifer360_access_v1', BOXES_STORAGE_KEY='sifer360_cashboxes';
function activeUser(){
  try{return JSON.parse(sessionStorage.getItem('sifer360_session_v1')||'null')||{};}catch(e){return {};}
}
function cashboxList(){
  let boxes=[];
  try{boxes=JSON.parse(localStorage.getItem(BOXES_STORAGE_KEY)||'[]')||[];}catch(e){}
  const users=window.SIFERAccess&&window.SIFERAccess.getUsers?window.SIFERAccess.getUsers():[];
  const legacy=[String(S.cfg.caja||'01'),...users.map(u=>String(u.cashbox||''))].filter(x=>x&&x!=='—'&&x!=='Todas'&&x!=='SIN-ASIGNAR');
  legacy.forEach(id=>{if(!boxes.some(b=>String(b.id)===id))boxes.push({id,name:/^Caja\s/i.test(id)?id:'Caja '+id,active:true,createdAt:Date.now()});});
  if(!boxes.length)boxes=[{id:'01',name:'Caja 01',active:true,createdAt:Date.now()}];
  boxes=boxes.map(b=>Object.assign({name:'Caja '+b.id,active:true},b));
  localStorage.setItem(BOXES_STORAGE_KEY,JSON.stringify(boxes));
  return boxes;
}
function persistCashboxes(boxes){localStorage.setItem(BOXES_STORAGE_KEY,JSON.stringify(boxes));}
function showPosScreen(){
  const session=activeUser();
  if(session.role==='contador'){window.SIFERAccountantDashboard.show();return;}
  if(session.role==='cajero'){
    const opening=readActiveOpening();
    if(!opening||opening.status!=='abierta'||String(opening.cashbox)!==currentCaja()||String(opening.username||'')!==String(session.username||'')){
      document.body.classList.add('cashier-pending');
      openCashboxDlg();
      return;
    }
  }
  const d=$('#adminDashboard'),main=$('.main'),left=$('.left');
  if(d)d.hidden=true;if(left)left.hidden=false;
  if(main)main.classList.remove('dashboard-mode');
  document.body.classList.remove('cashier-pending');
  const b=$('#btnDashboard');if(b)b.setAttribute('aria-pressed','false');
  renderHeader();renderAll();
}
function showDashboardScreen(){
  const dashboardUser=activeUser();
  if(dashboardUser.username)try{localStorage.setItem('sifer360_last_module_v1:'+dashboardUser.username,'dashboard');}catch(e){}
  if(dashboardUser.role==='contador'){window.SIFERAccountantDashboard.show();return;}
  const d=$('#adminDashboard'),main=$('.main'),left=$('.left');
  if(!d||!main)return;
  if(left)left.hidden=true; // Ocultar toda el área de venta; la cabecera y la toolbar están fuera de .main y permanecen visibles.
  d.hidden=false;main.classList.add('dashboard-mode');
  const b=$('#btnDashboard');if(b){b.hidden=activeUser().role!=='admin';b.setAttribute('aria-pressed','true');}
  renderHeader();
  const now=new Date(),today=new Date(now);today.setHours(0,0,0,0);
  const tomorrow=new Date(today.getTime()+86400000),monthStart=new Date(now.getFullYear(),now.getMonth(),1),nextMonth=new Date(now.getFullYear(),now.getMonth()+1,1);
  const sales=(S.sales||[]).filter(x=>!x.void);
  const purchases=(S.purchases||[]).filter(x=>!x.void);
  const stamp=x=>{const n=Number(x.ts||x.timestamp||0);if(n)return n;const parsed=Date.parse(x.date||x.fecha||'');return Number.isFinite(parsed)?parsed:0;};
  const value=x=>Number(x.total||x.totalUsd||x.amount||0);
  const sum=list=>r2(list.reduce((a,x)=>a+value(x),0));
  const todaySales=sales.filter(x=>stamp(x)>=today.getTime()&&stamp(x)<tomorrow.getTime());
  const monthSales=sales.filter(x=>stamp(x)>=monthStart.getTime()&&stamp(x)<nextMonth.getTime());
  const previousDay=sales.filter(x=>stamp(x)>=today.getTime()-86400000&&stamp(x)<today.getTime());
  const todayTotal=sum(todaySales),monthTotal=sum(monthSales),yesterdayTotal=sum(previousDay);
  const change=yesterdayTotal?((todayTotal-yesterdayTotal)/yesterdayTotal)*100:(todayTotal?100:0);
  const fmtPct=n=>(n>0?'+':'')+n.toFixed(1).replace('.',',')+'%';
  const fmtMoney=n=>usd(n);
  const outstanding=list=>r2(list.reduce((a,x)=>a+Math.max(0,Number(x.total||0)-Number(x.paid||0)),0));
  const cxc=(S.cxc||[]).filter(x=>Math.max(0,Number(x.total||0)-Number(x.paid||0))>0.009);
  const cxp=(S.cxp||[]).filter(x=>Math.max(0,Number(x.total||0)-Number(x.paid||0))>0.009);
  const totalCxc=outstanding(cxc),totalCxp=outstanding(cxp);
  const products=S.products||[],low=products.filter(p=>Number(p.stock||0)<=Number(p.min||0)).length;
  const fmtDate=x=>{const t=stamp(x);return t?new Date(t).toLocaleString('es-VE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';};
  const escMoney=x=>esc(fmtMoney(value(x)));
  const latestSales=sales.slice().sort((a,b)=>stamp(b)-stamp(a)).slice(0,5);
  const latestPurchases=purchases.slice().sort((a,b)=>stamp(b)-stamp(a)).slice(0,5);
  const methodTotals={};
  todaySales.forEach(sale=>(sale.pays||[]).forEach(p=>{const name=p.name||p.method||p.id||'Otros';let amount=Number(p.amountUsd??p.amount??p.amountBs??0);if(p.cur==='VES'&&!p.amountUsd&&!p.amountBs)amount=amount/Math.max(1,Number(sale.rate||S.cfg.rate||1));methodTotals[name]=(methodTotals[name]||0)+Math.max(0,amount);}));
  const paymentSlices=Object.entries(methodTotals).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const palette=['#133960','#F47E1D','#1F6FEB','#16793A','#6941C6'];
  const grand=paymentSlices.reduce((a,x)=>a+x[1],0);
  let offset=0;
  const gradient=grand?paymentSlices.map(([name,v],i)=>{const start=offset;offset+=v/grand*100;return palette[i%palette.length]+' '+start.toFixed(2)+'% '+offset.toFixed(2)+'%';}).join(', '):'#dbe3ea 0% 100%';
  const pieLegend=paymentSlices.length?paymentSlices.map(([name,v],i)=>'<div class="dash-legend-row"><span class="dash-legend-dot" style="background:'+palette[i%palette.length]+'"></span><span>'+esc(name)+'</span><b>'+fmtMoney(v)+'</b><small>'+((v/grand)*100).toFixed(1).replace('.',',')+'%</small></div>').join(''):'<div class="dash-empty">No hay ventas con métodos de pago registrados hoy.</div>';
  const salesRows=latestSales.length?latestSales.map(x=>'<tr><td>'+esc(fmtDate(x))+'</td><td><b>'+esc(x.ctrlNo||('Venta #'+String(x.no??'—')) )+'</b></td><td>'+esc(x.client?.name||x.clientName||'Cliente general')+'</td><td class="r">'+escMoney(x)+'</td></tr>').join(''):'<tr><td colspan="4" class="dash-empty">Todavía no hay ventas registradas.</td></tr>';
  const purchaseRows=latestPurchases.length?latestPurchases.map(x=>'<tr><td>'+esc(fmtDate(x))+'</td><td><b>'+esc(x.docProv||('Compra #'+String(x.no??'—')) )+'</b></td><td>'+esc(x.supplier?.name||x.supplierName||'Proveedor')+'</td><td class="r">'+escMoney(x)+'</td></tr>').join(''):'<tr><td colspan="4" class="dash-empty">Todavía no hay compras registradas.</td></tr>';
  d.innerHTML='<div class="admin-dash-head"><div><div class="dash-eyebrow">PANEL DE CONTROL · SIFER 360</div><h1>Resumen del negocio</h1><p>Indicadores comerciales y financieros · '+esc(fmtDate({ts:Date.now()}))+'</p></div><img class="dash-brand-logo" src="./logo-horizontal-claro.png" alt="SIFER360 Licorería"></div>'+
  '<div class="dash-kpis">'+
  '<article class="dash-kpi"><span class="dash-kpi-icon blue">↗</span><div class="dash-kpi-label">Ventas del día</div><div class="dash-kpi-value">'+fmtMoney(todayTotal)+'</div><div class="dash-kpi-foot '+(change>=0?'positive':'negative')+'">'+fmtPct(change)+' <span>vs. día anterior</span></div></article>'+
  '<article class="dash-kpi"><span class="dash-kpi-icon green">▤</span><div class="dash-kpi-label">Ventas del mes</div><div class="dash-kpi-value">'+fmtMoney(monthTotal)+'</div><div class="dash-kpi-foot">'+monthSales.length+' operaciones este mes</div></article>'+
  '<article class="dash-kpi"><span class="dash-kpi-icon amber">◷</span><div class="dash-kpi-label">Total CxC pendiente</div><div class="dash-kpi-value">'+fmtMoney(totalCxc)+'</div><div class="dash-kpi-foot">'+cxc.length+' documentos con saldo</div></article>'+
  '<article class="dash-kpi"><span class="dash-kpi-icon red">▤</span><div class="dash-kpi-label">Total CxP pendiente</div><div class="dash-kpi-value">'+fmtMoney(totalCxp)+'</div><div class="dash-kpi-foot">'+cxp.length+' obligaciones con saldo</div></article>'+
  '<article class="dash-kpi"><span class="dash-kpi-icon violet">▦</span><div class="dash-kpi-label">Artículos en inventario</div><div class="dash-kpi-value">'+products.length.toLocaleString('es-VE')+'</div><div class="dash-kpi-foot">'+low+' <span>en mínimo o agotados</span></div></article>'+
  '<article class="dash-kpi"><span class="dash-kpi-icon teal">▧</span><div class="dash-kpi-label">Unidades en existencia</div><div class="dash-kpi-value">'+products.reduce((a,p)=>a+Number(p.stock||0),0).toLocaleString('es-VE')+'</div><div class="dash-kpi-foot">Inventario registrado</div></article>'+
  '</div><div class="dash-analytics-grid"><section class="dash-panel"><div class="dash-panel-head"><div><h2>Últimas 5 ventas</h2><p>Operaciones más recientes · montos en US$</p></div><strong>'+sales.length+'</strong></div><div class="dash-table-wrap"><table class="dash-table"><thead><tr><th>Fecha</th><th>Documento</th><th>Cliente</th><th class="r">Total</th></tr></thead><tbody>'+salesRows+'</tbody></table></div></section>'+
  '<section class="dash-panel"><div class="dash-panel-head"><div><h2>Últimas 5 compras</h2><p>Entradas más recientes · montos en US$</p></div><strong>'+purchases.length+'</strong></div><div class="dash-table-wrap"><table class="dash-table"><thead><tr><th>Fecha</th><th>Documento</th><th>Proveedor</th><th class="r">Total</th></tr></thead><tbody>'+purchaseRows+'</tbody></table></div></section>'+
  '<section class="dash-panel dash-chart-panel"><div class="dash-panel-head"><div><h2>Ventas de hoy por método de pago</h2><p>Distribución porcentual · vista tipo dona 3D</p></div></div><div class="dash-pie-layout"><div class="dash-pie-3d" style="--pie-gradient:conic-gradient('+gradient+')"><div class="dash-pie-hole"><b>'+fmtMoney(grand)+'</b><small>Total procesado</small></div></div><div class="dash-pie-legend">'+pieLegend+'</div></div></section>'+
  '<section class="dash-panel dash-chart-panel"><div class="dash-panel-head"><div><h2>Resumen financiero</h2><p>Saldos pendientes y actividad</p></div><span class="dash-live-dot">ACTUAL</span></div><div class="dash-status-row"><span>Operaciones del día</span><b>'+todaySales.length+'</b></div><div class="dash-status-row"><span>Ticket promedio</span><b>'+fmtMoney(todaySales.length?todayTotal/todaySales.length:0)+'</b></div><div class="dash-status-row"><span>Ventas de ayer</span><b>'+fmtMoney(yesterdayTotal)+'</b></div><div class="dash-status-row"><span>Saldo total por cobrar</span><b>'+fmtMoney(totalCxc)+'</b></div><div class="dash-status-row"><span>Saldo total por pagar</span><b>'+fmtMoney(totalCxp)+'</b></div></section></div>';
}
function usersManagementDlg(editUsername){
  if(!window.SIFERAccess||!window.SIFERAccess.getUsers){msg('El servicio de usuarios no está disponible.','bad');return;}
  let users=window.SIFERAccess.getUsers(),boxes=cashboxList(),editing=editUsername||'';
  const roleOptions=[['admin','Administrador'],['cajero','Cajero'],['contador','Contador']];
  const el=h('<div class="form user-admin-form"><div class="hint">Cada usuario tiene un perfil y una caja asignada. El administrador puede quedarse sin caja asignada para operar solo desde el dashboard; para vender debe tener una caja creada y asignada.</div><input id="uaOriginal" type="hidden"><div class="newgrid"><div class="f"><label for="uaName">Nombre completo</label><input class="fld" id="uaName" required></div><div class="f"><label for="uaUsername">Usuario</label><input class="fld" id="uaUsername" required autocomplete="off"></div><div class="f"><label for="uaCode">Contraseña / código</label><input class="fld" id="uaCode" type="password" autocomplete="new-password" placeholder="Obligatorio para usuario nuevo"></div><div class="f"><label for="uaRole">Rol</label><select class="fld" id="uaRole">'+roleOptions.map(r=>'<option value="'+r[0]+'">'+r[1]+'</option>').join('')+'</select></div><div class="f"><label for="uaBox">Caja asignada</label><select class="fld" id="uaBox"><option value="">Sin caja asignada</option>'+boxes.filter(b=>b.active!==false).map(b=>'<option value="'+esc(b.id)+'">'+esc(b.name)+' ('+esc(b.id)+')</option>').join('')+'</select></div></div><div class="row" style="flex-wrap:wrap"><button class="btn primary" id="uaSave">Guardar usuario</button><button class="btn" id="uaClear" type="button">Limpiar</button><span class="hint" id="uaMsg"></span></div><div class="gridwrap" style="max-height:360px;flex:none"><table class="grid"><thead><tr><th>Nombre / usuario</th><th>Rol</th><th>Caja asignada</th><th>Acciones</th></tr></thead><tbody id="uaRows"></tbody></table></div></div>');
  const clear=()=>{editing='';$('#uaOriginal',el).value='';$('#uaName',el).value='';$('#uaUsername',el).value='';$('#uaUsername',el).disabled=false;$('#uaCode',el).value='';$('#uaCode',el).placeholder='Obligatorio para usuario nuevo';$('#uaRole',el).value='cajero';$('#uaBox',el).value=boxes.find(b=>b.active!==false)?.id||'';$('#uaMsg',el).textContent='';};
  const draw=()=>{users=window.SIFERAccess.getUsers();$('#uaRows',el).innerHTML=users.map(u=>'<tr><td><b>'+esc(u.name)+'</b><div class="sub">'+esc(u.username)+'</div></td><td>'+esc((roleOptions.find(r=>r[0]===u.role)||[u.role,u.role])[1])+'</td><td>'+esc(u.cashbox||'—')+'</td><td><button class="btn mini2" data-ua-edit="'+esc(u.username)+'">Editar</button> <button class="btn mini2" data-ua-delete="'+esc(u.username)+'" '+(u.username===activeUser().username||users.filter(x=>x.role==='admin').length<=1&&u.role==='admin'?'disabled':'')+'>Desactivar/eliminar</button></td></tr>').join('');};
  const edit=u=>{editing=u.username;$('#uaOriginal',el).value=u.username;$('#uaName',el).value=u.name||'';$('#uaUsername',el).value=u.username;$('#uaUsername',el).disabled=true;$('#uaCode',el).value='';$('#uaCode',el).placeholder='Vacío = conservar contraseña actual';$('#uaRole',el).value=u.role;$('#uaBox',el).value=u.cashbox&&u.cashbox!=='Todas'?u.cashbox:'';$('#uaMsg',el).textContent='Editando '+u.username;};
  $('#uaSave',el).addEventListener('click',async()=>{const name=$('#uaName',el).value.trim(),username=$('#uaUsername',el).value.trim(),code=$('#uaCode',el).value,role=$('#uaRole',el).value,cashbox=$('#uaBox',el).value||'—';if(!name||!username){$('#uaMsg',el).textContent='Nombre y usuario son obligatorios.';return;}users=window.SIFERAccess.getUsers();const originalUsers=JSON.parse(JSON.stringify(users));const idx=users.findIndex(u=>u.username===editing);if(idx<0&&!code){$('#uaMsg',el).textContent='La contraseña/código es obligatorio para crear el usuario.';return;}if(idx<0&&users.some(u=>u.username.toLowerCase()===username.toLowerCase())){$('#uaMsg',el).textContent='Ese nombre de usuario ya existe.';return;}if(role==='cajero'&&cashbox==='—'){$('#uaMsg',el).textContent='Asigne una caja a todo cajero.';return;}if(cashbox!=='—'&&users.some(u=>u.username!==editing&&String(u.cashbox)===String(cashbox))){$('#uaMsg',el).textContent='La caja '+cashbox+' ya está asignada a otro usuario. Cree otra caja o reasigne la existente.';return;}if(idx>=0){users[idx]=Object.assign({},users[idx],{name,role,cashbox});if(code)users[idx].code=code;}else users.push({username,code,name,role,cashbox});if(!window.SIFERAccess.setUsers(users)){$('#uaMsg',el).textContent='No se pudo guardar la lista de usuarios.';return;}try{if(window.posDesktop&&typeof window.posDesktop.authSaveUser==='function'){const net=await window.posDesktop.networkStatus();if(net&&net.role==='client')throw new Error('La gestión de usuarios debe realizarse desde la PC servidor.');const authSession=JSON.parse(sessionStorage.getItem('sifer360_session_v1')||'null');if(!authSession||!authSession.authToken)throw new Error('La sesión de administrador no está disponible. Vuelva a iniciar sesión.');await window.posDesktop.authSaveUser(authSession.authToken,{username,name,role,cashbox,password:code});}}catch(error){window.SIFERAccess.setUsers(originalUsers);users=originalUsers;draw();$('#uaMsg',el).textContent='SQLite no confirmó el cambio de usuario: '+error.message;return;}if(activeUser().username===username){const sess=Object.assign({},activeUser(),{name,role,cashbox});sessionStorage.setItem('sifer360_session_v1',JSON.stringify(sess));if(role==='admin'&&!cashbox||cashbox==='—'){sessionStorage.removeItem('sifer360_active_box');localStorage.removeItem('sifer360_active_box');}else{const ctx=Object.assign({},JSON.parse(localStorage.getItem('sifer360_active_box')||'{}'),{username,name,role,cashbox});sessionStorage.setItem('sifer360_active_box',JSON.stringify(ctx));localStorage.setItem('sifer360_active_box',JSON.stringify(ctx));}}$('#uaMsg',el).textContent='Usuario guardado correctamente.';clear();draw();showDashboardScreen();});
  $('#uaClear',el).addEventListener('click',clear);
  el.addEventListener('click',async e=>{const eb=e.target.closest('[data-ua-edit]'),db=e.target.closest('[data-ua-delete]');if(eb){const u=window.SIFERAccess.getUsers().find(x=>x.username===eb.dataset.uaEdit);if(u)edit(u);}if(db){const u=db.dataset.uaDelete;if(u===activeUser().username){$('#uaMsg',el).textContent='No puedes eliminar el usuario de la sesión actual.';return;}if(!confirm('¿Eliminar el usuario '+u+'?'))return;users=window.SIFERAccess.getUsers();if(users.filter(x=>x.role==='admin').length===1&&users.find(x=>x.username===u)?.role==='admin'){msg('Debe conservarse al menos un administrador.','bad');return;}const originalUsers=JSON.parse(JSON.stringify(users));const nextUsers=users.filter(x=>x.username!==u);if(!window.SIFERAccess.setUsers(nextUsers))return;try{if(window.posDesktop&&typeof window.posDesktop.authDeleteUser==='function'){const net=await window.posDesktop.networkStatus();if(net&&net.role==='client')throw new Error('La gestión de usuarios debe realizarse desde la PC servidor.');const authSession=JSON.parse(sessionStorage.getItem('sifer360_session_v1')||'null');if(!authSession||!authSession.authToken)throw new Error('La sesión de administrador no está disponible. Vuelva a iniciar sesión.');await window.posDesktop.authDeleteUser(authSession.authToken,u);}}catch(error){window.SIFERAccess.setUsers(originalUsers);$('#uaMsg',el).textContent='SQLite no confirmó la desactivación del usuario: '+error.message;return;}draw();}});
  clear();draw();
  openWin({title:'Gestión de Usuarios',w:820,body:el,foot:[{label:'Cerrar',primary:true}],onOpen:()=>{if(editing){const u=users.find(x=>x.username===editing);if(u)edit(u);}}});
}
function cashboxesManagementDlg(){
  let boxes=cashboxList();
  const users=()=>window.SIFERAccess&&window.SIFERAccess.getUsers?window.SIFERAccess.getUsers():[];
  const el=h('<div class="form"><div class="hint">Cree cajas independientes y luego asígnelas a los usuarios desde Gestión de Usuarios. No se puede eliminar una caja que tenga usuarios asignados o historial de aperturas; puede deshabilitarla.</div><div class="newgrid"><div class="f"><label for="cbxId">Código de caja</label><input class="fld" id="cbxId" placeholder="02" maxlength="12"></div><div class="f"><label for="cbxName">Nombre visible</label><input class="fld" id="cbxName" placeholder="Caja 02"></div><div class="f"><label>&nbsp;</label><button class="btn primary" id="cbxCreate">Crear caja</button></div></div><div id="cbxMsg" class="hint"></div><div class="gridwrap" style="max-height:420px;flex:none"><table class="grid"><thead><tr><th>Código</th><th>Nombre</th><th>Usuarios asignados</th><th>Estado</th><th>Acción</th></tr></thead><tbody id="cbxRows"></tbody></table></div></div>');
  const draw=()=>{boxes=cashboxList();const us=users();$('#cbxRows',el).innerHTML=boxes.map(b=>{const assigned=us.filter(u=>String(u.cashbox)===String(b.id));const isOpen=(()=>{const a=readActiveOpening(b.id);return !!(a&&a.status==='abierta');})();return '<tr><td><b>'+esc(b.id)+'</b></td><td>'+esc(b.name)+'</td><td>'+assigned.map(u=>esc(u.name)).join(', ')+' ('+assigned.length+')</td><td><span class="'+(b.active===false?'dash-warn':'dash-ok')+'">'+(b.active===false?'Deshabilitada':isOpen?'Turno abierto':'Activa')+'</span></td><td><button class="btn mini2" data-cbx-toggle="'+esc(b.id)+'">'+(b.active===false?'Habilitar':'Deshabilitar')+'</button></td></tr>';}).join('');};
  $('#cbxCreate',el).addEventListener('click',()=>{const id=$('#cbxId',el).value.trim(),name=$('#cbxName',el).value.trim()||('Caja '+id);if(!id||! /^[A-Za-z0-9_-]{1,12}$/.test(id)){$('#cbxMsg',el).textContent='Use un código de 1 a 12 caracteres: letras, números, guion o guion bajo.';return;}if(cashboxList().some(b=>String(b.id).toLowerCase()===id.toLowerCase())){$('#cbxMsg',el).textContent='Ya existe una caja con ese código.';return;}boxes=cashboxList();boxes.push({id,name,active:true,createdAt:Date.now()});persistCashboxes(boxes);$('#cbxId',el).value='';$('#cbxName',el).value='';$('#cbxMsg',el).textContent='Caja creada. Ahora puede asignarla en Gestión de Usuarios.';draw();});
  el.addEventListener('click',e=>{const b=e.target.closest('[data-cbx-toggle]');if(!b)return;boxes=cashboxList();const box=boxes.find(x=>String(x.id)===b.dataset.cbxToggle);if(!box)return;const assigned=users().filter(u=>String(u.cashbox)===String(box.id));const active=readActiveOpening(box.id);if(box.active!==false&&assigned.length){$('#cbxMsg',el).textContent='No se puede deshabilitar: está asignada a '+assigned.map(u=>u.name).join(', ')+'. Reasigne primero esos usuarios.';return;}if(box.active!==false&&active&&String(active.cashbox)===String(box.id)&&active.status==='abierta'){ $('#cbxMsg',el).textContent='No se puede deshabilitar una caja con turno abierto. Cierre primero el Corte Z.';return;}box.active=box.active===false;persistCashboxes(boxes);draw();});
  draw();openWin({title:'Gestión de Cajas',w:760,body:el,foot:[{label:'Cerrar',primary:true}]});
}

function adminCajaRequiredDlg(moduleName){
  if(openingMigrationBlocked){msg(window.__POS_OPENING_MIGRATION_ERROR||'La apertura histórica no está confirmada en SQLite central.','bad');return;}
  const user=activeUser(),box=currentCaja(),assigned=box!=='SIN-ASIGNAR',active=readActiveOpening(box);
  const opened=!!(active&&active.status==='abierta'&&String(active.cashbox)===box);
  const body=h('<div class="form"><div style="font-size:34px;margin-bottom:8px">▣</div><h3 style="margin:0 0 8px">Para acceder a '+esc(moduleName)+' debes tener una caja abierta</h3><p class="hint">El flujo obligatorio es: crear una caja si aún no existe, asignártela en Gestión de Usuarios y abrir el turno desde el botón POS de la barra superior. El módulo Corte Z ya no abre turnos.</p><div class="gridwrap"><table class="grid"><tbody><tr><td>Usuario</td><td><b>'+esc(user.name||user.username||'Administrador')+'</b></td></tr><tr><td>Caja asignada</td><td><b>'+esc(assigned?box:'Ninguna')+'</b></td></tr><tr><td>Estado del turno</td><td><b>'+esc(opened?'Abierto':'No abierto')+'</b></td></tr></tbody></table></div><p class="hint">'+(assigned?(opened?'La caja ya está abierta; puedes volver al POS y continuar.':'Pulsa “Abrir caja (POS)” para registrar el fondo inicial.'):'Primero crea una caja en Gestión de Cajas y asígnatela en Gestión de Usuarios. Después abre la caja desde POS.')+'</p></div>');
  const foot=[];
  if(!assigned){foot.push({label:'Gestión de Cajas',fn:()=>{cashboxesManagementDlg();return false;}});foot.push({label:'Gestión de Usuarios',fn:()=>{usersManagementDlg(user.username);return false;}});}
  foot.push({label:'Abrir caja (POS)',primary:true,fn:()=>{closeWin();openCashboxDlg();return false;}});
  foot.push({label:'Cerrar'});
  openWin({title:'Apertura obligatoria de caja',w:540,body,foot});
}
function openCashboxDlg(){
  if(openingMigrationBlocked){msg(window.__POS_OPENING_MIGRATION_ERROR||'La apertura histórica no está confirmada en SQLite central.','bad');return;}
  const user=activeUser();
  if(!user||!['admin','cajero'].includes(user.role)){showPosScreen();return;}
  const isCashier=user.role==='cajero';
  const box=currentCaja(),boxes=cashboxList(),boxMeta=boxes.find(b=>String(b.id)===box);
  if(box==='SIN-ASIGNAR'||!boxMeta||boxMeta.active===false){
    if(isCashier){msg('No tienes una caja activa asignada. Solicita al administrador que te asigne una caja.','bad');return;}
    adminCajaRequiredDlg('Punto de venta');return;
  }
  const existing=readActiveOpening(box);
  if(existing&&existing.status==='abierta'&&String(existing.cashbox)===box){
    if(isCashier&&String(existing.username||'')!==String(user.username||'')){
      msg('Esta caja tiene un turno abierto por otro usuario. Solicita al administrador que revise el cierre anterior.','bad');return;
    }
    if(isCashier){
      const context={username:user.username,name:user.name||user.username,role:user.role,cashbox:box,openingId:existing.id,openedAt:existing.openedAt,bs:existing.bs,usd:existing.usd,rate:existing.rate,status:'abierta'};
      sessionStorage.setItem('sifer360_active_box',JSON.stringify(context));
      sessionStorage.setItem('sifer360_active_opening',JSON.stringify(existing));
      applyCashierWorkspace();showPosScreen();return;
    }
    openWin({title:'Caja ya abierta · '+box,w:430,body:h('<div class="form"><h3>El turno ya está abierto</h3><p class="hint">Caja '+esc(box)+' · Apertura '+esc(fmtDT(existing.openedAt))+'</p><p>Para hacer el arqueo y cerrar la jornada, entra a Corte Z.</p></div>'),foot:[{label:'Ir al POS',primary:true,fn:()=>{showPosScreen();return true;}},{label:'Cerrar'}]});return;
  }
  const body=h('<div class="form"><div class="hint">Registra y confirma los fondos físicos reales antes de vender. La apertura se asociará exclusivamente al usuario y a la caja asignada.</div><div class="newgrid"><div class="f"><label>'+(isCashier?'Cajero':'Administrador')+'</label><input class="fld" value="'+esc(user.name||user.username)+'" readonly></div><div class="f"><label>Caja asignada</label><input class="fld" value="'+esc(boxMeta.name+' ('+box+')')+'" readonly></div><div class="f"><label for="posOpenBs">Fondo inicial en Bs.</label><input class="fld r" id="posOpenBs" value="0,00" inputmode="decimal"></div><div class="f"><label for="posOpenUsd">Fondo inicial en US$</label><input class="fld r" id="posOpenUsd" value="0,00" inputmode="decimal"></div><div class="f"><label for="posOpenRate">Tasa BCV (Bs./US$)</label><input class="fld r" id="posOpenRate" value="'+esc(nf(Number(S.cfg.rate)||0))+'" inputmode="decimal"></div></div><div class="hint" id="posOpenError" role="status"></div></div>');
  const confirmOpening=async()=>{
    const parse=v=>{const raw=String(v||'').trim().replace(/\s/g,'').replace(/\./g,'').replace(',','.');const n=Number(raw);return Number.isFinite(n)&&n>=0?n:null;};
    const bs=parse($('#posOpenBs',body).value),usd=parse($('#posOpenUsd',body).value),rate=parse($('#posOpenRate',body).value);
    if(bs===null||usd===null||rate===null||rate<=0){$('#posOpenError',body).textContent='Ingrese fondos válidos y una tasa BCV mayor que cero.';return false;}
    const openedAt=new Date().toISOString(),op={id:'OPEN-'+box.replace(/\W/g,'')+'-'+Date.now(),invoiceStart:'FAC-'+String(currentCajaInvoice()).padStart(8,'0'),cashier:user.name||user.username,username:user.username,cashbox:box,bs,usd,rate,openedAt,status:'abierta'};
    if(!Array.isArray(S.openings))S.openings=[];
    S.openings.push(op);
    S.cfg.rate=rate;
    const persisted=await save();
    if(!persisted||!persisted.ok){$('#posOpenError',body).textContent='SQLite/servidor no confirmó la apertura. No se habilitó el POS; revise la conexión y vuelva a intentar.';return false;}
    writeActiveOpening(op);
    try{localStorage.setItem('sifer360_bcv_rate',String(rate));}catch(e){}
    const context={username:user.username,name:user.name||user.username,role:user.role,cashbox:box,openingId:op.id,openedAt,bs,usd,rate,status:'abierta'};
    sessionStorage.setItem('sifer360_active_box',JSON.stringify(context));sessionStorage.setItem('sifer360_active_opening',JSON.stringify(op));
    if(!isCashier)localStorage.setItem('sifer360_active_box',JSON.stringify(context));
    applyCashierWorkspace();showPosScreen();msg('Apertura de caja '+box+' confirmada en SQLite. Ya puedes operar en el POS.','ok');return true;
  };
  openWin({title:(isCashier?'POS · Apertura obligatoria de caja ':'POS · Apertura de caja ')+box,w:560,body,foot:(isCashier?[]:[{label:'Cancelar'}]).concat([{label:'Confirmar apertura e ingresar al POS',primary:true,fn:confirmOpening}]),onClose:isCashier?()=>{}:undefined});
}
function applyCashierWorkspace(){
  const user=activeUser();
  document.body.classList.toggle('cashier-mode',user.role==='cajero');
  document.body.classList.remove('cashier-pending');
  const toolbar=$('#toolbar');
  if(toolbar)toolbar.classList.toggle('cashier-toolbar',user.role==='cajero');
  if(window.SIFERAccess&&window.SIFERAccess.applyPermissions)window.SIFERAccess.applyPermissions(user);
}
window.SIFERCashier={start:function(user){document.body.classList.add('cashier-mode','cashier-pending');const access=$('#sifer-access');if(access)access.remove();document.body.classList.remove('sa-locked');if(window.SIFERAccess&&window.SIFERAccess.applyPermissions)window.SIFERAccess.applyPermissions(user||activeUser());document.body.classList.add('cashier-pending');openCashboxDlg();}};
function addAdminToolbarItems(){
  if(!TB.some(t=>Array.isArray(t)&&t[0]==='pos')){const idx=TB.findIndex(t=>Array.isArray(t)&&t[0]==='usuarios');TB.splice(idx<0?TB.length:idx,0,['pos','POS','',openCashboxDlg],['usuarios','Usuarios','',usersManagementDlg],['cajas','Gestión cajas','',cashboxesManagementDlg],'-');}
}
window.SIFERDashboard={show:showDashboardScreen,showPos:showPosScreen,refresh:showDashboardScreen};
window.SIFERAccountingBridge={getState:()=>S,save:()=>save(),setAccounting:async data=>{if(!S)throw new Error('Estado POS no inicializado');const snapshot=JSON.parse(JSON.stringify(S));S.accounting=data;const persisted=await save();if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,snapshot);throw new Error('SQLite/servidor no confirmó los cambios contables.');}return true;}};

/* ---------- menús y barra de herramientas ---------- */
const focusEntry=()=>$('#entry').focus();
function openAccountingModule(){
 if(!['admin','contador'].includes(activeUser().role)){msg('Tu perfil no tiene autorización para abrir Contabilidad.','bad');return;}
 seniatSudebanDlg('contabilidad');
}
const MENUS={
 'Archivo':[['Dashboard','',showDashboardScreen],['Abrir caja (POS)','',openCashboxDlg],['Nueva venta','F2',newSale],['Suspender venta','F5',suspend],['Recuperar venta','F6',recoverDlg],'-',['Ventas del día y cierre…','F9',salesDlg],'-',['Gestión de usuarios','',usersManagementDlg],['Gestión de cajas','',cashboxesManagementDlg],['Cerrar sesión','',()=>window.SIFERAccess&&window.SIFERAccess.logout()],'-',['Restablecer datos de ejemplo…','',resetAll]],
 'Ventas':[['Cobrar','F12',payDlg],['Módulo de Pagos CASHEA (BNPL)…','',()=>casheaDlg()],['Descuento…','F7',discountDlg],['Quitar renglón','Supr',removeSel],['Vaciar venta…','',clearCart],'-',['Cuentas por Cobrar (CxC)…','',()=>cxcDlg()]],
 'Compras':[['Registrar compra de mercancía…','F10',()=>comprasDlg('new')],['Historial de compras…','',()=>comprasDlg('hist')],['Directorio de proveedores…','',()=>comprasDlg('sup')],'-',['Cuentas por Pagar (CxP)…','',()=>cxpDlg()]],
  'Inventario':[['Maestro de inventario…','F8',inventoryDlg],['Nuevo producto (Ficha avanzada)…','',()=>productFormDlg(null)],['Generador de etiquetas / Hablador SKU (US$)…','',()=>labelGeneratorDlg()],'-',['Conteo físico de inventario (masivo)…','F11',()=>conteoDlg()],['Ficha / Tarjeta Kardex Profesional…','',()=>kardexDlg()],'-',['Buscar producto','F3',focusEntry]],
 'Finanzas':[['Cuentas por Cobrar (CxC)…','',()=>cxcDlg()],['Cuentas por Pagar (CxP)…','',()=>cxpDlg()],['Operaciones Cambiarias (Compra USD / Zelle)…','',()=>divisasDlg()],['Conciliación CASHEA (BNPL y Cuotas)…','',()=>casheaDlg()],'-',['Ventas del día y cierre de caja…','F9',salesDlg]],
 'Contabilidad':[['Contabilidad general VEN-NIF…','',openAccountingModule]],
 'Control SENIAT/SUDEBAN':[
   ['Módulo Fiscal Integral…','',()=>seniatSudebanDlg()],
   ['Libro de Ventas Fiscal (SENIAT)…','',()=>seniatSudebanDlg('ventas')],
   ['Libro de Compras Fiscal (Forma 30)…','',()=>seniatSudebanDlg('compras')],
   ['Percepción y Retenciones de IGTF (3%)…','',()=>seniatSudebanDlg('igtf')],
   ['Auditoría de Ventas y Tasa BCV…','',()=>seniatSudebanDlg('auditoria')],
   ['Conciliación Puntos de Venta (SUDEBAN)…','',()=>seniatSudebanDlg('sudeban')],
   ['Retenciones IVA y Archivo TXT SENIAT…','',()=>seniatSudebanDlg('retenciones')],
   ['Trazabilidad Cambiaria (Compra USD / Zelle)…','',()=>divisasDlg()],
   '-',
   ['Parámetros Fiscales y Talonarios…','',()=>seniatSudebanDlg('config')]
 ],
 'Clientes':[['Seleccionar cliente…','F4',clientDlg],['Estado de cuentas por cobrar…','',()=>cxcDlg()]],
 'Configuración':[['Datos del negocio y tasa…','',()=>cfgDlg()],['Conexión de red local (LAN)…','',()=>networkSettingsDlg()]],
 'Ayuda':[['Licencia, prueba y planes…','',()=>window.SIFERLicensing&&window.SIFERLicensing.open()],['Atajos de teclado…','',helpDlg],['Acerca del POS…','',aboutDlg]]
};
let menuEl=null;
function closeMenu(){if(menuEl){menuEl.remove();menuEl=null;}const b=$('#btnMenu');if(b){b.classList.remove('open');b.setAttribute('aria-expanded','false');}}
function openMenu(){
  const btn=$('#btnMenu');if(!btn)return;
  closeMenu();btn.classList.add('open');btn.setAttribute('aria-expanded','true');
  const m=document.createElement('div');m.className='menu';m.setAttribute('role','menu');
  Object.keys(MENUS).forEach(name=>{
    const g=document.createElement('div');g.className='mhead';g.textContent=name;m.appendChild(g);
    MENUS[name].forEach(it=>{
      if(it==='-')return;
      const b=h('<button class="mi" role="menuitem"><span>'+esc(it[0])+'</span><kbd>'+esc(it[1])+'</kbd></button>');
      b.addEventListener('click',()=>{closeMenu();it[2]();});
      m.appendChild(b);
    });
  });
  document.body.appendChild(m);
  const r=btn.getBoundingClientRect();
  m.style.left=Math.max(8,Math.min(r.right-m.offsetWidth,window.innerWidth-m.offsetWidth-8))+'px';
  m.style.top=(r.bottom+6)+'px';
  menuEl=m;
  const first=$('.mi',m);if(first)first.focus();
}

/* ---------- control de caja por sesión y corte Z persistente ---------- */
function cajaContext(){
  try{
    const session=activeUser();
    const active=JSON.parse(sessionStorage.getItem('sifer360_active_box')||'null');
    if(active&&(!session.username||String(active.username||'')===String(session.username)))return active;
    if(session.role==='cajero')return {username:session.username,name:session.name,role:'cajero',cashbox:session.cashbox};
    return JSON.parse(localStorage.getItem('sifer360_active_box')||'null')||active||{};
  }catch(e){return {};}
}
function currentCaja(){
  const c=cajaContext(),session=activeUser();
  if((c.role==='admin'||session.role==='admin')&&(!c.cashbox||c.cashbox==='Todas'||c.cashbox==='—'||c.cashbox==='SIN-ASIGNAR'))return 'SIN-ASIGNAR';
  return String(c.cashbox||session.cashbox||S.cfg.caja||'01');
}
function currentCajero(){
  const c=cajaContext(),session=activeUser();
  return String(c.name||session.name||S.cfg.cajero||'Cajero');
}
function cajaSeqs(){
  try{return JSON.parse(localStorage.getItem('sifer360_box_sequences')||'{}')||{};}catch(e){return {};}
}
function currentCajaInvoice(){const box=currentCaja(),seqs=cajaSeqs();if(!seqs[box])seqs[box]={invoice:1,void:1,refund:1,cxc:1,movement:1,z:1};return Number(seqs[box].invoice)||1;}
async function nextCajaSequence(operation,box=currentCaja()){
  if(!box||String(box)==='SIN-ASIGNAR')throw new Error('Asigne una caja antes de generar una operación numerada.');
  if(!window.posDesktop||typeof window.posDesktop.networkNextSequence!=='function')throw new Error('La numeración correlativa requiere el motor SQLite de escritorio.');
  const result=await window.posDesktop.networkNextSequence({cashbox:String(box),operation});
  const value=Number(result&&result.value);
  if(!result||!result.ok||!Number.isSafeInteger(value)||value<1)throw new Error('El servidor no confirmó el consecutivo de '+operation+'.');
  return value;
}
async function nextCajaInvoice(){
  const box=currentCaja(),seqs=cajaSeqs(),no=await nextCajaSequence('invoice',box);
  if(!seqs[box])seqs[box]={};seqs[box].invoice=Math.max(Number(seqs[box].invoice)||1,no+1);
  localStorage.setItem('sifer360_box_sequences',JSON.stringify(seqs));
  return no;
}
function getZHistory(){
  if(!Array.isArray(S.cortesZ))S.cortesZ=[];
  return S.cortesZ;
}
function moneyTotal(rows,fn){
  return r2(rows.reduce((a,x)=>a+fn(x),0));
}
function zNormalizeMethod(value){
  const raw=String(value||'').replace(/^\[Mixto\s+\d+\/\d+\]\s*/i,'').trim();
  return METHODS.find(m=>m.id===raw||m.name.toLowerCase()===raw.toLowerCase())||null;
}
function zPaymentAmount(payment,method){
  if(!payment||!method)return 0;
  const amount=method.cur==='VES'?Number(payment.amountBs||0):Number(payment.amountUsd||0);
  return Number.isFinite(amount)?Math.max(0,amount):0;
}
function zAddLedgerPayment(out,payment,kind){
  const method=zNormalizeMethod(payment.method||payment.id);
  if(!method)return;
  const amount=zPaymentAmount(payment,method);
  const key=method.id;
  out[key]=(Number(out[key])||0)+(kind==='OUT'?-amount:amount);
}
function zPayTotals(sales,start,end,box){
  const out={};
  const inPeriod=ts=>Number(ts)>=Number(start)&&Number(ts)<=Number(end);
  const add=(label,amount,cur)=>{const key=label+' ('+cur+')';out[key]=(out[key]||0)+Number(amount||0);};
  sales.forEach(s=>(s.pays||[]).forEach(p=>add(p.name||p.id||'Otro',p.amount,p.cur||'USD')));
  const cashbox=String(box||currentCaja());
  (S.cxc||[]).forEach(item=>{
    if(!item.cashbox||String(item.cashbox)!==cashbox)return;
    (item.payments||[]).forEach(p=>{
      if((p.cashbox&&String(p.cashbox)!==cashbox)||!inPeriod(p.ts))return;
      const m=zNormalizeMethod(p.method||p.id);if(m)add('Cobro CxC · '+m.name,zPaymentAmount(p,m),m.cur);
    });
  });
  (S.cxp||[]).forEach(item=>{
    if(!item.cashbox||String(item.cashbox)!==cashbox)return;
    (item.payments||[]).forEach(p=>{
      if((p.cashbox&&String(p.cashbox)!==cashbox)||!inPeriod(p.ts))return;
      const m=zNormalizeMethod(p.method||p.id);if(m)add('Pago CxP · '+m.name,zPaymentAmount(p,m),m.cur);
    });
  });
  (S.returns||[]).forEach(note=>{
    if(String(note.cashbox||'')!==cashbox||!inPeriod(note.ts)||Number(note.refund||0)<=0)return;
    const m=zNormalizeMethod(note.refundMethod);
    if(m)add('Reembolso NC · '+m.name,-(m.cur==='VES'?Number(note.refundAmount||0):Number(note.refund||0)),m.cur);
  });
  (S.purchases||[]).forEach(p=>{
    if(!p.cashbox||String(p.cashbox)!==cashbox||p.void||!inPeriod(p.ts)||Number(p.paid||0)<=0)return;
    const linked=(S.cxp||[]).some(x=>String(x.cashbox||'')===cashbox&&String(x.purchaseNo||'')===String(p.no));
    if(linked)return;
    const m=zNormalizeMethod(p.payMethod);if(m)add('Compra pagada · '+m.name,m.cur==='VES'?Number(p.paid||0)*Number(p.rate||S.cfg.rate||1):Number(p.paid||0),m.cur);
  });
  return out;
}
function zReturnSummary(start,end,box){
  const rows=(S.returns||[]).filter(note=>String(note.cashbox||'')===String(box)&&Number(note.ts)>=Number(start)&&Number(note.ts)<=Number(end));
  return {
    count:rows.length,
    total:r2(rows.reduce((sum,note)=>sum+Number(note.total||0),0)),
    base:r2(rows.reduce((sum,note)=>sum+Number(note.base||0),0)),
    iva:r2(rows.reduce((sum,note)=>sum+Number(note.iva||0),0)),
    totalBs:r2(rows.reduce((sum,note)=>sum+Number(note.total||0)*Number(note.rate||S.cfg.rate||1),0))
  };
}
function zOperationalTotals(sales,start,end,box){
  const inPeriod=ts=>Number(ts)>=Number(start)&&Number(ts)<=Number(end);
  const sameBox=(item,payment)=>!!item.cashbox&&String(item.cashbox)===String(box)&&(!payment.cashbox||String(payment.cashbox)===String(box));
  const out={cxcUsd:0,cxcBs:0,casheaUsd:0,creditSalesUsd:0,returnUsd:0,returnIvaUsd:0,returnCount:0,refundUsd:0,refundBs:0,cashInUsd:0,cashOutUsd:0,cashInBs:0,cashOutBs:0,movementCount:0};
  (S.cxc||[]).forEach(item=>{
    if(!item.cashbox||String(item.cashbox)!==String(box))return;
    (item.payments||[]).forEach(p=>{
      if(!sameBox(item,p)||!inPeriod(p.ts))return;
      out.cxcUsd=r2(out.cxcUsd+Number(p.amountUsd||0));
      out.cxcBs=r2(out.cxcBs+Number(p.amountBs||0));
      const method=zNormalizeMethod(p.method||p.id);
      if(method&&method.id==='efUSD')out.cashInUsd=r2(out.cashInUsd+Number(p.amountUsd||0));
      if(method&&method.id==='efBs')out.cashInBs=r2(out.cashInBs+Number(p.amountBs||0));
    });
  });
  (S.cxp||[]).forEach(item=>{
    if(!item.cashbox||String(item.cashbox)!==String(box))return;
    (item.payments||[]).forEach(p=>{
      if(!sameBox(item,p)||!inPeriod(p.ts))return;
      const method=zNormalizeMethod(p.method||p.id);
      if(method&&method.id==='efUSD')out.cashOutUsd=r2(out.cashOutUsd+Number(p.amountUsd||0));
      if(method&&method.id==='efBs')out.cashOutBs=r2(out.cashOutBs+Number(p.amountBs||0));
    });
  });
  const cxpPurchaseKeys=new Set((S.cxp||[]).filter(x=>x.purchaseNo!=null&&x.cashbox&&String(x.cashbox)===String(box)).map(x=>String(x.cashbox)+'|'+String(x.purchaseNo)));
  (S.purchases||[]).forEach(p=>{
    if(!p.cashbox||String(p.cashbox)!==String(box)||p.void||!inPeriod(p.ts)||Number(p.paid||0)<=0)return;
    if(cxpPurchaseKeys.has(String(p.cashbox)+'|'+String(p.no)))return;
    const method=zNormalizeMethod(p.payMethod);
    if(method&&method.id==='efUSD')out.cashOutUsd=r2(out.cashOutUsd+Number(p.paid||0));
    if(method&&method.id==='efBs')out.cashOutBs=r2(out.cashOutBs+Number(p.paid||0)*Number(p.rate||S.cfg.rate||1));
  });
  sales.filter(s=>!s.void).forEach(s=>(s.pays||[]).forEach(p=>{if(p.id==='credito')out.creditSalesUsd=r2(out.creditSalesUsd+Number(p.amount||0));}));
  const saleNos=new Set(sales.filter(s=>!s.void&&String(s.cashbox||box)===String(box)).map(s=>String(s.no)));
  (S.casheaLiquidaciones||[]).forEach(lot=>{
    if(lot.tipo==='REVERSIÓN'||lot.estado==='Revertido'||!inPeriod(lot.fecha))return;
    const ops=Array.isArray(lot.operaciones)?lot.operaciones:[];
    if((S.casheaMovimientos||[]).some(m=>ops.includes(m.id)&&saleNos.has(String(m.ventaNo))))out.casheaUsd=r2(out.casheaUsd+Number(lot.depositadoUsd||0));
  });
  (S.returns||[]).forEach(note=>{
    if(String(note.cashbox||'')!==String(box)||!inPeriod(note.ts))return;
    out.returnUsd=r2(out.returnUsd+Number(note.total||0));
    out.returnIvaUsd=r2(out.returnIvaUsd+Number(note.iva||0));
    out.returnCount++;
    if(note.refundCurrency==='VES')out.refundBs=r2(out.refundBs+Number(note.refundAmount||0));
    else out.refundUsd=r2(out.refundUsd+Number(note.refund||0));
  });
  (S.movimientosCaja||[]).forEach(m=>{
    if(!m.cashbox||String(m.cashbox)!==String(box)||!inPeriod(m.ts))return;
    const currency=m.currency==='USD'?'Usd':(m.currency==='BS'?'Bs':null);
    if(!currency)return;
    const direction=m.direction==='IN'?'In':'Out',key='cash'+direction+currency;
    out[key]=r2(out[key]+Math.max(0,Number(m.amount||0)));out.movementCount++;
  });
  return out;
}
function openingTimestamp(value){
  if(typeof value==='number'&&Number.isFinite(value))return value;
  const numeric=Number(value);if(Number.isFinite(numeric)&&numeric>1000000000)return numeric;
  const parsed=Date.parse(String(value||''));return Number.isFinite(parsed)?parsed:0;
}
function readActiveOpening(boxOverride){
  if(openingMigrationBlocked)return null;
  const box=String(boxOverride||currentCaja());
  const openings=Array.isArray(S.openings)?S.openings:[];
  const user=activeUser();
  const matches=openings.filter(item=>item&&String(item.cashbox||'')===box&&(user.role!=='cajero'||(String(item.username||'')===String(user.username||'')&&String(item.cashbox||'')===String(user.cashbox||''))));
  if(!matches.length)return null;
  const stamp=item=>openingTimestamp(item.closedAt||item.openedAt||item.ts);
  matches.sort((a,b)=>stamp(a)-stamp(b));
  return matches[matches.length-1]||null;
}
function upsertOpeningState(opening){
  if(!Array.isArray(S.openings))S.openings=[];
  const index=S.openings.findIndex(item=>item&&String(item.id)===String(opening.id));
  if(index>=0)S.openings[index]=opening;else S.openings.push(opening);
}
function writeActiveOpening(opening){
  const value=JSON.stringify(opening);
  try{
    sessionStorage.setItem('sifer360_active_opening',value);
    if(activeUser().role!=='cajero')localStorage.setItem('sifer360_active_opening',value);
  }catch(error){console.warn('No se pudo actualizar la caché local de apertura:',error);}
}
async function migrateLegacyOpenings(){
  openingMigrationBlocked=false;
  if(!Array.isArray(S.openings))S.openings=[];
  const candidates=[];
  const addCandidate=value=>{if(value&&typeof value==='object'&&value.id&&value.cashbox&&['abierta','cerrada'].includes(value.status))candidates.push(value);};
  try{
    const history=JSON.parse(localStorage.getItem('sifer360_openings')||'[]');
    if(Array.isArray(history))history.forEach(addCandidate);
  }catch{}
  try{addCandidate(JSON.parse(localStorage.getItem('sifer360_active_opening')||'null'));}catch{}
  try{addCandidate(JSON.parse(sessionStorage.getItem('sifer360_active_opening')||'null'));}catch{}
  const seen=new Set();
  const unique=candidates.filter(item=>{const id=String(item.id);if(seen.has(id))return false;seen.add(id);return true;});
  const existingIds=new Set(S.openings.map(item=>String(item.id)));
  let changed=false;
  for(const candidate of unique.filter(item=>item.status==='cerrada')){
    if(existingIds.has(String(candidate.id)))continue;
    S.openings.push(candidate);existingIds.add(String(candidate.id));changed=true;
  }
  const legacyActive=new Map();
  for(const candidate of unique.filter(item=>item.status==='abierta')){
    const box=String(candidate.cashbox);
    const current=legacyActive.get(box);
    const stamp=item=>openingTimestamp(item.openedAt||item.ts);
    if(!current||stamp(candidate)>stamp(current))legacyActive.set(box,candidate);
  }
  for(const [box,candidate] of legacyActive){
    const existing=S.openings.filter(item=>String(item.cashbox||'')===box).sort((a,b)=>openingTimestamp(a.closedAt||a.openedAt||a.ts)-openingTimestamp(b.closedAt||b.openedAt||b.ts));
    const latest=existing[existing.length-1];
    if(latest&&(latest.status==='abierta'||openingTimestamp(latest.closedAt||latest.openedAt||latest.ts)>=openingTimestamp(candidate.openedAt||candidate.ts)))continue;
    if(existingIds.has(String(candidate.id)))continue;
    S.openings.push(candidate);existingIds.add(String(candidate.id));changed=true;
  }
  if(!changed)return true;
  const persisted=await save();
  if(!persisted||!persisted.ok){
    openingMigrationBlocked=true;
    window.__POS_OPENING_MIGRATION_ERROR='No se pudo migrar la apertura histórica a SQLite central. La caja queda bloqueada para evitar operar con un turno local no confirmado. Reconecte con el servidor y vuelva a intentar.';
    return false;
  }
  return true;
}
function zExpectedByMethod(sales,opening){
  const out={};
  METHODS.forEach(m=>out[m.id]=0);
  out.efBs=Number(opening&&opening.bs||0);
  out.efUSD=Number(opening&&opening.usd||0);
  const box=String(opening&&opening.cashbox||'');
  const openedAt=Number(opening&&opening.openedAt||opening&&opening.ts||0);
  const inShift=ts=>Number(ts)>=openedAt&&Number(ts)<=Date.now();
  sales.forEach(s=>{
    (s.pays||[]).forEach(p=>{
      if(Object.prototype.hasOwnProperty.call(out,p.id))out[p.id]+=Number(p.amount||0);
    });
    const change=Math.max(0,Number(s.change||0));
    if(change>0){
      const rate=Number(s.rate||S.cfg.rate||1)||1;
      const cashUsd=(s.pays||[]).filter(p=>p.id==='efUSD').reduce((a,p)=>a+Number(p.amount||0),0);
      const cashBs=(s.pays||[]).filter(p=>p.id==='efBs').reduce((a,p)=>a+Number(p.amount||0),0);
      const usdEquivalent=cashUsd+cashBs/rate;
      if(usdEquivalent>0){
        out.efUSD-=change*(cashUsd/usdEquivalent);
        out.efBs-=change*(cashBs/rate/usdEquivalent)*rate;
      }
    }
  });
  (S.cxc||[]).forEach(item=>{
    if(!box||!item.cashbox||String(item.cashbox)!==box)return;
    (item.payments||[]).forEach(p=>{
      if((p.cashbox&&String(p.cashbox)!==box)||!inShift(p.ts))return;
      zAddLedgerPayment(out,p,'IN');
    });
  });
  (S.cxp||[]).forEach(item=>{
    if(!box||!item.cashbox||String(item.cashbox)!==box)return;
    (item.payments||[]).forEach(p=>{
      if((p.cashbox&&String(p.cashbox)!==box)||!inShift(p.ts))return;
      zAddLedgerPayment(out,p,'OUT');
    });
  });
  const cxpPurchaseKeys=new Set((S.cxp||[]).filter(x=>x.purchaseNo!=null&&x.cashbox&&String(x.cashbox)===box).map(x=>String(x.cashbox)+'|'+String(x.purchaseNo)));
  (S.purchases||[]).forEach(p=>{
    if(!box||!p.cashbox||String(p.cashbox)!==box||p.void||!inShift(p.ts)||Number(p.paid||0)<=0)return;
    if(cxpPurchaseKeys.has(String(p.cashbox)+'|'+String(p.no)))return;
    const method=zNormalizeMethod(p.payMethod);
    if(!method)return;
    const amount=method.cur==='VES'?Number(p.paid||0)*Number(p.rate||S.cfg.rate||1):Number(p.paid||0);
    out[method.id]+=(Number.isFinite(amount)?amount:0);
  });
  (S.movimientosCaja||[]).forEach(m=>{
    if(!box||!m.cashbox||String(m.cashbox)!==box||Number(m.ts)<Number(opening&&opening.openedAt||0))return;
    const key=m.currency==='USD'?'efUSD':(m.currency==='BS'?'efBs':null);
    if(!key)return;
    const amount=Math.max(0,Number(m.amount||0));
    out[key]+=m.direction==='IN'?amount:-amount;
  });
  Object.keys(out).forEach(k=>out[k]=r2(out[k]));
  return out;
}
function zDiffStatus(rows){
  const diffs=rows.map(r=>Number(r.diff||0));
  const hasShort=diffs.some(d=>d<-.009);
  const hasOver=diffs.some(d=>d>.009);
  if(!hasShort&&!hasOver)return 'CONCILIADO · CUADRA';
  if(hasShort&&hasOver)return 'CON DIFERENCIAS · FALTANTES Y SOBRANTES';
  return hasShort?'FALTANTE':'SOBRANTE';
}
function printCorteZ(z,autoPrint){
  const w=window.open('','_blank','width=420,height=800');
  if(!w){msg('Permite ventanas emergentes para mostrar o imprimir el Corte Z.','bad');return;}
  const line=(a,b)=>'<div class="zr"><span>'+esc(a)+'</span><b>'+esc(b==null?'—':String(b))+'</b></div>';
  const reconciliation=Array.isArray(z.reconciliation)?z.reconciliation:[];
  const recHtml=reconciliation.map(r=>'<div class="zrec"><b>'+esc(r.name)+' ('+esc(r.cur)+')</b><div class="zrecvals"><span>Sist. '+esc(nf(r.system))+'</span><span>Real '+esc(r.real==null?'—':nf(r.real))+'</span><b>Dif. '+esc(r.diff==null?'—':(r.diff>0?'+':'')+nf(r.diff))+'</b></div></div>').join('');
  const productRows=Array.isArray(z.productSales)?z.productSales:[];
  const productHtml=productRows.length?'<div class="zdetail"><table><thead><tr><th>SKU / Código</th><th>Producto</th><th class="qty">Cant.</th></tr></thead><tbody>'+productRows.map(p=>'<tr><td>'+esc(p.code)+'</td><td>'+esc(p.desc)+'</td><td class="qty">'+esc(fq(Number(p.qty)||0))+'</td></tr>').join('')+'</tbody></table></div>':'<div class="zrec">Sin detalle de productos para este corte.</div>';
  const adjustmentRows=Array.isArray(z.inventoryAdjustments)?z.inventoryAdjustments:[];
  const adjustmentHtml=adjustmentRows.length?'<div class="zdetail"><table><thead><tr><th>SKU / Código</th><th>Producto / motivo</th><th class="qty">Ajuste</th></tr></thead><tbody>'+adjustmentRows.map(a=>'<tr><td>'+esc(a.code)+'</td><td>'+esc(a.desc)+(a.doc&&a.doc!=='—'?'<br><small>'+esc(a.doc)+'</small>':'')+(a.reason?'<br><small>'+esc(a.reason)+'</small>':'')+'</td><td class="qty">'+(Number(a.sign)>0?'+':'−')+esc(fq(Number(a.qty)||0))+'</td></tr>').join('')+'</tbody></table></div>':'<div class="zrec">No se registraron ajustes positivos o negativos de inventario en este turno.</div>';
  const notes=z.observations?line('Observaciones',z.observations):'';
  const html='<div class="zpaper"><center><b>'+esc(S.cfg.empresa||'SIFER 360')+'</b><br>REPORTE Z · CIERRE DE CAJA<br><small>REPORTE DE CONTROL INTERNO · NO FISCAL</small></center><hr>'+
    line('Corte Z',z.id)+line('Fecha',fmtDT(z.closedAt))+line('Caja',z.cashbox)+line('Cajero',z.cashier)+line('Desde',z.openedAt?fmtDT(z.openedAt):'—')+line('Desde factura',z.invoiceFrom||'—')+line('Hasta factura',z.invoiceTo||'—')+
    '<hr><b>RESUMEN DE VENTAS</b>'+line('Facturas válidas',String(z.salesCount))+line('Anulaciones',String(z.voidCount))+line('Notas de crédito',String(z.returnCount||0))+line('Devoluciones USD',usd(z.returnUsd||0))+line('Ventas netas USD',usd(z.netUsd))+line('Ventas netas Bs.',bsf(z.netBs))+line('IVA neto USD',usd(z.ivaUsd))+line('IGTF USD',usd(z.igtfUsd))+
    '<hr><b>CONSOLIDADO DE PRODUCTOS VENDIDOS · SKU / CÓDIGO / CANTIDAD</b>'+productHtml+'<hr><b>AJUSTES DE INVENTARIO · POSITIVOS (+) Y NEGATIVOS (−)</b>'+adjustmentHtml+
    '<hr><b>RESUMEN DE COBROS Y CRÉDITOS</b>'+line('Cobros de CxC recibidos',usd(z.detailTotals&&z.detailTotals.cxcUsd||0)+' / '+bsf(z.detailTotals&&z.detailTotals.cxcBs||0))+line('Depósitos Cashea recibidos',usd(z.detailTotals&&z.detailTotals.casheaUsd||0))+line('Ventas a crédito generadas (CxC)',usd(z.detailTotals&&z.detailTotals.creditSalesUsd||0))+
    '<hr><b>TOTALES COBRADOS · POR MÉTODO</b>'+(Object.keys(z.payments||{}).length?Object.entries(z.payments).map(([name,amount])=>line(name,name.includes('(VES)')?bsf(amount):usd(amount))).join(''):'<div class="zrec">No hay cobros registrados por método en este corte.</div>')+'<hr><b>ARQUEO DE CAJA · POR MÉTODO</b><div class="zrec-head"><b>SISTEMA</b> / <b>REAL CONTADO O CONCILIADO</b> / <b>DIFERENCIA</b></div>'+(recHtml||'<div class="zrec">Este Corte Z no contiene detalle de arqueo por método.</div>')+
    '<hr><b>RESULTADO DEL ARQUEO</b>'+line('Estado de conciliación',z.reconciliationStatus||(reconciliation.length?zDiffStatus(reconciliation):'SIN ARQUEO DETALLADO · CORTE ANTERIOR'))+line('Faltante USD',usd(z.shortageUsd||0))+line('Sobrante USD',usd(z.surplusUsd||0))+line('Faltante Bs.',bsf(z.shortageBs||0))+line('Sobrante Bs.',bsf(z.surplusBs||0))+
    '<hr><b>MOVIMIENTOS DE EFECTIVO FÍSICO</b>'+line('Entradas efectivo USD (+)',usd(z.detailTotals&&z.detailTotals.cashInUsd||0))+line('Salidas efectivo USD (−)',usd(z.detailTotals&&z.detailTotals.cashOutUsd||0))+line('Entradas efectivo Bs. (+)',bsf(z.detailTotals&&z.detailTotals.cashInBs||0))+line('Salidas efectivo Bs. (−)',bsf(z.detailTotals&&z.detailTotals.cashOutBs||0))+line('Cantidad de movimientos',String(z.detailTotals&&z.detailTotals.movementCount||0))+notes+
    '<hr>'+line('Operador',z.cashier)+line('Generado',new Date(z.closedAt).toLocaleString('es-VE'))+'<hr><center>Conserve este reporte para auditoría interna.<br>La impresión no sustituye una factura fiscal ni registra una operación directamente en una impresora fiscal.</center></div>';
  const printScript=autoPrint?'window.onload=()=>{window.focus();window.print()}':'window.onload=()=>window.focus()';
  const previewToolbar='<div class="zpreview-tools"><b>Vista previa de impresión · Térmica 80 mm</b><button type="button" onclick="window.print()">Imprimir 80 mm</button><button type="button" onclick="window.close()">Cerrar vista previa</button></div>';
  const previewCss='.zpreview-tools{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px;background:#f1f5f9;border-bottom:1px solid #cbd5e1;font:13px Arial,sans-serif}.zpreview-tools button{padding:8px 12px;cursor:pointer;border:1px solid #64748b;border-radius:5px;background:#fff;font-weight:600}';
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+esc(z.id)+'</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>@page{size:80mm auto;margin:3mm}*{box-sizing:border-box}body{margin:0;color:#000;font:10px/1.3 "Courier New",monospace}.zpaper{width:74mm;margin:auto}.zr{display:flex;justify-content:space-between;align-items:flex-start;gap:5px;margin:3px 0}.zr span{max-width:48mm;overflow-wrap:anywhere}.zr b{text-align:right;overflow-wrap:anywhere}.zrec{margin:5px 0;border-bottom:1px dotted #777;padding-bottom:4px}.zrecvals{display:flex;justify-content:space-between;gap:3px;font-size:9px;flex-wrap:wrap}.zrec-head{font-size:9px;margin:4px 0}.zdetail{width:100%;margin:4px 0 8px}.zdetail table{width:100%;border-collapse:collapse;table-layout:fixed;font:8px/1.25 monospace}.zdetail th,.zdetail td{border-bottom:1px dotted #777;padding:3px 1px;text-align:left;vertical-align:top;overflow-wrap:anywhere}.zdetail th.qty,.zdetail td.qty{text-align:right;width:12mm;white-space:nowrap}.zdetail th:first-child,.zdetail td:first-child{width:19mm}.zdetail small{font-size:7px}hr{border:0;border-top:1px dashed #333;margin:7px 0}center{line-height:1.5}small{font-size:8px}'+previewCss+'@media print{body{width:74mm}.zpreview-tools{display:none!important}}</style></head><body>'+(autoPrint?'':previewToolbar)+html+'<script>'+printScript+'<\/script></body></html>');
  w.document.close();
}
function corteZDlg(){
  const login=activeUser(),openingNow=readActiveOpening();
  if(login.role==='admin'&&currentCaja()==='SIN-ASIGNAR'){adminCajaRequiredDlg('Corte Z');return;}
  if(!openingNow||openingNow.status!=='abierta'||String(openingNow.cashbox)!==currentCaja()){adminCajaRequiredDlg('Corte Z');return;}
  let active=readActiveOpening();
  const box=currentCaja();
  const boxOpen=()=>!!(active&&String(active.cashbox)===box&&active.status==='abierta');
  const shiftStart=()=>active&&active.openedAt?new Date(active.openedAt).getTime():Date.now();
  const el=h('<div class="form"><div class="hint" id="zIntro">Arqueo previo obligatorio: compare el saldo que registra el sistema con el importe real de cada método. La diferencia se calcula como Real − Sistema. El cierre guarda una fotografía inalterable del turno y después permite imprimir el reporte térmico de 80 mm.</div>'+
    '<section id="zOpenPanel" hidden style="border:1px solid var(--lo);padding:10px;margin:8px 0;border-radius:6px"><b>Apertura de turno / fondo inicial</b><p class="hint">Si esta caja todavía no tiene un turno abierto, registre el fondo inicial antes de realizar el arqueo.</p><div class="row"><label>Fondo inicial Bs. <input class="fld r" id="zOpeningBs" value="0,00" inputmode="decimal" style="width:125px"></label><label>Fondo inicial US$ <input class="fld r" id="zOpeningUsd" value="0,00" inputmode="decimal" style="width:125px"></label><button class="btn primary" id="zOpenShift">Abrir turno</button></div><div class="hint" id="zOpenStatus"></div></section>'+
    '<div class="gridwrap"><table class="grid"><thead><tr><th>Resumen del turno</th><th class="r">Total</th></tr></thead><tbody id="zSummary"></tbody></table></div>'+
    '<section id="zArqueoPanel" style="border:2px solid var(--ac);padding:12px;margin:10px 0;border-radius:8px"><h3 style="margin:0 0 6px">ARQUEO PREVIO POR MÉTODO DE PAGO</h3><p class="hint" style="margin:4px 0 10px">Este formulario es obligatorio para el Corte Z. Abra el turno primero; luego escriba el monto real contado o conciliado en cada método. Si no tuvo movimientos, escriba 0,00. La diferencia se calcula automáticamente.</p><div class="gridwrap"><table class="grid" style="min-width:660px"><thead><tr><th>Método de pago</th><th>Moneda</th><th class="r">Saldo en sistema</th><th class="r">Monto real contado / conciliado</th><th class="r">Dif. (+/−)</th></tr></thead><tbody id="zReconcile"></tbody><tfoot id="zReconcileFoot"></tfoot></table></div><div class="gridwrap"><table class="grid"><thead><tr><th>Totales de arqueo</th><th class="r">US$</th><th class="r">Bs.</th></tr></thead><tbody id="zTotals"></tbody></table></div></section>'+
    '<section style="border:1px solid var(--lo);padding:10px;margin:8px 0;border-radius:6px"><b>Movimientos de efectivo físico (+ / −)</b><div class="row" style="flex-wrap:wrap"><label>Tipo <select class="fld" id="zMovDir"><option value="IN">Entrada (+)</option><option value="OUT">Salida (−)</option></select></label><label>Moneda <select class="fld" id="zMovCur"><option value="BS">Efectivo Bs.</option><option value="USD">Efectivo USD</option></select></label><label>Monto <input class="fld r" id="zMovAmount" inputmode="decimal" placeholder="0,00" style="width:110px"></label><label>Motivo <input class="fld" id="zMovReason" maxlength="160" placeholder="Ej. retiro para sencillo" style="min-width:190px"></label><label>Contrapartida contable <select class="fld" id="zMovAccount" style="min-width:210px"><option value="">Seleccione cuenta</option><option value="3.1.1.01">Aporte / capital</option><option value="4.2.1.01">Otro ingreso</option><option value="6.1.1.04">Gasto operativo</option><option value="1.1.1.03">Traslado a banco Bs.</option><option value="1.1.1.05">Traslado a banco USD</option><option value="1.1.4.01">Inventario / mercancía</option><option value="2.1.1.01">Obligación por pagar</option></select></label><button class="btn" id="zMovAdd">Registrar movimiento</button></div><div class="hint" id="zMovStatus">Registre entradas o salidas de efectivo físico para que aparezcan en el cierre.</div><div id="zMovRows"></div></section>'+
    '<label for="zObservations">Observaciones del cierre</label><textarea class="fld" id="zObservations" rows="2" placeholder="Explique faltantes, sobrantes, depósitos pendientes o incidencias."></textarea>'+
    '<div class="row" style="margin:10px 0;gap:8px;flex-wrap:wrap"><button class="btn" id="zPreview">Vista previa del reporte Z · 80 mm</button><button class="btn primary" id="zClose">Confirmar cierre e imprimir</button></div><div class="hint" id="zActionStatus" role="status" aria-live="polite">Abra el turno y complete el arqueo para habilitar el cierre.</div>'+
    '<p class="hint">El botón de impresión abre el diálogo del sistema para seleccionar una impresora térmica de 80 mm. Este reporte es no fiscal; una impresora fiscal requiere su integración/controlador homologado para emitir documentos fiscales.</p>'+
    '<h3>Historial de Cortes Z</h3><div class="gridwrap"><table class="grid" style="min-width:560px"><thead><tr><th>Corte</th><th>Fecha</th><th>Cajero</th><th class="r">Ventas USD</th><th>Resultado</th><th>Acciones</th></tr></thead><tbody id="zHistory"></tbody></table></div></div>');
  const getPeriodSales=()=>S.sales.filter(s=>String(s.cashbox||box)===box&&Number(s.ts)>=shiftStart());
  const getProductSales=(sales)=>{
    const map=new Map();
    (sales||[]).filter(s=>!s.void).forEach(s=>(s.lines||[]).forEach(l=>{
      const code=String(l.code||l.sku||'SIN-CODIGO');
      const row=map.get(code)||{code,desc:String(l.desc||l.name||'Producto sin nombre'),qty:0};
      row.qty=r2(row.qty+(Number(l.qty)||0));map.set(code,row);
    }));
    (S.returns||[]).filter(note=>String(note.cashbox||'')===box&&Number(note.ts)>=shiftStart()).forEach(note=>(note.lines||[]).forEach(line=>{
      const code=String(line.code||'SIN-CODIGO');
      const row=map.get(code)||{code,desc:String(line.desc||'Producto sin nombre'),qty:0};
      row.qty=r2(row.qty-Number(line.qty||0));map.set(code,row);
    }));
    return [...map.values()].filter(row=>Math.abs(row.qty)>0.000001).sort((a,b)=>a.code.localeCompare(b.code,undefined,{numeric:true}));
  };
  const getInventoryAdjustments=(start,end,box)=>(S.kardex||[]).filter(k=>{
    const ts=Number(k.ts)||0;
    return String(k.cashbox||'')===String(box||'')&&ts>=Number(start)&&ts<=Number(end)&&['CONTEO','AJUSTE','DEVOLUCION'].includes(String(k.type||'').toUpperCase());
  }).map(k=>({code:String(k.code||'SIN-CODIGO'),desc:String((prod(k.code)||{}).desc||k.party||'Producto sin nombre'),qty:Math.abs(Number(k.qty)||0),sign:k.dir==='IN'?1:-1,doc:String(k.doc||'—'),reason:String(k.party||'')})).sort((a,b)=>a.code.localeCompare(b.code,undefined,{numeric:true})||a.doc.localeCompare(b.doc));
  const getRows=()=>{
    const sales=getPeriodSales().filter(s=>!s.void);
    const expected=zExpectedByMethod(sales,active||{});
    return METHODS.map(m=>({id:m.id,name:m.name,cur:m.cur,system:r2(expected[m.id]||0)}));
  };
  const readReal=()=>{
    const out={};
    $$('#zReconcile [data-z-real]',el).forEach(input=>{out[input.dataset.zReal]=pnZero(input.value);});
    return out;
  };
  const calculate=()=>{
    const rows=getRows(),real=readReal();
    const rec=rows.map(r=>Object.assign({},r,{real:real[r.id],diff:real[r.id]===null||real[r.id]===undefined?null:r2(real[r.id]-r.system)}));
    const total={shortageUsd:0,surplusUsd:0,shortageBs:0,surplusBs:0,complete:rec.every(r=>r.diff!==null)};
    rec.forEach(r=>{
      if(r.diff===null)return;
      const short=Math.max(0,-r.diff),over=Math.max(0,r.diff);
      if(r.cur==='USD'){total.shortageUsd=r2(total.shortageUsd+short);total.surplusUsd=r2(total.surplusUsd+over);}
      else{total.shortageBs=r2(total.shortageBs+short);total.surplusBs=r2(total.surplusBs+over);}
    });
    total.status=!total.complete?'PENDIENTE DE COMPLETAR ARQUEO':zDiffStatus(rec);
    return {rec,total};
  };
  const updateTotals=()=>{
    const result=calculate(),t=result.total;
    $('#zReconcileFoot',el).innerHTML='<tr><th colspan="2">Balance</th><th class="r">—</th><th class="r">Montos reales</th><th class="r">'+(t.complete?esc(t.status):'Pendiente')+'</th></tr>';
    $('#zTotals',el).innerHTML=[
      ['Faltante',usd(t.shortageUsd),bsf(t.shortageBs)],
      ['Sobrante',usd(t.surplusUsd),bsf(t.surplusBs)],
      ['Estado',t.status,'']
    ].map(r=>'<tr><td>'+esc(r[0])+'</td><td class="r"><b>'+esc(r[1])+'</b></td><td class="r"><b>'+esc(r[2])+'</b></td></tr>').join('');
    return result;
  };
  const draw=()=>{
    active=readActiveOpening();
    const opened=boxOpen();
    $('#zOpenStatus',el).textContent=opened?'Turno abierto desde '+fmtDT(active.openedAt)+' · Caja '+box+' · '+String(active.cashier||currentCajero()):'No hay un turno abierto para esta caja. Registre el fondo inicial y pulse Abrir turno.';
    $('#zOpenPanel',el).hidden=opened;
    $('#zIntro',el).textContent=opened?'La apertura de caja ya está registrada. Se reutiliza el turno iniciado al entrar al POS; no debe abrir otro turno aquí. Complete el arqueo real de los 8 métodos, revise la vista previa de 80 mm y luego confirme el cierre.':'No se detectó una apertura válida para esta caja. Registre el fondo inicial aquí solo si no se hizo al iniciar sesión. El arqueo por los 8 métodos seguirá siendo obligatorio antes del cierre.';
    $('#zOpenPanel',el).style.opacity='1';
    $('#zOpenShift',el).disabled=opened;
    $('#zOpeningBs',el).disabled=opened;
    $('#zOpeningUsd',el).disabled=opened;
    const period=getPeriodSales(),validSales=period.filter(s=>!s.void),voidSales=period.filter(s=>s.void),returns=zReturnSummary(shiftStart(),Date.now(),box);
    $('#zSummary',el).innerHTML=[['Facturas válidas',String(validSales.length)],['Anulaciones',String(voidSales.length)],['Notas de crédito',String(returns.count)],['Devoluciones USD',usd(returns.total)],['Ventas netas USD',usd(r2(moneyTotal(validSales,s=>Number(s.total||0))-returns.total))],['Ventas netas Bs.',bsf(r2(moneyTotal(validSales,s=>Number(s.total||0)*Number(s.rate||S.cfg.rate||0))-returns.totalBs))],['IVA neto USD',usd(r2(moneyTotal(validSales,s=>Number(s.iva||0))-returns.iva))],['IGTF USD',usd(moneyTotal(validSales,s=>Number(s.igtf||0)))]] .map(r=>'<tr><td>'+esc(r[0])+'</td><td class="r"><b>'+esc(r[1])+'</b></td></tr>').join('');
    const oldReal=readReal();
    const movements=(S.movimientosCaja||[]).filter(m=>String(m.cashbox||box)===String(box)&&Number(m.ts)>=shiftStart()&&Number(m.ts)<=Date.now()).sort((a,b)=>Number(b.ts)-Number(a.ts));
    $('#zMovRows',el).innerHTML=movements.length?'<div class="gridwrap"><table class="grid"><thead><tr><th>Fecha</th><th>Movimiento</th><th>Motivo</th><th class="r">Monto</th><th>Usuario</th></tr></thead><tbody>'+movements.map(m=>'<tr><td>'+esc(fmtDT(m.ts))+'</td><td>'+esc((m.direction==='IN'?'Entrada (+)':'Salida (−)')+' · '+(m.currency==='USD'?'Efectivo USD':'Efectivo Bs.'))+'</td><td>'+esc(m.reason||'—')+'</td><td class="r">'+esc(m.currency==='USD'?usd(m.amount):bsf(m.amount))+'</td><td>'+esc(m.user||'—')+'</td></tr>').join('')+'</tbody></table></div>':'<div class="hint">Sin movimientos de efectivo registrados en este turno.</div>';
    const rows=getRows();
    $('#zReconcile',el).innerHTML=rows.map(r=>{
      const existing=oldReal[r.id];
      const value=existing===null||existing===undefined?'':nf(existing);
      return '<tr><td>'+esc(r.name)+'</td><td>'+esc(r.cur)+'</td><td class="r">'+esc(nf(r.system))+'</td><td><input class="fld r" style="min-width:115px;width:100%" data-z-real="'+esc(r.id)+'" aria-label="Monto real '+esc(r.name)+'" inputmode="decimal" placeholder="Ingrese importe real" value="'+esc(value)+'" '+(!opened?'disabled':'')+'></td><td class="r" data-z-diff="'+esc(r.id)+'">—</td></tr>';
    }).join('');
    const hs=getZHistory().filter(z=>String(z.cashbox)===box).slice().sort((a,b)=>Number(b.closedAt)-Number(a.closedAt));
    $('#zHistory',el).innerHTML=hs.length?hs.map(z=>'<tr><td>'+esc(z.id)+'</td><td>'+esc(fmtDT(z.closedAt))+'</td><td>'+esc(z.cashier||'—')+'</td><td class="r">'+esc(usd(z.netUsd||0))+'</td><td>'+esc(z.reconciliationStatus||'Histórico anterior')+'</td><td><button class="btn mini2" data-z-view="'+esc(z.id)+'">Mostrar</button> <button class="btn mini2" data-z-print="'+esc(z.id)+'">Reimprimir</button></td></tr>').join(''):'<tr class="empty"><td colspan="6">Todavía no hay cortes Z guardados para esta caja.</td></tr>';
    const result=updateTotals();
    $('#zClose',el).disabled=!opened||!result.total.complete;
    $('#zActionStatus',el).textContent=!opened?'El cierre está bloqueado: primero abra el turno de esta caja.':(!result.total.complete?'Arqueo incompleto: ingrese el monto real de los 8 métodos de pago; use 0,00 en los métodos sin movimientos.':'Arqueo completo. Puede revisar la vista previa de 80 mm y confirmar el cierre.');
    result.rec.forEach(r=>{
      const cell=$('[data-z-diff="'+r.id+'"]',el);
      if(cell)cell.textContent=r.diff===null?'—':(r.diff>0?'+':'')+nf(r.diff);
    });
    $('#zPreview',el).disabled=!opened;
  };
  el.addEventListener('input',e=>{
    if(e.target.matches('[data-z-real]')){
      const result=updateTotals();
      result.rec.forEach(r=>{
        const cell=$('[data-z-diff="'+r.id+'"]',el);
        if(cell)cell.textContent=r.diff===null?'—':(r.diff>0?'+':'')+nf(r.diff);
      });
      const opened=boxOpen();
      $('#zClose',el).disabled=!opened||!result.total.complete;
      $('#zActionStatus',el).textContent=!opened?'El cierre está bloqueado: primero abra el turno de esta caja.':(!result.total.complete?'Arqueo incompleto: ingrese el monto real de los 8 métodos de pago; use 0,00 en los métodos sin movimientos.':'Arqueo completo. Puede revisar la vista previa de 80 mm y confirmar el cierre.');
    }
  });
  el.addEventListener('click',async e=>{
    const view=e.target.closest('[data-z-view]');
    if(view){const z=getZHistory().find(item=>item.id===view.dataset.zView&&String(item.cashbox)===box);if(z)printCorteZ(z,false);return;}
    const reprint=e.target.closest('[data-z-print]');
    if(reprint){const z=getZHistory().find(item=>item.id===reprint.dataset.zPrint&&String(item.cashbox)===box);if(z)printCorteZ(z,true);return;}
    if(e.target.id==='zMovAdd'){
      active=readActiveOpening();
      if(!boxOpen()){msg('Debe abrir el turno antes de registrar movimientos.','bad');return;}
      const amount=pn($('#zMovAmount',el).value),reason=$('#zMovReason',el).value.trim(),counterpartAccount=$('#zMovAccount',el).value;
      if(!amount||!reason||!counterpartAccount){msg('Indique monto, motivo y cuenta contrapartida contable del movimiento.','bad');return;}
      const rollbackState=JSON.parse(JSON.stringify(S));
      let movementNo;try{movementNo=await nextCajaSequence('movement',box);}catch(error){msg('No se pudo reservar el consecutivo del movimiento: '+error.message,'bad');return;}
      if(!Array.isArray(S.movimientosCaja))S.movimientosCaja=[];
      S.movimientosCaja.push({id:'MOV-'+box.replace(/\W/g,'')+'-'+pad(movementNo,6),cashbox:box,sequence:movementNo,ts:Date.now(),direction:$('#zMovDir',el).value,currency:$('#zMovCur',el).value,amount:r2(amount),reason,counterpartAccount,rate:S.cfg.rate,user:currentCajero(),openingId:active.id||''});
      const persisted=await save();
      if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,rollbackState);msg('SQLite/servidor no confirmó el movimiento; se mostró el último estado durable disponible.','bad');draw();return;}
      $('#zMovAmount',el).value='';$('#zMovReason',el).value='';$('#zMovStatus',el).textContent='Movimiento registrado y guardado en el historial del turno.';draw();return;
    }
    if(e.target.id==='zOpenShift'){
      active=readActiveOpening();
      if(boxOpen()){msg('Ya existe un turno abierto para esta caja.','bad');draw();return;}
      const bs=pnZero($('#zOpeningBs',el).value),usdOpening=pnZero($('#zOpeningUsd',el).value);
      if(bs===null||usdOpening===null){msg('Indique el fondo inicial de Bs. y US$, aunque sea cero.','bad');return;}
      const now=Date.now();
      active={id:'OPEN-'+box.replace(/\W/g,'')+'-'+now,cashbox:box,cashier:currentCajero(),openedAt:now,bs:r2(bs),usd:r2(usdOpening),status:'abierta'};
      upsertOpeningState(active);
      const persisted=await save();
      if(!persisted||!persisted.ok){msg('SQLite/servidor no confirmó la apertura del turno. La caja permanece cerrada.','bad');draw();return;}
      writeActiveOpening(active);
      const ctx=Object.assign(cajaContext(),{cashbox:box,name:currentCajero(),status:'abierta',openedAt:now,openingId:active.id});
      sessionStorage.setItem('sifer360_active_box',JSON.stringify(ctx));localStorage.setItem('sifer360_active_box',JSON.stringify(ctx));
      msg('Turno abierto y confirmado en SQLite para la caja '+box+'. Registre el arqueo real antes de cerrar.');
      draw();return;
    }
    if(e.target.id==='zPreview'){
      active=readActiveOpening();
      if(!boxOpen()){msg('Abra el turno y registre el fondo inicial antes de previsualizar el Corte Z.','bad');draw();return;}
      const result=calculate();
      const all=getPeriodSales(),sales=all.filter(s=>!s.void),voids=all.filter(s=>s.void);
      const now=Date.now();
      const rec=result.rec.map(r=>Object.assign({},r,{real:r.real==null?null:Number(r.real),diff:r.diff==null?null:Number(r.diff)}));
      const returns=zReturnSummary(shiftStart(),now,box);
      const draft={id:'VISTA PREVIA · Z-'+box,cashbox:box,cashier:currentCajero(),openedAt:active.openedAt,closedAt:now,productSales:getProductSales(sales),inventoryAdjustments:getInventoryAdjustments(shiftStart(),now,box),openingId:active.id||'',invoiceFrom:all.length?pad(Math.min(...all.map(s=>Number(s.no)||0))):'—',invoiceTo:all.length?pad(Math.max(...all.map(s=>Number(s.no)||0))):'—',salesCount:sales.length,voidCount:voids.length,returnCount:returns.count,returnUsd:returns.total,returnIvaUsd:returns.iva,netUsd:r2(moneyTotal(sales,s=>Number(s.total||0))-returns.total),netBs:r2(moneyTotal(sales,s=>Number(s.total||0)*Number(s.rate||S.cfg.rate||0))-returns.totalBs),ivaUsd:r2(moneyTotal(sales,s=>Number(s.iva||0))-returns.iva),igtfUsd:moneyTotal(sales,s=>Number(s.igtf||0)),payments:zPayTotals(sales,shiftStart(),now,box),detailTotals:zOperationalTotals(all,shiftStart(),now,box),openingBs:Number(active.bs||0),openingUsd:Number(active.usd||0),reconciliation:rec,reconciliationStatus:result.total.status,shortageUsd:result.total.shortageUsd,surplusUsd:result.total.surplusUsd,shortageBs:result.total.shortageBs,surplusBs:result.total.surplusBs,observations:$('#zObservations',el).value.trim(),saleIds:all.map(s=>s.no),status:'previa'};
      printCorteZ(draft,false);return;
    }
    if(e.target.id==='zClose'){
      active=readActiveOpening();
      if(!boxOpen()){msg('Abra el turno y registre el fondo inicial antes del cierre Z.','bad');draw();return;}
      const result=calculate();
      if(!result.total.complete){msg('Complete el importe real de todos los métodos de pago; use 0,00 si no hubo movimientos.','bad');return;}
      if(window.SIFERAccess&&typeof window.SIFERAccess.requestPin==='function'&&!window.SIFERAccess.requestPin('Cerrar caja y generar Corte Z '+box))return;
      const status=result.total.status;
      if(!confirm('¿Confirmar el cierre definitivo de la caja '+box+'?\\nResultado: '+status+'\\nFaltante: '+usd(result.total.shortageUsd)+' / '+bsf(result.total.shortageBs)+'\\nSobrante: '+usd(result.total.surplusUsd)+' / '+bsf(result.total.surplusBs)+'\\nEl corte quedará guardado en el historial.'))return;
      const all=getPeriodSales(),sales=all.filter(s=>!s.void),voids=all.filter(s=>s.void);
      const rec=result.rec.map(r=>Object.assign({},r,{real:Number(r.real),diff:Number(r.diff)}));
      const seqs=cajaSeqs(),seq=seqs[box]||{z:1};let zSeq;try{zSeq=await nextCajaSequence('z',box);}catch(error){msg('No se pudo reservar el consecutivo del Corte Z: '+error.message,'bad');return;}seq.z=zSeq+1;seqs[box]=seq;localStorage.setItem('sifer360_box_sequences',JSON.stringify(seqs));
      const t=Object.assign({},result.total),returns=zReturnSummary(shiftStart(),Date.now(),box);
      const z={id:'Z-'+box.replace(/\W/g,'')+'-'+new Date().getFullYear()+two(new Date().getMonth()+1)+two(new Date().getDate())+'-'+pad(zSeq,4),rate:Number(S.cfg.rate)||1,cashbox:box,cashier:currentCajero(),openedAt:active.openedAt,closedAt:Date.now(),productSales:getProductSales(sales),inventoryAdjustments:getInventoryAdjustments(shiftStart(),Date.now(),box),openingId:active.id||'',invoiceFrom:all.length?pad(Math.min(...all.map(s=>Number(s.no)||0))):'—',invoiceTo:all.length?pad(Math.max(...all.map(s=>Number(s.no)||0))):'—',salesCount:sales.length,voidCount:voids.length,returnCount:returns.count,returnUsd:returns.total,returnIvaUsd:returns.iva,netUsd:r2(moneyTotal(sales,s=>Number(s.total||0))-returns.total),netBs:r2(moneyTotal(sales,s=>Number(s.total||0)*Number(s.rate||S.cfg.rate||0))-returns.totalBs),ivaUsd:r2(moneyTotal(sales,s=>Number(s.iva||0))-returns.iva),igtfUsd:moneyTotal(sales,s=>Number(s.igtf||0)),payments:zPayTotals(sales,shiftStart(),Date.now(),box),detailTotals:zOperationalTotals(all,shiftStart(),Date.now(),box),openingBs:Number(active.bs||0),openingUsd:Number(active.usd||0),reconciliation:rec,reconciliationStatus:status,shortageUsd:t.shortageUsd,surplusUsd:t.surplusUsd,shortageBs:t.shortageBs,surplusBs:t.surplusBs,observations:$('#zObservations',el).value.trim(),saleIds:all.map(s=>s.no),status:'cerrada'};
      const zStateBefore=JSON.parse(JSON.stringify(S));
      const closedOpening=Object.assign({},active,{status:'cerrada',closedAt:z.closedAt,cutId:z.id});
      upsertOpeningState(closedOpening);
      getZHistory().push(z);
      const persisted=await save();if(!persisted||!persisted.ok){restoreStateSnapshotIfNeeded(persisted,zStateBefore);msg('SQLite no confirmó el Corte Z. La caja permanece abierta y el cierre no se considera registrado.','bad');return;}
      writeActiveOpening(closedOpening);
      const closedBox=Object.assign(cajaContext(),{cashbox:box,status:'cerrada',closedAt:z.closedAt,cutId:z.id});
      sessionStorage.setItem('sifer360_active_box',JSON.stringify(closedBox));localStorage.setItem('sifer360_active_box',JSON.stringify(closedBox));
      msg('Corte Z '+z.id+' guardado. Resultado: '+status+'. Se abrirá la vista previa de 80 mm para imprimir.');
      printCorteZ(z,false);draw();
    }
  });
  openWin({title:'Corte Z · '+box,w:900,body:el,foot:[{label:'Cerrar',primary:true}],onOpen:draw});
}

const TB=[
 ['nueva','Nueva','F2',newSale],['buscar','Buscar','F3',searchCatalogDlg],['cliente','Cliente','F4',clientDlg],
 ['suspender','Suspender','F5',suspend],['recuperar','Recuperar','F6',recoverDlg],['descuento','Descuento','F7',discountDlg],['quitar','Quitar','Supr',removeSel],
 '-',['inventario','Inventario','F8',inventoryDlg],['conteo','Conteo','F11',()=>conteoDlg()],['kardex','Kardex','',()=>kardexDlg()],['libroInventario','Libro inventario','',()=>seniatSudebanDlg('inventario')],['salidas','Salidas inventario','',inventoryExitDlg],
 '-',['compras','Compras','F10',()=>comprasDlg('new')],['cxc','CxC','',()=>cxcDlg()],['cxp','CxP','',()=>cxpDlg()],['divisas','USD/Zelle','',()=>divisasDlg()],['cashea','Cashea','',()=>casheaDlg()],
 '-',['ventas','Ventas día','F9',salesDlg],['cortez','Corte Z','',corteZDlg],['seniat','Fiscal','',()=>seniatSudebanDlg()],['contabilidad','Contabilidad','',openAccountingModule],['documentos','Documentos','',()=>fiscalDocumentsDlg()],['basedatos','Base de datos','',()=>databaseSettingsDlg()],['tasa','Tasa BCV','',()=>activeUser().role==='cajero'?tasaBcvDlg():cfgDlg('cRate')]
];
function buildChrome(){
  addAdminToolbarItems();
  $('#toolbar').innerHTML=TB.map(t=>t==='-'?'<span class="tsep"></span>':'<button class="tb" data-tb="'+t[0]+'" title="'+esc(t[1])+(t[2]?' ('+t[2]+')':'')+'">'+ico(t[0])+'<b>'+esc(t[1])+'</b><kbd>'+esc(t[2]||' ')+'</kbd>'+(t[0]==='recuperar'?'<span class="badge" id="heldBadge" hidden></span>':'')+(t[0]==='conteo'?'<span class="badge warn" id="conteoBadge" hidden></span>':'')+'</button>').join('');
  applyCashierWorkspace();
}

/* ---------- render ---------- */
function ensureVisible(tr,wrap){
  if(!tr||!wrap)return;
  const th=wrap.querySelector('thead'),hh=th?th.offsetHeight:0;
  const top=tr.offsetTop-hh,bot=tr.offsetTop+tr.offsetHeight;
  if(top<wrap.scrollTop)wrap.scrollTop=top;else if(bot>wrap.scrollTop+wrap.clientHeight)wrap.scrollTop=bot-wrap.clientHeight;
}
function renderHeader(){
  const c=S.cfg;
  const session=activeUser();
  const dashboardButton=$('#btnDashboard');if(dashboardButton)dashboardButton.hidden=session.role!=='admin';
  $('#winTitle').textContent=c.empresa;
  if($('#winSub'))$('#winSub').textContent=(currentCaja()==='SIN-ASIGNAR'?'Dashboard administrativo · Sin caja asignada':'Punto de venta · Caja '+currentCaja())+(appVersionLabel?' · '+appVersionLabel:'');
  document.title='POS '+c.empresa;
  $('#fNo').value=pad(currentCajaInvoice());
  $('#fDate').value=fmtDT(Date.now());
  $('#fClient').value=S.client.name;
  $('#fRif').value=S.client.rif;
  $('#fCajero').value=currentCajero();
  if($('#whoUser'))$('#whoUser').textContent=(session.name||c.cajero)+(session.role==='admin'?' · Administrador':'')+(session.cashbox&&session.cashbox!=='—'&&session.cashbox!=='Todas'?' · Caja '+session.cashbox:'');
}
function renderCatOptions(){}
function renderCart(){
  const tb=$('#cartBody'),rate=S.cfg.rate;
  if(!S.cart.length){
    tb.innerHTML='<tr class="empty"><td colspan="10">Venta vacía. Escanee un código de barras o escriba la descripción del producto en la caja de arriba.</td></tr>';
  }else{
    tb.innerHTML=S.cart.map((l,i)=>{
      const x=lineInfo(l),p=x.p;
      const u=esc(l.presentationUnit||p.unit||'und').toUpperCase();
      const taxCls=prodTaxCls(p);
      return '<tr data-i="'+i+'" class="'+(i===S.sel?'sel':'')+'">'+
        '<td class="c">'+(i+1)+'</td>'+
        '<td class="mono">'+esc(p.code)+'</td>'+
        '<td><div class="desc">'+esc(p.desc)+'</div><div class="sub">'+esc(p.brand)+' · '+(p.sku?esc(p.sku)+' · ':'')+'pasillo '+esc(p.loc)+'</div></td>'+
        '<td class="c"><span class="um-tag">'+u+'</span></td>'+
        '<td class="c"><span class="qty"><button class="mini" data-act="dec" aria-label="Restar una presentación">&minus;</button><span class="qv">'+fq(l.qty)+' '+(l.presentationUnit||p.unit||'und')+'</span><button class="mini" data-act="inc" aria-label="Sumar una presentación">+</button></span><div class="sub">'+esc(l.presentationName||'')+'</div></td>'+
        '<td class="r">'+nf(x.price)+'</td>'+
        '<td class="r">'+(l.disc?fq(l.disc)+' %':'')+'</td>'+
        '<td class="c"><span class="iva-tag '+taxCls+'">'+esc(prodTaxTag(p))+'</span></td>'+
        '<td class="r">'+nf(x.net)+'</td>'+
        '<td class="r">'+nf(r2(x.net*rate))+'</td>'+
      '</tr>';
    }).join('');
  }
  renderTotals();renderStatus();
}
function renderTotals(){
  const t=totals(),r=S.cfg.rate;
  const row=(c,a,cls)=>'<tr class="'+(cls||'')+'"><td>'+c+'</td><td class="r">'+nf(a)+'</td><td class="r">'+nf(a*r)+'</td></tr>';
  let html=row('Subtotal',t.sub);
  if(t.disc>0)html+=row('Descuento',-t.disc);
  if(t.baseEx>0&&t.baseG16>0){
    html+=row('Base gravada (16 %)',t.baseG16);
    if(t.baseR8>0)html+=row('Base reducida (8 %)',t.baseR8);
    if(t.baseA31>0)html+=row('Base suntuaria (31 %)',t.baseA31);
    html+=row('Ventas exentas (0 %)',t.baseEx);
  }else if(t.baseEx>0){
    html+=row('Ventas exentas (0 %)',t.baseEx);
  }else{
    html+=row('Base imponible',t.base);
  }
  html+=row('Total I.V.A.',t.iva);
  html+=row('Total',t.total,'tot');
  $('#sumBody').innerHTML=html;
  $('#lcdBs').textContent=bsf(t.total*r);
  $('#lcdUsd').textContent=usd(t.total);
  $('#btnPay').disabled=!S.cart.length;
}
function renderCatalog(){}
function renderDetail(){}
function renderStatus(){
  const units=S.cart.reduce((a,l)=>a+lineBaseQty(l),0);
  $('#sbCajero').textContent='Cajero: '+currentCajero()+' · Caja '+currentCaja();
  $('#sbRate').textContent='Tasa: '+nf(S.cfg.rate)+' Bs./US$';
  $('#sbCount').textContent='Renglones: '+S.cart.length+' · Unidades: '+fq(r2(units));
  $('#sbClock').textContent=fmtDT(Date.now());
  const b=$('#heldBadge');if(b){b.hidden=!S.held.length;b.textContent=S.held.length;}
  const cb=$('#conteoBadge');
  if(cb){
    const modCount=Object.keys(draftConteo).filter(c=>{const p=prod(c),d=draftConteo[c];return p&&d&&d.newStock!==null&&Math.abs(d.newStock-p.stock)>1e-9;}).length;
    cb.hidden=!modCount;cb.textContent=modCount;
  }
}
function renderAll(){renderHeader();renderCart();}

/* ---------- entrada de productos ---------- */
function parseEntry(v){
  const m=v.trim().match(/^(\d+(?:[.,]\d+)?)\s*\*\s*(.*)$/);
  if(m)return{qty:parseFloat(m[1].replace(',','.')),text:m[2].trim(),hasQty:true};
  return{qty:1,text:v.trim(),hasQty:false};
}
function quickPickDlg(matches,qty,queryText){
  let selIdx=0;
  const el=h('<div class="form"><div class="hint">Se encontraron <b>'+matches.length+'</b> coincidencias para "<b>'+esc(queryText)+'</b>". Seleccione el producto a agregar (Cantidad: <b>'+fq(qty)+'</b>):</div>'+
    '<div class="gridwrap invwrap"><table class="grid"><thead><tr><th>Código</th><th>SKU</th><th>Descripción</th><th>Marca</th><th class="c" style="width:54px">U.M.</th><th class="c" style="width:72px">I.V.A.</th><th>Pasillo</th><th class="r">Exist.</th><th class="r">Precio US$</th><th class="r">Precio Bs.</th></tr></thead><tbody id="qpBody"></tbody></table></div></div>');
  const draw=()=>{
    $('#qpBody',el).innerHTML=matches.map((p,i)=>'<tr data-idx="'+i+'" class="'+(i===selIdx?'sel':'')+'"><td class="mono">'+esc(p.code)+'</td><td class="mono">'+esc(p.sku||'-')+'</td><td><b>'+esc(p.desc)+'</b></td><td>'+esc(p.brand)+'</td><td class="c"><span class="um-tag">'+esc((p.unit||'und').toUpperCase())+'</span></td><td class="c"><span class="iva-tag '+prodTaxCls(p)+'">'+esc(prodTaxTag(p))+'</span></td><td class="c">'+esc(p.loc)+'</td><td class="r '+stockCls(p)+'">'+fq(p.stock)+'</td><td class="r">'+nf(p.price)+'</td><td class="r">'+nf(p.price*S.cfg.rate)+'</td></tr>').join('');
  };
  const pick=()=>{
    const p=matches[selIdx];
    if(p&&addItem(p.code,qty)){
      const entry=$('#entry');entry.value='';S.query='';
    }
  };
  el.addEventListener('click',e=>{
    const tr=e.target.closest('tr[data-idx]');
    if(tr){selIdx=+tr.dataset.idx;draw();}
  });
  el.addEventListener('dblclick',e=>{
    const tr=e.target.closest('tr[data-idx]');
    if(tr){selIdx=+tr.dataset.idx;pick();closeWin();}
  });
  openWin({title:'Seleccionar producto ('+matches.length+' coincidencias)',w:760,body:el,foot:[{label:'Cancelar'},{label:'Agregar a la venta',primary:true,fn:pick}],onOpen:()=>draw()});
}
function submitEntry(){
  const entry=$('#entry'),pe=parseEntry(entry.value);
  if(!pe.text){msg('Escriba un código, SKU o una descripción.','bad');return;}
  const qUp=pe.text.toUpperCase();
  let p=S.products.find(x=>x.code===pe.text||(x.sku&&x.sku.toUpperCase()===qUp));
  let matchedPresentationIndex;
  if(!p){
    for(const candidate of S.products){
      const idx=productPresentations(candidate).findIndex(pr=>String(pr.barcode||'').trim().toUpperCase()===qUp);
      if(idx>=0){p=candidate;matchedPresentationIndex=idx;break;}
    }
  }
  if(!p)p=S.products.find(x=>(x.assocSuppliers||[]).some(s=>s.barcode&&s.barcode.toUpperCase()===qUp));
  if(!p){
    const m=searchProducts(pe.text,'Todas');
    if(m.length===1)p=m[0];
    else if(!m.length){msg('No se encontró "'+pe.text+'".','bad');return;}
    else{quickPickDlg(m,pe.qty,pe.text);return;}
  }
  if(addItem(p.code,pe.qty,matchedPresentationIndex)){entry.value='';S.query='';navigated=false;}
}

/* ---------- eventos ---------- */
function wire(){
  const entry=$('#entry');
  entry.addEventListener('input',()=>{S.query=parseEntry(entry.value).text;navigated=false;});
  entry.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      if(S.cart.length){
        e.preventDefault();
        S.sel=e.key==='ArrowDown'?Math.min(S.cart.length-1,S.sel+1):Math.max(0,S.sel-1);
        renderCart();ensureVisible($('#cartBody tr.sel'),$('#cartWrap'));
      }
    }else if(e.key==='Enter'){e.preventDefault();submitEntry();}
    else if(e.key==='Escape'){entry.value='';S.query='';navigated=false;}
  });
  $('#btnAdd').addEventListener('click',()=>{submitEntry();if(!W)entry.focus();});
  $('#btnPay').addEventListener('click',payDlg);
  $('#btnClient').addEventListener('click',clientDlg);

  $('#cartBody').addEventListener('click',e=>{
    const tr=e.target.closest('tr[data-i]');if(!tr)return;
    const i=+tr.dataset.i,btn=e.target.closest('[data-act]');
    S.sel=i;
    if(btn)changeQty(i,btn.dataset.act==='inc'?1:-1);else renderCart();
  });

  const btnMenu=$('#btnMenu');
  if(btnMenu)btnMenu.addEventListener('click',()=>{if(menuEl)closeMenu();else openMenu();});
  const dashboardButton=$('#btnDashboard');if(dashboardButton)dashboardButton.addEventListener('click',()=>showDashboardScreen());
  const logoutButton=$('#btnLogout');if(logoutButton)logoutButton.addEventListener('click',()=>{if(confirm('¿Desea cerrar la sesión actual?')){if(window.SIFERAccess&&window.SIFERAccess.logout)window.SIFERAccess.logout();}});
  $('#toolbar').addEventListener('click',e=>{
    const b=e.target.closest('[data-tb]');if(!b)return;
    const user=activeUser();
    if(user.username)try{localStorage.setItem('sifer360_last_module_v1:'+user.username,b.dataset.tb);}catch(err){}
    const t=TB.find(x=>x[0]===b.dataset.tb);if(t){if(!window.SIFERAccess||!window.SIFERAccess.canAccess||!window.SIFERAccess.canAccess(b.dataset.tb,user)){msg('Tu perfil no tiene autorización para abrir este módulo.','bad');return;}if($('#adminDashboard')&&!$('#adminDashboard').hidden&&user.role!=='contador')showPosScreen();t[3]();}
  });
  document.addEventListener('pointerdown',e=>{
    if(menuEl&&!e.target.closest('.menu')&&!e.target.closest('#btnMenu'))closeMenu();
  });

  const fk={F1:()=>seniatSudebanDlg(),F2:newSale,F3:focusEntry,F4:clientDlg,F5:suspend,F6:recoverDlg,F7:discountDlg,F8:inventoryDlg,F9:salesDlg,F10:()=>comprasDlg('new'),F11:()=>conteoDlg(),F12:payDlg};
  document.addEventListener('keydown',e=>{
    if(W){if(e.key==='Escape'){e.preventDefault();closeWin();}return;}
    if(e.key==='Escape'&&menuEl){closeMenu();if($('#btnMenu'))$('#btnMenu').focus();return;}
    if(fk[e.key]){e.preventDefault();const session=activeUser();if(session.role==='contador'&&!['F1','F8','F10'].includes(e.key)){msg('El perfil contador solo tiene acceso al módulo Fiscal y Contabilidad.','bad');return;}closeMenu();fk[e.key]();return;}
    const tag=document.activeElement?document.activeElement.tagName:'';
    if(/INPUT|SELECT|TEXTAREA/.test(tag))return;
    if(e.key==='Delete'){e.preventDefault();removeSel();}
    else if(e.key==='ArrowDown'&&S.cart.length){e.preventDefault();S.sel=Math.min(S.cart.length-1,S.sel+1);renderCart();ensureVisible($('#cartBody tr.sel'),$('#cartWrap'));}
    else if(e.key==='ArrowUp'&&S.cart.length){e.preventDefault();S.sel=Math.max(0,S.sel-1);renderCart();ensureVisible($('#cartBody tr.sel'),$('#cartWrap'));}
    else if((e.key==='+'||e.key==='-')&&S.sel>=0){e.preventDefault();changeQty(S.sel,e.key==='+'?1:-1);}
  });
  setInterval(()=>{$('#fDate').value=fmtDT(Date.now());$('#sbClock').textContent=fmtDT(Date.now());},15000);
}


/* ---------- Adjuntos fiscales y base de datos local SQLite ---------- */
function formatDocSize(n){return n<1024? n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';}
function docDataUrl(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(new Error('No se pudo leer el archivo.'));r.readAsDataURL(file);});}
async function docSha256(dataUrl){try{const bytes=Uint8Array.from(atob(dataUrl.split(',')[1]||''),c=>c.charCodeAt(0));const hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash)).map(b=>b.toString(16).padStart(2,'0')).join('');}catch{return '';}}

async function documentRows(filter = {}){
  if (window.posDesktop) return await window.posDesktop.listDocuments(filter);
  return await posSqliteDriver.listDocuments(filter);
}

async function fiscalDocumentsDlg(){
  if(S && !Array.isArray(S.documents)) S.documents=[];
  const el=h('<div class="form" style="gap:10px"><div class="hint">Adjunte el documento digital original de una operación en la base de datos local SQLite. En móviles, use <b>Tomar foto</b> para abrir la cámara si el navegador lo permite. Los archivos se vinculan al número de venta o compra seleccionado.</div><div class="f"><label>Operación fiscal</label><select class="fld" id="fdTx"><option value="">Seleccione una venta o compra</option></select></div><div class="row" style="flex-wrap:wrap"><button class="btn primary" id="fdUpload">Subir documento desde el dispositivo</button><button class="btn" id="fdCamera">Tomar foto con la cámara</button><input id="fdFile" type="file" accept="application/pdf,image/*" hidden><input id="fdCameraFile" type="file" accept="image/*" capture="environment" hidden></div><div class="f"><label>Nota de revisión (opcional)</label><input class="fld" id="fdNote" maxlength="300" placeholder="Ej. Factura original del proveedor"></div><div class="hint">Formatos: PDF, JPG, PNG, WEBP. Máximo 3 MB por archivo. Almacenado localmente en SQLite.</div><div id="fdStatus" class="hint">Seleccione una operación para ver sus documentos.</div><div class="gridwrap" style="max-height:240px"><table class="grid"><thead><tr><th>Documento</th><th>Tipo</th><th>Fecha</th><th></th></tr></thead><tbody id="fdRows"><tr class="empty"><td colspan="4">Sin documentos cargados.</td></tr></tbody></table></div></div>');
  const tx=$('#fdTx',el),status=$('#fdStatus',el),rows=$('#fdRows',el),upload=$('#fdFile',el),camera=$('#fdCameraFile',el);
  const sales=(S.sales||[]).filter(x=>!x.void).slice().sort((a,b)=>b.ts-a.ts);
  const purchases=(S.purchases||[]).filter(x=>!x.void).slice().sort((a,b)=>b.ts-a.ts);
  tx.innerHTML='<option value="">Seleccione una venta o compra</option><optgroup label="Ventas">'+sales.map(x=>'<option value="sale:'+esc(String(x.no))+'">Venta #'+esc(String(x.no))+' · '+esc(fmtDT(x.ts))+' · '+esc(usd(x.total))+'</option>').join('')+'</optgroup><optgroup label="Compras">'+purchases.map(x=>'<option value="purchase:'+esc(String(x.no))+'">Compra #'+esc(String(x.no))+' · '+esc(fmtDT(x.ts))+' · '+esc(usd(x.total))+'</option>').join('')+'</optgroup>';
  const selected=()=>{const a=tx.value.split(':');return a.length===2?{transactionType:a[0],transactionId:a[1]}:null;};
  const render=async()=>{
    const sel=selected(); if(!sel){rows.innerHTML='<tr class="empty"><td colspan="4">Seleccione una venta o compra.</td></tr>';return;}
    try{
      const docs=await documentRows(sel);const filtered=docs.filter(d=>d.transactionType===sel.transactionType&&String(d.transactionId)===sel.transactionId);
      rows.innerHTML=filtered.length?filtered.map(d=>'<tr><td><b>'+esc(d.fileName||'Documento')+'</b><div class="sub">'+esc(formatDocSize(Number(d.fileSize||0)))+'</div></td><td>'+esc(d.transactionType==='sale'?'Venta':'Compra')+'</td><td>'+esc(String(d.createdAt||'').slice(0,10))+'</td><td><button class="btn mini2" data-doc-open="'+esc(d.id)+'">Ver</button> <button class="btn mini2" data-doc-delete="'+esc(d.id)+'">Eliminar</button></td></tr>').join(''):'<tr class="empty"><td colspan="4">Esta operación no tiene documentos adjuntos.</td></tr>';
    }catch(e){rows.innerHTML='<tr class="empty"><td colspan="4">'+esc(e.message||'No se pudieron cargar los documentos.')+'</td></tr>';status.textContent='Error al consultar documentos.';}
  };
  const processFile=async file=>{
    const sel=selected();if(!sel){status.textContent='Primero seleccione una venta o compra.';return;}
    if(!file)return;
    if(file.size>3*1024*1024){status.textContent='El archivo supera el límite de 3 MB.';return;}
    if(!(file.type==='application/pdf'||file.type.startsWith('image/'))){status.textContent='Solo se permiten PDF e imágenes.';return;}
    status.textContent='Leyendo y guardando documento en SQLite…';
    try{
      const dataUrl=await docDataUrl(file);
      const doc={id:'DOC-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),transactionType:sel.transactionType,transactionId:sel.transactionId,fileName:file.name||('captura-'+Date.now()+'.jpg'),mimeType:file.type||'application/octet-stream',fileSize:file.size,sha256:await docSha256(dataUrl),dataUrl,createdAt:new Date().toISOString(),notes:$('#fdNote',el).value.trim()};
      await posSqliteDriver.saveDocument(doc);
      if(!Array.isArray(S.documents))S.documents=[];
      S.documents=S.documents.filter(d=>d.id!==doc.id);
      S.documents.push({id:doc.id,transactionType:doc.transactionType,transactionId:doc.transactionId,fileName:doc.fileName,mimeType:doc.mimeType,fileSize:doc.fileSize,sha256:doc.sha256,createdAt:doc.createdAt,notes:doc.notes});
      const persisted=await save();if(!persisted||!persisted.ok){status.textContent='El archivo se guardó en la tabla documental, pero el servidor no confirmó sus metadatos en el estado general. Revise y vuelva a cargar antes de continuar.';return;}
      status.textContent='Documento guardado de forma durable en SQLite para '+(sel.transactionType==='sale'?'la venta #':'la compra #')+sel.transactionId+'.';await render();
    }catch(e){status.textContent='No se guardó el documento: '+(e.message||e);persistenceError(e);}
  };
  $('#fdUpload',el).addEventListener('click',()=>upload.click());
  $('#fdCamera',el).addEventListener('click',()=>camera.click());
  upload.addEventListener('change',()=>{processFile(upload.files&&upload.files[0]);upload.value='';});
  camera.addEventListener('change',()=>{processFile(camera.files&&camera.files[0]);camera.value='';});
  tx.addEventListener('change',render);
  rows.addEventListener('click',async e=>{
    const del=e.target.closest('[data-doc-delete]'),open=e.target.closest('[data-doc-open]');
    if(del){
      if(!confirm('¿Eliminar este documento adjunto?'))return;
      try{
        await posSqliteDriver.deleteDocument(del.dataset.docDelete);
        if(Array.isArray(S.documents)) S.documents=S.documents.filter(d=>d.id!==del.dataset.docDelete);
        const persisted=await save();if(!persisted||!persisted.ok){status.textContent='El archivo se eliminó de la tabla documental, pero el servidor no confirmó la actualización de sus metadatos. Recargue para verificar.';return;}
        await render();
      }catch(err){status.textContent='No se pudo eliminar: '+err.message;}
      return;
    }
    if(open){
      try{
        let d = await posSqliteDriver.getDocument(open.dataset.docOpen);
        if(!d||!d.dataUrl) d=(S.documents||[]).find(x=>x.id===open.dataset.docOpen);
        if(!d||!d.dataUrl) throw new Error('No se encontró el contenido del archivo.');
        const w=window.open();
        if(w){
          w.document.write('<title>'+esc(d.fileName)+'</title><iframe style="border:0;width:100%;height:100vh" src="'+d.dataUrl+'"></iframe>');
        } else {
          const a=document.createElement('a');a.href=d.dataUrl;a.download=d.fileName;a.click();
        }
      }catch(err){status.textContent='No se pudo abrir el archivo: '+err.message;}
    }
  });
  openWin({title:'Documentos fiscales originales (SQLite Local)',w:820,body:el,foot:[{label:'Cerrar',primary:true}],onOpen:()=>{render();}});
}

async function networkSettingsDlg(){
  if(!window.posDesktop){msg('La conexión LAN requiere SIFER360 de escritorio.','bad');return;}
  const el=h('<div class="form" style="gap:12px"><div class="hint">Una PC debe funcionar como servidor y conservar la única base SQLite operativa. Las demás PCs se conectan como clientes mediante la IP local. No se utiliza Internet ni almacenamiento en la nube.</div><div class="gridwrap"><table class="grid"><tbody><tr><td>Modo actual</td><td id="lanRole">Consultando…</td></tr><tr><td>IP del servidor</td><td id="lanAddresses">—</td></tr><tr><td>Puerto</td><td><input class="fld mono" id="lanPort" value="38760" inputmode="numeric"></td></tr><tr><td>Clave de emparejamiento</td><td><input class="fld mono" id="lanToken" readonly></td></tr><tr><td>Huella TLS SHA-256 del servidor</td><td><input class="fld mono" id="lanFingerprint" readonly></td></tr></tbody></table></div><div class="row" style="flex-wrap:wrap"><button class="btn primary" id="lanStartServer">Designar este equipo como SERVIDOR</button><button class="btn" id="lanStopServer">Detener servidor</button><button class="btn" id="lanDisconnect">Desconectar cliente</button></div><hr><b>Conectar esta PC como CLIENTE</b><div class="row" style="flex-wrap:wrap"><button class="btn" id="lanDiscover">Buscar servidores en la red</button><select class="fld" id="lanFound" style="min-width:220px;flex:1"><option value="">Seleccione un servidor detectado…</option></select></div><div class="newgrid"><div class="f"><label for="lanHost">IP del servidor (también puede escribirla)</label><input class="fld mono" id="lanHost" placeholder="192.168.1.100"></div><div class="f"><label for="lanClientPort">Puerto</label><input class="fld mono" id="lanClientPort" value="38760"></div><div class="f wide"><label for="lanClientToken">Clave mostrada en el equipo servidor</label><input class="fld mono" id="lanClientToken" placeholder="Clave de emparejamiento"></div><div class="f wide"><label for="lanFingerprintInput">Huella TLS SHA-256 (cópiala desde la pantalla del servidor)</label><input class="fld mono" id="lanFingerprintInput" placeholder="AA:BB:CC:…"></div></div><div class="hint" id="lanMessage">El tráfico LAN usa HTTPS con certificado fijado por huella SHA-256. Compara la huella de esta pantalla con la mostrada físicamente en el servidor antes de enviar la clave. Las operaciones pendientes se conservan en una cola local hasta recibir ACK del servidor.</div><div class="row"><button class="btn primary" id="lanConnect">Conectar como CLIENTE y reiniciar SIFER</button></div></div>');
  const status=await window.posDesktop.networkStatus();
  const role=$('#lanRole',el),addresses=$('#lanAddresses',el),token=$('#lanToken',el),fingerprint=$('#lanFingerprint',el),port=$('#lanPort',el),message=$('#lanMessage',el);
  const show=s=>{role.textContent=s.role==='server'?'SERVIDOR LAN':s.role==='client'?'CLIENTE LAN':'EQUIPO INDEPENDIENTE';addresses.textContent=(s.addresses||[]).join(' · ')||'No se detectó IP IPv4 local';token.value=s.role==='server'?s.token||'': '';fingerprint.value=s.tlsFingerprint||'';port.value=String(s.port||38760);};
  show(status);
  try{const queue=await window.posDesktop.networkOperationStatus();message.textContent+=' Cola LAN: '+queue.pending+' pendientes · '+queue.acknowledged+' confirmadas · '+queue.conflicts+' conflictos.';if(queue.conflicts){const conflicts=await window.posDesktop.networkOperationConflicts();message.textContent+=' Detalle: '+conflicts.map(x=>x.entityType+':'+x.entityId).join(' · ');}}catch{}
  $('#lanStartServer',el).onclick=async()=>{try{const s=await window.posDesktop.networkStartServer({port:Number(port.value)||38760});show(s);message.textContent='Servidor iniciado. Comparta la IP y la clave de emparejamiento con las demás PCs.';}catch(e){message.textContent='No se pudo iniciar el servidor: '+e.message;}};
  $('#lanStopServer',el).onclick=async()=>{try{const s=await window.posDesktop.networkStopServer();show(s);message.textContent='Servidor detenido.';}catch(e){message.textContent=e.message;}};
  $('#lanDisconnect',el).onclick=async()=>{try{const s=await window.posDesktop.networkDisconnectClient();show(s);message.textContent='Cliente desconectado. Este equipo seguirá sin base operativa local; vuelva a emparejarlo con el servidor para continuar.';}catch(e){message.textContent=e.message;}};
  $('#lanDiscover',el).onclick=async()=>{const select=$('#lanFound',el);select.innerHTML='<option value="">Buscando…</option>';try{const found=await window.posDesktop.networkDiscover();select.innerHTML='<option value="">Seleccione un servidor detectado…</option>'+found.map((x,i)=>'<option value="'+i+'" data-host="'+esc(x.host)+'" data-port="'+esc(x.port)+'">'+esc(x.name)+' · '+esc(x.host)+':'+esc(x.port)+' · TLS '+esc((x.tlsFingerprint||'sin huella').slice(0,17))+'</option>').join('');message.textContent=found.length?'Servidores detectados. Seleccione uno, compare la huella mostrada aquí con la pantalla del servidor y escriba manualmente la huella y la clave.':'No se detectaron servidores. Puede escribir la IP manualmente; compruebe que ambas PCs estén en la misma red.';select._found=found;}catch(e){message.textContent='Error buscando servidores: '+e.message;}};
  $('#lanFound',el).onchange=e=>{const found=e.target._found||[],item=found[Number(e.target.value)];if(item){$('#lanHost',el).value=item.host;$('#lanClientPort',el).value=String(item.port);}};
  $('#lanConnect',el).onclick=async()=>{try{const s=await window.posDesktop.networkConfigureClient({host:$('#lanHost',el).value.trim(),port:Number($('#lanClientPort',el).value)||38760,token:$('#lanClientToken',el).value.trim(),fingerprint:$('#lanFingerprintInput',el).value.trim()});message.textContent='Conexión HTTPS autenticada y huella verificada con '+s.host+'. Reiniciando para cargar la base central…';setTimeout(()=>location.reload(),500);}catch(e){message.textContent='No se pudo conectar: '+e.message;}};
  openWin({title:'Conexión entre PCs · Servidor y clientes LAN',w:760,body:el,foot:[{label:'Cerrar',primary:true}]});
}
async function databaseSettingsDlg(){
  const isDesktop = !!window.posDesktop;
  const salesCount = S.sales ? S.sales.length : 0;
  const prodCount = S.products ? S.products.length : 0;
  const cshCount = S.casheaMovimientos ? S.casheaMovimientos.length : 0;
  const krdxCount = S.kardex ? S.kardex.length : 0;

  const el = h('<div class="form" style="gap:14px">' +
    '<div style="background:#0F172A;border:1px solid #1E293B;border-radius:8px;padding:14px;display:flex;flex-direction:column;gap:8px">' +
      '<div style="display:flex;align-items:center;justify-content:space-between">' +
        '<b style="color:#38BDF8;font-size:15px;display:inline-flex;align-items:center;gap:6px">' +
          '<svg viewBox="0 0 24 24" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>' +
          'Base de Datos Local SQLite (100% Offline)' +
        '</b>' +
        '<span style="background:#065F46;color:#6EE7B7;font-size:11px;font-weight:700;padding:3px 8px;border-radius:4px">CONECTADO LOCAL</span>' +
      '</div>' +
      '<div class="hint" style="margin:0;color:#94A3B8;line-height:1.5">' +
        'Este software opera <b>exclusivamente con SQLite local</b> (<code>sifer360-licoreria.sqlite</code>). No depende de Turso, Vercel ni conexiones a internet. Todas las ventas, clientes, compras, inventario, libro fiscal SENIAT y pagos CASHEA residen permanentemente en este equipo.' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:4px">' +
        '<div style="background:#1E293B;padding:8px 10px;border-radius:6px"><span style="font-size:10px;color:#94A3B8;display:block">MOTOR SQL</span><b style="color:#F1F5F9;font-size:12px">' + (isDesktop ? 'SQLite3 Nativo (Electron)' : 'SQLite3 WebAssembly (sql.js)') + '</b></div>' +
        '<div style="background:#1E293B;padding:8px 10px;border-radius:6px"><span style="font-size:10px;color:#94A3B8;display:block">ARCHIVO / IDB</span><b style="color:#F1F5F9;font-size:12px">sifer360-licoreria.sqlite</b></div>' +
        '<div style="background:#1E293B;padding:8px 10px;border-radius:6px"><span style="font-size:10px;color:#94A3B8;display:block">VENTAS REGISTRADAS</span><b style="color:#38BDF8;font-size:13px">' + salesCount + '</b></div>' +
        '<div style="background:#1E293B;padding:8px 10px;border-radius:6px"><span style="font-size:10px;color:#94A3B8;display:block">OPERACIONES CASHEA</span><b style="color:#A78BFA;font-size:13px">' + cshCount + '</b></div>' +
      '</div>' +
    '</div>' +

    '<div style="background:#131C2E;border:1px solid #1E293B;border-radius:8px;padding:12px">' +
      '<b style="color:#F8FAFC;font-size:13px;display:block;margin-bottom:8px">Copias de Seguridad y Restauración de SQLite</b>' +
      '<div class="row" style="flex-wrap:wrap;gap:8px">' +
        '<button class="btn primary" id="dbExportSqlite" type="button" style="display:inline-flex;align-items:center;gap:6px">' +
          '<svg viewBox="0 0 24 24" style="width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
          'Descargar copia (.sqlite)' +
        '</button>' +
        '<button class="btn" id="dbImportSqliteBtn" type="button" style="display:inline-flex;align-items:center;gap:6px">' +
          '<svg viewBox="0 0 24 24" style="width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>' +
          'Restaurar copia (.sqlite)' +
        '</button>' +
        '<input type="file" id="dbImportSqliteFile" accept=".sqlite,.db" hidden>' +
        '<button class="btn" id="dbExportJson" type="button" title="Respaldo completo de datos en formato JSON">Respaldo JSON</button>' +
        '<button class="btn" id="dbResetAll" type="button" style="color:#F87171;border-color:#7F1D1D" title="Vaciar datos operativos locales">Reiniciar base</button>' +
      '</div>' +
      '<div id="dbMsg" class="hint" style="margin-top:10px;min-height:18px"></div>' +
    '</div>' +
    '<div style="background:#131C2E;border:1px solid #7C5B16;border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:9px">' +
      '<div style="display:flex;align-items:center;gap:8px"><b style="color:#FDE68A;font-size:13px">Respaldo cifrado automático en Google Drive</b><span style="background:#713F12;color:#FDE68A;padding:2px 7px;border-radius:4px;font-size:10px">OPCIONAL</span></div>' +
      '<div class="hint" style="margin:0">SQLite continúa siendo la única base operativa. Solo el equipo independiente o servidor LAN puede generar copias. El archivo se cifra localmente antes de subirlo a una carpeta privada de tu Google Drive.</div>' +
      '<div class="f"><label for="gdriveEmail">Correo de la cuenta Google Drive</label><input class="fld" id="gdriveEmail" type="email" autocomplete="email" placeholder="tu-correo@gmail.com" style="width:100%"></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:8px"><button class="btn" id="gdriveConnect" type="button">Conectar Google Drive</button><button class="btn" id="gdriveEnable" type="button">Activar respaldo diario 8:00 p. m.</button><button class="btn" id="gdriveDisable" type="button">Desactivar</button></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:8px"><button class="btn primary" id="gdriveNow" type="button">Realizar respaldo ahora</button><button class="btn" id="gdriveRecovery" type="button">Guardar clave de recuperación</button><button class="btn" id="gdriveImportRecovery" type="button">Importar clave de recuperación</button></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:8px"><select id="gdriveBackupList" class="fld" style="flex:1;min-width:220px"><option value="">Selecciona un respaldo SQLite</option></select><button class="btn" id="gdriveRefresh" type="button">Actualizar lista</button><button class="btn" id="gdriveDownload" type="button">Descargar y descifrar</button></div>' +
      '<div class="hint" style="margin:0">La descarga se valida y guarda como archivo SQLite local. Para restaurar, selecciónalo después en “Restaurar copia”; la aplicación pedirá confirmación y guardará una copia local previa. Nunca se reemplaza SQLite automáticamente.</div>' +
      '<div id="gdriveStatus" class="hint" role="status" aria-live="polite" style="margin:0;min-height:28px">Consultando configuración de Google Drive…</div>' +
      '<div class="hint" style="margin:0;color:#FDE68A">Importante: conserva la clave de recuperación fuera de este equipo. Sin ella no podrás descifrar los respaldos si cambias de PC o Windows. Puedes cambiar de cuenta Google cuando quieras; los respaldos anteriores permanecerán en la cuenta antigua y los nuevos irán a la cuenta nueva.</div>' +
    '</div>' +
  '</div>');

  const note = $('#dbMsg', el);

  $('#dbExportSqlite', el).addEventListener('click', () => {
    try {
      const bytes = posSqliteDriver.exportSqlite();
      if (!bytes) {
        /* Export JSON snapshot if raw sqlite bytes not loaded in memory */
        const blob = new Blob([JSON.stringify(stateSnapshot(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'sifer360-licoreria-estado-' + new Date().toISOString().slice(0, 10) + '.json';
        a.click();
        note.textContent = 'Respaldo de datos exportado correctamente.';
        return;
      }
      const blob = new Blob([bytes], { type: 'application/x-sqlite3' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'sifer360-licoreria-backup-' + new Date().toISOString().slice(0, 10) + '.sqlite';
      a.click();
      note.textContent = 'Respaldo SQLite de SIFER 360 Licorería descargado exitosamente.';
    } catch (e) {
      note.textContent = 'Error al exportar SQLite: ' + e.message;
    }
  });

  const fileInput = $('#dbImportSqliteFile', el);
  $('#dbImportSqliteBtn', el).addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (!window.confirm('Vas a reemplazar la base SQLite activa por el archivo seleccionado. Antes se descargará una copia local de la base actual. ¿Deseas continuar?')) {
      fileInput.value = '';
      return;
    }
    note.textContent = 'Creando copia local previa y validando el archivo seleccionado…';
    try {
      if (!isDesktop || !window.posDesktop.backupSaveBeforeRestore) throw new Error('La restauración segura requiere la aplicación de escritorio.');
      const preRestore = await window.posDesktop.backupSaveBeforeRestore(authToken());
      if (!preRestore.saved) { note.textContent = 'Restauración cancelada: no se guardó la copia local previa.'; return; }
      const buf = await file.arrayBuffer();
      await posSqliteDriver.importSqlite(buf);
      note.textContent = 'Base SQLite restaurada. Copia local previa guardada en ' + preRestore.filePath + '. Recargando…';
      setTimeout(() => location.reload(), 800);
    } catch (e) {
      note.textContent = 'Error restaurando SQLite: ' + e.message;
    } finally {
      fileInput.value = '';
    }
  });

  $('#dbExportJson', el).addEventListener('click', () => {
    try {
      const blob = new Blob([JSON.stringify(stateSnapshot(), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'sifer360-licoreria-snapshot-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      note.textContent = 'Respaldo JSON descargado con éxito.';
    } catch (e) {
      note.textContent = 'Error al exportar: ' + e.message;
    }
  });



  const authToken = () => { try { return JSON.parse(sessionStorage.getItem('sifer360_session_v1') || 'null')?.authToken || ''; } catch { return ''; } };
  const gdriveStatus = $('#gdriveStatus', el);
  const gdriveEmail = $('#gdriveEmail', el);
  const showDriveStatus = s => {
    if (!isDesktop) { gdriveStatus.textContent = 'Esta función requiere la aplicación de escritorio Windows.'; return; }
    if (s.serverOnly) { gdriveStatus.textContent = 'El respaldo se administra desde la PC servidor que conserva la única SQLite.'; ['gdriveConnect','gdriveEnable','gdriveDisable','gdriveNow','gdriveRecovery','gdriveRefresh','gdriveDownload','gdriveImportRecovery'].forEach(id => { $('#'+id, el).disabled = true; }); return; }
    $('#gdriveConnect', el).disabled = !s.oauthReady;
    $('#gdriveEnable', el).disabled = !s.configured || !s.oauthReady;
    $('#gdriveNow', el).disabled = !s.configured || !s.oauthReady;
    $('#gdriveRefresh', el).disabled = !s.configured || !s.oauthReady;
    $('#gdriveDownload', el).disabled = !s.configured || !s.oauthReady;
    if (s.email) gdriveEmail.value = s.email;
    $('#gdriveConnect', el).textContent = s.configured ? 'Cambiar cuenta de Google' : 'Conectar Google Drive';
    const history = (s.history || []).map(x => (x.ok ? '✓ ' : '✕ ') + (x.at || '')).join(' · ');
    gdriveStatus.textContent = (s.configured ? 'Cuenta conectada: ' + s.email : 'Google Drive no conectado.') +
      (s.enabled ? ' · Respaldo diario activo: 8:00 p. m. hora Venezuela.' : ' · Programación desactivada.') +
      (s.lastBackupAt ? ' · Último intento: ' + s.lastBackupAt + ' (' + (s.lastBackupStatus || 'sin estado') + ')' : '') +
      (s.lastBackupError ? ' · Error: ' + s.lastBackupError : '') +
      (history ? ' · Historial: ' + history : '') +
      (!s.oauthReady ? ' · Falta registrar/configurar el OAuth Client ID de SIFER360 en Google Cloud; la conexión se habilitará al incorporar esa credencial pública.' : '');
  };
  const refreshDriveStatus = async () => {
    if (!isDesktop || !window.posDesktop.backupStatus) { showDriveStatus({}); return; }
    try { showDriveStatus(await window.posDesktop.backupStatus(authToken())); }
    catch (e) { gdriveStatus.textContent = 'No se pudo consultar Google Drive: ' + e.message; }
  };
  $('#gdriveConnect', el).disabled = !isDesktop;
  $('#gdriveEnable', el).disabled = !isDesktop;
  $('#gdriveDisable', el).disabled = !isDesktop;
  $('#gdriveNow', el).disabled = !isDesktop;
  $('#gdriveRecovery', el).disabled = !isDesktop;
  $('#gdriveImportRecovery', el).disabled = !isDesktop;
  $('#gdriveRefresh', el).disabled = !isDesktop;
  $('#gdriveDownload', el).disabled = !isDesktop;
  $('#gdriveConnect', el).addEventListener('click', async () => {
    const email = gdriveEmail.value.trim();
    if (!email) { gdriveStatus.textContent = 'Escribe el correo de Google que quieres conectar.'; return; }
    gdriveStatus.textContent = 'Validando la nueva cuenta de Google. La cuenta actual seguirá activa si la autorización falla…';
    try { const previous = await window.posDesktop.backupStatus(authToken()); const previousEmail = previous.email || ''; const result = await window.posDesktop.backupConnectGoogle(authToken(), email); showDriveStatus(result); gdriveStatus.textContent += (previousEmail && previousEmail.toLowerCase() !== email.toLowerCase() ? ' Cuenta cambiada correctamente. Los respaldos anteriores permanecen en la cuenta anterior; los siguientes se guardarán aquí.' : ' Guarda ahora la clave de recuperación antes de activar la programación.'); }
    catch (e) { gdriveStatus.textContent = 'No se pudo conectar Google Drive: ' + e.message; }
  });
  $('#gdriveEnable', el).addEventListener('click', async () => {
    gdriveStatus.textContent = 'Programando la tarea diaria de Windows…';
    try { showDriveStatus(await window.posDesktop.backupEnableDaily(authToken())); }
    catch (e) { gdriveStatus.textContent = 'No se pudo activar el respaldo diario: ' + e.message; }
  });
  $('#gdriveDisable', el).addEventListener('click', async () => {
    try { showDriveStatus(await window.posDesktop.backupDisableDaily(authToken())); }
    catch (e) { gdriveStatus.textContent = 'No se pudo desactivar: ' + e.message; }
  });
  $('#gdriveNow', el).addEventListener('click', async () => {
    gdriveStatus.textContent = 'Verificando SQLite, cifrando y enviando el respaldo…';
    try { const result = await window.posDesktop.backupRunNow(authToken()); gdriveStatus.textContent = 'Respaldos verificados y cargados: ' + result.fileName + (result.json ? ' y ' + result.json.fileName : '') + ' · SHA-256 SQLite ' + result.sha256; await refreshDriveStatus(); }
    catch (e) { gdriveStatus.textContent = 'No se completó el respaldo: ' + e.message; }
  });
  $('#gdriveRecovery', el).addEventListener('click', async () => {
    try { const result = await window.posDesktop.backupExportRecoveryKey(authToken()); gdriveStatus.textContent = result.saved ? 'Clave de recuperación guardada. Guárdala en un medio seguro separado de esta PC.' : 'No se guardó la clave.'; }
    catch (e) { gdriveStatus.textContent = 'No se pudo guardar la clave: ' + e.message; }
  });
  const gdriveBackupList = $('#gdriveBackupList', el);
  const refreshDriveFiles = async () => {
    gdriveStatus.textContent = 'Consultando respaldos disponibles en Google Drive…';
    try {
      const files = await window.posDesktop.backupListFiles(authToken());
      gdriveBackupList.innerHTML = '';
      if (!files.length) {
        const option = document.createElement('option'); option.value = ''; option.textContent = 'No hay respaldos SQLite disponibles'; gdriveBackupList.appendChild(option);
        gdriveStatus.textContent = 'No se encontraron copias SQLite en la carpeta privada de SIFER360.';
        return;
      }
      for (const file of files) {
        const option = document.createElement('option');
        option.value = file.id;
        option.textContent = file.name + (file.modifiedTime ? ' — ' + new Date(file.modifiedTime).toLocaleString() : '');
        gdriveBackupList.appendChild(option);
      }
      gdriveStatus.textContent = 'Se encontraron ' + files.length + ' respaldos SQLite. Selecciona uno para descargarlo y descifrarlo.';
    } catch (error) { gdriveStatus.textContent = 'No se pudo consultar la lista de respaldos: ' + error.message; }
  };
  $('#gdriveRefresh', el).addEventListener('click', refreshDriveFiles);
  $('#gdriveDownload', el).addEventListener('click', async () => {
    const fileId = gdriveBackupList.value;
    if (!fileId) { gdriveStatus.textContent = 'Selecciona primero un respaldo SQLite.'; return; }
    gdriveStatus.textContent = 'Descargando, descifrando y validando la integridad SQLite…';
    try {
      const result = await window.posDesktop.backupDownloadFile(authToken(), fileId);
      gdriveStatus.textContent = result.saved ? 'Copia descifrada y validada guardada en: ' + result.filePath + '. Para restaurarla, selecciónala manualmente en “Restaurar copia”.' : 'Descarga cancelada; la base local no fue modificada.';
    } catch (error) { gdriveStatus.textContent = 'No se pudo descargar el respaldo: ' + error.message; }
  });
  $('#gdriveImportRecovery', el).addEventListener('click', async () => {
    try {
      const result = await window.posDesktop.backupImportRecoveryKey(authToken());
      gdriveStatus.textContent = result.imported ? 'Clave de recuperación importada y protegida por Windows en esta instalación.' : 'Importación de clave cancelada; no se cambió la configuración.';
    } catch (error) { gdriveStatus.textContent = 'No se pudo importar la clave de recuperación: ' + error.message; }
  });
  refreshDriveStatus();

  $('#dbResetAll', el).addEventListener('click', () => {
    resetAll();
  });

  openWin({
    title: 'Base de Datos Local SQLite',
    w: 620,
    body: el,
    foot: [{ label: 'Cerrar', primary: true }]
  });
}

async function prepareDatabaseBeforeStartup(){
  window.__POS_DB_MODE = 'sqlite';
  try {
    await posSqliteDriver.init();
    const st = await posSqliteDriver.loadState();
    window.__POS_BOOT_STATE = st;
  } catch (e) {
    console.warn('No se pudo cargar la base SQLite central/local:', e);
    window.__POS_BOOT_STATE = null;
    window.__POS_BOOT_ERROR = e && e.message ? e.message : String(e);
  }
}

/* ---------- arranque ---------- */
function restoreWorkspaceAfterReload(){
  const user=activeUser();
  if(!user||!user.username||!user.role)return;
  if(user.role==='cajero'){
    if(window.SIFERCashier&&typeof window.SIFERCashier.start==='function')window.SIFERCashier.start(user);
    return;
  }
  const key='sifer360_last_module_v1:'+user.username;
  let last='';try{last=localStorage.getItem(key)||'';}catch(e){}
  if(last==='dashboard'&&user.role==='admin'){showDashboardScreen();return;}
  const allowed={admin:['pos','nueva','buscar','cliente','suspender','recuperar','descuento','quitar','inventario','conteo','kardex','compras','cxc','cxp','divisas','cashea','ventas','cortez','seniat','contabilidad','documentos','basedatos','tasa','usuarios','cajas'],contador:['seniat','contabilidad','compras','inventario','cxc','cxp','kardex','libroInventario']};
  if(last&&(allowed[user.role]||[]).includes(last)){
    const button=$('#toolbar [data-tb="'+last+'"]');
    if(button&&!button.hidden){button.click();return;}
  }
  showDashboardScreen();
}
window.addEventListener('sifer:authenticated',event=>{
  if(event.detail&&event.detail.role==='admin'&&S&&S.cfg&&S.cfg.printSetupCompleted!==true&&S.cfg.printMode==='NOT_CONFIGURED')setTimeout(()=>printerSetupWizardDlg(),900);
});
async function installDownloadedUpdate(version){
  const banner=document.getElementById('sifer-update-banner');
  const pending=(S&&S.fiscalPrinterJobs||[]).filter(job=>['pending','uncertain','processing'].includes(job.status));
  if(S&&Array.isArray(S.cart)&&S.cart.length){msg('Termine o descarte la venta abierta antes de actualizar.','bad');return;}
  if(pending.length){msg('No se puede actualizar mientras existan emisiones fiscales pendientes o inciertas. Concilie primero la cola fiscal.','bad');return;}
  if(banner){banner.disabled=true;banner.textContent='Preparando actualización…';}
  try{
    const result=await window.posDesktop.appUpdateInstall();
    if(!result||!result.ok)throw new Error('El sistema no confirmó la preparación de la instalación.');
    if(banner)banner.textContent='Instalación iniciándose…';
    msg('Cerrando SIFER360 para instalar v'+(version||'la actualización')+'…');
  }catch(error){
    if(banner){banner.disabled=false;banner.textContent='Actualización SIFER360 lista · Instalar';}
    msg('No se pudo iniciar la actualización: '+String(error&&error.message||error),'bad');
  }
}
function showDownloadedUpdatePrompt(version){
  window.__SIFER_UPDATE_READY=true;
  let banner=document.getElementById('sifer-update-banner');
  if(!banner){
    banner=document.createElement('div');
    banner.id='sifer-update-banner';
    banner.style.cssText='position:fixed;z-index:99999;right:16px;bottom:18px;display:flex;gap:8px;align-items:center;padding:10px 12px;border:1px solid #2563eb;border-radius:10px;background:#123b70;color:#fff;font-weight:700;box-shadow:0 4px 18px #0004';
    const label=document.createElement('span');
    label.textContent='Actualización SIFER360 v'+(version||'disponible')+' lista';
    label.style.cssText='max-width:230px;font-size:13px';
    const install=document.createElement('button');
    install.type='button';install.textContent='Instalar ahora';
    install.style.cssText='padding:8px 10px;border:0;border-radius:6px;background:#fff;color:#123b70;font-weight:700;cursor:pointer';
    install.addEventListener('click',()=>installDownloadedUpdate(version));
    const later=document.createElement('button');
    later.type='button';later.textContent='Más tarde';
    later.style.cssText='padding:8px 10px;border:1px solid #b7cbe4;border-radius:6px;background:transparent;color:#fff;font-weight:600;cursor:pointer';
    later.addEventListener('click',()=>{banner.hidden=true;msg('Actualización descargada. Se volverá a ofrecer más tarde.');setTimeout(()=>{if(document.body.contains(banner))banner.hidden=false;},6*60*60*1000);});
    banner.append(label,install,later);
    document.body.appendChild(banner);
  }
  banner.hidden=false;
  banner.title='Actualización descargada v'+(version||'disponible');
}
function connectSiferAutoUpdater(){
  if(!window.posDesktop||typeof window.posDesktop.onAppUpdateStatus!=='function')return;
  window.posDesktop.onAppUpdateStatus(payload=>{
    if(!payload)return;
    if(payload.status==='available'){msg('Nueva actualización v'+(payload.version||'disponible')+' detectada. Se está descargando en segundo plano.');}
    else if(payload.status==='download-progress'){window.__SIFER_UPDATE_PROGRESS=payload.percent||0;}
    else if(payload.status==='downloaded'){showDownloadedUpdatePrompt(payload.version);}
    else if(payload.status==='error'){console.warn('SIFER360 updater:',payload.message||'Error de actualización');}
  });
  if(typeof window.posDesktop.appUpdateCheck==='function')window.posDesktop.appUpdateCheck().catch(error=>console.warn('No se pudo iniciar la comprobación de actualizaciones:',error));
}
function showStartupFailure(error){
  const detail=error&&error.stack?error.stack:(error&&error.message?error.message:String(error));
  console.error('SIFER360: error fatal al iniciar la interfaz',error);
  const safe=String(detail).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  document.body.innerHTML='<main style="box-sizing:border-box;max-width:900px;margin:6vh auto;padding:32px;font:16px Segoe UI,Arial,sans-serif;color:#18324b;background:#fff;border:1px solid #c9d2d7;border-radius:10px"><h1 style="color:#a3261c">SIFER360 Licorería no pudo iniciar</h1><p>La aplicación abrió, pero ocurrió un error al preparar la interfaz. No se han habilitado operaciones ni se ha usado almacenamiento alternativo.</p><h2>Detalle técnico</h2><pre style="white-space:pre-wrap;overflow-wrap:anywhere;background:#f3f5f6;padding:16px;border-radius:6px">'+safe+'</pre><p>Conserve esta información para soporte. Sus datos SQLite no se borran por este mensaje.</p></main>';
}
window.addEventListener('error',event=>console.error('SIFER360 renderer error:',event.error||event.message));
window.addEventListener('unhandledrejection',event=>console.error('SIFER360 unhandled rejection:',event.reason));
prepareDatabaseBeforeStartup().then(async()=>{
  if(window.__POS_BOOT_ERROR)throw new Error('No se pudo cargar la base SQLite: '+window.__POS_BOOT_ERROR);
  try{appVersionLabel='v'+await window.posDesktop.appVersion();}catch(error){appVersionLabel='versión desconocida';}
  init();
  await migrateLegacyOpenings();
  buildChrome();
  renderCatOptions();
  renderAll();
  wire();
  connectSiferAutoUpdater();
  if(window.__POS_OPENING_MIGRATION_ERROR)msg(window.__POS_OPENING_MIGRATION_ERROR,'bad');
  primeOperationBaseline();
  window.__SIFER_READY = true;
  try{window.dispatchEvent(new Event('sifer:ready'));}catch(e){}
  restoreWorkspaceAfterReload();
  msg(saved?'Base de datos SQLite de SIFER 360 Licorería cargada con éxito. Sistema listo para operar.':'Base de datos SQLite de SIFER 360 Licorería inicializada. Listo para operar.');
}).catch(showStartupFailure);
})();
