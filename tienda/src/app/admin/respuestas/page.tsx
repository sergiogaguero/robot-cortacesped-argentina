import { Badge, Card, CardBody, CardHeader, Checkbox, Field, Input, PageHeader, Textarea } from "@/components/ui";
import { ActionForm } from "@/components/admin/action-form";
import { deleteQuickReply, saveQuickReply } from "@/lib/admin/quick-reply-actions";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { QUICK_REPLY_VARIABLES, renderQuickReply } from "@/lib/quick-replies";
import { ensureDefaultQuickReplies, getQuickReplyData } from "@/lib/quick-replies-server";

export const metadata = { title: "Respuestas rápidas" };

export default async function QuickRepliesPage() {
  const user = await requireAdmin();
  await ensureDefaultQuickReplies();
  const [replies, { ctx }] = await Promise.all([db.quickReply.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }), getQuickReplyData()]);

  return (
    <>
      <PageHeader
        title="Respuestas rápidas"
        description="Textos listos para usar con un clic en Mensajes de redes, Comentarios (pública o por privado) y WhatsApp desde la ficha del lead o pedido. Los precios salen del catálogo con la cotización del día."
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          {replies.map((r) => (
            <Card key={r.id}>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    {r.title} {!r.active && <Badge>Desactivada</Badge>}
                  </span>
                }
                actions={
                  <ActionForm action={deleteQuickReply} inline submitLabel="Eliminar" pendingLabel="…" submitVariant="ghost" confirm={`¿Eliminar la respuesta "${r.title}"?`}>
                    <input type="hidden" name="id" value={r.id} />
                  </ActionForm>
                }
              />
              <CardBody>
                <ActionForm action={saveQuickReply} submitSize="sm">
                  <input type="hidden" name="id" value={r.id} />
                  <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
                    <Field label="Título" htmlFor={`t-${r.id}`}>
                      <Input id={`t-${r.id}`} name="title" defaultValue={r.title} maxLength={60} required />
                    </Field>
                    <Field label="Orden" htmlFor={`o-${r.id}`}>
                      <Input id={`o-${r.id}`} name="sortOrder" type="number" defaultValue={r.sortOrder} />
                    </Field>
                  </div>
                  <Field label="Texto" htmlFor={`b-${r.id}`}>
                    <Textarea id={`b-${r.id}`} name="body" defaultValue={r.body} rows={5} maxLength={1000} required />
                  </Field>
                  <Checkbox name="active" defaultChecked={r.active} label="Activa" />
                  <details className="text-sm">
                    <summary className="cursor-pointer text-muted hover:text-fg">Vista previa (para “Ana”)</summary>
                    <p className="mt-2 rounded-[var(--radius-sm)] bg-surface-2 p-3 whitespace-pre-wrap">{renderQuickReply(r.body, ctx, { name: "Ana", seller: user.name })}</p>
                  </details>
                </ActionForm>
              </CardBody>
            </Card>
          ))}

          <Card>
            <CardHeader title="Nueva respuesta" />
            <CardBody>
              <ActionForm action={saveQuickReply} submitLabel="Crear respuesta" resetOnSuccess>
                <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
                  <Field label="Título" htmlFor="new-title">
                    <Input id="new-title" name="title" maxLength={60} placeholder="Ej. Cuotas" required />
                  </Field>
                  <Field label="Orden" htmlFor="new-order">
                    <Input id="new-order" name="sortOrder" type="number" defaultValue={(replies.at(-1)?.sortOrder ?? 0) + 10} />
                  </Field>
                </div>
                <Field label="Texto" htmlFor="new-body">
                  <Textarea id="new-body" name="body" rows={5} maxLength={1000} placeholder="¡Hola {nombre}! El V1000 está {precio:v1000}…" required />
                </Field>
              </ActionForm>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Variables" description="Se reemplazan solas al usar la respuesta." />
            <CardBody>
              <dl className="space-y-2 text-sm">
                {QUICK_REPLY_VARIABLES.map(([v, label]) => (
                  <div key={v}>
                    <dt className="font-mono text-xs text-primary">{v}</dt>
                    <dd className="text-muted">{label}</dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Modelos (slug → precio)" description="Para usar en {precio:slug} y {link:slug}." />
            <CardBody>
              <ul className="space-y-1 text-sm">
                {ctx.products.map((p) => (
                  <li key={p.slug}>
                    <span className="font-mono text-xs text-primary">{p.slug}</span> <span className="text-muted">· {p.name}: {p.price ?? "sin precio"}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
