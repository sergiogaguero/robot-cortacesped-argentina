import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/auth";
import { paymentOptions } from "@/lib/store/server";
import type { CheckoutConfig } from "@/lib/store/types";
import { CheckoutForm } from "@/components/store/checkout-form";

export const metadata: Metadata = { title: "Finalizar pedido", robots: { index: false, follow: false } };

export default async function CheckoutPage() {
  const settings = await getSettings();
  const f = settings.features;
  const user = f.customerAccounts.enabled ? await getCurrentUser() : null;

  const config: CheckoutConfig = {
    invoicing: { enabled: f.invoicing.enabled, askTaxCondition: f.invoicing.askTaxCondition },
    shipping: f.shipping.enabled,
    pickup: { enabled: f.pickup.enabled, address: f.pickup.address },
    coupons: f.coupons.enabled,
    paymentMethods: paymentOptions(settings),
    termsUrl: settings.checkout.termsUrl || "/legales/terminos",
    whatsapp: settings.store.whatsapp,
    defaults: { name: user?.name ?? "", email: user?.email ?? "", phone: user?.phone ?? "" },
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-bold text-fg">Finalizar pedido</h1>
      <CheckoutForm config={config} />
    </div>
  );
}
