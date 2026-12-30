import { enHorario } from "@/lib/push-core";
import type { Settings } from "@/lib/settings-schema";
import type { Platform } from "@/lib/social-parse";

/** Interruptor general, pausa y modo por canal de la IA de respuestas. Funciones puras. */

/** `prueba`: propone y una persona envía. `auto`: contesta sola. */
export type Modo = "off" | "prueba" | "auto";
export type Horario = "siempre" | "fuera" | "dentro";
export type Automatica = { enabled: boolean; channels: Record<Platform, boolean>; schedule: Horario; /** Respuestas automáticas por charla */ maxPerChat: number };
export type Control = { enabled: boolean; /** Fecha ISO, "manual" = hasta que alguien la reanude */ pausedUntil: string | null; channels: Record<Platform, "off" | "prueba">; maxPerDay: number; auto: Automatica; /** Horario de atención */ desde: number; hasta: number };

const NOMBRE: Record<Platform, string> = { FACEBOOK: "Messenger", INSTAGRAM: "Instagram" };

export const enPausa = (c: Pick<Control, "pausedUntil">, ahora: Date) => c.pausedUntil === "manual" || (c.pausedUntil != null && Date.parse(c.pausedUntil) > ahora.getTime());

/** Para trabajar tienen que estar prendidas la IA general y la de respuestas. */
export const controlDe = (s: Settings): Control => ({ ...s.filter, enabled: s.filter.enabled && s.ai.enabled, desde: s.notifications.push.soundFrom, hasta: s.notifications.push.soundTo });

/** Lo configurado, sin mirar pausas, horarios ni topes. */
export const contestaSola = (c: Control, canal: Platform) => c.enabled && c.auto.enabled && c.auto.channels[canal] && c.channels[canal] !== "off";

export function modoEfectivo(c: Control, canal: Platform, usadasHoy: number, ahora: Date, enCharla = 0): { modo: Modo; motivo: string | null } {
  if (!c.enabled) return { modo: "off", motivo: "IA apagada" };
  if (enPausa(c, ahora)) return { modo: "off", motivo: "IA en pausa" };
  if (c.channels[canal] === "off") return { modo: "off", motivo: `Apagada en ${NOMBRE[canal]}` };
  if (usadasHoy >= c.maxPerDay) return { modo: "off", motivo: "Llegó al máximo del día" };
  if (!contestaSola(c, canal)) return { modo: "prueba", motivo: null };
  if (c.auto.schedule !== "siempre" && enHorario(ahora, c.desde, c.hasta) !== (c.auto.schedule === "dentro")) return { modo: "prueba", motivo: "A esta hora no contesta sola" };
  if (enCharla >= c.auto.maxPerChat) return { modo: "prueba", motivo: "Llegó al máximo de respuestas en esta charla" };
  return { modo: "auto", motivo: null };
}

export function resumenEstado(c: Control, ahora: Date): string {
  if (!c.enabled) return "IA apagada";
  if (c.pausedUntil === "manual") return "IA en pausa";
  if (enPausa(c, ahora)) {
    const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", ...o }).format(new Date(c.pausedUntil!));
    return `IA en pausa hasta el ${f({ day: "2-digit", month: "2-digit" })} a las ${f({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`;
  }
  const activos = (Object.keys(NOMBRE) as Platform[]).filter((p) => c.channels[p] === "prueba");
  if (!activos.length) return "IA prendida, pero apagada en los dos canales";
  const nombres = (ps: Platform[]) => ps.map((p) => NOMBRE[p]).join(" e ");
  const solos = activos.filter((p) => contestaSola(c, p));
  if (!solos.length) return `La IA propone respuestas en ${nombres(activos)}`;
  const resto = activos.filter((p) => !solos.includes(p));
  const cuando = { siempre: "", fuera: " (fuera de horario)", dentro: " (en horario de atención)" }[c.auto.schedule];
  return `La IA contesta sola en ${nombres(solos)}${cuando}${resto.length ? ` y propone en ${nombres(resto)}` : ""}`;
}
