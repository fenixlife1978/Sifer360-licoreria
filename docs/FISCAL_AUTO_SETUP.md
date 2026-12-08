# Configuración fiscal automática controlada

## Flujo de usuario
1. En Fiscal > Parámetros de caja, seleccionar marca y modelo exactos o ejecutar detección de puertos.
2. El POS enumera COM disponibles y muestra nombre Windows/VID/PID como pistas de USB-serial. Un puerto disponible no identifica por sí solo una impresora fiscal.
3. Ejecutar prueba de conexión no destructiva. Solo el adaptador del fabricante puede consultar estado, serial, RIF y memoria fiscal con comandos oficiales.
4. Si el SDK falta, abrir el origen oficial registrado en el catálogo para descarga/solicitud manual. No ejecutar instaladores silenciosamente ni usar URLs de terceros configurables.
5. Seleccionar DLL y puente local, comprobar arquitectura PE, existencia y modelo/versión. Los paquetes futuros deben tener manifiesto con SHA-256 y tamaño reales, firma/origen confiable y rutas seguras.
6. Autodiagnóstico real; guardar perfil en SQLite por caja. Habilitar modo fiscal solo si el dispositivo confirma conexión, serial/RIF, estado listo y capacidades.
7. Antes de facturar, consultar estado. Persistir intento idempotente local con requestId; emitir; conciliar número fiscal/serial; cerrar venta e inventario solo tras confirmación real.

## Seguridad y recuperación
- No instalar drivers ni descargar/ejecutar DLL automáticamente sin consentimiento del administrador.
- Rechazar hashes de ejemplo, URLs no oficiales, ZIP con traversal, DLL no verificadas o arquitectura incompatible.
- No reintentar automáticamente tras timeout de emisión; consultar estado y bloquear nueva emisión hasta conciliar.
- Nunca simular emisión ni degradar a ticket térmico común como factura fiscal.
- La anulación y Reportes X/Z requieren capacidades reales y comandos específicos del modelo.
- No declarar compatible un modelo solo por marca, VID/PID, puerto abierto o presencia de DLL. La aceptación física con cada modelo/firmware sigue siendo requisito.

## Catálogo
El módulo electron/fiscal-driver-catalog.cjs publica catálogo local y enlaces oficiales. Los paquetes se marcan como no verificados mientras no se disponga de artefacto auténtico, versión, hash calculado y autorización de distribución. No usar hashes ni CDN de ejemplo suministrados en propuestas.
