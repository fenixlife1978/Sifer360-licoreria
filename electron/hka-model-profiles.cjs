'use strict';

/**
 * Modelo multimarca para The Factory HKA.
 *
 * La familia MIA-CINT-01 define el transporte y el encuadre común, pero no
 * convierte automáticamente cada modelo/firmware en compatible para emitir.
 * Los perfiles se validan por capacidad: las funciones no relacionadas con
 * facturación no heredan requisitos de pago que no necesitan.
 */
const PROFILE_SCHEMA_VERSION = 'hka-model-profile/v1';
const COMMON_PROTOCOLS = Object.freeze(['mia-cint-01']);
const EMISSION_CAPABILITIES = Object.freeze([
  'invoice', 'creditNote', 'voidOpenDocument', 'reportX', 'reportZ',
  'mixedPayments', 'foreignCurrency', 'igtf', 'queryLastDocument'
]);
const BUILTIN_PROFILES = Object.freeze([]);

function normalizeModel(value) {
  return String(value || '').trim().toUpperCase().replace(/[\s_-]+/g, '');
}

function normalizeFirmware(value) {
  return String(value || '').trim();
}

function isNonEmptyMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return entries.length > 0 && entries.every(([key, item]) =>
    String(key).trim() && item !== null && item !== undefined && item !== '' && item !== false
  );
}

function validateProfile(profile) {
  if (!profile || typeof profile !== 'object') throw new Error('Perfil HKA inválido.');
  const required = ['id', 'model', 'protocol', 'firmware', 'evidence'];
  for (const key of required) {
    if (!String(profile[key] || '').trim()) throw new Error('Perfil HKA incompleto: falta ' + key + '.');
  }
  if (!COMMON_PROTOCOLS.includes(profile.protocol)) {
    throw new Error('Protocolo HKA no reconocido; no se permite transmitir comandos.');
  }
  const serial = profile.serial || {};
  if (!Number.isInteger(Number(serial.baudRate)) || Number(serial.baudRate) < 300 ||
      ![7, 8].includes(Number(serial.dataBits)) ||
      !['none', 'even', 'odd'].includes(String(serial.parity)) ||
      ![1, 2].includes(Number(serial.stopBits))) {
    throw new Error('Configuración serial HKA incompleta o inválida.');
  }
  if (!Array.isArray(profile.firmware.verifiedVersions) || !profile.firmware.verifiedVersions.length || profile.firmware.verifiedVersions.some(value => !String(value || '').trim())) {
    throw new Error('El perfil HKA debe enumerar las versiones de firmware verificadas exactamente.');
  }
  if (!isNonEmptyMap(profile.commands) || !isNonEmptyMap(profile.statusMap)) {
    throw new Error('El perfil HKA requiere mapas no vacíos de comandos y mapa de estados documentados.');
  }
  // Cada capacidad habilitada debe apuntar a su propio comando documentado.
  // Un comando genérico (por ejemplo, status) no puede habilitar otra función.
  const enabledCapabilities = EMISSION_CAPABILITIES.filter(key => profile.capabilities?.[key] === true);
  for (const capability of enabledCapabilities) {
    if (!Object.prototype.hasOwnProperty.call(profile.commands, capability) ||
        profile.commands[capability] === null ||
        profile.commands[capability] === undefined ||
        profile.commands[capability] === '' ||
        profile.commands[capability] === false) {
      throw new Error('La capacidad HKA ' + capability + ' no tiene un comando específico documentado.');
    }
  }
  const needsPayments = profile.capabilities?.invoice === true ||
    profile.capabilities?.creditNote === true ||
    profile.capabilities?.mixedPayments === true;
  if (needsPayments && !isNonEmptyMap(profile.paymentMethods)) {
    throw new Error('El perfil HKA requiere comandos, medios de pago y mapa de estados completos para emitir facturas, notas de crédito o pagos mixtos.');
  }
  const firmwareVersions = profile.firmware.verifiedVersions.map(value => String(value).trim());
  if (new Set(firmwareVersions).size !== firmwareVersions.length) {
    throw new Error('El perfil HKA no puede repetir versiones de firmware verificadas.');
  }
  if (!profile.validation || profile.validation.physicalTested !== true ||
      profile.validation.approved !== true) {
    throw new Error('El perfil HKA no está aprobado: requiere validación física del modelo/firmware.');
  }
  if (!profile.validation.testedAt || !profile.validation.testEvidence) {
    throw new Error('La aprobación HKA requiere fecha y evidencia de pruebas físicas.');
  }
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    id: String(profile.id).trim(),
    model: String(profile.model).trim(),
    modelKey: normalizeModel(profile.model),
    aliases: Array.isArray(profile.aliases) ? profile.aliases.map(normalizeModel).filter(Boolean) : [],
    protocol: profile.protocol,
    firmware: { verifiedVersions: firmwareVersions },
    serial: {
      baudRate: Number(serial.baudRate), dataBits: Number(serial.dataBits),
      parity: String(serial.parity), stopBits: Number(serial.stopBits)
    },
    evidence: String(profile.evidence).trim(),
    commands: profile.commands,
    paymentMethods: profile.paymentMethods || {},
    statusMap: profile.statusMap,
    capabilities: Object.fromEntries(EMISSION_CAPABILITIES.map(key => [key, profile.capabilities?.[key] === true])),
    validation: {
      physicalTested: true, approved: true,
      testedAt: String(profile.validation.testedAt),
      testEvidence: String(profile.validation.testEvidence)
    }
  };
}

function resolveModel(model, firmware, profiles = BUILTIN_PROFILES) {
  const modelKey = normalizeModel(model);
  const firmwareVersion = normalizeFirmware(firmware);
  const profile = (Array.isArray(profiles) ? profiles : []).find(item => {
    const aliases = [normalizeModel(item.model), ...(item.aliases || []).map(normalizeModel)];
    return aliases.includes(modelKey);
  });
  if (!modelKey || !profile) {
    return {
      supported: false, diagnosticOnly: true, canEmitFiscalDocuments: false,
      model: String(model || ''), firmware: firmwareVersion,
      reason: 'Modelo HKA no catalogado. Se permite identificación y diagnóstico; emisión fiscal no disponible para este perfil.'
    };
  }
  let verified;
  try { verified = validateProfile(profile); }
  catch (error) {
    return {
      supported: false, diagnosticOnly: true, canEmitFiscalDocuments: false,
      model: String(model || ''), firmware: firmwareVersion, reason: error.message
    };
  }
  // No se infiere compatibilidad de firmware por semejanza de modelo.
  if (!firmwareVersion || !verified.firmware.verifiedVersions.includes(firmwareVersion)) {
    return {
      supported: false, diagnosticOnly: true, canEmitFiscalDocuments: false,
      model: String(model || ''), firmware: firmwareVersion,
      reason: 'Firmware fuera de la identificación exacta validada para este perfil HKA.'
    };
  }
  const anyCapability = EMISSION_CAPABILITIES.some(key => verified.capabilities[key]);
  return {
    supported: true, diagnosticOnly: !anyCapability,
    canEmitFiscalDocuments: verified.capabilities.invoice === true,
    model: verified.model, firmware: firmwareVersion,
    profile: verified
  };
}

module.exports = {
  PROFILE_SCHEMA_VERSION, COMMON_PROTOCOLS, EMISSION_CAPABILITIES,
  BUILTIN_PROFILES, normalizeModel, validateProfile, resolveModel
};
