'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildAcceptanceReport, REQUIRED_CHECKS } = require('../electron/fiscal-acceptance-workflow.cjs');

function passingChecks() {
  return Object.fromEntries(REQUIRED_CHECKS.map(([key]) => [key, {
    passed: true, message: 'OK', evidence: { source: 'automated-test' }
  }]));
}

test('no habilita una impresora por el mero hecho de conectarse', () => {
  const report = buildAcceptanceReport({
    identity: { brand: 'Marca', model: 'Modelo X', serial: '123', firmware: '1.0' },
    checks: { connection: { passed: true, message: 'Puerto y respuesta confirmados.' } }
  });
  assert.equal(report.enabled, false);
  assert.equal(report.status, 'rejected');
  assert.ok(report.failedChecks.includes('physicalTest'));
  assert.match(report.dialog.title, /No se puede habilitar/);
  assert.ok(report.dialog.issues.some(issue => /prueba fiscal real/i.test(issue.step)));
});

test('habilita únicamente cuando todas las verificaciones obligatorias pasan', () => {
  const report = buildAcceptanceReport({
    identity: { brand: 'Marca', model: 'Modelo X', serial: '123', firmware: '1.0' },
    checks: passingChecks(),
    acceptedAt: '2026-12-12T12:00:00.000Z'
  });
  assert.equal(report.enabled, true);
  assert.equal(report.status, 'accepted');
  assert.equal(report.acceptedAt, '2026-12-12T12:00:00.000Z');
  assert.deepEqual(report.failedChecks, []);
  assert.equal(report.dialog.severity, 'success');
});

test('un requisito pendiente produce diálogo de corrección y mantiene el gate cerrado', () => {
  const checks = passingChecks();
  checks.dependencies = { passed: false, status: 'pending', message: 'Falta DLL del fabricante.', remediation: 'Instale el SDK oficial y vuelva a analizar.' };
  const report = buildAcceptanceReport({ checks });
  assert.equal(report.enabled, false);
  assert.equal(report.status, 'pending');
  assert.equal(report.dialog.issues[0].problem, 'Falta DLL del fabricante.');
  assert.match(report.dialog.issues[0].action, /SDK oficial/);
});

test('un resultado incompleto o desconocido nunca se interpreta como aprobado', () => {
  const report = buildAcceptanceReport({ checks: { identity: { passed: 'true' }, physicalTest: { passed: true } } });
  assert.equal(report.enabled, false);
  assert.ok(report.failedChecks.includes('identity'));
  assert.ok(report.failedChecks.includes('profileApproval'));
});
