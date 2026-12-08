# Integración fiscal CGtechs Venezuela

## Identificación y fuentes

CGtechs comercializa la Máquina Fiscal CG Serie Profesional, indica cumplimiento con la Providencia Administrativa SENIAT 0141 y promociona memoria fiscal para 2.000 reportes Z. El distribuidor exclusivo que identifica en su web es Nube Techno.

- Fabricante: https://cgtechs.net/
- Distribuidor / recursos para desarrolladores y simulador: https://www.nubetechno.com.ve/
- El portal del distribuidor anuncia un simulador de impresora CG destinado a integradores de sistemas POS de terceros.

## Recursos oficiales identificados\n\nEl portal de CGtechs presenta la Máquina Fiscal Serie Profesional como equipo que cumple con Providencia SENIAT 0141 y anuncia memoria fiscal para 2.000 reportes Z. El portal de Nube Techno, distribuidor autorizado, ofrece un enlace público a un simulador CG dirigido a desarrolladores de sistemas POS de terceros y un canal de contacto para solicitudes de integración.\n\n- https://cgtechs.net/\n- https://www.nubetechno.com.ve/ (sección «Desarrolladores — Simulador impresora CG»)\n- Integración/distribuidor: venta@nubeve.com, +58 412-6125237\n\n## Estado en SIFER360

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
- Perfil/selector de fabricante: registrado.\n- UI de configuración: CGtechs añadido al selector, catálogo y botones para abrir el portal del fabricante y el portal público del simulador.
- SDK y protocolo de emisión: pendiente de documentación oficial.
- Emisión fiscal real: no habilitada ni afirmada.
- Pruebas físicas: pendientes de equipo CGtechs y simulador oficial.
