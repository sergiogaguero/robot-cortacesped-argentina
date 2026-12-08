import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { BrandingForm } from "@/components/admin/branding-form";
import { AiTab, CatalogSourceCard, CheckoutTab, CurrencyTab, FeaturesTab, GeneralTab, IntegrationsTab, NotificationsTab } from "@/components/admin/settings-sections";
import { Tabs } from "@/components/admin/tabs";
import { requireAdmin } from "@/lib/auth";
import { monthSpentUsd } from "@/lib/ai/usage";
import { saveBrandingSettings } from "@/lib/admin/settings-actions";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getExchangeRate } from "@/lib/exchange";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Configuración" };

const TABS = [
  { key: "general", label: "General" },
  { key: "marca", label: "Marca y tema" },
  { key: "moneda", label: "Moneda y precios" },
  { key: "checkout", label: "Checkout y pagos" },
  { key: "funcionalidades", label: "Funcionalidades Argentina" },
  { key: "integraciones", label: "Integraciones" },
  { key: "ia", label: "IA" },
  { key: "notificaciones", label: "Notificaciones" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: raw } = await searchParams;
  const tab: TabKey = TABS.some((t) => t.key === raw) ? (raw as TabKey) : "general";
  const user = await requireAdmin();
  const s = await getSettings();

  return (
    <>
      <PageHeader title="Configuración" description="Todo lo que se puede ajustar de la tienda sin tocar código. Cada pestaña se guarda por separado." />
      <Tabs items={[...TABS]} current={tab} basePath="/admin/configuracion" />

      {tab === "general" && <GeneralTab s={s.store} />}

      {tab === "marca" && (
        <Card>
          <CardHeader title="Marca y tema" description="Colores, logo y textos principales de la tienda." />
          <CardBody>
            <BrandingForm action={saveBrandingSettings} initial={s.branding} storeName={s.store.name} />
          </CardBody>
        </Card>
      )}

      {tab === "moneda" && <CurrencyTab s={s.currency} rate={await getExchangeRate(s)} />}

      {tab === "checkout" && <CheckoutTab s={s.checkout} mpEnabled={s.features.mercadopago.enabled} />}

      {tab === "funcionalidades" && <FeaturesTab f={s.features} mpToken={Boolean(env.mpAccessToken)} />}

      {tab === "integraciones" && (
        <>
        <IntegrationsTab
          s={s.integrations}
          appUrl={env.appUrl}
          mpFeature={s.features.mercadopago.enabled}
          staff={await db.user.findMany({ where: { role: { in: ["ADMIN", "SELLER"] }, active: true }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } })}
          env={{
            metaAccessToken: Boolean(env.metaAccessToken),
            metaAppSecret: Boolean(env.metaAppSecret),
            metaVerifyToken: Boolean(env.metaVerifyToken),
            metaCapiToken: Boolean(env.metaCapiToken),
            mpAccessToken: Boolean(env.mpAccessToken),
            mpWebhookSecret: Boolean(env.mpWebhookSecret),
            cronSecret: Boolean(env.cronSecret),
          }}
        />
        <CatalogSourceCard
          s={s.integrations.catalogSource}
          lastSync={(await db.auditLog.findFirst({ where: { action: "catalog.sync" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }))?.createdAt ?? null}
        />
        </>
      )}

      {tab === "ia" && <AiTab s={s.ai} assistant={s.assistant} keyPresent={Boolean(env.anthropicKey)} spentUsd={await monthSpentUsd().catch(() => 0)} />}

      {tab === "notificaciones" && (
        <NotificationsTab s={s.notifications} provider={env.resendKey ? "resend" : env.smtpUrl ? "smtp" : "none"} adminEmail={user.email} notifyEmails={s.store.notifyEmails} />
      )}
    </>
  );
}
