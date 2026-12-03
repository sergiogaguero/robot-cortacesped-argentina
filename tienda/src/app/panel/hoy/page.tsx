import Link from "next/link";
import { Badge, Card, CardHeader, EmptyState, LeadStatusBadge, LinkButton, OrderStatusBadge, PageHeader, cn } from "@/components/ui";
import { ContactButtons } from "@/components/panel/contact-buttons";
import { requireStaff } from "@/lib/auth";
import { formatDate, LEAD_SOURCE_LABEL, orderCode, SOCIAL_PLATFORM_LABEL, timeAgo } from "@/lib/format";
import { firstName, sp } from "@/lib/panel/common";
import { getTodayData } from "@/lib/panel/today";
import { getSettings } from "@/lib/settings";
import { REPLY_WINDOW_MS } from "@/lib/social-parse";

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

function windowLeft(lastInboundAt: Date): string {
  const ms = REPLY_WINDOW_MS - (Date.now() - lastInboundAt.getTime());
  if (ms <= 0) return "fuera de las 24 h: responder desde la app";
  const h = Math.floor(ms / 3600000);
  return `quedan ${h >= 1 ? `${h} h` : `${Math.max(1, Math.round(ms / 60000))} min`} para responder desde el panel`;
}

export default async function TodayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaff();
  const params = await searchParams;
  // Vendedor: por defecto lo suyo y lo sin asignar. Admin: por defecto todo.
  const onlyMine = sp(params, "ver") ? sp(params, "ver") === "mios" : user.role === "SELLER";
  const [d, settings] = await Promise.all([getTodayData(onlyMine ? user.id : null), getSettings()]);
  const store = settings.store.name;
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

      <div className="grid gap-6 xl:grid-cols-2">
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
                    right={<ContactButtons phone={f.l.phone} email={f.l.email} compact waText={`Hola ${firstName(f.l.name)}, te escribimos de ${store}.`} />}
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
          description="Instagram y Messenger donde el último mensaje es de la persona."
          action={
            <LinkButton href="/panel/redes" size="sm" variant="outline">
              Ir a mensajes
            </LinkButton>
          }
        >
          {d.unanswered.length === 0 ? (
            <EmptyState title="Todo respondido" />
          ) : (
            <ul className="divide-y divide-line">
              {d.unanswered.slice(0, 15).map((c) => (
                <Item
                  key={c.id}
                  href={`/panel/redes?c=${c.id}`}
                  late={Date.now() - c.lastInboundAt!.getTime() > REPLY_WINDOW_MS / 2}
                  title={c.participantName ?? (c.participantUsername ? `@${c.participantUsername}` : "Usuario")}
                  meta={`${SOCIAL_PLATFORM_LABEL[c.platform]} · ${timeAgo(c.lastInboundAt!)} · ${windowLeft(c.lastInboundAt!)}${c.lastMessagePreview ? ` · “${c.lastMessagePreview.slice(0, 60)}”` : ""}`}
                />
              ))}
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
                  right={<ContactButtons phone={l.phone} email={l.email} compact waText={`Hola ${firstName(l.name)}, te escribimos de ${store} por tu consulta${l.productInterest ? ` sobre ${l.productInterest}` : ""}.`} />}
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
      </div>
    </>
  );
}
