import Link from "next/link";
import { notFound } from "next/navigation";
import type { OrderStatus } from "@prisma/client";
import { Badge, Card, CardBody, CardHeader, LeadStatusBadge, OrderStatusBadge, PageHeader, StatCard, Table, Td, Th } from "@/components/ui";
import { ContactButtons } from "@/components/panel/contact-buttons";
import { ActivityForm } from "@/components/panel/crm-forms";
import { CustomerForm } from "@/components/panel/customer-form";
import { DeleteCustomerForm } from "@/components/panel/lead-forms";
import { Timeline } from "@/components/panel/timeline";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { CLOSED_WON, formatDate, LEAD_SOURCE_LABEL, orderCode, timeAgo } from "@/lib/format";
import { formatMoney, type Currency } from "@/lib/pricing";
import { firstName } from "@/lib/panel/common";
import { leadRowClass, orderRowClass } from "@/lib/panel/row-tone";
import { addCustomerActivity, updateCustomer } from "@/lib/panel/customers";
import { listActivities } from "@/lib/panel/queries";
import { getSettings } from "@/lib/settings";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const c = await db.customer.findUnique({ where: { id }, select: { name: true } });
  return { title: c ? `${c.name} · Clientes` : "Cliente" };
}

export default async function CustomerDetailPage({ params }: Props) {
  const user = await requireStaff();
  const { id } = await params;
  const customer = await db.customer.findUnique({
    where: { id },
    include: {
      orders: {
        orderBy: { createdAt: "desc" },
        select: { id: true, number: true, createdAt: true, status: true, total: true, currency: true, items: { select: { name: true, quantity: true } } },
      },
      leads: { orderBy: { createdAt: "desc" }, select: { id: true, createdAt: true, status: true, source: true, productInterest: true, campaign: true } },
      user: { select: { email: true, lastLoginAt: true } },
    },
  });
  if (!customer) notFound();
  const [settings, activities] = await Promise.all([
    getSettings(),
    listActivities([
      { customerId: customer.id },
      { orderId: { in: customer.orders.map((o) => o.id) } },
      { leadId: { in: customer.leads.map((l) => l.id) } },
    ]),
  ]);

  const closed = customer.orders.filter((o) => (CLOSED_WON as OrderStatus[]).includes(o.status));
  const spentBy = new Map<string, number>();
  for (const o of closed) spentBy.set(o.currency, (spentBy.get(o.currency) ?? 0) + Number(o.total));
  const spent = [...spentBy].map(([c, n]) => formatMoney(n, c as Currency)).join(" + ") || formatMoney(0, settings.currency.base as Currency);
  const store = settings.store.name;

  return (
    <>
      <div className="mb-3 text-sm">
        <Link href="/panel/clientes" className="text-muted hover:text-fg">
          ← Clientes
        </Link>
      </div>
      <PageHeader
        title={customer.name}
        description={
          <>
            Cliente desde el {formatDate(customer.createdAt)}
            {customer.source ? ` · Origen: ${customer.source}` : ""}
            {customer.user ? ` · Tiene cuenta en la tienda (${customer.user.email})` : ""}
          </>
        }
        actions={
          <ContactButtons
            phone={customer.phone}
            email={customer.email}
            mailSubject={`${store}`}
            waText={`Hola ${firstName(customer.name)}, te escribimos de ${store}.`}
          />
        }
      />
      {customer.tags.length > 0 && (
        <div className="-mt-3 mb-5 flex flex-wrap gap-1">
          {customer.tags.map((t) => (
            <Link key={t} href={`/panel/clientes?etiqueta=${encodeURIComponent(t)}`}>
              <Badge tone="accent">{t}</Badge>
            </Link>
          ))}
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Pedidos" value={customer.orders.length} hint={customer.orders[0] ? `Último ${timeAgo(customer.orders[0].createdAt)}` : "Sin pedidos"} />
        <StatCard label="Total comprado" value={spent} hint={`${closed.length} ${closed.length === 1 ? "venta cerrada" : "ventas cerradas"}`} />
        <StatCard label="Leads" value={customer.leads.length} hint={customer.leads[0] ? `Último ${timeAgo(customer.leads[0].createdAt)}` : "Sin consultas"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Pedidos" />
            {customer.orders.length === 0 ? (
              <CardBody>
                <p className="text-sm text-muted">Este cliente todavía no hizo pedidos.</p>
              </CardBody>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Código</Th>
                    <Th>Fecha</Th>
                    <Th>Productos</Th>
                    <Th className="text-right">Total</Th>
                    <Th>Estado</Th>
                  </tr>
                </thead>
                <tbody>
                  {customer.orders.map((o) => (
                    <tr key={o.id} className={orderRowClass(o.status) || "hover:bg-surface-2"}>
                      <Td className="font-semibold">
                        <Link href={`/panel/pedidos/${o.id}`} className="text-primary hover:underline">
                          {orderCode(o.number)}
                        </Link>
                      </Td>
                      <Td className="whitespace-nowrap">{formatDate(o.createdAt)}</Td>
                      <Td className="text-xs">{o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</Td>
                      <Td className="text-right whitespace-nowrap tabular-nums">{formatMoney(Number(o.total), o.currency as Currency)}</Td>
                      <Td>
                        <OrderStatusBadge status={o.status} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          {customer.leads.length > 0 && (
            <Card>
              <CardHeader title="Leads" />
              <Table>
                <thead>
                  <tr>
                    <Th>Fecha</Th>
                    <Th>Origen</Th>
                    <Th>Interés</Th>
                    <Th>Estado</Th>
                  </tr>
                </thead>
                <tbody>
                  {customer.leads.map((l) => (
                    <tr key={l.id} className={leadRowClass(l.status) || "hover:bg-surface-2"}>
                      <Td className="whitespace-nowrap">
                        <Link href={`/panel/leads/${l.id}`} className="text-primary hover:underline">
                          {formatDate(l.createdAt)}
                        </Link>
                      </Td>
                      <Td className="text-xs">
                        {LEAD_SOURCE_LABEL[l.source]}
                        {l.campaign ? <div className="text-muted">{l.campaign}</div> : null}
                      </Td>
                      <Td className="text-xs">{l.productInterest ?? "—"}</Td>
                      <Td>
                        <LeadStatusBadge status={l.status} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          )}

          <Card>
            <CardHeader title="Datos del cliente" />
            <CardBody>
              <CustomerForm
                action={updateCustomer}
                values={{
                  id: customer.id,
                  name: customer.name,
                  email: customer.email,
                  phone: customer.phone,
                  docType: customer.docType,
                  docNumber: customer.docNumber,
                  taxCondition: customer.taxCondition,
                  province: customer.province,
                  city: customer.city,
                  address: customer.address,
                  zip: customer.zip,
                  tags: customer.tags,
                  notes: customer.notes,
                }}
              />
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Nota o contacto" />
            <CardBody>
              <ActivityForm action={addCustomerActivity} idName="customerId" idValue={customer.id} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Historial" description="Incluye la actividad de sus pedidos y leads." />
            <CardBody>
              <Timeline activities={activities} showContext />
            </CardBody>
          </Card>
          {user.role === "ADMIN" && (
            <Card>
              <CardHeader title="Borrar cliente" description="Solo administradores." />
              <CardBody>
                <DeleteCustomerForm customerId={customer.id} orders={customer.orders.length} />
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
