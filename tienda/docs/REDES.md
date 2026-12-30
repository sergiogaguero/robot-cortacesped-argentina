# Redes en el CRM: mensajes, comentarios y métricas

Qué agrega:

| Sección | Qué muestra |
| --- | --- |
| **Panel → Mensajes de redes** | Instagram Direct y Messenger: historial, responder (dentro del plazo de Meta: 24 h, o hasta 7 días si la persona llegó por un anuncio), abrir en Business Suite. La primera consulta de cada persona crea un lead (origen Instagram o Facebook). |
| **Panel → Comentarios** | Comentarios de las publicaciones de Instagram y Facebook: responder en público, marcar atendido / pendiente. Las respuestas hechas desde la app de Instagram también los marcan como atendidos. |
| **Admin → Métricas de redes** | Seguidores, alcance, visualizaciones, interacciones, visitas al perfil y clics al sitio por día; tabla de publicaciones (alcance, reproducciones, likes, comentarios, guardados, compartidos, % de interacción); conversaciones y leads que vinieron de redes. |

Todo entra por el mismo webhook de los leads (`/api/integrations/meta/webhook`) y usa la misma app de Meta y el mismo usuario del sistema que ya publican en Instagram.

## Configuración en Meta (una vez)

En **developers.facebook.com → la app**:

1. **Permisos** (Casos de uso → personalizar): `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`, `instagram_manage_insights`, `pages_messaging`, `pages_read_user_content`, `pages_manage_engagement`, `read_insights` (además de los que ya tiene).
2. **Webhooks**:
   - Objeto **Instagram**: misma URL y token de verificación que Page → suscribir `messages` y `comments`.
   - Objeto **Page** (ya configurado por los leads): sumar `messages` y `feed`.

En **business.facebook.com → Configuración del negocio**:

3. **Usuarios del sistema → publicador → Generar token nuevo** (que no venza) con todos los permisos de arriba + los que ya tenía (leads e Instagram) → reemplazar `META_ACCESS_TOKEN` en Vercel. Generar uno nuevo no invalida el que usa GitHub Actions.
4. **Suscribir la página** a los campos nuevos (Graph API, con token de página):
   `POST /{PAGE_ID}/subscribed_apps?subscribed_fields=leadgen,messages,feed`

En la **app de Instagram** (cuenta de la tienda):

5. Configuración → Privacidad → Mensajes → **Herramientas conectadas → Permitir acceso a los mensajes**.

## En la tienda

6. Vercel → Settings → Environment Variables: `CRON_SECRET` = texto aleatorio (activa la actualización diaria de métricas, 7:15 aprox.). Redeploy. El **segundo aviso** de "Para atender" lo dispara GitHub cada 5 minutos (`.github/workflows/tienda-atencion.yml`): cargá el mismo valor en GitHub → Settings → Secrets and variables → Actions, con el nombre `CRON_SECRET`. GitHub puede demorarse unos minutos.
7. Admin → Configuración → Integraciones → **Redes**: activar (usa el ID de página de Meta Lead Ads), elegir si se crean leads y a quién se asignan.
8. Admin → Métricas de redes → **Actualizar ahora** (la primera vez trae 28 días).

## Límites de Meta

- **Comentarios de Instagram**: Meta solo manda su webhook a apps con **acceso avanzado** (revisión de la app). Mientras tanto la tienda los busca por API al abrir Panel → Comentarios (cada 10 min como máximo), con el botón "Buscar comentarios nuevos" y en la sincronización diaria. Los mensajes directos sí llegan al instante.

- Solo se puede **responder un mensaje dentro de las 24 h** desde el último mensaje de la persona. Pasado ese plazo, responder desde la app de Instagram o Business Suite.
- **Enviar por Messenger**: con **acceso estándar** los mensajes llegan, pero Meta rechaza las respuestas a personas sin rol en la app ("Cannot message users who are not admins, developers or testers…"). Hace falta **acceso avanzado** a `pages_messaging` (revisión de la app + verificación del negocio). Mientras tanto el CRM muestra **Copiar y abrir Business Suite**: copia la respuesta y abre la bandeja para pegarla. Cuando Meta lo apruebe, prender Admin → Configuración → Integraciones → **Enviar las respuestas de Messenger desde el CRM**. La respuesta automática en Messenger necesita lo mismo.
- **Nombres en Messenger**: Meta los da recién con acceso avanzado, o según el caso. Cada 5 minutos la tienda pide el nombre y el enlace de hasta 10 charlas que no los tienen; con el enlace, **Copiar y abrir Business Suite** abre esa charla. Si Meta lo rechaza, el motivo queda en Admin → Auditoría (`social_names_error`) y se vuelve a probar a las 6 horas; una charla sin datos se reintenta a las 24.
- Las métricas de Facebook cambian seguido: si Meta deja de dar alguna, la sincronización sigue con las demás y el detalle queda en Admin → Auditoría (`social_sync`).
- Las historias de Instagram no se listan como publicaciones (la API solo las devuelve por 24 h).

## Respuesta automática de la IA

Admin → IA de respuestas → **Respuesta automática**. Viene **desactivada**: la IA propone y una persona envía. Activada, contesta sola hasta el precio.

Antes de activarla, apagá el saludo automático en Meta Business Suite: si queda prendido, el cliente recibe dos respuestas. Conviene tener 50 propuestas revisadas o más, 90% enviadas sin cambios, y ningún error de modelo, precio o teléfono.

- Contesta solo en charlas que empezaron después de activarla. En una anterior, hay que tocar **Devolver a la IA**.
- Messenger e Instagram se eligen por separado. De entrada, solo Messenger.
- Se puede limitar por horario, por cantidad de respuestas en cada charla y pidiendo aprobación para algunos textos.
- **Recordatorio:** uno solo por charla, si no contesta después del precio, dentro de las 24 horas y en horario. Lo manda la tarea de cada 5 minutos (`tienda-atencion.yml`).
- **Para frenarla:** Desactivar (vuelve a proponer), Pausar o Apagar. Vale también para lo que esté preparando en ese momento.
- Si escribe una persona, desde el panel, Instagram o Business Suite, la IA no contesta más en esa charla. Lo que sale en los primeros 5 segundos se toma como saludo automático.
- Si se corta la conexión y no se sabe si el mensaje salió, la charla queda para que alguien lo revise.
- Si falla la IA o el envío, la charla queda en "Para atender" con aviso. Con tres fallas seguidas se pausa sola y avisa a los administradores.
