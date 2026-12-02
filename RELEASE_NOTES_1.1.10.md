# SIFER360 Licorería v1.1.10

## Correcciones
- La consulta del perfil de impresora fiscal ahora clasifica de forma segura los errores previos a la transmisión, incluso si el proveedor rechaza con un valor primitivo, nulo o un objeto Error inmutable.
- Un fallo de perfil previo a cualquier comando fiscal se registra como rechazado y permite continuar con los siguientes trabajos de la cola.
- Se conserva el bloqueo y la conciliación manual cuando el resultado de una transmisión fiscal es incierto; no se agregan reintentos automáticos.

## Persistencia y compatibilidad
- SQLite continúa siendo la autoridad operativa local.
- La emisión fiscal requiere validación del dispositivo y confirmación del número fiscal y serial de máquina.
- La aceptación física PNP por modelo y firmware sigue pendiente; las pruebas automatizadas no equivalen a certificación.
