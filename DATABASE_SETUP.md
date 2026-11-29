# Base de datos de SIFER 360 Licorería

## Base de datos local SQLite (100% offline)

SIFER 360 Licorería utiliza **exclusivamente SQLite local** (`sifer360-licoreria.sqlite`).
No depende de servidores en la nube ni de servicios externos. La aplicación se ejecuta
como programa de escritorio Electron; el navegador no ofrece un modo POS alternativo.

### Ubicación del archivo

`sifer360-licoreria.sqlite` dentro de la carpeta de datos de usuario
(`AppData/Roaming/sifer360-licoreria`). Junto a él se conserva `sifer360-licoreria.sqlite.bak`
como respaldo automático de la última escritura confirmada.

### Ejecución exclusivamente de escritorio

La modalidad navegador está deshabilitada. La aplicación requiere Electron y el archivo
SQLite administrado por el proceso principal. `localStorage` e IndexedDB **no** son fuentes
de verdad: solo conservan preferencias de interfaz y la sesión activa. Si el estado guardado
no se puede cargar, el sistema bloquea toda escritura en lugar de operar con datos vacíos.

### Tablas reales

1. `app_state`: registro único con el estado operativo serializado (inventario, ventas, compras, kardex, caja y configuración).
2. `fiscal_documents`: archivos digitales adjuntos (facturas escaneadas, comprobantes, fotos) vinculados a una venta o compra.
3. `app_users`: usuarios con rol, caja asignada y contraseña cifrada con scrypt. Es la única fuente de autenticación.
4. `cashbox_sequences`: consecutivos por caja y tipo de operación, reservados de forma atómica.
5. `device_sequences`: secuencia de eventos LAN por equipo.
6. `local_operation_outbox` y `network_received_operations`: cola y registro de operaciones de la red local.
7. `network_sync_events`: instantáneas recibidas por el servidor LAN.
8. `schema_migrations`: migraciones aplicadas, para que sean incrementales e idempotentes.

### Copias de seguridad

Para respaldar la base de datos:

1. Vaya a **Menú → Base de datos (SQLite)**.
2. Haga clic en **Descargar respaldo .sqlite**.
3. Guarde el archivo en una unidad USB, disco externo o almacenamiento seguro que usted administre.

La base no se debe borrar, sustituir ni reinicializar sin respaldo verificable y plan de reversión.
