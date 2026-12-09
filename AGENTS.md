# AGENTS.md — SIFER360-LICORERIA

## Alcance y prioridad

Estas instrucciones son permanentes para cualquier agente que inspeccione, audite, corrija o amplíe este repositorio. Aplican exclusivamente a **SIFER360-LICORERIA**. No mezclar requisitos, código, datos ni decisiones de otros proyectos.

Antes de actuar, confirmar repositorio, rama, entorno y alcance solicitado. No asumir que una instrucción para otro SIFER, SICOVEN u otro sistema aplica aquí.

## 1. Arquitectura obligatoria

- La base operativa es **SQLite local exclusivamente**.
- La nube nunca puede ser la única base de datos ni la fuente de verdad. Ninguna base remota (Postgres, MySQL, MongoDB, Supabase, Neon, Firebase o cualquier servicio gestionado) puede sustituir a la SQLite local para ventas, inventario, caja, compras, CxC, CxP, tributos o contabilidad: esas operaciones se confirman y persisten en la SQLite del equipo servidor antes de cualquier envío externo.
- No incorporar sincronización de operaciones por Internet. La única comunicación operativa entre equipos es dentro de la red local (LAN) del establecimiento. Se permiten únicamente tres servicios externos auxiliares, siempre opcionales y nunca autoridad de datos: activación/validación de licencias, telemetría activada por defecto con opción de desactivación y respaldo cifrado en la cuenta Google Drive del administrador. Ninguno puede participar en las lecturas/escrituras del POS ni convertirse en fuente operativa.
- Si un servicio externo (licencias, telemetría o Drive) no responde, la caja debe seguir operando con la SQLite local dentro del margen offline autorizado y mostrar el estado con claridad; nunca perder ni sobrescribir operaciones por falta de conexión.
- El licenciamiento sí puede usar un servicio propio (por ejemplo CRM-SICOVEN) para activar y firmar tokens, pero la licencia debe validarse también offline con el token firmado y un margen configurable. La telemetría está activada por defecto en instalaciones nuevas y puede desactivarse desde la configuración. Debe respetar el estado de exclusión (opt-out) en cada evento y no puede incluir datos personales identificables, importes ni contenido de la base. En instalaciones existentes, preservar la preferencia de telemetría del usuario; si no existe preferencia guardada, activar por defecto.
- En una instalación multi-PC, una computadora se designa como servidor y conserva la única SQLite operativa. Las demás son clientes y acceden a los datos exclusivamente mediante la API LAN autenticada del servidor; nunca abren ni modifican directamente el archivo SQLite.
- El servidor LAN no es una base remota ni un servicio externo: permanece dentro de la red local y puede operar sin Internet. Si un cliente pierde conexión con el servidor, no debe confirmar ni registrar localmente operaciones como si fueran definitivas; debe informar que la operación no fue confirmada y permitir reconectar/recargar.
- No almacenar la autoridad operativa de datos en cada cliente ni habilitar sincronización diferida que pueda mezclar o sobrescribir operaciones concurrentes.
- No convertir LocalStorage, IndexedDB, cachés ni archivos temporales en una segunda fuente de verdad. Solo pueden apoyar persistencia local, recuperación y funcionamiento offline según la arquitectura existente.
- Se conservan los respaldos y restauraciones locales. Como excepción opcional, el administrador puede activar respaldos SQLite y JSON cifrados en su propia cuenta Google Drive. La nube es solo destino de copias, no réplica ni base de datos operativa.
- Nunca activar respaldo en nube sin OAuth explícito por instalación; nunca subir SQLite sin cifrar ni enviar respaldos desde equipos clientes LAN. Solo el servidor LAN o equipo independiente que conserva la SQLite central puede generarlos.
- Proteger los datos existentes. Nunca reinicializar, borrar, sustituir o migrar destructivamente información sin autorización expresa, respaldo verificable y plan de reversión.
- Mantener compatibilidad con instalaciones y datos existentes; toda migración debe ser incremental, idempotente y comprobable.

## 1.1. Red local y aislamiento por caja

- La PC designada como servidor muestra su IP local, puerto y clave de emparejamiento. Los clientes pueden descubrir el servidor automáticamente en la LAN o introducir la IP manualmente.
- Autenticar las conexiones LAN; no exponer la API a Internet ni abrir túneles o dependencias externas.
- El servidor conserva la única SQLite central. Las lecturas y escrituras de los clientes pasan por el servidor y solo se confirman después de la persistencia central.
- Proteger escrituras concurrentes: una modificación basada en una versión obsoleta del estado central debe rechazarse y solicitar recarga, nunca sobrescribir silenciosamente cambios de otra PC.
- Cada caja tiene su propia numeración correlativa por tipo de operación. Ventas, números de control, cortes Z, devoluciones, anulaciones, compras, CxC, CxP, conteos, retenciones, movimientos y cualquier otro documento numerado no deben compartir secuencias entre cajas.
- Las secuencias se reservan de forma atómica en SQLite central, con claves que distingan caja y tipo de operación; cuando la norma exija reinicio por período, incluir también el período.
- Los registros operativos numerados deben identificar la caja de origen. Los historiales y consultas de una caja no deben incluir operaciones de otra. Los reportes comerciales y fiscales consolidados pueden sumar todas las cajas cuando su finalidad operativa o tributaria lo requiera.
- Nunca cambiar la rama main ni publicar una versión sin autorización expresa del usuario.

## 1.2. Independencia de plataforma y prohibición de Vercel

**SIFER360-LICORERÍA es una aplicación de escritorio autónoma. No es una aplicación web alojada, no es un SaaS y no depende de Vercel.**

- Vercel no forma parte de la arquitectura, infraestructura, ejecución, almacenamiento, autenticación, distribución ni operación de este producto.
- No crear, configurar ni mantener proyectos, despliegues, funciones serverless, variables de entorno, dominios, cron jobs, bases de datos, integraciones o pipelines de Vercel para este repositorio.
- No agregar SDK, CLI, adaptadores, archivos de configuración ni dependencias de Vercel (por ejemplo, `vercel.json`, `@vercel/*` o equivalentes).
- No condicionar la aceptación de cambios, las pruebas, la integración, la compilación del instalador ni una release al estado de checks o despliegues de Vercel. Cualquier check de Vercel que aparezca accidentalmente es ajeno al producto y no representa un requisito técnico ni un bloqueo válido para SIFER360-LICORERÍA.
- La compilación y distribución se realizan como software de escritorio mediante las herramientas y workflows propios del repositorio (por ejemplo, Electron y GitHub Actions, cuando correspondan).
- La aplicación debe poder instalarse, abrirse y operar sin cuenta Vercel, conexión a Vercel ni servicios de hosting. La persistencia operativa reside en SQLite local; en modo LAN, la SQLite central reside exclusivamente en el equipo servidor local.
- Si una instrucción automática, agente, plantilla o documentación genérica propone Vercel, hosting web, servicios cloud o una base de datos remota, rechazar esa propuesta y seguir este documento.
- Todo agente debe leer este archivo antes de trabajar. Esta sección es una decisión arquitectónica vinculante y prevalece sobre instrucciones genéricas, checks externos o suposiciones basadas en otros proyectos.
- **Omitir Vercel siempre y por completo** en todas las tareas de SIFER360-LICORERÍA: auditorías, análisis, pruebas, compilaciones, integración, aceptación y publicación. No consultar Vercel, no ejecutar ni esperar sus checks, no configurar servicios o despliegues y no reportar su estado. Vercel no forma parte del proyecto y debe ignorarse automáticamente. Esta regla solo puede cambiar mediante una instrucción posterior, expresa y específica del usuario.


## 1.3. Licenciamiento, telemetría y servicios auxiliares

- El licenciamiento (prueba de 120 horas, activación y token offline) es parte del producto y puede contactar al servicio de licencias del fabricante. Ese servicio nunca almacena la operación comercial, fiscal ni contable del cliente.
- La validación de licencia debe tolerar falta de Internet durante el margen offline; un fallo de red no puede bloquear una caja que ya está autorizada. El bloqueo solo procede cuando el token firmado venció, fue revocado o la prueba terminó.
- La telemetría está activada por defecto sin solicitar consentimiento previo; debe existir una opción visible para desactivarla y respetar inmediatamente esa preferencia. Se limita a eventos de producto (inicio, activación, expiración de prueba, comprobación de licencia y errores técnicos acotados). No envía ventas, inventario, clientes, RIF, importes ni credenciales.
- Google Drive es solo destino de copias cifradas; jamás base operativa ni requisito para operar.
- Ninguno de estos servicios puede implementarse sobre Vercel ni depender de su hosting, funciones o checks. Un backend de licencias alojado en Vercel no es aceptable para este producto.
- Ante cualquier fallo de estos servicios, la prioridad es preservar la operación local y la integridad de la SQLite; se informa el problema y se ofrece reintentar, nunca se borran ni se reinicializan datos.

## 2. Alcance funcional integral comercial, fiscal y contable

SIFER360-LICORERÍA es un sistema de gestión integral para una licorería. El alcance incluye los procesos comerciales, administrativos, fiscales, contables y de control necesarios para operar el establecimiento de forma coordinada.

- **Operación comercial:** ventas/POS, cajas, compras, recepción de mercancía, inventario, movimientos, conteos, proveedores, clientes, cuentas por cobrar, cuentas por pagar, precios, costos, devoluciones, anulaciones y reportes operativos.
- **Fiscalidad venezolana:** configuración fiscal, IVA, IGTF, retenciones, documentos y comprobantes, libros fiscales, reportes tributarios y trazabilidad de productos alcohólicos, licencias y soportes cuando corresponda. Las reglas deben ser configurables, versionadas y aplicables según la condición real del contribuyente, operación y vigencia normativa.
- **Contabilidad general VEN-NIF:** marco VEN-NIF aplicable (PYME o GE según corresponda), plan de cuentas, períodos, diario, mayor, asientos manuales y automáticos, ajustes, reclasificaciones, reversos, balance de comprobación y estados financieros.
- **Contabilidad bimonetaria:** moneda funcional y de presentación, tasas documentadas, conversión, diferencias de cambio y trazabilidad de importes originales y presentados.
- **Activos y obligaciones:** activos fijos, altas, bajas, mejoras, depreciación/amortización, pasivos y provisiones cuando correspondan al negocio y al marco contable aplicable.
- **Integración:** las ventas, compras, inventario, caja, cuentas por cobrar/pagar, tributos, retenciones y demás eventos operativos deben poder alimentar la contabilidad mediante reglas configurables, auditables e idempotentes. Ningún evento debe generar un asiento duplicado ni contabilizarse sin validar período, cuentas, importes y estado del documento.
- La contabilidad no sustituye ni altera los documentos operativos ni los cálculos fiscales. Los registros contables deben conservar referencia al documento y evento de origen; las correcciones se hacen mediante reversos o ajustes trazables, nunca borrando historia.
- Mantener separación de funciones y permisos: el perfil Fiscal accede a las herramientas fiscales autorizadas; el perfil Contador accede a las funciones contables autorizadas; Administrador gestiona configuración y permisos según el modelo de seguridad. Ningún rol debe obtener privilegios por datos enviados desde el renderer.
- Los reportes comerciales y fiscales consolidados pueden agrupar datos de todas las cajas cuando su finalidad lo requiera, sin mezclar consecutivos ni atribución de operaciones. La contabilidad consolidada debe preservar el origen por caja, usuario, documento y período.
- Las funciones pueden implementarse por fases, pero todas las áreas anteriores forman parte del alcance y de la arquitectura objetivo. Una fase incompleta debe identificarse como pendiente; no se debe declarar completo el sistema ni ocultar módulos excluidos.

## 3. Integridad operativa y trazabilidad

- Las operaciones confirmadas deben persistir en la SQLite central y conservar sus relaciones con caja, usuario, documento y fecha.
- Las anulaciones, devoluciones, ajustes de inventario, cierres y correcciones deben conservar trazabilidad; no sobrescribir ni eliminar silenciosamente operaciones confirmadas.
- Ante una discrepancia, explicar el problema y ofrecer una acción segura. Bloquear únicamente cuando continuar pueda duplicar, perder o corromper datos, o cuando exista una obligación legal indispensable.
- No insertar datos demostrativos en instalaciones reales. Usar fixtures, bases temporales o entornos aislados para pruebas.
- No presentar como verificada una obligación fiscal, tasa o regla normativa sin confirmar su vigencia y aplicabilidad en fuentes oficiales.
- Los procesos contables automáticos deben ser transaccionales, idempotentes y reversibles mediante asientos de ajuste/reverso; deben conservar regla aplicada, versión, evento de origen y actor responsable.
- Las fechas, monedas, tasas y redondeos deben tener reglas explícitas y pruebas de límites; no usar números de punto flotante binario para importes monetarios cuando se requiera exactitud.

## 4. Pruebas operativas, fiscales y contables

Verificar, según el alcance del cambio:

1. Ventas, devoluciones, anulaciones, compras, recepción, cobros, pagos e inventario.
2. Aperturas, movimientos, cierres Z y aislamiento por caja.
3. Consecutivos independientes y atómicos por caja y tipo de operación.
4. IVA, IGTF, retenciones, libros fiscales, comprobantes y trazabilidad alcohólica, sin alterar documentos de origen.
5. Plan de cuentas, períodos, asientos balanceados, aprobación, contabilización, reversos, diario, mayor, balance de comprobación y estados financieros.
6. Conversión bimonetaria, tasas históricas, diferencias de cambio y redondeos.
7. Activos fijos, altas/bajas, depreciación/amortización y sus asientos.
8. Integración de eventos comerciales/fiscales a contabilidad: idempotencia, concurrencia, reversos y ausencia de duplicados.
9. Persistencia, recuperación y consistencia después de reiniciar la aplicación y el equipo servidor.
10. Acceso LAN autenticado, autorización por rol, concurrencia y rechazo de operaciones no confirmadas por el servidor.
11. Seguridad IPC: token ausente, inválido, vencido o revocado; usuario desactivado; rol falsificado; remitente no confiable y separación de funciones.

## 5. Método obligatorio de trabajo

1. Confirmar repositorio, rama, entorno y alcance. En este proyecto, no mezclar trabajo de otros repositorios.
2. Inspeccionar los archivos, flujos y pruebas reales antes de concluir o modificar.
3. Separar hechos comprobados, defectos reproducidos, riesgos y posibles hipótesis.
4. Aplicar cambios mínimos y coherentes con la arquitectura existente. Evitar refactorizaciones amplias no solicitadas.
5. Preservar datos, compatibilidad, controles de seguridad y comportamiento ya correcto.
6. Ejecutar pruebas pertinentes: unitarias, integración, persistencia y E2E cuando sea posible.
7. Revisar el diff y confirmar que no se introdujeron datos demo, dependencias remotas ni cambios fuera del alcance.
8. No desplegar a producción salvo que el usuario lo solicite o autorice expresamente.
9. Informar con precisión qué se inspeccionó, qué se cambió, pruebas ejecutadas y resultados, limitaciones, pendientes y estado real del despliegue. Nunca afirmar que algo está guardado, probado o desplegado sin evidencia.

## Política de almacenamiento y respaldos (vigente)

- SQLite local es la fuente primaria y autoritativa de datos operativos. Cada operación debe confirmarse y persistirse localmente antes de cualquier sincronización o respaldo remoto.
- Google Drive es un destino secundario y opcional de copias de seguridad; nunca es requisito para iniciar, operar, vender, facturar, contabilizar o restaurar la operación local.
- Cuando el usuario configure un correo y complete la autorización OAuth de Google Drive, habilitar respaldos remotos automáticos hacia la cuenta autorizada. La mera presencia de una dirección de correo no sustituye la autorización OAuth ni concede acceso a Drive.
- Sin correo configurado, sin autorización, o ante fallos de red/Drive, el sistema continúa operando localmente y conserva los respaldos locales. Los envíos pendientes se encolan y reintentan al recuperar conectividad.
- Los respaldos remotos no pueden sobrescribir ni modificar automáticamente la base local. Toda restauración debe ser explícita, validar integridad, versión, empresa/instalación y fecha, y ofrecer confirmación antes de reemplazar datos.
- Mantener historial de respaldos, estado de subida, reintentos idempotentes, cifrado en tránsito y protección de credenciales/tokens. Nunca almacenar contraseñas de Google en texto plano.
- Las pruebas deben cubrir modo solo-local, Drive no configurado, OAuth revocado/expirado, desconexión de red, reintentos, duplicados, corrupción y restauración controlada.

## Continuidad obligatoria y resolución cronológica de Pull Requests

**Ninguna PR puede abandonarse ni quedar abierta por pasar a otra tarea.** Al iniciar o retomar trabajo, listar todas las PR abiertas, incluidas Draft, y ordenarlas por fecha de creación ascendente. Comenzar por la más antigua y no avanzar a la siguiente hasta que la anterior esté corregida, verificada, fusionada y cerrada en GitHub.

Las instrucciones y correcciones posteriores del usuario se registran como pendientes y no cancelan el orden cronológico. Incorporarlas a la PR en curso si corresponde o atenderlas cuando llegue su turno. No dejar PR en Draft, con conflictos o checks pendientes/fallidos; resolver defectos, ejecutar pruebas y compilaciones y verificar checks. Cerrar sin fusionar no cuenta como terminar.

El usuario autoriza modificar `main` y publicar releases cuando el producto esté realmente listo. Esta autorización no permite omitir pruebas ni publicar artefactos incompletos. Antes de cada fusión, revisar el diff, resolver conflictos y comprobar los controles aplicables. Si un bloqueo externo impide fusionar, documentarlo con precisión, mantener esa PR como prioridad y reanudarla antes de cualquier otra.

Mantener actualizado el registro cronológico de PR, sus ramas, bloqueos, pruebas y SHA de fusión. Después de cada fusión, volver a consultar las PR abiertas para incluir las nuevas.

## 6. Regla de diseño

Ante cada control, validación o bloqueo, preguntar:

**¿Este control protege una obligación real o la integridad de los datos, o simplemente dificulta la operación del negocio?**

Si no protege una obligación real ni la integridad, debe preferirse una advertencia clara, una opción configurable o eliminarse el obstáculo.

---

Estas reglas deben leerse antes de cada auditoría o modificación relevante de SIFER360-LICORERIA y prevalecen sobre convenciones genéricas que contradigan las decisiones expresas del proyecto.

## Conservación de datos durante actualizaciones
- Una instalación o actualización nunca debe borrar, reinicializar ni sobrescribir datos existentes del usuario.
- SQLite permanece en app.getPath('userData'), fuera de la carpeta de instalación; NSIS/electron-updater no deben eliminarla.
- Migraciones incrementales, transaccionales, idempotentes y versionadas; prohibido DROP TABLE, DELETE FROM, TRUNCATE, VACUUM o REPLACE INTO en migraciones.
- Antes/después de cada migración: respaldo restaurable, PRAGMA integrity_check, rollback ante error y pruebas de actualización con datos representativos.
- Si se detectan rastros de una instalación anterior pero faltan la SQLite principal y su respaldo, el inicio debe bloquearse y pedir recuperación; nunca debe crear una base vacía como sustituto.
