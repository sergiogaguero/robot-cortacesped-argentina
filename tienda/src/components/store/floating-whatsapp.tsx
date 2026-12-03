"use client";

import { usePathname } from "next/navigation";
import { whatsappLink } from "@/lib/format";
import { WhatsAppIcon } from "./icons";
import { WhatsAppLink } from "./tracker";

/** Botón flotante de WhatsApp (se oculta en el checkout para no tapar el formulario). */
export function FloatingWhatsApp({ phone }: { phone: string }) {
  const pathname = usePathname();
  if (!phone || pathname.startsWith("/checkout")) return null;
  return (
    <WhatsAppLink
      href={whatsappLink(phone, "¡Hola! Vengo de la tienda online y tengo una consulta.")}
      aria-label="Escribinos por WhatsApp"
      className="fixed bottom-4 right-4 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-fg shadow-[var(--shadow)] ring-4 ring-bg transition-transform hover:scale-105 sm:bottom-6 sm:right-6"
    >
      <WhatsAppIcon width={28} height={28} />
    </WhatsAppLink>
  );
}
