import Link from "next/link";
import type { Prisma, SocialPlatform, SocialStage } from "@prisma/client";
import { Alert, Card, EmptyState, Input, LinkButton, cn } from "@/components/ui";
import { FilterTabs } from "@/components/panel/pagination";
import { AttentionBar, ChatMenu, CreateSocialLeadButton, ImportHistoryButton, MarkAllReadButton, ProposalWait, ScrollToEnd, SocialReplyForm } from "@/components/panel/social-forms";
import { menuItem } from "@/components/panel/menu-item";
import { MoreMenu } from "@/components/panel/more-menu";
import { ordenar } from "@/lib/attention-core";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { laAtiendeLaIa } from "@/lib/filter/auto";
import { contestaSola, controlDe, modoEfectivo, resumenEstado } from "@/lib/filter/control";
import { propuestaVigente } from "@/lib/filter/result";
import { formatMoney } from "@/lib/pricing";
import { formatDate, LEAD_STATUS_LABEL, SOCIAL_PLATFORM_LABEL, timeAgo } from "@/lib/format";
import { sp } from "@/lib/panel/common";
import { awaitingReply, cleanQuery, conversationSearchWhere } from "@/lib/panel/social-search";
import { enlace, parametros, porBusinessSuite, redDe, vistaDe, type FiltroCharlas, type Vista } from "@/lib/panel/social-view";
import { getSettings } from "@/lib/settings";
import { canReply, PLAZO_VENCIDO, tiempoRestante } from "@/lib/social-parse";
import { getQuickReplyData } from "@/lib/quick-replies-server";

export const metadata = { title: "Redes · Panel" };
export const maxDuration = 60;

type Attachment = { type: string; url?: string };

function displayName(c: { participantName: string | null; participantUsername: string | null; platform: string }) {
  return c.participantName ?? (c.participantUsername ? `@${c.participantUsername}` : c.platform === "INSTAGRAM" ? "Usuario de Instagram" : "Usuario de Messenger");
}

const STAGE_OF: Partial<Record<Vista, SocialStage>> = { atender: "ATTENTION", ia: "BOT", precio: "PRICE_ONLY" };

/** Entró por un mensaje, sin otro motivo: lo que importa es que falta contestar. */
const motivoDe = (m: string | null) => (!m || m === "Mensaje nuevo" ? "Sin responder" : m);

/** Lo único que hay que saber de cada charla en la lista. */
function estadoDe(c: { stage: SocialStage; attentionReason: string | null; claimedBy: { id: string; name: string } | null; lastInboundAt: Date | null; lastMessageAt: Date; resolvedAt: Date | null }, yo: string): string | null {
  if (c.stage === "ATTENTION") {
    if (c.claimedBy) return c.claimedBy.id === yo ? "Lo tenés vos" : `Lo tiene ${c.claimedBy.name}`;
    return motivoDe(c.attentionReason);
  }
  return awaitingReply(c) ? "Sin responder" : null;
}

export default async function SocialInboxPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaff();
  const params = await searchParams;
  const vista = vistaDe((k) => sp(params, k));
  const platform = redDe(sp(params, "red"));
  const selectedId = sp(params, "c");
  const q = cleanQuery(sp(params, "q"));
  const settings = await getSettings();
  const pageId = settings.integrations.metaLeads.pageId;

  const where: Prisma.SocialConversationWhereInput = {
    ...(platform ? { platform: platform as SocialPlatform } : {}),
    ...(vista === "sinleer" ? { unread: { gt: 0 } } : {}),
    ...(STAGE_OF[vista] ? { stage: STAGE_OF[vista] } : {}),
    ...conversationSearchWhere(q),
  };
  const abierta = Date.now();
  // "Sin responder" compara dos columnas: se filtra acá, sobre una tanda más grande.
  const [found, unreadTotal, replyState, stages] = await Promise.all([
    db.socialConversation.findMany({ where, orderBy: vista === "atender" ? { attentionAt: "asc" } : { lastMessageAt: "desc" }, take: vista === "esperan" ? 3000 : 300, include: { lead: { select: { id: true, status: true } }, claimedBy: { select: { id: true, name: true } } } }),
    db.socialConversation.count({ where: { unread: { gt: 0 } } }),
    db.socialConversation.findMany({ where: { lastInboundAt: { not: null } }, select: { lastInboundAt: true, lastMessageAt: true, resolvedAt: true }, take: 20000 }),
    db.socialConversation.groupBy({ by: ["stage"], _count: { _all: true } }),
  ]);
  const filtered = vista === "esperan" ? found.filter(awaitingReply).slice(0, 300) : found;
  const porLeer = unreadTotal - (selectedId && found.some((c) => c.id === selectedId && c.unread > 0) ? 1 : 0);
  const conversations = vista === "atender" ? ordenar(filtered.map((c) => ({ ...c, prioridad: c.attentionPriority ?? ("MEDIUM" as const), desde: c.attentionAt ?? c.lastMessageAt, tomadoPor: c.claimedById }))) : filtered;
  const awaitingTotal = replyState.filter(awaitingReply).length;

  let selected = selectedId
    ? await db.socialConversation.findUnique({
        where: { id: selectedId },
        include: { messages: { orderBy: { createdAt: "asc" }, take: -300 }, lead: { select: { id: true, status: true, name: true } }, claimedBy: { select: { id: true, name: true } } },
      })
    : null;
  if (selected && selected.unread > 0) {
    await db.socialConversation.update({ where: { id: selected.id }, data: { unread: 0 } });
    selected = { ...selected, unread: 0 };
  }

  // Lo último que leyó la IA en esta charla, y si su propuesta todavía sirve.
  const control = controlDe(settings);
  const ahora = new Date();
  const run = selected ? await db.filterRun.findFirst({ where: { conversationId: selected.id }, orderBy: { createdAt: "desc" } }) : null;
  const vigente = Boolean(selected && run && awaitingReply(selected) && (await propuestaVigente(selected.id, run.id)));
  const sola = selected && contestaSola(control, selected.platform) ? await laAtiendeLaIa(selected.id, settings) : null;
  const llegado = selected && awaitingReply(selected) ? selected.lastInboundAt : null;
  const preparando = Boolean(
    selected &&
      llegado &&
      ahora.getTime() - llegado.getTime() < 90_000 &&
      modoEfectivo(control, selected.platform, 0, ahora).modo !== "off" &&
      (!run || run.createdAt < llegado || (!run.state && !run.failed)),
  );
  const ficha = run?.state ? [run.m2 && `${run.m2.toLocaleString("es-AR")} m²`, run.zone, run.model, run.price && formatMoney(Number(run.price), "USD")].filter(Boolean) : [];

  const filtro: FiltroCharlas = { vista, red: platform, q };
  const ir = (cambio: Partial<FiltroCharlas>) => enlace({ ...filtro, ...cambio });
  const stageCount = (v: Vista) => stages.find((x) => x.stage === STAGE_OF[v])?._count._all ?? 0;
  const tabs = [
    { key: "atender", label: "Para atender", count: stageCount("atender"), href: ir({ vista: "atender" }), active: vista === "atender" },
    { key: "sinleer", label: "Sin leer", count: porLeer, href: ir({ vista: "sinleer" }), active: vista === "sinleer" },
    { key: "todas", label: "Todas", href: ir({ vista: "todas" }), active: vista === "todas" },
  ];
  const otras: { vista: Vista; label: string; count: number }[] = [
    { vista: "esperan", label: "Sin responder", count: awaitingTotal },
    { vista: "precio", label: "Solo preguntaron el precio", count: stageCount("precio") },
    { vista: "ia", label: "Las atiende la IA", count: stageCount("ia") },
  ];
  /** Lo elegido en "Filtrar" o buscado, para que se vea y se pueda sacar */
  const activos = [
    ...otras.filter((o) => o.vista === vista).map((o) => ({ label: o.label, href: ir({ vista: "todas" }) })),
    ...(platform ? [{ label: SOCIAL_PLATFORM_LABEL[platform]!, href: ir({ red: "" }) }] : []),
    ...(q ? [{ label: `“${q}”`, href: ir({ q: "" }) }] : []),
  ];
  // La que se acaba de abrir ya está leída.
  const sinLeer = (c: { id: string; unread: number }) => (c.id === selected?.id ? 0 : c.unread);
  const inboxUrl = pageId ? `https://business.facebook.com/latest/inbox/all?asset_id=${pageId}` : "https://business.facebook.com/latest/inbox/all";
  const replyable = selected ? canReply(selected) : false;
  const porSuite = selected ? porBusinessSuite(selected.platform, settings.integrations.social.messengerDirect, replyable) : false;
  const quick = selected ? { ...(await getQuickReplyData()), seller: user.name } : undefined;

  return (
    <>
      {/* En el celular, con una charla abierta, la charla ocupa toda la pantalla. */}
      <div className={cn("mb-3 flex flex-wrap items-center justify-between gap-2", selected && "hidden lg:flex")}>
        <h1 className="text-2xl font-bold text-fg">Mensajes</h1>
        <div className="flex items-center gap-2">
          {porLeer > 0 && <MarkAllReadButton hasta={abierta} />}
          <MoreMenu label="Filtrar">
            {otras.map((o) => (
              <Link key={o.vista} href={ir({ vista: o.vista })} aria-current={o.vista === vista ? "page" : undefined} className={cn(menuItem, o.vista === vista && "text-primary")}>
                {o.label} <span className="ml-auto pl-3 text-xs text-muted tabular-nums">{o.count}</span>
              </Link>
            ))}
            <div className="my-1 border-t border-line" />
            {(["", "INSTAGRAM", "FACEBOOK"] as const).map((r) => (
              <Link key={r} href={ir({ red: r })} aria-current={r === platform ? "page" : undefined} className={cn(menuItem, r === platform && "text-primary")}>
                {r ? `Solo ${SOCIAL_PLATFORM_LABEL[r]}` : "Las dos redes"}
              </Link>
            ))}
          </MoreMenu>
          <MoreMenu label="Más" ariaLabel="Más opciones de Mensajes">
            <a href={inboxUrl} target="_blank" rel="noopener noreferrer" className={menuItem}>
              Abrir Business Suite ↗
            </a>
            <ImportHistoryButton />
            {user.role === "ADMIN" && (
              <a href="/panel/redes/export" className={menuItem}>
                Descargar todo en una planilla
              </a>
            )}
            {user.role === "ADMIN" && (
              <Link href="/admin/ia" className={menuItem}>
                IA de respuestas
              </Link>
            )}
            {settings.filter.enabled && <p className="border-t border-line px-3 pt-2 pb-1 text-xs text-muted">{resumenEstado(control, ahora)}</p>}
          </MoreMenu>
        </div>
      </div>
      {!settings.integrations.social.enabled && (
        <Alert tone="warning" className="mb-4">
          La integración de redes está apagada: no entran mensajes nuevos. Se activa en Admin → Configuración → Integraciones.
        </Alert>
      )}
      <div className={cn(selected && "hidden lg:block")}>
        <FilterTabs tabs={tabs} />
      </div>
      <div className="grid gap-4 lg:h-[calc(100dvh-10.5rem)] lg:min-h-[30rem] lg:grid-cols-[minmax(260px,340px)_1fr]">
        <Card className={cn("flex min-h-0 flex-col overflow-hidden", selected && "hidden lg:flex")}>
          <form method="get" role="search" className="border-b border-line p-3">
            {Object.entries(parametros({ ...filtro, q: "" })).map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
            <Input name="q" type="search" defaultValue={q} aria-label="Buscar en los mensajes" placeholder="Buscar nombre o mensaje…" />
            <button type="submit" className="sr-only">
              Buscar
            </button>
            {activos.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {activos.map((a) => (
                  <Link key={a.label} href={a.href} aria-label={`Quitar filtro ${a.label}`} className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
                    {a.label} ✕
                  </Link>
                ))}
              </div>
            )}
          </form>
          {conversations.length === 0 ? (
            <EmptyState title={vista === "atender" ? "Nadie esperando" : vista === "sinleer" ? "Todo leído" : "No hay conversaciones"} description={q ? `Nada coincide con “${q}”.` : vista !== "todas" || platform ? "Mirá en “Todas” o cambiá el filtro." : "Cuando alguien escriba por Instagram o Messenger aparece acá."} />
          ) : (
            <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
              {conversations.map((c) => (
                <li key={c.id}>
                  <Link
                    href={enlace(filtro, c.id)}
                    aria-current={c.id === selected?.id ? "page" : undefined}
                    className={cn("block px-4 py-3 hover:bg-surface-2", c.id === selected?.id && "bg-primary-soft")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("truncate text-sm text-fg", sinLeer(c) > 0 ? "font-bold" : "font-medium")}>{displayName(c)}</span>
                      <span className="shrink-0 text-xs text-muted" title={formatDate(c.lastMessageAt, true)}>
                        {timeAgo(c.lastMessageAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className={cn("truncate text-sm", sinLeer(c) > 0 ? "text-fg" : "text-muted")}>{c.lastMessagePreview ?? ""}</span>
                      {sinLeer(c) > 0 && (
                        <span className="ml-auto shrink-0 rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-fg" aria-label={`${sinLeer(c)} sin leer`}>
                          {sinLeer(c)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {SOCIAL_PLATFORM_LABEL[c.platform]}
                      {estadoDe(c, user.id) && <span className={cn("font-semibold", c.stage === "ATTENTION" && c.attentionPriority === "HIGH" ? "text-danger" : "text-fg")}> · {estadoDe(c, user.id)}</span>}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {selected ? (
          <Card className="flex h-[calc(100dvh-9rem)] min-h-[28rem] flex-col lg:h-auto lg:min-h-0">
            <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
              <div className="min-w-0">
                <h2 className="flex items-baseline gap-2 text-base font-semibold text-fg">
                  <Link href={ir({})} aria-label="Volver a la lista" className="px-1 text-lg text-muted lg:hidden">
                    ←
                  </Link>
                  <span className="truncate">{displayName(selected)}</span>
                </h2>
                <p className="mt-0.5 text-sm text-muted">{[SOCIAL_PLATFORM_LABEL[selected.platform], ...ficha, sola && "La IA contesta sola"].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                {selected.lead ? (
                  <LinkButton href={`/panel/leads/${selected.lead.id}`} size="sm" variant="outline" title={`Estado: ${LEAD_STATUS_LABEL[selected.lead.status]}`}>
                    Ver lead
                  </LinkButton>
                ) : (
                  <CreateSocialLeadButton conversationId={selected.id} />
                )}
                <ChatMenu
                  key={`${selected.id}-${selected.stage}-${sola}`}
                  conversationId={selected.id}
                  enLista={selected.stage === "ATTENTION"}
                  tomada={Boolean(selected.claimedById)}
                  sinResponder={awaitingReply(selected)}
                  ia={sola}
                  perfil={selected.platform === "INSTAGRAM" && selected.participantUsername ? `https://www.instagram.com/${selected.participantUsername}/` : undefined}
                />
              </div>
            </div>
            {selected.stage === "ATTENTION" && (
              <AttentionBar
                key={`${selected.id}-${selected.claimedById}`}
                conversationId={selected.id}
                motivo={motivoDe(selected.attentionReason)}
                hace={timeAgo(selected.attentionAt ?? selected.lastMessageAt)}
                alta={selected.attentionPriority === "HIGH"}
                tomadoPor={selected.claimedBy ? (selected.claimedById === user.id ? "Lo tenés vos" : `Lo tiene ${selected.claimedBy.name}`) : null}
              />
            )}
            <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 py-4">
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
              <ScrollToEnd ultimo={selected.messages.at(-1)?.id} />
            </ol>
            <div className="border-t border-line p-4">
              {preparando && <ProposalWait key={selected.lastInboundAt?.getTime()} />}
              {vigente && run!.failed && <p className="mb-3 text-xs text-muted">{run!.state ? "La respuesta de la IA no salió." : "La IA no preparó una respuesta."} {user.role === "ADMIN" && run!.reason}</p>}
              <SocialReplyForm
                key={selected.id}
                propuesta={vigente && run!.proposed && run!.state !== "PASA" ? { runId: run!.id, texto: run!.proposed, motivo: run!.reason } : null}
                conversationId={selected.id}
                quick={quick}
                name={selected.participantName ?? selected.participantUsername}
                inboxUrl={selected.inboxLink ?? inboxUrl}
                charlaDirecta={Boolean(selected.inboxLink)}
                porSuite={porSuite}
                motivoSuite={replyable ? "Messenger se contesta desde Business Suite: Meta no permite enviar desde el CRM." : PLAZO_VENCIDO}
              />
              {replyable && !porSuite && <p className="text-xs text-muted">Podés responder desde acá por {tiempoRestante(selected)} más.</p>}
            </div>
          </Card>
        ) : (
          <Card className="hidden lg:block">
            <EmptyState title="Elegí una conversación" description="Acá vas a ver los mensajes y la respuesta que propone la IA." />
          </Card>
        )}
      </div>
    </>
  );
}
