import Link from "next/link";
import type { Prisma, SocialPlatform } from "@prisma/client";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ExternalButton, Input, LeadStatusBadge, LinkButton, PageHeader, cn } from "@/components/ui";
import { FilterTabs } from "@/components/panel/pagination";
import { CreateSocialLeadButton, ImportHistoryButton, SocialReplyForm } from "@/components/panel/social-forms";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, SOCIAL_PLATFORM_LABEL, timeAgo } from "@/lib/format";
import { sp } from "@/lib/panel/common";
import { awaitingReply, cleanQuery, conversationSearchWhere } from "@/lib/panel/social-search";
import { getSettings } from "@/lib/settings";
import { canReply, REPLY_WINDOW_MS } from "@/lib/social-parse";
import { getQuickReplyData } from "@/lib/quick-replies-server";

export const metadata = { title: "Redes · Panel" };
export const maxDuration = 60;

const PLATFORMS = ["INSTAGRAM", "FACEBOOK"];

type Attachment = { type: string; url?: string };

function displayName(c: { participantName: string | null; participantUsername: string | null; platform: string }) {
  return c.participantName ?? (c.participantUsername ? `@${c.participantUsername}` : c.platform === "INSTAGRAM" ? "Usuario de Instagram" : "Usuario de Messenger");
}

function hoursLeft(lastInboundAt: Date | null): string | null {
  if (!lastInboundAt) return null;
  const ms = REPLY_WINDOW_MS - (Date.now() - lastInboundAt.getTime());
  if (ms <= 0) return null;
  const h = Math.floor(ms / 3600000);
  return h >= 1 ? `${h} h` : `${Math.max(1, Math.round(ms / 60000))} min`;
}

export default async function SocialInboxPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaff();
  const params = await searchParams;
  const platform = PLATFORMS.includes(sp(params, "red").toUpperCase()) ? sp(params, "red").toUpperCase() : "";
  const unreadOnly = sp(params, "sinleer") === "1";
  /** Solo las que esperan respuesta nuestra (lo último es un mensaje de la persona) */
  const awaitingOnly = sp(params, "esperan") === "1";
  const selectedId = sp(params, "c");
  const q = cleanQuery(sp(params, "q"));
  const settings = await getSettings();
  const pageId = settings.integrations.metaLeads.pageId;

  const where: Prisma.SocialConversationWhereInput = {
    ...(platform ? { platform: platform as SocialPlatform } : {}),
    ...(unreadOnly ? { unread: { gt: 0 } } : {}),
    ...conversationSearchWhere(q),
  };
  // "Esperan respuesta" compara dos columnas: se filtra acá, sobre una tanda más grande.
  const [found, counts, unreadTotal, replyState] = await Promise.all([
    db.socialConversation.findMany({ where, orderBy: { lastMessageAt: "desc" }, take: awaitingOnly ? 3000 : 300, include: { lead: { select: { id: true, status: true } } } }),
    db.socialConversation.groupBy({ by: ["platform"], _count: { _all: true } }),
    db.socialConversation.count({ where: { unread: { gt: 0 } } }),
    db.socialConversation.findMany({ where: { lastInboundAt: { not: null } }, select: { lastInboundAt: true, lastMessageAt: true }, take: 20000 }),
  ]);
  const conversations = awaitingOnly ? found.filter(awaitingReply).slice(0, 300) : found;
  const awaitingTotal = replyState.filter(awaitingReply).length;

  let selected = selectedId
    ? await db.socialConversation.findUnique({
        where: { id: selectedId },
        include: { messages: { orderBy: { createdAt: "asc" }, take: 300 }, lead: { select: { id: true, status: true, name: true } } },
      })
    : null;
  if (selected && selected.unread > 0) {
    await db.socialConversation.update({ where: { id: selected.id }, data: { unread: 0 } });
    selected = { ...selected, unread: 0 };
  }

  const qs = (o: { red?: string; sinleer?: boolean; esperan?: boolean; c?: string }) => {
    const u = new URLSearchParams();
    const r = o.red ?? platform;
    if (r) u.set("red", r.toLowerCase());
    if (o.sinleer ?? unreadOnly) u.set("sinleer", "1");
    if (o.esperan ?? awaitingOnly) u.set("esperan", "1");
    if (q) u.set("q", q);
    if (o.c) u.set("c", o.c);
    const s = u.toString();
    return `/panel/redes${s ? `?${s}` : ""}`;
  };
  const countOf = (p: string) => counts.find((c) => c.platform === p)?._count._all ?? 0;
  const tabs = [
    { key: "", label: "Todas", count: counts.reduce((s, c) => s + c._count._all, 0), href: qs({ red: "" }), active: !platform },
    ...PLATFORMS.map((p) => ({ key: p, label: SOCIAL_PLATFORM_LABEL[p]!, count: countOf(p), href: qs({ red: p }), active: platform === p })),
  ];
  const inboxUrl = pageId ? `https://business.facebook.com/latest/inbox/all?asset_id=${pageId}` : "https://business.facebook.com/latest/inbox/all";
  const replyable = selected ? canReply(selected.lastInboundAt) : false;
  const quick = selected ? { ...(await getQuickReplyData()), seller: user.name } : undefined;

  return (
    <>
      <PageHeader
        title="Mensajes de redes"
        description={
          settings.integrations.social.createLeads
            ? "Mensajes directos de Instagram y Messenger. La primera consulta de cada persona entra también como lead (se cambia en Admin → Configuración → Integraciones)."
            : "Mensajes directos de Instagram y Messenger. Para pasar una conversación a lead, abrila y usá “Crear lead”."
        }
        actions={
          <>
            <LinkButton href={qs({ esperan: !awaitingOnly })} variant={awaitingOnly ? "primary" : "outline"} size="sm">
              {awaitingOnly ? "Mostrando las que esperan respuesta" : `⚠ Esperan respuesta (${awaitingTotal})`}
            </LinkButton>
            <LinkButton href={qs({ sinleer: !unreadOnly })} variant={unreadOnly ? "primary" : "outline"} size="sm">
              {unreadOnly ? "Mostrando sin leer" : `Sin leer (${unreadTotal})`}
            </LinkButton>
            <LinkButton href="/panel/comentarios" variant="outline" size="sm">
              Comentarios
            </LinkButton>
            <ExternalButton href={inboxUrl} variant="outline" size="sm">
              Abrir Business Suite ↗
            </ExternalButton>
            {user.role === "ADMIN" && (
              <a href="/panel/redes/export" className="text-sm text-primary underline" title="Descargar todas las conversaciones con sus mensajes en una planilla">
                Exportar
              </a>
            )}
            <ImportHistoryButton />
          </>
        }
      />
      {!settings.integrations.social.enabled && (
        <Alert tone="warning" className="mb-4">
          La integración de redes está apagada: no entran mensajes nuevos. Se activa en Admin → Configuración → Integraciones.
        </Alert>
      )}
      <FilterTabs tabs={tabs} />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
        {platform && <input type="hidden" name="red" value={platform.toLowerCase()} />}
        {unreadOnly && <input type="hidden" name="sinleer" value="1" />}
        {awaitingOnly && <input type="hidden" name="esperan" value="1" />}
        <div className="min-w-56 flex-1 sm:max-w-md">
          <label htmlFor="q" className="mb-1 block text-xs font-medium text-muted">
            Buscar
          </label>
          <Input id="q" name="q" type="search" defaultValue={q} placeholder="Nombre, usuario o texto de un mensaje" />
        </div>
        <Button type="submit" variant="outline">
          Buscar
        </Button>
        {q && (
          <LinkButton href={`/panel/redes${platform || unreadOnly || awaitingOnly ? `?${new URLSearchParams({ ...(platform ? { red: platform.toLowerCase() } : {}), ...(unreadOnly ? { sinleer: "1" } : {}), ...(awaitingOnly ? { esperan: "1" } : {}) })}` : ""}`} variant="ghost">
            Limpiar
          </LinkButton>
        )}
      </form>
      <div className="grid gap-4 lg:grid-cols-[minmax(260px,340px)_1fr]">
        <Card className={cn("overflow-hidden", selected && "hidden lg:block")}>
          {conversations.length === 0 ? (
            <EmptyState title="No hay conversaciones" description={q ? `Nada coincide con “${q}”.` : platform || unreadOnly || awaitingOnly ? "Probá con otros filtros." : "Cuando alguien escriba por Instagram o Messenger aparece acá."} />
          ) : (
            <ul className="max-h-[70vh] divide-y divide-line overflow-y-auto">
              {conversations.map((c) => (
                <li key={c.id}>
                  <Link
                    href={qs({ c: c.id })}
                    className={cn("block border-l-4 px-4 py-3 hover:bg-surface-2", awaitingReply(c) ? "border-l-warning" : "border-l-transparent", c.id === selected?.id && "bg-primary-soft")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("truncate text-sm", c.unread > 0 ? "font-bold text-fg" : "font-medium text-fg")}>{displayName(c)}</span>
                      <span className="shrink-0 text-xs text-muted" title={formatDate(c.lastMessageAt, true)}>
                        {timeAgo(c.lastMessageAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <Badge tone={c.platform === "INSTAGRAM" ? "accent" : "info"}>{SOCIAL_PLATFORM_LABEL[c.platform]}</Badge>
                      <span className={cn("truncate text-xs", c.unread > 0 ? "text-fg" : "text-muted")}>{c.lastMessagePreview ?? ""}</span>
                      {c.unread > 0 && <span className="ml-auto shrink-0 rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-fg">{c.unread}</span>}
                    </div>
                    {awaitingReply(c) && (
                      <div className="mt-1.5">
                        <Badge tone="warning">⚠ Esperando respuesta</Badge>
                      </div>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {selected ? (
          <Card className="flex min-h-[60vh] flex-col">
            <CardHeader
              title={
                <span className="flex flex-wrap items-center gap-2">
                  <Link href={qs({})} className="text-sm font-normal text-muted lg:hidden">
                    ← Volver
                  </Link>
                  {displayName(selected)}
                  {selected.participantUsername && selected.participantName && <span className="text-sm font-normal text-muted">@{selected.participantUsername}</span>}
                </span>
              }
              description={`${SOCIAL_PLATFORM_LABEL[selected.platform]} · desde ${formatDate(selected.createdAt)}`}
              actions={
                <>
                  {selected.lead ? (
                    <span className="flex items-center gap-2">
                      <LeadStatusBadge status={selected.lead.status} />
                      <LinkButton href={`/panel/leads/${selected.lead.id}`} size="sm" variant="outline">
                        Ver lead
                      </LinkButton>
                    </span>
                  ) : (
                    <CreateSocialLeadButton conversationId={selected.id} />
                  )}
                  {selected.platform === "INSTAGRAM" && selected.participantUsername && (
                    <ExternalButton href={`https://www.instagram.com/${selected.participantUsername}/`} size="sm" variant="ghost">
                      Perfil ↗
                    </ExternalButton>
                  )}
                </>
              }
            />
            <ol className="flex max-h-[55vh] flex-1 flex-col gap-2 overflow-y-auto px-5 py-4">
              {selected.messages.map((m) => {
                const out = m.direction === "OUTBOUND";
                const atts = (Array.isArray(m.attachments) ? m.attachments : []) as unknown as Attachment[];
                return (
                  <li key={m.id} className={cn("flex", out ? "justify-end" : "justify-start")}>
                    <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-sm", out ? "bg-primary text-primary-fg" : "bg-surface-2 text-fg")}>
                      {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                      {!m.text && atts.length === 0 && <p className="italic opacity-80">Mensaje sin texto (reacción, sticker o contenido que Meta no comparte)</p>}
                      {atts.map((a, i) =>
                        a.type === "image" && a.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={i} src={a.url} alt="Imagen adjunta" className="mt-1 max-h-60 rounded-lg" />
                        ) : (
                          <p key={i} className="italic opacity-80">
                            {a.url ? (
                              <a href={a.url} target="_blank" rel="noopener noreferrer" className="underline">
                                Adjunto ({a.type})
                              </a>
                            ) : (
                              `Adjunto (${a.type})`
                            )}
                          </p>
                        ),
                      )}
                      <p className={cn("mt-1 text-[11px]", out ? "text-primary-fg/75" : "text-muted")}>
                        {formatDate(m.createdAt, true)}
                        {out && ` · ${m.sentByName ?? "desde la app"}`}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="border-t border-line p-4">
              <SocialReplyForm
                conversationId={selected.id}
                quick={quick}
                name={selected.participantName ?? selected.participantUsername}
                disabled={!replyable}
                disabledReason="Pasaron más de 24 h desde su último mensaje: Meta no deja responder desde acá. Respondé desde Instagram o Business Suite."
              />
              {replyable && hoursLeft(selected.lastInboundAt) && <p className="mt-1 text-xs text-muted">Podés responder desde acá por {hoursLeft(selected.lastInboundAt)} más.</p>}
            </div>
          </Card>
        ) : (
          <Card className="hidden lg:block">
            <EmptyState title="Elegí una conversación" description="Vas a ver el historial y podés responder durante las 24 h siguientes al último mensaje recibido." />
          </Card>
        )}
      </div>
    </>
  );
}
