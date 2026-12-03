"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/components/ui/cn";
import { CloseIcon, MenuIcon } from "./icons";

export type NavItem = { href: string; label: string; external?: boolean };

function isActive(pathname: string, href: string) {
  return href !== "/" && (pathname === href || pathname.startsWith(`${href}/`));
}

export function NavLinks({ links, vertical = false, onNavigate }: { links: NavItem[]; vertical?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      {links.map((l) => {
        const cls = cn(
          "rounded-[var(--radius-sm)] px-3 text-sm font-medium transition-colors hover:bg-header-fg/10",
          vertical ? "block py-3 text-base" : "inline-flex h-10 items-center",
          !l.external && isActive(pathname, l.href) && "bg-header-fg/10",
        );
        return l.external ? (
          <a key={l.href} href={l.href} className={cls} target="_blank" rel="noopener noreferrer" onClick={onNavigate}>
            {l.label} <span aria-hidden>↗</span>
          </a>
        ) : (
          <Link key={l.href} href={l.href} className={cls} onClick={onNavigate} aria-current={isActive(pathname, l.href) ? "page" : undefined}>
            {l.label}
          </Link>
        );
      })}
    </>
  );
}

/** Menú desplegable para celulares. */
export function MobileMenu({ links }: { links: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] hover:bg-header-fg/10"
        aria-expanded={open}
        aria-controls="menu-movil"
        aria-label={open ? "Cerrar menú" : "Abrir menú"}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <CloseIcon width={22} height={22} /> : <MenuIcon width={22} height={22} />}
      </button>
      {open && (
        <nav id="menu-movil" aria-label="Menú" className="absolute inset-x-0 top-16 border-b border-line bg-header px-4 pb-4 pt-2 shadow-[var(--shadow)]">
          <NavLinks links={links} vertical onNavigate={() => setOpen(false)} />
        </nav>
      )}
    </div>
  );
}
