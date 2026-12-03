# Herramientas del vendedor

## Hoy (Panel → Hoy)

Una sola pantalla con lo que está esperando respuesta, de lo más urgente a lo menos:

- **Seguimientos agendados**: leads y pedidos con "próximo contacto" para hoy o atrasado.
- **Mensajes sin responder** de Instagram y Messenger (con el tiempo que queda de las 24 h de Meta).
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
