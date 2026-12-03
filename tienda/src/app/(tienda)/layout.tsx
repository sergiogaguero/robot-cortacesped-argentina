import { Suspense } from "react";
import { getSettings } from "@/lib/settings";
import { CartProvider } from "@/components/store/cart";
import { Tracker } from "@/components/store/tracker";
import { StoreHeader } from "@/components/store/header";
import { StoreFooter } from "@/components/store/footer";
import { FloatingWhatsApp } from "@/components/store/floating-whatsapp";
import { StoreScripts } from "@/components/store/scripts";

export const dynamic = "force-dynamic";

/** Layout de la tienda pública. */
export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <CartProvider>
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[var(--radius-sm)] focus:bg-surface focus:px-4 focus:py-2 focus:text-fg focus:shadow-[var(--shadow)]"
      >
        Saltar al contenido
      </a>
      {settings.branding.announcement && (
        <div className="bg-primary px-4 py-2 text-center text-xs font-medium text-primary-fg sm:text-sm">{settings.branding.announcement}</div>
      )}
      <StoreHeader settings={settings} />
      <main id="contenido" className="min-h-[60dvh]">
        {children}
      </main>
      <StoreFooter settings={settings} />
      <FloatingWhatsApp phone={settings.store.whatsapp} />
      <Suspense fallback={null}>
        <Tracker />
      </Suspense>
      <StoreScripts settings={settings} />
    </CartProvider>
  );
}
