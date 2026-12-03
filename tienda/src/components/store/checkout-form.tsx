"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatMoney, PROVINCES } from "@/lib/pricing";
import { whatsappLink } from "@/lib/format";
import { submitCheckout } from "@/lib/store/checkout-actions";
import type { CheckoutConfig } from "@/lib/store/types";
import { Alert, Button, Card, Checkbox, cn, EmptyState, Field, Input, LinkButton, Select, Textarea } from "@/components/ui";
import { cartKey, useCart } from "./cart";
import { useQuote } from "./use-quote";
import { TotalsSummary } from "./summary";
import { ProductImage } from "./product-image";
import { getSessionId, getUtm, newEventId, track, trackPurchase, WhatsAppLink } from "./tracker";
import { WalletIcon } from "./icons";

const TAX_CONDITIONS = ["Consumidor Final", "Responsable Inscripto", "Monotributista", "Exento"];

type Errors = Record<string, string>;

/** Formulario de checkout: datos, entrega, medio de pago y resumen. No cobra: registra la solicitud. */
export function CheckoutForm({ config }: { config: CheckoutConfig }) {
  const router = useRouter();
  const cart = useCart();
  const [shippingMethod, setShippingMethod] = useState<"PICKUP" | "DELIVERY">("PICKUP");
  const [province, setProvince] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(config.paymentMethods[0]?.value ?? "OTHER");
  const [couponDraft, setCouponDraft] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const eventId = useRef<string>("");
  const begun = useRef(false);

  // El cupón aplicado en el carrito pasa al checkout
  useEffect(() => {
    if (cart.ready && config.coupons && cart.couponCode && coupon === null) {
      setCoupon(cart.couponCode);
      setCouponDraft(cart.couponCode);
    }
  }, [cart.ready, cart.couponCode, config.coupons, coupon]);

  const input = useMemo(
    () =>
      cart.ready && cart.items.length
        ? {
            items: cart.items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
            couponCode: config.coupons ? coupon : null,
            shippingMethod,
            province: shippingMethod === "DELIVERY" ? province || null : null,
            paymentMethod,
          }
        : null,
    [cart.ready, cart.items, coupon, config.coupons, shippingMethod, province, paymentMethod],
  );
  const { quote, loading, error: quoteError } = useQuote(input);

  useEffect(() => {
    if (!begun.current && quote && quote.lines.length) {
      begun.current = true;
      track("begin_checkout", { value: quote.total, currency: quote.currency });
    }
  }, [quote]);

  if (done) return <p className="py-16 text-center text-muted" role="status">Registrando tu pedido…</p>;
  if (!cart.ready) return <p className="py-16 text-center text-muted">Cargando…</p>;
  if (!cart.items.length) {
    return (
      <Card>
        <EmptyState
          title="Tu carrito está vacío"
          description="Agregá un producto para hacer tu pedido."
          action={<LinkButton href="/productos">Ver productos</LinkButton>}
        />
      </Card>
    );
  }

  const fresh = quote && quote.lines.length === cart.items.length ? quote : null;
  const couponOk = Boolean(fresh?.coupon?.ok);
  const selectedPm = config.paymentMethods.find((p) => p.value === paymentMethod);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    if (!fresh || !fresh.valid) {
      setFormError("Hay productos del carrito que no se pueden comprar. Revisá el carrito.");
      return;
    }
    const fd = new FormData(e.currentTarget);
    const str = (k: string) => {
      const v = String(fd.get(k) ?? "").trim();
      return v === "" ? null : v;
    };
    const clientErrors: Errors = {};
    if (!fd.get("acceptTerms")) clientErrors.acceptTerms = "Tenés que aceptar los términos y condiciones";
    if (shippingMethod === "DELIVERY") {
      if (!province) clientErrors.province = "Elegí la provincia";
      if (!str("city")) clientErrors.city = "Ingresá la localidad";
      if (!str("address")) clientErrors.address = "Ingresá la dirección";
    }
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors);
      setFormError("Revisá los datos marcados.");
      return;
    }

    eventId.current ||= newEventId();
    const payload = {
      items: cart.items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
      name: str("name") ?? "",
      email: str("email") ?? "",
      phone: str("phone") ?? "",
      docType: config.invoicing.enabled ? str("docType") : null,
      docNumber: config.invoicing.enabled ? str("docNumber") : null,
      taxCondition: config.invoicing.enabled && config.invoicing.askTaxCondition ? str("taxCondition") : null,
      shippingMethod,
      province: shippingMethod === "DELIVERY" ? province : null,
      city: shippingMethod === "DELIVERY" ? str("city") : null,
      address: shippingMethod === "DELIVERY" ? str("address") : null,
      zip: shippingMethod === "DELIVERY" ? str("zip") : null,
      paymentMethod,
      couponCode: config.coupons && couponOk ? coupon : null,
      notes: str("notes"),
      acceptTerms: true,
      utm: getUtm() ?? null,
      sessionId: getSessionId(),
      eventId: eventId.current,
      website: String(fd.get("website") ?? ""),
    };

    setSubmitting(true);
    setErrors({});
    try {
      const res = await submitCheckout(payload);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        setSubmitting(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      trackPurchase(eventId.current, fresh.total, fresh.currency);
      setDone(true);
      cart.clear();
      if (res.paymentUrl) window.location.assign(res.paymentUrl);
      else router.replace(`/pedido/${res.token}`);
    } catch {
      setFormError("No pudimos enviar el pedido. Revisá tu conexión y probá de nuevo.");
      setSubmitting(false);
    }
  }

  const shippingLabel =
    shippingMethod === "PICKUP"
      ? "A coordinar"
      : fresh?.shippingError
        ? "No disponible"
        : !province
          ? "Elegí la provincia"
          : null;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
      <div className="space-y-6">
        <Alert tone="success" className="flex items-start gap-3 text-base">
          <WalletIcon className="mt-0.5 shrink-0" />
          <span>
            <strong className="block">No se cobra nada ahora: te contactamos para coordinar el pago</strong>
            <span className="text-sm">Confirmamos stock, precio final y entrega antes de que pagues.</span>
          </span>
        </Alert>
        {formError && (
          <Alert tone="danger" role="alert">
            {formError}
          </Alert>
        )}

        {/* Honeypot anti-spam: invisible para las personas */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="website">No completar</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>

        <Card className="p-5">
          <h2 className="mb-4 text-lg font-bold text-fg">Tus datos</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre y apellido" htmlFor="name" error={errors.name} className="sm:col-span-2">
              <Input id="name" name="name" autoComplete="name" required defaultValue={config.defaults.name} aria-invalid={!!errors.name} />
            </Field>
            <Field label="Email" htmlFor="email" error={errors.email}>
              <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={config.defaults.email} aria-invalid={!!errors.email} />
            </Field>
            <Field label="Teléfono / WhatsApp" htmlFor="phone" error={errors.phone} hint="Con código de área, ej. 11 2345-6789">
              <Input id="phone" name="phone" type="tel" autoComplete="tel" required defaultValue={config.defaults.phone} aria-invalid={!!errors.phone} />
            </Field>
            {config.invoicing.enabled && (
              <>
                <Field label="Tipo de documento" htmlFor="docType" error={errors.docType}>
                  <Select id="docType" name="docType" defaultValue="DNI">
                    <option value="DNI">DNI</option>
                    <option value="CUIT">CUIT</option>
                    <option value="CUIL">CUIL</option>
                  </Select>
                </Field>
                <Field label="Número" htmlFor="docNumber" error={errors.docNumber} hint="Para la factura">
                  <Input id="docNumber" name="docNumber" inputMode="numeric" autoComplete="off" maxLength={20} aria-invalid={!!errors.docNumber} />
                </Field>
                {config.invoicing.askTaxCondition && (
                  <Field label="Condición frente al IVA" htmlFor="taxCondition" error={errors.taxCondition} className="sm:col-span-2">
                    <Select id="taxCondition" name="taxCondition" defaultValue="Consumidor Final">
                      {TAX_CONDITIONS.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </Select>
                  </Field>
                )}
              </>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <fieldset>
            <legend className="mb-4 text-lg font-bold text-fg">Entrega</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <RadioCard
                name="shippingMethod"
                value="PICKUP"
                checked={shippingMethod === "PICKUP"}
                onChange={() => setShippingMethod("PICKUP")}
                title="Retiro / entrega a coordinar"
                description={config.pickup.enabled && config.pickup.address ? `Retiro: ${config.pickup.address}` : "Acordamos con vos cómo y dónde"}
              />
              {config.shipping && (
                <RadioCard
                  name="shippingMethod"
                  value="DELIVERY"
                  checked={shippingMethod === "DELIVERY"}
                  onChange={() => setShippingMethod("DELIVERY")}
                  title="Envío a domicilio"
                  description="Calculamos el costo según tu provincia"
                />
              )}
            </div>
          </fieldset>
          {shippingMethod === "DELIVERY" && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Provincia" htmlFor="province" error={errors.province}>
                <Select id="province" name="province" value={province} onChange={(e) => setProvince(e.target.value)} required aria-invalid={!!errors.province}>
                  <option value="">Elegí…</option>
                  {PROVINCES.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Localidad" htmlFor="city" error={errors.city}>
                <Input id="city" name="city" autoComplete="address-level2" required aria-invalid={!!errors.city} />
              </Field>
              <Field label="Dirección" htmlFor="address" error={errors.address} className="sm:col-span-2" hint="Calle, número, piso / depto.">
                <Input id="address" name="address" autoComplete="street-address" required aria-invalid={!!errors.address} />
              </Field>
              <Field label="Código postal" htmlFor="zip" error={errors.zip}>
                <Input id="zip" name="zip" autoComplete="postal-code" maxLength={12} />
              </Field>
              <div className="self-end text-sm" aria-live="polite">
                {fresh?.shippingError ? (
                  <p className="text-danger">{fresh.shippingError}</p>
                ) : fresh?.shippingZone && fresh.shipping != null ? (
                  <p className="text-fg">
                    Envío ({fresh.shippingZone.name}):{" "}
                    <strong>{fresh.shipping === 0 ? "gratis" : formatMoney(fresh.shipping, fresh.currency)}</strong>
                    {fresh.shippingZone.eta && <span className="block text-xs text-muted">Llega en {fresh.shippingZone.eta}</span>}
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <fieldset>
            <legend className="mb-1 text-lg font-bold text-fg">¿Cómo preferís pagar?</legend>
            <p className="mb-4 text-sm text-muted">
              {paymentMethod === "MERCADOPAGO"
                ? "Te llevamos a Mercado Pago para completar el pago de forma segura."
                : "Es solo tu preferencia: el pago se coordina cuando te contactamos."}
            </p>
            {errors.paymentMethod && <p className="mb-2 text-xs text-danger">{errors.paymentMethod}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              {config.paymentMethods.map((pm) => (
                <RadioCard
                  key={pm.value}
                  name="paymentMethod"
                  value={pm.value}
                  checked={paymentMethod === pm.value}
                  onChange={() => setPaymentMethod(pm.value)}
                  title={pm.label}
                  badge={pm.discountPct ? `-${pm.discountPct}%` : undefined}
                />
              ))}
            </div>
            {selectedPm?.discountPct ? (
              <p className="mt-3 text-sm font-medium text-success">Pagando con {selectedPm.label.toLowerCase()} tenés {selectedPm.discountPct}% de descuento.</p>
            ) : null}
          </fieldset>
        </Card>

        <Card className="space-y-4 p-5">
          {config.coupons && (
            <div>
              <label htmlFor="coupon" className="mb-1 block text-sm font-medium text-fg">
                Cupón de descuento
              </label>
              <div className="flex gap-2">
                <Input
                  id="coupon"
                  value={couponDraft}
                  onChange={(e) => setCouponDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      setCoupon(couponDraft.trim().toUpperCase() || null);
                    }
                  }}
                  className="uppercase"
                  autoComplete="off"
                  maxLength={40}
                />
                <Button type="button" variant="outline" onClick={() => setCoupon(couponDraft.trim().toUpperCase() || null)}>
                  Aplicar
                </Button>
              </div>
              {coupon && fresh?.coupon && (
                <p className={cn("mt-1 text-xs", fresh.coupon.ok ? "text-success" : "text-danger")} role="status">
                  {fresh.coupon.ok ? `Cupón ${fresh.coupon.code} aplicado` : fresh.coupon.message}
                </p>
              )}
            </div>
          )}
          <Field label="Notas (opcional)" htmlFor="notes" hint="Horarios de contacto, dudas, datos para la entrega…">
            <Textarea id="notes" name="notes" maxLength={1000} rows={3} />
          </Field>
          <div>
            <Checkbox
              name="acceptTerms"
              required
              label={
                <>
                  Acepto los{" "}
                  <a href={config.termsUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    términos y condiciones
                  </a>{" "}
                  y la{" "}
                  <a href="/legales/privacidad" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    política de privacidad
                  </a>
                </>
              }
            />
            {errors.acceptTerms && <p className="mt-1 text-xs text-danger">{errors.acceptTerms}</p>}
          </div>
        </Card>
      </div>

      {/* Resumen */}
      <Card className="p-5 lg:sticky lg:top-24">
        <h2 className="mb-4 text-lg font-bold text-fg">Tu pedido</h2>
        <ul className="mb-4 divide-y divide-line">
          {cart.items.map((item) => {
            const line = fresh?.lines.find((l) => cartKey(l) === cartKey(item));
            return (
              <li key={cartKey(item)} className="flex gap-3 py-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2">
                  <ProductImage src={line?.image ?? item.image} alt="" className="p-1" />
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium text-fg">{line?.name ?? item.name}</p>
                  {(line?.variantName ?? item.variantName) && <p className="text-muted">{line?.variantName ?? item.variantName}</p>}
                  <p className="text-muted">Cantidad: {item.quantity}</p>
                  {line && line.status !== "ok" && <p className="text-danger">{line.message}</p>}
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums text-fg">
                  {line?.lineTotal != null && fresh ? formatMoney(line.lineTotal, fresh.currency) : "—"}
                </p>
              </li>
            );
          })}
        </ul>
        {quoteError && <Alert tone="danger" className="mb-3">{quoteError}</Alert>}
        {fresh ? (
          <div className={loading ? "opacity-60 transition-opacity" : undefined} aria-busy={loading}>
            <TotalsSummary quote={fresh} shippingLabel={shippingLabel} />
          </div>
        ) : (
          <p className="text-sm text-muted">Calculando…</p>
        )}
        {fresh && !fresh.valid && (
          <Alert tone="warning" className="mt-3">
            Hay productos que no se pueden comprar. <Link href="/carrito" className="font-semibold underline">Revisá el carrito</Link>.
          </Alert>
        )}
        <Button type="submit" size="lg" className="mt-5 w-full" disabled={submitting || !fresh || !fresh.valid || loading}>
          {submitting ? "Enviando…" : paymentMethod === "MERCADOPAGO" ? "Confirmar e ir a pagar" : "Confirmar pedido"}
        </Button>
        <p className="mt-3 text-center text-xs text-muted">
          {paymentMethod === "MERCADOPAGO" ? "Vas a pagar en Mercado Pago." : "No se cobra nada ahora. Te contactamos para coordinar el pago y la entrega."}
        </p>
        {config.whatsapp && (
          <WhatsAppLink href={whatsappLink(config.whatsapp, "¡Hola! Tengo una consulta antes de hacer mi pedido.")} className="mt-3 block text-center text-sm font-semibold text-primary hover:underline">
            ¿Dudas? Escribinos por WhatsApp
          </WhatsAppLink>
        )}
      </Card>
    </form>
  );
}

function RadioCard({
  name,
  value,
  checked,
  onChange,
  title,
  description,
  badge,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  description?: string;
  badge?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary",
        checked ? "border-primary bg-primary-soft" : "border-line bg-surface hover:bg-surface-2",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-primary)]" />
      <span className="flex-1">
        <span className="flex items-center gap-2 text-sm font-semibold text-fg">
          {title}
          {badge && <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-bold text-success">{badge}</span>}
        </span>
        {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
      </span>
    </label>
  );
}
