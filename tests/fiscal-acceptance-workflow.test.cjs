'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildAcceptanceReport, REQUIRED_CHECKS } = require('../electron/fiscal-acceptance-workflow.cjs');

function passingChecks(serial='123') {
  return Object.fromEntries(REQUIRED_CHECKS.map(([key]) => [key, {
    passed: true, message: 'OK', evidence: key==='physicalTest'
      ? { realHardware:true, simulated:false, reconciled:true, fiscalDocumentNumber:'F-0001', fiscalSerial:serial }
      : { source: 'automated-test' }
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
    checks: passingChecks('123'),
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
  assert.match(report.dialog.issues[0].remediation.summary, /SDK oficial/);
});

test('un resultado incompleto o desconocido nunca se interpreta como aprobado', () => {
  const report = buildAcceptanceReport({ checks: { identity: { passed: 'true' }, physicalTest: { passed: true } } });
  assert.equal(report.enabled, false);
  assert.ok(report.failedChecks.includes('identity'));
  assert.ok(report.failedChecks.includes('profileApproval'));
});

test('remediation provides ordered click-by-click steps and only accepts HTTPS download links', () => {
  const report = buildAcceptanceReport({ checks: {
    dependencies: { passed: false, message: 'No se encuentra el SDK.', remediation: {
      summary: 'Instale el SDK oficial del fabricante.',
      steps: [
        { title: 'Descargar SDK', instruction: 'Abra la página oficial y descargue el paquete indicado para este modelo.', url: 'https://vendor.example/sdk', buttonLabel: 'Descargar SDK' },
        { title: 'Instalar', instruction: 'Ejecute el instalador como administrador y siga el asistente.', requiresRestart: true },
        { title: 'Enlace no seguro', instruction: 'No abra enlaces inseguros.', url: 'http://bad.example/file' }
      ],
      retryLabel: 'Volver a detectar'
    } }
  }});
  const fix = report.dialog.issues.find(issue => issue.step.includes('SDK'));
  assert.equal(fix.remediation.steps.length, 3);
  assert.equal(fix.remediation.steps[0].url, 'https://vendor.example/sdk');
  assert.equal(fix.remediation.steps[0].buttonLabel, 'Descargar SDK');
  assert.equal(fix.remediation.steps[1].requiresRestart, true);
  assert.equal(fix.remediation.steps[2].url, null);
  assert.equal(fix.remediation.retryLabel, 'Volver a detectar');
});

test('simulation or a fiscal test not reconciled to the physical serial never enables acceptance',()=>{
 for(const evidence of [
  {realHardware:false,simulated:true,reconciled:true,fiscalDocumentNumber:'SIM-1',fiscalSerial:'123'},
  {realHardware:true,simulated:false,reconciled:false,fiscalDocumentNumber:'F-1',fiscalSerial:'123'},
  {realHardware:true,simulated:false,reconciled:true,fiscalDocumentNumber:'F-1',fiscalSerial:'OTHER'}
 ]){
  const checks=passingChecks('123');checks.physicalTest.evidence=evidence;
  const report=buildAcceptanceReport({identity:{brand:'Marca',model:'Modelo X',serial:'123',firmware:'1.0'},checks});
  assert.equal(report.enabled,false);
  assert.ok(report.failedChecks.includes('physicalTest'));
 }
});
test('a passing check without evidence is not accepted',()=>{
 const checks=passingChecks('123');checks.dependencies={passed:true,message:'OK'};
 const report=buildAcceptanceReport({identity:{brand:'Marca',model:'Modelo X',serial:'123',firmware:'1.0'},checks});
 assert.equal(report.enabled,false);
 assert.ok(report.failedChecks.includes('dependencies'));
});
