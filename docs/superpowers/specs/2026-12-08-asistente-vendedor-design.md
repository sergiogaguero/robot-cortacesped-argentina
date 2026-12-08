# Asistente del vendedor — diseño

Fecha: 2026-12-08 · Estado: a aprobar · Proyecto: `tienda/` · Se apoya en el motor de IA ya publicado
(`docs/superpowers/specs/2026-12-07-copiloto-ia-whatsapp-design.md`, fases 0 y 1).

## Intención

Que el vendedor le pregunte al panel en lenguaje natural y obtenga la respuesta con los datos reales del CRM,
y que pueda pedirle acciones simples sin navegar: "¿qué leads calientes tengo sin contestar?", "¿qué dijo
Martín la semana pasada?", "agendame llamarlo el jueves", "¿cómo cargo un pedido a mano?".

## Objetivos

1. **Preguntar sobre los datos:** pendientes del día, leads, conversaciones de redes, comentarios, pedidos,
   clientes y seguimientos.
2. **Preguntar sobre la app:** cómo se hace cada cosa, respondido desde el manual del vendedor.
3. **Pedir acciones** sobre leads, seguimientos y comentarios, siempre con confirmación explícita.
4. **Redactar borradores** de respuesta a un cliente, que el vendedor envía desde la bandeja.

## No objetivos

- Enviar mensajes a clientes desde el asistente. Redacta; el envío sigue siendo desde la bandeja.
- Borrar leads, clientes o pedidos, ni tocar precios, productos, cupones, usuarios o configuración.
- Crear o modificar pedidos.
- Voz, adjuntos o imágenes.

## Anti-objetivos

- Que el asistente cambie un dato sin que el vendedor lo haya confirmado.
- Que invente un lead, un mensaje o una cifra que no salió del CRM.
- Que un vendedor vea por el asistente algo que no puede ver en el panel.
- Que un texto escrito por un cliente (un mensaje, un comentario) logre darle órdenes al asistente.

## Restricciones

- Mismas del motor de IA: todo configurable, tope mensual, sin dependencias nuevas, clave en variables de
  entorno, merges con aprobación, pruebas en GitHub Actions.
- Vercel Hobby corta las funciones a los 60 segundos como máximo: cada pregunta tiene que resolverse dentro de
  ese tiempo.

## Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
| --- | --- | --- | --- |
| **A. Herramientas tipadas (elegido)** | La IA elige entre consultas y acciones predefinidas, cada una con sus parámetros validados | Solo puede hacer lo que está en la lista; respeta permisos; se prueba cada herramienta | Hay que escribir cada herramienta |
| B. Volcar los datos en la pregunta | Mandarle a la IA todos los leads y mensajes en cada consulta | Simple | Caro y lento; deja de entrar con cientos de leads; sin acciones |
| C. Que la IA escriba consultas a la base | La IA genera SQL | Responde cualquier cosa | Riesgo de leer o tocar lo que no debe; difícil de limitar por usuario |

## Decisiones de construcción (tomadas por Claude)

- **Motor:** uso de herramientas de la API de Anthropic, en un ciclo del lado del servidor con un máximo de
  pasos configurable (por defecto 6). Usa el modelo y el tope ya configurados; el consumo se registra con la
  función `assistant`.
- **Permisos:** cada herramienta corre con el usuario que pregunta. Las de administrador (métricas de ventas)
  no se le ofrecen a un vendedor.
- **Acciones en dos tiempos:** una herramienta de acción no ejecuta nada. Guarda una propuesta pendiente y la
  muestra como tarjeta con "Confirmar" y "Cancelar". Recién al confirmar se ejecuta, con la misma lógica que
  usa el panel, y queda en Auditoría. La IA nunca ejecuta una acción por sí sola.
- **Texto de clientes como dato:** todo lo que devuelven las herramientas va marcado como datos. Como las
  acciones requieren confirmación humana, un mensaje malicioso no puede modificar nada por su cuenta.
- **Conversación:** se guarda por usuario, con botón "Nueva conversación". La IA ve los últimos intercambios
  (cantidad configurable).
- **Enlaces:** cada lead, pedido, cliente o conversación que mencione va con enlace a su ficha.

## Herramientas

**Consulta**

| Herramienta | Qué devuelve |
| --- | --- |
| `pendientes_hoy` | Lo mismo que la lista "Hoy": seguimientos, mensajes sin responder, leads y pedidos sin contactar, comentarios |
| `buscar_leads` | Leads por estado, origen, asignado, texto, sin contactar o rango de fechas |
| `ver_lead` | Ficha de un lead con su actividad y los últimos mensajes de su conversación |
| `buscar_conversaciones` | Conversaciones de redes: sin responder, por persona o por texto |
| `ver_conversacion` | Los mensajes de una conversación |
| `comentarios_pendientes` | Comentarios de redes sin atender |
| `buscar_pedidos` / `ver_pedido` | Pedidos por estado, cliente o fecha, y el detalle de uno |
| `buscar_clientes` | Clientes por nombre, email o teléfono |
| `ayuda_app` | Fragmentos del manual del vendedor para responder cómo se hace algo |
| `ventas_del_mes` (solo administradores) | Pedidos y ventas cerradas del período |

**Acción (con confirmación)**

| Herramienta | Qué propone |
| --- | --- |
| `agendar_seguimiento` | Próximo contacto de un lead o pedido, con fecha y nota |
| `cambiar_estado_lead` | Pasar un lead a contactado, calificado, ganado o perdido |
| `asignar_lead` | Asignar un lead a un vendedor |
| `agregar_nota` | Dejar una nota en un lead |
| `marcar_comentario_atendido` | Dar por atendido un comentario |

## Lo que ve el vendedor

- "Asistente" como primer ítem del menú, y un botón flotante para abrirlo desde cualquier pantalla.
- Un chat: la pregunta arriba, la respuesta con enlaces abajo, y debajo las tarjetas de acciones propuestas.
- Sugerencias para empezar: "¿Qué tengo pendiente hoy?", "Leads sin contactar", "Mensajes sin responder".
- Mientras piensa, un indicador de lo que está consultando ("Buscando leads…").
- Si la IA está apagada, sin crédito o falla: un mensaje claro y el resto del panel igual que siempre.

## Configuración (Admin → Configuración → IA)

Activar el asistente, permitir acciones (sí o no), máximo de pasos por pregunta, cuántos intercambios
anteriores recuerda y cuántos resultados devuelve cada búsqueda.

## Datos

- `AssistantMessage`: usuario, rol (usuario o asistente), texto, fecha.
- `AssistantAction`: usuario, tipo, parámetros, resumen legible, estado (pendiente, confirmada, cancelada,
  fallida), resultado, fechas.

## Cómo se verifica

- Pruebas unitarias de: validación de parámetros de cada herramienta, qué herramientas ve cada rol, armado del
  resumen legible de cada acción, recorte del historial y formato de los resultados como datos.
- Prueba manual en producción con el dueño: diez preguntas reales y cada acción una vez.

## Fases

1. Chat con herramientas de consulta y ayuda de la app.
2. Acciones con confirmación.
3. Botón flotante en todo el panel y sugerencias.

## Queda para quien construye

Textos de las instrucciones a la IA, diseño visual del chat y detalle de las pruebas.
