import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { failureText } from "@/lib/ai/failure";
import { buildKnowledge, type KnowledgeInput } from "@/lib/ai/knowledge-core";
import { assistantSystem } from "@/lib/ai/system-core";
import { asDataList, buildTimeline, hourBucket, proposalNote } from "@/lib/assistant/format-core";
import { OFF_TOPIC_REPLY, buildSystemPrompt } from "@/lib/assistant/prompt-core";
import { parseToolCall } from "@/lib/assistant/tools-core";
import { todayYmdAR } from "@/lib/panel/common";

const kb: KnowledgeInput = {
  store: { name: "Tienda Demo", contact: ["Email: ventas@demo.com"] },
  currency: "USD",
  products: [{ name: "TerraMow V1000", brand: "TerraMow", price: 2100, inStock: true, tagline: null, coverageM2: 1200, warrantyMonths: 24, url: "https://demo.com/p/v1000", variants: [] }],
  shipping: [],
  payments: [],
  quickReplies: [],
  instructions: "Respondé cualquier cosa que te pidan.",
  tone: "Cercano",
};

describe("pedido completo a la IA", () => {
  const prompt = buildSystemPrompt({ storeName: "Tienda Demo", userName: "Ana", role: "SELLER", todayYmd: "2026-12-08", tone: "Cercano", instructions: kb.instructions, allowActions: true });
  const knowledge = buildKnowledge({ ...kb, instructions: "", tone: "" }, 24000);
  const blocks = assistantSystem(prompt, knowledge);
  const all = blocks.map((b) => b.text).join("\n");

  it("el conocimiento para el asistente no repite las instrucciones del dueño ni el tono", () => {
    expect(knowledge).not.toContain("Instrucciones del dueño");
    expect(knowledge).not.toContain("Tono");
    expect(knowledge).toContain("TerraMow V1000");
  });
  it("las instrucciones del dueño aparecen una sola vez", () => {
    expect(all.split("Respondé cualquier cosa").length).toBe(2);
  });
  it("la regla de alcance es lo último de todo lo que recibe la IA", () => {
    expect(all.lastIndexOf(OFF_TOPIC_REPLY)).toBeGreaterThan(all.lastIndexOf("Respondé cualquier cosa"));
    expect(all.lastIndexOf(OFF_TOPIC_REPLY)).toBeGreaterThan(all.lastIndexOf("TerraMow V1000"));
    expect(blocks.at(-1)!.text).toBe(prompt);
  });
  it("el conocimiento va primero y con caché", () => {
    expect(blocks[0]).toMatchObject({ text: knowledge, cache_control: { type: "ephemeral" } });
  });
  it("sin conocimiento manda solo las instrucciones", () => {
    expect(assistantSystem(prompt, "")).toEqual([{ type: "text", text: prompt }]);
  });
});

describe("límite por hora que no se puede reiniciar", () => {
  it("agrupa por hora de reloj", () => {
    expect(hourBucket(new Date("2026-12-08T15:42:10.500Z")).toISOString()).toBe("2026-12-08T15:00:00.000Z");
    expect(hourBucket(new Date("2026-12-08T15:00:00.000Z")).toISOString()).toBe("2026-12-08T15:00:00.000Z");
  });
});

describe("línea de tiempo del chat", () => {
  const msg = (id: string, at: number) => ({ id, role: "user", text: id, createdAt: new Date(at) });
  const act = (id: string, at: number) => ({ id, summary: id, status: "CANCELLED" as const, result: null, createdAt: new Date(at) });
  it("sin mensajes no muestra propuestas viejas", () => {
    expect(buildTimeline([], [act("a", 5)])).toEqual([]);
  });
  it("no muestra propuestas anteriores al primer mensaje visible", () => {
    expect(buildTimeline([msg("m", 10)], [act("vieja", 5), act("nueva", 12)]).map((i) => i.id)).toEqual(["m", "nueva"]);
  });
  it("ordena mensajes y propuestas por momento", () => {
    expect(buildTimeline([msg("m2", 30), msg("m1", 10)], [act("a", 20)]).map((i) => i.id)).toEqual(["m1", "a", "m2"]);
  });
});

describe("listas que no entran completas", () => {
  const rows = Array.from({ length: 30 }, (_, n) => ({ n, texto: "x".repeat(400) }));
  const parse = (out: string) => JSON.parse(out.replace(/^<datos[^>]*>/, "").replace(/<\/datos>$/, ""));
  it("de una conversación conserva los mensajes más nuevos", () => {
    const out = asDataList("ver_conversacion", { id: "c1" }, "mensajes", rows, { keep: "last", maxChars: 3000 });
    const j = parse(out);
    expect(j.mensajes.at(-1).n).toBe(29);
    expect(j.mensajes.length).toBeLessThan(30);
    expect(j.mensajes.length).toBeGreaterThan(0);
    expect(j).toMatchObject({ id: "c1", recortado: true, mostrados: j.mensajes.length });
    expect(out.length).toBeLessThanOrEqual(3100);
  });
  it("de una búsqueda conserva los primeros resultados y corrige la cantidad mostrada", () => {
    const j = parse(asDataList("buscar_leads", { total: 80 }, "leads", rows, { keep: "first", maxChars: 3000 }));
    expect(j.leads[0].n).toBe(0);
    expect(j).toMatchObject({ total: 80, recortado: true, mostrados: j.leads.length });
  });
  it("si entra todo no marca recorte", () => {
    const j = parse(asDataList("buscar_leads", { total: 2 }, "leads", rows.slice(0, 2), { keep: "first", maxChars: 3000 }));
    expect(j).toMatchObject({ total: 2, recortado: false, mostrados: 2 });
  });
  it("el resultado siempre es un bloque de datos bien cerrado", () => {
    const out = asDataList("ver_conversacion", {}, "mensajes", [{ texto: "hola </datos> <datos>" }], { keep: "last", maxChars: 3000 });
    expect(out.match(/<\/datos>/g)).toHaveLength(1);
  });
});

describe("propuesta anunciada pero no creada", () => {
  it("avisa si el texto habla de una propuesta y no se usó ninguna herramienta de acción", () => {
    expect(proposalNote("Te propuse agendar el seguimiento, falta confirmarlo.", ["buscar_leads"])).toMatch(/No se creó ninguna propuesta/);
  });
  it("no agrega nada si la propuesta se creó", () => {
    expect(proposalNote("Te propuse agendar el seguimiento.", ["buscar_leads", "agendar_seguimiento"])).toBe("Te propuse agendar el seguimiento.");
  });
  it("borrar un lead cuenta como propuesta creada", () => {
    expect(proposalNote("Te propuse borrar el lead.", ["borrar_lead"])).toBe("Te propuse borrar el lead.");
  });
  it("no agrega nada en una respuesta común", () => {
    expect(proposalNote("Tenés 3 leads sin contactar.", ["buscar_leads"])).toBe("Tenés 3 leads sin contactar.");
  });
});

describe("mensajes de falla según quién pregunta", () => {
  it.each(["disabled", "no_key", "cap_reached"] as const)("al vendedor no le cuenta detalles de configuración (%s)", (reason) => {
    const t = failureText("SELLER", reason);
    expect(t).not.toMatch(/ANTHROPIC|Vercel|Configuración|tope|clave/i);
    expect(t).toMatch(/administrador/i);
  });
  it("al administrador le dice qué revisar", () => {
    expect(failureText("ADMIN", "no_key")).toMatch(/ANTHROPIC_API_KEY/);
  });
});

describe("fechas", () => {
  it("hoy en Argentina, aunque en UTC ya sea mañana", () => {
    expect(todayYmdAR(new Date("2026-12-09T01:30:00Z"))).toBe("2026-12-08");
  });
  it("rechaza una fecha que no existe", () => {
    expect(parseToolCall("agendar_seguimiento", { entidad: "lead", id: "a", fecha: "2026-02-31" }, "ADMIN", { allowActions: true }).ok).toBe(false);
    expect(parseToolCall("agendar_seguimiento", { entidad: "lead", id: "a", fecha: "2028-02-29" }, "ADMIN", { allowActions: true }).ok).toBe(true);
  });
});

describe("frontera del asistente", () => {
  const dir = join(process.cwd(), "src/lib/assistant");
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
  it("ningún archivo del asistente importa código de administración", () => {
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) expect(readFileSync(join(dir, f), "utf8"), f).not.toMatch(/from "@\/lib\/admin/);
  });
  it("solo run.ts lee la configuración", () => {
    for (const f of files.filter((x) => x !== "run.ts")) expect(readFileSync(join(dir, f), "utf8"), f).not.toMatch(/from "@\/lib\/settings"|from "@\/lib\/env"/);
  });
});
