/** Reglas de la lista "Para atender". Sin dependencias del servidor, para poder probarlas. */
import type { Aviso } from "./push-core";

export type Prioridad = "HIGH" | "MEDIUM";
export type EnEspera = { id: string; prioridad: Prioridad; desde: Date; tomadoPor: string | null };

/** Prioridad alta antes que media; dentro de cada una, la que más esperó primero. */
export function ordenar<T extends EnEspera>(xs: T[]): T[] {
  const peso = (p: Prioridad) => (p === "HIGH" ? 0 : 1);
  return [...xs].sort((a, b) => peso(a.prioridad) - peso(b.prioridad) || a.desde.getTime() - b.desde.getTime());
}

/** `filas` = cuántas charlas marcó la base (1 = ganó esta persona). `actual` = quién la tiene si no ganó. */
export function resultadoTomar(filas: number, actual: { id: string; nombre: string } | null, yo: string): { ok: boolean; mensaje: string } {
  if (filas > 0 || actual?.id === yo) return { ok: true, mensaje: "Lo tomaste vos" };
  return { ok: false, mensaje: actual ? `Ya lo tomó ${actual.nombre}` : "Ya está resuelto" };
}

/** Si nadie la tomó, se insiste una sola vez. `minutos` 0 = no insistir. */
export function accionPendiente(c: { desde: Date; tomadoPor: string | null; avisosExtra: number }, ahora: Date, minutos: number): "insistir" | null {
  if (!minutos || c.tomadoPor || c.avisosExtra > 0) return null;
  return ahora.getTime() - c.desde.getTime() >= minutos * 60_000 ? "insistir" : null;
}

/** Aviso por las charlas que nadie tomó: con una, la abre; con varias, uno solo con la cantidad. */
export function avisoPendientes(cs: { id: string; nombre: string; motivo: string | null }[]): Aviso {
  const [c] = cs;
  if (cs.length === 1 && c) {
    return { titulo: `Sin atender: ${c.nombre}`, texto: c.motivo ?? "Nadie la tomó todavía", url: `/panel/redes?atender=1&c=${c.id}`, tag: `conv-${c.id}`, silencioso: false, tomarId: c.id };
  }
  const nombres = cs.slice(0, 3).map((x) => x.nombre).join(", ");
  return { titulo: `${cs.length} charlas para atender`, texto: cs.length > 3 ? `${nombres} y ${cs.length - 3} más` : nombres, url: "/panel/redes?atender=1", tag: "atender", silencioso: false };
}

const SALUDO_AUTOMATICO_MS = 20_000;

/**
 * Un mensaje nuestro que no salió del panel, ¿lo escribió una persona? El saludo automático de Meta sale a los pocos
 * segundos y no cuenta como respuesta. Si alguien contesta así de rápido, la charla queda en la lista hasta el próximo mensaje.
 */
export function contestoUnaPersona(ultimoRecibido: Date | null, enviado: Date): boolean {
  return Boolean(ultimoRecibido && enviado.getTime() - ultimoRecibido.getTime() >= SALUDO_AUTOMATICO_MS);
}

export function nombreContacto(c: { participantName: string | null; participantUsername: string | null }): string {
  return c.participantName ?? (c.participantUsername ? `@${c.participantUsername}` : "Cliente nuevo");
}
