import Link from "next/link";
import type { CurrentUser } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { PanelNav, type NavItem } from "./nav";

const SELLER_NAV: NavItem[] = [
  { href: "/panel", label: "Inicio", icon: "home" },
  { href: "/panel/hoy", label: "Hoy", icon: "today" },
  { href: "/panel/pedidos", label: "Pedidos", icon: "cart" },
  { href: "/panel/leads", label: "Leads", icon: "inbox" },
  { href: "/panel/redes", label: "Mensajes de redes", icon: "chat" },
  { href: "/panel/comentarios", label: "Comentarios", icon: "comment" },
  { href: "/panel/clientes", label: "Clientes", icon: "users" },
  { href: "/panel/productos", label: "Productos", icon: "box" },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Métricas", icon: "chart" },
  { href: "/admin/redes", label: "Métricas de redes", icon: "heart" },
  { href: "/admin/respuestas", label: "Respuestas rápidas", icon: "bolt" },
  { href: "/admin/configuracion", label: "Configuración", icon: "settings" },
  { href: "/admin/envios", label: "Envíos", icon: "truck" },
  { href: "/admin/cupones", label: "Cupones", icon: "tag" },
  { href: "/admin/categorias", label: "Categorías", icon: "folder" },
  { href: "/admin/usuarios", label: "Usuarios", icon: "shield" },
  { href: "/admin/auditoria", label: "Auditoría", icon: "list" },
];

/** Estructura común del panel de ventas y del de administración. */
export async function PanelShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const s = await getSettings();
  const sections = [{ title: "Ventas y CRM", items: SELLER_NAV }, ...(user.role === "ADMIN" ? [{ title: "Administración", items: ADMIN_NAV }] : [])];
  return (
    <div className="min-h-dvh bg-bg lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-line bg-surface lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0">
        <div className="flex h-full flex-col">
          <Link href="/panel" className="flex items-center gap-3 py-4 pr-24 pl-5 lg:pr-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.branding.logoUrl} alt="" className="h-8 w-auto max-w-[96px] object-contain" />
            <span className="text-sm font-bold leading-tight text-fg">{s.store.name}</span>
          </Link>
          <PanelNav sections={sections} />
          <div className="mt-auto hidden border-t border-line px-5 py-4 lg:block">
            <p className="truncate text-sm font-semibold text-fg">{user.name}</p>
            <p className="truncate text-xs text-muted">
              {ROLE_LABEL[user.role]} · {user.email}
            </p>
            <div className="mt-3 flex gap-3 text-xs">
              <Link href="/panel/perfil" className="text-muted hover:text-fg">
                Mi perfil
              </Link>
              <Link href="/" className="text-muted hover:text-fg">
                Ver tienda ↗
              </Link>
              <form action="/salir" method="post">
                <button className="text-muted hover:text-danger">Salir</button>
              </form>
            </div>
          </div>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
  );
}
