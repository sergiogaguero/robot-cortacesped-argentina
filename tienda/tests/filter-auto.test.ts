import { describe, expect, it } from "vitest";
import { esEcoDeLaIa, marcarInicio, necesitaAprobacion, puedeContestarSola, tocaRecordar, trasContestar, type EstadoCharla } from "@/lib/filter/auto-core";
import { modoEfectivo, resumenEstado, type Control } from "@/lib/filter/control";
import { TEXTOS_INICIALES } from "@/lib/filter/defaults";
import { resumen } from "@/lib/filter/metrics";
import { aMensajes, puedeActuar, type FilaMensaje } from "@/lib/filter/thread";
import { defaultSettings, normalizeSettings } from "@/lib/settings-schema";

const alas = (hora: number, min = 0) => new Date(Date.UTC(2026, 11, 30, hora + 3, min)); // hora de Argentina
const base: Control = {
  enabled: true,
  pausedUntil: null,
  channels: { FACEBOOK: "prueba", INSTAGRAM: "prueba" },
  maxPerDay: 150,
  desde: 9,
  hasta: 21,
  auto: { enabled: true, channels: { FACEBOOK: true, INSTAGRAM: false }, schedule: "siempre", maxPerChat: 4 },
};
const auto = (o: Partial<Control["auto"]>): Control => ({ ...base, auto: { ...base.auto, ...o } });

describe("interruptor de respuesta automática", () => {
  it("viene desactivado, y una configuración ya guardada sigue desactivada", () => {
    expect(defaultSettings.filter.auto.enabled).toBe(false);
    const vieja = normalizeSettings({ filter: { enabled: true, channels: { FACEBOOK: "prueba", INSTAGRAM: "prueba" }, texts: { gracias: "Mi texto" } } }).filter;
    expect(vieja).toMatchObject({ enabled: true, auto: { enabled: false }, texts: { gracias: "Mi texto", recordatorio: TEXTOS_INICIALES.recordatorio } });
  });
  it("sin el interruptor solo propone; con él, contesta en los canales elegidos", () => {
    const m = (c: Control, canal: "FACEBOOK" | "INSTAGRAM" = "FACEBOOK", hoy = 0, enCharla = 0, ahora = alas(15)) => modoEfectivo(c, canal, hoy, ahora, enCharla).modo;
    expect(m(auto({ enabled: false }))).toBe("prueba");
    expect(m(base)).toBe("auto");
    expect(m(base, "INSTAGRAM")).toBe("prueba");
    expect(m({ ...base, enabled: false })).toBe("off");
    expect(m({ ...base, pausedUntil: alas(15, 10).toISOString() })).toBe("off");
    expect(m({ ...base, pausedUntil: alas(14, 59).toISOString() })).toBe("auto");
    expect(m({ ...base, channels: { FACEBOOK: "off", INSTAGRAM: "prueba" } })).toBe("off");
    expect(m(base, "FACEBOOK", 150)).toBe("off");
    expect(m(base, "FACEBOOK", 0, 4)).toBe("prueba");
    expect(m(auto({ schedule: "fuera" }))).toBe("prueba");
    expect(m(auto({ schedule: "fuera" }), "FACEBOOK", 0, 0, alas(23))).toBe("auto");
    expect(m(auto({ schedule: "dentro" }))).toBe("auto");
    expect(m(auto({ schedule: "dentro" }), "FACEBOOK", 0, 0, alas(21))).toBe("prueba");
  });
  it("el cartel dice qué hace en cada canal", () => {
    expect(resumenEstado(base, alas(15))).toBe("La IA contesta sola en Messenger y propone en Instagram");
    expect(resumenEstado(auto({ channels: { FACEBOOK: true, INSTAGRAM: true } }), alas(15))).toBe("La IA contesta sola en Messenger e Instagram");
    expect(resumenEstado(auto({ schedule: "fuera" }), alas(15))).toBe("La IA contesta sola en Messenger (fuera de horario) y propone en Instagram");
    expect(resumenEstado(auto({ enabled: false }), alas(15))).toBe("La IA propone respuestas en Messenger e Instagram");
  });
  it("anota desde cuándo contesta sola en cada canal, y no lo mueve al guardar otra cosa", () => {
    const nada = { FACEBOOK: null, INSTAGRAM: null };
    const ahora = alas(15);
    const uno = marcarInicio(auto({ enabled: false }), base, nada, ahora);
    expect(uno).toEqual({ FACEBOOK: ahora.toISOString(), INSTAGRAM: null });
    expect(marcarInicio(base, { ...base, maxPerDay: 20 }, uno, alas(18))).toEqual(uno);
    expect(marcarInicio(base, auto({ channels: { FACEBOOK: true, INSTAGRAM: true } }), uno, alas(18))).toEqual({ ...uno, INSTAGRAM: alas(18).toISOString() });
    expect(marcarInicio({ ...base, enabled: false }, base, uno, alas(18)).FACEBOOK).toBe(alas(18).toISOString());
    // Una pausa no lo cambia.
    expect(marcarInicio({ ...base, pausedUntil: "manual" }, base, uno, alas(18))).toEqual(uno);
  });
});

describe("en qué charlas contesta sola", () => {
  const c: EstadoCharla = { aiOff: false, aiFrom: null, stage: "ATTENTION", attentionAuto: true, claimedById: null, primerMensaje: alas(12) };
  const puede = (o: Partial<EstadoCharla>, inicio: Date | null = alas(10)) => puedeContestarSola({ ...c, ...o }, inicio);
  it("solo en charlas nuevas que nadie tomó", () => {
    expect(puede({})).toBe(true);
    expect(puede({ stage: "BOT", attentionAuto: false })).toBe(true);
    expect(puede({ stage: "PRICE_ONLY", attentionAuto: false })).toBe(true);
    expect(puede({ aiOff: true })).toBe(false);
    expect(puede({ claimedById: "ana" })).toBe(false);
    expect(puede({ attentionAuto: false })).toBe(false); // la marcó una persona
    expect(puede({ primerMensaje: alas(9) })).toBe(false); // charla anterior a la activación
    expect(puede({}, null)).toBe(false);
  });
  it("en una charla vieja, solo si se la devuelven", () => {
    expect(puede({ primerMensaje: alas(9), aiFrom: alas(11) })).toBe(true);
    expect(puede({ primerMensaje: alas(9), aiFrom: alas(11), aiOff: true })).toBe(false);
  });
  it("pide aprobación si uno de los textos lo necesita", () => {
    expect(necesitaAprobacion(["precio"], ["precio", "zona"])).toBe(true);
    expect(necesitaAprobacion(["precio"], ["apertura"])).toBe(false);
    expect(necesitaAprobacion([], ["precio"])).toBe(false);
  });
  it("después de contestar: sigue, cierra o la pasa", () => {
    expect(trasContestar("SIGUE")).toBe("BOT");
    expect(trasContestar("CIERRA")).toBe("PRICE_ONLY");
    expect(trasContestar("PASA")).toBe("ATTENTION");
  });
});

describe("mensajes de la IA en la charla", () => {
  const f = (id: string, direction: "INBOUND" | "OUTBOUND", seg: number, byAi = false): FilaMensaje => ({ id, direction, text: "x", attachments: null, sentById: null, byAi, createdAt: new Date(1e12 + seg * 1000) });
  it("cuentan como contestados aunque salgan enseguida; el saludo de Meta no", () => {
    expect(puedeActuar([f("a", "INBOUND", 0), f("ia", "OUTBOUND", 3, true)], "a")).toBe(false);
    expect(puedeActuar([f("a", "INBOUND", 0), f("saludo", "OUTBOUND", 3)], "a")).toBe(true);
    expect(aMensajes([f("a", "INBOUND", 0), f("ia", "OUTBOUND", 3, true)])[1]!.porPersona).toBe(true);
  });
  it("lo que el cliente escribió mientras salía la respuesta queda sin contestar", () => {
    const a = f("a", "INBOUND", 0);
    const filas = [a, f("b", "INBOUND", 9), { ...f("ia", "OUTBOUND", 10, true), answersUntil: a.createdAt }];
    expect(puedeActuar(filas, "b")).toBe(true);
    expect(aMensajes(filas).map((m) => m.de)).toEqual(["cliente", "nosotros", "cliente"]);
    expect(puedeActuar(filas, "a")).toBe(false);
  });
  it("reconoce la copia que devuelve Meta y no la confunde con una persona", () => {
    const enviado = { text: "Hola Laura.\n\nCuántos m²?", createdAt: alas(15) };
    expect(esEcoDeLaIa(enviado, { text: "Hola Laura. Cuántos m²?", timestamp: alas(15, 1) })).toBe(true);
    expect(esEcoDeLaIa(enviado, { text: "Hola, soy Sergio", timestamp: alas(15) })).toBe(false);
    expect(esEcoDeLaIa(enviado, { text: enviado.text, timestamp: alas(15, 30) })).toBe(false);
    expect(esEcoDeLaIa(enviado, { text: null, timestamp: alas(15) })).toBe(false);
  });
});

describe("recordatorio", () => {
  const cfg = { horas: 12, desde: 9, hasta: 21 };
  const hace = (ahora: Date, h: number) => new Date(ahora.getTime() - h * 3_600_000);
  const c = (ahora: Date, h: number, o = {}) => ({ stage: "BOT" as const, quotedAt: hace(ahora, h), lastInboundAt: hace(ahora, h), remindedAt: null, ...o });
  it("uno solo, a las 12 horas del precio y en horario", () => {
    expect(tocaRecordar(c(alas(15), 12), alas(15), cfg)).toBe(true);
    expect(tocaRecordar(c(alas(15), 11.9), alas(15), cfg)).toBe(false);
    expect(tocaRecordar(c(alas(23), 12), alas(23), cfg)).toBe(false);
    expect(tocaRecordar(c(alas(15), 12, { remindedAt: hace(alas(15), 1) }), alas(15), cfg)).toBe(false);
    expect(tocaRecordar(c(alas(15), 23.6), alas(15), cfg)).toBe(false); // vence el plazo de Meta
    expect(tocaRecordar(c(alas(15), 12, { stage: "ATTENTION" }), alas(15), cfg)).toBe(false);
    expect(tocaRecordar(c(alas(15), 12, { quotedAt: null }), alas(15), cfg)).toBe(false);
  });
  it("las horas corren desde lo último que escribió", () => {
    expect(tocaRecordar(c(alas(15), 14, { lastInboundAt: hace(alas(15), 2) }), alas(15), cfg)).toBe(false);
  });
});

it("las que salieron solas no cambian el porcentaje de propuestas sin cambios", () => {
  expect(resumen([{ estado: "SIGUE", resultado: "SIN_CAMBIOS" }, { estado: "SIGUE", resultado: "AUTOMATICA" }])).toMatchObject({ medidas: 1, pctSinCambios: 100 });
});
