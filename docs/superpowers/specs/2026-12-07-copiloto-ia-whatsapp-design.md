# Copiloto de IA y WhatsApp en el CRM — diseño

Fecha: 2026-12-07 · Estado: a aprobar · Proyecto: `tienda/` (Next.js 15, Prisma, Neon, Vercel)

## Intención

Que un vendedor pueda atender cientos de conversaciones y contactos por día sin que se le escape una venta.
La IA trabaja para el vendedor: le dice a quién contestar primero, le resume cada conversación, le deja la
respuesta redactada y cada mañana le cuenta qué importa hoy. WhatsApp entra al mismo panel que Instagram y
Messenger.

## Objetivos

1. **Priorizar:** cada conversación tiene intención, temperatura y un resumen de una línea; la bandeja y "Hoy"
   se ordenan por eso.
2. **Responder más rápido:** una respuesta sugerida, lista para editar y enviar, con datos reales de la tienda.
3. **Resumen diario con IA:** por vendedor, en "Hoy" y en el email de la mañana.
4. **WhatsApp en el panel:** recibir, responder y crear leads igual que con Instagram.
5. **Respuesta automática opcional:** un interruptor por canal, apagado por defecto.

## No objetivos

- Varias marcas o varios sitios por instalación (es otro proyecto).
- Campañas masivas de WhatsApp.
- Entrenar modelos propios, búsqueda vectorial o colas de trabajo: el volumen no lo justifica.
- Que la IA cierre ventas, tome pagos, cambie precios o modifique pedidos.

## Anti-objetivos (sería un fracaso aunque funcione)

- Que salga al cliente un precio, un stock o una promesa que la tienda no dio.
- Que el vendedor confíe menos en el panel porque la IA ordena o resume mal.
- Que el costo de IA crezca sin tope ni aviso.
- Que el panel deje de funcionar si la IA o WhatsApp fallan.

## Restricciones

- Sin gastos ni cuentas nuevas sin autorización del dueño. Las claves las carga él en Vercel.
- Merge a `master` solo con su aprobación. No hay build local: se verifica en la vista previa de Vercel.
- Vercel Hobby prohíbe uso comercial y limita a un cron diario: Vercel Pro es requisito de la fase 3 en adelante.
- Meta: WhatsApp solo deja responder libre dentro de las 24 h; después, plantillas aprobadas. Los asistentes de
  IA de un negocio están permitidos; tienen que presentarse como asistente y ofrecer una persona.
- Los mensajes de clientes se envían a la API de Anthropic para generar resúmenes y respuestas. Hay que decirlo
  en la política de privacidad de la tienda.

## Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
| --- | --- | --- | --- |
| **A. Capas sobre lo que hay (elegido)** | Sumar IA y WhatsApp al inbox, los leads y "Hoy" que ya existen | Reutiliza webhook, inbox, leads y respuestas rápidas; un solo panel; costo mínimo | Hay que construir y mantener la integración |
| B. Herramienta externa (respond.io, Chatwoot, ManyChat) | Contratar un inbox con IA y conectarlo al CRM | Rápido de prender | Abono mensual por usuario, datos afuera, dos paneles, y no es "IA propia" |
| C. Plataforma de agentes (colas, base vectorial, orquestador) | Infraestructura de IA aparte | Escala a volúmenes enormes | Sobra para 20 a 60 conversaciones por día; más costo y más cosas que se rompen |

Elegido A: el dueño delegó el cómo, y es el único que cumple "un solo panel, IA propia, costo bajo".

## Decisiones de construcción

Tomadas por Claude (el dueño delegó el cómo):

- **IA:** API de Anthropic llamada con `fetch` desde el servidor, sin dependencias nuevas. Modelo por defecto
  Claude Haiku 5.5 (`claude-haiku-5-5`), configurable a Sonnet 5.5. Clave en `ANTHROPIC_API_KEY`.
- **Conocimiento de la tienda:** un texto armado en el momento con catálogo activo (modelos, precios, stock),
  envíos, medios de pago, datos de la tienda, respuestas rápidas activas y un campo libre "Instrucciones para la
  IA" en Configuración. Va con caché de prompt. Sin base vectorial.
- **Cuándo corre la IA:**
  - *Clasificación y resumen:* al entrar cada mensaje, después de responderle a Meta (`after()`), con un mínimo
    de 60 segundos entre corridas por conversación.
  - *Respuesta sugerida:* cuando el vendedor abre la conversación o toca "Sugerir"; se guarda hasta que llegue
    un mensaje nuevo.
  - *Resumen diario:* en la tarea de la mañana.
- **Salida estructurada:** la IA devuelve JSON validado con zod. Si no valida o falla, no se guarda nada y el
  panel sigue como hoy.
- **WhatsApp:** Cloud API de Meta directa. `WHATSAPP` es un valor más de `SocialPlatform`; se reutilizan
  `SocialConversation` y `SocialMessage`, el mismo webhook y la misma bandeja. El teléfono del contacto se guarda
  en el lead.
- **Tope de gasto:** contador mensual de tokens y costo estimado; al llegar al tope configurado (por defecto
  US$ 15) la IA se apaga sola hasta el mes siguiente y avisa al administrador.

Decididas por el dueño:

- La IA arranca como copiloto; la respuesta automática es un interruptor por canal, apagado.
- Volumen de referencia: 10 conversaciones nuevas de Instagram y 15 a 30 de WhatsApp por día.

## Diseño

### Datos (una migración por fase)

- `SocialConversation`: `aiIntent` (COMPRA, CONSULTA, POSTVENTA, RECLAMO, OTRO), `aiTemperature` (CALIENTE,
  TIBIO, FRIO), `aiSummary`, `aiNextStep`, `aiNeedsHuman`, `aiDraft`, `aiDraftForMessageId`, `aiUpdatedAt`,
  `autoReplyPaused`.
- `SocialMessage`: `aiGenerated` (enviado por la IA sin intervención).
- `AiUsage`: mes, función, modelo, tokens de entrada y salida, costo estimado.
- `DailyBrief`: usuario, fecha, texto, datos de origen.
- `SocialPlatform`: suma `WHATSAPP`. `LeadSource`: suma `WHATSAPP`.

### Configuración (Admin → Configuración → IA)

Activar IA, modelo, tono, instrucciones libres, tope mensual, resumen diario sí/no, y respuesta automática por
canal (Instagram, Messenger, WhatsApp) con horario. Botón "Probar" que muestra una respuesta de ejemplo.

### Lo que ve el vendedor

- **Bandeja de mensajes:** cada conversación muestra temperatura, intención y el resumen de una línea. Filtros:
  "Calientes", "Necesitan una persona", "Sin responder". Orden por prioridad.
- **Conversación abierta:** arriba, resumen y próximo paso sugerido. En la caja de respuesta, el borrador de la
  IA ya escrito, con "Usar", "Otra versión" y edición libre. Nada se envía sin que el vendedor toque enviar.
- **Datos detectados:** si el cliente escribió teléfono, email, localidad o tamaño del jardín, se ofrece
  guardarlo en el lead con un clic.
- **"Hoy":** arriba, el resumen del día en 5 a 8 líneas: a quién contestar primero y por qué, seguimientos que
  vencen, leads calientes sin tocar, y qué cambió desde ayer. Mismo texto en el email de la mañana.

### Respuesta automática (apagada por defecto)

Solo contesta si la intención es CONSULTA, la respuesta sale del conocimiento de la tienda y la IA no marcó
"necesita una persona". Se presenta como asistente virtual, ofrece hablar con una persona, no contesta más de 3
veces seguidas por conversación y se pausa en esa conversación cuando un vendedor escribe. Cada mensaje
automático queda marcado en el panel.

### Fallas

IA caída, tope alcanzado o clave ausente: la bandeja funciona como hoy, sin etiquetas ni borradores. WhatsApp
caído: el mensaje queda como no enviado con el error de Meta. Todo error queda en Auditoría.

## Fases

| Fase | Qué entrega | Depende de |
| --- | --- | --- |
| 0. Base | Merge de los PR #19 y #20; clave de Anthropic cargada | Dueño: aprobar merges, crear la clave y cargar crédito |
| 1. Motor de IA | Cliente de la API, conocimiento de la tienda, configuración, contador y tope de gasto, botón "Probar" | Fase 0 |
| 2. Copiloto | Clasificación, resumen, borrador de respuesta, datos detectados, bandeja ordenada | Fase 1 |
| 3. Resumen diario | Resumen con IA en "Hoy" y en el email | Fase 2; Vercel Pro |
| 4. WhatsApp | Recibir, responder, plantillas fuera de las 24 h, leads | Dueño: Vercel Pro, número y alta en Meta |
| 5. Respuesta automática | Interruptor por canal con las reglas de arriba | Fases 2 y 4; dos semanas de copiloto en uso |

Las fases 1 a 3 no dependen de Meta ni de pagos nuevos salvo la clave de Anthropic. La 4 puede avanzar en
paralelo desde que el dueño inicia el alta del número.

## Cómo se verifica

- Pruebas unitarias (vitest) para el armado del conocimiento, la validación de la salida de la IA, las reglas de
  respuesta automática, el contador de gasto y el parseo del webhook de WhatsApp.
- Antes de prender el copiloto: correr la IA sobre 30 conversaciones reales ya cerradas y revisar con el dueño
  que resúmenes y borradores sean correctos.
- Cada fase en su PR, con build de Vercel en verde y prueba en la vista previa.

## Queda para quien construye

Textos exactos de los prompts, diseño visual de las etiquetas y del bloque de resumen, nombres de las plantillas
de WhatsApp y el detalle de las pruebas.

## Respuestas del dueño (2026-12-07)

- Diseño aprobado. **Todo tiene que ser configurable** desde Admin → Configuración: nada de valores fijos en el
  código para modelo, tono, tope, intervalos, límites, funciones activas ni reglas de respuesta automática.
- Número de WhatsApp: `5492494028837`.
- Tope mensual de IA: configurable, con valor inicial de US$ 15.
- Vercel Pro autorizado **solo para el proyecto de Robots**. No tocar nada de Bitju ni de Metapool.

## Sigue abierto

1. Los proyectos de Robots viven hoy en el equipo de Vercel `sergiometapoolapps-projects`, y el plan Pro se
   contrata por equipo, no por proyecto. Hay que definir si se contrata en ese equipo o se crea uno propio de
   Robots y se mudan los proyectos.
2. Neon pago: sin autorización todavía.
3. Si el número de WhatsApp se sigue usando también desde la app del celular (coexistencia).

## Planes

El diseño se implementa en tres planes, cada uno entrega software que funciona solo:

1. `docs/superpowers/plans/2026-12-07-copiloto-ia.md`: fases 1 a 3 (motor de IA, copiloto, resumen diario).
2. WhatsApp (fase 4): se escribe cuando esté resuelto el punto 3 y el alta en Meta esté iniciada.
3. Respuesta automática (fase 5): se escribe después de dos semanas de copiloto en uso.
