# Puente fiscal Bematech x86 — SIFER 360

Este adaptador es código fuente para el protocolo `sifer-fiscal-bridge/v1`; no incluye ni redistribuye BemaFI32.dll, BemaFI64.dll, BemaFI32.ini ni software propietario del fabricante.

## Build
Compilar como **.NET Framework 4.8, plataforma x86**, aplicación consola, referencia a `System.Web.Extensions` (JavaScriptSerializer). El ejecutable debe ser de 32 bits: BemaFI32.dll es una DLL x86 y no se carga dentro del proceso Electron x64. Seleccionar este EXE en la configuración de puente fiscal y señalar la DLL/INI oficiales del fabricante.

## Alcance
- Allowlist solo status/test/readSerial/emitInvoice.
- Emisión limitada a AbreCupom, VendeItem y FechaCupomResumido.
- Requiere retorno 1 y consulta de retorno de impresora tras cada función.
- Solo devuelve `ok:true` tras obtener número de cupón y serial de la DLL.
- No reintenta operaciones. Si se abre el cupón y se pierde comunicación, devuelve `outcomeUnknown:true`; operador debe revisar el equipo antes de cualquier repetición.

## Validación de hardware pendiente
El adaptador requiere validación en equipo real con modelo, firmware, DLL/INI y configuración fiscal correctos. Las señales ACK/ST1/ST2 varían por modelo/firmware; antes de habilitar como validado, confirmar con documentación específica del fabricante y pruebas físicas. Nunca simular respuesta fiscal.

## Referencias
API BemaFI32 del fabricante: https://documentation.help/BemaFI32/
