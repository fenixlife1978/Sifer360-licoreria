# SIFER360 Licorería v1.1.9

## Correcciones
- La cola fiscal distingue fallos previos a la emisión de resultados inciertos.
- Si PNP no está disponible durante la consulta de estado, o el payload local no supera la validación antes de transmitir, el trabajo queda rechazado sin bloquear la cola.
- Los errores durante comandos fiscales con resultado desconocido siguen bloqueando nuevas emisiones y requieren conciliación manual. No se reintentan facturas automáticamente.
- Si la conciliación del subtotal falla después de abrir la factura, no se envía el cierre y el trabajo se conserva como incierto para revisión física.
- La guía de impresoras fiscales se actualiza para reflejar la ruta PNP nativa implementada y la diferencia entre emisión fiscal y acceso a Contabilidad.

## Persistencia y compatibilidad
- SQLite continúa siendo la autoridad operativa local.
- La emisión fiscal requiere validación del dispositivo y confirmación del número fiscal y serial de máquina.
- La aceptación física PNP por modelo y firmware sigue pendiente; las pruebas simuladas no equivalen a certificación.
