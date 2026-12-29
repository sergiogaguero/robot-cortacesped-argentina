import type { Alcance } from "./m2";

/** Qué modelo corresponde a cada superficie. Lo decide esta tabla (Admin → IA de respuestas), nunca la IA. */

export type FilaModelo = { hastaM2: number; slug: string; version: string | null; /** Una o dos ventajas, para el mensaje del precio */ detalle: string };
/** Un modelo (o una versión) del catálogo con su precio. */
export type Oferta = { slug: string; version: string | null; nombre: string; precio: number; enStock: boolean; url: string };
export type Elegida = Oferta & { hastaM2: number; detalle: string };

const igual = (a: string | null, b: string | null) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

export function ofertaDe(f: FilaModelo, catalogo: Oferta[]): Elegida | null {
  const o = catalogo.find((x) => x.slug === f.slug && igual(x.version, f.version));
  return o && o.precio > 0 ? { ...o, hastaM2: f.hastaM2, detalle: f.detalle } : null;
}

export function elegirModelo(m2: number, tabla: FilaModelo[], catalogo: Oferta[]): Elegida | "grande" | "sin_dato" {
  const fila = [...tabla].sort((a, b) => a.hastaM2 - b.hastaM2).find((f) => m2 <= f.hastaM2);
  if (!fila) return tabla.length ? "grande" : "sin_dato";
  return ofertaDe(fila, catalogo) ?? "sin_dato";
}

/** Con la casa incluida, 1201 a 1300 m² suelen quedar en menos de 1200 de césped: se ofrece ese, con la condición a la vista. */
export const justoEnElLimite = (m2: number, alcance: Alcance) => alcance === "total" && m2 > 1200 && m2 <= 1300;
export const m2ParaModelo = (m2: number, alcance: Alcance) => (justoEnElLimite(m2, alcance) ? 1200 : m2);

/** "Hookii Neomow L" + "L Pro · 2.000 m²" → "Hookii Neomow L Pro" */
export function nombreVersion(producto: string, version: string | null): string {
  const v = version?.split("·")[0]?.trim();
  if (!v) return producto;
  const palabras = producto.trim().split(/\s+/);
  if (igual(palabras.at(-1)!, v.split(/\s+/)[0]!)) palabras.pop();
  return [...palabras, v].join(" ");
}
