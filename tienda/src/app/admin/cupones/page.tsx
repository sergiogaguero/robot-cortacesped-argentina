import Link from "next/link";
import { Alert, Badge, Card, CardBody, CardHeader, Checkbox, EmptyState, Field, Input, LinkButton, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import { ActionForm } from "@/components/admin/action-form";
import { deleteCoupon, saveCoupon } from "@/lib/admin/catalog-actions";
import { arDay } from "@/lib/admin/period";
import { fmtInt } from "@/lib/admin/fmt";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { formatMoney, type Currency } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Cupones" };

type Coupon = Awaited<ReturnType<typeof db.coupon.findMany>>[number];

/** Estado del cupón hoy (activo, programado, vencido, agotado, pausado). */
function couponState(c: Coupon, now: Date) {
  if (!c.active) return { label: "Pausado", tone: "neutral" as const };
  if (c.endsAt && c.endsAt < now) return { label: "Vencido", tone: "danger" as const };
  if (c.maxUses != null && c.uses >= c.maxUses) return { label: "Agotado", tone: "warning" as const };
  if (c.startsAt && c.startsAt > now) return { label: "Programado", tone: "info" as const };
  return { label: "Vigente", tone: "success" as const };
}

function CouponForm({ coupon, currency }: { coupon?: Coupon; currency: Currency }) {
  return (
    <ActionForm
      action={saveCoupon}
      submitLabel={coupon ? "Guardar cupón" : "Crear cupón"}
      resetOnSuccess={!coupon}
      footer={coupon && <LinkButton href="/admin/cupones" variant="ghost">Cancelar</LinkButton>}
    >
      {coupon && <input type="hidden" name="id" value={coupon.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Código" htmlFor="code" hint="Se guarda en mayúsculas, sin espacios.">
          <Input id="code" name="code" defaultValue={coupon?.code} required maxLength={30} className="font-mono uppercase" placeholder="VERANO10" />
        </Field>
        <Field label="Tipo" htmlFor="type">
          <Select id="type" name="type" defaultValue={coupon?.type ?? "PERCENT"}>
            <option value="PERCENT">Porcentaje (%)</option>
            <option value="FIXED">Monto fijo ({currency})</option>
          </Select>
        </Field>
        <Field label="Valor" htmlFor="value" hint="Ej. 10 = 10 % o 10 de la moneda base.">
          <Input id="value" name="value" type="number" min={0} step="0.01" defaultValue={coupon ? Number(coupon.value) : undefined} required />
        </Field>
        <Field label={`Compra mínima (${currency})`} htmlFor="minSubtotal" hint="Vacío = sin mínimo.">
          <Input id="minSubtotal" name="minSubtotal" type="number" min={0} step="0.01" defaultValue={coupon?.minSubtotal != null ? Number(coupon.minSubtotal) : undefined} />
        </Field>
        <Field label="Usos máximos" htmlFor="maxUses" hint="Vacío = ilimitado.">
          <Input id="maxUses" name="maxUses" type="number" min={1} step={1} defaultValue={coupon?.maxUses ?? undefined} />
        </Field>
        <Field label="Desde" htmlFor="startsAt" hint="Vacío = desde ya.">
          <Input id="startsAt" name="startsAt" type="date" defaultValue={coupon?.startsAt ? arDay(coupon.startsAt) : undefined} />
        </Field>
        <Field label="Hasta (inclusive)" htmlFor="endsAt" hint="Vacío = sin vencimiento.">
          <Input id="endsAt" name="endsAt" type="date" defaultValue={coupon?.endsAt ? arDay(coupon.endsAt) : undefined} />
        </Field>
        <div className="flex items-end pb-2">
          <Checkbox name="active" defaultChecked={coupon?.active ?? true} label="Activo" />
        </div>
      </div>
      {coupon && <p className="text-sm text-muted">Usado {fmtInt(coupon.uses)} {coupon.uses === 1 ? "vez" : "veces"} (se cuenta solo, no se edita).</p>}
    </ActionForm>
  );
}

export default async function CouponsPage({ searchParams }: { searchParams: Promise<{ editar?: string }> }) {
  const { editar } = await searchParams;
  const [coupons, settings] = await Promise.all([db.coupon.findMany({ orderBy: [{ active: "desc" }, { createdAt: "desc" }] }), getSettings()]);
  const currency = settings.currency.base as Currency;
  const editing = editar ? coupons.find((c) => c.id === editar) : undefined;
  const now = new Date();

  return (
    <>
      <PageHeader title="Cupones" description="Códigos de descuento que el comprador ingresa en el checkout." />
      {!settings.features.coupons.enabled && (
        <Alert tone="info" className="mb-6">
          Los cupones están <strong>apagados</strong>: el checkout no muestra el campo hasta que los actives en{" "}
          <Link href="/admin/configuracion?tab=funcionalidades" className="font-semibold underline">
            Configuración → Funcionalidades
          </Link>
          .
        </Alert>
      )}

      <Card className="mb-6">
        <CardHeader title={editing ? `Editar cupón ${editing.code}` : "Nuevo cupón"} />
        <CardBody>
          <CouponForm key={editing?.id ?? "new"} coupon={editing} currency={currency} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Cupones" description={`${coupons.length} en total`} />
        {coupons.length === 0 ? (
          <EmptyState title="No hay cupones" description="Creá el primero con el formulario de arriba." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Código</Th>
                <Th>Descuento</Th>
                <Th className="hidden md:table-cell">Mínimo</Th>
                <Th className="hidden md:table-cell">Usos</Th>
                <Th className="hidden md:table-cell">Vigencia</Th>
                <Th>Estado</Th>
                <Th className="text-right">Acciones</Th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => {
                const st = couponState(c, now);
                return (
                  <tr key={c.id}>
                    <Td className="font-mono font-semibold">{c.code}</Td>
                    <Td className="tabular-nums">{c.type === "PERCENT" ? `${Number(c.value).toLocaleString("es-AR")} %` : formatMoney(Number(c.value), currency)}</Td>
                    <Td className="tabular-nums hidden md:table-cell">{c.minSubtotal != null ? formatMoney(Number(c.minSubtotal), currency) : "—"}</Td>
                    <Td className="tabular-nums hidden md:table-cell">
                      {fmtInt(c.uses)}
                      {c.maxUses != null && ` / ${fmtInt(c.maxUses)}`}
                    </Td>
                    <Td className="text-xs text-muted hidden md:table-cell">
                      {c.startsAt || c.endsAt ? `${c.startsAt ? formatDate(c.startsAt) : "ya"} → ${c.endsAt ? formatDate(c.endsAt) : "sin fin"}` : "Siempre"}
                    </Td>
                    <Td>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      <div className="flex justify-end gap-2">
                        <LinkButton href={`/admin/cupones?editar=${c.id}`} variant="outline" size="sm">
                          Editar
                        </LinkButton>
                        <ActionForm action={deleteCoupon} inline submitLabel="Borrar" pendingLabel="Borrando…" submitVariant="ghost" confirm={`¿Borrar el cupón ${c.code}? Los pedidos que lo usaron no cambian.`}>
                          <input type="hidden" name="id" value={c.id} />
                        </ActionForm>
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
