"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Analítica propia de la tienda (embudo) + eventos del Píxel de Meta / GA4 si están cargados.
 * - sessionId en localStorage (anónimo, no identifica a la persona)
 * - utm_* de la URL de entrada guardados en sessionStorage
 */

export type TrackType = "page_view" | "product_view" | "add_to_cart" | "begin_checkout" | "whatsapp_click";
export type TrackExtra = { productId?: string; value?: number; currency?: string; name?: string; quantity?: number };
export type Utm = { source?: string; medium?: string; campaign?: string };

const SID_KEY = "rc_sid";
const UTM_KEY = "rc_utm";

type Fbq = (...args: unknown[]) => void;
type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    fbq?: Fbq;
    gtag?: Gtag;
  }
}

function randomId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID().replace(/-/g, "");
  } catch {}
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function getSessionId(): string {
  try {
    let sid = localStorage.getItem(SID_KEY);
    if (!sid) {
      sid = randomId();
      localStorage.setItem(SID_KEY, sid);
    }
    return sid;
  } catch {
    return "anon";
  }
}

export function getUtm(): Utm | undefined {
  try {
    const raw = sessionStorage.getItem(UTM_KEY);
    return raw ? (JSON.parse(raw) as Utm) : undefined;
  } catch {
    return undefined;
  }
}

/** ID único de evento (para deduplicar Píxel ↔ Conversions API). */
export function newEventId(): string {
  return randomId().slice(0, 32);
}

function send(body: Record<string, unknown>) {
  const json = JSON.stringify(body);
  try {
    if (navigator.sendBeacon && navigator.sendBeacon("/api/events", new Blob([json], { type: "application/json" }))) return;
  } catch {}
  fetch("/api/events", { method: "POST", body: json, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
}

const PIXEL: Partial<Record<TrackType, string>> = { product_view: "ViewContent", add_to_cart: "AddToCart", begin_checkout: "InitiateCheckout", whatsapp_click: "Contact" };
const GA: Partial<Record<TrackType, string>> = { product_view: "view_item", add_to_cart: "add_to_cart", begin_checkout: "begin_checkout", whatsapp_click: "generate_lead" };

/** Registra un evento del embudo. Nunca rompe la UI. */
export function track(type: TrackType, extra: TrackExtra = {}) {
  if (typeof window === "undefined") return;
  try {
    send({
      type,
      path: (location.pathname + location.search).slice(0, 300),
      productId: extra.productId,
      sessionId: getSessionId(),
      referrer: document.referrer ? document.referrer.slice(0, 300) : undefined,
      utm: getUtm(),
    });
    const pixelEvent = PIXEL[type];
    if (pixelEvent && window.fbq) {
      window.fbq("track", pixelEvent, {
        ...(extra.productId ? { content_ids: [extra.productId], content_type: "product" } : {}),
        ...(extra.name ? { content_name: extra.name } : {}),
        ...(extra.value != null ? { value: extra.value, currency: extra.currency } : {}),
      });
    }
    const gaEvent = GA[type];
    if (gaEvent && window.gtag) {
      window.gtag("event", gaEvent, {
        ...(extra.value != null ? { value: extra.value, currency: extra.currency } : {}),
        ...(extra.productId ? { items: [{ item_id: extra.productId, item_name: extra.name, quantity: extra.quantity ?? 1 }] } : {}),
      });
    }
  } catch {}
}

/** Evento de compra en el Píxel (el servidor manda el mismo eventId por Conversions API). */
export function trackPurchase(eventId: string, value: number, currency: string) {
  try {
    window.fbq?.("track", "Purchase", { value, currency }, { eventID: eventId });
    window.gtag?.("event", "purchase", { value, currency, transaction_id: eventId });
  } catch {}
}

/** Montar una vez en el layout (dentro de <Suspense>): captura UTM y registra page_view en cada navegación. */
export function Tracker() {
  const pathname = usePathname();
  const search = useSearchParams();
  const first = useRef(true);
  const qs = search.toString();

  useEffect(() => {
    try {
      const p = new URLSearchParams(qs);
      const utm: Utm = {};
      for (const k of ["source", "medium", "campaign"] as const) {
        const v = p.get(`utm_${k}`);
        if (v) utm[k] = v.slice(0, 100);
      }
      if (Object.keys(utm).length) sessionStorage.setItem(UTM_KEY, JSON.stringify(utm));
    } catch {}
    track("page_view");
    // El snippet del Píxel ya manda el primer PageView; en navegaciones internas lo mandamos nosotros.
    if (!first.current) window.fbq?.("track", "PageView");
    first.current = false;
  }, [pathname, qs]);

  return null;
}

/** Dispara product_view al montar (en la ficha de producto). */
export function TrackProductView({ productId, name, value, currency }: { productId: string; name: string; value?: number | null; currency: string }) {
  useEffect(() => {
    track("product_view", { productId, name, value: value ?? undefined, currency });
  }, [productId, name, value, currency]);
  return null;
}

/** Link a WhatsApp que registra el clic. */
export function WhatsAppLink({ productId, onClick, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { productId?: string }) {
  return (
    <a
      target="_blank"
      rel="noopener noreferrer"
      {...props}
      onClick={(e) => {
        track("whatsapp_click", { productId });
        onClick?.(e);
      }}
    />
  );
}
