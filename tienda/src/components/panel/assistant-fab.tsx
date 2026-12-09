"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import type { ChatItem } from "@/lib/assistant/format-core";
import { getAssistantThread } from "@/lib/panel/assistant";
import { AssistantChat } from "./assistant-chat";
import { Icon } from "./nav";

type Thread = { on: boolean; items: ChatItem[]; maxChars: number; name: string };

/**
 * Botón flotante del asistente y su panel desplegable: se abre encima de la pantalla en la que está la
 * persona, sin sacarla de ahí. No se muestra en la página propia del asistente.
 */
export function AssistantFab() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<Thread | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, startLoading] = useTransition();

  const refresh = useCallback(async () => {
    try {
      setThread(await getAssistantThread());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  function openDrawer() {
    setOpen(true);
    startLoading(refresh);
  }

  // Escape cierra el panel; con el panel abierto la página de atrás no se desplaza.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!pathname.startsWith("/panel") || pathname.startsWith("/panel/asistente")) return null;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={openDrawer}
          aria-haspopup="dialog"
          className="fixed right-4 bottom-4 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-primary-fg shadow-lg hover:opacity-90 print:hidden"
        >
          <Icon name="spark" />
          Asistente
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 print:hidden">
          <button type="button" aria-label="Cerrar el asistente" onClick={() => setOpen(false)} className="absolute inset-0 h-full w-full cursor-default bg-black/40" />
          <aside role="dialog" aria-modal="true" aria-label="Asistente" className="absolute inset-y-0 right-0 flex w-full flex-col border-l border-line bg-surface shadow-xl sm:w-[440px]">
            <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div className="flex items-center gap-2 font-semibold text-fg">
                <Icon name="spark" />
                Asistente
              </div>
              <div className="flex items-center gap-3">
                <Link href="/panel/asistente" onClick={() => setOpen(false)} className="text-xs text-muted hover:text-fg">
                  Pantalla completa
                </Link>
                <button type="button" onClick={() => setOpen(false)} className="rounded-[var(--radius-sm)] border border-line px-3 py-1.5 text-sm text-fg hover:bg-surface-2">
                  Cerrar ✕
                </button>
              </div>
            </header>
            <div className="min-h-0 flex-1">
              {failed ? (
                <p className="p-4 text-sm text-danger">No se pudo cargar el asistente. Cerrá y volvé a abrirlo.</p>
              ) : !thread ? (
                <p className="p-4 text-sm text-muted" role="status">
                  {loading ? "Cargando la conversación…" : "Abriendo…"}
                </p>
              ) : !thread.on ? (
                <p className="p-4 text-sm text-muted">El asistente está apagado. Un administrador lo puede activar en Configuración → IA.</p>
              ) : (
                <AssistantChat items={thread.items} name={thread.name} maxChars={thread.maxChars} onChanged={refresh} variant="drawer" />
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
