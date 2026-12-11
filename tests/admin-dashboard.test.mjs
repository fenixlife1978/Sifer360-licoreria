import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const main = readFileSync(new URL('../public/main.js', import.meta.url), 'utf8');
const access = readFileSync(new URL('../public/access.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
const accessCss = readFileSync(new URL('../public/access.css', import.meta.url), 'utf8');
const preload = readFileSync(new URL('../electron/preload.cjs', import.meta.url), 'utf8');
const electronMain = readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
const dashboard = main.slice(main.indexOf('function showDashboardScreen(){'), main.indexOf('function usersManagementDlg', main.indexOf('function showDashboardScreen(){')));

test('admin login opens business dashboard and header can return to it', () => {
  assert.ok(access.includes("function renderDashboard(u){"));
  assert.ok(access.includes("if(u.role==='admin'){document.body.classList.remove('sa-locked')"));
  assert.ok(access.includes("window.SIFERDashboard.show()"));
  assert.ok(access.includes("dispatchEvent(new CustomEvent('sifer:authenticated'"));
  assert.ok(html.includes('id="adminDashboard"'));
  assert.ok(html.includes('id="btnDashboard"'));
  assert.ok(main.includes("window.SIFERDashboard={show:showDashboardScreen"));
  assert.ok(main.includes("dashboardButton.addEventListener('click',()=>showDashboardScreen())"));
});

test('login form remains writable and restores cursor focus after logout shell recreation', () => {
  assert.ok(access.includes("function renderLogin(error='')"));
  assert.ok(access.includes("const loginUserField=$('#sa-user')"));
  assert.ok(access.includes("field.disabled=false;field.readOnly=false"));
  assert.ok(access.includes("loginUserField.focus({preventScroll:true})"));
  assert.ok(access.includes("loginUserField.setSelectionRange"));
  assert.ok(access.includes("function logout(){"));
  assert.ok(access.includes("const old=$('#sifer-access');if(old)old.remove();"));
  assert.ok(access.includes("shell();"));
  assert.ok(access.includes("document.body.classList.add('sa-locked');"));
  assert.ok(access.includes("appRoot.inert=true;appRoot.setAttribute('inert','');appRoot.style.pointerEvents='none';"));
  assert.ok(accessCss.includes("z-index: 99999"));
  assert.ok(accessCss.includes("pointer-events: auto !important"));
});

test('login recovers keyboard focus after Electron window regains focus without stealing an active field', () => {
  assert.match(access, /Electron puede devolver el foco nativo a la ventana/);
  assert.match(access, /window\.addEventListener\('focus',restoreLoginFocus\)/);
  assert.match(access, /if\(active===user\|\|active===password\)return/);
  assert.match(access, /requestAnimationFrame\(\(\)=>\{if\(user\.isConnected&&document\.body\.classList\.contains\('sa-locked'\)\)/);
  assert.match(access, /user\.setSelectionRange\(user\.value\.length,user\.value\.length\)/);
});

test('Electron native focus restoration is safely exposed and wired to login-only recovery', () => {
  assert.match(preload, /onWindowFocusRestored: callback =>/);
  assert.match(preload, /ipcRenderer\.on\('sifer-window:focus-restored', listener\)/);
  assert.match(electronMain, /win\.on\('focus', \(\) =>/);
  assert.match(electronMain, /win\.webContents\.send\('sifer-window:focus-restored'\)/);
  assert.match(access, /window\.posDesktop\.onWindowFocusRestored\(restoreLoginFocus\)/);
  assert.match(access, /if\(!document\.body\.classList\.contains\('sa-locked'\)\)return/);
});

test('dashboard contains requested commercial and financial KPIs', () => {
  assert.match(dashboard, /Ventas del día/);
  assert.match(dashboard, /Ventas del mes/);
  assert.match(dashboard, /Total CxC pendiente/);
  assert.match(dashboard, /Total CxP pendiente/);
  assert.match(dashboard, /Artículos en inventario/);
  assert.match(dashboard, /Unidades en existencia/);
  assert.match(dashboard, /Últimas 5 ventas/);
  assert.match(dashboard, /Últimas 5 compras/);
});

test('dashboard shows latest five transactions and a dimensional payment-method chart, without shortcut buttons', () => {
  assert.match(dashboard, /slice\(0,5\)/);
  assert.match(dashboard, /dash-pie-3d/);
  assert.match(dashboard, /Ventas de hoy por método de pago/);
  assert.doesNotMatch(dashboard, /dash-shortcut|data-dash-action|dash-head-actions/);
  assert.match(css, /\.dash-pie-3d/);
  assert.match(css, /\.dash-table/);
});

test('administrator has user and cashbox management modules in the toolbar', () => {
  assert.match(main, /\['usuarios','Usuarios'/);
  assert.match(main, /\['cajas','Gestión cajas'/);
  assert.match(access, /admin:\[[^\]]*'usuarios','cajas'/);
  assert.match(main, /function usersManagementDlg\(/);
  assert.match(main, /function cashboxesManagementDlg\(/);
  assert.match(access, /getUsers:\(\)=>usersCache\.slice\(\),/);
  assert.match(access, /saveUser:async user=>/);
  assert.match(access, /deleteUser:async username=>/);
});

test('cashiers and administrators cannot share a box assignment; admins need an assigned and open box to charge', () => {
  assert.match(main, /if\(loginUser\.role==='admin'\)\{[\s\S]{0,250}currentCaja\(\)==='SIN-ASIGNAR'/);
  assert.match(main, /Abra primero el turno de su caja desde Reporte Z antes de cobrar/);
  assert.match(main, /No se puede deshabilitar una caja con turno abierto/);
});

test('every user can end the session from the shared top header', () => {
  assert.match(html, /id="btnLogout"[^>]*>⇥ Cerrar sesión/);
  assert.match(main, /const logoutButton=\$\('#btnLogout'\);if\(logoutButton\)logoutButton\.addEventListener\('click'/);
  assert.match(access, /function logout\(\)/);
});

test('dashboard and management layouts are responsive', () => {
  assert.match(css, /\.main\.dashboard-mode\{display:block;overflow:auto/);
  assert.match(css, /@media\(max-width:900px\)\{\.dash-kpis/);
  assert.match(css, /@media\(max-width:560px\)\{\.dash-pie-layout/);
  assert.match(main, /function showDashboardScreen\(\)/);
});

test('the liquor-store build contains no automotive master catalog or OEM form fields', () => {
  assert.doesNotMatch(main, /CATÁLOGO MAESTRO AUTOMOTRIZ|MASTER_CURATED_CATALOG|AUTO_MODELS_MATRIX|VERIFIED_OEM_MAP|masterCatalogBrowserDlg|btnMasterCat|pfOem|Código OEM/);
  assert.match(main, /products:\[\]/);
  assert.match(main, /sales:\[\],held:\[\],purchases:\[\],returns:\[\],fiscalInventory:\{version:1,balances:\{\},movements:\[\]\},cxc:\[\],cxp:\[\]/);
  assert.match(main, /Bebidas alcohólicas/);
  assert.match(main, /Botella 750 ml/);
  assert.match(main, /Contenido neto \(ml\)/);
  assert.match(main, /Graduación alcohólica \(% vol\.\)/);
  assert.match(main, /SKU Automático/);
  assert.doesNotMatch(main, /seedSalesSpec|p1Lines|CXC-0001|LIC00001|7501001/);
});


test('CASHEA initial payment can be split across several real payment methods', () => {
  const assistant = main.slice(main.indexOf('function casheaPaymentAssistantDlg'), main.indexOf('function casheaSimulatorDlg'));
  assert.match(assistant, /Distribución del pago inicial entre varios métodos/);
  assert.match(assistant, /data-csh-initial-method/);
  assert.match(assistant, /initialPayments\.push\(\{id:m\.id,name:m\.name,cur:m\.cur,amount,ref\}\)/);
  assert.match(assistant, /Math\.abs\(r2\(paidInitialUsd-inicialUsd\)\)>0\.01/);
  assert.doesNotMatch(assistant, /initialNeedsRef|cshInitRef/);
  assert.match(assistant, /if\(!token\)/);
  assert.match(main, /draftNow\.refs=\{cashea:cData\.aprobacion\}/);
  assert.match(main, /\(cData\.initialPayments\|\|\[\]\)\.forEach\(p=>\{draftNow\.amts\[p\.id\]=p\.amount;if\(p\.ref\)draftNow\.refs\[p\.id\]=p\.ref;\}\)/);
});

test('admin POS button opens mandatory opening dialog and logout is visible and wired', () => {
  assert.match(main, /\['pos','POS','',openCashboxDlg\]/);
  assert.match(main, /function openCashboxDlg\(/);
  assert.match(main, /function adminCajaRequiredDlg\(/);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="btnLogout"/);
  assert.match(main, /const logoutButton=\$\('#btnLogout'\);if\(logoutButton\)logoutButton\.addEventListener\('click'/);
  assert.match(access, /async function logout\(\)\{[\s\S]*?clearSession\(\)/);
});


test('finalizar venta muestra un modal centrado con vuelto o VENTA FINALIZADA y permite abrir el ticket', () => {
  assert.match(main, /function showSaleCompletion\(sale\)/);
  const fn = main.slice(main.indexOf('function showSaleCompletion(sale)'), main.indexOf('function finalize(st,amts,isCred,cDays,refs,payEl)'));
  assert.match(fn, /change>=0\.01/);
  assert.match(fn, /VUELTO A ENTREGAR/);
  assert.match(fn, /VENTA FINALIZADA/);
  assert.match(fn, /usd\(change\)/);
  assert.match(fn, /bsf\(r2\(change\*rate\)\)/);
  assert.match(fn, /w:390/);
  assert.match(fn, /Ver \/ imprimir ticket/);
  assert.match(main, /const persisted=await save\(\);if\(!persisted\|\|!persisted\.ok\)[\s\S]{0,500}renderAll\(\);[\s\S]{0,250}showSaleCompletion\(sale\);/);
  assert.match(css, /\.sale-completion\{display:flex;flex-direction:column;align-items:center;text-align:center/);
});


test('fiscal purchase book records real supplier documents, invoice date and line-level VAT rates without fabricated fields', () => {
  assert.match(main, /let pLines=\[\];/);
  assert.match(main, /Nº de factura del proveedor \*/);
  assert.match(main, /id="cpCtrl"/);
  assert.match(main, /id="cpDate" type="date"/);
  assert.match(main, /const docDateTs=docDate\?parseIsoD\(docDate\):0/);
  assert.match(main, /data-cpf="taxRate"/);
  assert.match(main, /Numero_Control_Proveedor/);
  assert.match(main, /Credito_Fiscal_8_Bs/);
  assert.match(main, /Credito_Fiscal_16_Bs/);
  assert.match(main, /Credito_Fiscal_31_Bs/);
  assert.doesNotMatch(main, /p\.ctrlProv\|\|\('00-'\+pad\(p\.no\+4400,8\)\)/);
  assert.doesNotMatch(main, /p\.retIvaDoc\|\|\('202610'\+pad\(idx\+41,8\)\)/);
  assert.doesNotMatch(main, /esc\(r\.estado\|\|'Registro histórico: revisar'\)/);
});

test('fiscal module expands the existing inventory book with distinct views and export/print', () => {
  assert.match(main, /data-tab="inventario">Libro de Inventario/);
  assert.match(main, /const drawInventario=\(\)=>/);
  for (const view of ['existencias','kardex','entradas','vennif','mercantil']) assert.ok(main.includes("'"+view+"'"), view);
  assert.match(main, /Kardex cronológico reutilizando los eventos existentes/);
  assert.match(main, /Registro auxiliar por artículo, tipo y período/);
  assert.match(main, /VISTA PREPARATORIA DE INVENTARIO MERCANTIL/);
  assert.match(main, /id==='btnExpInv'/);
  assert.match(main, /id==='btnPrintInv'/);
  assert.match(main, /Movimientos_Mercancia_SIFER_/);
  assert.match(main, /No se fabrican saldos históricos/);
});

test('main POS script parses and no longer references removed purchase IVA toggle state', () => {
  assert.doesNotThrow(() => new vm.Script(main, { filename: 'public/main.js' }));
  assert.doesNotMatch(main, /applyIva/);
  assert.match(main, /id="fPctRet"/);
  assert.match(main, /75 % del IVA \(referencial\)/);
  assert.match(main, /100 % del IVA \(referencial\)/);
  assert.doesNotMatch(main, /S\.cfg\.retIslrHabilitada=\$\('#fRetIslr',el\)\.checked===true/);
  assert.match(main, /const persisted=await save\(\);if\(!persisted\|\|!persisted\.ok\)/);
});

test('inventario integra el costo promedio ponderado y valoriza las existencias con CPP', () => {
  const inventory = main.slice(main.indexOf('function inventoryDlg(){'), main.indexOf('/* ---------- MÓDULO DE COMPRAS', main.indexOf('function inventoryDlg(){')));
  assert.match(inventory, /CPP unit\. US\$/);
  assert.match(inventory, /Valor inventario US\$/);
  assert.match(inventory, /Valor inventario a CPP/);
  assert.match(inventory, /Math\.max\(0,p\.stock\)\*Math\.max\(0,p\.cost\)/);
  assert.doesNotMatch(inventory, /data-f="cost"/);
  assert.match(main, /function calcWeightedPurchaseCost\(currentStock,currentCost,receivedQty,receivedCost\)/);
  assert.match(main, /const nextCost=calcWeightedPurchaseCost\(p\.stock,p\.cost,l\.qty,l\.cost\)/);
});

test('compras acepta y conserva hasta ocho decimales en costos, precios, subtotales, IVA, total y CPP', () => {
  assert.match(main, /const r8=n=>Math\.round\(\(n\+Number\.EPSILON\)\*1e8\)\/1e8/);
  assert.match(main, /const nf8=n=>[\s\S]*?toFixed\(8\)/);
  const comprasStart = main.indexOf('function comprasDlg(initialTab)');
  const compras = main.slice(comprasStart, main.indexOf('\nfunction cxcDlg', comprasStart));
  assert.match(compras, /data-cpf="cost"[^>]*required value="\'\+\(l\.cost===null\?\'\':nf8\(l\.cost\)\)/);
  assert.match(compras, /data-cpf="price" value="\'\+nf8\(l\.price\)/);
  assert.match(compras, /const base=r8\(pLines\.reduce/);
  assert.match(compras, /const iva=docType==='FACTURA_FISCAL'\?r8\(pLines\.reduce/);
  assert.match(compras, /const tot=r8\(base\+iva\)/);
  assert.match(compras, /if\(t\.dataset\.cpf==='cost'\)\{const cost=pnZero\(t\.value\);l\.cost=cost===null\?null:r8\(cost\);l\.costEdited=true;\}/);
  assert.match(compras, /const projectedCost=calcWeightedPurchaseCost\(stock,p\.cost,l\.qty,l\.cost\)/);
  assert.match(main, /nf8\(p\.cost\)/);
});


test('CxP conserva precisión interna y muestra importes con dos decimales; mantiene historial al anular', () => {
  const purchaseStart = main.indexOf('const renderPurchaseHist=v=>{');
  const purchaseEnd = main.indexOf('const renderSuppliersTab=v=>', purchaseStart);
  const purchaseHistory = main.slice(purchaseStart, purchaseEnd);
  assert.match(purchaseHistory, /const payable=r8\(c\.payableTotal===undefined/);
  assert.match(purchaseHistory, /const paidTotal=r8\(Number\(c\.paid\|\|0\)\)/);
  assert.match(purchaseHistory, /Retenciones US\$/);
  assert.match(purchaseHistory, /Pagado US\$/);
  assert.match(purchaseHistory, /nf\(c\.total\)/);
  assert.match(purchaseHistory, /nf\(pend\)/);
  assert.match(purchaseHistory, /x\.void=true;x\.voidedAt=Date\.now\(\)/);
  assert.match(purchaseHistory, /Anulada junto con compra COM-/);

  const cxpStart = main.indexOf('function cxpDlg(selId){');
  const cxpEnd = main.indexOf('function newCxpManualDlg(){', cxpStart);
  const cxp = main.slice(cxpStart, cxpEnd);
  assert.match(cxp, /const bal=r8\(Math\.max\(0,Number\(item\.total\|\|0\)-Number\(item\.paid\|\|0\)\)\)/);
  assert.match(cxp, /item\.paid=r8\(Math\.min\(Number\(item\.total\)\|\|0/);
  assert.match(cxp, /nf\(p\.amountUsd\)/);
  assert.match(cxp, /if\(rawAmt-bal>0\.00000001\)/);
  assert.match(cxp, /mixState\[mid\]\.usd=r8\(b\/rate\)/);
});

test('Corte Z consolida ventas por SKU/código y ajustes de inventario positivos y negativos', () => {
  assert.match(main, /const getProductSales=\(sales\)=>/);
  assert.match(main, /productSales:getProductSales\(sales\)/);
  assert.ok(main.includes("inventoryAdjustments:getInventoryAdjustments(shiftStart(),Date.now(),box)"));
  assert.match(main, /CONSOLIDADO DE PRODUCTOS VENDIDOS · SKU \/ CÓDIGO \/ CANTIDAD/);
  assert.match(main, /AJUSTES DE INVENTARIO · POSITIVOS \(\+\) Y NEGATIVOS/);
  assert.match(main, /Number\(a\.sign\)>0\?/);
  assert.ok(main.includes("cashbox:ev.cashbox||currentCaja()"));
  assert.ok(main.includes("String(k.cashbox||'')===String(box||'')"));
  assert.ok(main.includes("getInventoryAdjustments(shiftStart(),now,box)"));
  assert.ok(main.includes("function zNormalizeMethod(value)"));
  assert.ok(main.includes("function zAddLedgerPayment(out,payment,kind)"));
  assert.ok(main.includes("(!payment.cashbox||String(payment.cashbox)===String(box))"));
  assert.ok(main.includes("if(!sameBox(item,p)||!inPeriod(p.ts))return;"));
  assert.ok(main.includes("out.cashOutUsd=r2(out.cashOutUsd+Number(p.amountUsd||0))"));
  assert.ok(main.includes("out.cashOutBs=r2(out.cashOutBs+Number(p.amountBs||0))"));
  assert.ok(main.includes("function zPayTotals(sales,start,end,box)"));
  assert.ok(main.includes("!inPeriod(p.ts)"));
  assert.ok(main.includes("payments:zPayTotals(sales,shiftStart(),now,box)"));
  assert.ok(main.includes("payments:zPayTotals(sales,shiftStart(),Date.now(),box)"));
  assert.ok(main.includes("const cxpPurchaseKeys=new Set"));
  assert.ok(main.includes("if(cxpPurchaseKeys.has(String(p.cashbox)+'|'+String(p.no)))return;"));
  assert.ok(main.includes("if(method&&method.id==='efUSD')out.cashOutUsd=r2(out.cashOutUsd+Number(p.paid||0))"));
  assert.ok(main.includes("if(method&&method.id==='efBs')out.cashOutBs=r2(out.cashOutBs+Number(p.paid||0)*Number(p.rate||S.cfg.rate||1))"));
  assert.ok(main.includes("const inShift=ts=>Number(ts)>=openedAt&&Number(ts)<=Date.now()"));
  assert.ok(main.includes("(p.cashbox&&String(p.cashbox)!==box)||!inShift(p.ts)"));
  assert.ok(main.includes("p.void||!inShift(p.ts)||Number(p.paid||0)<=0"));
});

test('compras muestra precio anterior por proveedor y permite editar nuevo precio unitario', () => {
  const comprasStart = main.indexOf('function comprasDlg(initialTab)');
  const compras = main.slice(comprasStart, main.indexOf('\nfunction cxcDlg', comprasStart));
  assert.match(main, /function getLastSupplierPurchaseCost\(purchases, code, supplierRif\)/);
  assert.match(compras, /Último precio de este proveedor \(sin IVA\) US\$/);
  assert.match(compras, /Nuevo precio unitario de compra \(sin IVA\) US\$/);
  assert.match(compras, /data-cpf="cost" aria-label="Nuevo precio unitario de compra sin IVA US\$"/);
  assert.match(compras, /if\(t\.id==='cpSup'\)\{supIdx=\+t\.value;pLines\.forEach\(line=>\{line\.costEdited=false;/);
  assert.match(compras, /const last=getLastPurchaseCost\(line\.code\),product=prod\(line\.code\);line\.cost=last===null\?Number\(product&&product\.cost\|\|0\):last;/);
});

test('POS dialog keeps editable fields interactive and restores focus without unlocking derived fields', () => {
  const openWin = main.slice(main.indexOf('function openWin(o){'), main.indexOf('function closeWin(silent)'));
  assert.match(openWin, /document\.body\.appendChild\(bd\)/);
  assert.match(openWin, /input:not\(\[readonly\]\),select/);
  assert.match(openWin, /f\.focus\(\)/);
  assert.match(openWin, /El backdrop ya bloquea la interacción con el POS/);
  assert.match(openWin, /if\(appRoot\)appRoot\.inert=false/);
  assert.match(openWin, /if\(appRoot\)\{appRoot\.removeAttribute\('inert'\)/);
  assert.match(openWin, /if\(appRoot\.style\.pointerEvents==='none'\)appRoot\.style\.pointerEvents='auto'/);
  assert.match(openWin, /bd\.inert=false;bd\.removeAttribute\('inert'\)/);
  assert.doesNotMatch(openWin, /querySelectorAll\('input'\).*disabled=false/);
  assert.match(main, /if\(\/INPUT\|SELECT\|TEXTAREA\/\.test\(tag\)\)return/);
  assert.match(main, /input:not\(\[readonly\]\)/);
});


test('la gestión de usuarios confirma el guardado en SQLite y permite compartir caja entre usuarios', () => {
  const start = main.indexOf('function usersManagementDlg');
  const end = main.indexOf('function cashboxesManagementDlg', start);
  const users = main.slice(start, end);
  assert.match(users, /id="uaSave" type="button"/);
  assert.match(users, /role="status" aria-live="polite"/);
  assert.match(users, /await window\.SIFERAccess\.saveUser\(/);
  assert.match(users, /await window\.SIFERAccess\.refreshUsers\(\)/);
  assert.match(users, /Usuario .*guardado y verificado en SQLite/);
  assert.doesNotMatch(users, /ya está asignada a otro usuario/);
});

test('ajustes de inventario incluyen entrada, salida, colaboración, consumo propio y donación con motivo obligatorio editable', () => {
  const start = main.indexOf('function inventoryAdjustmentDlg()');
  const end = main.indexOf('function conteoDlg(', start);
  const adjustment = main.slice(start, end);
  for (const concept of ['ENTRADA_AJUSTE','SALIDA_AJUSTE','COLABORACION','CONSUMO_PROPIO','DONACION']) assert.ok(adjustment.includes(concept), 'Falta concepto '+concept);
  assert.match(adjustment, /textarea class="fld" id="ixReason"[^>]*maxlength="500"/);
  assert.match(adjustment, /if\(!reason\)\{msg\('El motivo\/detalle editable es obligatorio\.'/);
  assert.match(adjustment, /const doc='AJU-'/);\n  assert.match(adjustment, /addKardex\(\{ts,code:p\.code,type:concept,dir,doc,party:/);
  assert.match(adjustment, /SQLite no confirmó el ajuste/);
});

test('SQLite permite crear varios usuarios y actualizar sin duplicar por capitalización; solo admin y cajero', () => {
  const saveStart = electronMain.indexOf("ipcMain.handle('auth:save-user'");
  const saveEnd = electronMain.indexOf("ipcMain.handle('auth:delete-user'", saveStart);
  const save = electronMain.slice(saveStart, saveEnd);
  assert.match(save, /\['admin','cajero'\]/);
  assert.match(save, /SELECT username,password_hash FROM app_users WHERE username=\? COLLATE NOCASE/);
  assert.match(save, /const canonicalUsername = existing \? existing\.username : username/);
  assert.match(save, /UPDATE app_users SET name=\?,role=\?,cashbox=\?,password_hash=\?,active=1,updated_at=CURRENT_TIMESTAMP WHERE username=\?/);
  assert.match(save, /else run\('INSERT INTO app_users\(username,name,role,cashbox,password_hash,active\) VALUES\(\?,\?,\?,\?,\?,1\)'/);
  assert.doesNotMatch(save, /ON CONFLICT\(username\) DO UPDATE/);
  assert.match(save, /username\.toLowerCase\(\) === actor\.username\.toLowerCase\(\) && role !== 'admin'/);
  assert.match(electronMain, /role TEXT NOT NULL CHECK \(role IN \('admin','cajero'\)\)/);
  assert.match(electronMain, /UPDATE app_users SET active=0,updated_at=CURRENT_TIMESTAMP WHERE role NOT IN \('admin','cajero'\)/);
});
