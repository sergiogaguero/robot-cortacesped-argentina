import { contestaHasta } from "@/lib/attention-core";
import type { Mensaje } from "./think";

/** De los mensajes guardados a lo que lee el filtro. Función pura. */

export type FilaMensaje = { id: string; direction: "INBOUND" | "OUTBOUND"; text: string | null; attachments: unknown; sentById: string | null; byAi?: boolean; answersUntil?: Date | null; createdAt: Date };

/** Lo que mandó la IA va detrás del mensaje que contesta: si el cliente escribió mientras salía, ese mensaje queda sin contestar. */
export function enOrden(filas: FilaMensaje[]): FilaMensaje[] {
  const cuando = (f: FilaMensaje) => (f.byAi && f.answersUntil ? f.answersUntil : f.createdAt).getTime();
  return filas.map((f, i) => ({ f, i })).sort((a, b) => cuando(a.f) - cuando(b.f) || Number(a.f.direction === "OUTBOUND") - Number(b.f.direction === "OUTBOUND") || a.i - b.i).map((x) => x.f);
}

export function aMensajes(sinOrden: FilaMensaje[]): Mensaje[] {
  const filas = enOrden(sinOrden);
  let ultimoEntrante: Date | null = null;
  return filas
    .filter((f) => f.text !== "(mensaje eliminado)")
    .map((f) => {
      const cliente = f.direction === "INBOUND";
      // El saludo automático de Meta sale enseguida y no es una respuesta del equipo.
      const automatico = !cliente && !f.sentById && !f.byAi && ultimoEntrante != null && ultimoEntrante > contestaHasta(f.createdAt);
      if (cliente) ultimoEntrante = f.createdAt;
      return {
        de: cliente ? ("cliente" as const) : ("nosotros" as const),
        texto: f.text,
        adjuntos: Array.isArray(f.attachments) ? f.attachments.map((a) => String((a as { type?: unknown }).type ?? "file")) : [],
        fecha: f.createdAt,
        porPersona: !cliente && !automatico,
      };
    });
}

/** Solo contesta el último mensaje de la persona, y si nadie del equipo le contestó antes. */
export function puedeActuar(sinOrden: FilaMensaje[], disparadorId: string): boolean {
  const filas = enOrden(sinOrden);
  if (filas.findLast((f) => f.direction === "INBOUND")?.id !== disparadorId) return false;
  return !aMensajes(filas.slice(filas.findIndex((f) => f.id === disparadorId))).some((m) => m.porPersona);
}
