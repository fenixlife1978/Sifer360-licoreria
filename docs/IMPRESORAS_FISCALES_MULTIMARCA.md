# Impresoras fiscales multimarca — SIFER360-LICORERIA

## Objetivo y alcance

El módulo separa la lógica comercial del POS de los protocolos de cada fabricante. La configuración se guarda en el estado operativo SQLite (por caja), mientras que la comunicación con el dispositivo se ejecuta en el equipo Electron al que está conectado físicamente. El flujo de venta en modalidad Máquina Fiscal consulta el adaptador, persiste una intención idempotente antes de enviar la factura y solo confirma la venta después de recibir el número fiscal y serial de la máquina.

Familias contempladas:

| Familia | SDK / archivos de referencia | Observaciones |
|---|---|---|
| The Factory HKA | TfhkaNet.dll, tfhkaif.dll, IntTFHKA.exe | Confirmar DLL, versión, arquitectura y modelo con el soporte oficial. |
| Bematech | BemaFI32.dll, BemaFI64.dll, BemaFI32.ini | Seleccionar el SDK compatible con 32/64 bits y el modelo exacto. |
| Epson Fiscal | EpsonFiscalInterface.dll | La interfaz y los comandos dependen del modelo/país. |
| Quorion | QProg.dll (pendiente de confirmar) o protocolo del modelo | La página pública de Quorion ofrece QMP Programming Software y manuales; no se ha validado que QProg.dll sea un SDK redistribuible. No asumir que todos los equipos aceptan el mismo protocolo serial. |
| Aclas | AclasSDK.dll | Confirmar versión del SDK y protocolo con el distribuidor. |
| PNP | pnpdll.dll / pnpdll64.dll o protocolo serial PNP 0141 | El fabricante publica pnpdll2025a.zip y PROTOCOLO0141.pdf; documenta además una DLL x64 en pnpdll2022.zip. PF-SUNMI usa USB CDC serial, RS232 opcional y Wi-Fi; no todos los modelos usan el mismo cable/controlador. |
| Hasar | SDK/protocolo específico del distribuidor | No se presupone un nombre de DLL; requiere puente específico y manual del modelo. |

La lista de marcas/modelos es un catálogo de integración solicitado, no una certificación de homologación vigente. Las cuotas de mercado indicadas en la solicitud (70/15–20/10 y más de 95% de cobertura) no se consideran cifras verificadas y no se usan para prometer compatibilidad. Antes de activar facturación fiscal, verificar el modelo exacto, serial, representante y autorización aplicable ante SENIAT y el fabricante.

## Adaptadores

El módulo `electron/fiscal-printer-manager.cjs` proporciona el catálogo de fabricantes, validación/detección de puertos COM, pruebas de conexión y control de emisión. Hay dos rutas de integración distintas:
- **PNP:** ruta nativa por puerto serial COM, implementada en `electron/pnp-serial-transport.cjs` y `electron/pnp-protocol.cjs`. Consulta estado, obtiene el serial fiscal, construye y transmite la secuencia de factura, concilia el subtotal y solo entonces envía el cierre. No necesita un ejecutable puente ni una DLL PNP para esta ruta.
- **HKA, Bematech, Epson, Quorion, Aclas y Hasar:** integración mediante un ejecutable puente específico del fabricante que cumpla el contrato descrito abajo. El repositorio define el contrato y el gestor, pero no incluye binarios de esos fabricantes.

La pantalla de configuración se abre desde Fiscal → Parámetros Fiscales → Configurar impresora fiscal de esta caja. La configuración incluye modelo exacto, puerto y parámetros seriales cuando correspondan, SDK y ejecutable puente para las familias que lo requieren. Los perfiles se guardan por caja en SQLite.

### Contrato del puente externo

El ejecutable configurado como bridgePath debe aceptar por stdin una única línea JSON:

~~~json
{
  "protocol": "sifer-fiscal-bridge/v1",
  "action": "status | test | emitInvoice",
  "requestId": "identificador",
  "config": {
    "provider": "hka",
    "model": "HKA80",
    "port": "COM4",
    "baudRate": 9600,
    "dataBits": 8,
    "parity": "none",
    "stopBits": 1,
    "sdkPaths": {}
  },
  "payload": {}
}
~~~

Debe devolver por stdout una sola línea JSON, con código de salida cero:

~~~json
{
  "protocol": "sifer-fiscal-bridge/v1",
  "ok": true,
  "fiscalDocumentNumber": "número devuelto por la máquina",
  "fiscalSerial": "serial leído de la máquina",
  "deviceConnected": true,
  "fiscalReady": true,
  "canEmitFiscalDocuments": true
}
~~~

Para la acción `status`, el puente debe consultar el dispositivo físico y devolver `deviceConnected: true`, `fiscalReady: true` y `canEmitFiscalDocuments: true` solo cuando las tres condiciones estén verificadas en el equipo. Estos indicadores son obligatorios para habilitar la **emisión fiscal**; no condicionan las operaciones internas del POS. Para `emitInvoice`, el puente debe ser idempotente por `requestId`, validar los límites del equipo y devolver el número real asignado por la máquina. Nunca debe simular una emisión exitosa ni imprimir un ticket comercial como sustituto de un documento fiscal.

Los SDK y protocolos de cada familia tienen APIs distintas. No se debe fabricar un puente genérico que envíe tramas inventadas a todos los modelos. Las familias distintas de PNP requieren puentes específicos construidos con el SDK/manual original. La ruta PNP usa el protocolo serial nativo v5.4; aun así, cada modelo y firmware debe validarse físicamente antes de considerarlo compatible.

## Control de emisión y seguridad

- La prueba COM solo abre y cierra el puerto; no ejecuta comandos fiscales ni modifica memoria fiscal.
- Un timeout durante emisión deja el resultado potencialmente incierto. El POS conserva la venta propuesta, bloquea nuevas emisiones de esa caja y ofrece conciliación manual al administrador: confirmar número/serial si la factura sí existe o marcarla como no emitida solo después de comprobar físicamente la máquina.
- Una factura emitida por máquina fiscal no puede anularse únicamente en el POS. La anulación/nota de crédito en la máquina debe integrarse con un comando específico del fabricante; hasta entonces, el POS bloquea la anulación local de esa factura.
- No se incluyen binarios puente ni SDK propietarios de fabricantes en este repositorio. PNP dispone de una ruta nativa implementada; las demás familias dependen de un puente específico instalado por el administrador. Si falta el puente o no confirma el resultado real, la modalidad Máquina Fiscal falla de forma segura y no registra la venta.
- La emisión fiscal requiere número de documento y serial confirmados por el adaptador.
- No se degrada automáticamente a impresión térmica común si la máquina fiscal falla.
- No se instalan controladores ni se modifican dispositivos de Windows silenciosamente.
- Los DLL/SDK y drivers gratuitos se obtienen desde los portales públicos del fabricante o su canal técnico. No se presume una prohibición de uso por el simple hecho de que la página no incluya una frase expresa de redistribución.
- La descarga/uso individual y la copia del binario dentro del instalador son acciones distintas. El administrador puede descargar el paquete gratuito y seleccionarlo en la configuración. Solo se empaqueta una copia cuando la publicación o el paquete permita esa redistribución; si no está claro, se mantiene la descarga individual sin impedir el uso del paquete. Se respetan las restricciones que el fabricante indique claramente.
- El sistema no descarga ni ejecuta controladores desde URLs configurables.

## Controladores USB-Serial

La capa de configuración contempla los tres controladores USB-Serial mencionados, pero no presupone que todas las impresoras los utilicen. Por ejemplo, PNP PF-SUNMI declara USB CDC serial, RS232 opcional y Wi-Fi, por lo que Windows puede utilizar su controlador CDC estándar en vez de PL2303/FTDI/CP210x. Los controladores contemplados son:
- Prolific PL2303
- FTDI Virtual COM Port (VCP)
- Silicon Labs CP210x

El usuario/instalador autorizado debe instalar el paquete firmado que corresponda al chip y a la versión de Windows. La detección COM de SIFER360 confirma que Windows expone un puerto, pero no identifica de forma concluyente el chip ni demuestra que el controlador sea el correcto.

## Fuentes oficiales y soporte

- The Factory HKA Venezuela — fabricante, impresoras fiscales y soporte/integración: https://thefactoryhka.com/ve/
- Catálogo oficial de impresoras fiscales The Factory HKA: https://thefactoryhka.com/ve/productos/impresoras
- Wiki The Factory HKA: https://wiki.thefactoryhka.com.ve/doku.php (la documentación pública consultada corresponde a Imprenta Digital REST API; no se debe confundir con el SDK local de impresora fiscal).
- Manual HKA de impresora SRP-350 (referencia de conexión USB Prolific y puerto serial; confirmar aplicabilidad al modelo/país): https://www.thefactoryhka.com/extranet-pa/downloads/MANUAL%20DE%20USUARIO%20SRP-350.pdf
- Bematech / POS Venezuela: portal público de librerías DLL y descargas. Publica librerías DLL y drivers USB para MP-4000 y MP-4200: https://posvenezuela.com/librerias-dll/ y https://posvenezuela.com/descargas-2/. Para MP-4200 existe una página separada https://posvenezuela.com/descargas-mp4200/ con archivos DLL y manual de instalación. El portal de MP-4000 enumera paquetes de DLL de 10 y 13 dígitos y varias versiones BemaFI/BemaMFD; se debe elegir por modelo, firmware y configuración fiscal. El paquete debe corresponder al modelo/firmware; no todos los modelos Bematech usan el mismo SDK.
- Epson Venezuela — portal de desarrolladores: https://epson.com.ve/developers-products (Epson indica que los materiales técnicos para desarrolladores se solicitan directamente; no se asume que la DLL sea de descarga libre).
- Quorion — descargas y manuales: https://quorionus.com/downloads/ (incluye software QMP y manuales; validar API/SDK fiscal con el distribuidor).
- Aclas: https://www.aclas.com/
- PNP — integración oficial y biblioteca pnpdll.dll: https://desarrollospnp.com/pregunta/ (enlace al paquete pnpdll2025a.zip y protocolo serial 0141).
- PNP — archivos oficiales: https://desarrollospnp.com/archivos/
- PNP — ficha PF-SUNMI: https://desarrollospnp.com/pf-sunmi/
- PNP / PF-SUNMI: https://desarrollospnp.com/archivos/PFSUNMI.pdf
- Prolific PL2303 — soporte y controladores oficiales: https://www.prolific.com.tw/en/portfolio-item/pl2303gt/
- FTDI — VCP Drivers oficiales: https://ftdichip.com/drivers/vcp-drivers/
- Silicon Labs — CP210x VCP Drivers oficiales: https://www.silabs.com/software-and-tools/usb-to-uart-bridge-vcp-drivers

## Pendiente para certificar compatibilidad real

1. **PNP: aceptación física pendiente, no implementación de transporte.** El repositorio ya contiene codec y transporte serial nativo v5.4. La consulta de estado usa el comando 0x38 con parámetro N; valida secuencia, trama y BCC sin emitir reportes ni modificar la memoria fiscal. La emisión implementada consulta el serial fiscal (0x80), abre la factura (0x40), transmite renglones (0x42), representa descuentos como renglones con calificador `m`, consulta subtotal (0x43), concilia base y total contra el POS y solo entonces cierra (0x45). También transmite hasta cuatro líneas de origen mediante 0x41. El transporte espera cada respuesta, valida los comandos y no reintenta automáticamente; ante timeout o respuesta incierta, detiene la secuencia y exige conciliación. La conversión de pagos en divisas e IGTF se valida antes de enviar la factura. Las pruebas automatizadas usan respuestas simuladas: todavía falta ejecutar la aceptación con impresora física, modelo, firmware, tasas y configuración reales. No se debe describir esta ruta como pendiente de transporte ni como emisión certificada.
2. Construir los puentes específicos de fabricante; no basta con que exista el archivo DLL.
3. Probar lectura de estado, papel/tapa, emisión, consulta del último documento, anulaciones/notas de crédito cuando el equipo lo permita y Reporte Z.
4. Ejecutar pruebas físicas por cada modelo, firmware, interfaz (USB/COM/Ethernet) y arquitectura Windows.
5. Integrar y probar anulaciones/notas de crédito y Reporte Z. La conciliación manual de emisiones inciertas ya reconstruye la venta y el inventario en SQLite, pero debe probarse con documentos reales de cada familia.
6. Verificar que la caja asignada utiliza el dispositivo configurado y que el número fiscal de la máquina queda vinculado a la venta SQLite.

Hasta completar estas pruebas, una familia se considera «configurable/preparada para adaptador», no «compatibilidad fiscal certificada».


## Simulador fiscal para desarrollo y pruebas

El módulo `electron/fiscal-printer-simulator.cjs` ofrece escenarios reproducibles sin impresora física: listo, desconectado, sin papel, tapa abierta, memoria fiscal llena, documento abierto, estado desconocido, timeout y NAK. La suite `tests/fiscal-printer-simulator.test.cjs` verifica diagnóstico, errores y reintentos idempotentes.

El simulador es una herramienta de desarrollo/pruebas automatizadas. Sus respuestas incluyen `simulated: true`, serial y número de documento ficticios con prefijo `SIM-`. No abre puertos, no carga DLL, no transmite comandos y no genera comprobantes fiscales. Un resultado positivo del simulador no acredita compatibilidad física ni habilitación fiscal de un fabricante/modelo.

## Instalación inicial: fiscal, térmica genérica o sin impresora

SIFER360-LICORERIA ofrece tres modos de trabajo configurables y persistidos en SQLite:

- `FISCAL_PRINTER`: máquina fiscal homologada. La emisión permanece bloqueada hasta que el SDK, el adaptador y la respuesta del modelo estén validados.
- `INTERNAL_THERMAL`: impresora térmica genérica seleccionada desde el diálogo de impresión de Windows. Los documentos son tickets internos con la leyenda **“TICKET DE VENTA — NO VÁLIDO COMO FACTURA FISCAL”**. No se generan números fiscales, seriales fiscales ni cierres fiscales.
- `NO_PRINTER`: el POS registra ventas normalmente en SQLite, no intenta imprimir ni enviar comandos fiscales. El ticket puede consultarse y copiarse, pero la acción de impresión informa que no hay impresora configurada. En ambas modalidades internas, la configuración tributaria se identifica como `NO_FISCAL_INTERNAL` para que no se confunda con Formas Libres o máquina fiscal.

En instalaciones nuevas, el asistente aparece para el administrador en el primer inicio de su espacio de trabajo. La selección puede modificarse posteriormente desde Parámetros Fiscales. Las bases existentes sin esta preferencia conservan su comportamiento anterior.

### Búsqueda automática COM1–COM10

La configuración fiscal enumera los puertos de Windows y filtra COM1 a COM10. Para PNP, prueba la consulta de estado de solo lectura y solo selecciona un puerto si la trama, secuencia, comando y respuesta son válidos. Para otros fabricantes, la detección automática exige que el adaptador específico esté instalado y que su acción de estado responda correctamente. Sin adaptador, los puertos se muestran como candidatos, nunca como impresoras fiscales confirmadas.

### Controladores USB-Serial gratuitos: fuentes oficiales

Los controladores pueden descargarse sin costo desde sus fabricantes. Que sean gratuitos para descarga no implica permiso automático para redistribuirlos dentro de un instalador comercial. SIFER no debe copiar, modificar ni ejecutar instaladores de terceros hasta comprobar los términos de redistribución, firma digital, arquitectura y compatibilidad del dispositivo:

- Prolific PL2303: https://prolificusa.com/product/pl2303gd-usb-cdc-serial-bridge-controller/ y https://prolificusa.com/product/pl2303ge-usb-full-uart-ic-integrated-system-level-esd-protection/
- FTDI Virtual COM Port (VCP) / D2XX: https://ftdichip.com/drivers/
- Silicon Labs CP210x VCP: https://www.silabs.com/software-and-tools/usb-to-uart-bridge-vcp-drivers

Preferir el controlador firmado que corresponda al identificador VID/PID y a la versión de Windows del cable. No instalar PL2303, FTDI o CP210x si el dispositivo no contiene ese chipset. Algunos dispositivos USB CDC usan controladores incluidos en Windows.

### Política de SDK y DLL fiscales

SIFER facilita el acceso y uso de los SDK/DLL que los fabricantes o sus canales técnicos publican gratuitamente para usuarios e integradores. No se presume una prohibición de uso por ausencia de una frase expresa de redistribución. Se distingue entre (1) descarga y uso individual desde la fuente pública y (2) copiar el binario dentro del instalador de SIFER. El administrador puede descargar el paquete gratuito, seleccionarlo en la configuración y utilizarlo con el adaptador correspondiente. Solo se copia al instalador cuando la publicación o el paquete permita esa redistribución; si no está claro, se conserva el flujo de descarga individual sin impedir su uso. Se respetan las restricciones expresas del fabricante. No se ejecutan instaladores ni se modifican archivos sin confirmación del administrador.

La pantalla fiscal ofrece destinos cerrados para PNP (DLL 32/64 bits y protocolo 0141), Bematech/POS Venezuela (DLL y drivers), Prolific, FTDI, Silicon Labs, The Factory HKA (su sitio declara herramientas gratuitas para integradores), Epson, Quorion y Aclas. No acepta URLs arbitrarias. La descarga se realiza desde la página pública del proveedor y el administrador selecciona luego los archivos originales desde el POS. La aplicación no descarga ni instala controladores silenciosamente.

### Separación de documentos internos y fiscales

Los documentos con `docType: TICKET-INTERNO` o `documentMode: INTERNAL_THERMAL/NO_PRINTER` se conservan en el historial de ventas, inventario, caja y reportes comerciales. Se excluyen del Libro de Ventas Fiscal, de los resúmenes de documentos fiscales y del débito mensual de IVA. No reciben número de control fiscal, serial de máquina ni número fiscal simulado. Los documentos heredados sin modalidad explícita conservan el tratamiento anterior para no alterar registros históricos.

## Separación entre emisión fiscal y operaciones internas

SIFER360 Licorería no incluye módulo contable ni perfil de contador. La conexión de una impresora fiscal no condiciona las ventas internas, inventario, caja ni reportes comerciales.

La validación de impresora se aplica exclusivamente al flujo de emisión de documentos fiscales. Antes de transmitir una factura, el adaptador debe confirmar dispositivo conectado, estado fiscal listo y capacidad real de emitir. La ausencia de impresora no bloquea ventas internas, inventario, caja ni reportes comerciales. Los tickets internos no se convierten en documentos fiscales y no reciben numeración fiscal simulada.

Para PNP, la validación previa a la emisión se realiza mediante el protocolo serial nativo v5.4 y confirmación del serial de máquina. No se exige una DLL puente externa para esta ruta nativa. Para otros fabricantes continúa siendo obligatoria la confirmación explícita del adaptador correspondiente. La compatibilidad física de cada modelo se mantiene pendiente hasta disponer del equipo para su aceptación; 

## Comunicación fiscal PNP nativa v5.4

La ruta PNP directa opera sobre el puerto COM configurado a 9600 baudios, 8 bits, sin paridad y 1 bit de parada por defecto. El intercambio sigue el protocolo oficial:

1. Cada trama se valida por STX, secuencia, comando, ETX y BCC.
2. Los campos vacíos se transmiten como DEL (0x7F), según el ejemplo del apéndice B del protocolo v5.4.
3. Se espera la respuesta de cada comando antes de transmitir el siguiente. El carácter 0x12 extiende el tiempo de espera en 800 ms.
4. Antes de abrir la factura se consulta el serial fiscal de la máquina. Después se abre con 0x40 y se envían los renglones con 0x42.
5. Los descuentos se representan como renglones de anulación con calificador «m», ligados a la misma tasa del artículo.
6. Antes del cierre se consulta SUBTOTAL (0x43), se analizan sus 17 campos y se concilian base y total con los importes del POS. Si existe diferencia, no se envía el cierre.
7. Solo después de una conciliación correcta se envía CERRAR FACTURA (0x45). El número de documento se toma de la respuesta real de la impresora.
8. No existe reintento automático de comandos fiscales. Si se pierde la respuesta después de enviar un comando, el resultado se marca como incierto y exige consultar la impresora/memoria de auditoría antes de volver a facturar.

Las pruebas automatizadas utilizan respuestas simuladas y verifican secuencia, BCC, errores, descuentos, conciliación y ausencia de reenvíos. **No equivalen a una prueba física**: antes de habilitar facturación real en producción debe verificarse con el modelo PNP concreto, su firmware, tasas fiscales configuradas, comunicación COM y un procedimiento de aceptación acordado que no genere facturas de prueba duplicadas.

## Formulario Registrar Compra de Mercancía

El formulario de compras diferencia **Factura fiscal**, **Nota de entrega / no fiscal** y **Otro documento no fiscal**. La factura fiscal exige número de control; los documentos no fiscales no generan IVA acreditable ni retención de IVA y sus renglones quedan con alícuota cero. Se conserva el número real del documento del proveedor, sin generar referencias ficticias.

La tasa USD/BCV se consulta por fecha del documento en el histórico público JSON de BCV Today (https://bcv.today/api/v1/history/YYYY-MM-DD.json). El formulario muestra la tasa y fecha valor, guarda el dato histórico en el snapshot SQLite y utiliza esa tasa para las equivalencias en bolívares, el pago inicial y las constancias de retención. Si no hay conexión, solo acepta una tasa histórica exacta previamente guardada para esa fecha; no sustituye una tasa histórica faltante por la tasa actual. BCV Today declara que replica datos publicados por el BCV; es un servicio público de terceros, no un certificado oficial emitido por el BCV. El responsable fiscal debe verificar la tasa/documento de origen.

La retención de IVA solo se calcula si la empresa tiene confirmada la designación y el proveedor está marcado como sujeto, con la proporción configurada (75% o 100%). La retención ISLR es opcional y parte en cero: el usuario introduce el porcentaje aplicable según el concepto, tipo de proveedor y comprobante; el sistema no inventa una alícuota. Ambas retenciones se separan del importe adeudado al proveedor y se registran como obligaciones de retención. El IVA soportado se conserva separado del costo base y el documento no fiscal no lo acredita.

El precio de venta se propone automáticamente cuando el producto tiene motor de precios en modo automático: usa el costo promedio proyectado después de la recepción y respeta el motor configurado (markup sobre costo, margen sobre venta o brecha BCV/paralelo). El usuario puede desactivar el cálculo automático por renglón y editar el precio manualmente. Las presentaciones y escalas de precio automático se actualizan junto al precio base.

El registro conserva tipo de documento, elegibilidad de crédito fiscal, tasa BCV y fecha valor, importes en USD/Bs., retenciones, y precio de venta propuesto. La tasa y la retención quedan congeladas en la compra para que cambios posteriores de tasa o configuración no alteren operaciones históricas.


## Perfiles multimodelo The Factory HKA

La integración HKA se diseña como una familia extensible, no como una lista cerrada de impresoras. El administrador podrá identificar/configurar el nombre de cualquier modelo, pero la mera selección del fabricante o una respuesta ENQ válida no habilitan emisión.

Cada perfil HKA aprobado se identifica por:
- modelo exacto y alias comerciales;
- versiones de firmware verificadas explícitamente (no se aceptan rangos inferidos);
- transporte y parámetros seriales documentados;
- versión del protocolo y comandos por función;
- mapa de estados/errores para ese modelo y firmware;
- identificadores fiscales de medios de pago y reglas de importes;
- capacidades probadas por separado: factura, nota de crédito, anulación de documento abierto, reportes X/Z, pagos mixtos, moneda extranjera, IGTF y consulta del último documento;
- referencia documental y evidencia de aceptación física con fecha.

La pantalla de configuración de impresoras permite introducir libremente el modelo HKA y la versión de firmware, guardar esos datos por caja en SQLite y ejecutar una consulta serial HKA de solo lectura desde Windows. Esta consulta no exige instalar previamente el SDK ni configurar un puente fiscal; permite comprobar comunicación sin transmitir una factura. El puerto COM, velocidad, bits, paridad y parada se conservan como parte de la configuración local. La versión de firmware se registra para resolver el perfil; no se considera detectada automáticamente si el dispositivo no la informa por el protocolo disponible.\n\nEl registro de perfiles está en `electron/hka-model-profiles.cjs`. Un modelo todavía no catalogado, un firmware no identificado exactamente o un perfil sin aprobación física se clasifica como **solo diagnóstico**. La emisión permanece deshabilitada. No se heredan capacidades de otro modelo de la marca ni se supone que dos equipos que usan MIA-CINT-01 comparten comandos de cierre, mapas de pago o bits de estado.

El esquema permite incorporar nuevos modelos sin cambiar la arquitectura del POS ni la base SQLite. Cada perfil se puede versionar y distribuir con una actualización de la aplicación; la configuración concreta del dispositivo (modelo/firmware detectados, puerto, serial fiscal y perfil asignado) se conserva localmente. La aprobación de un perfil no certifica automáticamente otros modelos o versiones de firmware.


## Procedimiento de aceptación en equipo físico

Este procedimiento separa la verificación de comunicación de la emisión fiscal. Debe ejecutarse con autorización del responsable del establecimiento y conservando evidencia por cada combinación de fabricante, modelo y firmware.

### A. Preparación segura

1. Cerrar SIFER360 y realizar una copia de seguridad de la base SQLite local. No borrar ni reemplazar la base existente.
2. Anotar fabricante, modelo exacto, serial de fábrica, versión de firmware (si el equipo la muestra), tipo de conexión y versión de Windows.
3. Instalar únicamente el controlador firmado que corresponda al VID/PID del adaptador USB-Serial. Comprobar en el Administrador de dispositivos que Windows asignó el puerto COM esperado.
4. Confirmar que no exista otro programa ocupando el puerto. Cerrar el software del fabricante antes de probar SIFER360.
5. En SIFER360, seleccionar la caja correcta, fabricante, modelo, puerto y parámetros seriales publicados para ese modelo. No copiar parámetros de otra impresora por similitud de marca.

### B. Pruebas de comunicación sin emisión

1. Ejecutar **Detectar puertos** y comprobar que el COM esperado aparece. Esto solo demuestra que Windows expone un puerto.
2. Ejecutar **Probar puerto COM**. El resultado positivo confirma que Windows pudo abrir y cerrar el puerto; no confirma protocolo ni estado fiscal.
3. Ejecutar **Consultar estado / Probar conexión** del adaptador específico. Guardar respuesta, código de estado y hora. No enviar factura durante esta etapa.
4. Leer y registrar el serial fiscal y firmware únicamente cuando el protocolo/modelo permitan obtenerlos de forma documentada.
5. Repetir la consulta de estado después de desconectar y reconectar el cable. Una desconexión debe detectarse como tal, sin dejar un estado “listo” antiguo.

### C. Pruebas por familia

- **PNP:** verificar primero consulta de estado 0x38 y lectura de serial 0x80. Comparar los datos con la etiqueta/evidencia del equipo. Revisar que los errores de papel, tapa, memoria y estado desconocido se reflejen correctamente. La emisión real solo se prueba después de acordar el documento de prueba, tasas, pagos y procedimiento de cierre/anulación con el responsable fiscal.
- **The Factory HKA:** ejecutar únicamente diagnóstico serial de lectura. Registrar respuesta, modelo y firmware por separado. El perfil permanece en diagnóstico hasta que el fabricante/distribuidor entregue los comandos y mapas exactos de cierre, medios de pago, estados y respuesta S2, y se complete una aceptación física documentada. No intentar emitir facturas desde el perfil genérico.
- **Bematech:** verificar arquitectura del puente y DLL, ejecutar primero la acción status y test, y confirmar ACK/estado tras cada llamada. La emisión requiere DLL/INI del modelo y firmware exactos, secuencia de cierre probada y confirmación del número fiscal/serial real. No usar DLL de otra arquitectura ni de otro modelo como sustituto.
- **Epson, CGtechs, Quorion, Aclas y Hasar:** no transmitir comandos hasta disponer del manual/SDK oficial del modelo y un puente que implemente el contrato. Validar primero identidad, lectura de estado y respuestas de error. Una entrada en el catálogo no representa compatibilidad certificada.

### D. Prueba de emisión controlada (solo con perfil aprobado)

1. Respaldar SQLite y verificar que el equipo esté en modo de prueba autorizado o que el responsable haya aprobado expresamente el documento fiscal de aceptación.
2. Registrar el identificador de venta POS y un requestId único. Verificar artículos, cantidades, tasas, descuentos, impuestos y medios de pago antes de transmitir.
3. Enviar una sola operación. No pulsar emitir de nuevo si hay timeout o se pierde la respuesta.
4. Comparar el número fiscal, serial de máquina, total y desglose del documento físico con la respuesta del adaptador y la venta SQLite.
5. Si el resultado es incierto, detener nuevos intentos para esa operación y consultar la memoria/último documento de la máquina. Conciliar antes de cualquier reintento; nunca asumir que timeout significa “no emitido”.
6. Verificar que el POS no marque como fiscal una venta que no tenga confirmación física y que una falla fiscal no impida las ventas internas en modalidad sin impresora o ticket interno.
7. Guardar evidencia: foto/escaneo del documento autorizado, salida del diagnóstico, modelo, firmware, serial, configuración serial, versión de SIFER360 y resultado de cada caso.

### E. Criterio para declarar una combinación compatible

Una combinación solo pasa a **aprobada para las capacidades probadas** cuando se han confirmado físicamente identidad, firmware, parámetros, lectura de estado, emisión autorizada, conciliación de importes y recuperación de resultado incierto. Las funciones no probadas (nota de crédito, pagos mixtos, moneda extranjera, IGTF, reportes X/Z, anulación) permanecen deshabilitadas individualmente; esto no deshabilita el POS, la caja ni los demás fabricantes.

El simulador automatizado no sustituye ninguno de estos pasos físicos. Sus comprobantes SIM-* no son documentos fiscales y nunca deben registrarse como ventas fiscales reales.
