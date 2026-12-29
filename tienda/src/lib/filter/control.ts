import type { Platform } from "@/lib/social-parse";

/** Interruptor general, pausa y modo por canal de la IA de respuestas. Funciones puras. */

/** `prueba`: propone y una persona envía. El envío automático no existe todavía. */
export type Modo = "off" | "prueba";
export type Control = { enabled: boolean; /** Fecha ISO, "manual" = hasta que alguien la reanude */ pausedUntil: string | null; channels: Record<Platform, Modo>; maxPerDay: number };

const NOMBRE: Record<Platform, string> = { FACEBOOK: "Messenger", INSTAGRAM: "Instagram" };

export const enPausa = (c: Pick<Control, "pausedUntil">, ahora: Date) => c.pausedUntil === "manual" || (c.pausedUntil != null && Date.parse(c.pausedUntil) > ahora.getTime());

export function modoEfectivo(c: Control, canal: Platform, usadasHoy: number, ahora: Date): { modo: Modo; motivo: string | null } {
  if (!c.enabled) return { modo: "off", motivo: "IA apagada" };
  if (enPausa(c, ahora)) return { modo: "off", motivo: "IA en pausa" };
  if (c.channels[canal] === "off") return { modo: "off", motivo: `Apagada en ${NOMBRE[canal]}` };
  if (usadasHoy >= c.maxPerDay) return { modo: "off", motivo: "Llegó al máximo del día" };
  return { modo: "prueba", motivo: null };
}

export function resumenEstado(c: Control, ahora: Date): string {
  if (!c.enabled) return "IA apagada";
  if (c.pausedUntil === "manual") return "IA en pausa";
  if (enPausa(c, ahora)) {
    const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", ...o }).format(new Date(c.pausedUntil!));
    return `IA en pausa hasta el ${f({ day: "2-digit", month: "2-digit" })} a las ${f({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`;
  }
  const activos = (Object.keys(NOMBRE) as Platform[]).filter((p) => c.channels[p] === "prueba").map((p) => NOMBRE[p]);
  return activos.length ? `La IA propone respuestas en ${activos.join(" e ")}` : "IA prendida, pero apagada en los dos canales";
}
