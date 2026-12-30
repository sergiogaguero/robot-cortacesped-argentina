/**
 * Contenido de cada pestaña de Admin → Configuración (componentes de servidor).
 * Cada formulario guarda solo su sección mediante su server action.
 */
import { Alert, Badge, Card, CardBody, CardHeader, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import {
  saveCheckoutSettings,
  saveCurrencySettings,
  saveFeatureSettings,
  saveIntegrationSettings,
  saveNotificationSettings,
  savePushSettings,
  saveAiSettings,
  saveAssistantSettings,
  saveCatalogSource,
  saveStoreSettings,
  syncCatalogNow,
  testAi,
  sendTestEmail,
} from "@/lib/admin/settings-actions";
import { formatDate, PAYMENT_METHOD_LABEL, ROLE_LABEL } from "@/lib/format";
import { formatMoney } from "@/lib/pricing";
import type { RateInfo } from "@/lib/exchange";
import { PAYMENT_METHODS, type Settings } from "@/lib/settings-schema";
import { ActionForm } from "./action-form";
import { CopyField } from "./copy-button";
import { EnvChip } from "./env-chip";

const REPO_DOCS = "https://github.com/sergiogaguero/robot-cortacesped-argentina/blob/master/tienda/docs";

// ─────────────────────────── General ───────────────────────────

export function GeneralTab({ s }: { s: Settings["store"] }) {
  return (
    <Card>
      <CardHeader title="Datos de la tienda" description="Aparecen en el encabezado, el pie, los emails y los datos legales." />
      <CardBody>
        <ActionForm action={saveStoreSettings}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre de la tienda" htmlFor="name">
              <Input id="name" name="name" defaultValue={s.name} required maxLength={80} />
            </Field>
            <Field label="Razón social" htmlFor="legalName" hint="Se muestra en el pie y en los legales.">
              <Input id="legalName" name="legalName" defaultValue={s.legalName} />
            </Field>
            <Field label="CUIT" htmlFor="cuit">
              <Input id="cuit" name="cuit" defaultValue={s.cuit} placeholder="30-12345678-9" />
            </Field>
            <Field
              label="Leyenda de venta y garantía"
              htmlFor="sellerLegend"
              hint="Quién vende, factura y garantiza. Se muestra en el pie de la tienda, en la ficha del producto, en el pedido y en el email al comprador. Vacío = no se muestra."
              className="sm:col-span-2"
            >
              <Input id="sellerLegend" name="sellerLegend" defaultValue={s.sellerLegend} maxLength={200} placeholder="Vendido, facturado y garantizado por Empresa S.A., importador oficial TerraMow" />
            </Field>
            <Field label="Email de contacto" htmlFor="email">
              <Input id="email" name="email" type="email" defaultValue={s.email} />
            </Field>
            <Field label="Teléfono" htmlFor="phone">
              <Input id="phone" name="phone" defaultValue={s.phone} />
            </Field>
            <Field label="WhatsApp" htmlFor="whatsapp" hint="Formato internacional sin + ni espacios, ej. 5492494028837.">
              <Input id="whatsapp" name="whatsapp" defaultValue={s.whatsapp} inputMode="numeric" />
            </Field>
            <Field label="Dirección" htmlFor="address" className="sm:col-span-2">
              <Input id="address" name="address" defaultValue={s.address} />
            </Field>
            <Field label="Instagram" htmlFor="instagram">
              <Input id="instagram" name="instagram" type="url" defaultValue={s.instagram} placeholder="https://www.instagram.com/…" />
            </Field>
            <Field label="Facebook" htmlFor="facebook">
              <Input id="facebook" name="facebook" type="url" defaultValue={s.facebook} placeholder="https://www.facebook.com/…" />
            </Field>
            <Field label="Sitio principal" htmlFor="mainSiteUrl" hint="Web institucional, si es distinta de la tienda.">
              <Input id="mainSiteUrl" name="mainSiteUrl" type="url" defaultValue={s.mainSiteUrl} />
            </Field>
            <Field label="Emails para avisos" htmlFor="notifyEmails" hint="Reciben un aviso por cada pedido o lead nuevo. Separalos con comas." className="sm:col-span-2">
              <Textarea id="notifyEmails" name="notifyEmails" defaultValue={s.notifyEmails.join(", ")} rows={2} placeholder="ventas@tu-dominio.com.ar, dueño@tu-dominio.com.ar" />
            </Field>
          </div>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

// ─────────────────────────── Moneda ───────────────────────────

export function CurrencyTab({ s, rate }: { s: Settings["currency"]; rate: RateInfo }) {
  const sourceLabel = rate.source.startsWith("dolarapi")
    ? `DolarApi (${rate.source.split(":")[1]})`
    : rate.source.startsWith("bluelytics")
      ? `Bluelytics (${rate.source.split(":")[1]})`
      : rate.source;
  return (
    <div className="space-y-6">
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-muted">Cotización vigente (con recargo)</p>
            <p className="text-2xl font-bold tabular-nums text-fg">US$ 1 = {formatMoney(rate.rate, "ARS")}</p>
            <p className="text-xs text-muted">
              Fuente: {sourceLabel} · actualizada {formatDate(rate.fetchedAt, true)}
              {s.markupPct > 0 && ` · incluye ${s.markupPct} % de recargo`}
            </p>
          </div>
          {rate.stale && <Badge tone="warning">Desactualizada: no se pudo consultar la fuente</Badge>}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Moneda y precios" description="Los precios se cargan en la moneda base. Si es dólares, la tienda puede mostrar también el equivalente en pesos." />
        <CardBody>
          <ActionForm action={saveCurrencySettings}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Moneda base" htmlFor="base" hint="Cambiarla no convierte los precios cargados.">
                <Select id="base" name="base" defaultValue={s.base}>
                  <option value="USD">Dólares (US$)</option>
                  <option value="ARS">Pesos ($)</option>
                </Select>
              </Field>
              <Field label="Fuente de la cotización" htmlFor="rateSource" hint="Oficial y blue se consultan a DolarApi (con Bluelytics de respaldo) y se guardan 1 hora.">
                <Select id="rateSource" name="rateSource" defaultValue={s.rateSource}>
                  <option value="oficial">Dólar oficial (venta)</option>
                  <option value="blue">Dólar blue (venta)</option>
                  <option value="manual">Manual</option>
                </Select>
              </Field>
              <Field label="Cotización manual ($ por US$)" htmlFor="manualRate" hint="Se usa con la fuente Manual y como respaldo si no hay conexión.">
                <Input id="manualRate" name="manualRate" type="number" step="0.01" min="1" defaultValue={s.manualRate} required />
              </Field>
              <Field label="Recargo sobre la cotización (%)" htmlFor="markupPct" hint="Para cubrir variaciones del tipo de cambio. 0 = sin recargo.">
                <Input id="markupPct" name="markupPct" type="number" step="0.1" min="0" max="100" defaultValue={s.markupPct} />
              </Field>
            </div>
            <Checkbox name="showARS" defaultChecked={s.showARS} label="Mostrar el precio en pesos" hint="Solo aplica si la moneda base es dólares." />
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}

// ─────────────────────────── Checkout ───────────────────────────

export function CheckoutTab({ s, mpEnabled }: { s: Settings["checkout"]; mpEnabled: boolean }) {
  return (
    <Card>
      <CardHeader title="Checkout y pagos" description="Qué ve el comprador al enviar la solicitud de compra." />
      <CardBody>
        <ActionForm action={saveCheckoutSettings}>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-fg">Medios de pago que se ofrecen</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {PAYMENT_METHODS.map((m) => (
                <Checkbox
                  key={m}
                  name="paymentMethods"
                  value={m}
                  defaultChecked={s.paymentMethods.includes(m)}
                  label={PAYMENT_METHOD_LABEL[m] ?? m}
                  hint={m === "MERCADOPAGO" && !mpEnabled ? "El cobro online requiere activar Mercado Pago en Funcionalidades." : undefined}
                />
              ))}
            </div>
          </fieldset>
          <Field label="Instrucciones de pago" htmlFor="transferInstructions" hint="Se muestran al confirmar y en el email (ej. alias / CBU, o “te contactamos”).">
            <Textarea id="transferInstructions" name="transferInstructions" defaultValue={s.transferInstructions} rows={3} />
          </Field>
          <Field label="Mensaje de agradecimiento" htmlFor="thankYouMessage">
            <Textarea id="thankYouMessage" name="thankYouMessage" defaultValue={s.thankYouMessage} rows={2} />
          </Field>
          <Field label="Link a términos y condiciones" htmlFor="termsUrl" hint="Ruta interna (/legales/terminos) o URL completa.">
            <Input id="termsUrl" name="termsUrl" defaultValue={s.termsUrl} />
          </Field>
          <Checkbox name="requirePhone" defaultChecked={s.requirePhone} label="Teléfono obligatorio" hint="Recomendado: la mayoría de las ventas se cierran por WhatsApp." />
        </ActionForm>
      </CardBody>
    </Card>
  );
}

// ─────────────────────────── Funcionalidades Argentina ───────────────────────────

function Feature({ name, title, enabled, children, hint, warning }: { name: string; title: string; enabled: boolean; children?: React.ReactNode; hint: React.ReactNode; warning?: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-line p-4">
      <div className="flex items-start justify-between gap-3">
        <Checkbox name={`${name}.enabled`} defaultChecked={enabled} label={title} hint={hint} />
        <Badge tone={enabled ? "success" : "neutral"} className="shrink-0">
          {enabled ? "Activa" : "Apagada"}
        </Badge>
      </div>
      {warning && <Alert tone="warning" className="mt-3">{warning}</Alert>}
      {children && <div className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-3">{children}</div>}
    </div>
  );
}

export function FeaturesTab({ f, mpToken }: { f: Settings["features"]; mpToken: boolean }) {
  return (
    <Card>
      <CardHeader
        title="Funcionalidades para e-commerce en Argentina"
        description="Todas arrancan apagadas y las podés prender cuando quieras. El estado de cada una se guarda al tocar “Guardar cambios”."
      />
      <CardBody>
        <ActionForm action={saveFeatureSettings}>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Precios y cobro</h3>
          <Feature name="installments" title="Cuotas" enabled={f.installments.enabled} hint="Muestra “N cuotas de $X” junto al precio.">
            <Field label="Cantidad de cuotas" htmlFor="installments.count">
              <Input id="installments.count" name="installments.count" type="number" min={2} max={24} defaultValue={f.installments.count} />
            </Field>
            <Field label="Recargo total (%)" htmlFor="installments.surchargePct" hint="0 = sin interés.">
              <Input id="installments.surchargePct" name="installments.surchargePct" type="number" min={0} step="0.1" defaultValue={f.installments.surchargePct} />
            </Field>
            <Field label="Texto" htmlFor="installments.label" hint="Se muestra solo si no hay recargo.">
              <Input id="installments.label" name="installments.label" defaultValue={f.installments.label} />
            </Field>
          </Feature>
          <Feature name="transferDiscount" title="Descuento por transferencia / efectivo" enabled={f.transferDiscount.enabled} hint="Muestra el precio con descuento y lo aplica al elegir esos medios de pago.">
            <Field label="Descuento (%)" htmlFor="transferDiscount.pct">
              <Input id="transferDiscount.pct" name="transferDiscount.pct" type="number" min={0} max={50} step="0.5" defaultValue={f.transferDiscount.pct} />
            </Field>
          </Feature>
          <Feature
            name="mercadopago"
            title="Mercado Pago (Checkout Pro)"
            enabled={f.mercadopago.enabled}
            hint="El comprador puede pagar online al enviar el pedido. Ver Integraciones para el webhook."
            warning={!mpToken ? "Falta la variable de entorno MP_ACCESS_TOKEN: aunque la actives, no se va a ofrecer el pago online." : undefined}
          />

          <h3 className="pt-2 text-sm font-semibold uppercase tracking-wide text-muted">Normativa y datos fiscales</h3>
          <Feature
            name="taxTransparency"
            title="Transparencia fiscal (Ley 27.743)"
            enabled={f.taxTransparency.enabled}
            hint="Muestra el precio sin impuestos nacionales (IVA) debajo del precio final, como exige el Régimen de Transparencia Fiscal al Consumidor."
          >
            <Field label="Alícuota de IVA (%)" htmlFor="taxTransparency.ivaPct">
              <Input id="taxTransparency.ivaPct" name="taxTransparency.ivaPct" type="number" min={0} max={30} step="0.5" defaultValue={f.taxTransparency.ivaPct} />
            </Field>
          </Feature>
          <Feature name="invoicing" title="Facturación A / B" enabled={f.invoicing.enabled} hint="Pide DNI o CUIT en el checkout para emitir la factura.">
            <div className="sm:col-span-3">
              <Checkbox name="invoicing.askTaxCondition" defaultChecked={f.invoicing.askTaxCondition} label="Preguntar condición frente al IVA" hint="Responsable Inscripto → Factura A; Consumidor Final / Monotributo → Factura B." />
            </div>
          </Feature>
          <Feature
            name="regretButton"
            title="Botón de arrepentimiento (Res. 424/2020)"
            enabled={f.regretButton.enabled}
            hint="Agrega el link “Botón de arrepentimiento” en el pie para revocar una compra dentro de los 10 días. Obligatorio para ventas online."
          />
          <Feature name="consumerDefense" title="Defensa del Consumidor (Res. 38/2017)" enabled={f.consumerDefense.enabled} hint="Muestra en el pie el link al formulario de reclamos de Defensa del Consumidor.">
            <Field label="URL" htmlFor="consumerDefense.url" className="sm:col-span-3">
              <Input id="consumerDefense.url" name="consumerDefense.url" type="url" defaultValue={f.consumerDefense.url} />
            </Field>
          </Feature>
          <Feature name="dataFiscal" title="Data Fiscal (ARCA, ex AFIP)" enabled={f.dataFiscal.enabled} hint="Muestra el QR de Data Fiscal en el pie. El link y la imagen se obtienen en ARCA.">
            <Field label="Link de Data Fiscal" htmlFor="dataFiscal.url" className="sm:col-span-3">
              <Input id="dataFiscal.url" name="dataFiscal.url" type="url" defaultValue={f.dataFiscal.url} placeholder="https://qr.afip.gob.ar/?qr=…" />
            </Field>
            <Field label="Imagen del QR (opcional)" htmlFor="dataFiscal.imageUrl" className="sm:col-span-3">
              <Input id="dataFiscal.imageUrl" name="dataFiscal.imageUrl" defaultValue={f.dataFiscal.imageUrl} placeholder="https://www.afip.gob.ar/images/f960/DATAWEB.jpg" />
            </Field>
          </Feature>

          <h3 className="pt-2 text-sm font-semibold uppercase tracking-wide text-muted">Entrega</h3>
          <Feature name="shipping" title="Envío a domicilio" enabled={f.shipping.enabled} hint="Calcula el costo de envío según la provincia. Las zonas y precios se cargan en Admin → Envíos." />
          <Feature name="pickup" title="Retiro / entrega a coordinar" enabled={f.pickup.enabled} hint="Ofrece retirar el pedido o coordinar la entrega sin costo calculado.">
            <Field label="Dirección o aclaración" htmlFor="pickup.address" className="sm:col-span-3">
              <Input id="pickup.address" name="pickup.address" defaultValue={f.pickup.address} />
            </Field>
          </Feature>

          <h3 className="pt-2 text-sm font-semibold uppercase tracking-wide text-muted">Tienda</h3>
          <Feature name="coupons" title="Cupones de descuento" enabled={f.coupons.enabled} hint="Muestra el campo “Tengo un cupón” en el checkout. Los cupones se cargan en Admin → Cupones." />
          <Feature name="customerAccounts" title="Cuentas de cliente" enabled={f.customerAccounts.enabled} hint="Permite que los compradores se registren y vean el historial de sus pedidos." />
          <Feature name="stockTracking" title="Control de stock" enabled={f.stockTracking.enabled} hint="Descuenta unidades con cada venta. Apagado, solo se usa “en stock / sin stock”." />
        </ActionForm>
      </CardBody>
    </Card>
  );
}

// ─────────────────────────── Integraciones ───────────────────────────

export type EnvStatus = { metaAccessToken: boolean; metaAppSecret: boolean; metaVerifyToken: boolean; metaCapiToken: boolean; mpAccessToken: boolean; mpWebhookSecret: boolean; cronSecret: boolean };

export function IntegrationsTab({
  s,
  env,
  appUrl,
  staff,
  mpFeature,
}: {
  s: Settings["integrations"];
  env: EnvStatus;
  appUrl: string;
  staff: { id: string; name: string; role: string }[];
  mpFeature: boolean;
}) {
  return (
    <ActionForm action={saveIntegrationSettings}>
      <Card>
        <CardHeader
          title="Meta Lead Ads (Facebook / Instagram)"
          description="Los formularios de anuncios entran solos como leads al CRM."
          actions={
            <a href={`${REPO_DOCS}/META-LEADS.md`} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">
              Guía de configuración (docs/META-LEADS.md)
            </a>
          }
        />
        <CardBody className="space-y-4">
          <Checkbox name="metaLeads.enabled" defaultChecked={s.metaLeads.enabled} label="Recibir leads de Meta" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="ID de la página de Facebook" htmlFor="metaLeads.pageId" hint="Solo se aceptan leads de esta página. Vacío = cualquiera.">
              <Input id="metaLeads.pageId" name="metaLeads.pageId" defaultValue={s.metaLeads.pageId} inputMode="numeric" />
            </Field>
            <Field label="Asignar automáticamente a" htmlFor="metaLeads.autoAssignToId">
              <Select id="metaLeads.autoAssignToId" name="metaLeads.autoAssignToId" defaultValue={s.metaLeads.autoAssignToId}>
                <option value="">Nadie (quedan sin asignar)</option>
                {staff.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({ROLE_LABEL[u.role]})
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="URL del webhook (cargala en la app de Meta)">
            <CopyField value={`${appUrl}/api/integrations/meta/webhook`} />
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium text-fg">Variables de entorno</p>
            <div className="flex flex-wrap gap-2">
              <EnvChip name="META_ACCESS_TOKEN" present={env.metaAccessToken} />
              <EnvChip name="META_APP_SECRET" present={env.metaAppSecret} />
              <EnvChip name="META_VERIFY_TOKEN" present={env.metaVerifyToken} />
            </div>
            <p className="mt-1.5 text-xs text-muted">Por seguridad los valores nunca se muestran. Se cargan en el hosting (Vercel → Settings → Environment Variables).</p>
          </div>
          {s.metaLeads.enabled && !(env.metaAccessToken && env.metaAppSecret && env.metaVerifyToken) && (
            <Alert tone="warning">La integración está activa pero faltan variables de entorno: los leads no van a poder ingresar.</Alert>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Redes: mensajes, comentarios y métricas"
          description="Instagram Direct, Messenger y comentarios entran al panel; las métricas se ven en Métricas de redes. Usa la página de arriba y su Instagram vinculado."
          actions={
            <a href={`${REPO_DOCS}/REDES.md`} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">
              Guía de configuración (docs/REDES.md)
            </a>
          }
        />
        <CardBody className="space-y-4">
          <Checkbox name="social.enabled" defaultChecked={s.social.enabled} label="Recibir mensajes y comentarios, y sincronizar métricas" />
          <Checkbox
            name="social.createLeads"
            defaultChecked={s.social.createLeads}
            label="Crear un lead automáticamente con la primera consulta de cada persona"
            hint="Apagado (recomendado): el lead lo crea el vendedor desde la conversación, con el botón “Crear lead”. Prendido: cada persona que escribe por primera vez entra sola como lead."
          />
          <Checkbox
            name="social.messengerDirect"
            defaultChecked={s.social.messengerDirect}
            label="Enviar las respuestas de Messenger desde el CRM"
            hint="Prendelo solo si Meta aprobó el permiso de mensajes para la app. Apagado: el CRM copia la respuesta y abre Business Suite para pegarla."
          />
          <Field label="Asignar los leads de redes a" htmlFor="social.autoAssignToId">
            <Select id="social.autoAssignToId" name="social.autoAssignToId" defaultValue={s.social.autoAssignToId} className="sm:max-w-sm">
              <option value="">Nadie (quedan sin asignar)</option>
              {staff.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({ROLE_LABEL[u.role]})
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <EnvChip name="META_ACCESS_TOKEN" present={env.metaAccessToken} />
            <EnvChip name="CRON_SECRET" present={env.cronSecret} optional />
          </div>
          <p className="text-xs text-muted">CRON_SECRET activa la actualización diaria automática de métricas. Los permisos y campos de webhook que hay que sumar en Meta están en la guía.</p>
          {s.social.enabled && !s.metaLeads.pageId && <Alert tone="warning">Falta el ID de la página de Facebook (arriba).</Alert>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Píxel de Meta y Conversions API" description="Mide visitas y solicitudes de compra para optimizar los anuncios." />
        <CardBody className="space-y-4">
          <Checkbox name="metaPixel.enabled" defaultChecked={s.metaPixel.enabled} label="Activar el píxel en la tienda" />
          <Field label="ID del píxel / dataset" htmlFor="metaPixel.pixelId">
            <Input id="metaPixel.pixelId" name="metaPixel.pixelId" defaultValue={s.metaPixel.pixelId} inputMode="numeric" className="sm:max-w-xs" />
          </Field>
          <Checkbox
            name="metaPixel.capiEnabled"
            defaultChecked={s.metaPixel.capiEnabled}
            label="Enviar también por Conversions API (servidor)"
            hint="Más preciso que solo el píxel (no lo bloquean los navegadores). Requiere META_CAPI_TOKEN."
          />
          <div className="flex flex-wrap gap-2">
            <EnvChip name="META_CAPI_TOKEN" present={env.metaCapiToken} optional={!s.metaPixel.capiEnabled} />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Google Analytics 4" />
        <CardBody className="space-y-4">
          <Checkbox name="ga4.enabled" defaultChecked={s.ga4.enabled} label="Activar Google Analytics" />
          <Field label="ID de medición" htmlFor="ga4.measurementId" hint="Lo encontrás en GA4 → Administrar → Flujos de datos.">
            <Input id="ga4.measurementId" name="ga4.measurementId" defaultValue={s.ga4.measurementId} placeholder="G-XXXXXXXXXX" className="font-mono sm:max-w-xs" />
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Mercado Pago" description="El cobro online se activa en Funcionalidades; acá ves si está todo listo." />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={mpFeature ? "success" : "neutral"}>{mpFeature ? "Funcionalidad activa" : "Funcionalidad apagada"}</Badge>
            <EnvChip name="MP_ACCESS_TOKEN" present={env.mpAccessToken} optional={!mpFeature} />
            <EnvChip name="MP_WEBHOOK_SECRET" present={env.mpWebhookSecret} optional />
          </div>
          <Field label="URL de notificaciones (webhook) para Mercado Pago" hint="Cargala en Tus integraciones → Webhooks, evento “Pagos”.">
            <CopyField value={`${appUrl}/api/payments/mercadopago/webhook`} />
          </Field>
        </CardBody>
      </Card>
    </ActionForm>
  );
}

// ─────────────────────────── Catálogo compartido ───────────────────────────

export function CatalogSourceCard({ s, lastSync }: { s: Settings["integrations"]["catalogSource"]; lastSync: Date | null }) {
  return (
    <Card className="mt-6">
      <CardHeader
        title="Catálogo compartido"
        description="Tomar modelos, precios y stock de otra tienda que usa esta misma plataforma, para que las dos marcas muestren siempre lo mismo."
      />
      <CardBody className="space-y-4">
        <ActionForm action={saveCatalogSource} submitLabel="Guardar">
          <div className="space-y-4">
            <Checkbox
              name="catalogSource.enabled"
              defaultChecked={s.enabled}
              label="Actualizar el catálogo todos los días desde la tienda de origen"
              hint="Pisa nombre, textos, especificaciones, precios, versiones y stock de los productos que coinciden. No toca las fotos que ya cargaste, el estado de cada producto ni los productos propios."
            />
            <Field label="Dirección de la tienda de origen" htmlFor="catalogSource.url" hint="Ej. https://tienda.robotscortacesped.com.ar">
              <Input id="catalogSource.url" name="catalogSource.url" type="url" defaultValue={s.url} placeholder="https://…" className="sm:max-w-md" />
            </Field>
          </div>
        </ActionForm>
        {s.url && (
          <div className="border-t border-line pt-4">
            <ActionForm action={syncCatalogNow} submitLabel="Sincronizar ahora" pendingLabel="Sincronizando…" submitVariant="outline" confirm="Se van a actualizar precios, textos y stock de los productos con los de la tienda de origen. ¿Seguimos?">
              <p className="text-sm text-muted">{lastSync ? `Última sincronización: ${formatDate(lastSync, true)}.` : "Todavía no se sincronizó."}</p>
            </ActionForm>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

// ─────────────────────────── IA ───────────────────────────

const AI_MODEL_LABEL: Record<string, string> = {
  "claude-haiku-5-5": "Claude Haiku 5.5 — rápido y económico (recomendado)",
  "claude-sonnet-5-5": "Claude Sonnet 5.5 — más fino, unas 15 veces más caro",
};

export function AiTab({ s, assistant, keyPresent, spentUsd }: { s: Settings["ai"]; assistant: Settings["assistant"]; keyPresent: boolean; spentUsd: number }) {
  const capReached = s.monthlyCapUsd > 0 && spentUsd >= s.monthlyCapUsd;
  return (
    <div className="space-y-6">
      {!keyPresent && (
        <Alert tone="warning">
          Falta la variable <code>ANTHROPIC_API_KEY</code> en Vercel. Sin la clave, la IA no funciona aunque esté activada.
        </Alert>
      )}
      {capReached && (
        <Alert tone="warning">
          Se alcanzó el tope de este mes (US$ {spentUsd.toFixed(2)} de US$ {s.monthlyCapUsd}). La IA queda en pausa hasta el mes que viene o hasta que subas el tope.
        </Alert>
      )}
      <ActionForm action={saveAiSettings}>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Copiloto de IA" description="Ayuda al vendedor a priorizar, resumir y responder. Nada se le envía a un cliente sin que alguien toque Enviar." />
            <CardBody className="space-y-4">
              <Checkbox name="enabled" defaultChecked={s.enabled} label="Activar la IA" hint="Apagada, el panel funciona igual que siempre." />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Modelo" htmlFor="model">
                  <Select id="model" name="model" defaultValue={s.model}>
                    {Object.entries(AI_MODEL_LABEL).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Tope mensual (US$)" htmlFor="monthlyCapUsd" hint={`Gastado este mes: US$ ${spentUsd.toFixed(2)}. Al llegar al tope la IA se pausa sola. 0 = sin tope.`}>
                  <Input id="monthlyCapUsd" name="monthlyCapUsd" type="number" min={0} step="0.5" defaultValue={s.monthlyCapUsd} />
                </Field>
              </div>
              <Field label="Tono" htmlFor="tone" hint="Cómo tiene que escribir la IA.">
                <Input id="tone" name="tone" defaultValue={s.tone} maxLength={500} />
              </Field>
              <Field
                label="Instrucciones para la IA"
                htmlFor="instructions"
                hint="Lo que tiene que saber o respetar: promociones vigentes, qué no prometer, cómo derivar a una persona. El catálogo, los precios, los envíos y las respuestas rápidas ya los toma sola."
              >
                <Textarea id="instructions" name="instructions" defaultValue={s.instructions} rows={6} maxLength={4000} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Qué hace" description="Cada función se prende o se apaga por separado." />
            <CardBody className="space-y-3">
              <Checkbox name="triage" defaultChecked={s.triage} label="Clasificar y resumir cada conversación" hint="Intención, temperatura y un resumen de una línea, para ordenar la bandeja por prioridad." />
              <Checkbox name="drafts" defaultChecked={s.drafts} label="Sugerir la respuesta" hint="Un borrador con datos reales de la tienda, que el vendedor edita y envía." />
              <Checkbox name="extractContact" defaultChecked={s.extractContact} label="Detectar datos del cliente" hint="Teléfono, email, localidad y tamaño del jardín que la persona haya escrito." />
              <Checkbox name="dailyBrief" defaultChecked={s.dailyBrief} label="Resumen diario" hint="Lo importante del día, arriba de Hoy y en el email de la mañana." />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Límites" description="Valores avanzados. Los que vienen cargados funcionan bien para la mayoría." />
            <CardBody>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Segundos entre clasificaciones" htmlFor="triageMinIntervalSec" hint="Mínimo entre dos clasificaciones de la misma conversación.">
                  <Input id="triageMinIntervalSec" name="triageMinIntervalSec" type="number" min={0} max={3600} defaultValue={s.triageMinIntervalSec} />
                </Field>
                <Field label="Mensajes que ve la IA" htmlFor="maxMessages" hint="Los más recientes de cada conversación.">
                  <Input id="maxMessages" name="maxMessages" type="number" min={4} max={200} defaultValue={s.maxMessages} />
                </Field>
                <Field label="Largo de la respuesta sugerida" htmlFor="draftMaxChars" hint="En caracteres.">
                  <Input id="draftMaxChars" name="draftMaxChars" type="number" min={100} max={2000} defaultValue={s.draftMaxChars} />
                </Field>
                <Field label="Largo del conocimiento" htmlFor="maxKnowledgeChars" hint="Caracteres de catálogo, envíos y respuestas rápidas que se le pasan.">
                  <Input id="maxKnowledgeChars" name="maxKnowledgeChars" type="number" min={2000} max={100000} step={1000} defaultValue={s.maxKnowledgeChars} />
                </Field>
                <Field label="Ítems del resumen diario" htmlFor="briefMaxItems" hint="Máximo por lista.">
                  <Input id="briefMaxItems" name="briefMaxItems" type="number" min={3} max={100} defaultValue={s.briefMaxItems} />
                </Field>
              </div>
            </CardBody>
          </Card>
        </div>
      </ActionForm>

      <Card>
        <CardHeader
          title="Asistente del vendedor"
          description="Un chat en el panel para preguntar por leads, mensajes, comentarios, pedidos y clientes, y por cómo usar la app. Necesita que la IA esté activada."
        />
        <CardBody>
          <ActionForm action={saveAssistantSettings}>
            <div className="space-y-4">
              <Checkbox name="enabled" defaultChecked={assistant.enabled} label="Activar el asistente" hint="Aparece como “Asistente” en el menú del panel de ventas." />
              <Checkbox
                name="allowActions"
                defaultChecked={assistant.allowActions}
                label="Permitir que proponga acciones"
                hint="Responder comentarios y mensajes de redes, cargar leads, clientes y pedidos, cambiar pedidos, dar de alta y editar productos, agendar seguimientos, cambiar el estado de un lead, asignarlo, dejar notas y, solo a administradores, borrar un lead. Nada se ejecuta sin que la persona toque Confirmar."
              />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Preguntas por hora" htmlFor="maxQuestionsPerHour" hint="Máximo por persona.">
                  <Input id="maxQuestionsPerHour" name="maxQuestionsPerHour" type="number" min={1} max={500} defaultValue={assistant.maxQuestionsPerHour} />
                </Field>
                <Field label="Largo de la pregunta" htmlFor="maxQuestionChars" hint="En caracteres.">
                  <Input id="maxQuestionChars" name="maxQuestionChars" type="number" min={100} max={4000} step={100} defaultValue={assistant.maxQuestionChars} />
                </Field>
                <Field label="Largo de la respuesta" htmlFor="maxAnswerTokens" hint="En tokens (unas 3 letras cada uno). Si las respuestas salen cortadas, subilo.">
                  <Input id="maxAnswerTokens" name="maxAnswerTokens" type="number" min={500} max={8000} step={500} defaultValue={assistant.maxAnswerTokens} />
                </Field>
                <Field label="Pasos por pregunta" htmlFor="maxSteps" hint="Consultas a la IA que puede encadenar para responder.">
                  <Input id="maxSteps" name="maxSteps" type="number" min={1} max={12} defaultValue={assistant.maxSteps} />
                </Field>
                <Field label="Intercambios que recuerda" htmlFor="historyTurns" hint="Preguntas y respuestas anteriores que tiene en cuenta.">
                  <Input id="historyTurns" name="historyTurns" type="number" min={0} max={20} defaultValue={assistant.historyTurns} />
                </Field>
                <Field label="Resultados por búsqueda" htmlFor="maxResults" hint="Cuántos leads, pedidos o mensajes trae cada consulta.">
                  <Input id="maxResults" name="maxResults" type="number" min={3} max={30} defaultValue={assistant.maxResults} />
                </Field>
              </div>
              <p className="text-xs text-muted">
                No se configuran a propósito: los temas (solo la tienda, las ventas y el panel) y la lista de consultas y acciones que puede hacer. No tiene acceso a esta configuración, a las integraciones, a los usuarios
                ni a la auditoría, y usa los permisos de quien le pregunta.
              </p>
            </div>
          </ActionForm>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Probar" description="Escribí una consulta como la haría un cliente y mirá qué respondería la IA. No se envía a nadie. Guardá los cambios antes de probar." />
        <CardBody>
          <ActionForm action={testAi} submitLabel="Probar" pendingLabel="Consultando…" submitVariant="outline">
            <Field label="Consulta de ejemplo" htmlFor="question">
              <Input id="question" name="question" defaultValue="¿Cuánto sale el V1000 y hacen envíos a Córdoba?" maxLength={500} />
            </Field>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}

// ─────────────────────────── Notificaciones ───────────────────────────

export function NotificationsTab({ s, provider, adminEmail, notifyEmails }: { s: Settings["notifications"]; provider: "resend" | "smtp" | "none"; adminEmail: string; notifyEmails: string[] }) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Avisos por email" />
        <CardBody>
          <ActionForm action={saveNotificationSettings}>
            <Checkbox
              name="notifyTeam"
              defaultChecked={s.notifyTeam}
              label="Avisar al equipo por cada pedido o lead nuevo"
              hint={notifyEmails.length ? `Se envía a: ${notifyEmails.join(", ")}` : "No hay emails cargados: agregalos en la pestaña General."}
            />
            <Checkbox name="confirmToCustomer" defaultChecked={s.confirmToCustomer} label="Enviar confirmación al comprador" hint="Email con el resumen del pedido y los próximos pasos." />
            <Checkbox
              name="dailyDigest"
              defaultChecked={s.dailyDigest}
              label="Resumen “Para hoy” a cada vendedor"
              hint="Todas las mañanas (≈ 7:40): seguimientos, mensajes sin responder, leads y pedidos sin contactar. Requiere CRON_SECRET."
            />
          </ActionForm>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Avisos en el celular" description="Cada persona los activa en Mi perfil → Avisos en este dispositivo." />
        <CardBody>
          <ActionForm action={savePushSettings}>
            <Checkbox name="newMessage" defaultChecked={s.push.newMessage} label="Avisar por cada mensaje nuevo de Instagram o Messenger" />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Con sonido desde (hora)" htmlFor="soundFrom" hint="Fuera de horario llega en silencio">
                <Input id="soundFrom" name="soundFrom" type="number" min={0} max={23} defaultValue={s.push.soundFrom} />
              </Field>
              <Field label="Con sonido hasta (hora)" htmlFor="soundTo">
                <Input id="soundTo" name="soundTo" type="number" min={1} max={24} defaultValue={s.push.soundTo} />
              </Field>
              <Field label="Minutos entre avisos" htmlFor="minGapMin" hint="De una misma charla sin contestar">
                <Input id="minGapMin" name="minGapMin" type="number" min={0} max={1440} defaultValue={s.push.minGapMin} />
              </Field>
            </div>
            <Checkbox name="attentionAll" defaultChecked={s.push.attentionAll} label="Poner cada mensaje nuevo en Para atender" hint="Sale de la lista al contestar. Si lo apagás, solo entran las charlas que marque alguien del equipo." />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Segundo aviso (minutos)" htmlFor="escalateMin" hint="Si nadie tomó la charla. 0 = no insistir">
                <Input id="escalateMin" name="escalateMin" type="number" min={0} max={1440} defaultValue={s.push.escalateMin} />
              </Field>
            </div>
            <Checkbox name="escalateEmail" defaultChecked={s.push.escalateEmail} label="Mandar el segundo aviso también por email" />
          </ActionForm>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Proveedor de email" description="Se configura con variables de entorno en el hosting." />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Badge tone={provider === "resend" ? "success" : "neutral"}>Resend {provider === "resend" ? "· en uso" : ""}</Badge>
            <Badge tone={provider === "smtp" ? "success" : "neutral"}>SMTP {provider === "smtp" ? "· en uso" : ""}</Badge>
          </div>
          {provider === "none" ? (
            <Alert tone="warning">
              No hay proveedor configurado: los emails no se envían (los pedidos y leads se ven igual en el panel). Cargá RESEND_API_KEY o SMTP_URL.
            </Alert>
          ) : (
            <ActionForm action={sendTestEmail} submitLabel="Enviar email de prueba" pendingLabel="Enviando…" submitVariant="outline">
              <p className="text-sm text-muted">Se envía a tu email: {adminEmail}</p>
            </ActionForm>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
