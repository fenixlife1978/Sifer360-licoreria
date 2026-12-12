'use strict';

/**
 * Deterministic acceptance gate for a physical fiscal printer.
 * This module never sends commands to hardware. Driver-specific adapters run
 * the checks and pass their evidence here; unknown/missing evidence fails
 * closed and produces actionable remediation for the setup dialog.
 */
const REQUIRED_CHECKS = Object.freeze([
  ['identity', 'Identidad exacta de impresora (marca, modelo, serial y firmware)'],
  ['dependencies', 'Puente, SDK y dependencias del fabricante'],
  ['connection', 'Comunicación bidireccional con el dispositivo físico'],
  ['fiscalStatus', 'Estado fiscal listo, sin errores que impidan emitir'],
  ['capabilities', 'Capacidades fiscales requeridas verificadas para el modelo'],
  ['physicalTest', 'Prueba fiscal real y conciliada para este modelo/firmware'],
  ['profileApproval', 'Perfil de modelo/firmware aprobado con evidencia']
]);

function normalizeCheck(key, raw) {
  const value = raw && typeof raw === 'object' ? raw : {};
  const passed = value.passed === true;
  return {
    key,
    label: REQUIRED_CHECKS.find(([id]) => id === key)?.[1] || key,
    passed,
    status: passed ? 'passed' : value.status === 'pending' ? 'pending' : 'failed',
    message: String(value.message || (passed ? 'Verificación aprobada.' : 'No se pudo verificar este requisito.')),
    remediation: String(value.remediation || (passed ? '' : 'Complete esta verificación y vuelva a ejecutar el diagnóstico.')),
    evidence: value.evidence && typeof value.evidence === 'object' ? value.evidence : null
  };
}

function buildAcceptanceReport(input = {}) {
  const checks = REQUIRED_CHECKS.map(([key]) => normalizeCheck(key, input.checks && input.checks[key]));
  const failed = checks.filter(check => !check.passed);
  const enabled = failed.length === 0;
  const identity = input.identity && typeof input.identity === 'object' ? input.identity : {};
  const deviceName = [identity.brand, identity.model].filter(Boolean).join(' ');
  const dialog = {
    title: enabled ? 'Impresora fiscal habilitada' : 'No se puede habilitar todavía la impresora fiscal',
    severity: enabled ? 'success' : 'warning',
    summary: enabled
      ? 'La impresora física superó todas las verificaciones obligatorias y su prueba fiscal real fue conciliada.'
      : 'SIFER360 detectó requisitos pendientes o fallidos. La emisión fiscal permanece deshabilitada para este dispositivo.',
    device: deviceName || 'Impresora fiscal no identificada',
    issues: failed.map(check => ({ step: check.label, status: check.status, problem: check.message, action: check.remediation })),
    actions: enabled
      ? ['Usar impresora fiscal']
      : ['Corregir los requisitos indicados', 'Volver a detectar la impresora', 'Repetir las pruebas de aceptación']
  };
  return {
    schemaVersion: 'sifer-fiscal-acceptance/v1',
    enabled,
    status: enabled ? 'accepted' : failed.some(check => check.status === 'pending') ? 'pending' : 'rejected',
    identity: {
      brand: String(identity.brand || ''),
      model: String(identity.model || ''),
      serial: String(identity.serial || ''),
      firmware: String(identity.firmware || '')
    },
    checks,
    failedChecks: failed.map(check => check.key),
    dialog,
    acceptedAt: enabled ? String(input.acceptedAt || new Date().toISOString()) : null
  };
}

module.exports = { REQUIRED_CHECKS, buildAcceptanceReport };
