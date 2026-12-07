# Sumar otra marca (otra empresa que vende con la misma plataforma)

Cada marca usa **su propia instalación**: su dominio, su base de datos y sus usuarios. Así los clientes, leads y
pedidos de cada empresa quedan separados de verdad, y cada una puede llevarse sus datos cuando quiera.

## Pasos

1. **Instalación nueva.** Seguir [DEPLOY.md](DEPLOY.md) con un proyecto y una base nuevos (no reutilizar los de otra marca).
2. **Marca.** Admin → Configuración → *General* (nombre, razón social, CUIT, contacto) y *Marca y tema* (logo, colores, textos).
3. **Leyenda de venta y garantía.** Admin → Configuración → General → *Leyenda de venta y garantía*, por ejemplo:
   "Vendido, facturado y garantizado por Empresa S.A., importador oficial TerraMow". Se muestra en el pie de la tienda,
   en la ficha del producto, en el pedido y en el email al comprador.
4. **Catálogo compartido.** Admin → Configuración → Integraciones → *Catálogo compartido*: cargar la dirección de la
   tienda de origen (ej. `https://tienda.robotscortacesped.com.ar`), tocar **Sincronizar ahora** y dejar activada la
   actualización diaria. Trae modelos, textos, especificaciones, precios, versiones y stock. No toca las fotos ya
   cargadas, el estado de cada producto ni los productos propios. Las dos tiendas tienen que usar la misma moneda.
5. **Redes y Meta.** Conectar la página de Facebook y el Instagram de la marca: [REDES.md](REDES.md) y [META-LEADS.md](META-LEADS.md).
6. **Usuarios.** Admin → Usuarios: un usuario por vendedor, con "Pedirle que la cambie al ingresar".

## Llevarse los datos

Un administrador puede descargar todo en planillas: **Pedidos → Exportar**, **Clientes → Exportar** y **Leads → Exportar**.
