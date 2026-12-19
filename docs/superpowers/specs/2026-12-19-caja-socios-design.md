# Caja de los socios — diseño

Fecha: 2026-12-19 · Estado: a aprobar · Proyecto: `tienda/`

## Intención

Llevar en el panel una contabilidad sencilla del negocio entre los socios: qué se gastó, quién lo pagó,
qué entró por ventas y cuánto le corresponde a cada uno. Reemplaza las cuentas hechas a mano.

## Objetivos

1. Cargar gastos, ingresos, aportes y retiros, cada uno en su moneda (pesos o dólares).
2. Asentar las ventas de la tienda confirmando el monto real que entró (venta completa o comisión).
3. Ver de un vistazo cuánto se invirtió, cuánto entró, el resultado y la posición de cada socio.

## No objetivos

- Facturación, impuestos, IVA o libros contables formales.
- Conciliación con cuentas bancarias o Mercado Pago.
- Acceso del asistente con IA a la caja (no tiene herramientas para leerla ni cambiarla).

## Anti-objetivos

- Que alguien que no es socio vea montos de la caja.
- Que una venta se cuente dos veces o se asiente sin que un socio confirme el monto.
- Que un cambio de cotización posterior altere movimientos ya cargados.

## Decisiones del dueño

- **Moneda:** cada movimiento se guarda en su moneda y además con su equivalente en dólares, calculado con
  la cotización del día en que se carga. Los totales se muestran en dólares.
- **Socios:** cada usuario tiene una opción "Es socio" y su porcentaje de participación, editables en
  Admin → Usuarios. Solo los usuarios marcados como socios ven el módulo, sea cual sea su rol.
- **Ventas:** lista "Ventas a asentar" con los pedidos cerrados sin ingreso confirmado.

## Enfoques considerados (ventas)

| Enfoque | A favor | En contra |
| --- | --- | --- |
| Crear el ingreso al cambiar el estado del pedido | Inmediato | Un pedido se cierra por varios caminos (panel, asistente, Mercado Pago); si uno no avisa, la venta no aparece |
| **Lista "Ventas a asentar" (elegido)** | No se escapa ningún pedido cerrado y no toca el resto de la app | Hay que entrar a la caja para asentarlas |

## Cómo funciona

**Movimientos.** Cada uno tiene fecha, tipo, concepto, categoría, monto, moneda, cotización usada,
equivalente en dólares, quién (un socio o "la caja del negocio"), pedido asociado si lo hay, nota y quién
lo cargó.

- Tipos: **Gasto** (sale plata para el negocio), **Ingreso** (entra plata), **Aporte** (un socio pone plata
  en la caja) y **Retiro** (un socio se lleva plata).
- "Quién": en un gasto, quién lo pagó; en un ingreso, quién lo cobró; en aportes y retiros, el socio.
- Categorías iniciales de gastos: Publicidad, Mercadería / stock, Envíos, Comisiones y cargos, Servicios y
  herramientas, Impuestos, Otros.
- Cotización: al cargar en pesos se propone la de hoy según la configuración de la tienda (oficial, blue o
  manual) y se puede corregir. Queda guardada en el movimiento.

**Ventas a asentar.** Pedidos en estado pagado, en preparación, enviado o entregado que no tienen ingreso.
Para cada uno, un socio elige:

- **Venta completa:** el monto es el total del pedido.
- **Comisión:** un porcentaje del total o un monto fijo.
- Quién la cobró (un socio o la caja) y la fecha.
- **No corresponde:** lo saca de la lista (pruebas, pedidos de otro), y se puede deshacer.

Un pedido tiene como máximo un ingreso asentado. Si después el pedido se cancela, la caja lo marca para
revisar el ingreso.

**Resumen** (en dólares, filtrable por período):

- Invertido (gastos), ingresos y resultado (ingresos − gastos).
- Saldo de la caja del negocio: lo que entró a la caja menos lo que salió de ella.
- Por socio: lo que puso (gastos que pagó + aportes), lo que se llevó (ingresos que cobró + retiros), su
  parte del resultado según su porcentaje, y su posición = puso − se llevó + su parte. Una posición positiva
  es lo que el negocio le debe; negativa, lo que debe.

**Pantallas.** "Caja" en el menú (solo socios): resumen arriba, "Ventas a asentar", lista de movimientos con
filtros (mes, tipo, categoría, socio), alta y edición de movimientos, y exportación a planilla.

## Seguridad

- Los permisos se verifican en el servidor en cada página y acción, no solo ocultando el menú.
- Marcar a alguien como socio o cambiar porcentajes lo hace un administrador; queda en Auditoría.
- Si los porcentajes de los socios no suman 100 %, la caja lo avisa.
- Alta, edición y borrado de movimientos quedan en Auditoría.

## Cómo se verifica

Pruebas automáticas de: cálculo de equivalentes en dólares, armado de la lista de ventas a asentar
(incluidos pedidos ya asentados, descartados y cancelados), totales y posición de cada socio, monto de una
comisión, y quién puede ver la caja.

## Queda para quien construye

Diseño visual de las pantallas, textos y orden de los filtros.
