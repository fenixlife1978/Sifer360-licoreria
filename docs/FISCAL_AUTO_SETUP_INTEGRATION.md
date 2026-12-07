# Configuración fiscal automática (servicio integrado)

La capa `electron/fiscal-auto-setup-service.cjs` conecta el catálogo, el contrato uniforme de estado, verificación de paquete y el administrador fiscal existente.

## Flujo de selección
1. Cargar catálogo local por identificador del fabricante/modelo.
2. Enumerar COM desde Windows y usar VID/PID USB solo como pista de controlador; no se afirma identificación del modelo fiscal.
3. Probar apertura/cierre del puerto sin enviar comandos de impresión.
4. Para PNP, consultar estado e identidad con su protocolo nativo de lectura. Para otros fabricantes, exigir SDK y puente local compatible y consultar `status`.
5. Normalizar respuesta a `sifer-fiscal-device/v1`, distinguiendo conectividad, estado fiscal, capacidad, serial/RIF y último Z.
6. No habilitar emisión hasta confirmar el dispositivo físico y la configuración. Si una emisión agota el tiempo, reconciliar estado/documento antes de reintentar.

## Seguridad de paquetes
Los SDK comerciales se indican como no verificados porque el repositorio no incluye paquetes ni hashes de proveedor confirmados. El servicio verifica tamaño y SHA-256 solo cuando se aporta manifiesto auténtico; no inventa URLs/hash, no descarga ni ejecuta instaladores a escondidas. La descarga/instalación final debe ser explícita y provenir del fabricante/distribuidor.

## Contrato de payload
Factura y nota de crédito requieren `requestId` y `posSaleId`, artículos con categoría fiscal conocida, y nota de crédito con número de factura original. Esta capa valida payload pero no sustituye la conciliación fiscal del driver ni la persistencia de venta POS.

## Limitación
El catálogo/fachada queda listo para enlazarse con la pantalla de configuración de caja; los SDK privados y el ejecutable x86 del fabricante/bridge no pueden generarse ni autenticarse desde código fuente sin paquetes y documentación del proveedor.

## IPC Electron ya conectado

El proceso principal registra `fiscal-auto:catalog`, `get-driver`, `scan-ports`, `test-port`, `diagnose`, `validate-payload`, `verify-package` y `normalize-status`. El preload aislado expone los métodos equivalentes `fiscalAutoCatalog`, `fiscalAutoGetDriver`, `fiscalAutoScanPorts`, `fiscalAutoTestPort`, `fiscalAutoDiagnose`, `fiscalAutoValidatePayload`, `fiscalAutoVerifyPackage` y `fiscalAutoNormalizeStatus` al renderer mediante `contextBridge`; no se habilita Node.js en la interfaz. El servicio sigue delegando la enumeración, prueba de puerto y PNP en el manager fiscal existente, sin emitir comandos durante la detección. La verificación de paquete exige un manifiesto explícito con SHA-256 y tamaño, no instala paquetes ni inventa firmas/URLs. Esta integración expone capacidades al frontend, pero no constituye por sí sola un wizard visual completo ni persistencia de perfil por caja.
