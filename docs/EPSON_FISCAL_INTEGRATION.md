# Integración Epson Fiscal Interface

La planificación de llamadas de `electron/epson-fiscal-commands.cjs` se basa en Epson Fiscal Interface 01.09.00, documentación de Epson (2017), para TM-U220AFII Hera/Demeter y TM-T900FA Ceres. La API documenta conexión, apertura, impresión de ítem, carga de pago, cierre, consulta de número y estado fiscal/impresora.

Fuentes oficiales:
- Manual de soporte de desarrolladores: https://ftp.epson.com/latin/drivers/Impresoras/TMLX300F/Manual_Soporte_Desarrolladores.PDF
- Epson TM-T900FA descargas e interfaz fiscal: https://epson.com.ar/Soporte/Punto-de-venta/Impresoras-fiscales/Epson-TM-T900FA/s/SPT_C31CB76402

## Estado
- Plan de comandos y validaciones POS: implementados.
- El manual 01.09.00 lista API para conectar, configurar puerto/velocidad, cliente, apertura, ítems, pagos, cierre, consulta de número de comprobante y estado. No se encontró en el API citado una función de lectura de serial de máquina; el contrato de SIFER exige serial fiscal verificado antes de declarar una emisión exitosa. La consulta de versión de equipo no equivale al serial.
- SDK DLL y bridge nativo invocador: pendiente; el plan se adjunta a la solicitud bridge, pero no existe aún un ejecutor Epson que llame a cada API documentada.
- No se considera lista para emitir ni hardware validado.
- El manual citado es interfaz fiscal argentina; no se deben asumir códigos de IVA, documento/RIF, pago, tipo de factura o estado fiscal venezolanos. Se requiere homologación oficial específica del modelo/país y pruebas en equipo real.
- Tax ID y forma de pago exigen valores explícitos de configuración; no se inferirán a partir de tasas o etiquetas del POS.
- Número de comprobante se consulta tras cierre; la API descrita no documenta en este plan serial fiscal de máquina. La respuesta no debe marcar emisión completa hasta completar la identidad fiscal requerida por el contrato de SIFER.


## Simulador y soporte de integración
- Epson Argentina confirma que ofrece un simulador para TM-T900FA y FPTerminal para envío de comandos/lectura de respuestas; se solicita por correo a `soporte_sd_argentina@epson.com.ar`. La documentación consultada no confirma que el simulador o firmware argentino sean válidos para Venezuela.
- FAQ oficial de integradores: https://epson.com.ar/isv/faq
- Antes de habilitar emisión en producción se debe conseguir SDK/ejemplos autorizados, confirmar modelo/firmware fiscal autorizado para Venezuela y definir lectura verificable de serial fiscal.
