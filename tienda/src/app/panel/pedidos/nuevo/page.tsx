import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/panel/action-form";
import { Alert, Card, CardBody, CardHeader, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { PAYMENT_METHOD_LABEL, SHIPPING_METHOD_LABEL } from "@/lib/format";
import { createPanelOrder } from "@/lib/panel/order-create";
import { formatMoney, PROVINCES, type Currency } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Nuevo pedido · Panel" };

const LINES = 5;
const PANEL_PAYMENTS = ["TRANSFER", "CASH", "CARD", "OTHER"] as const;

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  await requireStaff();
  const { lead: leadId } = await searchParams;
  const [settings, products, lead] = await Promise.all([
    getSettings(),
    db.product.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } } },
    }),
    leadId ? db.lead.findUnique({ where: { id: leadId }, include: { customer: true } }) : null,
  ]);
  const cur = settings.currency.base as Currency;
  const c = lead?.customer;

  // Opciones "producto" o "producto:versión" con su precio de catálogo
  const options = products.flatMap((p) => {
    const active = p.variants;
    if (active.length) {
      return active.map((v) => {
        const price = v.price ?? p.price;
        return { value: `${p.id}:${v.id}`, label: `${p.name} — ${v.name}${price != null ? ` · ${formatMoney(Number(price), cur)}` : " · sin precio"}`, disabled: price == null || !p.inStock };
      });
    }
    return [{ value: p.id, label: `${p.name}${p.price != null ? ` · ${formatMoney(Number(p.price), cur)}` : " · sin precio"}`, disabled: p.price == null || !p.inStock }];
  });
  const interest = (lead?.productInterest ?? "").toLowerCase();
  const suggested = interest ? options.find((o) => !o.disabled && interest.split(/\s+/).some((w) => w.length > 2 && o.label.toLowerCase().includes(w)))?.value : undefined;

  return (
    <>
      <div className="mb-3 text-sm">
        <Link href={lead ? `/panel/leads/${lead.id}` : "/panel/pedidos"} className="text-muted hover:text-fg">
          ← {lead ? "Volver al lead" : "Pedidos"}
        </Link>
      </div>
      <PageHeader
        title="Nuevo pedido"
        description={lead ? `Para ${lead.name ?? lead.email ?? lead.phone ?? "el lead"}. Los datos se completaron con lo que tiene el lead.` : "Cargá una venta acordada por teléfono, WhatsApp o redes."}
      />
      <ActionForm action={createPanelOrder} className="grid max-w-5xl gap-6">
        {lead && <input type="hidden" name="leadId" value={lead.id} />}
        <Card>
          <CardHeader title="Productos" description="Los precios salen del catálogo. Si acordaste un precio distinto, usá el descuento de abajo." />
          <CardBody className="space-y-3">
            {Array.from({ length: LINES }, (_, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_110px]">
                <Select name={`item${i}`} defaultValue={i === 0 ? (suggested ?? "") : ""} aria-label={`Producto ${i + 1}`}>
                  <option value="">{i === 0 ? "Elegí un producto" : "— (otro producto, opcional)"}</option>
                  {options.map((o) => (
                    <option key={o.value} value={o.value} disabled={o.disabled}>
                      {o.label}
                    </option>
                  ))}
                </Select>
                <Input name={`qty${i}`} type="number" min={1} max={20} defaultValue={1} aria-label={`Cantidad ${i + 1}`} />
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Comprador" />
          <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nombre y apellido" htmlFor="name">
              <Input id="name" name="name" defaultValue={c?.name ?? lead?.name ?? ""} required />
            </Field>
            <Field label="Teléfono" htmlFor="phone">
              <Input id="phone" name="phone" defaultValue={c?.phone ?? lead?.phone ?? ""} required />
            </Field>
            <Field label="Email" htmlFor="email" hint="Opcional">
              <Input id="email" name="email" type="email" defaultValue={c?.email ?? lead?.email ?? ""} />
            </Field>
            <Field label="Documento" htmlFor="docType">
              <Select id="docType" name="docType" defaultValue={c?.docType ?? ""}>
                <option value="">—</option>
                <option value="DNI">DNI</option>
                <option value="CUIT">CUIT</option>
                <option value="CUIL">CUIL</option>
              </Select>
            </Field>
            <Field label="Número" htmlFor="docNumber">
              <Input id="docNumber" name="docNumber" defaultValue={c?.docNumber ?? ""} />
            </Field>
            <Field label="Condición frente al IVA" htmlFor="taxCondition">
              <Select id="taxCondition" name="taxCondition" defaultValue={c?.taxCondition ?? ""}>
                <option value="">—</option>
                <option>Consumidor Final</option>
                <option>Monotributista</option>
                <option>Responsable Inscripto</option>
                <option>Exento</option>
              </Select>
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Entrega y pago" />
          <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Entrega" htmlFor="shippingMethod" hint="El envío se calcula con las zonas configuradas.">
              <Select id="shippingMethod" name="shippingMethod" defaultValue="PICKUP">
                <option value="PICKUP">{SHIPPING_METHOD_LABEL.PICKUP}</option>
                <option value="DELIVERY">{SHIPPING_METHOD_LABEL.DELIVERY}</option>
              </Select>
            </Field>
            <Field label="Provincia" htmlFor="province">
              <Select id="province" name="province" defaultValue={c?.province ?? ""}>
                <option value="">—</option>
                {PROVINCES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
            </Field>
            <Field label="Localidad" htmlFor="city">
              <Input id="city" name="city" defaultValue={c?.city ?? ""} />
            </Field>
            <Field label="Dirección" htmlFor="address">
              <Input id="address" name="address" defaultValue={c?.address ?? ""} />
            </Field>
            <Field label="Código postal" htmlFor="zip">
              <Input id="zip" name="zip" defaultValue={c?.zip ?? ""} />
            </Field>
            <Field label="Medio de pago" htmlFor="paymentMethod">
              <Select id="paymentMethod" name="paymentMethod" defaultValue="TRANSFER">
                {PANEL_PAYMENTS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABEL[m]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Cupón" htmlFor="couponCode" hint="Opcional">
              <Input id="couponCode" name="couponCode" />
            </Field>
            <Field label={`Descuento acordado (${cur})`} htmlFor="extraDiscount" hint="Opcional. Se resta del total.">
              <Input id="extraDiscount" name="extraDiscount" inputMode="decimal" placeholder="0" />
            </Field>
            <Field label="Notas" htmlFor="notes" className="sm:col-span-2 lg:col-span-3">
              <Textarea id="notes" name="notes" rows={3} placeholder="Lo acordado con el comprador (fecha de entrega, forma de pago, etc.)" />
            </Field>
          </CardBody>
        </Card>

        {settings.features.transferDiscount.enabled && (
          <Alert tone="info">
            Pagando con transferencia o efectivo se aplica el {settings.features.transferDiscount.pct}% de descuento, igual que en la tienda.
          </Alert>
        )}
        <div>
          <SubmitButton pendingText="Creando pedido…">Crear pedido</SubmitButton>
          <p className="mt-2 text-xs text-muted">No se le cobra ni se le avisa al comprador: el pedido queda en el panel asignado a vos para seguirlo.</p>
        </div>
      </ActionForm>
    </>
  );
}
