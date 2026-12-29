import type { Alcance } from "./m2";
import { justoEnElLimite, type Elegida } from "./models";

/** Qué hacer con cada mensaje. La IA solo lee; esto decide. Función pura. */

export const INTENCIONES = ["precio", "pregunta", "compra", "ver", "contacto", "zona", "avisa", "agradece", "caro", "cuotas", "mas_chico", "empresa", "reclamo", "es_bot", "no_entiende"] as const;
export type Intencion = (typeof INTENCIONES)[number];
export type Lectura = { intencion: Intencion; m2: number | null; alcance: Alcance; zona: string | null; respuesta: string | null };

export const TEXTOS = ["apertura", "pedir_m2", "aclarar", "precio", "zona", "ver", "condicion", "respuesta", "gracias", "caro", "cuotas", "mas_chico", "no_mas_chico", "soy_asistente", "pase"] as const;
export type Texto = (typeof TEXTOS)[number];

/** Lo que ya pasó en la charla */
export type Charla = { precioEnviado: boolean; /** Dio otra medida después del precio */ medidaNueva: boolean; vecesPedidoM2: number; vecesAclarado: number };
export type Estado = "SIGUE" | "PASA" | "CIERRA";
export type Decision = { estado: Estado; prioridad: "HIGH" | "MEDIUM" | null; motivo: string; textos: Texto[] };

const PASE_DIRECTO: Partial<Record<Intencion, string>> = {
  compra: "Quiere comprar",
  ver: "Quiere verlo funcionando",
  contacto: "Dejó un teléfono o pide que lo contacten",
  empresa: "Es una empresa o revendedor",
  reclamo: "Ya es cliente y tiene un problema",
  no_entiende: "La IA no entendió el mensaje",
};

export function decidir(l: Lectura, c: Charla, modelo: Elegida | "grande" | "sin_dato" | null, op: { contestaDudas: boolean; /** m² hasta los que se ofrece el modelo más chico; 0 = no hay */ chicoHasta: number }): Decision {
  const sigue = (motivo: string, ...textos: Texto[]): Decision => ({ estado: "SIGUE", prioridad: null, motivo, textos });
  const pasa = (motivo: string, prioridad: "HIGH" | "MEDIUM" = "HIGH"): Decision => ({ estado: "PASA", prioridad, motivo, textos: ["pase"] });
  const cierra = (motivo: string, texto: Texto): Decision => ({ estado: "CIERRA", prioridad: null, motivo, textos: [texto] });

  if (l.intencion === "es_bot") return sigue("Pregunta si habla con un bot", "soy_asistente");
  const directo = PASE_DIRECTO[l.intencion];
  if (directo) return pasa(directo);

  /** Pasa el precio, o pide la aclaración que falta. `extra` va entre el precio y la pregunta final. */
  const cotizar = (extra: Texto[], conZona: boolean): Decision => {
    if (modelo === "grande") return pasa("Tiene más superficie que el modelo más grande");
    if (modelo === "sin_dato" || !modelo) return pasa("Falta el modelo o el precio en el catálogo");
    if (!modelo.enStock) return pasa(`${modelo.nombre} figura sin stock`);
    if (justoEnElLimite(l.m2!, l.alcance)) return sigue("Le pasa el precio, a confirmar los m² de césped", "precio", ...extra, "condicion");
    if (l.m2! > 1200 && l.alcance !== "cesped") {
      return c.vecesAclarado ? pasa("No queda claro cuánto es césped") : sigue("Falta saber si es todo césped", ...extra, "aclarar");
    }
    return sigue("Le pasa el precio", "precio", ...extra, ...(conZona ? [l.zona ? ("ver" as const) : ("zona" as const)] : []));
  };

  if (c.precioEnviado) {
    if (c.medidaNueva && l.m2 && (l.intencion === "precio" || l.intencion === "zona" || l.intencion === "mas_chico")) return cotizar([], false);
    switch (l.intencion) {
      case "agradece":
        return cierra("Agradeció después del precio", "gracias");
      case "caro":
        return cierra("Le pareció caro", "caro");
      case "cuotas":
        return sigue("Pregunta por cuotas", "cuotas");
      case "mas_chico":
        if (!l.m2) return pasa("Busca uno más chico");
        return l.m2 <= op.chicoHasta ? sigue("Busca uno más chico", "mas_chico") : sigue("Busca uno más chico, pero no le alcanza", "no_mas_chico");
      case "zona":
        return pasa(l.zona ? `Contestó la zona: ${l.zona}` : "Contestó la zona", "MEDIUM");
      case "avisa":
        return pasa("Lo consulta y avisa", "MEDIUM");
      default:
        return pasa("Pregunta algo después del precio");
    }
  }

  if (l.intencion === "avisa" && !l.m2) return pasa("Lo consulta y avisa", "MEDIUM");
  if (l.intencion === "agradece" && !l.m2) return cierra("Agradeció", "gracias");
  if (l.intencion === "caro" && !l.m2) return cierra("Le pareció caro", "caro");

  const extra: Texto[] = [];
  if (l.intencion === "pregunta") {
    if (!op.contestaDudas) return pasa("Tiene una duda");
    if (!l.respuesta) return pasa("Pregunta algo que la IA no sabe");
    extra.push("respuesta");
  }
  if (l.intencion === "cuotas") extra.push("cuotas");
  if (l.intencion === "mas_chico" && l.m2 && l.m2 <= op.chicoHasta) extra.push("mas_chico");
  if (l.m2) return cotizar(extra, true);
  if (extra.length) return sigue("Contesta la duda y pide los m²", ...extra, "pedir_m2");
  if (c.vecesPedidoM2 >= 2) return pasa("No dice cuántos m² tiene", "MEDIUM");
  return sigue("Falta saber los m²", c.vecesPedidoM2 ? "pedir_m2" : "apertura");
}
