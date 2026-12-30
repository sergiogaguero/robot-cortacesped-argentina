import type { Texto } from "./decide";
import type { FilaModelo } from "./models";

/** Valores iniciales. Los textos propios de cada tienda se cargan en Admin → IA de respuestas. */

export const FILAS_INICIALES: FilaModelo[] = [
  { hastaM2: 1200, slug: "v1000", version: null, detalle: "Se ubica con cámaras e IA, sin cable perimetral." },
  { hastaM2: 2000, slug: "neomow-l", version: "L Pro · 2.000 m²", detalle: "Se ubica con láser 3D, sin cable perimetral." },
  { hastaM2: 3000, slug: "neomow-x2", version: "X2 SE · 3.000 m²", detalle: "Está pensado para terrenos grandes, sin cable perimetral." },
  { hastaM2: 4000, slug: "neomow-x2", version: "X2 · 4.000 m²", detalle: "Está pensado para terrenos grandes, sin cable perimetral." },
  { hastaM2: 6000, slug: "neomow-x2", version: "X2 Pro · 6.000 m²", detalle: "Está pensado para terrenos grandes, sin cable perimetral." },
];
export const CHICO_INICIAL: FilaModelo = { hastaM2: 800, slug: "neomow-l", version: "L SE · 800 m²", detalle: "" };

export const TEXTOS_INICIALES: Record<Texto, string> = {
  apertura: "Hola {nombre}, {saludo}. Tenemos robots para distintos tamaños de terreno. Más o menos cuántos m² de césped tenés? Con ese dato te paso modelo y precio.",
  pedir_m2: "Más o menos cuántos m² de césped tenés? Así te paso el modelo y el precio.",
  aclarar: "Los {m2} m² son todo césped o incluyen también la casa?",
  precio: "Para esa medida va el {modelo}, que cubre hasta {m2_max} m²: {precio}. {detalle}\n\n{link}",
  zona: "De qué zona sos? Así te digo si lo podés ver funcionando.",
  condicion: "Si los {m2} m² incluyen la casa, ese modelo alcanza. Me confirmás cuánto es césped?",
  respuesta: "{respuesta}",
  gracias: "Cualquier duda, acá estamos.",
  caro: "Es una inversión, sí. Suele convenir a quien paga todos los meses para que le corten el pasto. Cualquier cosa más adelante, acá estamos.",
  cuotas: "Por el momento no tenemos cuotas.",
  mas_chico: "Hay uno más chico, el {chico}, para hasta {chico_m2} m²: {precio_chico}. Es por pedido. Te sirve esperar?",
  no_mas_chico: "Para tu medida ese es el que corresponde. Uno más chico no te cubre todo el terreno.",
  soy_asistente: "Soy el asistente de la tienda. Si preferís, te paso con alguien del equipo.",
  pase: "Dale, ahí te contesta alguien del equipo.",
  recordatorio: "Hola {nombre}. Pudiste ver el {modelo}? Cualquier duda, acá estamos.",
};

/** Para qué se usa cada texto (Admin → IA de respuestas). */
export const TEXTO_AYUDA: Record<Texto, string> = {
  apertura: "Primer mensaje, cuando faltan los m²",
  pedir_m2: "Vuelve a pedir los m²",
  aclarar: "Más de 1.200 m² sin aclarar si es todo césped",
  precio: "Modelo y precio",
  zona: "Después del precio, si no se sabe la zona",
  condicion: "Entre 1.201 y 1.300 m² con la casa incluida",
  respuesta: "Respuesta a una duda, escrita por la IA",
  gracias: "Agradece y se despide",
  caro: "Dice que es caro",
  cuotas: "Pregunta por cuotas",
  mas_chico: "Pide uno más chico y le alcanza",
  no_mas_chico: "Pide uno más chico y no le alcanza",
  soy_asistente: "Pregunta si habla con un bot",
  pase: "Lo pasa a una persona",
  recordatorio: "Recordatorio, si no contesta después del precio (solo con respuesta automática)",
};
