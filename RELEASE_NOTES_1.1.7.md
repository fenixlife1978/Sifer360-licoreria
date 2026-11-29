# SIFER360 Licorería v1.1.7

## Correcciones
- **Guardar Parámetros Fiscales:** corregida la detección del clic del botón para que responda también cuando se pulsa un elemento interno; mantiene las validaciones, persistencia SQLite y confirmación/error al guardar.
- **Actualizador automático de escritorio:** detección de versión, descarga en segundo plano, botón de instalación al terminar y comprobaciones previas para proteger ventas abiertas, emisiones fiscales pendientes o inciertas y la integridad de SQLite. El servidor LAN debe detenerse antes de actualizar; se conserva respaldo verificado previo a instalar.


## Distribución
Release oficial Windows: instalador NSIS y versión portable. Las actualizaciones se distribuyen mediante GitHub Releases y el actualizador de escritorio; los datos locales SQLite se conservan.
