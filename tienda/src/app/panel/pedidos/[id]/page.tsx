import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, Card, CardBody, CardHeader, LinkButton, OrderStatusBadge, PageHeader, Table, Td, Th } from "@/components/ui";
import { ContactButtons } from "@/components/panel/contact-buttons";
import { FollowUpForm } from "@/components/panel/follow-up-form";
import { WhatsAppQuickReply } from "@/components/panel/quick-replies";
import { arDay } from "@/lib/admin/period";
import { getQuickReplyData } from "@/lib/quick-replies-server";
import { ActivityForm, AssignForm, EmailForm, StatusForm } from "@/components/panel/crm-forms";
import { PrintButton } from "@/components/panel/print-button";
import { Timeline } from "@/components/panel/timeline";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { emailEnabled } from "@/lib/email";
import { formatDate, ORDER_STATUS_LABEL, ORDER_STATUSES, orderCode, PAYMENT_METHOD_LABEL, SHIPPING_METHOD_LABEL, timeAgo } from "@/lib/format";
import { formatMoney, type Currency } from "@/lib/pricing";
import { firstName } from "@/lib/panel/common";
import { addOrderActivity, assignOrder, sendOrderEmail, updateOrderStatus } from "@/lib/panel/orders";
import { listActivities, listSellers } from "@/lib/panel/queries";
import { getSettings } from "@/lib/settings";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const o = await db.order.findUnique({ where: { id }, select: { number: true } });
  return { title: o ? `${orderCode(o.number)} · Pedidos` : "Pedido" };
}

const PAYMENT_STATUS_LABEL: Record<string, string> = { PENDING: "Pendiente", PAID: "Pagado", REFUNDED: "Reintegrado" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-fg">{children || <span className="text-muted">—</span>}</dd>
    </div>
  );
}

export default async function OrderDetailPage({ params }: Props) {
  const user = await requireStaff();
  const { id } = await params;
  const order = await db.order.findUnique({
    where: { id },
    include: {
      items: { include: { product: { select: { id: true } } } },
      customer: { select: { id: true, name: true, _count: { select: { orders: true } } } },
      assignedTo: { select: { id: true, name: true } },
    },
  });
  if (!order) notFound();
  const [settings, sellers, activities, quickData] = await Promise.all([getSettings(), listSellers(), listActivities([{ orderId: order.id }]), getQuickReplyData()]);
  const quick = { ...quickData, seller: user.name };

  const cur = order.currency as Currency;
  const money = (n: unknown) => formatMoney(Number(n), cur);
  const code = orderCode(order.number);
  const store = settings.store.name;
  const first = firstName(order.name);
  const waText = `Hola ${first}, te escribimos de ${store} por tu pedido ${code}.`;
  const emailBody = `Hola ${first},\n\nTe escribimos por tu solicitud de compra ${code}. Queremos confirmarte el stock, el precio final y coordinar el pago y la entrega.\n\n¿Cuándo te queda cómodo que te llamemos?\n\nSaludos,\n${user.name}`;

  return (
    <>
      {/* Impresión: se oculta la barra lateral del panel */}
      <style>{"@media print { aside { display: none !important; } main { padding: 0 !important; } }"}</style>

      <div className="mb-3 text-sm print:hidden">
        <Link href="/panel/pedidos" className="text-muted hover:text-fg">
          ← Pedidos
        </Link>
      </div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            Pedido {code} <OrderStatusBadge status={order.status} />
          </span>
        }
        description={`Recibido el ${formatDate(order.createdAt, true)} (${timeAgo(order.createdAt)})${order.assignedTo ? ` · Asignado a ${order.assignedTo.name}` : " · Sin asignar"}`}
        actions={
          <div className="flex gap-2 print:hidden">
            <PrintButton />
          </div>
        }
      />

      {order.regretAt && (
        <Alert tone="danger" className="mb-4">
          <strong>Botón de arrepentimiento:</strong> el comprador pidió revocar la compra el {formatDate(order.regretAt, true)}. Contactalo y gestioná la
          cancelación / devolución según la Res. 424/2020.
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px] print:block">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Productos" />
            <Table>
              <thead>
                <tr>
                  <Th>Producto</Th>
                  <Th>SKU</Th>
                  <Th className="text-right">Precio unit.</Th>
                  <Th className="text-right">Cant.</Th>
                  <Th className="text-right">Total</Th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((i) => (
                  <tr key={i.id}>
                    <Td>
                      {i.product ? (
                        <Link href={`/panel/productos/${i.product.id}`} className="font-medium hover:text-primary">
                          {i.name}
                        </Link>
                      ) : (
                        <span className="font-medium">{i.name}</span>
                      )}
                      {i.variantName && <div className="text-xs text-muted">{i.variantName}</div>}
                    </Td>
                    <Td className="text-xs text-muted">{i.sku ?? "—"}</Td>
                    <Td className="text-right tabular-nums">{money(i.unitPrice)}</Td>
                    <Td className="text-right tabular-nums">{i.quantity}</Td>
                    <Td className="text-right font-medium tabular-nums">{money(i.total)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <CardBody>
              <dl className="ml-auto max-w-sm space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted">Subtotal</dt>
                  <dd className="tabular-nums">{money(order.subtotal)}</dd>
                </div>
                {Number(order.discount) > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted">Descuento{order.couponCode ? ` (cupón ${order.couponCode})` : ""}</dt>
                    <dd className="text-success tabular-nums">− {money(order.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-muted">Envío</dt>
                  <dd className="tabular-nums">{Number(order.shippingCost) > 0 ? money(order.shippingCost) : "Sin cargo / a coordinar"}</dd>
                </div>
                <div className="flex justify-between border-t border-line pt-2 text-base font-bold">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{money(order.total)}</dd>
                </div>
                {cur === "USD" && order.totalARS && (
                  <div className="flex justify-between text-muted">
                    <dt>En pesos{order.exchangeRate ? ` (cotización ${formatMoney(Number(order.exchangeRate), "ARS")})` : ""}</dt>
                    <dd className="tabular-nums">≈ {formatMoney(Number(order.totalARS), "ARS")}</dd>
                  </div>
                )}
              </dl>
            </CardBody>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Comprador"
                actions={
                  <LinkButton href={`/panel/clientes/${order.customer.id}`} variant="ghost" size="sm" className="print:hidden">
                    Ficha del cliente ({order.customer._count.orders} {order.customer._count.orders === 1 ? "pedido" : "pedidos"})
                  </LinkButton>
                }
              />
              <CardBody>
                <dl>
                  <Row label="Nombre">{order.name}</Row>
                  <Row label="Email">
                    <a href={`mailto:${order.email}`} className="text-primary hover:underline">
                      {order.email}
                    </a>
                  </Row>
                  <Row label="Teléfono">
                    <a href={`tel:${order.phone.replace(/[^\d+]/g, "")}`} className="text-primary hover:underline">
                      {order.phone}
                    </a>
                  </Row>
                  {(order.docType || order.docNumber) && <Row label="Documento">{[order.docType, order.docNumber].filter(Boolean).join(" ")}</Row>}
                  {order.taxCondition && <Row label="Condición IVA">{order.taxCondition}</Row>}
                  {order.invoiceType && <Row label="Factura">{order.invoiceType}</Row>}
                </dl>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Entrega y pago" />
              <CardBody>
                <dl>
                  <Row label="Entrega">{SHIPPING_METHOD_LABEL[order.shippingMethod] ?? order.shippingMethod}</Row>
                  {order.shippingZone && <Row label="Zona">{order.shippingZone}</Row>}
                  <Row label="Dirección">{order.address}</Row>
                  <Row label="Localidad">{[order.city, order.province, order.zip ? `CP ${order.zip}` : null].filter(Boolean).join(", ")}</Row>
                  <Row label="Pago preferido">{PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}</Row>
                  <Row label="Estado del pago">
                    <Badge tone={order.paymentStatus === "PAID" ? "success" : order.paymentStatus === "REFUNDED" ? "danger" : "neutral"}>
                      {PAYMENT_STATUS_LABEL[order.paymentStatus]}
                    </Badge>
                    {order.paidAt && <span className="ml-2 text-xs text-muted">{formatDate(order.paidAt, true)}</span>}
                  </Row>
                  {order.mpPaymentId && <Row label="Pago MP">#{order.mpPaymentId}</Row>}
                </dl>
              </CardBody>
            </Card>
          </div>

          {(order.notes || order.couponCode || order.utmSource || order.utmMedium || order.utmCampaign) && (
            <Card>
              <CardHeader title="Comentarios y origen" />
              <CardBody>
                {order.notes && (
                  <div className="mb-3 rounded-[var(--radius-sm)] bg-surface-2 p-3 text-sm whitespace-pre-wrap">
                    <p className="mb-1 text-xs font-semibold text-muted">Comentario del comprador</p>
                    {order.notes}
                  </div>
                )}
                <dl>
                  {order.couponCode && <Row label="Cupón">{order.couponCode}</Row>}
                  {order.utmSource && <Row label="UTM source">{order.utmSource}</Row>}
                  {order.utmMedium && <Row label="UTM medium">{order.utmMedium}</Row>}
                  {order.utmCampaign && <Row label="UTM campaign">{order.utmCampaign}</Row>}
                </dl>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Historial"
              description={[
                order.contactedAt ? `Primer contacto: ${formatDate(order.contactedAt, true)}` : "Todavía no fue contactado",
                order.cancelledAt ? `Cancelado: ${formatDate(order.cancelledAt, true)}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
            <CardBody>
              <Timeline activities={activities} />
            </CardBody>
          </Card>
        </div>

        <aside className="space-y-6 print:hidden" aria-label="Acciones">
          <Card>
            <CardHeader title="Contactar" />
            <CardBody>
              <ContactButtons phone={order.phone} email={order.email} waText={waText} mailSubject={`Tu pedido ${code} en ${store}`} />
              <div className="mt-2">
                <WhatsAppQuickReply data={quick} phone={order.phone} name={order.name} />
              </div>
            </CardBody>
          </Card>
          <Card className="print:hidden">
            <CardHeader
              title="Próximo contacto"
              description={order.nextFollowUpAt ? `Agendado: ${formatDate(order.nextFollowUpAt)}${order.nextFollowUpNote ? ` — ${order.nextFollowUpNote}` : ""}` : "Aparece en la lista Hoy el día elegido."}
            />
            <CardBody>
              <FollowUpForm entity="order" id={order.id} current={order.nextFollowUpAt ? arDay(order.nextFollowUpAt) : null} note={order.nextFollowUpNote} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Estado" />
            <CardBody>
              <StatusForm
                action={updateOrderStatus}
                idName="orderId"
                idValue={order.id}
                current={order.status}
                withNote
                options={ORDER_STATUSES.map((s) => ({ value: s, label: ORDER_STATUS_LABEL[s] }))}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Vendedor asignado" />
            <CardBody>
              <AssignForm action={assignOrder} idName="orderId" idValue={order.id} current={order.assignedToId} sellers={sellers} meId={user.id} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Nota o contacto" description="Queda en el historial del pedido." />
            <CardBody>
              <ActivityForm action={addOrderActivity} idName="orderId" idValue={order.id} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Enviar email" />
            <CardBody>
              <EmailForm
                action={sendOrderEmail}
                idName="orderId"
                idValue={order.id}
                to={order.email}
                enabled={emailEnabled()}
                defaultSubject={`Tu pedido ${code} en ${store}`}
                defaultBody={emailBody}
              />
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
