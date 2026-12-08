import type { Prisma, SocialPlatform } from "@prisma/client";
import { Alert, Badge, Button, Card, EmptyState, Input, LinkButton, PageHeader } from "@/components/ui";
import { FilterTabs, Pagination } from "@/components/panel/pagination";
import { CommentActions, PollCommentsButton } from "@/components/panel/social-forms";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, SOCIAL_PLATFORM_LABEL, timeAgo } from "@/lib/format";
import { sp } from "@/lib/panel/common";
import { cleanQuery, commentSearchWhere } from "@/lib/panel/social-search";
import { getSettings } from "@/lib/settings";
import { syncRecentCommentsIfStale } from "@/lib/social-comments-sync";
import { canPrivateReply } from "@/lib/social-parse";
import { getQuickReplyData } from "@/lib/quick-replies-server";

export const metadata = { title: "Comentarios · Panel" };
export const maxDuration = 60;

const PER_PAGE = 30;
const PLATFORMS = ["INSTAGRAM", "FACEBOOK"];

export default async function CommentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaff();
  const params = await searchParams;
  const view = ["atendidos", "todos"].includes(sp(params, "ver")) ? sp(params, "ver") : "pendientes";
  const platform = PLATFORMS.includes(sp(params, "red").toUpperCase()) ? sp(params, "red").toUpperCase() : "";
  const q = cleanQuery(sp(params, "q"));
  const page = Math.max(1, Number.parseInt(sp(params, "pagina") || "1", 10) || 1);
  const settings = await getSettings();
  // Meta no manda el webhook de comentarios de Instagram sin acceso avanzado: se buscan por API (cada 10 min como máximo).
  if (settings.integrations.social.enabled) {
    await Promise.race([syncRecentCommentsIfStale().catch(() => null), new Promise((r) => setTimeout(r, 8000))]);
  }

  const base: Prisma.SocialCommentWhereInput = { isOwn: false, ...(platform ? { platform: platform as SocialPlatform } : {}), ...commentSearchWhere(q) };
  const where: Prisma.SocialCommentWhereInput = view === "todos" ? base : { ...base, handled: view === "atendidos" };
  const [pending, done, total, comments] = await Promise.all([
    db.socialComment.count({ where: { ...base, handled: false } }),
    db.socialComment.count({ where: { ...base, handled: true } }),
    db.socialComment.count({ where }),
    db.socialComment.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE }),
  ]);
  // Respuestas (nuestras o de otros) para mostrar debajo de cada comentario.
  const replies = comments.length
    ? await db.socialComment.findMany({ where: { parentExternalId: { in: comments.map((c) => c.externalId) } }, orderBy: { createdAt: "asc" } })
    : [];
  const repliesOf = (externalId: string) => replies.filter((r) => r.parentExternalId === externalId);
  const quick = { ...(await getQuickReplyData()), seller: user.name };

  const qs = (o: { ver?: string; red?: string; page?: number }) => {
    const u = new URLSearchParams();
    const v = o.ver ?? view;
    if (v !== "pendientes") u.set("ver", v);
    const r = o.red ?? platform;
    if (r) u.set("red", r.toLowerCase());
    if (q) u.set("q", q);
    if ((o.page ?? 1) > 1) u.set("pagina", String(o.page));
    const s = u.toString();
    return `/panel/comentarios${s ? `?${s}` : ""}`;
  };
  const tabs = [
    { key: "pendientes", label: "Pendientes", count: pending, href: qs({ ver: "pendientes" }), active: view === "pendientes" },
    { key: "atendidos", label: "Atendidos", count: done, href: qs({ ver: "atendidos" }), active: view === "atendidos" },
    { key: "todos", label: "Todos", count: pending + done, href: qs({ ver: "todos" }), active: view === "todos" },
  ];

  return (
    <>
      <PageHeader
        title="Comentarios"
        description="Comentarios en las publicaciones de Instagram y Facebook. Responder desde acá publica la respuesta con la cuenta de la tienda."
        actions={
          <>
            <LinkButton href={qs({ red: "" })} variant={platform ? "outline" : "primary"} size="sm">
              Todas
            </LinkButton>
            {PLATFORMS.map((p) => (
              <LinkButton key={p} href={qs({ red: p })} variant={platform === p ? "primary" : "outline"} size="sm">
                {SOCIAL_PLATFORM_LABEL[p]}
              </LinkButton>
            ))}
            <PollCommentsButton />
            <LinkButton href="/panel/redes" variant="outline" size="sm">
              Mensajes
            </LinkButton>
          </>
        }
      />
      {!settings.integrations.social.enabled && (
        <Alert tone="warning" className="mb-4">
          La integración de redes está apagada: no entran comentarios nuevos. Se activa en Admin → Configuración → Integraciones.
        </Alert>
      )}
      <FilterTabs tabs={tabs} />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
        {view !== "pendientes" && <input type="hidden" name="ver" value={view} />}
        {platform && <input type="hidden" name="red" value={platform.toLowerCase()} />}
        <div className="min-w-56 flex-1 sm:max-w-md">
          <label htmlFor="q" className="mb-1 block text-xs font-medium text-muted">
            Buscar
          </label>
          <Input id="q" name="q" type="search" defaultValue={q} placeholder="Autor, texto del comentario o de la publicación" />
        </div>
        <Button type="submit" variant="outline">
          Buscar
        </Button>
        {q && (
          <LinkButton href={`/panel/comentarios?${new URLSearchParams({ ...(view !== "pendientes" ? { ver: view } : {}), ...(platform ? { red: platform.toLowerCase() } : {}) })}`} variant="ghost">
            Limpiar
          </LinkButton>
        )}
      </form>
      <Card>
        {comments.length === 0 ? (
          <EmptyState title={view === "pendientes" ? "No hay comentarios pendientes" : "No hay comentarios"} description={q ? `Nada coincide con “${q}”.` : "Los comentarios nuevos en tus publicaciones aparecen acá."} />
        ) : (
          <ul className="divide-y divide-line">
            {comments.map((c) => (
              <li key={c.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <Badge tone={c.platform === "INSTAGRAM" ? "accent" : "info"}>{SOCIAL_PLATFORM_LABEL[c.platform]}</Badge>
                  <span className="font-semibold text-fg">
                    {c.platform === "INSTAGRAM" && c.authorName ? `@${c.authorName}` : (c.authorName ?? "Usuario")}
                  </span>
                  <span title={formatDate(c.createdAt, true)}>{timeAgo(c.createdAt)}</span>
                  {c.parentExternalId && <Badge>Respuesta a otro comentario</Badge>}
                  {c.handled ? <Badge tone="success">{c.repliedAt ? "Respondido" : c.privateRepliedAt ? "Respondido por privado" : "Atendido"}</Badge> : <Badge tone="warning">Pendiente</Badge>}
                  {c.privateRepliedAt && c.repliedAt && <Badge tone="info">También por privado</Badge>}
                </div>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-fg">{c.text ?? "(sin texto)"}</p>
                {(c.mediaPermalink || c.mediaCaption) && (
                  <p className="mt-1 max-w-2xl truncate text-xs text-muted">
                    En:{" "}
                    {c.mediaPermalink ? (
                      <a href={c.mediaPermalink} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                        {c.mediaCaption?.slice(0, 90) || "ver publicación"}
                      </a>
                    ) : (
                      c.mediaCaption?.slice(0, 90)
                    )}
                  </p>
                )}
                {repliesOf(c.externalId).length > 0 && (
                  <ul className="mt-2 space-y-1 border-l-2 border-line pl-3">
                    {repliesOf(c.externalId).map((r) => (
                      <li key={r.id} className="text-xs">
                        <span className="font-semibold text-fg">{r.isOwn ? `Tienda${r.authorName ? ` (${r.authorName})` : ""}` : (r.authorName ?? "Usuario")}:</span>{" "}
                        <span className="text-fg">{r.text}</span> <span className="text-muted">· {timeAgo(r.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <CommentActions commentId={c.id} handled={c.handled} canPrivate={canPrivateReply(c)} quick={quick} name={c.authorName} />
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} total={total} perPage={PER_PAGE} href={(p) => qs({ page: p })} />
      </Card>
    </>
  );
}
