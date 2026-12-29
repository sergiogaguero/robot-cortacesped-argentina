import Link from "next/link";
import type { CurrentUser } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { db } from "@/lib/db";
import { panelTheme, parseColorMode } from "@/lib/panel/color-mode";
import { switchColorMode } from "@/lib/panel/profile";
import { getSettings } from "@/lib/settings";
import { AssistantFab } from "./assistant-fab";
import { PanelPwa } from "./install-app";
import { PanelNav, type NavItem } from "./nav";

const SELLER_NAV: NavItem[] = [
  { href: "/panel/hoy", label: "Hoy", icon: "today" },
  { href: "/panel/pedidos", label: "Pedidos", icon: "cart" },
  { href: "/panel/leads", label: "Leads", icon: "inbox" },
  { href: "/panel/redes", label: "Mensajes de redes", icon: "chat" },
  { href: "/panel/comentarios", label: "Comentarios", icon: "comment" },
  { href: "/panel/clientes", label: "Clientes", icon: "users" },
  { href: "/panel/productos", label: "Productos", icon: "box" },
];

/** Solo aparece si la IA y el asistente están activados. */
const ASSISTANT_ITEM: NavItem = { href: "/panel/asistente", label: "Asistente", icon: "spark" };

const CASH_ITEM: NavItem = { href: "/panel/caja", label: "Caja", icon: "wallet" };

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Métricas", icon: "chart" },
  { href: "/admin/redes", label: "Métricas de redes", icon: "heart" },
  { href: "/admin/respuestas", label: "Respuestas rápidas", icon: "bolt" },
  { href: "/admin/ia", label: "IA de respuestas", icon: "spark" },
  { href: "/admin/configuracion", label: "Configuración", icon: "settings" },
  { href: "/admin/envios", label: "Envíos", icon: "truck" },
  { href: "/admin/cupones", label: "Cupones", icon: "tag" },
  { href: "/admin/categorias", label: "Categorías", icon: "folder" },
  { href: "/admin/usuarios", label: "Usuarios", icon: "shield" },
  { href: "/admin/auditoria", label: "Auditoría", icon: "list" },
];

/** Estructura común del panel de ventas y del de administración. */
export async function PanelShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  // Contadores de pendientes en el menú (si alguna consulta falla, el menú se muestra igual, sin números).
  const [s, newOrders, newLeads, attentionChats, pendingComments] = await Promise.all([
    getSettings(),
    db.order.count({ where: { status: "NEW", contactedAt: null } }).catch(() => 0),
    db.lead.count({ where: { status: "NEW", contactedAt: null } }).catch(() => 0),
    db.socialConversation.count({ where: { OR: [{ stage: "ATTENTION" }, { unread: { gt: 0 } }] } }).catch(() => 0),
    db.socialComment.count({ where: { handled: false, isOwn: false, createdAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } } }).catch(() => 0),
  ]);
  const badges: Record<string, number> = {
    "/panel/pedidos": newOrders,
    "/panel/leads": newLeads,
    "/panel/redes": attentionChats,
    "/panel/comentarios": pendingComments,
  };
  // Modo claro u oscuro elegido por la persona. Se aplica solo dentro del panel.
  const mode = parseColorMode(user.colorMode);
  const theme = panelTheme(mode, s.branding.theme);
  const assistantOn = s.ai.enabled && s.assistant.enabled;
  const sellerNav = [...(assistantOn ? [ASSISTANT_ITEM] : []), ...SELLER_NAV].map((i) => ({ ...i, badge: badges[i.href] }));
  const sections = [
    { title: "Ventas y CRM", items: sellerNav },
    // La caja solo aparece para los socios (y además cada página y acción lo verifica en el servidor).
    ...(user.isPartner ? [{ title: "Socios", items: [CASH_ITEM] }] : []),
    ...(user.role === "ADMIN" ? [{ title: "Administración", items: ADMIN_NAV }] : []),
  ];
  return (
    <div data-theme={theme} className="min-h-dvh bg-bg text-fg lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-line bg-surface lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0">
        <div className="flex h-full flex-col">
          <Link href="/panel/hoy" className="flex items-center gap-3 py-4 pr-24 pl-5 lg:pr-5">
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
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              <Link href="/panel/perfil" className="text-muted hover:text-fg">
                Mi perfil
              </Link>
              <Link href="/" className="text-muted hover:text-fg">
                Ver tienda ↗
              </Link>
              <form action={switchColorMode}>
                <input type="hidden" name="colorMode" value={mode === "dark" ? "light" : "dark"} />
                <button className="text-muted hover:text-fg" title="Cambiar entre modo claro y oscuro">
                  {mode === "dark" ? "☀ Claro" : "☾ Oscuro"}
                </button>
              </form>
              <form action="/salir" method="post">
                <button className="text-muted hover:text-danger">Salir</button>
              </form>
            </div>
          </div>
        </div>
      </aside>
      {/* Con el asistente activo se deja lugar abajo para que su botón flotante no tape los botones del final de la página. */}
      <main className={`min-w-0 px-4 py-6 sm:px-8 sm:py-8 ${assistantOn ? "pb-28 sm:pb-28" : ""} [&:has([data-fullheight])]:pb-0 sm:[&:has([data-fullheight])]:pb-0`}>{children}</main>
      {assistantOn && <AssistantFab />}
      <PanelPwa />
    </div>
  );
}
