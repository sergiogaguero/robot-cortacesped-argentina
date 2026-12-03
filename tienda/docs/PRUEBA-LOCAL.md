# Probar la tienda en tu computadora

Ambiente de prueba con un solo comando: tienda + base de datos + 45 días de pedidos, leads y visitas de ejemplo
+ usuarios de prueba para cada perfil.

## 1. Requisitos (una sola vez)

- **Docker Desktop** — https://www.docker.com/products/docker-desktop/ (Windows, Mac o Linux). Instalalo y abrilo.
- **Git** — https://git-scm.com/downloads (en Mac ya viene).

## 2. Bajar el código

```bash
git clone https://github.com/sergiogaguero/robot-cortacesped-argentina.git
```

```bash
cd robot-cortacesped-argentina
```

```bash
git checkout claude/happy-ritchie-9qw90w
```

```bash
cd tienda
```

(Si ya tenías el repo clonado: `git fetch origin claude/happy-ritchie-9qw90w` y después el `checkout`.)

## 3. Levantar el ambiente

```bash
docker compose -f docker-compose.demo.yml up --build
```

La primera vez tarda unos minutos (descarga e instala todo). Está listo cuando aparece
`✓ Ready` en la terminal. Abrí **http://localhost:3000**.

- Para frenarlo: `Ctrl + C` en la terminal (los datos se conservan).
- Para volver a levantarlo: el mismo comando.
- Para **empezar de cero** (borra los datos de prueba): `docker compose -f docker-compose.demo.yml down -v`

## 4. Usuarios de prueba

Contraseña de todos: **`Demo1234`**

| Perfil | Email | Entra por | Qué ve |
|---|---|---|---|
| Administrador | `admin@demo.com` | http://localhost:3000/ingresar | Métricas, configuración y todo lo del vendedor |
| Vendedor 1 | `vendedor1@demo.com` | http://localhost:3000/ingresar | Panel de ventas (con pedidos y leads asignados) |
| Vendedor 2 | `vendedor2@demo.com` | http://localhost:3000/ingresar | Ídem, para comparar en las métricas por vendedor |
| Cliente | `cliente@demo.com` | http://localhost:3000/cuenta/ingresar | "Mi cuenta" con 2 pedidos |

El público (sin login) es directamente http://localhost:3000.

## 5. Qué probar

**Como comprador** (sin login, o con el cliente):
1. Entrar a un producto, elegir versión (el Neomow X2 tiene tres), agregar al carrito.
2. Completar el checkout. No se cobra nada: queda una solicitud y se ve la página del pedido.

**Como vendedor:**
1. Panel → Inicio: aparece el pedido nuevo en "Para contactar hoy".
2. Abrirlo: cambiar el estado, asignárselo, agregar una nota, usar los botones de WhatsApp / llamar / email.
3. Leads: importar un CSV de Meta (Leads → Importar CSV), convertir un lead en cliente.
4. Productos: cambiar un precio o una descripción, subir una foto, y verlo en la tienda.

**Como admin:**
1. Métricas: cambiar el período (7, 30, 90 días) y ver embudo, ventas, vendedores.
2. Configuración → Marca y tema: probar los temas *Noche*, *Tierra* y *Minimal* y ver la tienda.
3. Configuración → Funcionalidades: encender cuotas, descuento por transferencia, facturación,
   envíos, cupones y botón de arrepentimiento, y repetir una compra para verlos.
   (Cupón de prueba: `BIENVENIDA`, se activa en Admin → Cupones.)
4. Usuarios: crear un vendedor nuevo y entrar con él.

## Notas

- Los emails no se envían en este ambiente (los avisos quedan registrados en el historial de cada pedido).
  Para probarlos, descomentá `RESEND_API_KEY` en `docker-compose.demo.yml` con una key de https://resend.com.
- La cotización del dólar se toma de internet; sin conexión usa el valor manual (Admin → Configuración → Moneda).
- La base de prueba queda expuesta en `localhost:5433` (usuario y clave `tienda`) por si querés mirarla
  con un cliente como DBeaver o TablePlus.
- Si el puerto 3000 está ocupado, cambiá `"3000:3000"` por `"3001:3000"` en `docker-compose.demo.yml`
  y entrá a http://localhost:3001.
- Los datos y usuarios de este ambiente son de ejemplo: **no usar `docker-compose.demo.yml` en producción.**

## Sin Docker (para desarrollo)

Con Node 22+ y un PostgreSQL propio: copiar `.env.example` a `.env`, poner la `DATABASE_URL`, y:

```bash
npm install && npx prisma migrate deploy && npm run db:seed -- --demo && npm run dev
```
