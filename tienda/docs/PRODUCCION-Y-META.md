# Paso a paso: tienda en producción + leads de Meta Business

Guía para hacer **desde el navegador** (sin terminal): publicar la tienda en Vercel + Neon y conectar los
formularios de Meta (Facebook / Instagram Lead Ads) al CRM. Pensada para que la siga una persona o una
sesión de Claude en Chrome con las cuentas ya iniciadas.

Código: repo `sergiogaguero/robot-cortacesped-argentina`, carpeta `tienda/`, rama `claude/happy-ritchie-9qw90w`.
Más detalle técnico: `tienda/docs/DEPLOY.md` y `tienda/docs/META-LEADS.md`.

## Reglas

1. **No usar las cuentas ni los equipos de Bitju ni de Metapool** en Vercel, Neon, Meta ni ningún otro servicio.
   Antes de crear algo, mirar el selector de cuenta / equipo / negocio. Si la única opción es Bitju o Metapool,
   frenar y preguntar.
2. **Secretos** (tokens, claves, connection strings, contraseñas): se copian de una pantalla y se pegan
   directamente en el campo de destino. Nunca se escriben en el chat ni en un archivo.
3. **Pedir confirmación** antes de: mergear a `master` (publica también el sitio principal), cambiar algo en
   Meta que ya esté en uso para Instagram, o pagar un plan.
4. Al terminar, informar: URLs, qué quedó hecho, qué quedó pendiente y por qué. Sin incluir ningún secreto.

---

## Parte 1 — Código a `master`

1. En GitHub, abrir un Pull Request de `claude/happy-ritchie-9qw90w` hacia `master`.
   Título: "Tienda online + CRM (carpeta tienda/)".
2. **Pedir confirmación** y mergearlo. El merge vuelve a publicar el sitio Astro (proyecto de Vercel
   existente). El sitio queda igual: el botón "Comprar online" solo aparece cuando se define `PUBLIC_STORE_URL`.
3. Verificar que el deploy del sitio principal en Vercel termine bien (estado *Ready*).

## Parte 2 — Base de datos en Neon

1. https://console.neon.tech → con la cuenta correcta → **New project**.
   - Nombre: `robots-cortacesped-tienda`
   - Postgres: 17
   - Región: **AWS South America East 1 (São Paulo)**
2. En **Connect** / *Connection details*, con la base `neondb`:
   - Con **Connection pooling ON**: copiar → será `DATABASE_URL`.
   - Con **Connection pooling OFF**: copiar → será `DIRECT_URL`.
   - Las dos tienen que terminar en `?sslmode=require` (agregarlo si falta).

No hace falta crear tablas: el deploy las crea solo.

## Parte 3 — Tienda en Vercel

1. https://vercel.com → con la cuenta o equipo correcto → **Add New… → Project** → importar
   `sergiogaguero/robot-cortacesped-argentina` (si pide permisos de GitHub, darlos solo para ese repo).
2. Configurar antes de desplegar:
   - **Project Name:** `robots-cortacesped-tienda`
   - **Root Directory:** `tienda` ← importante
   - **Framework:** Next.js (Build Command y región ya vienen de `tienda/vercel.json`; no cambiarlos)
3. **Environment Variables** (Production y Preview):

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | la string *pooled* de Neon |
   | `DIRECT_URL` | la string directa de Neon |
   | `AUTH_SECRET` | texto aleatorio de 48+ caracteres (ver nota) |
   | `APP_URL` | `https://robots-cortacesped-tienda.vercel.app` (la URL que asigne Vercel, sin `/` final) |
   | `SEED_ADMIN_EMAIL` | email del administrador (preguntar cuál) |
   | `SEED_ADMIN_PASSWORD` | **que la escriba el dueño**; no inventarla ni mostrarla |
   | `EMAIL_FROM` | `Robots Cortacésped <ventas@robotscortacesped.com.ar>` |

   Nota `AUTH_SECRET`: se puede generar en la consola del navegador (F12) con
   `crypto.randomUUID() + crypto.randomUUID()` y pegar el resultado directo en Vercel.
   **No usar** `SEED_DEMO` en producción.
4. **Deploy**. El build aplica las migraciones y carga los 4 robots. Tarda unos 2-3 minutos.
5. Verificar:
   - `https://<url>/api/health` → `{"ok":true,"db":"up",…}`
   - `https://<url>/` → tienda con los 4 robots.
   - `https://<url>/ingresar` → entrar con el admin → **Mi perfil** (abajo a la izquierda) funciona.
6. Si `APP_URL` no coincide con la URL real que dio Vercel, corregirla (Settings → Environment Variables)
   y hacer **Redeploy**.
7. **Plan**: Vercel Hobby es para uso no comercial. Avisar al dueño que para vender conviene el plan Pro.

### Configuración inicial de la tienda (Admin → Configuración)

- **General:** revisar nombre, email, teléfono, WhatsApp y cargar los **emails que reciben los avisos**.
- **Usuarios:** crear un usuario Vendedor por persona del equipo (pedir nombres y emails).
- **Funcionalidades:** dejar todo como está (apagado) salvo que el dueño diga otra cosa.
- Hacer **un pedido de prueba** desde la tienda, verlo en Panel → Pedidos y pasarlo a *Cancelado*.

## Parte 4 — Leads de Meta Business

Reutilizar la **app de Meta y el usuario del sistema que ya publican en Instagram** (ver `docs/redes.md`).
Si no se encuentran, preguntar antes de crear otros.

### 4.1 Identificar

En https://business.facebook.com (negocio correcto, **no** Bitju ni Metapool):
- **ID de la página** de Facebook vinculada al Instagram de Robots Cortacésped
  (Configuración del negocio → Cuentas → Páginas, o la sección *Información* de la página).
- La **app** (Configuración del negocio → Cuentas → Apps) y el **usuario del sistema**
  (Usuarios → Usuarios del sistema).

### 4.2 Permisos de leads

1. Configuración del negocio → Usuarios del sistema → el usuario → **Asignar activos** → la página →
   activar el permiso de **leads / clientes potenciales** (además de los que ya tenga).
2. Configuración del negocio → Integraciones → **Acceso a clientes potenciales (Leads Access)** → la página:
   si hay restricciones, permitir al usuario del sistema y a la app.
3. Usuarios del sistema → el usuario → **Generar token nuevo** para la app, con:
   `leads_retrieval`, `pages_show_list`, `pages_read_engagement`, `pages_manage_metadata`,
   `pages_manage_ads`, `ads_management`, `business_management` y los de Instagram que ya usaba
   (`instagram_basic`, `instagram_content_publish`, `pages_manage_posts`).
   Generar uno nuevo **no invalida** el que usa GitHub Actions para publicar.
   Pegar el token en Vercel como `META_ACCESS_TOKEN`.

### 4.3 App de Meta

En https://developers.facebook.com → la app:
1. Configuración de la app → Básica → **Clave secreta** → en Vercel como `META_APP_SECRET`.
2. En Vercel crear `META_VERIFY_TOKEN` con un texto aleatorio (generarlo con `crypto.randomUUID()` en la
   consola del navegador). Anotar ese mismo valor para el paso 4, pegándolo directo en Meta.
3. Vercel → Deployments → **Redeploy** (para que tome las tres variables nuevas).
4. Productos → **Webhooks** (agregarlo si no está) → objeto **Page** → *Suscribirse a este objeto*:
   - URL de devolución: `https://<url-de-la-tienda>/api/integrations/meta/webhook`
   - Token de verificación: el mismo `META_VERIFY_TOKEN`
   - *Verificar y guardar* → en la lista de campos, **Suscribirse** a `leadgen`.
5. La app tiene que estar en modo **Activo (Live)** para recibir leads reales.

### 4.4 Suscribir la página a la app

En https://developers.facebook.com/tools/explorer:
1. Elegir la app → *Obtener token* → **token de acceso a la página** de Robots Cortacésped
   (con `pages_manage_metadata`).
2. Método **POST**, ruta `<PAGE_ID>/subscribed_apps`, parámetro `subscribed_fields` = `leadgen` → *Enviar*.
3. Tiene que responder `{"success": true}`.

### 4.5 Activar en la tienda

Admin → Configuración → **Integraciones** → *Leads de Meta*:
- Activar.
- Pegar el **ID de la página**.
- (Opcional) elegir el vendedor al que se asignan automáticamente.
- Guardar. Los chips de `META_ACCESS_TOKEN`, `META_APP_SECRET` y `META_VERIFY_TOKEN` tienen que figurar como configurados.

### 4.6 Probar

1. https://developers.facebook.com/tools/lead-ads-testing → página → formulario → **Crear lead**.
2. En segundos aparece en Panel → **Leads** con origen *Meta Lead Ads*. Si hay email configurado, llega el aviso.
3. Leads anteriores: Panel → Leads → Importar → **Sincronizar leads de Meta ahora** (trae los últimos 30 días).
   Alternativa: descargar el CSV desde Meta Business Suite → Centro de clientes potenciales e importarlo ahí mismo.
4. Si el lead de prueba no aparece: Admin → **Auditoría**, buscar errores `meta_lead_error`. Las causas
   habituales son que falta el permiso de leads, que la página no está suscripta (4.4) o que la app no está en Live.

### 4.7 (Opcional) Píxel + Conversions API

1. Events Manager → el píxel (dataset) del negocio → copiar el **ID** → Admin → Configuración → Integraciones
   → *Píxel de Meta*: activar y pegar el ID.
2. Events Manager → el píxel → Configuración → **Conversions API → Generar token de acceso** → en Vercel como
   `META_CAPI_TOKEN` → Redeploy → en la tienda activar *Conversions API*.
3. Probar con *Probar eventos* en Events Manager: hacer un pedido de prueba y ver `Purchase` (navegador + servidor).

## Parte 5 — Después (cuando el dominio esté en Cloudflare)

1. Vercel → proyecto de la tienda → Settings → Domains → agregar `tienda.robotscortacesped.com.ar`.
2. Cloudflare → DNS → CNAME `tienda` → `cname.vercel-dns.com`, **proxy desactivado (nube gris)**.
3. Cambiar `APP_URL` a `https://tienda.robotscortacesped.com.ar` → Redeploy.
4. **Actualizar la URL del webhook en Meta** (paso 4.3.4) al dominio nuevo.
5. En el proyecto de Vercel del **sitio principal**: variable `PUBLIC_STORE_URL=https://tienda.robotscortacesped.com.ar`
   → Redeploy. Aparece "Comprar online" en las fichas.
6. Emails: crear cuenta en https://resend.com → agregar el dominio → cargar en Cloudflare los registros DNS que
   indica → API key en Vercel como `RESEND_API_KEY` → Redeploy → Admin → Configuración → Notificaciones →
   *Enviar email de prueba*.

## Informe final esperado

- URL de la tienda y del panel.
- Qué partes quedaron hechas (1 a 5) y cuáles no, con el motivo.
- Resultado del lead de prueba y del pedido de prueba.
- Recordatorios para el dueño: cambiar la contraseña del admin si la tuvo que compartir, decidir el plan de
  Vercel y revisar las funcionalidades argentinas que quiera encender.
