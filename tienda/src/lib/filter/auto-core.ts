import { enHorario } from "@/lib/push-core";
import type { Platform } from "@/lib/social-parse";
import { contestaSola, type Control } from "./control";
import type { Estado, Texto } from "./decide";
import { mismoTexto } from "./metrics";

/** Reglas de la respuesta automática. Funciones puras. */

export type Etapa = "NONE" | "BOT" | "ATTENTION" | "PRICE_ONLY";
/** Desde cuándo contesta sola en cada canal (fecha ISO) */
export type Inicio = Record<Platform, string | null>;

/** El inicio se renueva cuando un canal empieza a contestar solo. Una pausa no lo cambia. */
export function marcarInicio(antes: Control, despues: Control, inicio: Inicio, ahora: Date): Inicio {
  const canal = (p: Platform) => (contestaSola(despues, p) && !(contestaSola(antes, p) && inicio[p]) ? ahora.toISOString() : inicio[p]);
  return { FACEBOOK: canal("FACEBOOK"), INSTAGRAM: canal("INSTAGRAM") };
}

export type EstadoCharla = {
  /** La sigue una persona */
  aiOff: boolean;
  /** Se la devolvieron a la IA */
  aiFrom: Date | null;
  stage: Etapa;
  attentionAuto: boolean;
  claimedById: string | null;
  /** Fecha del mensaje más viejo de la charla */
  primerMensaje: Date | null;
};

/** Solo charlas que empezaron después de activarla (o que le devolvieron), y que no tiene nadie del equipo. */
export function puedeContestarSola(c: EstadoCharla, inicio: Date | null): boolean {
  if (!inicio || c.aiOff || c.claimedById || (c.stage === "ATTENTION" && !c.attentionAuto)) return false;
  return c.aiFrom != null || (c.primerMensaje != null && c.primerMensaje >= inicio);
}

export const necesitaAprobacion = (aprobar: Texto[], textos: Texto[]) => textos.some((t) => aprobar.includes(t));

export const trasContestar = (e: Estado): Etapa => ({ SIGUE: "BOT", CIERRA: "PRICE_ONLY", PASA: "ATTENTION" } as const)[e];

const ECO_MS = 5 * 60_000;

/** Meta devuelve una copia de cada mensaje que mandamos. ¿Es la de este mensaje de la IA? */
export function esEcoDeLaIa(enviado: { text: string | null; createdAt: Date }, eco: { text: string | null; timestamp: Date }): boolean {
  return Boolean(enviado.text && eco.text) && Math.abs(eco.timestamp.getTime() - enviado.createdAt.getTime()) <= ECO_MS && mismoTexto([enviado.text!], [eco.text!]);
}

const HORA = 3_600_000;
/** Meta deja escribir hasta 24 horas después del último mensaje de la persona: se deja media hora de margen. */
export const PLAZO_RECORDATORIO_MS = 23.5 * HORA;

/** Un solo recordatorio, si pasó el precio y no volvió a escribir. */
export function tocaRecordar(c: { stage: Etapa; quotedAt: Date | null; lastInboundAt: Date | null; remindedAt: Date | null }, ahora: Date, cfg: { horas: number; desde: number; hasta: number }): boolean {
  if (c.stage !== "BOT" || !c.quotedAt || !c.lastInboundAt || c.remindedAt) return false;
  const pasaron = ahora.getTime() - Math.max(c.quotedAt.getTime(), c.lastInboundAt.getTime());
  return pasaron >= cfg.horas * HORA && ahora.getTime() - c.lastInboundAt.getTime() < PLAZO_RECORDATORIO_MS && enHorario(ahora, cfg.desde, cfg.hasta);
}
