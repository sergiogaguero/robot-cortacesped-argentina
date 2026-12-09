import Link from "next/link";
import type { LeadSource, LeadStatus, Prisma } from "@prisma/client";
import { Badge, Button, Card, Checkbox, EmptyState, ExternalButton, Input, LeadStatusBadge, LinkButton, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import { FilterTabs, Pagination } from "@/components/panel/pagination";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL, timeAgo } from "@/lib/format";
import { sp } from "@/lib/panel/common";
import { listSellers, phoneDigitIds } from "@/lib/panel/queries";
import { leadRowClass } from "@/lib/panel/row-tone";
import { chatHref } from "@/lib/panel/social-search";
import { ClickableRow, LeadsBulkForm, SelectAllCheckbox } from "@/components/panel/lead-forms";

export const metadata = { title: "Leads · Panel" };

const PER_PAGE = 25;
const STATUSES = Object.keys(LEAD_STATUS_LABEL);
const SOURCES = Object.keys(LEAD_SOURCE_LABEL);

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaff();
  const params = await searchParams;
  const status = STATUSES.includes(sp(params, "estado").toUpperCase()) ? sp(params, "estado").toUpperCase() : "";
  const source = SOURCES.includes(sp(params, "origen").toUpperCase()) ? sp(params, "origen").toUpperCase() : "";
  const q = sp(params, "q").slice(0, 100);
  const mine = sp(params, "mios") === "1";
  const page = Math.max(1, Number.parseInt(sp(params, "pagina") || "1", 10) || 1);

  const and: Prisma.LeadWhereInput[] = [];
  if (source) and.push({ source: source as LeadSource });
  if (mine) and.push({ assignedToId: user.id });
  if (q) {
    const ids = await phoneDigitIds("Lead", q);
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
        { campaign: { contains: q, mode: "insensitive" } },
        { productInterest: { contains: q, mode: "insensitive" } },
        ...(ids.length ? [{ id: { in: ids } }] : []),
      ],
    });
  }
  const base: Prisma.LeadWhereInput = and.length ? { AND: and } : {};
  const where: Prisma.LeadWhereInput = status ? { AND: [base, { status: status as LeadStatus }] } : base;

  const [counts, total, leads, sellers] = await Promise.all([
    db.lead.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
    db.lead.count({ where }),
    db.lead.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { assignedTo: { select: { name: true } }, customer: { select: { id: true, name: true } }, socialConversation: { select: { id: true } } },
    }),
    listSellers(),
  ]);
  const countBy = Object.fromEntries(counts.map((c) => [c.status, c._count._all]));
  const qs = (o: { status?: string; page?: number }) => {
    const u = new URLSearchParams();
    const st = o.status ?? status;
    if (st) u.set("estado", st);
    if (source) u.set("origen", source);
    if (q) u.set("q", q);
    if (mine) u.set("mios", "1");
    if ((o.page ?? 1) > 1) u.set("pagina", String(o.page));
    const s = u.toString();
    return `/panel/leads${s ? `?${s}` : ""}`;
  };
  const tabs = [
    { key: "", label: "Todos", count: counts.reduce((s, c) => s + c._count._all, 0), href: qs({ status: "" }), active: !status },
    ...STATUSES.map((s) => ({ key: s, label: LEAD_STATUS_LABEL[s], count: countBy[s] ?? 0, href: qs({ status: s }), active: status === s })),
  ];

  return (
    <>
      <PageHeader
        title="Leads"
        description="Consultas de Meta Lead Ads, formulario web, WhatsApp e Instagram."
        actions={
          <>
            {user.role === "ADMIN" && (
              <ExternalButton href="/panel/leads/export" variant="outline" size="sm" title="Descargar todos los leads en una planilla">
                Exportar
              </ExternalButton>
            )}
            <LinkButton href="/panel/leads/importar" variant="outline" size="sm">
              Importar / sincronizar
            </LinkButton>
            <LinkButton href="/panel/leads/nuevo" size="sm">
              + Nuevo lead
            </LinkButton>
          </>
        }
      />
      <FilterTabs tabs={tabs} />
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          {status && <input type="hidden" name="estado" value={status} />}
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-muted">
              Buscar
            </label>
            <Input id="q" name="q" defaultValue={q} placeholder="Nombre, email, teléfono, campaña o producto" />
          </div>
          <div>
            <label htmlFor="origen" className="mb-1 block text-xs font-medium text-muted">
              Origen
            </label>
            <Select id="origen" name="origen" defaultValue={source} className="w-48">
              <option value="">Todos</option>
              {SOURCES.map((s) => (
                <option key={s} value={s}>
                  {LEAD_SOURCE_LABEL[s]}
                </option>
              ))}
            </Select>
          </div>
          <Checkbox name="mios" value="1" defaultChecked={mine} label="Asignados a mí" className="h-10 items-center" />
          <Button type="submit" variant="secondary">
            Filtrar
          </Button>
          {(q || source || mine) && (
            <LinkButton href={status ? `/panel/leads?estado=${status}` : "/panel/leads"} variant="ghost">
              Limpiar
            </LinkButton>
          )}
        </form>
        {leads.length === 0 ? (
          <EmptyState title="No hay leads" description={q || source || status || mine ? "Probá con otros filtros." : "Los leads de Meta y del formulario web aparecen acá."} />
        ) : (
          <LeadsBulkForm
            formId="leads-bulk"
            sellers={sellers}
            meId={user.id}
            isAdmin={user.role === "ADMIN"}
            statuses={STATUSES.map((s) => ({ value: s, label: LEAD_STATUS_LABEL[s] }))}
          >
          <Table>
            <thead>
              <tr>
                <Th className="w-8">
                  <SelectAllCheckbox formId="leads-bulk" />
                </Th>
                <Th className="hidden md:table-cell">Fecha</Th>
                <Th>Nombre</Th>
                <Th className="hidden md:table-cell">Contacto</Th>
                <Th className="hidden md:table-cell">Origen</Th>
                <Th className="hidden md:table-cell">Interés</Th>
                <Th>Estado</Th>
                <Th className="hidden md:table-cell">Asignado</Th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <ClickableRow key={l.id} href={`/panel/leads/${l.id}`} className={leadRowClass(l.status) || "hover:bg-surface-2"}>
                  <Td className="w-8">
                    <input type="checkbox" name="ids" value={l.id} aria-label={`Elegir ${l.name ?? "lead"}`} className="h-4 w-4 accent-[var(--color-primary)]" />
                  </Td>
                  <Td className="whitespace-nowrap hidden md:table-cell">
                    <div>{formatDate(l.createdAt)}</div>
                    <div className="text-xs text-muted">{timeAgo(l.createdAt)}</div>
                  </Td>
                  <Td>
                    <Link href={`/panel/leads/${l.id}`} className="font-medium text-fg hover:text-primary">
                      {l.name ?? l.email ?? l.phone ?? "Sin nombre"}
                    </Link>
                    <div className="text-xs text-muted md:hidden">{LEAD_SOURCE_LABEL[l.source]} · {timeAgo(l.createdAt)}</div>
                    {l.customer && (
                      <div className="text-xs">
                        <Badge tone="success">Cliente</Badge>
                      </div>
                    )}
                    {l.socialConversation && (
                      <div className="mt-0.5 text-xs">
                        <Link href={chatHref(l.socialConversation)!} className="text-primary underline" title="Abrir la conversación en Mensajes de redes">
                          💬 Ir al chat
                        </Link>
                      </div>
                    )}
                  </Td>
                  <Td className="text-xs hidden md:table-cell">
                    <div className="max-w-52 truncate">{l.email ?? "—"}</div>
                    <div className="text-muted">{l.phone ?? ""}</div>
                  </Td>
                  <Td className="text-xs hidden md:table-cell">
                    {LEAD_SOURCE_LABEL[l.source]}
                    {(l.campaign || l.formName) && <div className="max-w-48 truncate text-muted">{l.campaign ?? l.formName}</div>}
                  </Td>
                  <Td className="max-w-48 truncate text-xs hidden md:table-cell">{l.productInterest ?? "—"}</Td>
                  <Td>
                    <LeadStatusBadge status={l.status} />
                  </Td>
                  <Td className="text-xs whitespace-nowrap hidden md:table-cell">{l.assignedTo?.name ?? <span className="text-muted">Sin asignar</span>}</Td>
                </ClickableRow>
              ))}
            </tbody>
          </Table>
          </LeadsBulkForm>
        )}
        <Pagination page={page} total={total} perPage={PER_PAGE} href={(p) => qs({ page: p })} />
      </Card>
    </>
  );
}
