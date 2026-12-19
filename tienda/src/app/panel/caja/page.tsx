import Link from "next/link";
import type { OrderStatus } from "@prisma/client";
import { Alert, Badge, Card, CardBody, CardHeader, EmptyState, LinkButton, PageHeader, StatCard, cn } from "@/components/ui";
import { EntryActions, EntryForm, RestoreSaleButton, SettleForm, type EntryValues } from "@/components/panel/cash-forms";
import { requirePartner } from "@/lib/auth";
import { CASH_TYPE_LABEL, cashSummary, saleState, sharesTotal } from "@/lib/cash/core";
import { db } from "@/lib/db";
import { getExchangeRate } from "@/lib/exchange";
import { CLOSED_WON, formatDate, orderCode } from "@/lib/format";
import { formatMoney } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Caja · Panel" };
export const dynamic = "force-dynamic";

const usd = (n: number) => formatMoney(n, "USD");
const TYPE_TONE = { GASTO: "danger", INGRESO: "success", APORTE: "info", RETIRO: "warning" } as const;
/** Fecha guardada como día (sin hora) → dd/mm/aaaa, sin correrla por zona horaria. */
const day = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");
const todayAR = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

export default async function CajaPage() {
  await requirePartner();
  const [partnersRaw, entries, orders, rate] = await Promise.all([
    // Socios actuales y también quien dejó de serlo pero tiene movimientos (para que el resumen cierre).
    db.user.findMany({
      where: { OR: [{ isPartner: true }, { cashEntries: { some: {} } }] },
      orderBy: { name: "asc" },
      select: { id: true, name: true, partnerShare: true, isPartner: true, active: true },
    }),
    db.cashEntry.findMany({
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      select: { id: true, date: true, type: true, concept: true, category: true, amount: true, currency: true, rate: true, usd: true, note: true, partnerId: true, orderId: true, partner: { select: { name: true } } },
    }),
    // Ventas cerradas sin asentar, descartadas, o asentadas cuyo pedido después se canceló.
    db.order.findMany({
      where: { OR: [{ status: { in: CLOSED_WON as OrderStatus[] } }, { cashEntry: { isNot: null } }] },
      orderBy: { createdAt: "desc" },
      take: 300,
      select: { id: true, number: true, name: true, status: true, total: true, currency: true, createdAt: true, cashDismissedAt: true, cashEntry: { select: { id: true } } },
    }),
    getSettings().then(getExchangeRate),
  ]);
  const everyone = partnersRaw.map((p) => ({ id: p.id, name: p.name, share: p.isPartner ? Number(p.partnerShare) : 0 }));
  // En los formularios solo se elige entre socios activos.
  const partners = partnersRaw.filter((p) => p.isPartner && p.active).map((p) => ({ id: p.id, name: p.name, share: Number(p.partnerShare) }));
  const summary = cashSummary(
    entries.map((e) => ({ type: e.type, usd: Number(e.usd), partnerId: e.partnerId })),
    everyone,
  );
  const shares = sharesTotal(partnersRaw.filter((p) => p.isPartner).map((p) => ({ share: Number(p.partnerShare) })));
  const withState = orders.map((o) => ({ ...o, state: saleState(o, !!o.cashEntry) }));
  const pending = withState.filter((o) => o.state === "PENDIENTE");
  const review = withState.filter((o) => o.state === "REVISAR");
  const dismissed = withState.filter((o) => o.state === "DESCARTADA");
  const today = todayAR();
  const blank: EntryValues = { date: today, type: "GASTO", concept: "", category: "", amount: "", currency: "ARS", rate: "", partnerId: "", note: "" };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Caja de los socios"
        description="Gastos, ingresos, aportes y retiros. Todo se resume en dólares con la cotización guardada en cada movimiento."
        actions={
          <LinkButton href="/panel/caja/export" variant="secondary" size="sm">
            Descargar planilla
          </LinkButton>
        }
      />

      {partners.length > 0 && shares !== 100 && (
        <Alert tone="warning">
          Las participaciones de los socios suman {shares} % (deberían sumar 100 %). Un administrador las ajusta en Administración → Usuarios.
        </Alert>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Invertido (gastos)" value={usd(summary.invested)} />
        <StatCard label="Ingresos" value={usd(summary.income)} />
        <StatCard label="Resultado" value={usd(summary.result)} hint={summary.result >= 0 ? "Ganancia" : "Pérdida"} />
        <StatCard label="Saldo en la caja del negocio" value={usd(summary.cashBox)} />
      </div>

      <Card>
        <CardHeader title="Por socio" description="Puso = gastos que pagó + aportes. Se llevó = ingresos que cobró + retiros. Posición = lo que le corresponde recuperar (positivo) o devolver (negativo)." />
        <CardBody className="overflow-x-auto">
          {everyone.length === 0 ? (
            <p className="text-sm text-muted">Todavía no hay socios marcados. Un administrador los marca en Administración → Usuarios.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  <th className="py-1 pr-3 font-medium">Socio</th>
                  <th className="py-1 pr-3 font-medium">%</th>
                  <th className="py-1 pr-3 text-right font-medium">Puso</th>
                  <th className="py-1 pr-3 text-right font-medium">Se llevó</th>
                  <th className="py-1 pr-3 text-right font-medium">Su parte del resultado</th>
                  <th className="py-1 text-right font-medium">Posición</th>
                </tr>
              </thead>
              <tbody>
                {summary.partners.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="py-2 pr-3 font-medium text-fg">{p.name}</td>
                    <td className="py-2 pr-3">{p.share} %</td>
                    <td className="py-2 pr-3 text-right">{usd(p.put)}</td>
                    <td className="py-2 pr-3 text-right">{usd(p.took)}</td>
                    <td className="py-2 pr-3 text-right">{usd(p.part)}</td>
                    <td className={cn("py-2 text-right font-semibold", p.position >= 0 ? "text-success" : "text-danger")}>{usd(p.position)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      <Card id="ventas">
        <CardHeader
          title={
            <span className="flex items-center gap-2">
              Ventas a asentar <Badge tone={pending.length ? "warning" : "success"}>{pending.length}</Badge>
            </span>
          }
          description="Pedidos cerrados que todavía no pasaron a la caja. Confirmá cuánto entra de verdad: la venta completa o solo una comisión."
        />
        <CardBody className="space-y-4">
          {review.map((o) => (
            <Alert key={o.id} tone="danger">
              <Link href={`/panel/pedidos/${o.id}`} className="font-medium underline">
                Pedido {orderCode(o.number)} — {o.name}
              </Link>{" "}
              estaba asentado y ahora está {o.status === "CANCELLED" ? "cancelado" : "fuera de las ventas cerradas"}. Revisá el ingreso en Movimientos (editalo o borralo).
            </Alert>
          ))}
          {pending.length === 0 ? (
            <p className="text-sm text-muted">No hay ventas pendientes de asentar.</p>
          ) : (
            <ul className="divide-y divide-border">
              {pending.map((o) => (
                <li key={o.id} className="py-3">
                  <p className="mb-2 text-sm">
                    <Link href={`/panel/pedidos/${o.id}`} className="font-medium text-fg hover:text-primary">
                      {orderCode(o.number)} — {o.name}
                    </Link>{" "}
                    <span className="text-muted">
                      · {formatDate(o.createdAt)} · {o.currency} {Number(o.total).toLocaleString("es-AR")}
                    </span>
                  </p>
                  <SettleForm orderId={o.id} total={Number(o.total)} currency={o.currency} partners={partners} today={today} />
                </li>
              ))}
            </ul>
          )}
          {dismissed.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted">Marcadas como “No corresponde” ({dismissed.length})</summary>
              <ul className="mt-2 divide-y divide-border">
                {dismissed.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      {orderCode(o.number)} — {o.name}
                    </span>
                    <RestoreSaleButton orderId={o.id} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Cargar movimiento" description="Un gasto (y quién lo pagó), un ingreso que no viene de un pedido, o un aporte / retiro de un socio." />
        <CardBody>
          <EntryForm partners={partners} values={blank} defaultRate={rate.rate} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Movimientos" description={`${entries.length} en total`} />
        {entries.length === 0 ? (
          <CardBody>
            <EmptyState title="Sin movimientos todavía" description="Cargá el primer gasto o asentá una venta." />
          </CardBody>
        ) : (
          <ul className="divide-y divide-border">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-fg">
                    <Badge tone={TYPE_TONE[e.type]}>{CASH_TYPE_LABEL[e.type]}</Badge> {e.concept}
                  </p>
                  <p className="text-muted">
                    {day(e.date)}
                    {e.category ? ` · ${e.category}` : ""} · {e.partner?.name ?? "Caja del negocio"}
                    {e.note ? ` · ${e.note}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-fg">{usd(Number(e.usd))}</p>
                  {e.currency === "ARS" && (
                    <p className="text-xs text-muted">
                      {formatMoney(Number(e.amount), "ARS")} a {Number(e.rate)}
                    </p>
                  )}
                </div>
                <EntryActions
                  partners={partners}
                  defaultRate={rate.rate}
                  values={{
                    id: e.id,
                    date: e.date.toISOString().slice(0, 10),
                    type: e.type,
                    concept: e.concept,
                    category: e.category ?? "",
                    amount: String(Number(e.amount)),
                    currency: e.currency,
                    rate: e.rate == null ? "" : String(Number(e.rate)),
                    partnerId: e.partnerId ?? "",
                    note: e.note ?? "",
                    fromSale: !!e.orderId,
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
