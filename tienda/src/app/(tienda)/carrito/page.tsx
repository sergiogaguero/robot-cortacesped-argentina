import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { CartView } from "@/components/store/cart-view";

export const metadata: Metadata = { title: "Carrito", robots: { index: false } };

export default async function CartPage() {
  const settings = await getSettings();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-bold text-fg">Tu carrito</h1>
      <CartView couponsEnabled={settings.features.coupons.enabled} />
    </div>
  );
}
