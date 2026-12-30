import type { AiFailure } from "@/lib/ai/failure";
import { decidir, type Decision, type Lectura, type Texto } from "./decide";
import { leerM2, resolverM2 } from "./m2";
import { elegirModelo, m2ParaModelo, ofertaDe, type Elegida, type FilaModelo, type Oferta } from "./models";
import { armar, controlar, saludoPorHora, type DatosTexto } from "./render";

/** De la charla a la propuesta: arma lo que ya pasó, le pide la lectura a la IA, decide, escribe y controla. No guarda ni envía nada. */

export type Mensaje = { de: "cliente" | "nosotros"; texto: string | null; adjuntos: string[]; fecha: Date; /** Lo mandó el equipo o la IA (no el saludo automático de Meta) */ porPersona: boolean };

export type Contexto = {
  nombre: string | null;
  filas: FilaModelo[];
  chico: FilaModelo | null;
  catalogo: Oferta[];
  /** Precio en pesos ya formateado, o null si no se muestra */
  pesos: (usd: number) => string | null;
  plantillas: Record<Texto, string>;
  contestaDudas: boolean;
  whatsapp: string;
  sitios: string[];
  ahora: Date;
};

export type Propuesta = Decision & { ok: true; mensajes: string[]; m2: number | null; zona: string | null; modelo: string | null; precio: number | null };
export type Lector = (mensajes: Mensaje[], pendientes: Mensaje[]) => Promise<{ ok: true; data: Lectura } | { ok: false; reason: AiFailure }>;

const ADJUNTO: Record<string, string> = { audio: "Mandó un audio", image: "Mandó una foto", video: "Mandó un video" };
const PRECIO = /(?:us\$|u\$s|usd)\s*\d|\d\s*(?:usd|d[oó]lares|u\$s)/i;
const PIDE_M2 = /(?:m2|m²|mts2|metros|superficie|mide|medida)[^?]*\?/i;
const ACLARA = /(?:edificaci|construi|incluye|la casa)[^?]*\?/i;

/** Mensajes del cliente que esperan respuesta: los posteriores al último que mandó una persona. */
export function sinContestar(ms: Mensaje[]): Mensaje[] {
  return ms.slice(ms.findLastIndex((m) => m.de === "nosotros" && m.porPersona) + 1).filter((m) => m.de === "cliente");
}

export async function pensar(ms: Mensaje[], ctx: Contexto, leer: Lector): Promise<Propuesta | { ok: false; falla: AiFailure }> {
  const pendientes = sinContestar(ms);
  const pendiente = pendientes.map((m) => m.texto?.trim()).filter(Boolean).join("\n");
  const nuestros = ms.filter((m) => m.de === "nosotros" && m.texto);
  const sinDatos: DatosTexto = {
    nombre: ctx.nombre,
    saludo: saludoPorHora(ctx.ahora),
    m2: null,
    oferta: null,
    chico: null,
    pesos: { oferta: null, chico: null },
    respuesta: null,
    whatsapp: ctx.whatsapp,
    sitios: ctx.sitios,
    anterior: nuestros.at(-1)?.texto ?? null,
  };
  if (!pendiente) {
    const pase = armar(["pase"], sinDatos, ctx.plantillas);
    const motivo = ADJUNTO[pendientes.at(-1)?.adjuntos[0] ?? ""] ?? "Mandó algo que la IA no puede leer";
    return { ok: true, estado: "PASA", prioridad: "HIGH", motivo, textos: ["pase"], mensajes: controlar(pase, sinDatos).ok ? pase : [], m2: null, zona: null, modelo: null, precio: null };
  }

  const conPrecio = ms.findLastIndex((m) => m.de === "nosotros" && PRECIO.test(m.texto ?? ""));
  const medida = (hasta: Mensaje[]) => hasta.filter((m) => m.de === "cliente").reduce<number | null>((n, m) => leerM2(m.texto ?? "") ?? n, null);
  // Mensaje por mensaje: "300" y "m2 de cesped" en dos envíos no se mezclan con otros números.
  const medidaPendiente = medida(pendientes);
  const cotizada = conPrecio >= 0 ? medida(ms.slice(0, conPrecio)) : null;

  const r = await leer(ms, pendientes);
  if (!r.ok) return { ok: false, falla: r.reason };
  const { m2, alcance } = resolverM2({ pendiente: pendientes.findLast((m) => leerM2(m.texto ?? "") != null)?.texto ?? pendiente, anterior: medida(ms.slice(0, ms.indexOf(pendientes[0]!))), ia: r.data.m2, alcance: r.data.alcance });
  const lectura: Lectura = { ...r.data, m2, alcance };

  const elegido = m2 == null ? null : elegirModelo(m2ParaModelo(m2, alcance), ctx.filas, ctx.catalogo);
  const oferta: Elegida | null = elegido && typeof elegido === "object" ? elegido : null;
  const chico = ctx.chico && ofertaDe(ctx.chico, ctx.catalogo);
  const d = decidir(
    lectura,
    {
      precioEnviado: conPrecio >= 0,
      medidaNueva: medidaPendiente != null && m2 !== cotizada,
      vecesPedidoM2: nuestros.filter((m) => PIDE_M2.test(m.texto!) && !ACLARA.test(m.texto!)).length,
      vecesAclarado: nuestros.filter((m) => ACLARA.test(m.texto!)).length,
    },
    elegido,
    { contestaDudas: ctx.contestaDudas, chicoHasta: chico?.hastaM2 ?? 0 },
  );

  const datos: DatosTexto = {
    ...sinDatos,
    m2,
    oferta,
    chico: d.textos.includes("mas_chico") ? chico : null,
    pesos: { oferta: oferta && ctx.pesos(oferta.precio), chico: chico && ctx.pesos(chico.precio) },
    respuesta: d.textos.includes("respuesta") ? lectura.respuesta : null,
  };
  const ficha = { m2, zona: lectura.zona, modelo: oferta?.nombre ?? null, precio: oferta?.precio ?? null };
  const mensajes = armar(d.textos, datos, ctx.plantillas);
  const control = controlar(mensajes, datos);
  if (!control.ok) return { ok: true, estado: "PASA", prioridad: "HIGH", motivo: `La respuesta no pasó el control: ${control.motivo}`, textos: [], mensajes: [], ...ficha };
  return { ok: true, ...d, mensajes, ...ficha };
}
