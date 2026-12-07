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

## Controlador HKA Venezuela (protocolo directo)

`electron/hka-fiscal-protocol.cjs` implementa las primitivas del protocolo publicado MIA-CINT-01 v8.5.0: consulta de estado ENQ (0x05), trama STX/DATA/ETX/LRC, cálculo XOR de DATA+ETX (sin STX, comprobado contra ejemplo I0X del manual), validación de respuesta y ACK/NAK/EOT. El transporte usa el ajuste serial HKA documentado de 9600 bps, 8 bits, paridad par, 1 stop. `electron/hka-fiscal-driver.cjs` usa Windows SerialPort/COM para enviar exclusivamente ENQ y leer la trama de cinco bytes; `fiscal-auto-setup-service.cjs` lo usa en el diagnóstico HKA. La prueba de puerto/estado no manda comandos de venta, cancelación, Z ni configuración.

**Límite fiscal de seguridad:** una respuesta HKA válida y LRC correcto confirma comunicación, no significa por sí misma “lista para facturar”. STS1/STS2 y la secuencia de venta dependen de la familia/modelo/firmware y de la versión del protocolo autorizada. Este driver devuelve `ready:false` y `canEmitFiscalDocuments:false` deliberadamente. La emisión queda todavía detrás del adaptador HKA auténtico del proveedor; no se implementan comandos fiscales con interpretación genérica de estado ni se afirma certificación. Antes de habilitar facturación deben probarse en hardware real todos los comandos, impuestos, pago, cierre, anulación, respuesta fiscal y recuperación tras timeout.

## Generación de comandos de factura HKA (fase de preparación)

`electron/hka-invoice-commands.cjs` empieza el mapeo del manual MIA-CINT-01 V8.5.0 para RIF/CI (`iR*`), razón social (`iS*`) y renglones por alícuota (`d0` exenta, `d1` general, `d2` reducida, `d3` adicional), con límites de modelo, caracteres y montos. Esta función genera solamente los comandos de ítems; no los transmite ni cierra la factura. La emisión HKA completa permanece bloqueada hasta que se confirme el mapeo del POS a los IDs de medios de pago de cada modelo, formato de cierre (199 cuando el Flag 50/IGTF está habilitado), conciliación Status S2/S25, espera de documento impreso, lectura S1 del número fiscal y política de recuperación de timeout. El manual exige pruebas de integración específicas por modelo, incluyendo datos del cliente, impuestos, pagos parciales y cancelación.

Fuentes técnicas revisadas: The Factory HKA, Manual de Protocolos y Comandos Venezuela MIA-CINT-01 V8.5.0 (23/08/2022) y Manual de Integración Interface IntTFHKA V1.0.1 (04/11/2025).