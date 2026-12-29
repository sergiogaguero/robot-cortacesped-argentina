import Link from "next/link";
import type { OrderStatus } from "@prisma/client";
import { Badge, Card, CardBody, CardHeader, EmptyState, LeadStatusBadge, LinkButton, OrderStatusBadge, PageHeader, StatCard, cn } from "@/components/ui";
import { ContactButtons } from "@/components/panel/contact-buttons";
import { InstallApp } from "@/components/panel/install-app";
import { Timeline } from "@/components/panel/timeline";
import { nombreContacto } from "@/lib/attention-core";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { CLOSED_WON, formatDate, LEAD_SOURCE_LABEL, orderCode, SOCIAL_PLATFORM_LABEL, timeAgo } from "@/lib/format";
import { firstName, monthStartAR, sp } from "@/lib/panel/common";
import { listActivities } from "@/lib/panel/queries";
import { getTodayData, UNANSWERED_RECENT_DAYS } from "@/lib/panel/today";
import { formatMoney, type Currency } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";
import { REPLY_WINDOW_MS, tiempoRestante, type Plazo } from "@/lib/social-parse";

export const metadata = { title: "Hoy · Panel" };
export const dynamic = "force-dynamic";

function Section({ title, count, description, action, children }: { title: string; count: number; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            {title} <Badge tone={count ? "warning" : "success"}>{count}</Badge>
          </span>
        }
        description={description}
        actions={action}
      />
      {children}
    </Card>
  );
}

function Item({ href, title, meta, right, late }: { href: string; title: React.ReactNode; meta?: React.ReactNode; right?: React.ReactNode; late?: boolean }) {
  return (
    <li className={cn("flex flex-wrap items-center justify-between gap-3 px-5 py-3", late && "bg-warning-soft/40")}>
      <div className="min-w-0">
        <Link href={href} className="font-medium text-fg hover:text-primary">
          {title}
        </Link>
        {meta && <div className="mt-0.5 text-xs text-muted">{meta}</div>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </li>
  );
}

function windowLeft(c: Plazo): string {
  const resta = tiempoRestante(c);
  return resta ? `quedan ${resta} para responder desde el panel` : "plazo de Meta vencido: responder desde la app";
}

export default async function TodayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaff();
  const params = await searchParams;
  // Vendedor: por defecto lo suyo y lo sin asignar. Admin: por defecto todo.
  const onlyMine = sp(params, "ver") ? sp(params, "ver") === "mios" : user.role === "SELLER";
  const monthStart = monthStartAR();
  const [d, settings, ordersMonth, closed, activity] = await Promise.all([
    getTodayData(onlyMine ? user.id : null),
    getSettings(),
    db.order.count({ where: { createdAt: { gte: monthStart } } }),
    db.order.groupBy({
      by: ["currency"],
      where: { status: { in: CLOSED_WON as OrderStatus[] }, OR: [{ paidAt: { gte: monthStart } }, { paidAt: null, createdAt: { gte: monthStart } }] },
      _sum: { total: true, totalARS: true },
      _count: { _all: true },
    }),
    listActivities([{}], 10),
  ]);
  const store = settings.store.name;
  const base = settings.currency.base as Currency;
  const closedCount = closed.reduce((s, r) => s + r._count._all, 0);
  const closedAmounts = closed.map((r) => formatMoney(Number(r._sum.total ?? 0), r.currency as Currency));
  const closedArs = base === "USD" ? closed.reduce((s, r) => s + Number(r._sum.totalARS ?? 0), 0) : 0;
  const toContact = d.newLeads.length + d.newOrders.length;
  const followUps = [
    ...d.leadFollowUps.map((l) => ({ kind: "lead" as const, at: l.nextFollowUpAt!, l })),
    ...d.orderFollowUps.map((o) => ({ kind: "order" as const, at: o.nextFollowUpAt!, o })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const isOverdue = (at: Date) => at.getTime() < new Date(`${d.today}T00:00:00-03:00`).getTime();

  return (
    <>
      <PageHeader
        title={`Para hoy, ${firstName(user.name)}`}
        description={d.total ? "Lo que está esperando respuesta, de lo más urgente a lo menos." : "No hay nada pendiente. ¡Bien ahí!"}
        actions={
          <nav aria-label="Qué ver" className="flex gap-1 rounded-[var(--radius-sm)] border border-line bg-surface p-1 text-sm">
            <Link href="/panel/hoy?ver=mios" className={cn("rounded px-3 py-1", onlyMine ? "bg-primary-soft font-semibold text-primary" : "text-muted hover:text-fg")}>
              Míos y sin asignar
            </Link>
            <Link href="/panel/hoy?ver=todos" className={cn("rounded px-3 py-1", !onlyMine ? "bg-primary-soft font-semibold text-primary" : "text-muted hover:text-fg")}>
              Todo el equipo
            </Link>
          </nav>
        }
      />

      <InstallApp className="mb-6" />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Seguimientos para hoy" value={followUps.length} hint={followUps.length ? "Agendados para hoy o atrasados" : "Nada agendado"} />
        <StatCard label="Leads y pedidos sin contactar" value={toContact} hint={toContact ? "Contactalos lo antes posible" : "¡Todo al día!"} />
        <StatCard label="Pedidos del mes" value={ordersMonth} hint="Solicitudes de compra recibidas" />
        <StatCard
          label="Ventas cerradas del mes"
          value={closedAmounts.length ? closedAmounts.join(" + ") : formatMoney(0, base)}
          hint={`${closedCount} ${closedCount === 1 ? "venta" : "ventas"}${closedArs ? ` · ≈ ${formatMoney(closedArs, "ARS")}` : ""}`}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section
          title="Para atender"
          count={d.attention.length}
          description="Charlas de Instagram y Messenger que esperan a una persona. Las más urgentes, arriba."
          action={
            <LinkButton href="/panel/redes?atender=1" size="sm" variant="outline">
              Ver la lista
            </LinkButton>
          }
        >
          {d.attention.length === 0 ? (
            <EmptyState title="Nadie esperando" />
          ) : (
            <ul className="divide-y divide-line">
              {d.attention.slice(0, 15).map((c) => (
                <Item
                  key={c.id}
                  href={`/panel/redes?atender=1&c=${c.id}`}
                  late={c.prioridad === "HIGH" && !c.claimedById}
                  title={nombreContacto(c)}
                  meta={`${SOCIAL_PLATFORM_LABEL[c.platform]} · ${c.attentionReason ?? "Para atender"} · ${timeAgo(c.desde)} · ${windowLeft(c)}${c.lastMessagePreview ? ` · “${c.lastMessagePreview.slice(0, 60)}”` : ""}`}
                  right={c.claimedBy ? <Badge tone="info">{c.claimedById === user.id ? "Lo tenés vos" : `Lo tiene ${firstName(c.claimedBy.name)}`}</Badge> : null}
                />
              ))}
              {d.attention.length > 15 && <li className="px-5 py-3 text-xs text-muted">Y {d.attention.length - 15} más en la lista.</li>}
            </ul>
          )}
        </Section>

        <Section title="Seguimientos agendados" count={followUps.length} description="Leads y pedidos con próximo contacto para hoy o atrasado.">
          {followUps.length === 0 ? (
            <EmptyState title="Sin seguimientos para hoy" description="Agendá el próximo contacto desde la ficha de cada lead o pedido." />
          ) : (
            <ul className="divide-y divide-line">
              {followUps.map((f) =>
                f.kind === "lead" ? (
                  <Item
                    key={`l${f.l.id}`}
                    href={`/panel/leads/${f.l.id}`}
                    late={isOverdue(f.at)}
                    title={
                      <span className="flex flex-wrap items-center gap-2">
                        {f.l.name ?? f.l.email ?? f.l.phone ?? "Sin nombre"} <LeadStatusBadge status={f.l.status} />
                      </span>
                    }
                    meta={`${isOverdue(f.at) ? `Atrasado (${formatDate(f.at)})` : "Hoy"} · Lead · ${LEAD_SOURCE_LABEL[f.l.source]}${f.l.nextFollowUpNote ? ` · ${f.l.nextFollowUpNote}` : ""}${f.l.assignedTo ? ` · ${f.l.assignedTo.name}` : ""}`}
                    right={<ContactButtons phone={f.l.phone} email={f.l.email} chatHref={f.l.socialConversation ? `/panel/redes?c=${f.l.socialConversation.id}` : null} compact waText={`Hola ${firstName(f.l.name)}, te escribimos de ${store}.`} />}
                  />
                ) : (
                  <Item
                    key={`o${f.o.id}`}
                    href={`/panel/pedidos/${f.o.id}`}
                    late={isOverdue(f.at)}
                    title={
                      <span className="flex flex-wrap items-center gap-2">
                        {orderCode(f.o.number)} · {f.o.name} <OrderStatusBadge status={f.o.status} />
                      </span>
                    }
                    meta={`${isOverdue(f.at) ? `Atrasado (${formatDate(f.at)})` : "Hoy"} · Pedido${f.o.nextFollowUpNote ? ` · ${f.o.nextFollowUpNote}` : ""}${f.o.assignedTo ? ` · ${f.o.assignedTo.name}` : ""}`}
                    right={<ContactButtons phone={f.o.phone} email={f.o.email} compact waText={`Hola ${firstName(f.o.name)}, te escribimos de ${store} por tu pedido ${orderCode(f.o.number)}.`} />}
                  />
                ),
              )}
            </ul>
          )}
        </Section>

        <Section
          title="Mensajes sin responder"
          count={d.unanswered.length}
          description={`Instagram y Messenger de los últimos ${UNANSWERED_RECENT_DAYS} días donde el último mensaje es de la persona, fuera de las que están en Para atender.`}
          action={
            <LinkButton href="/panel/redes" size="sm" variant="outline">
              Ir a mensajes
            </LinkButton>
          }
        >
          {d.unanswered.length === 0 ? (
            <EmptyState title="Todo respondido" description={d.unansweredOlder ? `Hay ${d.unansweredOlder} más antiguos sin respuesta en Mensajes de redes.` : undefined} />
          ) : (
            <ul className="divide-y divide-line">
              {d.unanswered.slice(0, 15).map((c) => (
                <Item
                  key={c.id}
                  href={`/panel/redes?c=${c.id}`}
                  late={Date.now() - c.lastInboundAt!.getTime() > REPLY_WINDOW_MS / 2}
                  title={c.participantName ?? (c.participantUsername ? `@${c.participantUsername}` : "Usuario")}
                  meta={`${SOCIAL_PLATFORM_LABEL[c.platform]} · ${timeAgo(c.lastInboundAt!)} · ${windowLeft(c)}${c.lastMessagePreview ? ` · “${c.lastMessagePreview.slice(0, 60)}”` : ""}`}
                />
              ))}
              {(d.unanswered.length > 15 || d.unansweredOlder > 0) && (
                <li className="px-5 py-3 text-xs text-muted">
                  {d.unanswered.length > 15 ? `Y ${d.unanswered.length - 15} más de estos días. ` : ""}
                  {d.unansweredOlder > 0 ? `Además hay ${d.unansweredOlder} más antiguos sin respuesta: están en Mensajes de redes.` : ""}
                </li>
              )}
            </ul>
          )}
        </Section>

        <Section
          title="Leads nuevos sin contactar"
          count={d.newLeads.length}
          description="Los que más esperaron primero."
          action={
            <LinkButton href="/panel/leads?estado=NEW" size="sm" variant="outline">
              Ver leads
            </LinkButton>
          }
        >
          {d.newLeads.length === 0 ? (
            <EmptyState title="No hay leads nuevos" />
          ) : (
            <ul className="divide-y divide-line">
              {d.newLeads.map((l) => (
                <Item
                  key={l.id}
                  href={`/panel/leads/${l.id}`}
                  late={l.createdAt < d.dayAgo}
                  title={l.name ?? l.email ?? l.phone ?? "Sin nombre"}
                  meta={`${LEAD_SOURCE_LABEL[l.source]} · ${timeAgo(l.createdAt)}${l.productInterest ? ` · ${l.productInterest}` : ""}${l.assignedTo ? ` · ${l.assignedTo.name}` : " · Sin asignar"}`}
                  right={<ContactButtons phone={l.phone} email={l.email} chatHref={l.socialConversation ? `/panel/redes?c=${l.socialConversation.id}` : null} compact waText={`Hola ${firstName(l.name)}, te escribimos de ${store} por tu consulta${l.productInterest ? ` sobre ${l.productInterest}` : ""}.`} />}
                />
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Pedidos nuevos sin contactar"
          count={d.newOrders.length}
          action={
            <LinkButton href="/panel/pedidos?estado=NEW" size="sm" variant="outline">
              Ver pedidos
            </LinkButton>
          }
        >
          {d.newOrders.length === 0 ? (
            <EmptyState title="No hay pedidos nuevos" />
          ) : (
            <ul className="divide-y divide-line">
              {d.newOrders.map((o) => (
                <Item
                  key={o.id}
                  href={`/panel/pedidos/${o.id}`}
                  late={o.createdAt < d.dayAgo}
                  title={`${orderCode(o.number)} · ${o.name}`}
                  meta={`${timeAgo(o.createdAt)}${o.assignedTo ? ` · ${o.assignedTo.name}` : " · Sin asignar"}`}
                  right={<ContactButtons phone={o.phone} email={o.email} compact waText={`Hola ${firstName(o.name)}, te escribimos de ${store} por tu pedido ${orderCode(o.number)}.`} />}
                />
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Comentarios pendientes"
          count={d.pendingCommentsCount}
          description="Abajo, los de las últimas 2 semanas."
          action={
            <LinkButton href="/panel/comentarios" size="sm" variant="outline">
              Ir a comentarios
            </LinkButton>
          }
        >
          {d.pendingComments.length === 0 ? (
            <EmptyState title="Sin comentarios recientes pendientes" />
          ) : (
            <ul className="divide-y divide-line">
              {d.pendingComments.map((c) => (
                <Item
                  key={c.id}
                  href="/panel/comentarios"
                  title={`${c.platform === "INSTAGRAM" && c.authorName ? `@${c.authorName}` : (c.authorName ?? "Usuario")}: ${(c.text ?? "").slice(0, 80)}`}
                  meta={`${SOCIAL_PLATFORM_LABEL[c.platform]} · ${timeAgo(c.createdAt)}`}
                />
              ))}
            </ul>
          )}
        </Section>

        <Card>
          <CardHeader title="Actividad reciente" description="Lo último que pasó en pedidos, leads y clientes." />
          <CardBody>
            <Timeline activities={activity} showContext />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
