# Tienda online + CRM — Robots Cortacésped

Tienda con carrito y **solicitud de compra** (sin cobro online: el equipo contacta al comprador por teléfono, email
o WhatsApp para cerrar el pago), panel de ventas con CRM y panel de administración con métricas y configuración.
Mercado Pago, cuotas, facturación A/B y el resto de las funciones típicas del e-commerce argentino están
implementadas pero **apagadas de entrada**: se activan desde Admin → Configuración.

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind 4 · Prisma 6 · PostgreSQL.

## Perfiles

| Perfil | Entra por | Puede |
|---|---|---|
| Público | `/` | Ver catálogo y fichas, carrito, enviar solicitud de compra, ver el estado del pedido, contacto. Opcional: cuenta de cliente con historial |
| Vendedor | `/ingresar` → `/panel` | Productos (precios, descripciones, fotos, variantes, stock), pedidos, clientes, leads (incluidos los de Meta), contacto por teléfono/email/WhatsApp, notas e historial |
| Administrador | `/ingresar` → `/admin` | Todo lo del vendedor + métricas, configuración completa (marca, tema, moneda, pagos, funciones argentinas, integraciones, notificaciones), envíos, cupones, categorías, usuarios y auditoría |

## Probar en tu computadora

Un comando, con datos y usuarios de prueba (contraseña `Demo1234`): ver **[docs/PRUEBA-LOCAL.md](docs/PRUEBA-LOCAL.md)**.

```bash
docker compose -f docker-compose.demo.yml up --build
```

## Desarrollo local

Requisitos: Node 22+ y Docker.

```bash
cp .env.example .env
```

```bash
docker compose up -d db
```

```bash
npm install && npx prisma migrate deploy && npm run db:seed -- --demo
```

```bash
npm run dev
```

- Tienda: http://localhost:3000 — Panel: http://localhost:3000/ingresar
- Usuarios iniciales: los `SEED_*` de `.env` (admin y vendedor).
- `--demo` carga 45 días de pedidos, leads y visitas de ejemplo para ver el CRM y las métricas con datos. **No usarlo en producción.**

Todo en Docker (app + base), como en producción: `docker compose up -d --build`.

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Build y servidor de producción |
| `npm test` | Tests unitarios (precios, cupones, envíos, leads de Meta) |
| `npm run lint` | Chequeo de tipos |
| `npm run db:migrate -- --name x` | Crear una migración tras cambiar `prisma/schema.prisma` |
| `npm run db:seed` | Sembrar / actualizar productos base |
| `npm run db:studio` | Explorar la base en el navegador |

## Despliegue

Ver **[docs/DEPLOY.md](docs/DEPLOY.md)**: Vercel + Neon con un comando (`scripts/deploy-vercel-neon.mjs`), VPS con Docker, dominio con Cloudflare y emails.

## Cambiar el look (temas y branding)

La UI está separada en capas para poder cambiarla sin tocar la lógica:

1. **Tokens** (`src/themes/`): colores, radios, sombras y tipografía como variables CSS. Hay 4 temas
   (*pasto*, *noche*, *tierra*, *minimal*) y se elige en Admin → Configuración → Marca y tema, junto con el color
   principal, el logo y los textos. Crear un tema nuevo = copiar un bloque de variables (ver `src/themes/README.md`).
2. **Componentes base** (`src/components/ui/`): botones, campos, tarjetas, badges, tablas. Son los únicos que definen
   estilos; el resto de las pantallas los usa.
3. **Pantallas**: `src/app/(tienda)` (pública), `src/app/panel` (ventas), `src/app/admin`.

## Integraciones

- **Leads de Meta** (Facebook / Instagram Lead Ads): webhook en tiempo real, sincronización manual o importación de CSV → [docs/META-LEADS.md](docs/META-LEADS.md).
- **Píxel de Meta + Conversions API**, **Google Analytics 4**: Admin → Configuración → Integraciones.
- **Mercado Pago** Checkout Pro: definir `MP_ACCESS_TOKEN` y activarlo en Funcionalidades. El webhook
  (`/api/payments/mercadopago/webhook`) marca el pedido como pagado.
- **Email**: Resend o SMTP. Sin configurar, todo funciona y los avisos quedan en el panel.
- **Cotización del dólar**: dolarapi.com (oficial o blue) con bluelytics de respaldo y valor manual de último recurso.

## Estructura

```
prisma/              schema, migraciones, seed (+ productos del sitio principal en seed-data/)
src/app/(tienda)/    tienda pública
src/app/panel/       panel de ventas y CRM
src/app/admin/       administración y métricas
src/app/api/         media, eventos de analítica, webhooks (Meta, Mercado Pago), health, cotización
src/lib/             lógica: pedidos, precios, cotización, leads, Meta, Mercado Pago, email, auth, configuración
src/components/ui/   componentes base (capa de estilos)
src/themes/          temas de branding
scripts/             deploy a Vercel + Neon
docs/                despliegue y leads de Meta
```
