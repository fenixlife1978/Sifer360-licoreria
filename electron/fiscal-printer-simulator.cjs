'use strict';

/**
 * Adaptador fiscal simulado para pruebas de integración sin hardware.
 * Nunca abre puertos, carga SDKs ni transmite comandos a una impresora real.
 * Todas las respuestas incluyen simulated:true y no son documentos fiscales.
 */
const SCENARIOS = Object.freeze({
  ready: { deviceConnected: true, fiscalReady: true, paperOut: false, coverOpen: false, fiscalMemoryFull: false, openDocumentType: 'none' },
  disconnected: { deviceConnected: false, fiscalReady: false, paperOut: false, coverOpen: false, fiscalMemoryFull: false, openDocumentType: 'unknown' },
  paperOut: { deviceConnected: true, fiscalReady: false, paperOut: true, coverOpen: false, fiscalMemoryFull: false, openDocumentType: 'none' },
  coverOpen: { deviceConnected: true, fiscalReady: false, paperOut: false, coverOpen: true, fiscalMemoryFull: false, openDocumentType: 'none' },
  memoryFull: { deviceConnected: true, fiscalReady: false, paperOut: false, coverOpen: false, fiscalMemoryFull: true, openDocumentType: 'none' },
  documentOpen: { deviceConnected: true, fiscalReady: false, paperOut: false, coverOpen: false, fiscalMemoryFull: false, openDocumentType: 'invoice' },
  unknownStatus: { deviceConnected: true, fiscalReady: false, paperOut: false, coverOpen: false, fiscalMemoryFull: false, openDocumentType: 'unknown' }
});

function createSimulatedFiscalAdapter(options = {}) {
  const scenario = String(options.scenario || 'ready');
  const latencyMs = Math.max(0, Math.min(30000, Number(options.latencyMs) || 0));
  const response = SCENARIOS[scenario];
  if (!response && scenario !== 'timeout' && scenario !== 'nak') {
    throw new Error('Escenario de simulación fiscal desconocido: ' + scenario);
  }
  const issued = new Map();
  const pause = () => latencyMs ? new Promise(resolve => setTimeout(resolve, latencyMs)) : Promise.resolve();
  const metadata = { simulated: true, provider: String(options.provider || 'simulator'), model: String(options.model || 'SIMULATED-MODEL'), firmwareVersion: 'SIMULATED' };

  async function status() {
    await pause();
    if (scenario === 'timeout') {
      const error = new Error('Tiempo de espera simulado al consultar estado.');
      error.code = 'SIMULATED_TIMEOUT';
      error.outcomeUnknown = true;
      throw error;
    }
    if (scenario === 'nak') {
      const error = new Error('Respuesta NAK simulada por el dispositivo.');
      error.code = 'SIMULATED_NAK';
      error.outcomeUnknown = false;
      throw error;
    }
    return { ...metadata, ok: true, ...response, canEmitFiscalDocuments: response.deviceConnected && response.fiscalReady };
  }

  async function testConnection() {
    const result = await status();
    return { ...result, connectionTest: true, message: 'Prueba simulada; no se abrió ningún puerto físico.' };
  }

  async function emitInvoice(payload = {}) {
    await pause();
    const requestId = String(payload.requestId || '').trim();
    const posSaleId = String(payload.posSaleId || '').trim();
    if (!requestId || !posSaleId) throw new Error('La simulación requiere requestId y posSaleId.');
    if (!Array.isArray(payload.items) || payload.items.length === 0) throw new Error('La simulación requiere al menos un artículo.');
    if (scenario !== 'ready') {
      const error = new Error('La emisión simulada no está disponible en el escenario: ' + scenario + '.');
      error.code = 'SIMULATED_DEVICE_NOT_READY';
      error.outcomeUnknown = false;
      error.doNotRetry = true;
      throw error;
    }

    // La misma clave solo puede representar exactamente la misma operación.
    // Reutilizarla para otra venta o contenido debe fallar, nunca devolver
    // silenciosamente el comprobante simulado de una operación distinta.
    const documentType = String(payload.documentType || 'invoice');
    const fingerprint = JSON.stringify([posSaleId, documentType, payload.items]);
    if (issued.has(requestId)) {
      const previous = issued.get(requestId);
      if (previous.fingerprint !== fingerprint) {
        const error = new Error('requestId ya fue utilizado con datos distintos; se rechaza la reutilización de la clave.');
        error.code = 'SIMULATED_IDEMPOTENCY_KEY_REUSED';
        error.outcomeUnknown = false;
        error.doNotRetry = true;
        throw error;
      }
      return { ...previous.result, duplicateRequest: true };
    }

    const result = {
      ...metadata, ok: true, simulated: true, fiscalDocumentNumber: 'SIM-' + String(issued.size + 1).padStart(6, '0'),
      fiscalSerial: 'SIMULATED-NOT-REAL', posSaleId, requestId, documentType,
      message: 'EMISIÓN SIMULADA: no se creó ni imprimió un documento fiscal real.'
    };
    issued.set(requestId, { fingerprint, result });
    return result;
  }

  return Object.freeze({ status, testConnection, emitInvoice, getScenario: () => scenario });
}

module.exports = { SCENARIOS, createSimulatedFiscalAdapter };
