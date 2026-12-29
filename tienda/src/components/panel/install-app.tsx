"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Button } from "@/components/ui";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// El navegador avisa una sola vez que la app se puede instalar: se guarda para mostrar el botón en cualquier pantalla.
let installEvent: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const PANEL_SW = "/panel-sw.js";
export const PANEL_SW_SCOPE = "/panel";

/** Registra el service worker del panel y escucha si la app se puede instalar. Va una vez, en la estructura del panel. */
export function PanelPwa() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register(PANEL_SW, { scope: PANEL_SW_SCOPE }).catch(() => {});
    const onPrompt = (e: Event) => {
      e.preventDefault();
      installEvent = e as InstallEvent;
      changed();
    };
    const onInstalled = () => {
      installEvent = null;
      installed = true;
      changed();
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

type Mode = "none" | "prompt" | "ios";

function mode(): Mode {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (standalone || installed) return "none";
  if (installEvent) return "prompt";
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ? "ios" : "none";
}

/** Botón "Instalar app" (Android y computadora) o la explicación para iPhone. No aparece si ya está instalada. */
export function InstallApp({ className }: { className?: string }) {
  const m = useSyncExternalStore<Mode>(subscribe, mode, () => "none");
  if (m === "none") return null;
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-line bg-surface px-4 py-3 text-sm ${className ?? ""}`}>
      {m === "ios" ? (
        <p className="text-fg">Para tener el panel como app y recibir avisos: tocá Compartir → Agregar a inicio.</p>
      ) : (
        <>
          <p className="text-fg">Instalá el panel como app en este dispositivo.</p>
          <Button
            size="sm"
            onClick={async () => {
              const e = installEvent;
              if (!e) return;
              await e.prompt();
              await e.userChoice;
              installEvent = null; // el navegador permite usarlo una sola vez
              changed();
            }}
          >
            Instalar app
          </Button>
        </>
      )}
    </div>
  );
}
