"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button } from "@/components/ui";
import { InstallApp, PANEL_SW, PANEL_SW_SCOPE } from "./install-app";

export type DeviceRow = { id: string; endpoint: string; label: string; owner: string; mine: boolean; lastOk: string | null };

type Soporte = "cargando" | "si" | "no" | "iphone" | "bloqueado";

/** Nombre corto del dispositivo, para reconocerlo en la lista. */
function etiqueta(): string {
  const ua = navigator.userAgent;
  const equipo = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : "Computadora";
  const nav = /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Edg/.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome/.test(ua) ? "Chrome" : "Safari";
  return `${equipo} · ${nav}`;
}

function claveServidor(base64: string): Uint8Array<ArrayBuffer> {
  const b = atob(base64.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

async function llamar(method: "POST" | "DELETE", body: unknown) {
  const r = await fetch("/api/panel/push", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? "No se pudo guardar. Probá de nuevo.");
}

export function PushDevices({ publicKey, devices }: { publicKey: string; devices: DeviceRow[] }) {
  const router = useRouter();
  const [soporte, setSoporte] = useState<Soporte>("cargando");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setSoporte(/iPhone|iPad|iPod/.test(navigator.userAgent) ? "iphone" : "no");
      return;
    }
    setSoporte(Notification.permission === "denied" ? "bloqueado" : "si");
    navigator.serviceWorker
      .getRegistration(PANEL_SW_SCOPE)
      .then((r) => r?.pushManager.getSubscription())
      .then((s) => setEndpoint(s?.endpoint ?? null))
      .catch(() => {});
  }, []);

  const correr = useCallback(
    async (fn: () => Promise<string>) => {
      setOcupado(true);
      setMsg(null);
      try {
        setMsg({ tone: "success", text: await fn() });
      } catch (e) {
        setMsg({ tone: "danger", text: e instanceof Error ? e.message : "No se pudo completar. Probá de nuevo." });
      } finally {
        setOcupado(false);
        router.refresh(); // también si falló: el servidor pudo haber dado de baja el dispositivo
      }
    },
    [router],
  );

  const activo = Boolean(endpoint && devices.some((d) => d.mine && d.endpoint === endpoint));

  const activar = () =>
    correr(async () => {
      const permiso = await Notification.requestPermission();
      if (permiso === "denied") setSoporte("bloqueado");
      if (permiso !== "granted") throw new Error("Para recibir avisos hay que permitir las notificaciones.");
      await navigator.serviceWorker.register(PANEL_SW, { scope: PANEL_SW_SCOPE });
      const reg = await navigator.serviceWorker.ready;
      // Una suscripción vieja puede ser de otra clave del servidor: se hace de nuevo.
      await (await reg.pushManager.getSubscription())?.unsubscribe();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveServidor(publicKey) });
      const { p256dh, auth } = sub.toJSON().keys ?? {};
      await llamar("POST", { accion: "alta", endpoint: sub.endpoint, p256dh, auth, label: etiqueta() });
      setEndpoint(sub.endpoint);
      return "Listo: este dispositivo va a recibir los avisos.";
    });

  const probar = () =>
    correr(async () => {
      await llamar("POST", { accion: "probar", endpoint });
      return "Aviso enviado. Tiene que aparecer en unos segundos.";
    });

  const quitar = (d: DeviceRow) =>
    correr(async () => {
      await llamar("DELETE", { id: d.id });
      if (d.endpoint === endpoint) {
        const reg = await navigator.serviceWorker.getRegistration(PANEL_SW_SCOPE);
        await (await reg?.pushManager.getSubscription())?.unsubscribe();
        setEndpoint(null);
      }
      return "Dispositivo quitado.";
    });

  return (
    <div className="space-y-4">
      <InstallApp />
      {!publicKey ? (
        <Alert tone="warning">Los avisos todavía no están configurados en el servidor (faltan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY).</Alert>
      ) : soporte === "iphone" ? (
        <p className="text-sm text-muted">En iPhone los avisos funcionan con la app instalada: tocá Compartir → Agregar a inicio y abrila desde ahí.</p>
      ) : soporte === "no" ? (
        <p className="text-sm text-muted">Este navegador no permite avisos. Probá con Chrome.</p>
      ) : soporte === "bloqueado" ? (
        <Alert tone="warning">Las notificaciones están bloqueadas. Permitilas desde la configuración del navegador para este sitio y recargá la página.</Alert>
      ) : soporte === "si" ? (
        <div className="flex flex-wrap gap-2">
          {activo ? (
            <Button variant="outline" onClick={probar} disabled={ocupado}>
              Probar aviso
            </Button>
          ) : (
            <Button onClick={activar} disabled={ocupado}>
              {ocupado ? "Activando…" : "Activar avisos acá"}
            </Button>
          )}
        </div>
      ) : null}
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      {devices.length > 0 && (
        <ul className="divide-y divide-line rounded-[var(--radius-sm)] border border-line">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-fg">
                  {d.label} {d.endpoint === endpoint && <Badge tone="success">Este</Badge>}
                </p>
                <p className="text-xs text-muted">
                  {d.mine ? "" : `${d.owner} · `}
                  {d.lastOk ? `Último aviso ${d.lastOk}` : "Sin avisos todavía"}
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => quitar(d)} disabled={ocupado} aria-label={`Quitar ${d.label}`}>
                Quitar
              </Button>
            </li>
          ))}
        </ul>
      )}

      <details className="text-sm text-muted">
        <summary className="cursor-pointer">Los avisos llegan tarde o no llegan (Android)</summary>
        <p className="mt-2">
          Android puede frenarlos para ahorrar batería. Entrá en Ajustes → Aplicaciones → Chrome → Batería y elegí “Sin restricciones”. En Samsung, sacá además a Chrome de “Aplicaciones en suspensión”.
        </p>
      </details>
    </div>
  );
}
