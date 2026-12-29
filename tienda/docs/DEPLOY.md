# Despliegue de la tienda

Recomendación: **Vercel (app) + Neon (PostgreSQL)**, con la app en un subdominio (`tienda.robotscortacesped.com.ar`) y el DNS en Cloudflare.

| Opción | Costo inicial | Para qué |
|---|---|---|
| **Vercel + Neon** (recomendada) | US$ 0 (planes gratuitos) | Producción sin servidores que mantener. Backups y SSL automáticos. Escala solo. |
| Docker Compose en un VPS | ~US$ 5-6/mes | Si preferís todo en un servidor propio (Hetzner, DigitalOcean, etc.). |
| Docker local | US$ 0 | Desarrollo y pruebas. |

> **Cuentas**: creá los tokens en las cuentas de Vercel y Neon donde va a vivir la tienda, **no** en las de Bitju ni Metapool. El script muestra en qué cuenta va a desplegar y pide confirmación antes de crear nada.

---

## A. Vercel + Neon, paso a paso (≈ 15 minutos)

### 1. Crear las cuentas y los tokens

1. **Neon** — entrá a https://console.neon.tech, creá una cuenta (podés entrar con GitHub o Google).
   Andá a *Account settings → API keys → Create new API key*. Copiala.
2. **Vercel** — entrá a https://vercel.com/signup y creá una cuenta (plan Hobby gratis alcanza para arrancar;
   para uso comercial Vercel pide el plan Pro, US$ 20/mes, cuando el sitio ya venda).
   Andá a *Account Settings → Tokens → Create*. Scope: tu cuenta personal (o el equipo de la tienda). Copialo.

### 2. Correr el script de deploy

Desde tu computadora (Node 22+), en la carpeta `tienda/` del repo:

```bash
npm ci
```

```bash
VERCEL_TOKEN=xxxx NEON_API_KEY=yyyy node scripts/deploy-vercel-neon.mjs --domain tienda.robotscortacesped.com.ar
```

(En Windows PowerShell: `$env:VERCEL_TOKEN="xxxx"; $env:NEON_API_KEY="yyyy"; node scripts/deploy-vercel-neon.mjs …`)

El script:

1. muestra las cuentas de Vercel y Neon y pide confirmación;
2. crea la base en Neon (región São Paulo, `aws-sa-east-1`);
3. crea el proyecto en Vercel (región `gru1`, São Paulo, al lado de la base);
4. carga las variables: `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET` (generado), `APP_URL`, usuario admin inicial;
5. despliega. El build aplica las migraciones y carga los productos del sitio actual;
6. imprime la URL y **la contraseña del administrador inicial** (guardala, y cambiala al ingresar).

Sin `--domain`, queda en `https://robots-cortacesped-tienda.vercel.app`.

Para que los mails salgan desde el primer deploy, agregá antes `RESEND_API_KEY=…` (ver paso 5).

### 3. Probar

- `https://…/` → tienda pública. `https://…/ingresar` → panel (admin).
- En **Admin → Usuarios** creá los usuarios de los vendedores.
- En **Admin → Configuración** revisá datos de contacto, emails que reciben avisos, tema y funcionalidades.
- Hacé un pedido de prueba y miralo en **Panel → Pedidos**.

### 4. Dominio con Cloudflare

Cuando el dominio esté en Cloudflare:

1. Cloudflare → DNS → *Add record*: tipo **CNAME**, nombre `tienda`, destino `cname.vercel-dns.com`,
   **proxy desactivado (nube gris)**. Vercel emite el certificado SSL solo.
   (Si querés el proxy naranja de Cloudflare, poné SSL/TLS en modo *Full (strict)*.)
2. En Vercel → Project → Settings → Domains, el dominio tiene que figurar como *Valid*.
3. Actualizá `APP_URL` en Vercel (Settings → Environment Variables) a `https://tienda.robotscortacesped.com.ar` y hacé *Redeploy*.
4. En el sitio principal (Astro), configurá `PUBLIC_STORE_URL=https://tienda.robotscortacesped.com.ar` en Vercel para que aparezcan los botones “Comprar online”.

### 5. Email (avisos de pedidos y leads)

1. Creá una cuenta en https://resend.com (gratis hasta 3000 mails/mes).
2. *Domains → Add domain* → `robotscortacesped.com.ar` → agregá en Cloudflare los registros DNS que indica (SPF/DKIM).
3. *API Keys → Create* → en Vercel agregá `RESEND_API_KEY` y `EMAIL_FROM="Robots Cortacésped <ventas@robotscortacesped.com.ar>"`.
4. Redeploy. En **Admin → Configuración → Notificaciones** usá *Enviar email de prueba*.

Alternativa: `SMTP_URL=smtp://usuario:clave@smtp.gmail.com:587` (con una contraseña de aplicación de Google).

### 6. Deploy continuo desde GitHub (opcional, recomendado)

En Vercel → Project → Settings → Git → *Connect Git Repository* → este repo, **Root Directory = `tienda`**.
Desde ahí, cada push a `master` publica la tienda y cada rama genera una URL de preview.
Configurá *Ignored Build Step* con `git diff --quiet HEAD^ HEAD ./` para que solo se redeploye cuando cambia `tienda/`.

### 7. Backups

Neon guarda historial (point-in-time restore) de 24 h en el plan gratis y hasta 30 días en los pagos.
Para un respaldo propio: `pg_dump "$DIRECT_URL" > backup.sql` (programable con GitHub Actions).

---

## B. VPS con Docker Compose

```bash
git clone <repo> && cd robot-cortacesped-argentina/tienda
```

```bash
cp .env.example .env
```

Editá `.env`: `AUTH_SECRET` (`openssl rand -base64 48`), `APP_URL=https://tienda.robotscortacesped.com.ar`,
`SEED_ADMIN_PASSWORD`, `POSTGRES_PASSWORD` y el email.

```bash
docker compose up -d --build
```

Para HTTPS, poné adelante Caddy (`caddy reverse-proxy --from tienda.robotscortacesped.com.ar --to localhost:3000`)
o el proxy de Cloudflare. Backups: `docker compose exec db pg_dump -U tienda tienda > backup.sql`.

## C. Local

```bash
docker compose up -d --build
```

Abre en http://localhost:3000 (admin: el `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` de `.env`).
Para desarrollo con recarga en vivo, ver el README.

---

## Variables de entorno

| Variable | Obligatoria | Para qué |
|---|---|---|
| `DATABASE_URL` | sí | PostgreSQL (en Neon: la *pooled*) |
| `DIRECT_URL` | sí | PostgreSQL directa (migraciones). En local, igual a `DATABASE_URL` |
| `AUTH_SECRET` | sí | Firma de sesiones (≥ 32 caracteres) |
| `APP_URL` | sí | URL pública, para links en mails y webhooks |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | primer deploy | Admin inicial (solo si la base está vacía) |
| `RESEND_API_KEY` o `SMTP_URL`, `EMAIL_FROM` | no | Emails |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | no | Avisos push del panel. No hace falta cargarlas: la tienda genera sus claves y las guarda en la base. Para usar propias: `npx web-push generate-vapid-keys`; `VAPID_SUBJECT` es un contacto, ej. `mailto:ventas@…`. Si se cambian, cada persona tiene que activar los avisos de nuevo |
| `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | no | Mercado Pago |
| `META_ACCESS_TOKEN`, `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_CAPI_TOKEN` | no | Leads de Meta y Conversions API (ver `META-LEADS.md`) |
