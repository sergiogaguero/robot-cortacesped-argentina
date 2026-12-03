import Link from "next/link";
import type { Settings } from "@/lib/settings";
import { CartCount } from "./cart";
import { CartIcon, UserIcon } from "./icons";
import { MobileMenu, NavLinks } from "./nav";

/** Encabezado de la tienda: logo, navegación, carrito y (opcional) cuenta. */
export function StoreHeader({ settings }: { settings: Settings }) {
  const accounts = settings.features.customerAccounts.enabled;
  const links = [
    { href: "/productos", label: "Productos" },
    { href: "/contacto", label: "Contacto" },
    ...(settings.store.mainSiteUrl ? [{ href: settings.store.mainSiteUrl, label: "Sitio principal", external: true }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-header text-header-fg">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <MobileMenu links={[...links, ...(accounts ? [{ href: "/cuenta", label: "Mi cuenta" }] : [])]} />
        <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-[var(--radius-sm)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={settings.branding.logoUrl || "/brand/logo.png"} alt="" className="h-9 w-auto max-w-[120px] shrink-0 object-contain" />
          <span className="truncate text-sm font-bold leading-tight sm:text-base">{settings.store.name}</span>
        </Link>
        <nav aria-label="Principal" className="ml-auto hidden items-center gap-1 md:flex">
          <NavLinks links={links} />
        </nav>
        <div className="ml-auto flex items-center gap-1 md:ml-2">
          {accounts && (
            <Link
              href="/cuenta"
              className="hidden h-10 items-center gap-2 rounded-[var(--radius-sm)] px-3 text-sm font-medium hover:bg-header-fg/10 md:inline-flex"
            >
              <UserIcon /> Mi cuenta
            </Link>
          )}
          <Link
            href="/carrito"
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] hover:bg-header-fg/10"
            aria-label="Ver carrito"
          >
            <CartIcon width={22} height={22} />
            <CartCount className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-primary px-1 text-center text-[11px] font-bold leading-5 text-primary-fg" />
          </Link>
        </div>
      </div>
    </header>
  );
}
