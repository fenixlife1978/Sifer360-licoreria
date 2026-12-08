import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../electron/fiscal-driver-catalog.cjs';

test('catálogo fiscal expone versión y proveedores únicos', () => {
  const result = catalog.list();
  assert.match(result.catalogVersion, /^\d{4}\.\d{2}\.\d{2}$/);
  assert.ok(result.drivers.length >= 5);
  assert.equal(new Set(result.drivers.map(d => d.id)).size, result.drivers.length);
});

test('proveedores con SDK requieren puente y no se marcan como paquete verificado sin evidencia', () => {
  for (const driver of catalog.list().drivers.filter(d => d.architecture === 'vendor-sdk')) {
    assert.equal(driver.bridgeRequired, true, driver.id);
    assert.equal(driver.verifiedPackage, false, driver.id);
    assert.ok(Array.isArray(driver.sdkFiles), driver.id);
  }
});

test('PNP está separado del SDK de terceros y exige validación física', () => {
  const driver = catalog.get('pnp-native');
  assert.equal(driver.architecture, 'native-serial');
  assert.equal(driver.bridgeRequired, false);
  assert.match(driver.verifiedPackage, /physical model validation required/);
});

test('identificador desconocido no devuelve un driver inventado', () => {
  assert.throws(() => catalog.get('driver-unknown'), /no catalogado/);
});
