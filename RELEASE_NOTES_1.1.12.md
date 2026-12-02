# SIFER360 Licorería v1.1.12

## Correcciones
- La respuesta de identidad/serial de PNP ahora valida también el indicador de error del dispositivo antes de continuar.
- Si la impresora devuelve una respuesta de serial rechazada, la secuencia se detiene antes de abrir la factura y el fallo se clasifica como previo a emisión.
- Se mantiene la política de no reintentar comandos fiscales y de exigir conciliación manual cuando el resultado de una transmisión es incierto.

## Persistencia y compatibilidad
- SQLite continúa siendo la autoridad operativa local.
- La emisión fiscal requiere validación del dispositivo y confirmación del número fiscal y serial de máquina.
- La aceptación física PNP por modelo y firmware sigue pendiente; las pruebas automatizadas no equivalen a certificación.
