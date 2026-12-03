# Leads de Meta (Facebook / Instagram) en el CRM

Hay tres formas de traer al CRM los leads de los formularios de anuncios (Lead Ads) de Meta Business.
Todas son opcionales y se pueden combinar; los duplicados se descartan solos (por el ID del lead de Meta).

| Forma | Requiere | Cuándo |
|---|---|---|
| **1. Importar CSV** | Nada | Ya mismo, sin configurar nada |
| **2. Sincronizar ahora** | Token de Meta + ID de la página | Botón en Panel → Leads, trae los últimos 30 días |
| **3. Webhook en tiempo real** | Token + App de Meta con webhook | Cada lead entra al CRM a los segundos, con aviso por email |

Cada lead queda con origen *Meta Lead Ads*, campaña, anuncio y formulario. Si el email o teléfono coincide con un
cliente existente, se vincula solo. Desde el lead se puede contactar (WhatsApp/teléfono/email), cambiar el estado
(Nuevo → Contactado → Calificado → Ganado/Perdido) y convertirlo en cliente. Las métricas de **Admin** muestran
leads por origen y conversión.

## 1. Importar CSV

1. Meta Business Suite → *Todas las herramientas → Centro de clientes potenciales* (o Ads Manager → el formulario → *Descargar*).
2. Descargá el CSV.
3. Panel → **Leads → Importar CSV** → subí el archivo. Acepta el formato de Meta (CSV o TSV, también UTF-16).

## 2 y 3. Conexión con la API de Meta

Se reutiliza el **usuario del sistema** que ya publica en Instagram (ver `docs/redes.md` del sitio principal),
agregándole permisos de leads.

### Paso a paso

1. **Permisos del token** — business.facebook.com → Configuración del negocio → Usuarios del sistema → el usuario →
   *Generar token* para la app, con: `leads_retrieval`, `pages_show_list`, `pages_read_engagement`,
   `pages_manage_metadata`, `pages_manage_ads`, `ads_management` (y los de Instagram que ya tenía).
   Asigná al usuario del sistema la **página** de Facebook con permiso de *Leads*.
2. **ID de la página** — Página de Facebook → Información → *ID de la página*.
3. **Variables en Vercel** (Settings → Environment Variables), y redeploy:
   - `META_ACCESS_TOKEN` = el token del paso 1
   - `META_APP_SECRET` = developers.facebook.com → tu app → Configuración → Básica → *Clave secreta*
   - `META_VERIFY_TOKEN` = un texto cualquiera que inventes (ej. `rc-leads-2026`)
4. **En la tienda** — Admin → Configuración → Integraciones → *Leads de Meta*: activar, pegar el ID de la página y,
   si querés, elegir el vendedor al que se asignan automáticamente. Con esto ya funciona *Sincronizar ahora* (forma 2).
5. **Webhook (tiempo real)** — developers.facebook.com → tu app → *Webhooks* → objeto **Page** → *Suscribirse*:
   - URL de devolución: `https://tienda.robotscortacesped.com.ar/api/integrations/meta/webhook`
     (la URL exacta figura en Admin → Configuración → Integraciones)
   - Token de verificación: el mismo `META_VERIFY_TOKEN`
   - Suscribir el campo **leadgen**.
6. **Suscribir la página a la app** (una vez):

   ```bash
   curl -X POST "https://graph.facebook.com/v23.0/<PAGE_ID>/subscribed_apps?subscribed_fields=leadgen&access_token=<TOKEN_DE_LA_PAGINA>"
   ```

   El token de la página se obtiene con `GET /<PAGE_ID>?fields=access_token` usando el token del usuario del sistema.
7. **Probar** — https://developers.facebook.com/tools/lead-ads-testing → elegí la página y el formulario →
   *Crear lead*. En segundos aparece en Panel → Leads y llega el aviso por email.

> La app de Meta tiene que estar en modo **Activo** (Live) para recibir webhooks de leads reales.

## Píxel de Meta y Conversions API (opcional)

Admin → Configuración → Integraciones → *Píxel de Meta*: pegar el ID del píxel (dataset). La tienda dispara
`PageView`, `ViewContent`, `AddToCart`, `InitiateCheckout` desde el navegador. Si además se activa
*Conversions API* y se define `META_CAPI_TOKEN` (Events Manager → el píxel → Configuración → *Generar token de acceso*),
cada solicitud de compra se manda también desde el servidor como `Purchase`, deduplicada con el evento del navegador.
Así los anuncios pueden optimizar por solicitudes de compra reales.
