import Link from "next/link";
import { Button, Card, Checkbox, EmptyState, ExternalButton, Input, LinkButton, OrderStatusBadge, PageHeader, Table, Td, Th } from "@/components/ui";
import { FilterTabs, Pagination } from "@/components/panel/pagination";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, ORDER_STATUS_LABEL, ORDER_STATUSES, orderCode, PAYMENT_METHOD_LABEL, timeAgo } from "@/lib/format";
import { orderRowClass } from "@/lib/panel/row-tone";
import { formatMoney, type Currency } from "@/lib/pricing";
import { orderFiltersQuery, orderWhere, parseOrderFilters, withStatus } from "@/lib/panel/queries";

export const metadata = { title: "Pedidos · Panel" };

const PER_PAGE = 25;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireStaff();
  const f = parseOrderFilters(await searchParams);
  const base = await orderWhere(f, user.id);
  const where = withStatus(base, f.status);

  const [counts, total, orders] = await Promise.all([
    db.order.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
    db.order.count({ where }),
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * PER_PAGE,
      take: PER_PAGE,
      select: {
        id: true,
        number: true,
        createdAt: true,
        name: true,
        email: true,
        phone: true,
        city: true,
        province: true,
        total: true,
        totalARS: true,
        currency: true,
        paymentMethod: true,
        status: true,
        regretAt: true,
        assignedTo: { select: { name: true } },
        _count: { select: { items: true } },
      },
    }),
  ]);
  const countBy = Object.fromEntries(counts.map((c) => [c.status, c._count._all]));
  const all = counts.reduce((s, c) => s + c._count._all, 0);
  const tabs = [
    { key: "", label: "Todos", count: all, href: `/panel/pedidos${orderFiltersQuery(f, { status: "", page: 1 })}`, active: !f.status },
    ...ORDER_STATUSES.map((s) => ({
      key: s,
      label: ORDER_STATUS_LABEL[s],
      count: countBy[s] ?? 0,
      href: `/panel/pedidos${orderFiltersQuery(f, { status: s, page: 1 })}`,
      active: f.status === s,
    })),
  ];
  const hasFilters = Boolean(f.q || f.mine || f.from || f.to);

  return (
    <>
      <PageHeader
        title="Pedidos"
        description="Solicitudes de compra de la tienda. Contactá al comprador para cerrar la venta."
        actions={
          <>
          <LinkButton href="/panel/pedidos/nuevo" size="sm">
            + Nuevo pedido
          </LinkButton>
          <ExternalButton href={`/panel/pedidos/export${orderFiltersQuery(f, { page: 1 })}`} variant="outline" size="sm">
            Exportar CSV
          </ExternalButton>
          </>
        }
      />

      <FilterTabs tabs={tabs} />

      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          {f.status && <input type="hidden" name="estado" value={f.status} />}
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-muted">
              Buscar
            </label>
            <Input id="q" name="q" defaultValue={f.q} placeholder="Nombre, email, teléfono o código (RC-00012)" />
          </div>
          <div>
            <label htmlFor="desde" className="mb-1 block text-xs font-medium text-muted">
              Desde
            </label>
            <Input id="desde" type="date" name="desde" defaultValue={f.from} className="w-40" />
          </div>
          <div>
            <label htmlFor="hasta" className="mb-1 block text-xs font-medium text-muted">
              Hasta
            </label>
            <Input id="hasta" type="date" name="hasta" defaultValue={f.to} className="w-40" />
          </div>
          <Checkbox name="mios" value="1" defaultChecked={f.mine} label="Asignados a mí" className="h-10 items-center" />
          <Button type="submit" variant="secondary">
            Filtrar
          </Button>
          {hasFilters && (
            <LinkButton href={`/panel/pedidos${orderFiltersQuery({ status: f.status })}`} variant="ghost">
              Limpiar
            </LinkButton>
          )}
        </form>

        {orders.length === 0 ? (
          <EmptyState title="No hay pedidos" description={hasFilters || f.status ? "Probá con otros filtros." : "Cuando alguien haga una solicitud de compra va a aparecer acá."} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Código</Th>
                <Th className="hidden md:table-cell">Fecha</Th>
                <Th>Cliente</Th>
                <Th className="hidden md:table-cell">Contacto</Th>
                <Th className="text-right">Total</Th>
                <Th className="hidden md:table-cell">Pago preferido</Th>
                <Th>Estado</Th>
                <Th className="hidden md:table-cell">Asignado</Th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className={orderRowClass(o.status) || "hover:bg-surface-2"}>
                  <Td className="font-semibold whitespace-nowrap">
                    <Link href={`/panel/pedidos/${o.id}`} className="text-primary hover:underline">
                      {orderCode(o.number)}
                    </Link>
                    <div className="text-xs font-normal text-muted md:hidden">{timeAgo(o.createdAt)}</div>
                  </Td>
                  <Td className="whitespace-nowrap hidden md:table-cell">
                    <div>{formatDate(o.createdAt)}</div>
                    <div className="text-xs text-muted">{timeAgo(o.createdAt)}</div>
                  </Td>
                  <Td>
                    <Link href={`/panel/pedidos/${o.id}`} className="font-medium hover:text-primary">
                      {o.name}
                    </Link>
                    <div className="text-xs text-muted">
                      {[o.city, o.province].filter(Boolean).join(", ") || "—"} · {o._count.items} {o._count.items === 1 ? "ítem" : "ítems"}
                    </div>
                  </Td>
                  <Td className="text-xs hidden md:table-cell">
                    <div className="max-w-52 truncate">{o.email}</div>
                    <div className="text-muted">{o.phone}</div>
                  </Td>
                  <Td className="text-right whitespace-nowrap tabular-nums">
                    <div className="font-semibold">{formatMoney(Number(o.total), o.currency as Currency)}</div>
                    {o.currency === "USD" && o.totalARS && <div className="text-xs text-muted">{formatMoney(Number(o.totalARS), "ARS")}</div>}
                  </Td>
                  <Td className="text-xs hidden md:table-cell">{PAYMENT_METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod}</Td>
                  <Td className="whitespace-nowrap">
                    <OrderStatusBadge status={o.status} />
                    {o.regretAt && <div className="mt-1 text-xs font-semibold text-danger">Arrepentimiento</div>}
                  </Td>
                  <Td className="text-xs whitespace-nowrap hidden md:table-cell">{o.assignedTo?.name ?? <span className="text-muted">Sin asignar</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={f.page} total={total} perPage={PER_PAGE} href={(p) => `/panel/pedidos${orderFiltersQuery(f, { page: p })}`} />
      </Card>
    </>
  );
}
