'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulatedFiscalAdapter, SCENARIOS } = require('../electron/fiscal-printer-simulator.cjs');

test('el simulador declara todos los escenarios de diagnóstico', () => {
  for (const name of ['ready', 'disconnected', 'paperOut', 'coverOpen', 'memoryFull', 'documentOpen', 'unknownStatus', 'timeout', 'nak']) {
    assert.ok(Object.hasOwn(SCENARIOS, name) || ['timeout', 'nak'].includes(name));
  }
});

test('estado listo simulado nunca se presenta como hardware real', async () => {
  const adapter = createSimulatedFiscalAdapter({ provider: 'hka', model: 'HKA-SIM' });
  const status = await adapter.status();
  assert.equal(status.simulated, true);
  assert.equal(status.deviceConnected, true);
  assert.equal(status.canEmitFiscalDocuments, true);
  const connection = await adapter.testConnection();
  assert.equal(connection.simulated, true);
  assert.match(connection.message, /no se abrió ningún puerto físico/);
});

test('escenarios de fallo reproducen condiciones sin lanzar comandos físicos', async () => {
  for (const [scenario, expected] of [
    ['disconnected', false], ['paperOut', false], ['coverOpen', false],
    ['memoryFull', false], ['documentOpen', false], ['unknownStatus', false]
  ]) {
    const status = await createSimulatedFiscalAdapter({ scenario }).status();
    assert.equal(status.canEmitFiscalDocuments, expected, scenario);
  }
});

test('timeout y NAK simulados informan códigos diferenciados', async () => {
  await assert.rejects(createSimulatedFiscalAdapter({ scenario: 'timeout' }).status(), error => error.code === 'SIMULATED_TIMEOUT' && error.outcomeUnknown === true);
  await assert.rejects(createSimulatedFiscalAdapter({ scenario: 'nak' }).status(), error => error.code === 'SIMULATED_NAK' && error.outcomeUnknown === false);
});

test('emisión simulada es explícita e idempotente por requestId', async () => {
  const adapter = createSimulatedFiscalAdapter();
  const payload = { requestId: 'req-1', posSaleId: 'sale-1', items: [{ code: 'P1', quantity: 1, unitPrice: 10 }] };
  const first = await adapter.emitInvoice(payload);
  const retry = await adapter.emitInvoice(payload);
  assert.equal(first.simulated, true);
  assert.equal(first.fiscalDocumentNumber, 'SIM-000001');
  assert.equal(retry.duplicateRequest, true);
  assert.equal(retry.fiscalDocumentNumber, first.fiscalDocumentNumber);
  assert.match(first.message, /no se creó ni imprimió un documento fiscal real/);
});

test('una requestId reutilizada con otra venta o contenido se rechaza', async () => {
  const adapter = createSimulatedFiscalAdapter();
  const original = { requestId: 'req-same', posSaleId: 'sale-1', items: [{ code: 'P1', quantity: 1, unitPrice: 10 }] };
  await adapter.emitInvoice(original);
  await assert.rejects(
    adapter.emitInvoice({ ...original, posSaleId: 'sale-2' }),
    error => error.code === 'SIMULATED_IDEMPOTENCY_KEY_REUSED' && error.doNotRetry === true
  );
  await assert.rejects(
    adapter.emitInvoice({ ...original, items: [{ code: 'P2', quantity: 2, unitPrice: 20 }] }),
    error => error.code === 'SIMULATED_IDEMPOTENCY_KEY_REUSED' && error.doNotRetry === true
  );
});

test('emisión simulada no se ejecuta en escenarios de fallo y no admite payload vacío', async () => {
  const payload = { requestId: 'req-2', posSaleId: 'sale-2', items: [{ quantity: 1 }] };
  await assert.rejects(createSimulatedFiscalAdapter({ scenario: 'paperOut' }).emitInvoice(payload), error => error.code === 'SIMULATED_DEVICE_NOT_READY');
  await assert.rejects(createSimulatedFiscalAdapter().emitInvoice({}), /requestId y posSaleId/);
});
