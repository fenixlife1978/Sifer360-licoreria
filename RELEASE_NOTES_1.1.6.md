# SIFER360 Licorería v1.1.6

Versión construida **desde `main`**, que integra la línea funcional de 1.1.4 (licenciamiento, telemetría, respaldo en Google Drive y contabilidad) sobre las correcciones de integridad de `main`. Se conserva la publicación anterior **v1.1.5** y su historial.

## Correcciones incluidas

- **Arranque sin llavero del sistema:** una instalación de una sola caja ya no se bloquea cuando el sistema operativo no ofrece cifrado seguro. La clave LAN permanece solo en memoria y activar servidor o cliente en ese equipo sigue bloqueado hasta configurar el llavero.
- **IGTF sobre la divisa efectivamente cobrada:** el saldo financiado a crédito ya no absorbe un impuesto que aún no se causó; la base se redondea al centavo y la diferencia se devuelve como vuelto.
- **Login: el teclado vuelve a escribir.** El bloqueo de licencia interceptaba todos los `keydown` con `preventDefault()` y `stopImmediatePropagation()`, incluso con el foco en los campos de usuario y contraseña. Ahora el bloqueo lo aplica solo el overlay modal, que además queda encima de la aplicación.
- **Arranque sin parpadeo de Caja ni aviso de LAN:** la aplicación arranca bloqueada y oculta (`body.sa-locked`) hasta resolver la sesión, de modo que no se ve el POS antes del login.
- Autenticación real contra la tabla `app_users` de SQLite; se retiran los usuarios demo y el almacenamiento de credenciales en LocalStorage.

## Funciones de producto

- **Licenciamiento CRM-SICOVEN:** prueba de 120 horas, activación con clave y token offline firmado; la caja sigue operando sin Internet dentro del margen autorizado.
- **Telemetría opt-in:** solo eventos de producto, previo consentimiento explícito.
- **Respaldo cifrado opcional en Google Drive** (AES-256-GCM), sin sustituir a la SQLite local.
- **Contabilidad general VEN-NIF** y dashboard para el perfil Fiscal/Contador, alimentado por los eventos comerciales y fiscales.

## Instalación

- Instalador: `SIFER360-1.1.6-Instalador.exe`
- Portátil: `SIFER360-1.1.6-Portable.exe`

La actualización no borra ni reinicializa datos existentes.
