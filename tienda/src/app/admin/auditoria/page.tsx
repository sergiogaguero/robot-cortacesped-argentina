import type { Prisma } from "@prisma/client";
import { Button, Card, EmptyState, Field, LinkButton, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import { Pager } from "@/components/admin/pager";
import { db } from "@/lib/db";
import { formatDate, orderCode } from "@/lib/format";

export const metadata = { title: "Auditoría" };

const PER_PAGE = 50;

/** Nombres legibles de entidades y acciones conocidas. Las desconocidas se muestran tal cual. */
const ENTITY_LABEL: Record<string, string> = {
  settings: "Configuración",
  Order: "Pedido",
  Lead: "Lead",
  Customer: "Cliente",
  Product: "Producto",
  Category: "Categoría",
  Coupon: "Cupón",
  ShippingZone: "Zona de envío",
  User: "Usuario",
};

const VERB_LABEL: Record<string, string> = {
  create: "Creó",
  update: "Editó",
  delete: "Borró",
  status: "Cambió el estado",
  assign: "Asignó",
  convert: "Convirtió",
  import: "Importó",
  email: "Envió un email",
  archive: "Archivó",
  duplicate: "Duplicó",
  reset_password: "Restableció la contraseña",
  test_email: "Envió un email de prueba",
  meta_sync: "Sincronizó con Meta",
  upload: "Subió imágenes",
  reorder: "Reordenó imágenes",
  alt: "Editó textos alternativos",
  url: "Agregó imagen por URL",
};

function actionLabel(action: string) {
  const verb = action.split(".").pop() ?? action;
  return VERB_LABEL[verb] ?? action;
}

type SP = { usuario?: string; entidad?: string; pagina?: string };

export default async function AuditPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.pagina) || 1);
  const where: Prisma.AuditLogWhereInput = {
    ...(sp.usuario === "sistema" ? { userId: null } : sp.usuario ? { userId: sp.usuario } : {}),
    ...(sp.entidad ? { entity: sp.entidad } : {}),
  };
  const [logs, total, entities, actors] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { user: { select: { name: true, email: true } } },
    }),
    db.auditLog.count({ where }),
    db.auditLog.groupBy({ by: ["entity"], _count: { _all: true }, orderBy: { entity: "asc" } }),
    db.user.findMany({ where: { auditLogs: { some: {} } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  // Para mostrar el número de pedido en vez del id
  const orderIds = logs.filter((l) => l.entity === "Order" && l.entityId).map((l) => l.entityId!);
  const orders = orderIds.length ? await db.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, number: true } }) : [];
  const orderNumber = new Map(orders.map((o) => [o.id, o.number]));

  return (
    <>
      <PageHeader title="Auditoría" description="Registro de los cambios hechos desde el panel: quién, qué y cuándo." />

      <Card>
        <form action="/admin/auditoria" className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
          <Field label="Usuario" htmlFor="usuario" className="min-w-48">
            <Select id="usuario" name="usuario" defaultValue={sp.usuario ?? ""}>
              <option value="">Todos</option>
              <option value="sistema">Sistema / automático</option>
              {actors.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Entidad" htmlFor="entidad" className="min-w-48">
            <Select id="entidad" name="entidad" defaultValue={sp.entidad ?? ""}>
              <option value="">Todas</option>
              {entities.map((e) => (
                <option key={e.entity} value={e.entity}>
                  {ENTITY_LABEL[e.entity] ?? e.entity} ({e._count._all})
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
          {(sp.usuario || sp.entidad) && (
            <LinkButton href="/admin/auditoria" variant="ghost">
              Limpiar
            </LinkButton>
          )}
          <p className="ml-auto self-center text-sm text-muted">{total.toLocaleString("es-AR")} registros</p>
        </form>

        {logs.length === 0 ? (
          <EmptyState title="No hay registros" description="Cuando alguien cambie algo desde el panel, va a aparecer acá." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Fecha</Th>
                <Th>Usuario</Th>
                <Th>Acción</Th>
                <Th>Entidad</Th>
                <Th>Detalle</Th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => {
                const num = l.entityId ? orderNumber.get(l.entityId) : undefined;
                return (
                  <tr key={l.id} className="align-top">
                    <Td className="whitespace-nowrap text-xs tabular-nums">{formatDate(l.createdAt, true)}</Td>
                    <Td className="text-sm">
                      {l.user ? (
                        <>
                          {l.user.name}
                          <span className="block text-xs text-muted">{l.user.email}</span>
                        </>
                      ) : (
                        <span className="text-muted">Sistema</span>
                      )}
                    </Td>
                    <Td className="text-sm">
                      {actionLabel(l.action)}
                      <span className="block font-mono text-xs text-muted">{l.action}</span>
                    </Td>
                    <Td className="text-sm">
                      {ENTITY_LABEL[l.entity] ?? l.entity}
                      {l.entityId && <span className="block font-mono text-xs text-muted">{num ? orderCode(num) : l.entityId}</span>}
                    </Td>
                    <Td className="max-w-md">
                      {l.data == null ? (
                        <span className="text-xs text-muted">—</span>
                      ) : (
                        <details>
                          <summary className="cursor-pointer text-xs font-medium text-primary">Ver datos</summary>
                          <pre className="mt-2 max-h-72 overflow-auto rounded-[var(--radius-sm)] bg-surface-2 p-3 text-xs whitespace-pre-wrap break-all text-fg">{JSON.stringify(l.data, null, 2)}</pre>
                        </details>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        <Pager page={page} pages={Math.ceil(total / PER_PAGE)} basePath="/admin/auditoria" params={{ usuario: sp.usuario, entidad: sp.entidad }} />
      </Card>
    </>
  );
}
