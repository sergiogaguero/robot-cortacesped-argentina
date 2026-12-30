# Herramientas del vendedor

## Hoy (Panel → Hoy)

Una sola pantalla con lo que está esperando respuesta, de lo más urgente a lo menos:

- **Seguimientos agendados**: leads y pedidos con "próximo contacto" para hoy o atrasado.
- **Mensajes sin responder** de Instagram y Messenger (con el tiempo que queda del plazo de Meta).
- **Leads y pedidos nuevos sin contactar** (en amarillo los de más de 24 h).
- **Comentarios pendientes**.

Un vendedor ve por defecto lo suyo y lo sin asignar; un admin, todo el equipo (se cambia arriba a la derecha).

**Próximo contacto**: en la ficha de cada lead o pedido → "Próximo contacto" (atajos: mañana, 3 días, 1 semana, 2 semanas) con una nota corta. Queda en el historial.

**Resumen diario por email** (≈ 7:40): a cada admin y vendedor, solo si tiene algo pendiente. Se activa/desactiva en Admin → Configuración → Notificaciones. Necesita `CRON_SECRET` y un proveedor de email (Resend, ver Parte 5 de PRODUCCION-Y-META.md).

## Respuestas rápidas (Admin → Respuestas rápidas)

Textos listos con variables: `{nombre}`, `{vendedor}`, `{tienda}`, `{tienda_url}`, `{web}`, `{whatsapp}`, `{productos}`, `{precio:slug}`, `{link:slug}`. Los precios salen del catálogo con la cotización del día (US$ y su equivalente en pesos).

Se usan desde el selector "⚡ Respuesta rápida" en Mensajes de redes y Comentarios, y desde "💬 WhatsApp con plantilla" en la ficha de lead y pedido. El texto se puede editar antes de enviar.

## Respuesta privada a comentarios

En Panel → Comentarios, "Responder por privado" manda un mensaje directo a quien comentó (ideal para "Precio?"). Meta permite **uno por comentario y dentro de los 7 días**. Si la persona contesta, la conversación aparece en Mensajes de redes y se crea el lead.

## Asistente (Panel → Asistente)

Un chat para preguntarle al panel en lenguaje natural. También se abre con el botón flotante de abajo a la derecha. Se activa en Admin → Configuración → IA (necesita la IA activada).

**Qué se le puede preguntar**

- Pendientes: "¿Qué tengo pendiente hoy?", "¿Qué mensajes están sin responder?"
- Leads, pedidos y clientes: "Leads sin contactar de esta semana", "¿Qué dijo Martín en su último mensaje?", "Pedidos esperando pago"
- Comentarios de redes sin atender
- Cómo usar el panel: "¿Cómo cargo un pedido a mano?", "¿Cómo exporto los clientes?"
- Borradores: "Armame una respuesta para Ana sobre el envío" (lo redacta; se envía desde Mensajes de redes)

**Acciones**: puede proponer responder comentarios de redes (hasta 20 de una vez, cada uno con su texto, en público o por privado; por ejemplo "contestales a los que comentaron hoy pidiendo precio que se lo mandamos por privado"), responder un mensaje directo (dentro de las 24 h de Meta), cargar un lead nuevo, dar de alta un cliente (con los datos que le dictes o escribas), cambiar el estado de un pedido, asignarlo o dejarle una nota, dar de alta o editar un producto (precio, precio anterior, stock, estado, descripción y demás datos; un producto nuevo queda en borrador), cargar un pedido (hasta 5 productos, con los precios del catálogo y sin descuentos; la tarjeta muestra productos, precios, entrega y pago antes de confirmar), agendar un seguimiento, cambiar el estado de un lead, asignarlo, dejar una nota o dar por atendido un comentario. A un administrador también le puede proponer **borrar un lead** (de a uno, con tarjeta en rojo y botón "Sí, borrar"; no se puede deshacer). Cada propuesta aparece como una tarjeta con "Confirmar" y "Cancelar": no se hace nada hasta confirmar, y queda en el historial y en Auditoría igual que si se hubiera hecho a mano. Una propuesta sin confirmar vence a las 24 h.

**Qué no hace**

- Lo que se envía a un cliente aparece entero en la tarjeta antes de confirmar. No borra pedidos ni clientes, no cambia los productos ni los importes de un pedido ya cargado y no toca la configuración. Un vendedor no puede pedirle borrar leads.
- No responde temas ajenos a la tienda, las ventas y el panel.
- No tiene acceso a la configuración, las integraciones, los usuarios ni la auditoría.
- Usa los permisos de quien pregunta: un vendedor no ve por el asistente nada que no pueda ver en el panel (las ventas del mes son solo para administradores).

**Límites** (Admin → Configuración → IA → Asistente del vendedor): preguntas por hora por persona, largo de la pregunta, pasos por pregunta, intercambios que recuerda y resultados por búsqueda. El gasto cuenta para el tope mensual de IA. La conversación es privada de cada persona y se borra con "Nueva conversación".

## Para atender

Panel → Mensajes de redes → **Para atender** junta las charlas que esperan a una persona: primero las de prioridad alta y, dentro de cada prioridad, la que más esperó.

- Cada mensaje nuevo entra solo y **sale cuando alguien contesta**, desde el panel, la app o Business Suite. El saludo automático de Meta no cuenta como respuesta. Se apaga en Admin → Configuración → Notificaciones.
- **Lo tomo yo** muestra al equipo quién la tiene. Si dos personas la toman a la vez, queda para la primera. **Soltar** la deja libre.
- **Pedir atención** marca una charla a mano, con prioridad y motivo, y avisa a los demás. Esas salen con **Resuelto**.

**Con la respuesta automática activada** (Admin → IA de respuestas), la IA contesta sola hasta el precio:

- **IA atendiendo** junta las charlas que sigue la IA. **Solo precio**, las que se despidieron o no contestaron en 24 h después del precio. Si alguien vuelve a escribir, la charla se retoma sola.
- El aviso al celular llega cuando la charla necesita a una persona: quiere comprar, verlo, pregunta algo después del precio, manda un audio, o la IA no pudo contestar.
- Si escribís en una charla, la IA no contesta más ahí. **Devolver a la IA** la retoma desde el próximo mensaje, y **Que no conteste la IA** la frena. Enviar la propuesta de la IA no la frena.
- Los mensajes que mandó la IA dicen "IA" abajo.

**Plazo para responder desde el panel:** 24 h desde el último mensaje de la persona. Si llegó por un anuncio, hasta 7 días desde ese primer mensaje; es un máximo de Meta, que igual puede rechazar el envío. En ese caso, respondé desde Business Suite.

## App y avisos en el celular

1. Entrá al panel desde Chrome en el celular y tocá **Instalar app** (en Hoy o en Mi perfil). En iPhone: Compartir → Agregar a inicio.
2. Abrí la app, entrá en **Mi perfil → Avisos en este dispositivo** y tocá **Activar avisos acá**. Con **Probar aviso** verificás que llegue.

Cada mensaje nuevo de Instagram o Messenger manda un aviso que abre esa charla. Si la persona escribe varias veces seguidas y nadie contestó, no se repite por 10 minutos. De 9 a 21 suena; fuera de ese horario llega en silencio. Se cambia en Admin → Configuración → Notificaciones.

Tocá **Lo tomo yo** en el aviso para avisarle al resto que la atendés vos (en iPhone, desde la charla). Si nadie toma una charla en 15 minutos, sale un segundo aviso, también por email. Es uno solo por charla, y de noche no insiste: lo que se juntó sale en un único aviso a las 9.

Si cambiás de celular o lo prestás, quitá el dispositivo desde Mi perfil: cerrar la sesión no apaga los avisos. Un administrador puede quitar los de cualquier persona.

La sesión del panel no vence mientras se use. Se corta en todos los dispositivos al cambiar la contraseña o el rol, y al desactivar el usuario: es lo que hay que hacer si se pierde un celular.

## Modo claro u oscuro

Cada persona elige cómo ve el panel: con el botón "☾ Oscuro / ☀ Claro" abajo del menú, o en Mi perfil → Apariencia. Por defecto es claro. La preferencia se guarda en la cuenta (vale en cualquier dispositivo) y no cambia la tienda pública.

**Dictado por voz**: en Chrome, Safari y Samsung Internet aparece el botón del micrófono (🎤) debajo de la caja de texto. Lo que decís queda escrito en la caja para revisarlo y corregirlo antes de enviar; no se envía solo. La conversión de voz a texto la hace el navegador (no tiene costo ni usa el tope de IA); en Chrome el audio pasa por el servicio de dictado de Google. En Firefox el botón no aparece.

**Panel desplegable**: el botón flotante "Asistente" lo abre como un panel al costado (pantalla completa en el celular), sin salir de la pantalla en la que estás. Se cierra con "Cerrar ✕", tocando afuera o con Escape. "Pantalla completa" lleva a Panel → Asistente. **"🗑 Limpiar chat"** borra la conversación (no reinicia el límite de preguntas por hora).

## Caja de los socios (Panel → Socios → Caja)

Solo la ven los usuarios marcados como **socios** (un administrador los marca en Administración → Usuarios → Editar, con su porcentaje de participación; entre todos tienen que sumar 100 %). El asistente no tiene acceso a la caja.

- **Movimientos:** gasto (con categoría y quién lo pagó), ingreso, aporte o retiro de un socio. Cada uno se carga en pesos o dólares; si es en pesos, se guarda la cotización del día (se propone la de la tienda y se puede corregir) y se pasa a dólares.
- **Ventas a asentar:** los pedidos pagados / en preparación / enviados / entregados que todavía no pasaron a la caja. Para cada uno elegís si entra la venta completa o una comisión (en % o monto fijo) y quién cobró. "No corresponde" lo saca de la lista (se puede volver a traer). Si un pedido asentado después se cancela, aparece un aviso para revisar el ingreso.
- **Resumen (en dólares):** invertido, ingresos, resultado, saldo de la caja del negocio y, por socio, cuánto puso, cuánto se llevó, su parte del resultado y su posición.
- **Descargar planilla:** todos los movimientos en CSV.
