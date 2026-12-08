"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./nav";

/** Acceso al asistente desde cualquier pantalla del panel de ventas (no se muestra en el propio asistente). */
export function AssistantFab() {
  const pathname = usePathname();
  if (!pathname.startsWith("/panel") || pathname.startsWith("/panel/asistente")) return null;
  return (
    <Link
      href="/panel/asistente"
      className="fixed right-4 bottom-4 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-primary-fg shadow-lg hover:opacity-90 print:hidden"
    >
      <Icon name="spark" />
      Asistente
    </Link>
  );
}
