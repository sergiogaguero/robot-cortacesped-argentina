import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardBody, CardHeader, LeadStatusBadge, LinkButton, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/panel/action-form";
import { ContactButtons } from "@/components/panel/contact-buttons";
import { FollowUpForm } from "@/components/panel/follow-up-form";
import { DeleteLeadForm, LeadEditForm } from "@/components/panel/lead-forms";
import { WhatsAppQuickReply } from "@/components/panel/quick-replies";
import { arDay } from "@/lib/admin/period";
import { getQuickReplyData } from "@/lib/quick-replies-server";
import { ActivityForm, AssignForm, StatusForm } from "@/components/panel/crm-forms";
import { Timeline } from "@/components/panel/timeline";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL, SOCIAL_PLATFORM_LABEL, timeAgo } from "@/lib/format";
import { firstName } from "@/lib/panel/common";
import { addLeadActivity, assignLead, convertLead, updateLeadStatus } from "@/lib/panel/leads";
import { listActivities, listSellers } from "@/lib/panel/queries";
import { chatHref } from "@/lib/panel/social-search";
import { getSettings } from "@/lib/settings";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const l = await db.lead.findUnique({ where: { id }, select: { name: true } });
  return { title: `${l?.name ?? "Lead"} · Leads` };
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-fg">{children || <span className="text-muted">—</span>}</dd>
    </div>
  );
}

export default async function LeadDetailPage({ params }: Props) {
  const user = await requireStaff();
  const { id } = await params;
  const lead = await db.lead.findUnique({
    where: { id },
    include: {
      customer: { select: { id: true, name: true, _count: { select: { orders: true } } } },
      assignedTo: { select: { name: true } },
      // Chat de Instagram / Messenger del que salió el lead, con sus últimos mensajes.
      socialConversation: { select: { id: true, platform: true, messages: { orderBy: { createdAt: "desc" }, take: 6, select: { id: true, direction: true, text: true, createdAt: true } } } },
    },
  });
  if (!lead) notFound();
  const [settings, sellers, activities, quickData] = await Promise.all([getSettings(), listSellers(), listActivities([{ leadId: lead.id }]), getQuickReplyData()]);
  const quick = { ...quickData, seller: user.name };
  const store = settings.store.name;
  const displayName = lead.name ?? lead.email ?? lead.phone ?? "Sin nombre";

  return (
    <>
      <div className="mb-3 text-sm">
        <Link href="/panel/leads" className="text-muted hover:text-fg">
          ← Leads
        </Link>
      </div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {displayName} <LeadStatusBadge status={lead.status} />
          </span>
        }
        description={`${LEAD_SOURCE_LABEL[lead.source]} · Recibido el ${formatDate(lead.createdAt, true)} (${timeAgo(lead.createdAt)})${lead.assignedTo ? ` · Asignado a ${lead.assignedTo.name}` : " · Sin asignar"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ContactButtons
              phone={lead.phone}
              email={lead.email}
              chatHref={chatHref(lead.socialConversation)}
              mailSubject={`Tu consulta en ${store}`}
              waText={`Hola ${firstName(lead.name)}, te escribimos de ${store} por tu consulta${lead.productInterest ? ` sobre ${lead.productInterest}` : ""}.`}
            />
            {lead.phone && <WhatsAppQuickReply data={quick} phone={lead.phone} name={lead.name} />}
            <LinkButton href={`/panel/pedidos/nuevo?lead=${lead.id}`} size="sm">
              Crear pedido
            </LinkButton>
          </div>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          {lead.socialConversation && (
            <Card>
              <CardHeader
                title={`Chat de ${SOCIAL_PLATFORM_LABEL[lead.socialConversation.platform] ?? "redes"}`}
                description="Últimos mensajes de la conversación."
                actions={
                  <LinkButton href={chatHref(lead.socialConversation)!} size="sm">
                    💬 Abrir el chat
                  </LinkButton>
                }
              />
              <CardBody>
                {lead.socialConversation.messages.length === 0 ? (
                  <p className="text-sm text-muted">Todavía no hay mensajes.</p>
                ) : (
                  <ul className="space-y-2">
                    {[...lead.socialConversation.messages].reverse().map((m) => (
                      <li key={m.id} className={m.direction === "INBOUND" ? "flex justify-start" : "flex justify-end"}>
                        <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-[var(--radius-sm)] px-3 py-2 text-sm ${m.direction === "INBOUND" ? "bg-surface-2 text-fg" : "bg-primary-soft text-fg"}`}>
                          {m.text?.trim() || "(adjunto)"}
                          <div className="mt-1 text-[11px] text-muted">
                            {m.direction === "INBOUND" ? "Cliente" : "Tienda"} · {timeAgo(m.createdAt)}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title="Datos del lead" />
            <CardBody>
              <div className="mb-3">
                <LeadEditForm
                  lead={{ id: lead.id, name: lead.name, email: lead.email, phone: lead.phone, productInterest: lead.productInterest, campaign: lead.campaign, message: lead.message }}
                />
              </div>
              <dl>
                <Row label="Nombre">{lead.name}</Row>
                <Row label="Email">
                  {lead.email && (
                    <a href={`mailto:${lead.email}`} className="text-primary hover:underline">
                      {lead.email}
                    </a>
                  )}
                </Row>
                <Row label="Teléfono">
                  {lead.phone && (
                    <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className="text-primary hover:underline">
                      {lead.phone}
                    </a>
                  )}
                </Row>
                <Row label="Interés">{lead.productInterest}</Row>
                <Row label="Origen">{LEAD_SOURCE_LABEL[lead.source]}</Row>
                {lead.campaign && <Row label="Campaña">{lead.campaign}</Row>}
                {lead.adName && <Row label="Anuncio">{lead.adName}</Row>}
                {lead.formName && <Row label="Formulario">{lead.formName}</Row>}
                <Row label="Primer contacto">{lead.contactedAt ? formatDate(lead.contactedAt, true) : "Sin contactar"}</Row>
              </dl>
              {lead.message && (
                <div className="mt-3 rounded-[var(--radius-sm)] bg-surface-2 p-3 text-sm whitespace-pre-wrap">
                  <p className="mb-1 text-xs font-semibold text-muted">Mensaje / respuestas del formulario</p>
                  {lead.message}
                </div>
              )}
              {lead.raw != null && (
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer text-muted hover:text-fg">Datos originales ({lead.source === "META_LEAD_ADS" ? "Meta" : "importación"})</summary>
                  <pre className="mt-2 max-h-96 overflow-auto rounded-[var(--radius-sm)] bg-surface-2 p-3 text-xs">{JSON.stringify(lead.raw, null, 2)}</pre>
                </details>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Historial" />
            <CardBody>
              <Timeline activities={activities} />
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Cliente" />
            <CardBody>
              {lead.customer ? (
                <div className="space-y-3 text-sm">
                  <p>
                    Vinculado a{" "}
                    <Link href={`/panel/clientes/${lead.customer.id}`} className="font-semibold text-primary hover:underline">
                      {lead.customer.name}
                    </Link>{" "}
                    <span className="text-muted">
                      ({lead.customer._count.orders} {lead.customer._count.orders === 1 ? "pedido" : "pedidos"})
                    </span>
                  </p>
                  <LinkButton href={`/panel/clientes/${lead.customer.id}`} variant="outline" size="sm">
                    Ver ficha del cliente
                  </LinkButton>
                </div>
              ) : (
                <ActionForm action={convertLead} className="space-y-3">
                  <p className="text-sm text-muted">Creá la ficha de cliente con los datos de este lead para seguirlo en el CRM.</p>
                  <input type="hidden" name="leadId" value={lead.id} />
                  <SubmitButton size="sm" pendingText="Convirtiendo…">
                    Convertir en cliente
                  </SubmitButton>
                </ActionForm>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader
              title="Próximo contacto"
              description={lead.nextFollowUpAt ? `Agendado: ${formatDate(lead.nextFollowUpAt)}${lead.nextFollowUpNote ? ` — ${lead.nextFollowUpNote}` : ""}` : "Aparece en la lista Hoy el día elegido."}
            />
            <CardBody>
              <FollowUpForm entity="lead" id={lead.id} current={lead.nextFollowUpAt ? arDay(lead.nextFollowUpAt) : null} note={lead.nextFollowUpNote} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Estado" />
            <CardBody>
              <StatusForm
                action={updateLeadStatus}
                idName="leadId"
                idValue={lead.id}
                current={lead.status}
                options={Object.entries(LEAD_STATUS_LABEL).map(([value, label]) => ({ value, label }))}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Vendedor asignado" />
            <CardBody>
              <AssignForm action={assignLead} idName="leadId" idValue={lead.id} current={lead.assignedToId} sellers={sellers} meId={user.id} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Nota o contacto" description="El primer contacto marca el lead como contactado." />
            <CardBody>
              <ActivityForm action={addLeadActivity} idName="leadId" idValue={lead.id} />
            </CardBody>
          </Card>
          {user.role === "ADMIN" && (
            <Card>
              <CardHeader title="Borrar lead" description="Solo administradores." />
              <CardBody>
                <DeleteLeadForm leadId={lead.id} />
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
