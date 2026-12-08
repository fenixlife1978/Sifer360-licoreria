# Integración fiscal CGtechs Venezuela

## Identificación y fuentes

CGtechs comercializa la Máquina Fiscal CG Serie Profesional, indica cumplimiento con la Providencia Administrativa SENIAT 0141 y promociona memoria fiscal para 2.000 reportes Z. El distribuidor exclusivo que identifica en su web es Nube Techno.

- Fabricante: https://cgtechs.net/
- Distribuidor / recursos para desarrolladores y simulador: https://www.nubetechno.com.ve/
- El portal del distribuidor anuncia un simulador de impresora CG destinado a integradores de sistemas POS de terceros.

## Recursos oficiales identificados

El portal de CGtechs presenta la Máquina Fiscal Serie Profesional como equipo que cumple con Providencia SENIAT 0141 y anuncia memoria fiscal para 2.000 reportes Z. El portal de Nube Techno, distribuidor autorizado, ofrece un enlace público a un simulador CG dirigido a desarrolladores de sistemas POS de terceros y un canal de contacto para solicitudes de integración.

- https://cgtechs.net/
- https://www.nubetechno.com.ve/ (sección «Desarrolladores — Simulador impresora CG»)
- Integración/distribuidor: venta@nubeve.com, +58 412-6125237

## Estado en SIFER360

El fabricante CGtechs ya está incorporado en el catálogo automático y en el selector de proveedores fiscal, como **CGtechs / Máquina Fiscal CG**. Se deja el SDK vacío y la emisión sin declarar lista hasta obtener documentación/protocolo y validar el simulador.

## Próxima fase de integración

Solicitar al fabricante/distribuidor su kit oficial para integradores y confirmar:
1. Modelo exacto, firmware y registro/homologación vigente.
2. API, SDK o protocolo de comunicación autorizado y licencia de distribución/uso.
3. Conexión soportada (USB, COM virtual, serial o red), parámetros y mecanismo de identificación/lectura del serial fiscal.
4. Comandos y confirmaciones para factura, nota de crédito, pagos mixtos, impuestos, descuentos, cierres, consulta de estado y último documento.
5. Respuestas de error, conciliación de importes y comportamiento ante timeout o desconexión.
6. Simulador oficial y casos de prueba; luego validación final en máquina fiscal real.

No reutilizar protocolos HKA, PNP u otro fabricante por similitud. No inventar comandos ni inferir el número fiscal por incremento local. Un timeout después de iniciar la operación se considera resultado incierto y exige consulta/reconciliación, nunca reintento automático.

## Estado actual

- Catálogo: incorporado.
- Perfil/selector de fabricante: registrado.
- UI de configuración: CGtechs añadido al selector, catálogo y botones para abrir el portal del fabricante y el portal público del simulador.
- SDK y protocolo de emisión: pendiente de documentación oficial.
- Emisión fiscal real: no habilitada ni afirmada.
- Pruebas físicas: pendientes de equipo CGtechs y simulador oficial.


## Actualización normativa consultada — 8 de diciembre de 2026

La Providencia Administrativa **SNAT/2026/00084**, publicada en la Gaceta Oficial N.º 43.435 del 12/08/2026, derogó expresamente la SNAT/2024/000121, que regulaba la autorización y homologación de proveedores de sistemas informáticos de facturación. La derogatoria entra en vigencia con su publicación y no crea un régimen sustituto. Esto elimina aquel requisito específico de homologación del software; **no elimina** la obligación de emitir documentos fiscales válidos ni las reglas aplicables a máquinas fiscales, imprentas autorizadas y contenido/registro de facturas.

Fuentes de consulta:
- Texto/transcripción de SNAT/2026/00084 y referencia a G.O. 43.435: https://www.idynsoft.com/docs/fiscal/venezuela/snat-2026-00084-derogatoria-proveedores-sistemas
- Gaceta oficial completa N.º 43.435 (vLex): https://vlexvenezuela.com/vid/gaceta-oficial-republica-bolivariana-1132827271
- Compendio de normativa y fechas de transición: https://www.idynsoft.com/docs/fiscal

**Implicación para SIFER360:** no describir el producto como “pendiente de homologación del software” bajo la Providencia 121 derogada. Mantener la integración con máquina fiscal por modelo y firmware, los controles de emisión y auditoría, y validar la normativa vigente que corresponda a cada canal fiscal. La derogatoria no certifica por sí sola el POS ni habilita una máquina fiscal no homologada.

## Próxima acción específica para CGtechs

El portal público anuncia el simulador oficial para desarrolladores, pero la página consultada no expone en texto un SDK, API, protocolo, paquete ni documentación de comandos. Se requiere obtener el simulador y su kit de integración directamente del fabricante/distribuidor, con permiso del usuario antes de descargar o ejecutar componentes externos.

No se habilitará emisión real CGtechs hasta validar el protocolo/SDK del proveedor, lectura de estado y serial, confirmación inequívoca del documento fiscal, reconciliación ante timeout y pruebas contra simulador y equipo físico.


## Nueva normativa general de facturación — Providencia SNAT/2026/00093

La Providencia Administrativa SNAT/2026/00093 fue publicada en la Gaceta Oficial N.º 43.484 del 21 de octubre de 2026 y regula normas generales y medios para emitir facturas y otros documentos fiscales. Las fuentes de consulta señalan que su entrada en vigor está prevista para el **19 de abril de 2027**. La SNAT/2026/000102 sobre medios digitales y la SNAT/2018/0141 sobre imprentas autorizadas y máquinas fiscales aparecen con vigencia hasta el 18 de abril de 2027 en el compendio consultado.

Fuentes:
- Índice normativo actualizado: https://www.idynsoft.com/docs/fiscal
- Gaceta Oficial N.º 43.484, 21/10/2026: https://www.idynsoft.com/docs/fiscal/venezuela/snat-2026-00093-normas-generales-facturacion

**Acción de cumplimiento para SIFER360:** realizar revisión de impacto y adaptar los flujos de facturación antes del 19/04/2027. La derogación de la Providencia 000121 no debe interpretarse como ausencia de normativa general; el sistema debe conservar trazabilidad de documentos, datos fiscales, controles de emisión y mecanismos por tipo de equipo/medio, y revalidarse contra el texto completo de la 000093 y reglas conexas. Esta nota es seguimiento técnico, no dictamen jurídico.
