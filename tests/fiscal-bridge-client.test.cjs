'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const BridgeClient = require('../electron/fiscal-bridge-client.cjs');

function fixtureBridge(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sifer-bridge-client-'));
  const bridge = path.join(dir, 'bridge.exe');
  fs.writeFileSync(bridge, 'test fixture');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return bridge;
}

function fakeSpawn({ response, exitCode = 0 }) {
  return () => {
    const child = new EventEmitter();
    child.stdin = new EventEmitter();
    child.stdin.end = () => {};
    child.stdout = new EventEmitter();
    child.stdout.setEncoding = () => {};
    child.stderr = new EventEmitter();
    child.kill = () => {};
    setImmediate(() => {
      if (response !== undefined) child.stdout.emit('data', typeof response === 'string' ? response : JSON.stringify(response));
      child.emit('close', exitCode);
    });
    return child;
  };
}

function request() {
  return { protocol: 'sifer-fiscal-bridge/v1', action: 'emitInvoice', requestId: 'sale-100', config: {}, payload: {} };
}

test('bridge client acepta respuesta vinculada al requestId', async t => {
  const bridgePath = fixtureBridge(t);
  const result = await BridgeClient.invoke(bridgePath, request(), {
    spawn: fakeSpawn({ response: { protocol: 'sifer-fiscal-bridge/v1', requestId: 'sale-100', ok: true, fiscalDocumentNumber: 'F-10', fiscalSerial: 'SERIAL-1' } })
  });
  assert.equal(result.ok, true);
  assert.equal(result.fiscalDocumentNumber, 'F-10');
});

test('bridge client marca como incierta y no reintentable una salida no exitosa', async t => {
  const bridgePath = fixtureBridge(t);
  await assert.rejects(
    BridgeClient.invoke(bridgePath, request(), { spawn: fakeSpawn({ exitCode: 2 }) }),
    error => error.outcomeUnknown === true && error.doNotRetry === true && /no se puede confirmar/.test(error.message)
  );
});

test('bridge client marca como incierta una respuesta corrupta o de otra operación', async t => {
  const bridgePath = fixtureBridge(t);
  await assert.rejects(
    BridgeClient.invoke(bridgePath, request(), { spawn: fakeSpawn({ response: '{not-json' }) }),
    error => error.outcomeUnknown === true && error.doNotRetry === true && /resultado físico/.test(error.message)
  );
  await assert.rejects(
    BridgeClient.invoke(bridgePath, request(), { spawn: fakeSpawn({ response: { protocol: 'sifer-fiscal-bridge/v1', requestId: 'other-sale', ok: true } }) }),
    error => error.outcomeUnknown === true && error.doNotRetry === true
  );
});

test('bridge client marks timeout as uncertain and prevents automatic retry', async t => {
  const bridgePath = fixtureBridge(t);
  let killed = false;
  const spawn = () => {
    const child = new EventEmitter();
    child.stdin = new EventEmitter();
    child.stdin.end = () => {};
    child.stdout = new EventEmitter();
    child.stdout.setEncoding = () => {};
    child.stderr = new EventEmitter();
    child.kill = () => { killed = true; };
    return child;
  };
  await assert.rejects(
    BridgeClient.invoke(bridgePath, request(), { spawn, timeoutMs: 1000 }),
    error => error.outcomeUnknown === true && error.doNotRetry === true && /Timeout/.test(error.message)
  );
  assert.equal(killed, true);
});

test('bridge client marks stdin transport errors as uncertain', async t => {
  const bridgePath = fixtureBridge(t);
  const spawn = () => {
    const child = new EventEmitter();
    child.stdin = new EventEmitter();
    child.stdin.end = () => setImmediate(() => child.stdin.emit('error', new Error('pipe closed')));
    child.stdout = new EventEmitter();
    child.stdout.setEncoding = () => {};
    child.stderr = new EventEmitter();
    child.kill = () => {};
    return child;
  };
  await assert.rejects(
    BridgeClient.invoke(bridgePath, request(), { spawn }),
    error => error.outcomeUnknown === true && error.doNotRetry === true && /resultado puede ser incierto/.test(error.message)
  );
});
