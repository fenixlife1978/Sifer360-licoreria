const { app, BrowserWindow, Menu, ipcMain, dialog, safeStorage, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const dgram = require('dgram');
const os = require('os');
const crypto = require('crypto');
const { createDurableOutbox } = require('./lan-outbox.cjs');
const { ensureServerCertificate, createPinnedAgent, retrievePeerCertificate, verifyFingerprint } = require('./lan-tls.cjs');
const { applyIncomingEvents } = require('./lan-event-store.cjs');
const { mergeStateRecords } = require('./lan-state-merge.cjs');
const { openOrRecoverDatabase } = require('./sqlite-recovery.cjs');
const { isLanAddress, assertLanHost } = require('./lan-address.cjs');
const { hasValidBearerToken } = require('./lan-auth.cjs');
const { allocateCashboxSequence: allocateCashboxSequenceDurable } = require('./cashbox-sequence.cjs');
const { getCashboxSequenceMinimum } = require('./cashbox-sequence-minimum.cjs');
const { migrateCashboxSequenceCategories } = require('./cashbox-sequence-migration.cjs');
const { createPasswordHash, verifyPassword, normalizeLegacyUser, publicUser } = require('./auth-credentials.cjs');
const FiscalPrinterManager = require('./fiscal-printer-manager.cjs');
const FiscalAutoSetup = require('./fiscal-auto-setup-service.cjs');
const { createGoogleDriveBackup } = require('./google-drive-backup.cjs');
const { sqliteDatabaseToJson } = require('./sqlite-json-export.cjs');
const { createLegacyBackupTaskRetirer } = require('./legacy-backup-task.cjs');
const PrinterManager = require('./printer-manager.cjs');
const { createFiscalNetworkQueue } = require('./fiscal-network-queue.cjs');
const { createLicensing } = require('./licensing.cjs');
const { autoUpdater } = require('electron-updater');
const legacyBackupTaskRetirer = createLegacyBackupTaskRetirer();
let fiscalNetworkQueue = null;
let fiscalNetworkQueueRecovered = false;
let licensing = null;
let updateDownloaded = false;
let updateCheckTimer = null;
let googleDriveBackup = null;
let scheduledBackupRunning = false;
let pendingScheduledBackup = false;
autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.allowPrerelease = false;
autoUpdater.logger = console;
function broadcastAppUpdate(status, details = {}) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('app-update:status', { status, ...details });
  }
}
autoUpdater.on('checking-for-update', () => broadcastAppUpdate('checking'));
autoUpdater.on('update-available', info => broadcastAppUpdate('available', { version: info.version, releaseNotes: info.releaseNotes || '' }));
autoUpdater.on('update-not-available', info => broadcastAppUpdate('not-available', { version: info.version }));
autoUpdater.on('download-progress', progress => broadcastAppUpdate('download-progress', { percent: Math.round(progress.percent || 0), transferred: progress.transferred, total: progress.total }));
autoUpdater.on('update-downloaded', info => { updateDownloaded = true; broadcastAppUpdate('downloaded', { version: info.version, releaseNotes: info.releaseNotes || '' }); });
autoUpdater.on('error', error => broadcastAppUpdate('error', { message: String(error && error.message || error).slice(0, 500) }));
const authSessions = new Map();
const loginAttempts = new Map();
const initSqlJs = require('sql.js');

let db;
let SqlDatabase;
let dbConfigPath;
let databaseMode = 'sqlite';
let saveTimer;
let networkServer = null;
let discoveryServer = null;
const DISCOVERY_PORT = 38761;
function stopDiscoveryServer() { if (discoveryServer) { try { discoveryServer.close(); } catch {} discoveryServer = null; } }
function startDiscoveryServer() {
  stopDiscoveryServer();
  discoveryServer = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  discoveryServer.on('message', (message, remote) => {
    try {
      const packet = JSON.parse(message.toString('utf8'));
      if (packet.type !== 'SIFER360_DISCOVER_V1' || !networkServer || networkConfig.role !== 'server') return;
      const response = Buffer.from(JSON.stringify({ type: 'SIFER360_SERVER_V1', deviceId: networkConfig.deviceId, port: networkConfig.port, name: os.hostname(), addresses: localAddresses(), tlsFingerprint: networkConfig.tlsFingerprint }));
      discoveryServer.send(response, remote.port, remote.address, () => {});
    } catch {}
  });
  discoveryServer.on('error', () => stopDiscoveryServer());
  discoveryServer.bind(DISCOVERY_PORT, '0.0.0.0', () => { try { discoveryServer.setBroadcast(true); } catch {} });
}
async function discoverLanServers(timeoutMs = 2500) {
  return new Promise(resolve => {
    const socket = dgram.createSocket('udp4');
    const found = new Map();
    let done = false;
    const finish = () => { if (done) return; done = true; try { socket.close(); } catch {} resolve([...found.values()]); };
    socket.on('message', (message, remote) => {
      try {
        const data = JSON.parse(message.toString('utf8'));
        if (data.type !== 'SIFER360_SERVER_V1' || !Number(data.port)) return;
        const ips = Array.isArray(data.addresses) ? data.addresses : [];
        const host = ips.includes(remote.address) ? remote.address : (ips[0] || remote.address);
        found.set(data.deviceId || host, { host, port: Number(data.port), name: data.name || 'SIFER360', deviceId: data.deviceId, addresses: ips, tlsFingerprint: data.tlsFingerprint || '' });
      } catch {}
    });
    socket.on('error', finish);
    socket.bind(0, '0.0.0.0', () => {
      try { socket.setBroadcast(true); socket.send(Buffer.from(JSON.stringify({ type: 'SIFER360_DISCOVER_V1' })), DISCOVERY_PORT, '255.255.255.255'); } catch {}
      setTimeout(finish, Math.max(500, Math.min(8000, Number(timeoutMs) || 2500))).unref?.();
    });
  });
}
let networkConfig = { role: 'standalone', host: '', port: 38760, token: '', deviceId: '' };
let networkConfigPath;
let priorUserDataDetected = false;
let clientOutbox = null;
const MAX_SYNC_BODY = 8 * 1024 * 1024;
function readNetworkConfig() {
  const userDataDirectory = app.getPath('userData');
  networkConfigPath = path.join(userDataDirectory, 'network-mode.json');
  const databaseFile = userDbPath();
  // Se detecta el estado previo antes de crear network-mode.json en una instalación nueva.
  // Si una instalación existente perdió tanto la base principal como su .bak, nunca se crea una SQLite vacía.
  priorUserDataDetected = [
    networkConfigPath,
    path.join(userDataDirectory, 'database-mode.json'),
    databaseFile,
    databaseFile + '.bak',
    path.join(userDataDirectory, 'update-backups')
  ].some(candidate => fs.existsSync(candidate));
  if (fs.existsSync(networkConfigPath)) {
    try {
      const stored = JSON.parse(fs.readFileSync(networkConfigPath, 'utf8'));
      if (stored.tokenEncrypted) {
        if (!safeStorage.isEncryptionAvailable()) throw new Error('El cifrado seguro del sistema operativo no está disponible para abrir la clave LAN.');
        stored.token = safeStorage.decryptString(Buffer.from(stored.tokenEncrypted, 'base64'));
        delete stored.tokenEncrypted;
      }
      networkConfig = { ...networkConfig, ...stored };
    } catch (error) { throw new Error('La configuración LAN está dañada o no se pudo descifrar; no se reemplazará automáticamente. ' + (error.message || String(error))); }
  }
  if (!networkConfig.deviceId) networkConfig.deviceId = crypto.randomUUID();
  if (!networkConfig.token) networkConfig.token = crypto.randomBytes(24).toString('hex');
  clientOutbox = createDurableOutbox({ directory: app.getPath('userData'), deviceId: networkConfig.deviceId });
  saveNetworkConfig();
}
function saveNetworkConfig() {
  if (!networkConfigPath) throw new Error('No se ha inicializado la ruta de configuración LAN.');
  const temporary = networkConfigPath + '.tmp';
  let fd;
  try {
    const stored = { ...networkConfig };
    if (stored.token) {
      if (safeStorage.isEncryptionAvailable()) {
        stored.tokenEncrypted = safeStorage.encryptString(stored.token).toString('base64');
        delete stored.token;
      } else if (networkConfig.role === 'server' || networkConfig.role === 'client') {
        throw new Error('El cifrado seguro del sistema operativo no está disponible; no se guardará la clave LAN en texto claro. Configure el llavero del sistema para usar la red local en este equipo.');
      } else {
        // Instalación de una sola caja sin llavero del sistema: no hay secreto que
        // persistir. La clave LAN permanece solo en memoria y se generará de nuevo
        // al reiniciar; activar servidor o cliente en este equipo sigue bloqueado.
        delete stored.token;
      }
    }
    fd = fs.openSync(temporary, 'w', 0o600);
    fs.writeFileSync(fd, JSON.stringify(stored, null, 2), 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(temporary, networkConfigPath);
  } catch (error) {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch {} }
    try { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); } catch {}
    throw new Error('No se pudo guardar de forma durable la configuración LAN; no se confirma el cambio. ' + (error.message || String(error)));
  }
}
function localAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const item of (list || [])) if (item.family === 'IPv4' && !item.internal) out.push(item.address);
  return out;
}

function normalizeLanPort(value) {
  const port = Number(value || 38760);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('El puerto LAN debe ser un entero entre 1024 y 65535.');
  return port;
}
function sendJson(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': 'null' }); res.end(JSON.stringify(data)); }
function readBody(req) { return new Promise((resolve, reject) => { let raw = ''; let receivedBytes = 0; let rejected = false; req.on('data', chunk => { receivedBytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk)); if (receivedBytes > MAX_SYNC_BODY) { rejected = true; reject(new Error('La carga de sincronización excede 8 MB.')); req.destroy(); return; } raw += chunk; }); req.on('end', () => { if (rejected) return; try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('JSON inválido.')); } }); req.on('error', error => { if (!rejected) reject(error); }); }); }
function statePayloadHash(payload) { return crypto.createHash('sha256').update(String(payload || '')).digest('hex'); }
function userDbPath() {
  return path.join(app.getPath('userData'), 'sifer360-licoreria.sqlite');
}
function databaseIntegrityStatus(database) {
  try {
    const result = database.exec('PRAGMA integrity_check');
    return result[0] && result[0].values[0] ? String(result[0].values[0][0]) : 'sin resultado';
  } catch (error) {
    return 'error: ' + (error && error.message ? error.message : String(error));
  }
}
async function runScheduledGoogleDriveBackup() {
  if (networkConfig.role === 'client') throw new Error('Los clientes LAN no generan respaldos: la única SQLite está en el servidor.');
  if (!db || !googleDriveBackup) { pendingScheduledBackup = true; return false; }
  if (scheduledBackupRunning) return false;
  scheduledBackupRunning = true;
  try {
    const integrity = databaseIntegrityStatus(db);
    if (integrity !== 'ok') throw new Error('SQLite no superó integrity_check; no se enviará ningún respaldo: ' + integrity);
    await googleDriveBackup.runBackup(Buffer.from(db.export()), { manual:false, jsonBytes:sqliteDatabaseToJson(db) });
    return true;
  } finally {
    scheduledBackupRunning = false;
  }
}
function restoreDatabaseSnapshot(snapshot) {
  if (!SqlDatabase || !snapshot) throw new Error('No se pudo restaurar la instantánea de SQLite.');
  try { if (db) db.close(); } catch {}
  db = new SqlDatabase(snapshot);
  const integrity = databaseIntegrityStatus(db);
  if (integrity !== 'ok') throw new Error('La instantánea restaurada no superó integrity_check: ' + integrity);
}
function writeDurableFile(file, data) {
  let fd;
  try {
    fd = fs.openSync(file, 'w', 0o600);
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
function persistDb() {
  if (!db) return;
  const integrity = databaseIntegrityStatus(db);
  if (integrity !== 'ok') throw new Error('Se impidió guardar SQLite porque integrity_check no devolvió ok: ' + integrity);
  const target = userDbPath();
  const temporary = target + '.tmp';
  const backup = target + '.bak';
  const backupTemporary = backup + '.tmp';
  const bytes = db.export();
  writeDurableFile(temporary, Buffer.from(bytes));
  if (fs.existsSync(target)) {
    fs.copyFileSync(target, backupTemporary);
    const backupFd = fs.openSync(backupTemporary, 'r+');
    try { fs.fsyncSync(backupFd); } finally { fs.closeSync(backupFd); }
    fs.renameSync(backupTemporary, backup);
  }
  fs.renameSync(temporary, target);
}
function persistMutation(mutate) {
  if (!db) throw new Error('SQLite no está inicializada.');
  const snapshot = db.export();
  try {
    const result = mutate();
    persistDb();
    return result;
  } catch (error) {
    try {
      restoreDatabaseSnapshot(snapshot);
    } catch (restoreError) {
      throw new Error('Falló la persistencia y también la restauración de SQLite. No continúe operando; conserve el archivo y el respaldo para recuperación. Error original: ' + (error.message || String(error)) + '. Error de restauración: ' + (restoreError.message || String(restoreError)));
    }
    throw error;
  }
}
function run(sql, params = []) {
  const stmt = db.prepare(sql);
  try { stmt.run(params); } finally { stmt.free(); }
}
function one(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    return stmt.step() ? stmt.getAsObject() : null;
  } finally { stmt.free(); }
}
function all(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally { stmt.free(); }
}
function initializeSchema() {
  db.run(`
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
    CREATE INDEX IF NOT EXISTS idx_fiscal_documents_transaction
      ON fiscal_documents(transaction_type, transaction_id);
    CREATE TABLE IF NOT EXISTS network_sync_events (
      event_id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      payload TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_network_sync_events_created ON network_sync_events(created_at);
    CREATE TABLE IF NOT EXISTS local_operation_outbox (
      event_id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL,
      device_seq INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','acked','conflict')),
      acked_at TEXT,
      UNIQUE(device_id, device_seq)
    );
    CREATE INDEX IF NOT EXISTS idx_outbox_pending ON local_operation_outbox(status, device_seq);
    CREATE TABLE IF NOT EXISTS network_received_operations (
      event_id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL,
      device_seq INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      payload TEXT NOT NULL,
      received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(device_id, device_seq)
    );
    CREATE TABLE IF NOT EXISTS schema_migrations (migration_key TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS app_users (
      username TEXT PRIMARY KEY COLLATE NOCASE,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','cajero')),
      cashbox TEXT NOT NULL DEFAULT '—',
      password_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_app_users_role_active ON app_users(role, active);
    // Desactivar y convertir registros heredados de contador: el perfil ya no existe y no debe conservar acceso.
    run("UPDATE app_users SET active=0,role='cajero',cashbox='01',updated_at=CURRENT_TIMESTAMP WHERE role='contador'");
    CREATE TABLE IF NOT EXISTS cashbox_sequences (
      cashbox_id TEXT NOT NULL,
      operation_type TEXT NOT NULL,
      last_value INTEGER NOT NULL DEFAULT 0 CHECK (last_value >= 0),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (cashbox_id, operation_type)
    );
    CREATE TABLE IF NOT EXISTS device_sequences (
      device_id TEXT PRIMARY KEY,
      last_seq INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_received_operations_device_seq ON network_received_operations(device_id, device_seq);
    CREATE TABLE IF NOT EXISTS fiscal_network_jobs (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT NOT NULL UNIQUE,
      source_device_id TEXT NOT NULL,
      source_cashbox TEXT NOT NULL,
      source_cashier TEXT NOT NULL,
      source_station TEXT NOT NULL,
      sale_id TEXT NOT NULL,
      invoice_json TEXT NOT NULL,
      invoice_hash TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending','processing','issued','rejected','uncertain')),
      created_at TEXT NOT NULL,
      started_at TEXT,
      finished_at TEXT,
      result_json TEXT,
      error TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_fiscal_network_jobs_status_created
      ON fiscal_network_jobs(status, created_at);
  `);
  persistDb();
}
async function initializeDatabase() {
  const SQL = await initSqlJs({ locateFile: (file) => require.resolve('sql.js/dist/' + file) });
  SqlDatabase = SQL.Database;
  const file = userDbPath();
  const opened = openOrRecoverDatabase({ SQL, file, allowCreate: !priorUserDataDetected });
  db = opened.database;
  if (opened.recovered) console.warn('SIFER360 recuperó la base SQLite desde el respaldo automático:', opened.source, opened.corruptFile || '');
  initializeSchema();
  const stateRowForSequenceMigration = one('SELECT payload FROM app_state WHERE id=1');
  const sequenceMigrationApplied = migrateCashboxSequenceCategories({ db, state: stateRowForSequenceMigration ? JSON.parse(stateRowForSequenceMigration.payload) : {}, persist: () => persistDb(), restore: snapshot => restoreDatabaseSnapshot(snapshot) });
  if (opened.recovered && !sequenceMigrationApplied) persistDb();
  dbConfigPath = path.join(app.getPath('userData'), 'database-mode.json');
  databaseMode = 'sqlite';
  try {
    fs.writeFileSync(dbConfigPath, JSON.stringify({ mode: 'sqlite', updatedAt: new Date().toISOString() }, null, 2), 'utf8');
  } catch {}
}
async function setMode(mode) {
  databaseMode = 'sqlite';
  return { mode: 'sqlite', databasePath: userDbPath() };
}
function createFiscalNetworkQueueStore() {
  return {
    getByKey: key => one('SELECT * FROM fiscal_network_jobs WHERE idempotency_key=?', [String(key)]),
    getById: id => one('SELECT * FROM fiscal_network_jobs WHERE id=?', [String(id)]),
    insertPending(job) {
      const id = crypto.randomUUID();
      persistMutation(() => run(
        'INSERT INTO fiscal_network_jobs(id,idempotency_key,source_device_id,source_cashbox,source_cashier,source_station,sale_id,invoice_json,invoice_hash,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        [id,job.idempotencyKey,job.sourceDeviceId,job.cashbox,job.cashier,job.station,job.saleId,job.invoiceJson,job.invoiceHash,'pending',job.createdAt]
      ));
      return one('SELECT * FROM fiscal_network_jobs WHERE id=?', [id]);
    },
    nextPending: () => one("SELECT * FROM fiscal_network_jobs WHERE status='pending' ORDER BY created_at,id LIMIT 1"),
    markProcessing(id, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='processing',started_at=?,error='' WHERE id=? AND status='pending'", [at,id]));
    },
    markIssued(id, result, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='issued',result_json=?,finished_at=?,error='' WHERE id=? AND status='processing'", [JSON.stringify(result),at,id]));
    },
    markUncertain(id, error, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='uncertain',error=?,finished_at=? WHERE id=? AND status='processing'", [String(error).slice(0,1000),at,id]));
    },
    markRejected(id, error, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='rejected',error=?,finished_at=? WHERE id=? AND status='processing'", [String(error).slice(0,1000),at,id]));
    },
    markReconciledIssued(id, result, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='issued',result_json=?,finished_at=?,error='Conciliación manual: emisión verificada físicamente.' WHERE id=? AND status='uncertain'", [JSON.stringify(result),at,id]));
    },
    markReconciledNotIssued(id, note, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='rejected',error=?,finished_at=? WHERE id=? AND status='uncertain'", ['Conciliación manual: '+String(note).slice(0,800),at,id]));
    },
    hasUncertain: () => !!one("SELECT id FROM fiscal_network_jobs WHERE status='uncertain' LIMIT 1"),
    recoverProcessing(at) {
      const rows=all("SELECT id FROM fiscal_network_jobs WHERE status='processing'");
      if(rows.length) persistMutation(() => run("UPDATE fiscal_network_jobs SET status='uncertain',error='El servidor se reinició durante el envío; requiere conciliación manual.',finished_at=? WHERE status='processing'", [at]));
      return rows;
    },
    list(limit) { return all('SELECT id,idempotency_key,source_device_id,source_cashbox,source_cashier,source_station,sale_id,status,created_at,started_at,finished_at,result_json,error FROM fiscal_network_jobs ORDER BY created_at DESC LIMIT ?', [limit]); }
  };
}
function ensureFiscalNetworkQueue() {
  if (fiscalNetworkQueue) return fiscalNetworkQueue;
  fiscalNetworkQueueRecovered = false;
  fiscalNetworkQueue = createFiscalNetworkQueue({
    store: createFiscalNetworkQueueStore(),
    resolveProfile: async cashbox => {
      const row=one('SELECT payload FROM app_state WHERE id=1');
      const state=row?JSON.parse(row.payload||'{}'):{};
      const profile=state&&state.cfg&&state.cfg.fiscalPrinters&&state.cfg.fiscalPrinters[String(cashbox)];
      return profile?{...profile}:null;
    },
    emitInvoice: (profile,invoice) => FiscalPrinterManager.emitInvoice(profile,invoice)
  });
  return fiscalNetworkQueue;
}
function publicFiscalNetworkJob(job) {
  if(!job)return null;
  let result=null;
  try{result=job.result_json?JSON.parse(job.result_json):null;}catch{}
  return {id:job.id,idempotencyKey:job.idempotency_key,status:job.status,cashbox:job.source_cashbox,cashier:job.source_cashier,station:job.source_station,sourceDeviceId:job.source_device_id,saleId:job.sale_id,createdAt:job.created_at,startedAt:job.started_at,finishedAt:job.finished_at,result,error:job.error||''};
}
async function startLanServer(requestedPort) {
  if (fiscalNetworkQueue && fiscalNetworkQueue.isBusy()) throw new Error('No se puede reiniciar el servidor LAN mientras se transmite una factura fiscal. Espere a que termine el comando o consulte el estado de la impresora.');
  if (networkConfig.role === 'client' || networkConfig.serverPromotionBlocked) throw new Error('Este equipo ya fue cliente LAN y su SQLite local no se considera autoridad. No puede convertirse en servidor automáticamente; restaure o migre la base central mediante un procedimiento explícito antes de promoverlo.');
  if (!db) await initializeDatabase();
  const fiscalQueue = ensureFiscalNetworkQueue();
  const fiscalRecovery = await fiscalQueue.recover();
  fiscalNetworkQueueRecovered = true;
  if (!fiscalRecovery.blocked) fiscalQueue.pump().catch(() => {});
  const port = normalizeLanPort(requestedPort || networkConfig.port || 38760);
  if (networkServer) {
    const previousServer = networkServer;
    await new Promise(resolve => previousServer.close(() => resolve()));
    networkServer = null;
  }
  if (!safeStorage.isEncryptionAvailable()) throw new Error('El cifrado seguro del sistema operativo no está disponible; no se iniciará el servidor LAN.');
  const identity = await ensureServerCertificate({ directory: app.getPath('userData'), deviceId: networkConfig.deviceId, encryptPrivateKey: pem => safeStorage.encryptString(pem).toString('base64'), decryptPrivateKey: value => safeStorage.decryptString(Buffer.from(value, 'base64')) });
  const previousConfig = { ...networkConfig };
  networkConfig = { ...networkConfig, role: 'server', host: '', port, token: networkConfig.token || crypto.randomBytes(24).toString('hex'), tlsFingerprint: identity.fingerprint, serverCert: '' };
  try {
    saveNetworkConfig();
    networkServer = https.createServer({ key: identity.key, cert: identity.cert }, async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (!isLanAddress(req.socket.remoteAddress)) return sendJson(res, 403, { error: 'Acceso permitido únicamente desde la red local.' });
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': 'null', 'Access-Control-Allow-Headers': 'content-type,authorization', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' }); return res.end(); }
    if (!hasValidBearerToken(req.headers.authorization, networkConfig.token)) return sendJson(res, 401, { error: 'No autorizado' });
    if (url.pathname === '/api/health' && req.method === 'GET') return sendJson(res, 200, { ok: true, deviceId: networkConfig.deviceId, role: 'server', protocol: 1 });
    if (url.pathname === '/api/auth/session' && req.method === 'POST') {
      const body=await readBody(req),session=authSessions.get(String(body.token||''));
      if(!session||session.expiresAt<=Date.now())return sendJson(res,200,{user:null,valid:false});
      return sendJson(res,200,{user:session.user,valid:true});
    }
    if (url.pathname === '/api/auth/logout' && req.method === 'POST') {
      const body=await readBody(req);authSessions.delete(String(body.token||''));return sendJson(res,200,{ok:true});
    }
    if (url.pathname === '/api/auth/login' && req.method === 'POST') {
      try {
        const credentials=await readBody(req);
        const username=String(credentials.username||'').trim();
        const password=typeof credentials.password==='string'?credentials.password:'';
        if(!username||!password||username.length>64||password.length>1024)return sendJson(res,400,{error:'Usuario o contraseña incorrectos.'});
        const user=one('SELECT username,name,role,cashbox,password_hash FROM app_users WHERE username=? COLLATE NOCASE AND active=1',[username]);
        if(!user||!(await verifyPassword(password,user.password_hash)))return sendJson(res,401,{error:'Usuario o contraseña incorrectos.'});
        const token=crypto.randomBytes(32).toString('hex');
        const safeUser=publicUser(user);
        const expiresAt=Date.now()+12*60*60*1000;
        authSessions.set(token,{user:safeUser,expiresAt});
        return sendJson(res,200,{token,user:safeUser,expiresAt});
      }catch(error){return sendJson(res,400,{error:error.message||'No se pudo autenticar el usuario.'});}
    }
    if (url.pathname === '/api/fiscal/queue' && req.method === 'POST') {
      try {
        const body=await readBody(req);
        const userSession=authSessions.get(String(body.userSessionToken||''));
        if(!userSession||userSession.expiresAt<=Date.now())return sendJson(res,401,{error:'La sesión del cajero expiró. Inicie sesión nuevamente.'});
        const authenticatedUser=userSession.user;
        if(!['admin','cajero'].includes(authenticatedUser.role))return sendJson(res,403,{error:'El rol de usuario no puede emitir documentos fiscales desde el POS.'});
        const cashbox=String(body.cashbox||'').trim();
        const cashier=String(body.cashier||'').trim();
        const station=String(body.station||'').trim();
        const sourceDeviceId=String(body.sourceDeviceId||'').trim();
        if(!cashbox||!cashier||!station||!sourceDeviceId||!body.saleId||!body.idempotencyKey||!body.invoice) return sendJson(res,400,{error:'Faltan datos de origen o factura para la cola fiscal.'});
        if(String(cashier)!==String(authenticatedUser.name))return sendJson(res,403,{error:'El cajero de origen no coincide con el usuario autenticado.'});
        if(authenticatedUser.role==='cajero'&&String(authenticatedUser.cashbox)!==cashbox)return sendJson(res,403,{error:'El usuario autenticado no está asignado a la caja indicada.'});
        if(!/^[A-Za-z0-9._:-]{8,180}$/.test(String(body.idempotencyKey))||! /^[A-Za-z0-9._:-]{8,80}$/.test(sourceDeviceId)) return sendJson(res,400,{error:'Identificador de trabajo o dispositivo inválido.'});
        if(body.invoice.idempotencyKey!==body.idempotencyKey) return sendJson(res,400,{error:'La clave idempotente de la factura no coincide.'});
        const invoice={...body.invoice,origin:{...(body.invoice.origin||{}),cashbox,cashier,terminal:station,deviceId:sourceDeviceId},footerLines:['CAJA: '+cashbox,'CAJERO: '+cashier,'TERMINAL: '+station].map(x=>String(x).slice(0,40))};
        const queue=ensureFiscalNetworkQueue();
        const accepted=queue.enqueue({idempotencyKey:body.idempotencyKey,cashbox,cashier,station,sourceDeviceId,saleId:body.saleId,invoice});
        return sendJson(res,202,{ok:true,duplicate:accepted.duplicate,job:publicFiscalNetworkJob(accepted.job)});
      } catch(error) { return sendJson(res,400,{error:error.message||'No se pudo registrar el trabajo fiscal.'}); }
    }
    if (url.pathname.startsWith('/api/fiscal/queue/') && req.method === 'POST' && url.pathname.endsWith('/reconcile')) {
      try {
        const key=decodeURIComponent(url.pathname.slice('/api/fiscal/queue/'.length,-'/reconcile'.length));
        const body=await readBody(req);
        const username=String(body.adminUsername||'').trim();
        const admin=one("SELECT username,role,password_hash FROM app_users WHERE username=? COLLATE NOCASE AND active=1",[username]);
        if(!admin||admin.role!=='admin'||!(await verifyPassword(String(body.password||''),admin.password_hash))) return sendJson(res,403,{error:'Credenciales de administrador incorrectas.'});
        const job=await ensureFiscalNetworkQueue().reconcile(key,body.decision,body.details||{});
        return sendJson(res,200,{ok:true,job:publicFiscalNetworkJob(job)});
      } catch(error) { return sendJson(res,400,{error:error.message||'No se pudo conciliar el trabajo fiscal.'}); }
    }
    if (url.pathname === '/api/fiscal/queue' && req.method === 'GET') {
      const jobs=ensureFiscalNetworkQueue().list(200).map(publicFiscalNetworkJob);
      return sendJson(res,200,{ok:true,jobs});
    }
    if (url.pathname.startsWith('/api/fiscal/queue/') && req.method === 'GET') {
      const key=decodeURIComponent(url.pathname.slice('/api/fiscal/queue/'.length));
      const job=ensureFiscalNetworkQueue().get(key);
      return sendJson(res,job?200:404,job?{ok:true,job:publicFiscalNetworkJob(job)}:{error:'Trabajo fiscal no encontrado.'});
    }
    if (url.pathname === '/api/documents' && req.method === 'GET') {
      const type = url.searchParams.get('transactionType');
      const transactionId = url.searchParams.get('transactionId');
      const documents = type && transactionId
        ? all('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,created_at AS createdAt,notes FROM fiscal_documents WHERE transaction_type=? AND transaction_id=? ORDER BY created_at DESC', [type, transactionId])
        : all('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,created_at AS createdAt,notes FROM fiscal_documents ORDER BY created_at DESC');
      return sendJson(res, 200, { ok: true, documents });
    }
    if (url.pathname === '/api/documents' && req.method === 'POST') {
      try {
        const doc = await readBody(req);
        if (!doc || !doc.id || !['sale','purchase'].includes(doc.transactionType) || !doc.transactionId || !doc.dataUrl) return sendJson(res, 400, { error: 'Documento incompleto.' });
        if (String(doc.dataUrl).length > 4300000) return sendJson(res, 413, { error: 'El archivo supera el límite local de 3 MB.' });
        const databaseBefore = db.export();
        run('INSERT OR REPLACE INTO fiscal_documents(id,transaction_type,transaction_id,file_name,mime_type,file_size,sha256,data_url,created_at,notes) VALUES(?,?,?,?,?,?,?,?,?,?)',
          [String(doc.id), doc.transactionType, String(doc.transactionId), String(doc.fileName || 'documento'), String(doc.mimeType || 'application/octet-stream'), Number(doc.fileSize || 0), String(doc.sha256 || ''), String(doc.dataUrl), String(doc.createdAt || new Date().toISOString()), String(doc.notes || '')]);
        try { persistDb(); } catch (error) { restoreDatabaseSnapshot(databaseBefore); throw error; }
        return sendJson(res, 200, { ok: true, durable: 'server-sqlite' });
      } catch (error) { return sendJson(res, 400, { error: error.message || 'No se pudo guardar el documento.' }); }
    }
    if (url.pathname.startsWith('/api/documents/') && req.method === 'GET') {
      const id = decodeURIComponent(url.pathname.slice('/api/documents/'.length));
      const document = one('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,data_url AS dataUrl,created_at AS createdAt,notes FROM fiscal_documents WHERE id=?', [id]);
      return sendJson(res, document ? 200 : 404, document ? { ok: true, document } : { error: 'Documento no encontrado.' });
    }
    if (url.pathname.startsWith('/api/documents/') && req.method === 'DELETE') {
      const id = decodeURIComponent(url.pathname.slice('/api/documents/'.length));
      const databaseBefore = db.export();
      run('DELETE FROM fiscal_documents WHERE id=?', [id]);
      try { persistDb(); } catch (error) { restoreDatabaseSnapshot(databaseBefore); throw error; }
      return sendJson(res, 200, { ok: true, durable: 'server-sqlite' });
    }
    if (url.pathname === '/api/sequences/next' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const result = allocateCashboxSequence(body.cashbox, body.operation);
        return sendJson(res, 200, result);
      } catch (error) { return sendJson(res, 400, { error: error.message || 'No se pudo reservar el consecutivo.' }); }
    }
    if (url.pathname === '/api/sync/events' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        if (!body || !Array.isArray(body.events) || body.events.length > 500) return sendJson(res, 400, { error: 'Lote inválido (máximo 500 operaciones).' });
        const result = applyIncomingEvents({
          db,
          events: body.events,
          persist: () => persistDb(),
          restore: snapshot => restoreDatabaseSnapshot(snapshot),
          statePayloadHash
        });
        return sendJson(res, 200, result);
      } catch (error) { return sendJson(res, 400, { error: error.message || 'Error recibiendo operaciones' }); }
    }
    if (url.pathname === '/api/sync/events' && req.method === 'GET') {
      const events = all('SELECT event_id AS eventId,device_id AS deviceId,device_seq AS deviceSeq,event_type AS eventType,entity_type AS entityType,entity_id AS entityId,occurred_at AS occurredAt,payload FROM network_received_operations ORDER BY received_at LIMIT 1000').map(ev => ({ ...ev, payload: JSON.parse(ev.payload) }));
      return sendJson(res, 200, { ok: true, events });
    }
    if (url.pathname === '/api/sync/state' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        if (!body || !body.state || typeof body.state !== 'object' || Array.isArray(body.state) || !body.deviceId || typeof body.expectedHash !== 'string') return sendJson(res, 400, { error: 'Paquete incompleto o sin versión de origen' });
        const incoming = body.state;
        const existing = one('SELECT payload FROM app_state WHERE id=1');
        const currentHash = statePayloadHash(existing ? existing.payload : '');
        if (body.expectedHash !== currentHash) return sendJson(res, 409, { error: 'La base central cambió desde la última lectura. Recargue los datos del servidor antes de volver a guardar.', conflict: true, stateHash: currentHash });
        const current = existing ? JSON.parse(existing.payload) : {};
        const merged = mergeStateRecords(current, incoming);
        const eventId = String(body.deviceId) + '-' + crypto.createHash('sha256').update(JSON.stringify(incoming)).digest('hex');
        persistMutation(() => {
          run('INSERT INTO app_state(id,payload,updated_at) VALUES(1,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=CURRENT_TIMESTAMP', [JSON.stringify(merged)]);
          run('INSERT OR IGNORE INTO network_sync_events(event_id,device_id,created_at,payload) VALUES(?,?,?,?)', [eventId, String(body.deviceId), new Date().toISOString(), JSON.stringify({ state: incoming })]);
        });
        const savedRow = one('SELECT payload FROM app_state WHERE id=1');
        return sendJson(res, 200, { ok: true, state: merged, stateHash: statePayloadHash(savedRow && savedRow.payload), serverDeviceId: networkConfig.deviceId, updatedAt: new Date().toISOString() });
      } catch (error) { return sendJson(res, 400, { error: error.message || 'Error sincronizando' }); }
    }

    if (url.pathname === '/api/sync/state' && req.method === 'GET') {
      const row = one('SELECT payload FROM app_state WHERE id=1');
      return sendJson(res, 200, { ok: true, state: row ? JSON.parse(row.payload) : null, stateHash: statePayloadHash(row && row.payload), serverDeviceId: networkConfig.deviceId, updatedAt: new Date().toISOString() });
    }
    return sendJson(res, 404, { error: 'Ruta no encontrada' });
  });
  await new Promise((resolve, reject) => { networkServer.once('error', reject); networkServer.listen(port, '0.0.0.0', () => { networkServer.removeListener('error', reject); resolve(); }); });
    startDiscoveryServer();
    return { ...networkConfig, running: true, addresses: localAddresses() };
  } catch (error) {
    stopDiscoveryServer();
    const failedServer = networkServer;
    networkServer = null;
    if (failedServer) await new Promise(resolve => { try { failedServer.close(() => resolve()); } catch { resolve(); } });
    networkConfig = previousConfig;
    try { saveNetworkConfig(); }
    catch (rollbackError) { throw new Error('No se pudo iniciar el servidor LAN y tampoco restaurar su configuración anterior. No use este equipo como servidor hasta revisar network-mode.json. ' + (rollbackError.message || String(rollbackError))); }
    throw error;
  }
}
function allocateCashboxSequence(cashboxId, operationType) {
  if (!db) throw new Error('La base SQLite central no está disponible para reservar consecutivos.');
  const statement = db.prepare('SELECT payload FROM app_state WHERE id=1');
  let state = {};
  try {
    if (statement.step()) {
      const row = statement.getAsObject();
      state = JSON.parse(String(row.payload || '{}'));
    }
  } finally { statement.free(); }
  const minimumValue = getCashboxSequenceMinimum(state, cashboxId, operationType);
  return allocateCashboxSequenceDurable({ db, cashboxId, operationType, minimumValue, persist: () => persistDb(), restore: snapshot => restoreDatabaseSnapshot(snapshot) });
}
function requestPinnedJson(route, options = {}) {
  if (options.body && Buffer.byteLength(options.body, 'utf8') > MAX_SYNC_BODY) throw new Error('La operación supera el límite de tamaño permitido para sincronización LAN.');
  const agent = createPinnedAgent(networkConfig.serverCert, networkConfig.tlsFingerprint);
  return new Promise((resolve, reject) => {
    const request = https.request({
      hostname: networkConfig.host,
      port: networkConfig.port,
      path: route,
      method: options.method || 'GET',
      headers: { Authorization: 'Bearer ' + networkConfig.token, ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) },
      agent,
      timeout: options.timeoutMs || 10000
    }, response => {
      let raw = '';
      let receivedBytes = 0;
      response.setEncoding('utf8');
      response.on('data', chunk => { receivedBytes += Buffer.byteLength(chunk, 'utf8'); if (receivedBytes > MAX_SYNC_BODY) { request.destroy(new Error('La respuesta del servidor LAN excede el límite permitido.')); return; } raw += chunk; });
      response.on('end', () => {
        agent.destroy();
        let result = {};
        try { result = JSON.parse(raw || '{}'); } catch { return reject(new Error('El servidor LAN devolvió una respuesta JSON inválida.')); }
        if (response.statusCode < 200 || response.statusCode >= 300 || result.ok === false) {
          const error=new Error((response.statusCode === 409 ? 'Conflicto de concurrencia: ' : '') + (result.error || 'El servidor LAN no confirmó la operación (' + response.statusCode + ').'));
          error.statusCode=response.statusCode;
          return reject(error);
        }
        resolve(result);
      });
    });
    request.on('timeout', () => request.destroy(new Error('Tiempo agotado al comunicarse con el servidor LAN.')));
    request.on('error', error => { agent.destroy(); reject(error); });
    if (options.body) request.write(options.body);
    request.end();
  });
}
async function clientApi(route, options = {}) {
  if (networkConfig.role !== 'client' || !networkConfig.host || !networkConfig.token || !networkConfig.serverCert || !networkConfig.tlsFingerprint) throw new Error('Cliente sin conexión segura configurada al servidor LAN.');
  assertLanHost(networkConfig.host);
  return requestPinnedJson(route, options);
}
async function flushClientOutbox() {
  if (networkConfig.role !== 'client' || !networkConfig.host || !clientOutbox) return { pending: 0, accepted: [], conflicts: [] };
  const currentStatus = clientOutbox.status();
  if (currentStatus.conflicts > 0) throw new Error('Hay conflictos LAN sin resolver. Se bloqueó el snapshot completo hasta conciliar las operaciones afectadas.');
  const pending = clientOutbox.pending().slice(0, 500);
  const foreignServerEvents = pending.filter(event => !event.serverDeviceId || event.serverDeviceId !== networkConfig.serverDeviceId);
  if (foreignServerEvents.length) {
    clientOutbox.conflict(foreignServerEvents.map(event => event.eventId), 'server-identity-changed');
    throw new Error('La cola LAN contiene operaciones del servidor anterior. No se enviarán a otra base de datos; concilie esas operaciones antes de cambiar de servidor.');
  }
  if (!pending.length) return { pending: 0, accepted: [], conflicts: [] };
  const result = await clientApi('/api/sync/events', { method: 'POST', body: JSON.stringify({ events: pending.map(({ status, conflictReason, serverDeviceId, ...event }) => event) }) });
  const conflicts = Array.isArray(result.conflicts) ? result.conflicts : [];
  const conflictIds = new Set(conflicts.map(item => String(item.eventId)));
  const accepted = [...(result.accepted || []), ...(result.duplicates || [])].map(String).filter(id => !conflictIds.has(id));
  clientOutbox.acknowledge(accepted);
  for (const conflict of conflicts) clientOutbox.conflict([String(conflict.eventId)], conflict.reason || 'conflicto-servidor');
  if (typeof result.stateHash === 'string') networkConfig.serverStateHash = result.stateHash;
  saveNetworkConfig();
  if (conflicts.length) throw new Error('El servidor detectó conflictos en operaciones LAN. Se detuvo la sincronización del snapshot para evitar sobrescribir registros; revise la cola de operaciones.');
  return { pending: clientOutbox.status().pending, accepted, conflicts };
}
function registerNetworkIpc() {
  ipcMain.handle('fiscal-network:submit', async (_e,input={}) => {
    const payload={...input,sourceDeviceId:networkConfig.deviceId,station:String(input.station||os.hostname())};
    if(networkConfig.role==='server'){
      const session=authSessions.get(String(input.userSessionToken||''));
      if(!session||session.expiresAt<=Date.now())throw new Error('La sesión del cajero expiró. Inicie sesión nuevamente.');
      if(!['admin','cajero'].includes(session.user.role))throw new Error('El rol de usuario no puede emitir documentos fiscales desde el POS.');
      if(String(input.cashier)!==String(session.user.name))throw new Error('El cajero no coincide con la sesión autenticada.');
      if(session.user.role==='cajero'&&String(input.cashbox)!==String(session.user.cashbox))throw new Error('El usuario no está asignado a la caja indicada.');
      if(payload.invoice&&typeof payload.invoice==='object')payload.invoice={...payload.invoice,origin:{...(payload.invoice.origin||{}),cashbox:String(input.cashbox),cashier:session.user.name,terminal:os.hostname(),deviceId:networkConfig.deviceId},footerLines:['CAJA: '+String(input.cashbox),'CAJERO: '+session.user.name,'TERMINAL: '+os.hostname()].map(x=>String(x).slice(0,40))};
    }
    if(networkConfig.role!=='server'&&payload.invoice&&typeof payload.invoice==='object')payload.invoice={...payload.invoice,origin:{...(payload.invoice.origin||{}),cashbox:payload.cashbox,cashier:payload.cashier,terminal:payload.station,deviceId:payload.sourceDeviceId}};
    if(networkConfig.role==='client') return clientApi('/api/fiscal/queue',{method:'POST',body:JSON.stringify(payload),timeoutMs:15000});
    if(networkConfig.role==='server'){
      const queue=ensureFiscalNetworkQueue();
      if(!fiscalNetworkQueueRecovered){const recovery=await queue.recover();fiscalNetworkQueueRecovered=true;if(!recovery.blocked)queue.pump().catch(()=>{});}
      const accepted=queue.enqueue(payload);
      return {ok:true,duplicate:accepted.duplicate,job:publicFiscalNetworkJob(accepted.job)};
    }
    throw new Error('La impresora fiscal compartida requiere que este equipo esté conectado como cliente o servidor LAN activo.');
  });
  ipcMain.handle('fiscal-network:status', async (_e,key) => {
    if(networkConfig.role==='client') {
      try{
        const result=await clientApi('/api/fiscal/queue/'+encodeURIComponent(String(key)),{timeoutMs:10000});
        return result.job;
      }catch(error){if(error.statusCode===404)return {status:'missing'};throw error;}
    }
    const queue=ensureFiscalNetworkQueue();
    if(!fiscalNetworkQueueRecovered){await queue.recover();fiscalNetworkQueueRecovered=true;}
    return publicFiscalNetworkJob(queue.get(String(key)))||{status:'missing'};
  });
  ipcMain.handle('fiscal-network:list', async () => {
    if(networkConfig.role==='client') {
      const result=await clientApi('/api/fiscal/queue',{timeoutMs:10000});
      return result.jobs||[];
    }
    const queue=ensureFiscalNetworkQueue();
    if(!fiscalNetworkQueueRecovered){await queue.recover();fiscalNetworkQueueRecovered=true;}
    return queue.list(200).map(publicFiscalNetworkJob);
  });
  ipcMain.handle('fiscal-network:reconcile', async (_e,input={}) => {
    const username=String(input.adminUsername||'').trim();
    if(networkConfig.role==='client') {
      const key=String(input.idempotencyKey||'');
      const result=await clientApi('/api/fiscal/queue/'+encodeURIComponent(key)+'/reconcile',{method:'POST',body:JSON.stringify({adminUsername:username,password:String(input.password||''),decision:input.decision,details:input.details||{}}),timeoutMs:15000});
      return result.job;
    }
    const admin=one("SELECT username,role,password_hash FROM app_users WHERE username=? COLLATE NOCASE AND active=1",[username]);
    if(!admin||admin.role!=='admin'||!(await verifyPassword(String(input.password||''),admin.password_hash))) throw new Error('Credenciales de administrador incorrectas.');
    if(networkConfig.role!=='server') throw new Error('La conciliación de la cola fiscal debe realizarse en el equipo servidor.');
    const queue=ensureFiscalNetworkQueue();
    if(!fiscalNetworkQueueRecovered){await queue.recover();fiscalNetworkQueueRecovered=true;}
    const job=await queue.reconcile(String(input.idempotencyKey||''),input.decision,input.details||{});
    return publicFiscalNetworkJob(job);
  });
  ipcMain.handle('network:status', () => ({ ...networkConfig, running: !!networkServer, addresses: localAddresses() }));
  ipcMain.handle('network:flush-outbox', async () => {
    if (networkConfig.role !== 'client') return { pending: 0, accepted: [], conflicts: [] };
    if (!networkConfig.host || !networkConfig.token) throw new Error('Cliente LAN desconectado. No se confirma ninguna operación pendiente.');
    assertLanHost(networkConfig.host);
    return flushClientOutbox();
  });
  ipcMain.handle('network:operation-create', async (_e, input = {}) => {
    if (networkConfig.role === 'client') {
      const eventType = String(input.eventType || '').trim();
      const entityType = String(input.entityType || '').trim();
      const entityId = String(input.entityId || '').trim();
      if (!eventType || !entityType || !entityId || !input.payload || typeof input.payload !== 'object' || Array.isArray(input.payload)) throw new Error('Operación incompleta: tipo, entidad, identificador y payload son obligatorios.');
      const event = clientOutbox.enqueue({ ...input, eventType, entityType, entityId, serverDeviceId: networkConfig.serverDeviceId });
      let deliveryError = '';
      try { await flushClientOutbox(); } catch (error) {
        deliveryError = error.message || String(error);
      }
      const delivery = clientOutbox.get(event.eventId);
      return {
        ...event,
        payload: JSON.stringify(event.payload),
        status: delivery ? delivery.status : 'pending',
        durable: 'client-outbox',
        serverConfirmed: !!delivery && delivery.status === 'acked',
        deliveryError: deliveryError || (delivery && delivery.conflictReason) || ''
      };
    }
    const eventType = String(input.eventType || '').trim();
    const entityType = String(input.entityType || '').trim();
    const entityId = String(input.entityId || '').trim();
    if (!eventType || !entityType || !entityId || !input.payload || typeof input.payload !== 'object' || Array.isArray(input.payload)) {
      throw new Error('Operación incompleta: tipo, entidad, identificador y payload son obligatorios.');
    }
    const eventId = String(input.eventId || crypto.randomUUID());
    const occurredAt = String(input.occurredAt || new Date().toISOString());
    const payload = JSON.stringify(input.payload);
    const databaseBefore = db.export();
    let transactionCommitted = false;
    db.run('BEGIN IMMEDIATE');
    try {
      const duplicate = one('SELECT event_id,device_id,event_type,entity_type,entity_id,occurred_at,payload FROM local_operation_outbox WHERE event_id=?', [eventId]);
      if (duplicate) {
        const sameEvent = duplicate.device_id === networkConfig.deviceId &&
          duplicate.event_type === eventType && duplicate.entity_type === entityType &&
          duplicate.entity_id === entityId && duplicate.occurred_at === occurredAt &&
          duplicate.payload === payload;
        if (!sameEvent) throw new Error('El identificador de operación ya fue usado con datos diferentes; no se registró una segunda operación.');
        db.run('COMMIT');
        transactionCommitted = true;
        return one('SELECT * FROM local_operation_outbox WHERE event_id=?', [eventId]);
      }
      run('INSERT OR IGNORE INTO device_sequences(device_id,last_seq) VALUES(?,0)', [networkConfig.deviceId]);
      run('UPDATE device_sequences SET last_seq=last_seq+1 WHERE device_id=?', [networkConfig.deviceId]);
      const seq = Number(one('SELECT last_seq FROM device_sequences WHERE device_id=?', [networkConfig.deviceId]).last_seq);
      run('INSERT INTO local_operation_outbox(event_id,device_id,device_seq,event_type,entity_type,entity_id,occurred_at,payload,status) VALUES(?,?,?,?,?,?,?,?,\'pending\')',
        [eventId, networkConfig.deviceId, seq, eventType, entityType, entityId, occurredAt, payload]);
      db.run('COMMIT');
      transactionCommitted = true;
      try { persistDb(); }
      catch (persistError) {
        restoreDatabaseSnapshot(databaseBefore);
        throw new Error('No se confirmó el registro de auditoría en SQLite; se restauró el estado anterior y no se confirmó la operación. ' + (persistError.message || String(persistError)));
      }
      return one('SELECT * FROM local_operation_outbox WHERE event_id=?', [eventId]);
    } catch (error) {
      if (!transactionCommitted) { try { db.run('ROLLBACK'); } catch {} }
      throw error;
    }
  });
  ipcMain.handle('network:operation-pending', () => networkConfig.role === 'client' ? (clientOutbox ? clientOutbox.pending() : []) : all("SELECT event_id AS eventId,device_id AS deviceId,device_seq AS deviceSeq,event_type AS eventType,entity_type AS entityType,entity_id AS entityId,occurred_at AS occurredAt,payload,status FROM local_operation_outbox WHERE status='pending' ORDER BY device_seq LIMIT 500"));
  ipcMain.handle('network:operation-status', () => networkConfig.role === 'client' ? (clientOutbox ? clientOutbox.status() : { pending: 0, acknowledged: 0, conflicts: 0 }) : ({
    pending: Number(one("SELECT COUNT(*) AS n FROM local_operation_outbox WHERE status='pending'").n),
    acknowledged: Number(one("SELECT COUNT(*) AS n FROM local_operation_outbox WHERE status='acked'").n),
    conflicts: Number(one("SELECT COUNT(*) AS n FROM local_operation_outbox WHERE status='conflict'").n)
  }));
  ipcMain.handle('network:operation-conflicts', () => networkConfig.role === 'client'
    ? (clientOutbox ? clientOutbox.conflicts() : [])
    : all("SELECT event_id AS eventId,device_id AS deviceId,device_seq AS deviceSeq,event_type AS eventType,entity_type AS entityType,entity_id AS entityId,occurred_at AS occurredAt,payload,status FROM local_operation_outbox WHERE status='conflict' ORDER BY device_seq LIMIT 200"));
  ipcMain.handle('network:next-sequence', async (_e, input = {}) => {
    if (networkConfig.role === 'client') {
      if (!networkConfig.host || !networkConfig.token) throw new Error('Cliente sin conexión configurada al servidor.');
      assertLanHost(networkConfig.host);
      return clientApi('/api/sequences/next', { method: 'POST', body: JSON.stringify({ cashbox: input.cashbox, operation: input.operation }), timeoutMs: 8000 });
    }
    return allocateCashboxSequence(input.cashbox, input.operation);
  });
  ipcMain.handle('network:discover', () => discoverLanServers());
  ipcMain.handle('network:configure-server', (_e, opts = {}) => startLanServer(opts.port));
  ipcMain.handle('network:stop-server', async () => {
    if (fiscalNetworkQueue && fiscalNetworkQueue.isBusy()) throw new Error('No se puede detener el servidor LAN mientras la impresora fiscal está ejecutando un comando. Espere la confirmación o consulte la máquina.');
    if (networkServer) await new Promise(resolve => networkServer.close(resolve));
    networkServer = null;
    stopDiscoveryServer();
    if (networkConfig.role === 'server') networkConfig.role = 'standalone';
    saveNetworkConfig();
    return { ...networkConfig, running: false, addresses: localAddresses() };
  });
  ipcMain.handle('network:disconnect-client', async () => {
    if (networkConfig.role === 'client') {
      if (db) { try { db.close(); } catch {} db = null; }
      networkConfig = { ...networkConfig, role: 'client', host: '', token: '', serverCert: '', tlsFingerprint: '', serverStateHash: '', serverPromotionBlocked: true };
    }
    saveNetworkConfig();
    return { ...networkConfig, running: false, disconnected: true, addresses: localAddresses() };
  });
  ipcMain.handle('network:configure-client', async (_e, opts = {}) => {
    const host = String(opts.host || '').trim();
    const port = normalizeLanPort(opts.port || 38760);
    const token = String(opts.token || '').trim();
    const expectedFingerprint = String(opts.fingerprint || '').trim();
    if (!host || !token || !expectedFingerprint) throw new Error('Indica IP, clave de emparejamiento y huella TLS SHA-256 del servidor.');
    assertLanHost(host);
    const peer = await retrievePeerCertificate(host, port, 5000);
    if (!verifyFingerprint(peer.fingerprint, expectedFingerprint)) throw new Error('La huella TLS recibida no coincide con la mostrada físicamente en el servidor. No se enviaron credenciales.');
    const previous = networkConfig;
    networkConfig = { ...networkConfig, role: 'client', host, port, token, serverCert: peer.certificate, tlsFingerprint: peer.fingerprint, serverStateHash: '', serverPromotionBlocked: true };
    let health;
    try { health = await clientApi('/api/health', { timeoutMs: 5000 }); }
    catch (error) { networkConfig = previous; throw error; }
    const pendingForAnotherServer = clientOutbox.pending().some(event => !event.serverDeviceId || event.serverDeviceId !== health.deviceId);
    if (pendingForAnotherServer || clientOutbox.status().conflicts > 0) {
      networkConfig = previous;
      throw new Error('Esta PC conserva operaciones pendientes o conflictos del servidor anterior. No se cambiará de base central hasta conciliarlos.');
    }
    networkConfig.serverDeviceId = health.deviceId;
    try { saveNetworkConfig(); }
    catch (error) { networkConfig = previous; throw error; }
    if (db) { try { db.close(); } catch {} db = null; }
    return { ...networkConfig, running: false, addresses: localAddresses(), connected: true };
  });
  ipcMain.handle('network:sync-now', async (_e, state) => {
    if (networkConfig.role === 'server') {
      if (!networkServer) throw new Error('El servidor no está iniciado.');
      if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('Estado POS inválido para sincronización.');
      const row = one('SELECT payload FROM app_state WHERE id=1');
      const previous = row ? JSON.parse(row.payload) : {};
      const merged = mergeStateRecords(previous, state);
      persistMutation(() => {
        run('INSERT INTO app_state(id,payload,updated_at) VALUES(1,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=CURRENT_TIMESTAMP', [JSON.stringify(merged)]);
      });
      return { ok: true, state: merged, role: 'server', accountingEventsCaptured: 0, updatedAt: new Date().toISOString() };
    }
    if (networkConfig.role !== 'client') return { ok: false, state, role: 'standalone', message: 'Esta caja no está conectada a un servidor.' };
    if (!networkConfig.host || !networkConfig.token || !networkConfig.serverCert) throw new Error('Cliente LAN desconectado. No se usará SQLite local como autoridad; vuelva a emparejar con el servidor.');
    assertLanHost(networkConfig.host);
    await flushClientOutbox();
    const result = await clientApi('/api/sync/state', { method: 'POST', body: JSON.stringify({ deviceId: networkConfig.deviceId, state, expectedHash: networkConfig.serverStateHash || '' }), timeoutMs: 8000 });
    networkConfig.serverStateHash = result.stateHash;
    return { ok: true, state: result.state, role: 'client', updatedAt: result.updatedAt };
  });
}
function loadAccountingEngine() {
  if (!accountingEngineModule) accountingEngineModule = await import('../src/accounting/engine.mjs');
  return accountingEngineModule;
}
function insertJournalEntry(entry) {
  run(`INSERT INTO journal_entries(id,source_type,source_id,entry_date,period_id,functional_currency,presentation_currency,exchange_rate_id,exchange_rate_numerator,exchange_rate_denominator,exchange_rate_type,exchange_rate_source,presentation_debit_minor,presentation_credit_minor,rule_version,description,status,debit_minor,credit_minor,created_at,created_by,approved_at,approved_by,posted_at,posted_by,reverses_entry_id)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [entry.id,entry.sourceType,entry.sourceId,entry.entryDate,entry.periodId,entry.currency,entry.presentationCurrency||entry.currency,
      entry.exchangeRateId||null,entry.exchangeRateNumerator||1,entry.exchangeRateDenominator||1,entry.exchangeRateType||null,entry.exchangeRateSource||null,
      entry.presentationDebitMinor??entry.debitMinor,entry.presentationCreditMinor??entry.creditMinor,
      entry.ruleVersion,entry.description,entry.status,entry.debitMinor,entry.creditMinor,entry.createdAt,entry.createdBy,entry.approvedAt,entry.approvedBy,entry.postedAt,entry.postedBy,entry.reversesEntryId]);
  entry.lines.forEach((line,index)=>run('INSERT INTO journal_lines(id,entry_id,line_no,account_code,debit_minor,credit_minor,presentation_debit_minor,presentation_credit_minor,description,third_party_id,cost_center) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    [crypto.randomUUID(),entry.id,index+1,line.accountCode,line.debitMinor,line.creditMinor,line.presentationDebitMinor??line.debitMinor,line.presentationCreditMinor??line.creditMinor,line.description||'',line.thirdPartyId||null,line.costCenter||null]));
}

function registerIpc() {

  function requireAuthSession(token, adminOnly = false) {
    const session = authSessions.get(String(token || ''));
    if (!session || session.expiresAt <= Date.now()) {
      if (session) authSessions.delete(String(token));
      throw new Error('La sesión expiró. Inicie sesión nuevamente.');
    }
    if (adminOnly && session.user.role !== 'admin') throw new Error('Solo el administrador puede gestionar usuarios.');
    return session.user;
  }
  ipcMain.handle('auth:has-users', () => ({ count: Number(one('SELECT COUNT(*) AS total FROM app_users WHERE active=1').total) }));
  ipcMain.handle('auth:bootstrap', async (_event, input = {}) => {
    if (Number(one('SELECT COUNT(*) AS total FROM app_users').total) > 0) throw new Error('La base ya tiene usuarios; la creación inicial solo se permite en una instalación nueva.');
    const username = String(input.username || '').trim();
    const name = String(input.name || '').trim() || username;
    const password = typeof input.password === 'string' ? input.password : '';
    if (!/^[a-zA-Z0-9._-]{3,64}$/.test(username)) throw new Error('El usuario debe tener de 3 a 64 caracteres: letras, números, punto, guion o guion bajo.');
    if (password.length < 8 || password.length > 1024) throw new Error('La contraseña del administrador debe tener al menos 8 caracteres.');
    if (!name || name.length > 120) throw new Error('Indique el nombre del administrador.');
    const password_hash = await createPasswordHash(password);
    persistMutation(() => run('INSERT INTO app_users(username,name,role,cashbox,password_hash,active) VALUES(?,?,?,?,?,1)', [username, name, 'admin', '—', password_hash]));
    return { ok: true, count: 1 };
  });
  ipcMain.handle('auth:initialize-legacy', async (_event, legacyUsers) => {
    if (networkConfig.role === 'client') return { migrated:false, synchronized:false, count:0, users:[], reason:'auth-managed-by-server' };
    const before = Number(one('SELECT COUNT(*) AS total FROM app_users').total || 0);
    if (before > 0) {
      const existing = all('SELECT username,name,role,cashbox FROM app_users WHERE active=1 ORDER BY username');
      return { migrated:false, synchronized:false, count:existing.length, users:existing, reason:'bootstrap-already-completed' };
    }
    if (!Array.isArray(legacyUsers) || legacyUsers.length < 1 || legacyUsers.length > 500) throw new Error('No se recibió una lista válida de usuarios para la sincronización inicial.');
    const normalized = legacyUsers.map(normalizeLegacyUser);
    const seen = new Set();
    for (const user of normalized) {
      const key = user.username.toLowerCase();
      if (seen.has(key)) throw new Error('Hay nombres de usuario duplicados en los datos heredados: ' + user.username);
      seen.add(key);
    }
    const prepared = [];
    for (const user of normalized) prepared.push({ ...user, password_hash: await createPasswordHash(user.password) });
    if (Number(one('SELECT COUNT(*) AS total FROM app_users').total || 0) > 0) {
      const existing = all('SELECT username,name,role,cashbox FROM app_users WHERE active=1 ORDER BY username');
      return { migrated:false, synchronized:false, count:existing.length, users:existing, reason:'bootstrap-already-completed' };
    }
    persistMutation(() => {
      db.run('BEGIN IMMEDIATE');
      try {
        for (const user of prepared) run(
          'INSERT INTO app_users(username,name,role,cashbox,password_hash,active) VALUES(?,?,?,?,?,1)',
          [user.username,user.name,user.role,user.cashbox,user.password_hash]
        );
        run("INSERT OR REPLACE INTO schema_migrations(migration_key) VALUES('auth-users-scrypt-v1')");
        db.run('COMMIT');
      } catch (error) { try { db.run('ROLLBACK'); } catch {} throw error; }
    });
    const migrated = all('SELECT username,name,role,cashbox FROM app_users WHERE active=1 ORDER BY username');
    if (migrated.length !== prepared.length) throw new Error('La inicialización de usuarios en SQLite no coincide; conserve los datos heredados.');
    return { migrated:true, synchronized:true, count:migrated.length, users:migrated };
  });
  ipcMain.handle('auth:login', async (_event, credentials = {}) => {
    if(networkConfig.role==='client'){
      const result=await clientApi('/api/auth/login',{method:'POST',body:JSON.stringify({username:String(credentials.username||''),password:String(credentials.password||'')}),timeoutMs:12000});
      return result;
    }
    const username = String(credentials.username || '').trim();
    const password = typeof credentials.password === 'string' ? credentials.password : '';
    if (!username || !password || username.length > 64 || password.length > 1024) throw new Error('Usuario o contraseña incorrectos.');
    const attemptKey = username.toLowerCase();
    const attempt = loginAttempts.get(attemptKey);
    if (attempt && attempt.blockedUntil > Date.now()) throw new Error('Demasiados intentos fallidos. Espere 30 segundos antes de reintentar.');
    const user = one('SELECT username,name,role,cashbox,password_hash FROM app_users WHERE username=? COLLATE NOCASE AND active=1', [username]);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      const count = ((attempt && attempt.count) || 0) + 1;
      loginAttempts.set(attemptKey, { count: count >= 5 ? 0 : count, blockedUntil: count >= 5 ? Date.now() + 30000 : 0 });
      throw new Error('Usuario o contraseña incorrectos.');
    }
    loginAttempts.delete(attemptKey);
    const token = crypto.randomBytes(32).toString('hex');
    const safeUser = publicUser(user);
    const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
    authSessions.set(token, { user: safeUser, expiresAt });
    return { token, user: safeUser, expiresAt };
  });
  ipcMain.handle('auth:verify-session', (_event, token) => {
    if(networkConfig.role==='client'){
      return clientApi('/api/auth/session',{method:'POST',body:JSON.stringify({token:String(token||'')}),timeoutMs:10000}).catch(()=>({user:null,valid:false}));
    }
    try { return { user: requireAuthSession(token), valid: true }; }
    catch { return { user: null, valid: false }; }
  });
  ipcMain.handle('auth:logout', async (_event, token) => {
    if(networkConfig.role==='client'){
      try{return await clientApi('/api/auth/logout',{method:'POST',body:JSON.stringify({token:String(token||'')}),timeoutMs:8000});}catch{return {ok:false};}
    }
    authSessions.delete(String(token || '')); return { ok: true };
  });
  ipcMain.handle('auth:list-users', (_event, token) => {
    requireAuthSession(token, true);
    return all('SELECT username,name,role,cashbox FROM app_users WHERE active=1 ORDER BY username');
  });
  ipcMain.handle('auth:save-user', async (_event, token, input = {}) => {
    requireAuthSession(token, true);
    const username = String(input.username || '').trim();
    const name = String(input.name || '').trim();
    const role = String(input.role || '').trim().toLowerCase();
    const cashbox = String(input.cashbox || '—').trim();
    const password = typeof input.password === 'string' ? input.password : '';
    if (!/^[a-zA-Z0-9._-]{1,64}$/.test(username) || !name || name.length > 120 || !['admin','cajero'].includes(role) || cashbox.length > 40) throw new Error('Datos de usuario inválidos.');
    if (role === 'cajero' && ['—','Todas','SIN-ASIGNAR'].includes(cashbox)) throw new Error('Todo cajero debe tener una caja asignada.');
    const existing = one('SELECT username,password_hash FROM app_users WHERE username=? COLLATE NOCASE', [username]);
    if (!existing && !password) throw new Error('La contraseña es obligatoria para crear un usuario.');
    if (password.length > 1024) throw new Error('La contraseña supera el límite permitido.');
    const passwordHash = password ? await createPasswordHash(password) : existing.password_hash;
    persistMutation(() => run(
      'INSERT INTO app_users(username,name,role,cashbox,password_hash,active) VALUES(?,?,?,?,?,1) ON CONFLICT(username) DO UPDATE SET name=excluded.name,role=excluded.role,cashbox=excluded.cashbox,password_hash=excluded.password_hash,active=1,updated_at=CURRENT_TIMESTAMP',
      [username,name,role,cashbox,passwordHash]
    ));
    for (const [sessionToken, session] of authSessions) {
      if (session.user.username.toLowerCase() !== username.toLowerCase()) continue;
      if (sessionToken === String(token)) {
        // La sesión que confirma el cambio sigue siendo válida y se actualiza en el
        // acto: de lo contrario editar el propio usuario dejaría la lista de usuarios
        // vacía y bloquearía las siguientes operaciones con una sesión ya revocada.
        session.user = { ...session.user, name, role, cashbox };
      } else {
        authSessions.delete(sessionToken);
      }
    }
    return { ok: true, user: { username,name,role,cashbox } };
  });
  ipcMain.handle('auth:delete-user', (_event, token, usernameInput) => {
    const actor = requireAuthSession(token, true);
    const username = String(usernameInput || '').trim();
    if (!username || username.toLowerCase() === actor.username.toLowerCase()) throw new Error('No puede eliminar el usuario de la sesión actual.');
    const target = one('SELECT username,role FROM app_users WHERE username=? COLLATE NOCASE AND active=1', [username]);
    if (!target) return { ok: true, deleted: false };
    if (target.role === 'admin' && Number(one("SELECT COUNT(*) AS total FROM app_users WHERE role='admin' AND active=1").total) <= 1) throw new Error('Debe conservarse al menos un administrador activo.');
    persistMutation(() => run('UPDATE app_users SET active=0,updated_at=CURRENT_TIMESTAMP WHERE username=? COLLATE NOCASE', [username]));
    for (const [sessionToken, session] of authSessions) {
      if (session.user.username.toLowerCase() === username.toLowerCase()) authSessions.delete(sessionToken);
    }
    return { ok: true, deleted: true };
  });
  ipcMain.handle('backup:status', (_event, token) => {
    if (networkConfig.role === 'client') return { configured:false, enabled:false, oauthReady:false, serverOnly:true };
    requireAuthSession(token, true);
    return googleDriveBackup.status();
  });
  ipcMain.handle('backup:connect-google', async (_event, token, email) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('El respaldo debe configurarse en el equipo servidor que conserva la única SQLite.');
    return googleDriveBackup.connect(email);
  });
  ipcMain.handle('backup:enable-daily', async (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('El respaldo automático solo puede ejecutarse en el equipo servidor o independiente.');
    if (networkConfig.role === 'server' && !networkServer) throw new Error('El servidor LAN no está iniciado; no se activó el respaldo.');
    return googleDriveBackup.enable(process.execPath);
  });
  ipcMain.handle('backup:disable-daily', (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('El respaldo debe administrarse desde el equipo servidor.');
    return googleDriveBackup.disable();
  });
  ipcMain.handle('backup:run-now', async (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('El respaldo debe ejecutarse desde el equipo que conserva la SQLite central.');
    if (!db) throw new Error('SQLite no está disponible.');
    const integrity = databaseIntegrityStatus(db);
    if (integrity !== 'ok') throw new Error('No se enviará el respaldo: PRAGMA integrity_check no devolvió ok (' + integrity + ').');
    return googleDriveBackup.runBackup(Buffer.from(db.export()), { manual:true, jsonBytes:sqliteDatabaseToJson(db) });
  });
  ipcMain.handle('backup:list-files', async (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('Los respaldos se consultan desde el equipo servidor.');
    return googleDriveBackup.listBackups();
  });
  ipcMain.handle('backup:download-file', async (_event, token, fileId) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('La descarga de respaldos debe realizarse desde el equipo servidor.');
    const item = await googleDriveBackup.downloadBackup(fileId);
    const candidate = new SqlDatabase(Buffer.from(item.bytes));
    let integrity;
    try { integrity = databaseIntegrityStatus(candidate); }
    finally { try { candidate.close(); } catch {} }
    if (integrity !== 'ok') throw new Error('El respaldo descifrado no superó integrity_check: ' + integrity);
    const target = await dialog.showSaveDialog({
      title: 'Guardar copia SQLite descifrada para restauración manual',
      defaultPath: item.name || 'SIFER360-respaldo.sqlite',
      buttonLabel: 'Guardar copia',
      filters: [{ name:'Base de datos SQLite', extensions:['sqlite','db'] }]
    });
    if (target.canceled || !target.filePath) return { saved:false, canceled:true };
    fs.writeFileSync(target.filePath, Buffer.from(item.bytes), { flag:'wx', mode:0o600 });
    return { saved:true, filePath:target.filePath, name:path.basename(target.filePath) };
  });
  ipcMain.handle('backup:save-before-restore', async (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('La restauración debe ejecutarse en el equipo servidor que conserva la única SQLite.');
    if (!db) throw new Error('SQLite no está disponible.');
    const integrity = databaseIntegrityStatus(db);
    if (integrity !== 'ok') throw new Error('No se puede crear la copia previa: SQLite no superó integrity_check (' + integrity + ').');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const target = await dialog.showSaveDialog({
      title:'Guardar copia local antes de restaurar',
      defaultPath:'SIFER360-pre-restauracion-' + stamp + '.sqlite',
      buttonLabel:'Guardar copia previa',
      filters:[{ name:'Base de datos SQLite', extensions:['sqlite','db'] }]
    });
    if (target.canceled || !target.filePath) return { saved:false, canceled:true };
    fs.writeFileSync(target.filePath, Buffer.from(db.export()), { flag:'wx', mode:0o600 });
    return { saved:true, filePath:target.filePath };
  });
  ipcMain.handle('backup:import-recovery-key', (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('La clave de recuperación debe importarse desde el equipo servidor.');
    return googleDriveBackup.importRecoveryKey();
  });
  ipcMain.handle('backup:export-recovery-key', (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('La clave de recuperación debe exportarse desde el equipo servidor.');
    return googleDriveBackup.exportRecoveryKey();
  });
  ipcMain.handle('license:status', () => licensing.status());
  ipcMain.handle('license:refresh', () => licensing.refresh(true));
  ipcMain.handle('license:activate', async (_event, licenseKey) => licensing.activate(licenseKey));
  ipcMain.handle('license:set-telemetry', (_event, enabled) => licensing.setTelemetryEnabled(enabled));
  ipcMain.handle('license:open-plans', () => licensing.openPlans());
  ipcMain.handle('posdb:get-mode', () => ({ mode: 'sqlite', databasePath: networkConfig.role === 'client' ? null : userDbPath(), source: networkConfig.role === 'client' ? 'lan-server' : 'local' }));
  ipcMain.handle('posdb:set-mode', () => ({ mode: 'sqlite', databasePath: networkConfig.role === 'client' ? null : userDbPath(), source: networkConfig.role === 'client' ? 'lan-server' : 'local' }));
  ipcMain.handle('posdb:load-state', async () => {
    if (networkConfig.role === 'client') {
      if (!networkConfig.host || !networkConfig.token) throw new Error('Este cliente no está conectado al servidor LAN.');
      assertLanHost(networkConfig.host);
      await flushClientOutbox();
      const result = await clientApi('/api/sync/state', { timeoutMs: 8000 });
      networkConfig.serverStateHash = result.stateHash;
      return { mode: 'sqlite', state: result.state, source: 'lan-server' };
    }
    const row = one('SELECT payload FROM app_state WHERE id=1');
    return { mode: 'sqlite', state: row ? JSON.parse(row.payload) : null, source: 'local-server' };
  });
  ipcMain.handle('posdb:save-state', async (_e, state) => {
    if (databaseMode !== 'sqlite') throw new Error('SQLite local no está seleccionado.');
    if (networkConfig.role === 'client') {
      if (!networkConfig.host || !networkConfig.token) throw new Error('Cliente sin conexión al servidor; no se guardó la operación.');
      assertLanHost(networkConfig.host);
      await flushClientOutbox();
      const result = await clientApi('/api/sync/state', { method: 'POST', body: JSON.stringify({ deviceId: networkConfig.deviceId, state, expectedHash: networkConfig.serverStateHash || '' }), timeoutMs: 10000 });
      networkConfig.serverStateHash = result.stateHash;
      return { ok: true, durable: 'server-sqlite', serverDeviceId: result.serverDeviceId };
    }
    if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('Estado POS inválido.');
    const payload = JSON.stringify(state);
    const currentRow = one('SELECT payload FROM app_state WHERE id=1');
    const previousState = currentRow ? JSON.parse(currentRow.payload) : {};
    // El estado comercial y sus eventos contables se guardan juntos; no se confirma uno sin el otro.
    persistMutation(() => {
      run('INSERT INTO app_state(id,payload,updated_at) VALUES(1,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=CURRENT_TIMESTAMP', [payload]);
    });
    clearTimeout(saveTimer);
    saveTimer = null;
    return { ok: true, durable: 'sqlite-file', accountingEventsCaptured: 0 };
  });
  ipcMain.handle('posdb:list-documents', async (_e, filter = {}) => {
    if (networkConfig.role === 'client') {
      const params = new URLSearchParams();
      if (filter.transactionType) params.set('transactionType', String(filter.transactionType));
      if (filter.transactionId) params.set('transactionId', String(filter.transactionId));
      const result = await clientApi('/api/documents' + (params.size ? '?' + params.toString() : ''));
      return result.documents || [];
    }
    if (databaseMode !== 'sqlite') return [];
    const type = filter.transactionType;
    if (type === 'sale' || type === 'purchase') return all('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,created_at AS createdAt,notes FROM fiscal_documents WHERE transaction_type=? AND transaction_id=? ORDER BY created_at DESC', [type, String(filter.transactionId || '')]);
    return all('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,created_at AS createdAt,notes FROM fiscal_documents ORDER BY created_at DESC');
  });
  ipcMain.handle('posdb:save-document', async (_e, doc) => {
    if (networkConfig.role === 'client') return clientApi('/api/documents', { method: 'POST', body: JSON.stringify(doc) });
    if (databaseMode !== 'sqlite') throw new Error('SQLite local no está seleccionado.');
    if (!doc || !doc.id || !['sale','purchase'].includes(doc.transactionType) || !doc.transactionId || !doc.dataUrl) throw new Error('Documento incompleto.');
    if (String(doc.dataUrl).length > 4_300_000) throw new Error('El archivo supera el límite local de 3 MB.');
    persistMutation(() => run('INSERT OR REPLACE INTO fiscal_documents(id,transaction_type,transaction_id,file_name,mime_type,file_size,sha256,data_url,created_at,notes) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [String(doc.id), doc.transactionType, String(doc.transactionId), String(doc.fileName || 'documento'), String(doc.mimeType || 'application/octet-stream'), Number(doc.fileSize || 0), String(doc.sha256 || ''), String(doc.dataUrl), String(doc.createdAt || new Date().toISOString()), String(doc.notes || '')]));
    return { ok: true, durable: 'sqlite-file' };
  });
  ipcMain.handle('posdb:get-document', async (_e, id) => {
    if (networkConfig.role === 'client') {
      const result = await clientApi('/api/documents/' + encodeURIComponent(String(id)));
      return result.document || null;
    }
    if (databaseMode !== 'sqlite') return null;
    return one('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,data_url AS dataUrl,created_at AS createdAt,notes FROM fiscal_documents WHERE id=?', [String(id)]);
  });
  ipcMain.handle('posdb:delete-document', async (_e, id) => {
    if (networkConfig.role === 'client') return clientApi('/api/documents/' + encodeURIComponent(String(id)), { method: 'DELETE' });
    if (databaseMode !== 'sqlite') throw new Error('SQLite local no está seleccionado.');
    persistMutation(() => run('DELETE FROM fiscal_documents WHERE id=?', [String(id)]));
    return { ok: true, durable: 'sqlite-file' };
  });
  ipcMain.handle('fiscal-printer:open-download', async (_e, key) => {
    const downloads = {
      pnpSdk32: 'https://desarrollospnp.com/archivos/pnpdll2025a.zip',
      pnpSdk64: 'https://desarrollospnp.com/archivos/pnpdll2022.zip',
      pnpProtocol: 'https://desarrollospnp.com/archivos/PROTOCOLO0141.pdf',
      bematech: 'https://posvenezuela.com/librerias-dll/',
      bematechDownloads: 'https://posvenezuela.com/descargas-2/',
      bematechMP4200: 'https://posvenezuela.com/descargas-mp4200/',
      prolific: 'https://prolificusa.com/product/pl2303gl-8-pin-usb-uart-bridge-controller/',
      ftdi: 'https://ftdichip.com/drivers/',
      silabs: 'https://www.silabs.com/software-and-tools/usb-to-uart-bridge-vcp-drivers',
      hka: 'https://thefactoryhka.com/ve/',
      epson: 'https://epson.com.ve/developers-products',
      quorion: 'https://quorionus.com/downloads/',
      aclas: 'https://www.aclas.com/',
      cgtechs: 'https://cgtechs.net/',
      cgtechsSimulator: 'https://www.nubetechno.com.ve/'
    };
    const url = downloads[String(key || '')];
    if (!url) throw new Error('Descarga no reconocida. Solo se permiten portales oficiales incluidos en SIFER360.');
    await shell.openExternal(url);
    return { ok: true };
  });
  ipcMain.handle('printer:list', async () => PrinterManager.listPrinters());
  ipcMain.handle('printer:print-ticket', async (_e, printerName, text, options = {}) => PrinterManager.printTicket(printerName, text, options));
  ipcMain.handle('printer:test', async (_e, printerName, options = {}) => PrinterManager.printTicket(printerName, 'SIFER360 LICORERIA\nPRUEBA DE IMPRESION\nTicket no fiscal\n\n', { columns: Number(options.columns)||42 }));
  // Automatic fiscal setup API: reuses the existing manager/PNP transport; never emits fiscal commands during discovery.
  ipcMain.handle('fiscal-auto:catalog', async () => FiscalAutoSetup.catalog());
  ipcMain.handle('fiscal-auto:get-driver', async (_event, driverId) => FiscalAutoSetup.getDriver(driverId));
  ipcMain.handle('fiscal-auto:scan-ports', async (_event, options = {}) => FiscalAutoSetup.scanPorts(options));
  ipcMain.handle('fiscal-auto:test-port', async (_event, profile = {}, options = {}) => FiscalAutoSetup.testPort(profile, options));
  ipcMain.handle('fiscal-auto:diagnose', async (_event, profile = {}, options = {}) => FiscalAutoSetup.diagnose(profile, options));
  ipcMain.handle('fiscal-auto:validate-payload', async (_event, payload = {}) => FiscalAutoSetup.validateFiscalPayload(payload));
  ipcMain.handle('fiscal-auto:verify-package', async (_event, filePath, manifest = {}) => FiscalAutoSetup.verifyPackage(filePath, manifest));
  ipcMain.handle('fiscal-auto:normalize-status', async (_event, raw = {}, context = {}) => FiscalAutoSetup.normalizeDeviceStatus(raw, context));
  ipcMain.handle('fiscal-printer:list-ports', async () => FiscalPrinterManager.listSerialPorts());
  ipcMain.handle('fiscal-printer:select-file', async (_e, kind = 'sdk') => {
    const filters = kind === 'bridge'
      ? [{ name: 'Adaptador fiscal ejecutable', extensions: ['exe'] }]
      : [{ name: 'SDK fiscal', extensions: ['dll', 'ini', 'exe'] }, { name: 'Todos los archivos', extensions: ['*'] }];
    const result = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { title: kind === 'bridge' ? 'Seleccionar puente fiscal autorizado' : 'Seleccionar archivo SDK del fabricante', properties: ['openFile'], filters });
    return result.canceled || !result.filePaths[0] ? null : result.filePaths[0];
  });
  ipcMain.handle('fiscal-printer:status', async (_e, profile = {}) => FiscalPrinterManager.getSdkStatus(profile));
  ipcMain.handle('fiscal-printer:test-port', async (_e, profile = {}) => FiscalPrinterManager.testSerialPort(profile));
  ipcMain.handle('fiscal-printer:test-pnp', async (_e, profile = {}) => FiscalPrinterManager.testPnpFiscalStatus(profile));
  ipcMain.handle('fiscal-printer:readiness', async (_e, profile = {}) => FiscalPrinterManager.checkFiscalReadiness(profile));
  ipcMain.handle('fiscal-printer:test-bridge', async (_e, profile = {}) => FiscalPrinterManager.testBridge(profile));
  ipcMain.handle('fiscal-printer:emit-invoice', async (_e, profile = {}, invoice = {}) => FiscalPrinterManager.emitInvoice(profile, invoice));
  ipcMain.handle('app:version', () => app.getVersion());
  ipcMain.handle('app-update:check', async () => {
    if (!app.isPackaged) return { ok: false, reason: 'development-build' };
    try { const result = await autoUpdater.checkForUpdates(); return { ok: true, version: result && result.updateInfo && result.updateInfo.version || null }; }
    catch (error) { return { ok: false, error: String(error && error.message || error) }; }
  });
  ipcMain.handle('app-update:install', async () => {
    if (!updateDownloaded) throw new Error('La actualización todavía no terminó de descargarse.');
    if (networkConfig.role === 'server' && networkServer) throw new Error('Cierre todas las cajas cliente y detenga el servidor LAN antes de actualizar el equipo servidor.');
    if (networkConfig.role !== 'client' && db) {
      const integrity = databaseIntegrityStatus(db);
      if (integrity !== 'ok') throw new Error('SQLite no superó integrity_check; se canceló la instalación para proteger los datos.');
      persistDb();
      if (databaseIntegrityStatus(db) !== 'ok') throw new Error('No se pudo confirmar la integridad de SQLite antes de actualizar.');
      const backupDir = path.join(app.getPath('userData'), 'update-backups');
      fs.mkdirSync(backupDir, { recursive: true });
      const backupPath = path.join(backupDir, 'sifer360-preupdate-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite');
      const backupBytes = Buffer.from(db.export());
      const backupCheck = new SqlDatabase(new Uint8Array(backupBytes));
      if (databaseIntegrityStatus(backupCheck) !== 'ok') { try { backupCheck.close(); } catch {} throw new Error('El respaldo previo a la actualización no superó la verificación de integridad.'); }
      try { backupCheck.close(); } catch {}
      const backupTemporary = backupPath + '.tmp';
      let backupFd;
      try {
        backupFd = fs.openSync(backupTemporary, 'wx', 0o600);
        fs.writeFileSync(backupFd, backupBytes);
        fs.fsyncSync(backupFd);
        fs.closeSync(backupFd);
        backupFd = undefined;
        fs.renameSync(backupTemporary, backupPath);
      } catch (backupError) {
        if (backupFd !== undefined) { try { fs.closeSync(backupFd); } catch {} }
        try { if (fs.existsSync(backupTemporary)) fs.unlinkSync(backupTemporary); } catch {}
        throw new Error('No se pudo escribir de forma durable el respaldo previo a la actualización. La actualización fue cancelada. ' + (backupError.message || String(backupError)));
      }
      const writtenBackup = fs.readFileSync(backupPath);
      if (!writtenBackup.equals(backupBytes)) throw new Error('No se pudo verificar el respaldo previo a la actualización.');
    }
    setImmediate(() => autoUpdater.quitAndInstall(false, true));
    return { ok: true };
  });

}
function resolveAppIconPath() {
  const candidates = process.platform === 'win32'
    ? ['../dist/favicon.ico', '../public/favicon.ico', '../dist/icon-256.png', '../public/icon-256.png']
    : ['../dist/icon-256.png', '../public/icon-256.png', '../dist/favicon.ico', '../public/favicon.ico'];
  for (const rel of candidates) {
    const abs = path.join(__dirname, rel);
    if (fs.existsSync(abs)) return abs;
  }
  return undefined;
}
function createWindow() {
  const appIcon = resolveAppIconPath();
  const win = new BrowserWindow({
    ...(appIcon ? { icon: appIcon } : {}),
    width: 1280, height: 800, minWidth: 900, minHeight: 600,
    title: 'SIFER 360 Licorería - Punto de Venta e Inventario',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, contextIsolation: true, sandbox: true
    }
  });
  win.maximize();
  // Al volver a la ventana, notificar al renderer para que recupere el foco de entrada
  // solo cuando esté en el login; no interfiere con campos del POS ni con diálogos activos.
  win.on('focus', () => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send('sifer-window:focus-restored');
    }
  });
  Menu.setApplicationMenu(null);
  const rendererLog = path.join(app.getPath('userData'), 'renderer-startup.log');
  const logRenderer = (label, details) => {
    try { fs.appendFileSync(rendererLog, '[' + new Date().toISOString() + '] ' + label + ' ' + JSON.stringify(details || {}) + '\\n', 'utf8'); } catch {}
  };
  win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) logRenderer('console-error', { level, message, line, sourceId });
  });
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    logRenderer('did-fail-load', { errorCode, errorDescription, validatedURL, isMainFrame });
    if (isMainFrame) dialog.showErrorBox('SIFER360: no se pudo cargar la interfaz', errorDescription + '\\nCódigo: ' + errorCode + '\\nRegistro: ' + rendererLog);
  });
  win.webContents.on('render-process-gone', (_event, details) => {
    logRenderer('render-process-gone', details);
    dialog.showErrorBox('SIFER360: falló el proceso de interfaz', JSON.stringify(details) + '\\nRegistro: ' + rendererLog);
  });
  win.webContents.on('unresponsive', () => logRenderer('renderer-unresponsive'));
  const entry = path.join(__dirname, '../dist/index.html');
  const loading = app.isPackaged || fs.existsSync(entry) ? win.loadFile(entry) : win.loadURL('http://localhost:3000');
  loading.catch(error => {
    logRenderer('load-promise-rejected', { message: error && error.message ? error.message : String(error), entry });
    dialog.showErrorBox('SIFER360: error de carga', (error && error.message ? error.message : String(error)) + '\\nRegistro: ' + rendererLog);
  });
  return win;
}
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    if (commandLine.includes('--sifer-google-drive-backup')) {
      if (!db || !googleDriveBackup) { pendingScheduledBackup = true; return; }
      runScheduledGoogleDriveBackup().catch(error => console.error('SIFER360 respaldo programado:', error.message));
      return;
    }
    const existing = BrowserWindow.getAllWindows()[0];
    if (existing) { if (existing.isMinimized()) existing.restore(); existing.focus(); }
  });
  app.whenReady().then(async () => {
    if (process.platform === 'win32' && typeof app.setAppUserModelId === 'function') app.setAppUserModelId('com.sifer360.licoreria');
    readNetworkConfig();
    if (networkConfig.role !== 'client') await initializeDatabase();
    googleDriveBackup = createGoogleDriveBackup({ app, safeStorage, shell, dialog });
    try { legacyBackupTaskRetirer.remove(); } catch (error) { console.warn('No se pudo retirar la antigua tarea de respaldo:', error.message); }
    if (process.argv.includes('--sifer-google-drive-backup')) {
      await runScheduledGoogleDriveBackup();
      app.quit();
      return;
    }
    if (pendingScheduledBackup) { pendingScheduledBackup = false; runScheduledGoogleDriveBackup().catch(error => console.error('SIFER360 respaldo programado:', error.message)); }
    licensing = createLicensing({ app, safeStorage, shell });
    await licensing.initialize();
    registerIpc();
    registerNetworkIpc();
    if (networkConfig.role === 'server') { try { await startLanServer(networkConfig.port); } catch (error) { throw new Error('No se pudo reanudar el servidor LAN. SIFER no iniciará en modo local para evitar crear una base de datos paralela. ' + (error && error.message ? error.message : String(error))); } }
    createWindow();
    if (app.isPackaged) {
      // Check shortly after launch so the background updater is active immediately,
      // then repeat every six hours without interrupting POS work.
      setTimeout(() => autoUpdater.checkForUpdates().catch(error => broadcastAppUpdate('error', { message: String(error && error.message || error).slice(0, 500) })), 15000).unref?.();
      updateCheckTimer = setInterval(() => autoUpdater.checkForUpdates().catch(error => broadcastAppUpdate('error', { message: String(error && error.message || error).slice(0, 500) })), 6 * 60 * 60 * 1000);
    }
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  }).catch(error => {
    console.error('No se pudo iniciar SIFER 360:', error);
    dialog.showErrorBox('No se pudo iniciar SIFER 360', error && error.message ? error.message : String(error));
    app.quit();
  });
}
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => {
  clearTimeout(saveTimer);
  if (networkServer) networkServer.close();
  stopDiscoveryServer();
  try { persistDb(); }
  catch (error) { console.error('No se pudo persistir la base durante el cierre:', error); }
});function broadcastAppUpdate(status, details = {}) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('app-update:status', { status, ...details });
  }
}
autoUpdater.on('checking-for-update', () => broadcastAppUpdate('checking'));
autoUpdater.on('update-available', info => broadcastAppUpdate('available', { version: info.version, releaseNotes: info.releaseNotes || '' }));
autoUpdater.on('update-not-available', info => broadcastAppUpdate('not-available', { version: info.version }));
autoUpdater.on('download-progress', progress => broadcastAppUpdate('download-progress', { percent: Math.round(progress.percent || 0), transferred: progress.transferred, total: progress.total }));
autoUpdater.on('update-downloaded', info => { updateDownloaded = true; broadcastAppUpdate('downloaded', { version: info.version, releaseNotes: info.releaseNotes || '' }); });
autoUpdater.on('error', error => broadcastAppUpdate('error', { message: String(error && error.message || error).slice(0, 500) }));
const authSessions = new Map();
const loginAttempts = new Map();
const initSqlJs = require('sql.js');

let db;
let SqlDatabase;
let dbConfigPath;
let databaseMode = 'sqlite';
let saveTimer;
let networkServer = null;
let discoveryServer = null;
const DISCOVERY_PORT = 38761;
function stopDiscoveryServer() { if (discoveryServer) { try { discoveryServer.close(); } catch {} discoveryServer = null; } }
function startDiscoveryServer() {
  stopDiscoveryServer();
  discoveryServer = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  discoveryServer.on('message', (message, remote) => {
    try {
      const packet = JSON.parse(message.toString('utf8'));
      if (packet.type !== 'SIFER360_DISCOVER_V1' || !networkServer || networkConfig.role !== 'server') return;
      const response = Buffer.from(JSON.stringify({ type: 'SIFER360_SERVER_V1', deviceId: networkConfig.deviceId, port: networkConfig.port, name: os.hostname(), addresses: localAddresses(), tlsFingerprint: networkConfig.tlsFingerprint }));
      discoveryServer.send(response, remote.port, remote.address, () => {});
    } catch {}
  });
  discoveryServer.on('error', () => stopDiscoveryServer());
  discoveryServer.bind(DISCOVERY_PORT, '0.0.0.0', () => { try { discoveryServer.setBroadcast(true); } catch {} });
}
async function discoverLanServers(timeoutMs = 2500) {
  return new Promise(resolve => {
    const socket = dgram.createSocket('udp4');
    const found = new Map();
    let done = false;
    const finish = () => { if (done) return; done = true; try { socket.close(); } catch {} resolve([...found.values()]); };
    socket.on('message', (message, remote) => {
      try {
        const data = JSON.parse(message.toString('utf8'));
        if (data.type !== 'SIFER360_SERVER_V1' || !Number(data.port)) return;
        const ips = Array.isArray(data.addresses) ? data.addresses : [];
        const host = ips.includes(remote.address) ? remote.address : (ips[0] || remote.address);
        found.set(data.deviceId || host, { host, port: Number(data.port), name: data.name || 'SIFER360', deviceId: data.deviceId, addresses: ips, tlsFingerprint: data.tlsFingerprint || '' });
      } catch {}
    });
    socket.on('error', finish);
    socket.bind(0, '0.0.0.0', () => {
      try { socket.setBroadcast(true); socket.send(Buffer.from(JSON.stringify({ type: 'SIFER360_DISCOVER_V1' })), DISCOVERY_PORT, '255.255.255.255'); } catch {}
      setTimeout(finish, Math.max(500, Math.min(8000, Number(timeoutMs) || 2500))).unref?.();
    });
  });
}
let networkConfig = { role: 'standalone', host: '', port: 38760, token: '', deviceId: '' };
let networkConfigPath;
let priorUserDataDetected = false;
let clientOutbox = null;
const MAX_SYNC_BODY = 8 * 1024 * 1024;
function readNetworkConfig() {
  const userDataDirectory = app.getPath('userData');
  networkConfigPath = path.join(userDataDirectory, 'network-mode.json');
  const databaseFile = userDbPath();
  // Se detecta el estado previo antes de crear network-mode.json en una instalación nueva.
  // Si una instalación existente perdió tanto la base principal como su .bak, nunca se crea una SQLite vacía.
  priorUserDataDetected = [
    networkConfigPath,
    path.join(userDataDirectory, 'database-mode.json'),
    databaseFile,
    databaseFile + '.bak',
    path.join(userDataDirectory, 'update-backups')
  ].some(candidate => fs.existsSync(candidate));
  if (fs.existsSync(networkConfigPath)) {
    try {
      const stored = JSON.parse(fs.readFileSync(networkConfigPath, 'utf8'));
      if (stored.tokenEncrypted) {
        if (!safeStorage.isEncryptionAvailable()) throw new Error('El cifrado seguro del sistema operativo no está disponible para abrir la clave LAN.');
        stored.token = safeStorage.decryptString(Buffer.from(stored.tokenEncrypted, 'base64'));
        delete stored.tokenEncrypted;
      }
      networkConfig = { ...networkConfig, ...stored };
    } catch (error) { throw new Error('La configuración LAN está dañada o no se pudo descifrar; no se reemplazará automáticamente. ' + (error.message || String(error))); }
  }
  if (!networkConfig.deviceId) networkConfig.deviceId = crypto.randomUUID();
  if (!networkConfig.token) networkConfig.token = crypto.randomBytes(24).toString('hex');
  clientOutbox = createDurableOutbox({ directory: app.getPath('userData'), deviceId: networkConfig.deviceId });
  saveNetworkConfig();
}
function saveNetworkConfig() {
  if (!networkConfigPath) throw new Error('No se ha inicializado la ruta de configuración LAN.');
  const temporary = networkConfigPath + '.tmp';
  let fd;
  try {
    const stored = { ...networkConfig };
    if (stored.token) {
      if (safeStorage.isEncryptionAvailable()) {
        stored.tokenEncrypted = safeStorage.encryptString(stored.token).toString('base64');
        delete stored.token;
      } else if (networkConfig.role === 'server' || networkConfig.role === 'client') {
        throw new Error('El cifrado seguro del sistema operativo no está disponible; no se guardará la clave LAN en texto claro. Configure el llavero del sistema para usar la red local en este equipo.');
      } else {
        // Instalación de una sola caja sin llavero del sistema: no hay secreto que
        // persistir. La clave LAN permanece solo en memoria y se generará de nuevo
        // al reiniciar; activar servidor o cliente en este equipo sigue bloqueado.
        delete stored.token;
      }
    }
    fd = fs.openSync(temporary, 'w', 0o600);
    fs.writeFileSync(fd, JSON.stringify(stored, null, 2), 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(temporary, networkConfigPath);
  } catch (error) {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch {} }
    try { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); } catch {}
    throw new Error('No se pudo guardar de forma durable la configuración LAN; no se confirma el cambio. ' + (error.message || String(error)));
  }
}
function localAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const item of (list || [])) if (item.family === 'IPv4' && !item.internal) out.push(item.address);
  return out;
}

function normalizeLanPort(value) {
  const port = Number(value || 38760);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('El puerto LAN debe ser un entero entre 1024 y 65535.');
  return port;
}
function sendJson(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': 'null' }); res.end(JSON.stringify(data)); }
function readBody(req) { return new Promise((resolve, reject) => { let raw = ''; let receivedBytes = 0; let rejected = false; req.on('data', chunk => { receivedBytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk)); if (receivedBytes > MAX_SYNC_BODY) { rejected = true; reject(new Error('La carga de sincronización excede 8 MB.')); req.destroy(); return; } raw += chunk; }); req.on('end', () => { if (rejected) return; try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('JSON inválido.')); } }); req.on('error', error => { if (!rejected) reject(error); }); }); }
function statePayloadHash(payload) { return crypto.createHash('sha256').update(String(payload || '')).digest('hex'); }
function userDbPath() {
  return path.join(app.getPath('userData'), 'sifer360-licoreria.sqlite');
}
function databaseIntegrityStatus(database) {
  try {
    const result = database.exec('PRAGMA integrity_check');
    return result[0] && result[0].values[0] ? String(result[0].values[0][0]) : 'sin resultado';
  } catch (error) {
    return 'error: ' + (error && error.message ? error.message : String(error));
  }
}
async function runScheduledGoogleDriveBackup() {
  if (networkConfig.role === 'client') throw new Error('Los clientes LAN no generan respaldos: la única SQLite está en el servidor.');
  if (!db || !googleDriveBackup) { pendingScheduledBackup = true; return false; }
  if (scheduledBackupRunning) return false;
  scheduledBackupRunning = true;
  try {
    const integrity = databaseIntegrityStatus(db);
    if (integrity !== 'ok') throw new Error('SQLite no superó integrity_check; no se enviará ningún respaldo: ' + integrity);
    await googleDriveBackup.runBackup(Buffer.from(db.export()), { manual:false, jsonBytes:sqliteDatabaseToJson(db) });
    return true;
  } finally {
    scheduledBackupRunning = false;
  }
}
function restoreDatabaseSnapshot(snapshot) {
  if (!SqlDatabase || !snapshot) throw new Error('No se pudo restaurar la instantánea de SQLite.');
  try { if (db) db.close(); } catch {}
  db = new SqlDatabase(snapshot);
  const integrity = databaseIntegrityStatus(db);
  if (integrity !== 'ok') throw new Error('La instantánea restaurada no superó integrity_check: ' + integrity);
}
function writeDurableFile(file, data) {
  let fd;
  try {
    fd = fs.openSync(file, 'w', 0o600);
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
function persistDb() {
  if (!db) return;
  const integrity = databaseIntegrityStatus(db);
  if (integrity !== 'ok') throw new Error('Se impidió guardar SQLite porque integrity_check no devolvió ok: ' + integrity);
  const target = userDbPath();
  const temporary = target + '.tmp';
  const backup = target + '.bak';
  const backupTemporary = backup + '.tmp';
  const bytes = db.export();
  writeDurableFile(temporary, Buffer.from(bytes));
  if (fs.existsSync(target)) {
    fs.copyFileSync(target, backupTemporary);
    const backupFd = fs.openSync(backupTemporary, 'r+');
    try { fs.fsyncSync(backupFd); } finally { fs.closeSync(backupFd); }
    fs.renameSync(backupTemporary, backup);
  }
  fs.renameSync(temporary, target);
}
function persistMutation(mutate) {
  if (!db) throw new Error('SQLite no está inicializada.');
  const snapshot = db.export();
  try {
    const result = mutate();
    persistDb();
    return result;
  } catch (error) {
    try {
      restoreDatabaseSnapshot(snapshot);
    } catch (restoreError) {
      throw new Error('Falló la persistencia y también la restauración de SQLite. No continúe operando; conserve el archivo y el respaldo para recuperación. Error original: ' + (error.message || String(error)) + '. Error de restauración: ' + (restoreError.message || String(restoreError)));
    }
    throw error;
  }
}
function run(sql, params = []) {
  const stmt = db.prepare(sql);
  try { stmt.run(params); } finally { stmt.free(); }
}
function one(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    return stmt.step() ? stmt.getAsObject() : null;
  } finally { stmt.free(); }
}
function all(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally { stmt.free(); }
}
function initializeSchema() {
  db.run(`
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
    CREATE INDEX IF NOT EXISTS idx_fiscal_documents_transaction
      ON fiscal_documents(transaction_type, transaction_id);
    CREATE TABLE IF NOT EXISTS network_sync_events (
      event_id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      payload TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_network_sync_events_created ON network_sync_events(created_at);
    CREATE TABLE IF NOT EXISTS local_operation_outbox (
      event_id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL,
      device_seq INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','acked','conflict')),
      acked_at TEXT,
      UNIQUE(device_id, device_seq)
    );
    CREATE INDEX IF NOT EXISTS idx_outbox_pending ON local_operation_outbox(status, device_seq);
    CREATE TABLE IF NOT EXISTS network_received_operations (
      event_id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL,
      device_seq INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      payload TEXT NOT NULL,
      received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(device_id, device_seq)
    );
    CREATE TABLE IF NOT EXISTS schema_migrations (migration_key TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS app_users (
      username TEXT PRIMARY KEY COLLATE NOCASE,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','cajero')),
      cashbox TEXT NOT NULL DEFAULT '—',
      password_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_app_users_role_active ON app_users(role, active);
    // Desactivar y convertir registros heredados de contador: el perfil ya no existe y no debe conservar acceso.
    run("UPDATE app_users SET active=0,role='cajero',cashbox='01',updated_at=CURRENT_TIMESTAMP WHERE role='contador'");
    CREATE TABLE IF NOT EXISTS cashbox_sequences (
      cashbox_id TEXT NOT NULL,
      operation_type TEXT NOT NULL,
      last_value INTEGER NOT NULL DEFAULT 0 CHECK (last_value >= 0),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (cashbox_id, operation_type)
    );
    CREATE TABLE IF NOT EXISTS device_sequences (
      device_id TEXT PRIMARY KEY,
      last_seq INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_received_operations_device_seq ON network_received_operations(device_id, device_seq);
    CREATE TABLE IF NOT EXISTS fiscal_network_jobs (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT NOT NULL UNIQUE,
      source_device_id TEXT NOT NULL,
      source_cashbox TEXT NOT NULL,
      source_cashier TEXT NOT NULL,
      source_station TEXT NOT NULL,
      sale_id TEXT NOT NULL,
      invoice_json TEXT NOT NULL,
      invoice_hash TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending','processing','issued','rejected','uncertain')),
      created_at TEXT NOT NULL,
      started_at TEXT,
      finished_at TEXT,
      result_json TEXT,
      error TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_fiscal_network_jobs_status_created
      ON fiscal_network_jobs(status, created_at);
  `);
  persistDb();
}
async function initializeDatabase() {
  const SQL = await initSqlJs({ locateFile: (file) => require.resolve('sql.js/dist/' + file) });
  SqlDatabase = SQL.Database;
  const file = userDbPath();
  const opened = openOrRecoverDatabase({ SQL, file, allowCreate: !priorUserDataDetected });
  db = opened.database;
  if (opened.recovered) console.warn('SIFER360 recuperó la base SQLite desde el respaldo automático:', opened.source, opened.corruptFile || '');
  initializeSchema();
  const stateRowForSequenceMigration = one('SELECT payload FROM app_state WHERE id=1');
  const sequenceMigrationApplied = migrateCashboxSequenceCategories({ db, state: stateRowForSequenceMigration ? JSON.parse(stateRowForSequenceMigration.payload) : {}, persist: () => persistDb(), restore: snapshot => restoreDatabaseSnapshot(snapshot) });
  if (opened.recovered && !sequenceMigrationApplied) persistDb();
  dbConfigPath = path.join(app.getPath('userData'), 'database-mode.json');
  databaseMode = 'sqlite';
  try {
    fs.writeFileSync(dbConfigPath, JSON.stringify({ mode: 'sqlite', updatedAt: new Date().toISOString() }, null, 2), 'utf8');
  } catch {}
}
async function setMode(mode) {
  databaseMode = 'sqlite';
  return { mode: 'sqlite', databasePath: userDbPath() };
}
function createFiscalNetworkQueueStore() {
  return {
    getByKey: key => one('SELECT * FROM fiscal_network_jobs WHERE idempotency_key=?', [String(key)]),
    getById: id => one('SELECT * FROM fiscal_network_jobs WHERE id=?', [String(id)]),
    insertPending(job) {
      const id = crypto.randomUUID();
      persistMutation(() => run(
        'INSERT INTO fiscal_network_jobs(id,idempotency_key,source_device_id,source_cashbox,source_cashier,source_station,sale_id,invoice_json,invoice_hash,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        [id,job.idempotencyKey,job.sourceDeviceId,job.cashbox,job.cashier,job.station,job.saleId,job.invoiceJson,job.invoiceHash,'pending',job.createdAt]
      ));
      return one('SELECT * FROM fiscal_network_jobs WHERE id=?', [id]);
    },
    nextPending: () => one("SELECT * FROM fiscal_network_jobs WHERE status='pending' ORDER BY created_at,id LIMIT 1"),
    markProcessing(id, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='processing',started_at=?,error='' WHERE id=? AND status='pending'", [at,id]));
    },
    markIssued(id, result, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='issued',result_json=?,finished_at=?,error='' WHERE id=? AND status='processing'", [JSON.stringify(result),at,id]));
    },
    markUncertain(id, error, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='uncertain',error=?,finished_at=? WHERE id=? AND status='processing'", [String(error).slice(0,1000),at,id]));
    },
    markRejected(id, error, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='rejected',error=?,finished_at=? WHERE id=? AND status='processing'", [String(error).slice(0,1000),at,id]));
    },
    markReconciledIssued(id, result, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='issued',result_json=?,finished_at=?,error='Conciliación manual: emisión verificada físicamente.' WHERE id=? AND status='uncertain'", [JSON.stringify(result),at,id]));
    },
    markReconciledNotIssued(id, note, at) {
      persistMutation(() => run("UPDATE fiscal_network_jobs SET status='rejected',error=?,finished_at=? WHERE id=? AND status='uncertain'", ['Conciliación manual: '+String(note).slice(0,800),at,id]));
    },
    hasUncertain: () => !!one("SELECT id FROM fiscal_network_jobs WHERE status='uncertain' LIMIT 1"),
    recoverProcessing(at) {
      const rows=all("SELECT id FROM fiscal_network_jobs WHERE status='processing'");
      if(rows.length) persistMutation(() => run("UPDATE fiscal_network_jobs SET status='uncertain',error='El servidor se reinició durante el envío; requiere conciliación manual.',finished_at=? WHERE status='processing'", [at]));
      return rows;
    },
    list(limit) { return all('SELECT id,idempotency_key,source_device_id,source_cashbox,source_cashier,source_station,sale_id,status,created_at,started_at,finished_at,result_json,error FROM fiscal_network_jobs ORDER BY created_at DESC LIMIT ?', [limit]); }
  };
}
function ensureFiscalNetworkQueue() {
  if (fiscalNetworkQueue) return fiscalNetworkQueue;
  fiscalNetworkQueueRecovered = false;
  fiscalNetworkQueue = createFiscalNetworkQueue({
    store: createFiscalNetworkQueueStore(),
    resolveProfile: async cashbox => {
      const row=one('SELECT payload FROM app_state WHERE id=1');
      const state=row?JSON.parse(row.payload||'{}'):{};
      const profile=state&&state.cfg&&state.cfg.fiscalPrinters&&state.cfg.fiscalPrinters[String(cashbox)];
      return profile?{...profile}:null;
    },
    emitInvoice: (profile,invoice) => FiscalPrinterManager.emitInvoice(profile,invoice)
  });
  return fiscalNetworkQueue;
}
function publicFiscalNetworkJob(job) {
  if(!job)return null;
  let result=null;
  try{result=job.result_json?JSON.parse(job.result_json):null;}catch{}
  return {id:job.id,idempotencyKey:job.idempotency_key,status:job.status,cashbox:job.source_cashbox,cashier:job.source_cashier,station:job.source_station,sourceDeviceId:job.source_device_id,saleId:job.sale_id,createdAt:job.created_at,startedAt:job.started_at,finishedAt:job.finished_at,result,error:job.error||''};
}
async function startLanServer(requestedPort) {
  if (fiscalNetworkQueue && fiscalNetworkQueue.isBusy()) throw new Error('No se puede reiniciar el servidor LAN mientras se transmite una factura fiscal. Espere a que termine el comando o consulte el estado de la impresora.');
  if (networkConfig.role === 'client' || networkConfig.serverPromotionBlocked) throw new Error('Este equipo ya fue cliente LAN y su SQLite local no se considera autoridad. No puede convertirse en servidor automáticamente; restaure o migre la base central mediante un procedimiento explícito antes de promoverlo.');
  if (!db) await initializeDatabase();
  const fiscalQueue = ensureFiscalNetworkQueue();
  const fiscalRecovery = await fiscalQueue.recover();
  fiscalNetworkQueueRecovered = true;
  if (!fiscalRecovery.blocked) fiscalQueue.pump().catch(() => {});
  const port = normalizeLanPort(requestedPort || networkConfig.port || 38760);
  if (networkServer) {
    const previousServer = networkServer;
    await new Promise(resolve => previousServer.close(() => resolve()));
    networkServer = null;
  }
  if (!safeStorage.isEncryptionAvailable()) throw new Error('El cifrado seguro del sistema operativo no está disponible; no se iniciará el servidor LAN.');
  const identity = await ensureServerCertificate({ directory: app.getPath('userData'), deviceId: networkConfig.deviceId, encryptPrivateKey: pem => safeStorage.encryptString(pem).toString('base64'), decryptPrivateKey: value => safeStorage.decryptString(Buffer.from(value, 'base64')) });
  const previousConfig = { ...networkConfig };
  networkConfig = { ...networkConfig, role: 'server', host: '', port, token: networkConfig.token || crypto.randomBytes(24).toString('hex'), tlsFingerprint: identity.fingerprint, serverCert: '' };
  try {
    saveNetworkConfig();
    networkServer = https.createServer({ key: identity.key, cert: identity.cert }, async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (!isLanAddress(req.socket.remoteAddress)) return sendJson(res, 403, { error: 'Acceso permitido únicamente desde la red local.' });
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': 'null', 'Access-Control-Allow-Headers': 'content-type,authorization', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' }); return res.end(); }
    if (!hasValidBearerToken(req.headers.authorization, networkConfig.token)) return sendJson(res, 401, { error: 'No autorizado' });
    if (url.pathname === '/api/health' && req.method === 'GET') return sendJson(res, 200, { ok: true, deviceId: networkConfig.deviceId, role: 'server', protocol: 1 });
    if (url.pathname === '/api/auth/session' && req.method === 'POST') {
      const body=await readBody(req),session=authSessions.get(String(body.token||''));
      if(!session||session.expiresAt<=Date.now())return sendJson(res,200,{user:null,valid:false});
      return sendJson(res,200,{user:session.user,valid:true});
    }
    if (url.pathname === '/api/auth/logout' && req.method === 'POST') {
      const body=await readBody(req);authSessions.delete(String(body.token||''));return sendJson(res,200,{ok:true});
    }
    if (url.pathname === '/api/auth/login' && req.method === 'POST') {
      try {
        const credentials=await readBody(req);
        const username=String(credentials.username||'').trim();
        const password=typeof credentials.password==='string'?credentials.password:'';
        if(!username||!password||username.length>64||password.length>1024)return sendJson(res,400,{error:'Usuario o contraseña incorrectos.'});
        const user=one('SELECT username,name,role,cashbox,password_hash FROM app_users WHERE username=? COLLATE NOCASE AND active=1',[username]);
        if(!user||!(await verifyPassword(password,user.password_hash)))return sendJson(res,401,{error:'Usuario o contraseña incorrectos.'});
        const token=crypto.randomBytes(32).toString('hex');
        const safeUser=publicUser(user);
        const expiresAt=Date.now()+12*60*60*1000;
        authSessions.set(token,{user:safeUser,expiresAt});
        return sendJson(res,200,{token,user:safeUser,expiresAt});
      }catch(error){return sendJson(res,400,{error:error.message||'No se pudo autenticar el usuario.'});}
    }
    if (url.pathname === '/api/fiscal/queue' && req.method === 'POST') {
      try {
        const body=await readBody(req);
        const userSession=authSessions.get(String(body.userSessionToken||''));
        if(!userSession||userSession.expiresAt<=Date.now())return sendJson(res,401,{error:'La sesión del cajero expiró. Inicie sesión nuevamente.'});
        const authenticatedUser=userSession.user;
        if(!['admin','cajero'].includes(authenticatedUser.role))return sendJson(res,403,{error:'El rol de usuario no puede emitir documentos fiscales desde el POS.'});
        const cashbox=String(body.cashbox||'').trim();
        const cashier=String(body.cashier||'').trim();
        const station=String(body.station||'').trim();
        const sourceDeviceId=String(body.sourceDeviceId||'').trim();
        if(!cashbox||!cashier||!station||!sourceDeviceId||!body.saleId||!body.idempotencyKey||!body.invoice) return sendJson(res,400,{error:'Faltan datos de origen o factura para la cola fiscal.'});
        if(String(cashier)!==String(authenticatedUser.name))return sendJson(res,403,{error:'El cajero de origen no coincide con el usuario autenticado.'});
        if(authenticatedUser.role==='cajero'&&String(authenticatedUser.cashbox)!==cashbox)return sendJson(res,403,{error:'El usuario autenticado no está asignado a la caja indicada.'});
        if(!/^[A-Za-z0-9._:-]{8,180}$/.test(String(body.idempotencyKey))||! /^[A-Za-z0-9._:-]{8,80}$/.test(sourceDeviceId)) return sendJson(res,400,{error:'Identificador de trabajo o dispositivo inválido.'});
        if(body.invoice.idempotencyKey!==body.idempotencyKey) return sendJson(res,400,{error:'La clave idempotente de la factura no coincide.'});
        const invoice={...body.invoice,origin:{...(body.invoice.origin||{}),cashbox,cashier,terminal:station,deviceId:sourceDeviceId},footerLines:['CAJA: '+cashbox,'CAJERO: '+cashier,'TERMINAL: '+station].map(x=>String(x).slice(0,40))};
        const queue=ensureFiscalNetworkQueue();
        const accepted=queue.enqueue({idempotencyKey:body.idempotencyKey,cashbox,cashier,station,sourceDeviceId,saleId:body.saleId,invoice});
        return sendJson(res,202,{ok:true,duplicate:accepted.duplicate,job:publicFiscalNetworkJob(accepted.job)});
      } catch(error) { return sendJson(res,400,{error:error.message||'No se pudo registrar el trabajo fiscal.'}); }
    }
    if (url.pathname.startsWith('/api/fiscal/queue/') && req.method === 'POST' && url.pathname.endsWith('/reconcile')) {
      try {
        const key=decodeURIComponent(url.pathname.slice('/api/fiscal/queue/'.length,-'/reconcile'.length));
        const body=await readBody(req);
        const username=String(body.adminUsername||'').trim();
        const admin=one("SELECT username,role,password_hash FROM app_users WHERE username=? COLLATE NOCASE AND active=1",[username]);
        if(!admin||admin.role!=='admin'||!(await verifyPassword(String(body.password||''),admin.password_hash))) return sendJson(res,403,{error:'Credenciales de administrador incorrectas.'});
        const job=await ensureFiscalNetworkQueue().reconcile(key,body.decision,body.details||{});
        return sendJson(res,200,{ok:true,job:publicFiscalNetworkJob(job)});
      } catch(error) { return sendJson(res,400,{error:error.message||'No se pudo conciliar el trabajo fiscal.'}); }
    }
    if (url.pathname === '/api/fiscal/queue' && req.method === 'GET') {
      const jobs=ensureFiscalNetworkQueue().list(200).map(publicFiscalNetworkJob);
      return sendJson(res,200,{ok:true,jobs});
    }
    if (url.pathname.startsWith('/api/fiscal/queue/') && req.method === 'GET') {
      const key=decodeURIComponent(url.pathname.slice('/api/fiscal/queue/'.length));
      const job=ensureFiscalNetworkQueue().get(key);
      return sendJson(res,job?200:404,job?{ok:true,job:publicFiscalNetworkJob(job)}:{error:'Trabajo fiscal no encontrado.'});
    }
    if (url.pathname === '/api/documents' && req.method === 'GET') {
      const type = url.searchParams.get('transactionType');
      const transactionId = url.searchParams.get('transactionId');
      const documents = type && transactionId
        ? all('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,created_at AS createdAt,notes FROM fiscal_documents WHERE transaction_type=? AND transaction_id=? ORDER BY created_at DESC', [type, transactionId])
        : all('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,created_at AS createdAt,notes FROM fiscal_documents ORDER BY created_at DESC');
      return sendJson(res, 200, { ok: true, documents });
    }
    if (url.pathname === '/api/documents' && req.method === 'POST') {
      try {
        const doc = await readBody(req);
        if (!doc || !doc.id || !['sale','purchase'].includes(doc.transactionType) || !doc.transactionId || !doc.dataUrl) return sendJson(res, 400, { error: 'Documento incompleto.' });
        if (String(doc.dataUrl).length > 4300000) return sendJson(res, 413, { error: 'El archivo supera el límite local de 3 MB.' });
        const databaseBefore = db.export();
        run('INSERT OR REPLACE INTO fiscal_documents(id,transaction_type,transaction_id,file_name,mime_type,file_size,sha256,data_url,created_at,notes) VALUES(?,?,?,?,?,?,?,?,?,?)',
          [String(doc.id), doc.transactionType, String(doc.transactionId), String(doc.fileName || 'documento'), String(doc.mimeType || 'application/octet-stream'), Number(doc.fileSize || 0), String(doc.sha256 || ''), String(doc.dataUrl), String(doc.createdAt || new Date().toISOString()), String(doc.notes || '')]);
        try { persistDb(); } catch (error) { restoreDatabaseSnapshot(databaseBefore); throw error; }
        return sendJson(res, 200, { ok: true, durable: 'server-sqlite' });
      } catch (error) { return sendJson(res, 400, { error: error.message || 'No se pudo guardar el documento.' }); }
    }
    if (url.pathname.startsWith('/api/documents/') && req.method === 'GET') {
      const id = decodeURIComponent(url.pathname.slice('/api/documents/'.length));
      const document = one('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,data_url AS dataUrl,created_at AS createdAt,notes FROM fiscal_documents WHERE id=?', [id]);
      return sendJson(res, document ? 200 : 404, document ? { ok: true, document } : { error: 'Documento no encontrado.' });
    }
    if (url.pathname.startsWith('/api/documents/') && req.method === 'DELETE') {
      const id = decodeURIComponent(url.pathname.slice('/api/documents/'.length));
      const databaseBefore = db.export();
      run('DELETE FROM fiscal_documents WHERE id=?', [id]);
      try { persistDb(); } catch (error) { restoreDatabaseSnapshot(databaseBefore); throw error; }
      return sendJson(res, 200, { ok: true, durable: 'server-sqlite' });
    }
    if (url.pathname === '/api/sequences/next' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const result = allocateCashboxSequence(body.cashbox, body.operation);
        return sendJson(res, 200, result);
      } catch (error) { return sendJson(res, 400, { error: error.message || 'No se pudo reservar el consecutivo.' }); }
    }
    if (url.pathname === '/api/sync/events' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        if (!body || !Array.isArray(body.events) || body.events.length > 500) return sendJson(res, 400, { error: 'Lote inválido (máximo 500 operaciones).' });
        const result = applyIncomingEvents({
          db,
          events: body.events,
          persist: () => persistDb(),
          restore: snapshot => restoreDatabaseSnapshot(snapshot),
          statePayloadHash
        });
        return sendJson(res, 200, result);
      } catch (error) { return sendJson(res, 400, { error: error.message || 'Error recibiendo operaciones' }); }
    }
    if (url.pathname === '/api/sync/events' && req.method === 'GET') {
      const events = all('SELECT event_id AS eventId,device_id AS deviceId,device_seq AS deviceSeq,event_type AS eventType,entity_type AS entityType,entity_id AS entityId,occurred_at AS occurredAt,payload FROM network_received_operations ORDER BY received_at LIMIT 1000').map(ev => ({ ...ev, payload: JSON.parse(ev.payload) }));
      return sendJson(res, 200, { ok: true, events });
    }
    if (url.pathname === '/api/sync/state' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        if (!body || !body.state || typeof body.state !== 'object' || Array.isArray(body.state) || !body.deviceId || typeof body.expectedHash !== 'string') return sendJson(res, 400, { error: 'Paquete incompleto o sin versión de origen' });
        const incoming = body.state;
        const existing = one('SELECT payload FROM app_state WHERE id=1');
        const currentHash = statePayloadHash(existing ? existing.payload : '');
        if (body.expectedHash !== currentHash) return sendJson(res, 409, { error: 'La base central cambió desde la última lectura. Recargue los datos del servidor antes de volver a guardar.', conflict: true, stateHash: currentHash });
        const current = existing ? JSON.parse(existing.payload) : {};
        const merged = mergeStateRecords(current, incoming);
        const eventId = String(body.deviceId) + '-' + crypto.createHash('sha256').update(JSON.stringify(incoming)).digest('hex');
        persistMutation(() => {
          run('INSERT INTO app_state(id,payload,updated_at) VALUES(1,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=CURRENT_TIMESTAMP', [JSON.stringify(merged)]);
          run('INSERT OR IGNORE INTO network_sync_events(event_id,device_id,created_at,payload) VALUES(?,?,?,?)', [eventId, String(body.deviceId), new Date().toISOString(), JSON.stringify({ state: incoming })]);
        });
        const savedRow = one('SELECT payload FROM app_state WHERE id=1');
        return sendJson(res, 200, { ok: true, state: merged, stateHash: statePayloadHash(savedRow && savedRow.payload), serverDeviceId: networkConfig.deviceId, updatedAt: new Date().toISOString() });
      } catch (error) { return sendJson(res, 400, { error: error.message || 'Error sincronizando' }); }
    }

    if (url.pathname === '/api/sync/state' && req.method === 'GET') {
      const row = one('SELECT payload FROM app_state WHERE id=1');
      return sendJson(res, 200, { ok: true, state: row ? JSON.parse(row.payload) : null, stateHash: statePayloadHash(row && row.payload), serverDeviceId: networkConfig.deviceId, updatedAt: new Date().toISOString() });
    }
    return sendJson(res, 404, { error: 'Ruta no encontrada' });
  });
  await new Promise((resolve, reject) => { networkServer.once('error', reject); networkServer.listen(port, '0.0.0.0', () => { networkServer.removeListener('error', reject); resolve(); }); });
    startDiscoveryServer();
    return { ...networkConfig, running: true, addresses: localAddresses() };
  } catch (error) {
    stopDiscoveryServer();
    const failedServer = networkServer;
    networkServer = null;
    if (failedServer) await new Promise(resolve => { try { failedServer.close(() => resolve()); } catch { resolve(); } });
    networkConfig = previousConfig;
    try { saveNetworkConfig(); }
    catch (rollbackError) { throw new Error('No se pudo iniciar el servidor LAN y tampoco restaurar su configuración anterior. No use este equipo como servidor hasta revisar network-mode.json. ' + (rollbackError.message || String(rollbackError))); }
    throw error;
  }
}
function allocateCashboxSequence(cashboxId, operationType) {
  if (!db) throw new Error('La base SQLite central no está disponible para reservar consecutivos.');
  const statement = db.prepare('SELECT payload FROM app_state WHERE id=1');
  let state = {};
  try {
    if (statement.step()) {
      const row = statement.getAsObject();
      state = JSON.parse(String(row.payload || '{}'));
    }
  } finally { statement.free(); }
  const minimumValue = getCashboxSequenceMinimum(state, cashboxId, operationType);
  return allocateCashboxSequenceDurable({ db, cashboxId, operationType, minimumValue, persist: () => persistDb(), restore: snapshot => restoreDatabaseSnapshot(snapshot) });
}
function requestPinnedJson(route, options = {}) {
  if (options.body && Buffer.byteLength(options.body, 'utf8') > MAX_SYNC_BODY) throw new Error('La operación supera el límite de tamaño permitido para sincronización LAN.');
  const agent = createPinnedAgent(networkConfig.serverCert, networkConfig.tlsFingerprint);
  return new Promise((resolve, reject) => {
    const request = https.request({
      hostname: networkConfig.host,
      port: networkConfig.port,
      path: route,
      method: options.method || 'GET',
      headers: { Authorization: 'Bearer ' + networkConfig.token, ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) },
      agent,
      timeout: options.timeoutMs || 10000
    }, response => {
      let raw = '';
      let receivedBytes = 0;
      response.setEncoding('utf8');
      response.on('data', chunk => { receivedBytes += Buffer.byteLength(chunk, 'utf8'); if (receivedBytes > MAX_SYNC_BODY) { request.destroy(new Error('La respuesta del servidor LAN excede el límite permitido.')); return; } raw += chunk; });
      response.on('end', () => {
        agent.destroy();
        let result = {};
        try { result = JSON.parse(raw || '{}'); } catch { return reject(new Error('El servidor LAN devolvió una respuesta JSON inválida.')); }
        if (response.statusCode < 200 || response.statusCode >= 300 || result.ok === false) {
          const error=new Error((response.statusCode === 409 ? 'Conflicto de concurrencia: ' : '') + (result.error || 'El servidor LAN no confirmó la operación (' + response.statusCode + ').'));
          error.statusCode=response.statusCode;
          return reject(error);
        }
        resolve(result);
      });
    });
    request.on('timeout', () => request.destroy(new Error('Tiempo agotado al comunicarse con el servidor LAN.')));
    request.on('error', error => { agent.destroy(); reject(error); });
    if (options.body) request.write(options.body);
    request.end();
  });
}
async function clientApi(route, options = {}) {
  if (networkConfig.role !== 'client' || !networkConfig.host || !networkConfig.token || !networkConfig.serverCert || !networkConfig.tlsFingerprint) throw new Error('Cliente sin conexión segura configurada al servidor LAN.');
  assertLanHost(networkConfig.host);
  return requestPinnedJson(route, options);
}
async function flushClientOutbox() {
  if (networkConfig.role !== 'client' || !networkConfig.host || !clientOutbox) return { pending: 0, accepted: [], conflicts: [] };
  const currentStatus = clientOutbox.status();
  if (currentStatus.conflicts > 0) throw new Error('Hay conflictos LAN sin resolver. Se bloqueó el snapshot completo hasta conciliar las operaciones afectadas.');
  const pending = clientOutbox.pending().slice(0, 500);
  const foreignServerEvents = pending.filter(event => !event.serverDeviceId || event.serverDeviceId !== networkConfig.serverDeviceId);
  if (foreignServerEvents.length) {
    clientOutbox.conflict(foreignServerEvents.map(event => event.eventId), 'server-identity-changed');
    throw new Error('La cola LAN contiene operaciones del servidor anterior. No se enviarán a otra base de datos; concilie esas operaciones antes de cambiar de servidor.');
  }
  if (!pending.length) return { pending: 0, accepted: [], conflicts: [] };
  const result = await clientApi('/api/sync/events', { method: 'POST', body: JSON.stringify({ events: pending.map(({ status, conflictReason, serverDeviceId, ...event }) => event) }) });
  const conflicts = Array.isArray(result.conflicts) ? result.conflicts : [];
  const conflictIds = new Set(conflicts.map(item => String(item.eventId)));
  const accepted = [...(result.accepted || []), ...(result.duplicates || [])].map(String).filter(id => !conflictIds.has(id));
  clientOutbox.acknowledge(accepted);
  for (const conflict of conflicts) clientOutbox.conflict([String(conflict.eventId)], conflict.reason || 'conflicto-servidor');
  if (typeof result.stateHash === 'string') networkConfig.serverStateHash = result.stateHash;
  saveNetworkConfig();
  if (conflicts.length) throw new Error('El servidor detectó conflictos en operaciones LAN. Se detuvo la sincronización del snapshot para evitar sobrescribir registros; revise la cola de operaciones.');
  return { pending: clientOutbox.status().pending, accepted, conflicts };
}
function registerNetworkIpc() {
  ipcMain.handle('fiscal-network:submit', async (_e,input={}) => {
    const payload={...input,sourceDeviceId:networkConfig.deviceId,station:String(input.station||os.hostname())};
    if(networkConfig.role==='server'){
      const session=authSessions.get(String(input.userSessionToken||''));
      if(!session||session.expiresAt<=Date.now())throw new Error('La sesión del cajero expiró. Inicie sesión nuevamente.');
      if(!['admin','cajero'].includes(session.user.role))throw new Error('El rol de usuario no puede emitir documentos fiscales desde el POS.');
      if(String(input.cashier)!==String(session.user.name))throw new Error('El cajero no coincide con la sesión autenticada.');
      if(session.user.role==='cajero'&&String(input.cashbox)!==String(session.user.cashbox))throw new Error('El usuario no está asignado a la caja indicada.');
      if(payload.invoice&&typeof payload.invoice==='object')payload.invoice={...payload.invoice,origin:{...(payload.invoice.origin||{}),cashbox:String(input.cashbox),cashier:session.user.name,terminal:os.hostname(),deviceId:networkConfig.deviceId},footerLines:['CAJA: '+String(input.cashbox),'CAJERO: '+session.user.name,'TERMINAL: '+os.hostname()].map(x=>String(x).slice(0,40))};
    }
    if(networkConfig.role!=='server'&&payload.invoice&&typeof payload.invoice==='object')payload.invoice={...payload.invoice,origin:{...(payload.invoice.origin||{}),cashbox:payload.cashbox,cashier:payload.cashier,terminal:payload.station,deviceId:payload.sourceDeviceId}};
    if(networkConfig.role==='client') return clientApi('/api/fiscal/queue',{method:'POST',body:JSON.stringify(payload),timeoutMs:15000});
    if(networkConfig.role==='server'){
      const queue=ensureFiscalNetworkQueue();
      if(!fiscalNetworkQueueRecovered){const recovery=await queue.recover();fiscalNetworkQueueRecovered=true;if(!recovery.blocked)queue.pump().catch(()=>{});}
      const accepted=queue.enqueue(payload);
      return {ok:true,duplicate:accepted.duplicate,job:publicFiscalNetworkJob(accepted.job)};
    }
    throw new Error('La impresora fiscal compartida requiere que este equipo esté conectado como cliente o servidor LAN activo.');
  });
  ipcMain.handle('fiscal-network:status', async (_e,key) => {
    if(networkConfig.role==='client') {
      try{
        const result=await clientApi('/api/fiscal/queue/'+encodeURIComponent(String(key)),{timeoutMs:10000});
        return result.job;
      }catch(error){if(error.statusCode===404)return {status:'missing'};throw error;}
    }
    const queue=ensureFiscalNetworkQueue();
    if(!fiscalNetworkQueueRecovered){await queue.recover();fiscalNetworkQueueRecovered=true;}
    return publicFiscalNetworkJob(queue.get(String(key)))||{status:'missing'};
  });
  ipcMain.handle('fiscal-network:list', async () => {
    if(networkConfig.role==='client') {
      const result=await clientApi('/api/fiscal/queue',{timeoutMs:10000});
      return result.jobs||[];
    }
    const queue=ensureFiscalNetworkQueue();
    if(!fiscalNetworkQueueRecovered){await queue.recover();fiscalNetworkQueueRecovered=true;}
    return queue.list(200).map(publicFiscalNetworkJob);
  });
  ipcMain.handle('fiscal-network:reconcile', async (_e,input={}) => {
    const username=String(input.adminUsername||'').trim();
    if(networkConfig.role==='client') {
      const key=String(input.idempotencyKey||'');
      const result=await clientApi('/api/fiscal/queue/'+encodeURIComponent(key)+'/reconcile',{method:'POST',body:JSON.stringify({adminUsername:username,password:String(input.password||''),decision:input.decision,details:input.details||{}}),timeoutMs:15000});
      return result.job;
    }
    const admin=one("SELECT username,role,password_hash FROM app_users WHERE username=? COLLATE NOCASE AND active=1",[username]);
    if(!admin||admin.role!=='admin'||!(await verifyPassword(String(input.password||''),admin.password_hash))) throw new Error('Credenciales de administrador incorrectas.');
    if(networkConfig.role!=='server') throw new Error('La conciliación de la cola fiscal debe realizarse en el equipo servidor.');
    const queue=ensureFiscalNetworkQueue();
    if(!fiscalNetworkQueueRecovered){await queue.recover();fiscalNetworkQueueRecovered=true;}
    const job=await queue.reconcile(String(input.idempotencyKey||''),input.decision,input.details||{});
    return publicFiscalNetworkJob(job);
  });
  ipcMain.handle('network:status', () => ({ ...networkConfig, running: !!networkServer, addresses: localAddresses() }));
  ipcMain.handle('network:flush-outbox', async () => {
    if (networkConfig.role !== 'client') return { pending: 0, accepted: [], conflicts: [] };
    if (!networkConfig.host || !networkConfig.token) throw new Error('Cliente LAN desconectado. No se confirma ninguna operación pendiente.');
    assertLanHost(networkConfig.host);
    return flushClientOutbox();
  });
  ipcMain.handle('network:operation-create', async (_e, input = {}) => {
    if (networkConfig.role === 'client') {
      const eventType = String(input.eventType || '').trim();
      const entityType = String(input.entityType || '').trim();
      const entityId = String(input.entityId || '').trim();
      if (!eventType || !entityType || !entityId || !input.payload || typeof input.payload !== 'object' || Array.isArray(input.payload)) throw new Error('Operación incompleta: tipo, entidad, identificador y payload son obligatorios.');
      const event = clientOutbox.enqueue({ ...input, eventType, entityType, entityId, serverDeviceId: networkConfig.serverDeviceId });
      let deliveryError = '';
      try { await flushClientOutbox(); } catch (error) {
        deliveryError = error.message || String(error);
      }
      const delivery = clientOutbox.get(event.eventId);
      return {
        ...event,
        payload: JSON.stringify(event.payload),
        status: delivery ? delivery.status : 'pending',
        durable: 'client-outbox',
        serverConfirmed: !!delivery && delivery.status === 'acked',
        deliveryError: deliveryError || (delivery && delivery.conflictReason) || ''
      };
    }
    const eventType = String(input.eventType || '').trim();
    const entityType = String(input.entityType || '').trim();
    const entityId = String(input.entityId || '').trim();
    if (!eventType || !entityType || !entityId || !input.payload || typeof input.payload !== 'object' || Array.isArray(input.payload)) {
      throw new Error('Operación incompleta: tipo, entidad, identificador y payload son obligatorios.');
    }
    const eventId = String(input.eventId || crypto.randomUUID());
    const occurredAt = String(input.occurredAt || new Date().toISOString());
    const payload = JSON.stringify(input.payload);
    const databaseBefore = db.export();
    let transactionCommitted = false;
    db.run('BEGIN IMMEDIATE');
    try {
      const duplicate = one('SELECT event_id,device_id,event_type,entity_type,entity_id,occurred_at,payload FROM local_operation_outbox WHERE event_id=?', [eventId]);
      if (duplicate) {
        const sameEvent = duplicate.device_id === networkConfig.deviceId &&
          duplicate.event_type === eventType && duplicate.entity_type === entityType &&
          duplicate.entity_id === entityId && duplicate.occurred_at === occurredAt &&
          duplicate.payload === payload;
        if (!sameEvent) throw new Error('El identificador de operación ya fue usado con datos diferentes; no se registró una segunda operación.');
        db.run('COMMIT');
        transactionCommitted = true;
        return one('SELECT * FROM local_operation_outbox WHERE event_id=?', [eventId]);
      }
      run('INSERT OR IGNORE INTO device_sequences(device_id,last_seq) VALUES(?,0)', [networkConfig.deviceId]);
      run('UPDATE device_sequences SET last_seq=last_seq+1 WHERE device_id=?', [networkConfig.deviceId]);
      const seq = Number(one('SELECT last_seq FROM device_sequences WHERE device_id=?', [networkConfig.deviceId]).last_seq);
      run('INSERT INTO local_operation_outbox(event_id,device_id,device_seq,event_type,entity_type,entity_id,occurred_at,payload,status) VALUES(?,?,?,?,?,?,?,?,\'pending\')',
        [eventId, networkConfig.deviceId, seq, eventType, entityType, entityId, occurredAt, payload]);
      db.run('COMMIT');
      transactionCommitted = true;
      try { persistDb(); }
      catch (persistError) {
        restoreDatabaseSnapshot(databaseBefore);
        throw new Error('No se confirmó el registro de auditoría en SQLite; se restauró el estado anterior y no se confirmó la operación. ' + (persistError.message || String(persistError)));
      }
      return one('SELECT * FROM local_operation_outbox WHERE event_id=?', [eventId]);
    } catch (error) {
      if (!transactionCommitted) { try { db.run('ROLLBACK'); } catch {} }
      throw error;
    }
  });
  ipcMain.handle('network:operation-pending', () => networkConfig.role === 'client' ? (clientOutbox ? clientOutbox.pending() : []) : all("SELECT event_id AS eventId,device_id AS deviceId,device_seq AS deviceSeq,event_type AS eventType,entity_type AS entityType,entity_id AS entityId,occurred_at AS occurredAt,payload,status FROM local_operation_outbox WHERE status='pending' ORDER BY device_seq LIMIT 500"));
  ipcMain.handle('network:operation-status', () => networkConfig.role === 'client' ? (clientOutbox ? clientOutbox.status() : { pending: 0, acknowledged: 0, conflicts: 0 }) : ({
    pending: Number(one("SELECT COUNT(*) AS n FROM local_operation_outbox WHERE status='pending'").n),
    acknowledged: Number(one("SELECT COUNT(*) AS n FROM local_operation_outbox WHERE status='acked'").n),
    conflicts: Number(one("SELECT COUNT(*) AS n FROM local_operation_outbox WHERE status='conflict'").n)
  }));
  ipcMain.handle('network:operation-conflicts', () => networkConfig.role === 'client'
    ? (clientOutbox ? clientOutbox.conflicts() : [])
    : all("SELECT event_id AS eventId,device_id AS deviceId,device_seq AS deviceSeq,event_type AS eventType,entity_type AS entityType,entity_id AS entityId,occurred_at AS occurredAt,payload,status FROM local_operation_outbox WHERE status='conflict' ORDER BY device_seq LIMIT 200"));
  ipcMain.handle('network:next-sequence', async (_e, input = {}) => {
    if (networkConfig.role === 'client') {
      if (!networkConfig.host || !networkConfig.token) throw new Error('Cliente sin conexión configurada al servidor.');
      assertLanHost(networkConfig.host);
      return clientApi('/api/sequences/next', { method: 'POST', body: JSON.stringify({ cashbox: input.cashbox, operation: input.operation }), timeoutMs: 8000 });
    }
    return allocateCashboxSequence(input.cashbox, input.operation);
  });
  ipcMain.handle('network:discover', () => discoverLanServers());
  ipcMain.handle('network:configure-server', (_e, opts = {}) => startLanServer(opts.port));
  ipcMain.handle('network:stop-server', async () => {
    if (fiscalNetworkQueue && fiscalNetworkQueue.isBusy()) throw new Error('No se puede detener el servidor LAN mientras la impresora fiscal está ejecutando un comando. Espere la confirmación o consulte la máquina.');
    if (networkServer) await new Promise(resolve => networkServer.close(resolve));
    networkServer = null;
    stopDiscoveryServer();
    if (networkConfig.role === 'server') networkConfig.role = 'standalone';
    saveNetworkConfig();
    return { ...networkConfig, running: false, addresses: localAddresses() };
  });
  ipcMain.handle('network:disconnect-client', async () => {
    if (networkConfig.role === 'client') {
      if (db) { try { db.close(); } catch {} db = null; }
      networkConfig = { ...networkConfig, role: 'client', host: '', token: '', serverCert: '', tlsFingerprint: '', serverStateHash: '', serverPromotionBlocked: true };
    }
    saveNetworkConfig();
    return { ...networkConfig, running: false, disconnected: true, addresses: localAddresses() };
  });
  ipcMain.handle('network:configure-client', async (_e, opts = {}) => {
    const host = String(opts.host || '').trim();
    const port = normalizeLanPort(opts.port || 38760);
    const token = String(opts.token || '').trim();
    const expectedFingerprint = String(opts.fingerprint || '').trim();
    if (!host || !token || !expectedFingerprint) throw new Error('Indica IP, clave de emparejamiento y huella TLS SHA-256 del servidor.');
    assertLanHost(host);
    const peer = await retrievePeerCertificate(host, port, 5000);
    if (!verifyFingerprint(peer.fingerprint, expectedFingerprint)) throw new Error('La huella TLS recibida no coincide con la mostrada físicamente en el servidor. No se enviaron credenciales.');
    const previous = networkConfig;
    networkConfig = { ...networkConfig, role: 'client', host, port, token, serverCert: peer.certificate, tlsFingerprint: peer.fingerprint, serverStateHash: '', serverPromotionBlocked: true };
    let health;
    try { health = await clientApi('/api/health', { timeoutMs: 5000 }); }
    catch (error) { networkConfig = previous; throw error; }
    const pendingForAnotherServer = clientOutbox.pending().some(event => !event.serverDeviceId || event.serverDeviceId !== health.deviceId);
    if (pendingForAnotherServer || clientOutbox.status().conflicts > 0) {
      networkConfig = previous;
      throw new Error('Esta PC conserva operaciones pendientes o conflictos del servidor anterior. No se cambiará de base central hasta conciliarlos.');
    }
    networkConfig.serverDeviceId = health.deviceId;
    try { saveNetworkConfig(); }
    catch (error) { networkConfig = previous; throw error; }
    if (db) { try { db.close(); } catch {} db = null; }
    return { ...networkConfig, running: false, addresses: localAddresses(), connected: true };
  });
  ipcMain.handle('network:sync-now', async (_e, state) => {
    if (networkConfig.role === 'server') {
      if (!networkServer) throw new Error('El servidor no está iniciado.');
      if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('Estado POS inválido para sincronización.');
      const row = one('SELECT payload FROM app_state WHERE id=1');
      const previous = row ? JSON.parse(row.payload) : {};
      const merged = mergeStateRecords(previous, state);
      persistMutation(() => {
        run('INSERT INTO app_state(id,payload,updated_at) VALUES(1,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=CURRENT_TIMESTAMP', [JSON.stringify(merged)]);
      });
      return { ok: true, state: merged, role: 'server', accountingEventsCaptured: 0, updatedAt: new Date().toISOString() };
    }
    if (networkConfig.role !== 'client') return { ok: false, state, role: 'standalone', message: 'Esta caja no está conectada a un servidor.' };
    if (!networkConfig.host || !networkConfig.token || !networkConfig.serverCert) throw new Error('Cliente LAN desconectado. No se usará SQLite local como autoridad; vuelva a emparejar con el servidor.');
    assertLanHost(networkConfig.host);
    await flushClientOutbox();
    const result = await clientApi('/api/sync/state', { method: 'POST', body: JSON.stringify({ deviceId: networkConfig.deviceId, state, expectedHash: networkConfig.serverStateHash || '' }), timeoutMs: 8000 });
    networkConfig.serverStateHash = result.stateHash;
    return { ok: true, state: result.state, role: 'client', updatedAt: result.updatedAt };
  });
}
function loadAccountingEngine() {
  if (!accountingEngineModule) accountingEngineModule = await import('../src/accounting/engine.mjs');
  return accountingEngineModule;
}
function accountingJournalWithLines(entryId) {
  const row = one('SELECT * FROM journal_entries WHERE id=?', [entryId]);
  if (!row) return null;
  const lines = all('SELECT account_code AS accountCode,debit_minor AS debitMinor,credit_minor AS creditMinor,presentation_debit_minor AS presentationDebitMinor,presentation_credit_minor AS presentationCreditMinor,description,third_party_id AS thirdPartyId,cost_center AS costCenter FROM journal_lines WHERE entry_id=? ORDER BY line_no', [entryId]).map(line => ({...line,debitMinor:Number(line.debitMinor),creditMinor:Number(line.creditMinor),presentationDebitMinor:line.presentationDebitMinor==null?null:Number(line.presentationDebitMinor),presentationCreditMinor:line.presentationCreditMinor==null?null:Number(line.presentationCreditMinor)}));
  return {
    id:row.id,sourceType:row.source_type,sourceId:row.source_id,entryDate:row.entry_date,periodId:row.period_id,
    currency:row.functional_currency,presentationCurrency:row.presentation_currency||row.functional_currency,
    exchangeRateId:row.exchange_rate_id||null,exchangeRateNumerator:Number(row.exchange_rate_numerator||1),
    exchangeRateDenominator:Number(row.exchange_rate_denominator||1),exchangeRateType:row.exchange_rate_type||null,
    exchangeRateSource:row.exchange_rate_source||null,presentationDebitMinor:row.presentation_debit_minor==null?null:Number(row.presentation_debit_minor),
    presentationCreditMinor:row.presentation_credit_minor==null?null:Number(row.presentation_credit_minor),
    ruleVersion:row.rule_version,description:row.description,status:row.status,
    debitMinor:Number(row.debit_minor),creditMinor:Number(row.credit_minor),createdAt:row.created_at,createdBy:row.created_by,
    approvedAt:row.approved_at,approvedBy:row.approved_by,postedAt:row.posted_at,postedBy:row.posted_by,
    reversesEntryId:row.reverses_entry_id,lines
  };
}
function insertJournalEntry(entry) {
  run(`INSERT INTO journal_entries(id,source_type,source_id,entry_date,period_id,functional_currency,presentation_currency,exchange_rate_id,exchange_rate_numerator,exchange_rate_denominator,exchange_rate_type,exchange_rate_source,presentation_debit_minor,presentation_credit_minor,rule_version,description,status,debit_minor,credit_minor,created_at,created_by,approved_at,approved_by,posted_at,posted_by,reverses_entry_id)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [entry.id,entry.sourceType,entry.sourceId,entry.entryDate,entry.periodId,entry.currency,entry.presentationCurrency||entry.currency,
      entry.exchangeRateId||null,entry.exchangeRateNumerator||1,entry.exchangeRateDenominator||1,entry.exchangeRateType||null,entry.exchangeRateSource||null,
      entry.presentationDebitMinor??entry.debitMinor,entry.presentationCreditMinor??entry.creditMinor,
      entry.ruleVersion,entry.description,entry.status,entry.debitMinor,entry.creditMinor,entry.createdAt,entry.createdBy,entry.approvedAt,entry.approvedBy,entry.postedAt,entry.postedBy,entry.reversesEntryId]);
  entry.lines.forEach((line,index)=>run('INSERT INTO journal_lines(id,entry_id,line_no,account_code,debit_minor,credit_minor,presentation_debit_minor,presentation_credit_minor,description,third_party_id,cost_center) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    [crypto.randomUUID(),entry.id,index+1,line.accountCode,line.debitMinor,line.creditMinor,line.presentationDebitMinor??line.debitMinor,line.presentationCreditMinor??line.creditMinor,line.description||'',line.thirdPartyId||null,line.costCenter||null]));
}

function formatAccountingRate(numerator, denominator) {
  const n=BigInt(numerator), d=BigInt(denominator);
  if(n<=0n||d<=0n)return '—';
  const scale=100000000n;
  const scaled=(n*scale+d/2n)/d;
  const whole=scaled/scale;
  const fraction=String(scaled%scale).padStart(8,'0').replace(/0+$/,'');
  return fraction?String(whole)+'.'+fraction:String(whole);
}

function registerIpc() {

  function requireAuthSession(token, adminOnly = false) {
    const session = authSessions.get(String(token || ''));
    if (!session || session.expiresAt <= Date.now()) {
      if (session) authSessions.delete(String(token));
      throw new Error('La sesión expiró. Inicie sesión nuevamente.');
    }
    if (adminOnly && session.user.role !== 'admin') throw new Error('Solo el administrador puede gestionar usuarios.');
    return session.user;
  }
  ipcMain.handle('auth:has-users', () => ({ count: Number(one('SELECT COUNT(*) AS total FROM app_users WHERE active=1').total) }));
  ipcMain.handle('auth:bootstrap', async (_event, input = {}) => {
    if (Number(one('SELECT COUNT(*) AS total FROM app_users').total) > 0) throw new Error('La base ya tiene usuarios; la creación inicial solo se permite en una instalación nueva.');
    const username = String(input.username || '').trim();
    const name = String(input.name || '').trim() || username;
    const password = typeof input.password === 'string' ? input.password : '';
    if (!/^[a-zA-Z0-9._-]{3,64}$/.test(username)) throw new Error('El usuario debe tener de 3 a 64 caracteres: letras, números, punto, guion o guion bajo.');
    if (password.length < 8 || password.length > 1024) throw new Error('La contraseña del administrador debe tener al menos 8 caracteres.');
    if (!name || name.length > 120) throw new Error('Indique el nombre del administrador.');
    const password_hash = await createPasswordHash(password);
    persistMutation(() => run('INSERT INTO app_users(username,name,role,cashbox,password_hash,active) VALUES(?,?,?,?,?,1)', [username, name, 'admin', '—', password_hash]));
    return { ok: true, count: 1 };
  });
  ipcMain.handle('auth:initialize-legacy', async (_event, legacyUsers) => {
    if (networkConfig.role === 'client') return { migrated:false, synchronized:false, count:0, users:[], reason:'auth-managed-by-server' };
    const before = Number(one('SELECT COUNT(*) AS total FROM app_users').total || 0);
    if (before > 0) {
      const existing = all('SELECT username,name,role,cashbox FROM app_users WHERE active=1 ORDER BY username');
      return { migrated:false, synchronized:false, count:existing.length, users:existing, reason:'bootstrap-already-completed' };
    }
    if (!Array.isArray(legacyUsers) || legacyUsers.length < 1 || legacyUsers.length > 500) throw new Error('No se recibió una lista válida de usuarios para la sincronización inicial.');
    const normalized = legacyUsers.map(normalizeLegacyUser);
    const seen = new Set();
    for (const user of normalized) {
      const key = user.username.toLowerCase();
      if (seen.has(key)) throw new Error('Hay nombres de usuario duplicados en los datos heredados: ' + user.username);
      seen.add(key);
    }
    const prepared = [];
    for (const user of normalized) prepared.push({ ...user, password_hash: await createPasswordHash(user.password) });
    if (Number(one('SELECT COUNT(*) AS total FROM app_users').total || 0) > 0) {
      const existing = all('SELECT username,name,role,cashbox FROM app_users WHERE active=1 ORDER BY username');
      return { migrated:false, synchronized:false, count:existing.length, users:existing, reason:'bootstrap-already-completed' };
    }
    persistMutation(() => {
      db.run('BEGIN IMMEDIATE');
      try {
        for (const user of prepared) run(
          'INSERT INTO app_users(username,name,role,cashbox,password_hash,active) VALUES(?,?,?,?,?,1)',
          [user.username,user.name,user.role,user.cashbox,user.password_hash]
        );
        run("INSERT OR REPLACE INTO schema_migrations(migration_key) VALUES('auth-users-scrypt-v1')");
        db.run('COMMIT');
      } catch (error) { try { db.run('ROLLBACK'); } catch {} throw error; }
    });
    const migrated = all('SELECT username,name,role,cashbox FROM app_users WHERE active=1 ORDER BY username');
    if (migrated.length !== prepared.length) throw new Error('La inicialización de usuarios en SQLite no coincide; conserve los datos heredados.');
    return { migrated:true, synchronized:true, count:migrated.length, users:migrated };
  });
  ipcMain.handle('auth:login', async (_event, credentials = {}) => {
    if(networkConfig.role==='client'){
      const result=await clientApi('/api/auth/login',{method:'POST',body:JSON.stringify({username:String(credentials.username||''),password:String(credentials.password||'')}),timeoutMs:12000});
      return result;
    }
    const username = String(credentials.username || '').trim();
    const password = typeof credentials.password === 'string' ? credentials.password : '';
    if (!username || !password || username.length > 64 || password.length > 1024) throw new Error('Usuario o contraseña incorrectos.');
    const attemptKey = username.toLowerCase();
    const attempt = loginAttempts.get(attemptKey);
    if (attempt && attempt.blockedUntil > Date.now()) throw new Error('Demasiados intentos fallidos. Espere 30 segundos antes de reintentar.');
    const user = one('SELECT username,name,role,cashbox,password_hash FROM app_users WHERE username=? COLLATE NOCASE AND active=1', [username]);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      const count = ((attempt && attempt.count) || 0) + 1;
      loginAttempts.set(attemptKey, { count: count >= 5 ? 0 : count, blockedUntil: count >= 5 ? Date.now() + 30000 : 0 });
      throw new Error('Usuario o contraseña incorrectos.');
    }
    loginAttempts.delete(attemptKey);
    const token = crypto.randomBytes(32).toString('hex');
    const safeUser = publicUser(user);
    const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
    authSessions.set(token, { user: safeUser, expiresAt });
    return { token, user: safeUser, expiresAt };
  });
  ipcMain.handle('auth:verify-session', (_event, token) => {
    if(networkConfig.role==='client'){
      return clientApi('/api/auth/session',{method:'POST',body:JSON.stringify({token:String(token||'')}),timeoutMs:10000}).catch(()=>({user:null,valid:false}));
    }
    try { return { user: requireAuthSession(token), valid: true }; }
    catch { return { user: null, valid: false }; }
  });
  ipcMain.handle('auth:logout', async (_event, token) => {
    if(networkConfig.role==='client'){
      try{return await clientApi('/api/auth/logout',{method:'POST',body:JSON.stringify({token:String(token||'')}),timeoutMs:8000});}catch{return {ok:false};}
    }
    authSessions.delete(String(token || '')); return { ok: true };
  });
  ipcMain.handle('auth:list-users', (_event, token) => {
    requireAuthSession(token, true);
    return all('SELECT username,name,role,cashbox FROM app_users WHERE active=1 ORDER BY username');
  });
  ipcMain.handle('auth:save-user', async (_event, token, input = {}) => {
    requireAuthSession(token, true);
    const username = String(input.username || '').trim();
    const name = String(input.name || '').trim();
    const role = String(input.role || '').trim().toLowerCase();
    const cashbox = String(input.cashbox || '—').trim();
    const password = typeof input.password === 'string' ? input.password : '';
    if (!/^[a-zA-Z0-9._-]{1,64}$/.test(username) || !name || name.length > 120 || !['admin','cajero'].includes(role) || cashbox.length > 40) throw new Error('Datos de usuario inválidos.');
    if (role === 'cajero' && ['—','Todas','SIN-ASIGNAR'].includes(cashbox)) throw new Error('Todo cajero debe tener una caja asignada.');
    const existing = one('SELECT username,password_hash FROM app_users WHERE username=? COLLATE NOCASE', [username]);
    if (!existing && !password) throw new Error('La contraseña es obligatoria para crear un usuario.');
    if (password.length > 1024) throw new Error('La contraseña supera el límite permitido.');
    const passwordHash = password ? await createPasswordHash(password) : existing.password_hash;
    persistMutation(() => run(
      'INSERT INTO app_users(username,name,role,cashbox,password_hash,active) VALUES(?,?,?,?,?,1) ON CONFLICT(username) DO UPDATE SET name=excluded.name,role=excluded.role,cashbox=excluded.cashbox,password_hash=excluded.password_hash,active=1,updated_at=CURRENT_TIMESTAMP',
      [username,name,role,cashbox,passwordHash]
    ));
    for (const [sessionToken, session] of authSessions) {
      if (session.user.username.toLowerCase() !== username.toLowerCase()) continue;
      if (sessionToken === String(token)) {
        // La sesión que confirma el cambio sigue siendo válida y se actualiza en el
        // acto: de lo contrario editar el propio usuario dejaría la lista de usuarios
        // vacía y bloquearía las siguientes operaciones con una sesión ya revocada.
        session.user = { ...session.user, name, role, cashbox };
      } else {
        authSessions.delete(sessionToken);
      }
    }
    return { ok: true, user: { username,name,role,cashbox } };
  });
  ipcMain.handle('auth:delete-user', (_event, token, usernameInput) => {
    const actor = requireAuthSession(token, true);
    const username = String(usernameInput || '').trim();
    if (!username || username.toLowerCase() === actor.username.toLowerCase()) throw new Error('No puede eliminar el usuario de la sesión actual.');
    const target = one('SELECT username,role FROM app_users WHERE username=? COLLATE NOCASE AND active=1', [username]);
    if (!target) return { ok: true, deleted: false };
    if (target.role === 'admin' && Number(one("SELECT COUNT(*) AS total FROM app_users WHERE role='admin' AND active=1").total) <= 1) throw new Error('Debe conservarse al menos un administrador activo.');
    persistMutation(() => run('UPDATE app_users SET active=0,updated_at=CURRENT_TIMESTAMP WHERE username=? COLLATE NOCASE', [username]));
    for (const [sessionToken, session] of authSessions) {
      if (session.user.username.toLowerCase() === username.toLowerCase()) authSessions.delete(sessionToken);
    }
    return { ok: true, deleted: true };
  });
  ipcMain.handle('backup:status', (_event, token) => {
    if (networkConfig.role === 'client') return { configured:false, enabled:false, oauthReady:false, serverOnly:true };
    requireAuthSession(token, true);
    return googleDriveBackup.status();
  });
  ipcMain.handle('backup:connect-google', async (_event, token, email) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('El respaldo debe configurarse en el equipo servidor que conserva la única SQLite.');
    return googleDriveBackup.connect(email);
  });
  ipcMain.handle('backup:enable-daily', async (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('El respaldo automático solo puede ejecutarse en el equipo servidor o independiente.');
    if (networkConfig.role === 'server' && !networkServer) throw new Error('El servidor LAN no está iniciado; no se activó el respaldo.');
    return googleDriveBackup.enable(process.execPath);
  });
  ipcMain.handle('backup:disable-daily', (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('El respaldo debe administrarse desde el equipo servidor.');
    return googleDriveBackup.disable();
  });
  ipcMain.handle('backup:run-now', async (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('El respaldo debe ejecutarse desde el equipo que conserva la SQLite central.');
    if (!db) throw new Error('SQLite no está disponible.');
    const integrity = databaseIntegrityStatus(db);
    if (integrity !== 'ok') throw new Error('No se enviará el respaldo: PRAGMA integrity_check no devolvió ok (' + integrity + ').');
    return googleDriveBackup.runBackup(Buffer.from(db.export()), { manual:true, jsonBytes:sqliteDatabaseToJson(db) });
  });
  ipcMain.handle('backup:list-files', async (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('Los respaldos se consultan desde el equipo servidor.');
    return googleDriveBackup.listBackups();
  });
  ipcMain.handle('backup:download-file', async (_event, token, fileId) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('La descarga de respaldos debe realizarse desde el equipo servidor.');
    const item = await googleDriveBackup.downloadBackup(fileId);
    const candidate = new SqlDatabase(Buffer.from(item.bytes));
    let integrity;
    try { integrity = databaseIntegrityStatus(candidate); }
    finally { try { candidate.close(); } catch {} }
    if (integrity !== 'ok') throw new Error('El respaldo descifrado no superó integrity_check: ' + integrity);
    const target = await dialog.showSaveDialog({
      title: 'Guardar copia SQLite descifrada para restauración manual',
      defaultPath: item.name || 'SIFER360-respaldo.sqlite',
      buttonLabel: 'Guardar copia',
      filters: [{ name:'Base de datos SQLite', extensions:['sqlite','db'] }]
    });
    if (target.canceled || !target.filePath) return { saved:false, canceled:true };
    fs.writeFileSync(target.filePath, Buffer.from(item.bytes), { flag:'wx', mode:0o600 });
    return { saved:true, filePath:target.filePath, name:path.basename(target.filePath) };
  });
  ipcMain.handle('backup:save-before-restore', async (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('La restauración debe ejecutarse en el equipo servidor que conserva la única SQLite.');
    if (!db) throw new Error('SQLite no está disponible.');
    const integrity = databaseIntegrityStatus(db);
    if (integrity !== 'ok') throw new Error('No se puede crear la copia previa: SQLite no superó integrity_check (' + integrity + ').');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const target = await dialog.showSaveDialog({
      title:'Guardar copia local antes de restaurar',
      defaultPath:'SIFER360-pre-restauracion-' + stamp + '.sqlite',
      buttonLabel:'Guardar copia previa',
      filters:[{ name:'Base de datos SQLite', extensions:['sqlite','db'] }]
    });
    if (target.canceled || !target.filePath) return { saved:false, canceled:true };
    fs.writeFileSync(target.filePath, Buffer.from(db.export()), { flag:'wx', mode:0o600 });
    return { saved:true, filePath:target.filePath };
  });
  ipcMain.handle('backup:import-recovery-key', (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('La clave de recuperación debe importarse desde el equipo servidor.');
    return googleDriveBackup.importRecoveryKey();
  });
  ipcMain.handle('backup:export-recovery-key', (_event, token) => {
    requireAuthSession(token, true);
    if (networkConfig.role === 'client') throw new Error('La clave de recuperación debe exportarse desde el equipo servidor.');
    return googleDriveBackup.exportRecoveryKey();
  });
  ipcMain.handle('license:status', () => licensing.status());
  ipcMain.handle('license:refresh', () => licensing.refresh(true));
  ipcMain.handle('license:activate', async (_event, licenseKey) => licensing.activate(licenseKey));
  ipcMain.handle('license:set-telemetry', (_event, enabled) => licensing.setTelemetryEnabled(enabled));
  ipcMain.handle('license:open-plans', () => licensing.openPlans());
  ipcMain.handle('posdb:get-mode', () => ({ mode: 'sqlite', databasePath: networkConfig.role === 'client' ? null : userDbPath(), source: networkConfig.role === 'client' ? 'lan-server' : 'local' }));
  ipcMain.handle('posdb:set-mode', () => ({ mode: 'sqlite', databasePath: networkConfig.role === 'client' ? null : userDbPath(), source: networkConfig.role === 'client' ? 'lan-server' : 'local' }));
  ipcMain.handle('posdb:load-state', async () => {
    if (networkConfig.role === 'client') {
      if (!networkConfig.host || !networkConfig.token) throw new Error('Este cliente no está conectado al servidor LAN.');
      assertLanHost(networkConfig.host);
      await flushClientOutbox();
      const result = await clientApi('/api/sync/state', { timeoutMs: 8000 });
      networkConfig.serverStateHash = result.stateHash;
      return { mode: 'sqlite', state: result.state, source: 'lan-server' };
    }
    const row = one('SELECT payload FROM app_state WHERE id=1');
    return { mode: 'sqlite', state: row ? JSON.parse(row.payload) : null, source: 'local-server' };
  });
  ipcMain.handle('posdb:save-state', async (_e, state) => {
    if (databaseMode !== 'sqlite') throw new Error('SQLite local no está seleccionado.');
    if (networkConfig.role === 'client') {
      if (!networkConfig.host || !networkConfig.token) throw new Error('Cliente sin conexión al servidor; no se guardó la operación.');
      assertLanHost(networkConfig.host);
      await flushClientOutbox();
      const result = await clientApi('/api/sync/state', { method: 'POST', body: JSON.stringify({ deviceId: networkConfig.deviceId, state, expectedHash: networkConfig.serverStateHash || '' }), timeoutMs: 10000 });
      networkConfig.serverStateHash = result.stateHash;
      return { ok: true, durable: 'server-sqlite', serverDeviceId: result.serverDeviceId };
    }
    if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('Estado POS inválido.');
    const payload = JSON.stringify(state);
    const currentRow = one('SELECT payload FROM app_state WHERE id=1');
    const previousState = currentRow ? JSON.parse(currentRow.payload) : {};
    // El estado comercial y sus eventos contables se guardan juntos; no se confirma uno sin el otro.
    persistMutation(() => {
      run('INSERT INTO app_state(id,payload,updated_at) VALUES(1,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=CURRENT_TIMESTAMP', [payload]);
    });
    clearTimeout(saveTimer);
    saveTimer = null;
    return { ok: true, durable: 'sqlite-file', accountingEventsCaptured: 0 };
  });
  ipcMain.handle('posdb:list-documents', async (_e, filter = {}) => {
    if (networkConfig.role === 'client') {
      const params = new URLSearchParams();
      if (filter.transactionType) params.set('transactionType', String(filter.transactionType));
      if (filter.transactionId) params.set('transactionId', String(filter.transactionId));
      const result = await clientApi('/api/documents' + (params.size ? '?' + params.toString() : ''));
      return result.documents || [];
    }
    if (databaseMode !== 'sqlite') return [];
    const type = filter.transactionType;
    if (type === 'sale' || type === 'purchase') return all('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,created_at AS createdAt,notes FROM fiscal_documents WHERE transaction_type=? AND transaction_id=? ORDER BY created_at DESC', [type, String(filter.transactionId || '')]);
    return all('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,created_at AS createdAt,notes FROM fiscal_documents ORDER BY created_at DESC');
  });
  ipcMain.handle('posdb:save-document', async (_e, doc) => {
    if (networkConfig.role === 'client') return clientApi('/api/documents', { method: 'POST', body: JSON.stringify(doc) });
    if (databaseMode !== 'sqlite') throw new Error('SQLite local no está seleccionado.');
    if (!doc || !doc.id || !['sale','purchase'].includes(doc.transactionType) || !doc.transactionId || !doc.dataUrl) throw new Error('Documento incompleto.');
    if (String(doc.dataUrl).length > 4_300_000) throw new Error('El archivo supera el límite local de 3 MB.');
    persistMutation(() => run('INSERT OR REPLACE INTO fiscal_documents(id,transaction_type,transaction_id,file_name,mime_type,file_size,sha256,data_url,created_at,notes) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [String(doc.id), doc.transactionType, String(doc.transactionId), String(doc.fileName || 'documento'), String(doc.mimeType || 'application/octet-stream'), Number(doc.fileSize || 0), String(doc.sha256 || ''), String(doc.dataUrl), String(doc.createdAt || new Date().toISOString()), String(doc.notes || '')]));
    return { ok: true, durable: 'sqlite-file' };
  });
  ipcMain.handle('posdb:get-document', async (_e, id) => {
    if (networkConfig.role === 'client') {
      const result = await clientApi('/api/documents/' + encodeURIComponent(String(id)));
      return result.document || null;
    }
    if (databaseMode !== 'sqlite') return null;
    return one('SELECT id,transaction_type AS transactionType,transaction_id AS transactionId,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,sha256,data_url AS dataUrl,created_at AS createdAt,notes FROM fiscal_documents WHERE id=?', [String(id)]);
  });
  ipcMain.handle('posdb:delete-document', async (_e, id) => {
    if (networkConfig.role === 'client') return clientApi('/api/documents/' + encodeURIComponent(String(id)), { method: 'DELETE' });
    if (databaseMode !== 'sqlite') throw new Error('SQLite local no está seleccionado.');
    persistMutation(() => run('DELETE FROM fiscal_documents WHERE id=?', [String(id)]));
    return { ok: true, durable: 'sqlite-file' };
  });
  ipcMain.handle('fiscal-printer:open-download', async (_e, key) => {
    const downloads = {
      pnpSdk32: 'https://desarrollospnp.com/archivos/pnpdll2025a.zip',
      pnpSdk64: 'https://desarrollospnp.com/archivos/pnpdll2022.zip',
      pnpProtocol: 'https://desarrollospnp.com/archivos/PROTOCOLO0141.pdf',
      bematech: 'https://posvenezuela.com/librerias-dll/',
      bematechDownloads: 'https://posvenezuela.com/descargas-2/',
      bematechMP4200: 'https://posvenezuela.com/descargas-mp4200/',
      prolific: 'https://prolificusa.com/product/pl2303gl-8-pin-usb-uart-bridge-controller/',
      ftdi: 'https://ftdichip.com/drivers/',
      silabs: 'https://www.silabs.com/software-and-tools/usb-to-uart-bridge-vcp-drivers',
      hka: 'https://thefactoryhka.com/ve/',
      epson: 'https://epson.com.ve/developers-products',
      quorion: 'https://quorionus.com/downloads/',
      aclas: 'https://www.aclas.com/',
      cgtechs: 'https://cgtechs.net/',
      cgtechsSimulator: 'https://www.nubetechno.com.ve/'
    };
    const url = downloads[String(key || '')];
    if (!url) throw new Error('Descarga no reconocida. Solo se permiten portales oficiales incluidos en SIFER360.');
    await shell.openExternal(url);
    return { ok: true };
  });
  ipcMain.handle('printer:list', async () => PrinterManager.listPrinters());
  ipcMain.handle('printer:print-ticket', async (_e, printerName, text, options = {}) => PrinterManager.printTicket(printerName, text, options));
  ipcMain.handle('printer:test', async (_e, printerName, options = {}) => PrinterManager.printTicket(printerName, 'SIFER360 LICORERIA\nPRUEBA DE IMPRESION\nTicket no fiscal\n\n', { columns: Number(options.columns)||42 }));
  // Automatic fiscal setup API: reuses the existing manager/PNP transport; never emits fiscal commands during discovery.
  ipcMain.handle('fiscal-auto:catalog', async () => FiscalAutoSetup.catalog());
  ipcMain.handle('fiscal-auto:get-driver', async (_event, driverId) => FiscalAutoSetup.getDriver(driverId));
  ipcMain.handle('fiscal-auto:scan-ports', async (_event, options = {}) => FiscalAutoSetup.scanPorts(options));
  ipcMain.handle('fiscal-auto:test-port', async (_event, profile = {}, options = {}) => FiscalAutoSetup.testPort(profile, options));
  ipcMain.handle('fiscal-auto:diagnose', async (_event, profile = {}, options = {}) => FiscalAutoSetup.diagnose(profile, options));
  ipcMain.handle('fiscal-auto:validate-payload', async (_event, payload = {}) => FiscalAutoSetup.validateFiscalPayload(payload));
  ipcMain.handle('fiscal-auto:verify-package', async (_event, filePath, manifest = {}) => FiscalAutoSetup.verifyPackage(filePath, manifest));
  ipcMain.handle('fiscal-auto:normalize-status', async (_event, raw = {}, context = {}) => FiscalAutoSetup.normalizeDeviceStatus(raw, context));
  ipcMain.handle('fiscal-printer:list-ports', async () => FiscalPrinterManager.listSerialPorts());
  ipcMain.handle('fiscal-printer:select-file', async (_e, kind = 'sdk') => {
    const filters = kind === 'bridge'
      ? [{ name: 'Adaptador fiscal ejecutable', extensions: ['exe'] }]
      : [{ name: 'SDK fiscal', extensions: ['dll', 'ini', 'exe'] }, { name: 'Todos los archivos', extensions: ['*'] }];
    const result = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { title: kind === 'bridge' ? 'Seleccionar puente fiscal autorizado' : 'Seleccionar archivo SDK del fabricante', properties: ['openFile'], filters });
    return result.canceled || !result.filePaths[0] ? null : result.filePaths[0];
  });
  ipcMain.handle('fiscal-printer:status', async (_e, profile = {}) => FiscalPrinterManager.getSdkStatus(profile));
  ipcMain.handle('fiscal-printer:test-port', async (_e, profile = {}) => FiscalPrinterManager.testSerialPort(profile));
  ipcMain.handle('fiscal-printer:test-pnp', async (_e, profile = {}) => FiscalPrinterManager.testPnpFiscalStatus(profile));
  ipcMain.handle('fiscal-printer:readiness', async (_e, profile = {}) => FiscalPrinterManager.checkFiscalReadiness(profile));
  ipcMain.handle('fiscal-printer:test-bridge', async (_e, profile = {}) => FiscalPrinterManager.testBridge(profile));
  ipcMain.handle('fiscal-printer:emit-invoice', async (_e, profile = {}, invoice = {}) => FiscalPrinterManager.emitInvoice(profile, invoice));
  ipcMain.handle('app:version', () => app.getVersion());
  ipcMain.handle('app-update:check', async () => {
    if (!app.isPackaged) return { ok: false, reason: 'development-build' };
    try { const result = await autoUpdater.checkForUpdates(); return { ok: true, version: result && result.updateInfo && result.updateInfo.version || null }; }
    catch (error) { return { ok: false, error: String(error && error.message || error) }; }
  });
  ipcMain.handle('app-update:install', async () => {
    if (!updateDownloaded) throw new Error('La actualización todavía no terminó de descargarse.');
    if (networkConfig.role === 'server' && networkServer) throw new Error('Cierre todas las cajas cliente y detenga el servidor LAN antes de actualizar el equipo servidor.');
    if (networkConfig.role !== 'client' && db) {
      const integrity = databaseIntegrityStatus(db);
      if (integrity !== 'ok') throw new Error('SQLite no superó integrity_check; se canceló la instalación para proteger los datos.');
      persistDb();
      if (databaseIntegrityStatus(db) !== 'ok') throw new Error('No se pudo confirmar la integridad de SQLite antes de actualizar.');
      const backupDir = path.join(app.getPath('userData'), 'update-backups');
      fs.mkdirSync(backupDir, { recursive: true });
      const backupPath = path.join(backupDir, 'sifer360-preupdate-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite');
      const backupBytes = Buffer.from(db.export());
      const backupCheck = new SqlDatabase(new Uint8Array(backupBytes));
      if (databaseIntegrityStatus(backupCheck) !== 'ok') { try { backupCheck.close(); } catch {} throw new Error('El respaldo previo a la actualización no superó la verificación de integridad.'); }
      try { backupCheck.close(); } catch {}
      const backupTemporary = backupPath + '.tmp';
      let backupFd;
      try {
        backupFd = fs.openSync(backupTemporary, 'wx', 0o600);
        fs.writeFileSync(backupFd, backupBytes);
        fs.fsyncSync(backupFd);
        fs.closeSync(backupFd);
        backupFd = undefined;
        fs.renameSync(backupTemporary, backupPath);
      } catch (backupError) {
        if (backupFd !== undefined) { try { fs.closeSync(backupFd); } catch {} }
        try { if (fs.existsSync(backupTemporary)) fs.unlinkSync(backupTemporary); } catch {}
        throw new Error('No se pudo escribir de forma durable el respaldo previo a la actualización. La actualización fue cancelada. ' + (backupError.message || String(backupError)));
      }
      const writtenBackup = fs.readFileSync(backupPath);
      if (!writtenBackup.equals(backupBytes)) throw new Error('No se pudo verificar el respaldo previo a la actualización.');
    }
    setImmediate(() => autoUpdater.quitAndInstall(false, true));
    return { ok: true };
  });

}
function resolveAppIconPath() {
  const candidates = process.platform === 'win32'
    ? ['../dist/favicon.ico', '../public/favicon.ico', '../dist/icon-256.png', '../public/icon-256.png']
    : ['../dist/icon-256.png', '../public/icon-256.png', '../dist/favicon.ico', '../public/favicon.ico'];
  for (const rel of candidates) {
    const abs = path.join(__dirname, rel);
    if (fs.existsSync(abs)) return abs;
  }
  return undefined;
}
function createWindow() {
  const appIcon = resolveAppIconPath();
  const win = new BrowserWindow({
    ...(appIcon ? { icon: appIcon } : {}),
    width: 1280, height: 800, minWidth: 900, minHeight: 600,
    title: 'SIFER 360 Licorería - Punto de Venta e Inventario',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, contextIsolation: true, sandbox: true
    }
  });
  win.maximize();
  // Al volver a la ventana, notificar al renderer para que recupere el foco de entrada
  // solo cuando esté en el login; no interfiere con campos del POS ni con diálogos activos.
  win.on('focus', () => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send('sifer-window:focus-restored');
    }
  });
  Menu.setApplicationMenu(null);
  const rendererLog = path.join(app.getPath('userData'), 'renderer-startup.log');
  const logRenderer = (label, details) => {
    try { fs.appendFileSync(rendererLog, '[' + new Date().toISOString() + '] ' + label + ' ' + JSON.stringify(details || {}) + '\\n', 'utf8'); } catch {}
  };
  win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) logRenderer('console-error', { level, message, line, sourceId });
  });
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    logRenderer('did-fail-load', { errorCode, errorDescription, validatedURL, isMainFrame });
    if (isMainFrame) dialog.showErrorBox('SIFER360: no se pudo cargar la interfaz', errorDescription + '\\nCódigo: ' + errorCode + '\\nRegistro: ' + rendererLog);
  });
  win.webContents.on('render-process-gone', (_event, details) => {
    logRenderer('render-process-gone', details);
    dialog.showErrorBox('SIFER360: falló el proceso de interfaz', JSON.stringify(details) + '\\nRegistro: ' + rendererLog);
  });
  win.webContents.on('unresponsive', () => logRenderer('renderer-unresponsive'));
  const entry = path.join(__dirname, '../dist/index.html');
  const loading = app.isPackaged || fs.existsSync(entry) ? win.loadFile(entry) : win.loadURL('http://localhost:3000');
  loading.catch(error => {
    logRenderer('load-promise-rejected', { message: error && error.message ? error.message : String(error), entry });
    dialog.showErrorBox('SIFER360: error de carga', (error && error.message ? error.message : String(error)) + '\\nRegistro: ' + rendererLog);
  });
  return win;
}
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    if (commandLine.includes('--sifer-google-drive-backup')) {
      if (!db || !googleDriveBackup) { pendingScheduledBackup = true; return; }
      runScheduledGoogleDriveBackup().catch(error => console.error('SIFER360 respaldo programado:', error.message));
      return;
    }
    const existing = BrowserWindow.getAllWindows()[0];
    if (existing) { if (existing.isMinimized()) existing.restore(); existing.focus(); }
  });
  app.whenReady().then(async () => {
    if (process.platform === 'win32' && typeof app.setAppUserModelId === 'function') app.setAppUserModelId('com.sifer360.licoreria');
    readNetworkConfig();
    if (networkConfig.role !== 'client') await initializeDatabase();
    googleDriveBackup = createGoogleDriveBackup({ app, safeStorage, shell, dialog });
    try { legacyBackupTaskRetirer.remove(); } catch (error) { console.warn('No se pudo retirar la antigua tarea de respaldo:', error.message); }
    if (process.argv.includes('--sifer-google-drive-backup')) {
      await runScheduledGoogleDriveBackup();
      app.quit();
      return;
    }
    if (pendingScheduledBackup) { pendingScheduledBackup = false; runScheduledGoogleDriveBackup().catch(error => console.error('SIFER360 respaldo programado:', error.message)); }
    licensing = createLicensing({ app, safeStorage, shell });
    await licensing.initialize();
    registerIpc();
    registerNetworkIpc();
    if (networkConfig.role === 'server') { try { await startLanServer(networkConfig.port); } catch (error) { throw new Error('No se pudo reanudar el servidor LAN. SIFER no iniciará en modo local para evitar crear una base de datos paralela. ' + (error && error.message ? error.message : String(error))); } }
    createWindow();
    if (app.isPackaged) {
      // Check shortly after launch so the background updater is active immediately,
      // then repeat every six hours without interrupting POS work.
      setTimeout(() => autoUpdater.checkForUpdates().catch(error => broadcastAppUpdate('error', { message: String(error && error.message || error).slice(0, 500) })), 15000).unref?.();
      updateCheckTimer = setInterval(() => autoUpdater.checkForUpdates().catch(error => broadcastAppUpdate('error', { message: String(error && error.message || error).slice(0, 500) })), 6 * 60 * 60 * 1000);
    }
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  }).catch(error => {
    console.error('No se pudo iniciar SIFER 360:', error);
    dialog.showErrorBox('No se pudo iniciar SIFER 360', error && error.message ? error.message : String(error));
    app.quit();
  });
}
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => {
  clearTimeout(saveTimer);
  if (networkServer) networkServer.close();
  stopDiscoveryServer();
  try { persistDb(); }
  catch (error) { console.error('No se pudo persistir la base durante el cierre:', error); }
});
