import Link from "next/link";
import { Badge, Card, CardBody, CardHeader, EmptyState, LinkButton, PageHeader, StatCard } from "@/components/ui";
import { ContactButtons } from "@/components/panel/contact-buttons";
import { Timeline } from "@/components/panel/timeline";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { CLOSED_WON, LEAD_SOURCE_LABEL, orderCode, timeAgo } from "@/lib/format";
import { formatMoney, type Currency } from "@/lib/pricing";
import { firstName, monthStartAR } from "@/lib/panel/common";
import { listActivities } from "@/lib/panel/queries";
import { getSettings } from "@/lib/settings";
import type { OrderStatus } from "@prisma/client";

export const metadata = { title: "Inicio · Panel" };
export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;

export default async function PanelHome() {
  const user = await requireStaff();
  const settings = await getSettings();
  const monthStart = monthStartAR();
  const base = settings.currency.base as Currency;
  const closedWhere = {
    status: { in: CLOSED_WON as OrderStatus[] },
    OR: [{ paidAt: { gte: monthStart } }, { paidAt: null, createdAt: { gte: monthStart } }],
  };

  const [uncontacted, ordersMonth, newLeads, closed, myOpen, ordersToContact, leadsToContact, activity] = await Promise.all([
    db.order.count({ where: { status: "NEW", contactedAt: null } }),
    db.order.count({ where: { createdAt: { gte: monthStart } } }),
    db.lead.count({ where: { status: "NEW" } }),
    db.order.groupBy({ by: ["currency"], where: closedWhere, _sum: { total: true, totalARS: true }, _count: { _all: true } }),
    db.order.count({ where: { assignedToId: user.id, status: { in: ["NEW", "CONTACTED", "AWAITING_PAYMENT"] } } }),
    db.order.findMany({
      where: { status: "NEW" },
      orderBy: { createdAt: "asc" },
      take: 20,
      select: { id: true, number: true, name: true, email: true, phone: true, createdAt: true, total: true, currency: true, assignedTo: { select: { name: true } }, items: { select: { name: true, quantity: true }, take: 2 } },
    }),
    db.lead.findMany({
      where: { status: "NEW" },
      orderBy: { createdAt: "asc" },
      take: 20,
      select: { id: true, name: true, email: true, phone: true, source: true, productInterest: true, createdAt: true, assignedTo: { select: { name: true } } },
    }),
    listActivities([{}], 12),
  ]);

  const closedCount = closed.reduce((s, r) => s + r._count._all, 0);
  const closedAmounts = closed.map((r) => formatMoney(Number(r._sum.total ?? 0), r.currency as Currency));
  const closedArs = base === "USD" ? closed.reduce((s, r) => s + Number(r._sum.totalARS ?? 0), 0) : 0;
  const store = settings.store.name;

  return (
    <>
      <PageHeader
        title={`Hola, ${firstName(user.name)}`}
        description="Resumen de pedidos y leads. Contactá primero a los que más esperaron."
        actions={
          <>
            <LinkButton href="/panel/pedidos?estado=NEW" variant="outline" size="sm">
              Pedidos nuevos
            </LinkButton>
            <LinkButton href={`/panel/pedidos?mios=1`} variant="outline" size="sm">
              Mis pedidos ({myOpen})
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/panel/pedidos?estado=NEW" className="block">
          <StatCard label="Pedidos nuevos sin contactar" value={uncontacted} hint={uncontacted ? "Contactalos lo antes posible" : "¡Todo al día!"} />
        </Link>
        <StatCard label="Pedidos del mes" value={ordersMonth} hint="Solicitudes de compra recibidas" />
        <Link href="/panel/leads?estado=NEW" className="block">
          <StatCard label="Leads nuevos" value={newLeads} hint="Sin contactar todavía" />
        </Link>
        <StatCard
          label="Ventas cerradas del mes"
          value={closedAmounts.length ? closedAmounts.join(" + ") : formatMoney(0, base)}
          hint={`${closedCount} ${closedCount === 1 ? "venta" : "ventas"}${closedArs ? ` · ≈ ${formatMoney(closedArs, "ARS")}` : ""}`}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader title="Para contactar hoy" description="Pedidos y leads nuevos, del más antiguo al más reciente." />
          {ordersToContact.length + leadsToContact.length === 0 ? (
            <EmptyState title="No hay nadie esperando contacto" description="Cuando entre un pedido o un lead nuevo va a aparecer acá." />
          ) : (
            <ul className="divide-y divide-line">
              {ordersToContact.map((o) => {
                const code = orderCode(o.number);
                const late = Date.now() - o.createdAt.getTime() > DAY;
                return (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="info">Pedido</Badge>
                        <Link href={`/panel/pedidos/${o.id}`} className="font-semibold text-fg hover:text-primary">
                          {code} · {o.name}
                        </Link>
                        <Badge tone={late ? "warning" : "neutral"}>{timeAgo(o.createdAt)}</Badge>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")} · {formatMoney(Number(o.total), o.currency as Currency)}
                        {o.assignedTo ? ` · ${o.assignedTo.name}` : " · sin asignar"}
                      </p>
                    </div>
                    <ContactButtons
                      compact
                      phone={o.phone}
                      email={o.email}
                      mailSubject={`Tu pedido ${code} en ${store}`}
                      waText={`Hola ${firstName(o.name)}, te escribimos de ${store} por tu pedido ${code}.`}
                    />
                  </li>
                );
              })}
              {leadsToContact.map((l) => {
                const late = Date.now() - l.createdAt.getTime() > DAY;
                return (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="accent">Lead</Badge>
                        <Link href={`/panel/leads/${l.id}`} className="font-semibold text-fg hover:text-primary">
                          {l.name ?? l.email ?? l.phone ?? "Sin nombre"}
                        </Link>
                        <Badge tone={late ? "warning" : "neutral"}>{timeAgo(l.createdAt)}</Badge>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {LEAD_SOURCE_LABEL[l.source]}
                        {l.productInterest ? ` · ${l.productInterest}` : ""}
                        {l.assignedTo ? ` · ${l.assignedTo.name}` : " · sin asignar"}
                      </p>
                    </div>
                    <ContactButtons
                      compact
                      phone={l.phone}
                      email={l.email}
                      mailSubject={`Tu consulta en ${store}`}
                      waText={`Hola ${firstName(l.name)}, te escribimos de ${store} por tu consulta${l.productInterest ? ` sobre ${l.productInterest}` : ""}.`}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Actividad reciente" />
          <CardBody>
            <Timeline activities={activity} showContext />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
