import Link from "next/link";
import { Alert, Card, CardBody, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui";
import { BarList, ColumnChart, Funnel, Legend, RateMeter, ShareBar } from "@/components/admin/charts";
import { KpiCard, PeriodSelect } from "@/components/admin/kpi";
import { getDashboard } from "@/lib/admin/metrics";
import { resolvePeriod } from "@/lib/admin/period";
import { fmtHours, fmtInt, fmtPct, longDay, shortDay } from "@/lib/admin/fmt";
import { LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL, ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL, formatDate } from "@/lib/format";
import { formatMoney, type Currency } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Métricas" };

const DEVICE_LABEL: Record<string, string> = { mobile: "Celular", desktop: "Computadora", tablet: "Tablet", "": "Sin dato" };
const SOURCE_LABEL: Record<string, string> = { "": "Directo / sin UTM", instagram: "Instagram", facebook: "Facebook", google: "Google" };

export default async function MetricsPage({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const { periodo } = await searchParams;
  const period = resolvePeriod(periodo);
  const settings = await getSettings();
  const base = settings.currency.base as Currency;
  const d = await getDashboard(period, base);
  const { kpis: k, trends: t } = d;
  const money = (n: number) => formatMoney(Math.round(n), base);
  const ars = (n: number) => formatMoney(n, "ARS");
  const showArs = base === "USD";
  const range = `${formatDate(period.start)} al ${formatDate(new Date(period.end.getTime() - 1))}`;
  const vs = period.prevLabel;

  const statusOrder = Object.keys(ORDER_STATUS_LABEL);
  const status = [...d.status].sort((a, b) => statusOrder.indexOf(a.key) - statusOrder.indexOf(b.key));
  const leadsTotal = Object.values(d.leads.byStatus).reduce((s, n) => s + n, 0);

  return (
    <>
      <PageHeader title="Métricas" description={`${period.label}: ${range}. Las variaciones comparan ${vs.replace("vs. ", "con ")}.`} actions={<PeriodSelect current={period.key} />} />

      {k.uncontacted24h > 0 && (
        <Alert tone="warning" className="mb-6">
          Hay <strong>{fmtInt(k.uncontacted24h)}</strong> {k.uncontacted24h === 1 ? "pedido nuevo" : "pedidos nuevos"} sin contactar hace más de 24 h.{" "}
          <Link href="/panel/pedidos?estado=NEW" className="font-semibold underline">
            Ver pedidos
          </Link>
        </Alert>
      )}

      {/* ───────── KPIs ───────── */}
      <section aria-label="Indicadores principales" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard label="Solicitudes de compra" value={fmtInt(k.requests)} trend={t.requests} trendLabel={vs} />
        <KpiCard label="Monto solicitado" value={money(k.amountBase)} sub={showArs ? `≈ ${ars(k.amountArs)}` : undefined} trend={t.amountBase} trendLabel={vs} />
        <KpiCard label="Ventas cerradas" value={fmtInt(k.won)} sub={`${money(k.wonBase)}${showArs ? ` · ${ars(k.wonArs)}` : ""}`} trend={t.won} trendLabel={vs} />
        <KpiCard label="Tasa de cierre" value={fmtPct(k.closeRate)} sub="ventas cerradas / solicitudes" trend={t.closeRate} trendLabel={vs} />
        <KpiCard label="Ticket promedio" value={k.avgTicket == null ? "—" : money(k.avgTicket)} sub="de las ventas cerradas" trend={t.avgTicket} trendLabel={vs} />
        <KpiCard
          label="Tiempo a primer contacto"
          value={fmtHours(k.avgContactHours)}
          sub={`promedio · ${fmtInt(k.contacted)} de ${fmtInt(k.requests)} contactados`}
          trend={t.avgContactHours}
          trendLabel={vs}
          lowerIsBetter
        />
        <KpiCard
          label="Sin contactar > 24 h"
          value={fmtInt(k.uncontacted24h)}
          sub="pedidos nuevos, ahora mismo"
          tone={k.uncontacted24h > 0 ? "warning" : undefined}
        />
        <KpiCard label="Leads nuevos" value={fmtInt(k.leads)} sub={`${fmtInt(k.leadsWon)} ganados`} trend={t.leads} trendLabel={vs} />
        <KpiCard label="Sesiones únicas" value={fmtInt(k.sessions)} trend={t.sessions} trendLabel={vs} />
        <KpiCard label="Conversión visitas → solicitud" value={fmtPct(k.conversionRate, 2)} sub="solicitudes / sesiones" trend={t.conversionRate} trendLabel={vs} />
      </section>

      {/* ───────── Series diarias ───────── */}
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Solicitudes y ventas por día"
            description="Pedidos recibidos cada día; en color pleno, los que hoy están cerrados como venta."
            actions={
              <Legend
                items={[
                  { label: "Solicitudes", tone: "soft" },
                  { label: "Ventas cerradas", tone: "primary" },
                ]}
              />
            }
          />
          <CardBody>
            <ColumnChart
              title="Solicitudes y ventas por día"
              valueLabel="Solicitudes"
              overlayLabel="Ventas cerradas"
              data={d.series.map((p) => ({ label: shortDay(p.day), full: longDay(p.day), value: p.requests, overlay: p.won }))}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Sesiones por día" description="Visitantes únicos de la tienda." />
          <CardBody>
            <ColumnChart
              title="Sesiones por día"
              valueLabel="Sesiones"
              data={d.series.map((p) => ({ label: shortDay(p.day), full: longDay(p.day), value: p.sessions }))}
              height={200}
            />
          </CardBody>
        </Card>
      </div>

      {/* ───────── Embudo y estados ───────── */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Embudo de compra" description="Sesiones que llegaron a cada paso. Debajo, la conversión entre pasos." />
          <CardBody>
            <Funnel title="Embudo de compra" steps={d.funnel} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Pedidos por estado" description="Estado actual de las solicitudes recibidas en el período." />
          <CardBody>
            <BarList
              title="Pedidos por estado"
              valueLabel="Pedidos"
              rows={status.map((s) => ({ label: ORDER_STATUS_LABEL[s.key] ?? s.key, value: s.requests, display: `${fmtInt(s.requests)} · ${fmtPct(k.requests ? s.requests / k.requests : null, 0)}` }))}
            />
          </CardBody>
        </Card>
      </div>

      {/* ───────── Productos ───────── */}
      <Card className="mt-6">
        <CardHeader title="Productos" description="Vistas y carritos (eventos de la tienda), solicitudes y unidades vendidas (pedidos). Conversión = solicitudes / vistas." />
        {d.products.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Producto</Th>
                <Th className="text-right">Vistas</Th>
                <Th className="text-right">Al carrito</Th>
                <Th className="text-right">Solicitudes</Th>
                <Th className="text-right">Vendidos</Th>
                <Th className="text-right">Conversión</Th>
              </tr>
            </thead>
            <tbody>
              {d.products.map((p) => (
                <tr key={p.id}>
                  <Td className="font-medium">{p.name}</Td>
                  <Td className="text-right tabular-nums">{fmtInt(p.views)}</Td>
                  <Td className="text-right tabular-nums">{fmtInt(p.carts)}</Td>
                  <Td className="text-right tabular-nums">{fmtInt(p.requests)}</Td>
                  <Td className="text-right tabular-nums">{fmtInt(p.sold)}</Td>
                  <Td className="text-right tabular-nums">{fmtPct(p.conversion)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <CardBody>
            <p className="text-center text-sm text-muted">Sin actividad de productos en el período.</p>
          </CardBody>
        )}
      </Card>

      {/* ───────── Desgloses de pedidos ───────── */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Por provincia" actions={<Legend items={[{ label: "Solicitudes", tone: "soft" }, { label: "Cerradas", tone: "primary" }]} />} />
          <CardBody>
            <BarList
              title="Solicitudes por provincia"
              valueLabel="Solicitudes"
              overlayLabel="Cerradas"
              rows={d.province.slice(0, 10).map((r) => ({ label: r.key || "Sin dato", value: r.requests, overlay: r.won, display: `${fmtInt(r.requests)} / ${fmtInt(r.won)}` }))}
            />
            {d.province.length > 10 && <p className="mt-3 text-xs text-muted">Se muestran las 10 provincias con más solicitudes.</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Por medio de pago" actions={<Legend items={[{ label: "Solicitudes", tone: "soft" }, { label: "Cerradas", tone: "primary" }]} />} />
          <CardBody>
            <BarList
              title="Solicitudes por medio de pago"
              valueLabel="Solicitudes"
              overlayLabel="Cerradas"
              rows={d.payment.map((r) => ({
                label: PAYMENT_METHOD_LABEL[r.key] ?? (r.key || "Sin dato"),
                value: r.requests,
                overlay: r.won,
                display: `${fmtInt(r.requests)} / ${fmtInt(r.won)}`,
                sub: r.wonAmount ? `Cerrado: ${money(r.wonAmount)}` : undefined,
              }))}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Dispositivo" description="Sesiones según el tipo de dispositivo." />
          <CardBody>
            <ShareBar
              title="Sesiones por dispositivo"
              items={["mobile", "desktop", "tablet", ""]
                .map((key) => ({ label: DEVICE_LABEL[key]!, value: d.devices.find((x) => x.key === key)?.sessions ?? 0 }))
                .filter((x, i) => x.value > 0 || i < 2)}
            />
          </CardBody>
        </Card>
      </div>

      {/* ───────── Origen ───────── */}
      <Card className="mt-6">
        <CardHeader title="Origen del tráfico (utm_source)" description="Sesiones y solicitudes según la fuente de la campaña. Sin UTM = tráfico directo, orgánico o sin etiquetar." />
        {d.source.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Origen</Th>
                <Th className="text-right">Sesiones</Th>
                <Th className="text-right">Solicitudes</Th>
                <Th className="text-right">Cerradas</Th>
                <Th className="text-right">Conversión</Th>
              </tr>
            </thead>
            <tbody>
              {d.source.map((s) => (
                <tr key={s.key}>
                  <Td className="font-medium">{SOURCE_LABEL[s.key] ?? s.key}</Td>
                  <Td className="text-right tabular-nums">{fmtInt(s.sessions)}</Td>
                  <Td className="text-right tabular-nums">{fmtInt(s.requests)}</Td>
                  <Td className="text-right tabular-nums">{fmtInt(s.won)}</Td>
                  <Td className="text-right tabular-nums">{fmtPct(s.conversion, 2)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <CardBody>
            <p className="text-center text-sm text-muted">Sin datos en el período.</p>
          </CardBody>
        )}
      </Card>

      {/* ───────── Leads ───────── */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Leads por origen" actions={<Legend items={[{ label: "Leads", tone: "soft" }, { label: "Ganados", tone: "primary" }]} />} />
          <CardBody>
            <BarList
              title="Leads por origen"
              valueLabel="Leads"
              overlayLabel="Ganados"
              rows={d.leads.bySource.map((s) => ({
                label: LEAD_SOURCE_LABEL[s.key] ?? s.key,
                value: s.total,
                overlay: s.won,
                display: `${fmtInt(s.total)} / ${fmtInt(s.won)}`,
                sub: `Conversión ${fmtPct(s.total ? s.won / s.total : null)}`,
              }))}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Leads por estado" description="Estado actual de los leads ingresados en el período." />
          <CardBody>
            <BarList
              title="Leads por estado"
              valueLabel="Leads"
              rows={Object.keys(LEAD_STATUS_LABEL)
                .filter((s) => d.leads.byStatus[s])
                .map((s) => ({ label: LEAD_STATUS_LABEL[s]!, value: d.leads.byStatus[s]!, display: `${fmtInt(d.leads.byStatus[s]!)} · ${fmtPct(d.leads.byStatus[s]! / leadsTotal, 0)}` }))}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Conversión" description="Qué parte termina en venta." />
          <CardBody className="space-y-5">
            <RateMeter label="Leads ganados" ratio={k.leadConversion} detail={`${fmtInt(k.leadsWon)} de ${fmtInt(k.leads)} leads en estado Ganado`} />
            <RateMeter label="Solicitudes cerradas" ratio={k.closeRate} detail={`${fmtInt(k.won)} de ${fmtInt(k.requests)} solicitudes`} />
            <RateMeter label="Solicitudes contactadas" ratio={k.requests ? k.contacted / k.requests : null} detail={`${fmtInt(k.contacted)} de ${fmtInt(k.requests)} con primer contacto registrado`} />
          </CardBody>
        </Card>
      </div>

      {/* ───────── Equipo ───────── */}
      <Card className="mt-6">
        <CardHeader title="Rendimiento por vendedor" description="Pedidos y leads del período según a quién están asignados. Respuesta = tiempo promedio hasta el primer contacto." />
        <Table>
          <thead>
            <tr>
              <Th>Vendedor</Th>
              <Th className="text-right">Pedidos asignados</Th>
              <Th className="text-right">Contactados</Th>
              <Th className="text-right">Cerrados</Th>
              <Th className="text-right">Monto cerrado</Th>
              <Th className="text-right">Tasa de cierre</Th>
              <Th className="text-right">Respuesta</Th>
              <Th className="text-right">Leads (ganados)</Th>
            </tr>
          </thead>
          <tbody>
            {d.team.map((r) => (
              <tr key={r.id ?? "none"}>
                <Td className={r.id ? "font-medium" : "italic text-muted"}>
                  {r.name}
                  {r.id && !r.active && <span className="ml-2 text-xs text-muted">(inactivo)</span>}
                </Td>
                <Td className="text-right tabular-nums">{fmtInt(r.assigned)}</Td>
                <Td className="text-right tabular-nums">{fmtInt(r.contacted)}</Td>
                <Td className="text-right tabular-nums">{fmtInt(r.won)}</Td>
                <Td className="text-right tabular-nums">{r.wonAmount ? money(r.wonAmount) : "—"}</Td>
                <Td className="text-right tabular-nums">{fmtPct(r.assigned ? r.won / r.assigned : null, 0)}</Td>
                <Td className="text-right tabular-nums">{fmtHours(r.avgResponseHours)}</Td>
                <Td className="text-right tabular-nums">
                  {fmtInt(r.leads)} ({fmtInt(r.leadsWon)})
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <p className="mt-6 text-xs text-muted">
        Ventas cerradas = pedidos en estado Pagado, En preparación, Enviado o Entregado. Los montos en {base === "USD" ? "dólares" : "pesos"} suman los pedidos cargados en esa
        moneda{showArs ? "; el equivalente en pesos usa la cotización guardada en cada pedido" : ""}. Días en hora de Argentina.
      </p>
    </>
  );
}
