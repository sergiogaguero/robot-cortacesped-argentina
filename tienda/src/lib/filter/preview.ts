import { miles } from "./render";
import type { Propuesta } from "./think";

/** Lo que muestra el cuadro "Probar" de Admin → IA de respuestas. Función pura. */

const QUE_HACE = { SIGUE: "Sigue la charla", PASA: "Se la pasa a una persona", CIERRA: "Cierra la charla" };

export function textoDePrueba(p: Propuesta): string {
  const leyo = [p.m2 != null && `${miles(p.m2)} m²`, p.zona, p.modelo, p.precio != null && `US$ ${miles(p.precio)}`].filter(Boolean).join(" · ");
  return [
    [`${QUE_HACE[p.estado]}: ${p.motivo}`, leyo && `Leyó: ${leyo}`].filter(Boolean).join("\n"),
    p.mensajes.length ? `Contestaría:\n${p.mensajes.join("\n\n")}` : "No propone ningún texto.",
  ].join("\n\n");
}
