import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { modoEfectivo, resumenEstado, type Control } from "@/lib/filter/control";
import { decidir, type Charla, type Lectura } from "@/lib/filter/decide";
import { FILAS_INICIALES, TEXTOS_INICIALES } from "@/lib/filter/defaults";
import { leerM2, resolverM2 } from "@/lib/filter/m2";
import { resumen } from "@/lib/filter/metrics";
import { elegirModelo, m2ParaModelo, nombreVersion, type Oferta } from "@/lib/filter/models";
import { armar, controlar, errorEnTextos, type DatosTexto } from "@/lib/filter/render";
import { pensar, type Contexto, type Mensaje } from "@/lib/filter/think";
import { puedeActuar, type FilaMensaje } from "@/lib/filter/thread";
import { defaultSettings, normalizeSettings } from "@/lib/settings-schema";

const oferta = (slug: string, version: string | null, precio: number): Oferta => ({ slug, version, nombre: slug, precio, enStock: true, url: `https://tienda.test/productos/${slug}` });
const CATALOGO = [
  oferta("v1000", null, 2400),
  oferta("neomow-l", "L SE · 800 m²", 2000),
  oferta("neomow-l", "L Pro · 2.000 m²", 2450),
  oferta("neomow-x2", "X2 SE · 3.000 m²", 3000),
  oferta("neomow-x2", "X2 · 4.000 m²", 3150),
  oferta("neomow-x2", "X2 Pro · 6.000 m²", 3500),
];
const v1000 = { ...CATALOGO[0]!, hastaM2: 1200, detalle: "Sin cable." };
const lpro = { ...CATALOGO[2]!, hastaM2: 2000, detalle: "" };

describe("medidas", () => {
  it.each([
    ["350", 350], ["350 m2", 350], ["1.500 m²", 1500], ["6mil m", 6000], ["20 x 30", 600], ["20 por 30 metros", 600], ["20 x 30, estoy en Tandil", 600],
    ["8,66 x 9", 78], ["10x8 y 5x8", 120], ["entre 3000 y 4000", 4000], ["entre 3000 y 4000 metros de pasto, cuanto sale?", 4000], ["1/4 de hectárea", 2500],
    ["media hectarea", 5000], ["una hectárea y media", 15000], ["una quinta de hectarea y media", 15000], ["2 hectáreas", 20000], ["5000 metros de pasto", 5000],
    ["1300 metros con casa incluida", 1300], ["50 x 40 con una casa de 120 m2", 2000], ["350 m2 y una pileta de 8x4", 350], ["200 m2 adelante y 150 m2 atras", 350],
    ["35 m de fondo", null], ["es chico", null], ["2m2", null], ["Hola", null], ["2494000000", null], ["vendemelo a 1000 dolares", null], ["tengo 2 perros", null],
    ["el perimetro es de 120 metros", null], ["pendiente de 20 m", null], ["24x7 funciona?", null], ["vivo a 500 metros de la ruta", null], ["necesita 200 metros de cable perimetral?", null],
    ["terreno de 800 m2, 500 m2 de cesped", 500], ["El lote es de 4000 m2 y tengo 2500 m2 de pasto", 2500], ["1400 m2 con 200 m2 cubiertos", 1400],
    ["Buen día, tengo 800 m2 adelante y 700 m2 atrás de cesped", 1500], ["700 m2 o 800 m2", 800], ["compre hace 3 meses", null],
  ])("%s → %s", (t, m2) => expect(leerM2(t)).toBe(m2));

  it("combina lo que leyó el código con lo que leyó la IA", () => {
    const r = (o: Partial<Parameters<typeof resolverM2>[0]>) => resolverM2({ pendiente: "", anterior: null, ia: null, alcance: "cesped", ...o });
    expect(r({ pendiente: "50 x 40 con una casa de 120 m2", ia: 1880 })).toEqual({ m2: 1880, alcance: "cesped" });
    expect(r({ pendiente: "300 m2", ia: 1800 })).toEqual({ m2: 1800, alcance: "dudoso" });
    expect(r({ pendiente: "Solo cesped", anterior: 1500, ia: null })).toEqual({ m2: 1500, alcance: "cesped" });
    expect(r({ pendiente: "perdon, son como ochocientos", anterior: 300, ia: 800 }).m2).toBe(800);
    expect(r({ pendiente: "2m2", ia: 2 }).m2).toBeNull();
    // La IA no vio una medida del terreno: solo vale si el mensaje es únicamente la medida.
    expect(r({ pendiente: "Precio del robot de 800 m2 ?" }).m2).toBeNull();
    expect(r({ pendiente: "precio con 200 m2 de malla?", anterior: 1800 }).m2).toBe(1800);
    expect(r({ pendiente: "Hola, tengo 800 m2 de césped" }).m2).toBe(800);
    // Lo que queda después de restar la casa es césped.
    expect(r({ pendiente: "1500 m2 con la casa de 250 m2", ia: 1250, alcance: "total" })).toEqual({ m2: 1250, alcance: "cesped" });
    expect(r({ pendiente: "incluye la casa, que ocupa 150", anterior: 1400, ia: 1250, alcance: "total" })).toEqual({ m2: 1250, alcance: "cesped" });
    expect(r({ pendiente: "1300 metros con casa incluida", ia: 1300, alcance: "total" })).toEqual({ m2: 1300, alcance: "total" });
  });
});

describe("modelo", () => {
  it.each([[1200, "v1000"], [1201, "L Pro · 2.000 m²"], [2000, "L Pro · 2.000 m²"], [2001, "X2 SE · 3.000 m²"], [6000, "X2 Pro · 6.000 m²"], [6001, "grande"]])("%i m² → %s", (m2, esperado) => {
    const o = elegirModelo(m2, FILAS_INICIALES, CATALOGO);
    expect(typeof o === "string" ? o : (o.version ?? o.slug)).toBe(esperado);
  });
  it("sin la versión en el catálogo o sin precio no inventa", () => {
    expect(elegirModelo(1500, FILAS_INICIALES, CATALOGO.slice(0, 2))).toBe("sin_dato");
    expect(elegirModelo(300, FILAS_INICIALES, [])).toBe("sin_dato");
  });
  it("de 1201 a 1300 con la casa incluida va el de 1200", () => {
    expect([m2ParaModelo(1300, "total"), m2ParaModelo(1300, "cesped"), m2ParaModelo(1301, "total")]).toEqual([1200, 1300, 1301]);
  });
  it("arma el nombre sin repetir", () => {
    expect([nombreVersion("Hookii Neomow L", "L Pro · 2.000 m²"), nombreVersion("TerraMow V1000", null)]).toEqual(["Hookii Neomow L Pro", "TerraMow V1000"]);
  });
});

const L = (o: Partial<Lectura>): Lectura => ({ intencion: "precio", m2: null, alcance: "cesped", zona: null, respuesta: null, ...o });
const antes: Charla = { precioEnviado: false, medidaNueva: false, vecesPedidoM2: 0, vecesAclarado: 0 };
const despues: Charla = { ...antes, precioEnviado: true, vecesPedidoM2: 1 };
const D = (l: Partial<Lectura>, c: Partial<Charla> = {}, modelo: Parameters<typeof decidir>[2] = null, op = {}) => {
  const d = decidir(L(l), { ...antes, ...c }, modelo, { contestaDudas: true, chicoHasta: 800, ...op });
  return [d.estado, d.prioridad, d.textos];
};

describe("decisión antes del precio", () => {
  it.each([
    [{}, {}, null, "SIGUE", null, ["apertura"]],
    [{}, { vecesPedidoM2: 1 }, null, "SIGUE", null, ["pedir_m2"]],
    [{}, { vecesPedidoM2: 2 }, null, "PASA", "MEDIUM", ["pase"]],
    [{ m2: 350 }, {}, v1000, "SIGUE", null, ["precio", "zona"]],
    [{ m2: 600, zona: "Tandil" }, {}, v1000, "SIGUE", null, ["precio"]],
    [{ m2: 1300, alcance: "total" }, {}, v1000, "SIGUE", null, ["precio", "condicion"]],
    [{ m2: 1500, alcance: "total" }, {}, lpro, "SIGUE", null, ["aclarar"]],
    [{ m2: 1500, alcance: "dudoso" }, {}, lpro, "SIGUE", null, ["aclarar"]],
    [{ m2: 1500, alcance: "dudoso" }, { vecesAclarado: 1 }, lpro, "PASA", "HIGH", ["pase"]],
    [{ m2: 1500 }, {}, lpro, "SIGUE", null, ["precio", "zona"]],
    [{ intencion: "pregunta", respuesta: "No hace falta juntarlo" }, {}, null, "SIGUE", null, ["respuesta", "pedir_m2"]],
    [{ intencion: "pregunta" }, {}, null, "PASA", "HIGH", ["pase"]],
    [{ intencion: "cuotas", m2: 400 }, {}, v1000, "SIGUE", null, ["precio", "cuotas", "zona"]],
    [{ intencion: "es_bot" }, {}, null, "SIGUE", null, ["soy_asistente"]],
    [{ m2: 15000 }, {}, "grande", "PASA", "HIGH", ["pase"]],
    [{ m2: 350 }, {}, "sin_dato", "PASA", "HIGH", ["pase"]],
    [{ m2: 350 }, {}, { ...v1000, enStock: false }, "PASA", "HIGH", ["pase"]],
  ] as const)("%j %j", (l, c, m, estado, prioridad, textos) => expect(D(l as never, c, m as never)).toEqual([estado, prioridad, textos]));
  it.each(["compra", "ver", "contacto", "empresa", "reclamo", "no_entiende"] as const)("%s pasa directo, antes y después", (intencion) => {
    expect(D({ intencion, m2: 300 }, {}, v1000)).toEqual(["PASA", "HIGH", ["pase"]]);
    expect(D({ intencion, m2: 300 }, despues, v1000)).toEqual(["PASA", "HIGH", ["pase"]]);
  });
  it("con las dudas apagadas, las preguntas pasan", () => {
    expect(D({ intencion: "pregunta", respuesta: "algo" }, {}, null, { contestaDudas: false })[0]).toBe("PASA");
  });
});

describe("decisión después del precio", () => {
  it.each([
    [{ intencion: "pregunta", respuesta: "algo" }, {}, "PASA", "HIGH", ["pase"]],
    [{ intencion: "zona", zona: "Funes" }, {}, "PASA", "MEDIUM", ["pase"]],
    [{ intencion: "avisa" }, {}, "PASA", "MEDIUM", ["pase"]],
    [{ intencion: "agradece" }, {}, "CIERRA", null, ["gracias"]],
    [{ intencion: "caro" }, {}, "CIERRA", null, ["caro"]],
    [{ intencion: "cuotas" }, {}, "SIGUE", null, ["cuotas"]],
    [{ intencion: "mas_chico", m2: 60 }, {}, "SIGUE", null, ["mas_chico"]],
    [{ intencion: "mas_chico", m2: 1000 }, {}, "SIGUE", null, ["no_mas_chico"]],
    [{ m2: 1500 }, { medidaNueva: true }, "SIGUE", null, ["precio"]],
  ] as const)("%j", (l, c, estado, prioridad, textos) => expect(D(l as never, { ...despues, ...c }, lpro)).toEqual([estado, prioridad, textos]));
});

const d: DatosTexto = {
  nombre: "Laura", saludo: "buenas tardes", m2: 350, oferta: v1000, chico: { ...CATALOGO[1]!, hastaM2: 800, detalle: "" }, pesos: { oferta: "$ 3.972.000", chico: null },
  respuesta: null, whatsapp: "5492494028837", sitios: ["https://tienda.test"], anterior: null,
};

describe("textos", () => {
  it("omite un nombre que no sirve", () => {
    expect(armar(["apertura"], d, TEXTOS_INICIALES)[0]).toContain("Laura");
    const sin = armar(["apertura"], { ...d, nombre: "🌸" }, TEXTOS_INICIALES)[0]!;
    expect(sin).not.toMatch(/🌸|\s\s| [.,]/);
  });
  it("el precio sale del catálogo y los controles lo aceptan", () => {
    const m = armar(["precio", "zona"], d, TEXTOS_INICIALES);
    expect(m.join("\n")).toContain("US$ 2.400 (≈ $ 3.972.000)");
    expect(controlar(m, d)).toEqual({ ok: true });
  });
  it("todos los textos iniciales pasan los controles y no usan variables desconocidas", () => {
    for (const t of Object.keys(TEXTOS_INICIALES) as (keyof typeof TEXTOS_INICIALES)[]) expect(controlar(armar([t], { ...d, respuesta: "Va solo" }, TEXTOS_INICIALES), d), t).toEqual({ ok: true });
    expect(errorEnTextos(TEXTOS_INICIALES)).toBeNull();
    expect(errorEnTextos({ ...TEXTOS_INICIALES, mas_chico: "Por el momento no hay uno más chico." })).toBeNull();
    expect(errorEnTextos({ ...TEXTOS_INICIALES, precio: "Sale {precoi}" })).toContain("{precoi}");
    expect(errorEnTextos({ ...TEXTOS_INICIALES, precio: "Te recomiendo el {modelo}" })).toContain("{precio}");
  });
  it.each(["te va la [L Pro]", "sale {precio_usd}", "undefined", "llamá al 2494 00-0000", "https://x.com/a", "https://tienda.test/productos/v1000?fbclid=a", "te lo dejo a US$ 1.000", "son 1000 dólares", "te queda en $ 500.000", ""])(
    "frena: %s", (malo) => expect(controlar([malo], d).ok).toBe(false));
  it("no repite el último mensaje y acepta el WhatsApp oficial", () => {
    expect(controlar(["De que zona sos?"], { ...d, anterior: "de que  zona sos?" }).ok).toBe(false);
    expect(controlar(["Escribinos al +54 9 249 402-8837"], d).ok).toBe(true);
  });
  it("a la respuesta de la IA le exige más: sin importes, sin años de garantía y corta", () => {
    for (const respuesta of ["Sale US$ 2.400", "Tiene 2 años de garantía", "La garantía es de 24 meses", "a".repeat(401), "Mirá en robots-baratos.com", "Escribí a wa.me/tienda", "Te queda en 1500 final", "Tenés 20% de descuento", "Sale dos mil", "El envío es gratis"]) expect(controlar([respuesta], { ...d, respuesta }).ok, respuesta.slice(0, 30)).toBe(false);
    for (const respuesta of ["No hace falta juntarlo", "Sube pendientes de hasta 45% y trabaja 150 minutos por carga"]) expect(controlar([respuesta], { ...d, respuesta }).ok, respuesta).toBe(true);
  });
  it("todo junto tiene que entrar en un mensaje", () => {
    expect(controlar(["a".repeat(600), "b".repeat(600)], d).ok).toBe(false);
  });
});

describe("interruptor y moderación", () => {
  const base: Control = { enabled: true, pausedUntil: null, channels: { FACEBOOK: "prueba", INSTAGRAM: "off" }, maxPerDay: 150, desde: 9, hasta: 21, auto: { enabled: false, channels: { FACEBOOK: true, INSTAGRAM: false }, schedule: "siempre", maxPerChat: 4 } };
  const ahora = new Date("2026-12-30T15:00:00Z");
  it("solo trabaja si está todo prendido", () => {
    const m = (o: Partial<Control>, hoy = 0) => modoEfectivo({ ...base, ...o }, "FACEBOOK", hoy, ahora).modo;
    expect(m({})).toBe("prueba");
    expect(m({ enabled: false })).toBe("off");
    expect(m({ pausedUntil: "2026-12-30T15:10:00Z" })).toBe("off");
    expect(m({ pausedUntil: "2026-12-30T14:59:00Z" })).toBe("prueba");
    expect(m({ pausedUntil: "manual" })).toBe("off");
    expect(m({}, 150)).toBe("off");
    expect(modoEfectivo(base, "INSTAGRAM", 0, ahora).modo).toBe("off");
  });
  it("cuenta en palabras cómo está", () => {
    expect(resumenEstado(base, ahora)).toBe("La IA propone respuestas en Messenger");
    expect(resumenEstado({ ...base, enabled: false }, ahora)).toBe("IA apagada");
    expect(resumenEstado({ ...base, pausedUntil: "2026-12-30T20:30:00Z" }, ahora)).toBe("IA en pausa hasta el 30/12 a las 17:30");
    expect(resumenEstado({ ...base, pausedUntil: "manual" }, ahora)).toBe("IA en pausa");
  });
});

describe("medición", () => {
  it("cuenta las que se enviaron sin cambios", () => {
    const n = (k: number, resultado: "SIN_CAMBIOS" | "EDITADA" | "DESCARTADA" | "OTRA" | null) => Array.from({ length: k }, () => ({ estado: "SIGUE" as const, resultado }));
    expect(resumen([...n(8, "SIN_CAMBIOS"), ...n(1, "EDITADA"), ...n(1, "OTRA"), ...n(3, null)])).toMatchObject({ medidas: 10, sinCambios: 8, pctSinCambios: 80 });
    expect(resumen([]).pctSinCambios).toBe(0);
  });
});

describe("charla completa", () => {
  const ctx: Contexto = { nombre: "Laura", filas: FILAS_INICIALES, chico: { hastaM2: 800, slug: "neomow-l", version: "L SE · 800 m²", detalle: "" }, catalogo: CATALOGO, pesos: () => null, plantillas: TEXTOS_INICIALES, contestaDudas: true, whatsapp: "5492494028837", sitios: ["https://tienda.test"], ahora: new Date("2026-12-30T18:00:00Z") };
  const t0 = Date.parse("2026-12-30T17:00:00Z");
  const m = (de: Mensaje["de"], texto: string | null, seg: number, o: Partial<Mensaje> = {}): Mensaje => ({ de, texto, adjuntos: [], fecha: new Date(t0 + seg * 1000), porPersona: de === "nosotros", ...o });
  const ia = (l: Partial<Lectura>) => async () => ({ ok: true as const, data: L(l) });

  it("tres mensajes seguidos con el saludo automático en el medio: una respuesta con el precio", async () => {
    const r = await pensar([m("cliente", "Hola", 0), m("nosotros", "Hola! Cuantos m2 tenes?", 2, { porPersona: false }), m("cliente", "precio", 10), m("cliente", "300 m2", 15)], ctx, ia({ m2: 300 }));
    expect(r).toMatchObject({ estado: "SIGUE", m2: 300, textos: ["precio", "zona"], modelo: "v1000", precio: 2400 });
  });
  it("un audio pasa a una persona, con la línea de pase", async () => {
    const r = await pensar([m("cliente", null, 0, { adjuntos: ["audio"] })], ctx, ia({}));
    expect(r).toMatchObject({ estado: "PASA", motivo: "Mandó un audio", mensajes: [TEXTOS_INICIALES.pase] });
  });
  it("si no dio la medida y el saludo automático ya la pidió, no repite la apertura", async () => {
    expect(await pensar([m("cliente", "Hola", 0), m("nosotros", "Hola! Cuantos m2 tenes?", 2, { porPersona: false }), m("cliente", "precio", 10)], ctx, ia({}))).toMatchObject({ textos: ["pedir_m2"] });
  });
  it("reconoce que el precio ya se pasó, aunque lo haya escrito una persona", async () => {
    expect(await pensar([m("cliente", "300 m2", 0), m("nosotros", "Te va el V1000, sale USD 2400", 60), m("cliente", "Junta el pasto?", 90)], ctx, ia({ intencion: "pregunta", m2: 300, respuesta: "No" }))).toMatchObject({ estado: "PASA", prioridad: "HIGH" });
  });
  it("una medida nueva después del precio trae otro modelo", async () => {
    expect(await pensar([m("cliente", "300 m2", 0), m("nosotros", "V1000: US$ 2.400", 60), m("cliente", "y para 1800 m2 de cesped?", 90)], ctx, ia({ m2: 1800 }))).toMatchObject({ textos: ["precio"], precio: 2450 });
  });
  it("una foto o un audio sin texto pasan sin consultar a la IA", async () => {
    const nunca = async () => { throw new Error("no tenía que consultar"); };
    expect(await pensar([m("cliente", null, 0, { adjuntos: ["audio"] })], ctx, nunca)).toMatchObject({ estado: "PASA", motivo: "Mandó un audio" });
  });
  it("si la IA inventa un precio en la respuesta, no se propone", async () => {
    expect(await pensar([m("cliente", "Junta el pasto?", 0)], ctx, ia({ intencion: "pregunta", respuesta: "No, y te lo dejo a US$ 1.000" }))).toMatchObject({ estado: "PASA", mensajes: [] });
  });
  it("si la IA falla, lo dice", async () => {
    expect(await pensar([m("cliente", "Hola", 0)], ctx, async () => ({ ok: false as const, reason: "api_error" as const }))).toEqual({ ok: false, falla: "api_error" });
  });
});

it("un solo archivo le puede escribir al cliente, y solo con la respuesta automática activada", () => {
  const lee = (f: string) => readFileSync(`src/lib/filter/${f}`, "utf8");
  for (const f of readdirSync("src/lib/filter").filter((x) => x !== "auto.ts")) expect(lee(f)).not.toMatch(/sendDirectMessage|social-graph/);
  const auto = lee("auto.ts");
  expect(auto.match(/sendDirectMessage\(/g)).toHaveLength(1);
  // Los dos envíos (respuesta y recordatorio) vuelven a leer la configuración justo antes de salir.
  expect(auto.match(/getSettingsFresh\(\)/g)!.length).toBeGreaterThanOrEqual(2);
  expect(auto.match(/modo (?:===|!==) "auto"/g)!.length).toBeGreaterThanOrEqual(3);
});

describe("qué mensajes contesta", () => {
  const f = (id: string, direction: "INBOUND" | "OUTBOUND", seg: number, sentById: string | null = null): FilaMensaje => ({ id, direction, text: "x", attachments: null, sentById, createdAt: new Date(1e12 + seg * 1000) });
  it("solo el último de la persona, y si nadie contestó", () => {
    expect(puedeActuar([f("a", "INBOUND", 0)], "a")).toBe(true);
    expect(puedeActuar([f("a", "INBOUND", 0), f("b", "INBOUND", 5)], "a")).toBe(false);
    expect(puedeActuar([f("a", "INBOUND", 0), f("r", "OUTBOUND", 10, "ana")], "a")).toBe(false);
    expect(puedeActuar([f("a", "INBOUND", 0), f("r", "OUTBOUND", 60)], "a")).toBe(false);
    expect(puedeActuar([f("a", "INBOUND", 0), f("saludo", "OUTBOUND", 2)], "a")).toBe(true);
    expect(puedeActuar([f("r", "OUTBOUND", 0, "ana"), f("a", "INBOUND", 90)], "a")).toBe(true);
  });
});

it("la configuración arranca con la IA de respuestas apagada", () => {
  expect(defaultSettings.filter).toMatchObject({ enabled: false, pausedUntil: null, waitSec: 20, texts: TEXTOS_INICIALES, models: FILAS_INICIALES });
  expect(normalizeSettings({ filter: { enabled: true, channels: { FACEBOOK: "auto" } } }).filter.enabled).toBe(false);
});
