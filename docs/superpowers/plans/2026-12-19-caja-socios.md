# Caja de los socios — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Módulo "Caja" en el panel, visible solo para socios: movimientos en pesos o dólares con equivalente en dólares, ventas a asentar y resumen con la posición de cada socio.

**Architecture:** Datos nuevos en Prisma (`CashEntry`, `User.isPartner/partnerShare`, `Order.cashDismissedAt`). Toda la lógica de cálculo vive en `src/lib/cash/core.ts` (pura, probada). Las acciones de servidor verifican `requirePartner()` siempre. Página `/panel/caja` + exportación CSV.

**Tech Stack:** Next.js 15, Prisma 6, zod, vitest. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-19-caja-socios-design.md`

## Global Constraints

- Todo en `tienda/`. Pruebas en `tests/*.test.ts`; los módulos probados no importan `server-only` ni `@/lib/db`.
- RED y GREEN en commits separados, verificados con `/tmp/ci.sh`; build con `/tmp/vstat.sh`.
- Solo socios (`isPartner = true` y usuario activo, de cualquier rol de equipo) ven y usan la caja; verificación en servidor en cada página y acción.
- Equivalente en dólares: USD → igual; ARS → monto / cotización, redondeado a 2 decimales. La cotización queda guardada en el movimiento.
- Categorías de gastos: Publicidad, Mercadería / stock, Envíos, Comisiones y cargos, Servicios y herramientas, Impuestos, Otros.
- Estados de venta cerrada: los de `CLOSED_WON` (pagado, en preparación, enviado, entregado).
- El asistente no tiene acceso a la caja.
- Merge solo con aprobación del dueño.

## Review Focus

1. Un vendedor o administrador que no es socio entra a `/panel/caja` o llama una acción: rechazo en servidor.
2. Asentar dos veces el mismo pedido (doble clic o dos socios): un solo ingreso (`orderId` único).
3. Pedido asentado que después se cancela: aparece "a revisar".
4. Porcentajes de socios que no suman 100: aviso visible.
5. Movimiento en pesos con cotización vacía o 0: rechazo.

### Task 1: Datos y cálculos puros
**Files:** `prisma/schema.prisma`, migración `20261219120000_caja`, `src/lib/cash/core.ts`, `tests/cash-core.test.ts`.
**Produces:** `CASH_TYPES`, `CASH_CATEGORIES`, `toUsd(amount, currency, rate)`, `commissionAmount(total, mode, value)`, `saleState({status, cashDismissedAt}, hasEntry)`, `cashSummary(entries, partners)` → `{ invested, income, result, cashBox, partners: [{id, name, share, put, took, part, position}] }`, `sharesTotal(partners)`.

### Task 2: Socios en usuarios y acceso
**Files:** `src/lib/auth.ts` (selecciona `isPartner`, `partnerShare`; `requirePartner()`), `src/lib/admin/user-actions.ts` (`updateUser` guarda socio y porcentaje), `src/app/admin/usuarios/page.tsx`, `src/components/panel/shell.tsx` (sección "Socios" → "Caja"). Prueba: `canSeeCash(user)` en `core.ts`.

### Task 3: Acciones de la caja
**Files:** `src/lib/cash/actions.ts` (`saveCashEntry`, `deleteCashEntry`, `settleSale`, `dismissSale`, `restoreSale`), `src/lib/cash/rate.ts` (cotización del día). Validaciones con zod; auditoría en cada cambio. Prueba: `parseEntryForm` y `parseSettleForm` puros en `core.ts`.

### Task 4: Pantalla y exportación
**Files:** `src/app/panel/caja/page.tsx`, `src/components/panel/cash-forms.tsx`, `src/app/panel/caja/export/route.ts`, `docs/VENDEDOR.md`.
