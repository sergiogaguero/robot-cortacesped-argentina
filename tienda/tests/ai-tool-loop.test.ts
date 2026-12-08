import { describe, expect, it } from "vitest";
import { CUT_MESSAGE, LENGTH_MESSAGE, runToolLoop, type Msg, type Turn } from "@/lib/ai/tool-loop-core";

const text = (t: string): Turn => ({ ok: true, content: [{ type: "text", text: t }], stopReason: "end_turn" });
const use = (name: string, id = "t1"): Turn => ({ ok: true, content: [{ type: "tool_use", id, name, input: {} }], stopReason: "tool_use" });
const script = (turns: Turn[]) => {
  const seen: Msg[][] = [];
  let i = 0;
  return {
    seen,
    send: async (m: Msg[]) => {
      seen.push(m);
      return turns[Math.min(i++, turns.length - 1)];
    },
  };
};
const far = Date.now() + 60_000;
const okTool = async () => ({ content: "<datos>1</datos>" });

describe("ciclo de herramientas", () => {
  it("sin herramientas devuelve el texto", async () => {
    const s = script([text("Hola")]);
    expect(await runToolLoop({ messages: [{ role: "user", content: "hola" }], send: s.send, runTool: okTool, maxSteps: 6, deadlineAt: far })).toEqual({
      ok: true,
      text: "Hola",
      toolsUsed: [],
      cut: "none",
    });
  });
  it("ejecuta la herramienta y le devuelve el resultado a la IA", async () => {
    const s = script([use("buscar_leads"), text("Hay 1")]);
    const r = await runToolLoop({ messages: [{ role: "user", content: "leads" }], send: s.send, runTool: okTool, maxSteps: 6, deadlineAt: far });
    expect(r).toEqual({ ok: true, text: "Hay 1", toolsUsed: ["buscar_leads"], cut: "none" });
    expect(s.seen[1].at(-2)).toEqual({ role: "assistant", content: [{ type: "tool_use", id: "t1", name: "buscar_leads", input: {} }] });
    expect(s.seen[1].at(-1)).toEqual({ role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "<datos>1</datos>" }] });
  });
  it("le pasa a la herramienta el nombre y la entrada que pidió la IA", async () => {
    const calls: [string, unknown][] = [];
    const turn: Turn = { ok: true, content: [{ type: "tool_use", id: "a", name: "ver_lead", input: { leadId: "l1" } }], stopReason: "tool_use" };
    await runToolLoop({
      messages: [{ role: "user", content: "x" }],
      send: script([turn, text("ok")]).send,
      runTool: async (n, i) => {
        calls.push([n, i]);
        return { content: "d" };
      },
      maxSteps: 6,
      deadlineAt: far,
    });
    expect(calls).toEqual([["ver_lead", { leadId: "l1" }]]);
  });
  it("corta al llegar al máximo de pasos", async () => {
    const s = script([use("buscar_leads")]);
    const r = await runToolLoop({ messages: [{ role: "user", content: "x" }], send: s.send, runTool: okTool, maxSteps: 3, deadlineAt: far });
    expect(r).toMatchObject({ ok: true, cut: "steps", text: CUT_MESSAGE });
    expect(s.seen).toHaveLength(3);
  });
  it("corta cuando se acaba el tiempo", async () => {
    const s = script([use("buscar_leads")]);
    let t = 0;
    const r = await runToolLoop({ messages: [{ role: "user", content: "x" }], send: s.send, runTool: okTool, maxSteps: 10, deadlineAt: 25, now: () => (t += 10) });
    expect(r).toMatchObject({ ok: true, cut: "time", text: CUT_MESSAGE });
    expect(s.seen.length).toBeLessThan(10);
  });
  it("si una herramienta falla, sigue y se lo informa a la IA como error", async () => {
    const s = script([use("ver_lead"), text("No pude verlo")]);
    const r = await runToolLoop({
      messages: [{ role: "user", content: "x" }],
      send: s.send,
      runTool: async () => {
        throw new Error("db");
      },
      maxSteps: 6,
      deadlineAt: far,
    });
    expect(r).toMatchObject({ ok: true, text: "No pude verlo" });
    expect(s.seen[1].at(-1)).toEqual({ role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "Error al consultar.", is_error: true }] });
  });
  it("si la IA está apagada o sin crédito, lo informa", async () => {
    const r = await runToolLoop({ messages: [{ role: "user", content: "x" }], send: async () => ({ ok: false, reason: "cap_reached" }), runTool: okTool, maxSteps: 6, deadlineAt: far });
    expect(r).toEqual({ ok: false, reason: "cap_reached" });
  });
  it("si la IA falla a mitad de camino, corta con un mensaje legible", async () => {
    const s = script([use("buscar_leads"), { ok: false, reason: "api_error" }]);
    const r = await runToolLoop({ messages: [{ role: "user", content: "x" }], send: s.send, runTool: okTool, maxSteps: 6, deadlineAt: far });
    expect(r).toMatchObject({ ok: true, text: CUT_MESSAGE, toolsUsed: ["buscar_leads"] });
  });
  it("si la respuesta se cortó por largo, lo avisa en vez de mostrarla como completa", async () => {
    const cortada: Turn = { ok: true, content: [{ type: "text", text: "Los menos prometedores: - @ana: pregun" }], stopReason: "max_tokens" };
    const r = await runToolLoop({ messages: [{ role: "user", content: "x" }], send: script([cortada]).send, runTool: okTool, maxSteps: 6, deadlineAt: far });
    expect(r).toEqual({ ok: true, text: `Los menos prometedores: - @ana: pregun\n\n${LENGTH_MESSAGE}`, toolsUsed: [], cut: "length" });
  });
  it("una respuesta completa no lleva aviso", async () => {
    const r = await runToolLoop({ messages: [{ role: "user", content: "x" }], send: script([text("Listo.")]).send, runTool: okTool, maxSteps: 6, deadlineAt: far });
    expect(r).toMatchObject({ text: "Listo.", cut: "none" });
  });
  it("si se corta por pasos después de un texto a medias, agrega el aviso a ese texto", async () => {
    const conPreambulo: Turn = { ok: true, content: [{ type: "text", text: "Voy a buscar los leads." }, { type: "tool_use", id: "t1", name: "buscar_leads", input: {} }], stopReason: "tool_use" };
    const r = await runToolLoop({ messages: [{ role: "user", content: "x" }], send: script([conPreambulo]).send, runTool: okTool, maxSteps: 2, deadlineAt: far });
    expect(r).toMatchObject({ ok: true, cut: "steps", text: `Voy a buscar los leads.\n\n${CUT_MESSAGE}` });
  });
  it("no modifica la lista de mensajes que recibe", async () => {
    const msgs: Msg[] = [{ role: "user", content: "x" }];
    await runToolLoop({ messages: msgs, send: script([use("a"), text("ok")]).send, runTool: okTool, maxSteps: 6, deadlineAt: far });
    expect(msgs).toHaveLength(1);
  });
});
