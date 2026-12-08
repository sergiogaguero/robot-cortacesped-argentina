/**
 * Ciclo de uso de herramientas (sin acceso a la base ni a la red: se puede probar solo).
 * La IA pide herramientas, se ejecutan, se le devuelven los resultados y así hasta que responde con texto.
 * Tiene dos frenos: un máximo de pasos y una hora límite, para no pasarse del tiempo de la función ni del gasto.
 */
import type { AiFailure } from "./failure";

export type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };

export type Msg = { role: "user" | "assistant"; content: string | Block[] };

export type Turn = { ok: true; content: Block[]; stopReason: string } | { ok: false; reason: AiFailure };

export const CUT_MESSAGE = "No llegué a terminar la consulta. Probá con una pregunta más puntual.";

/** Aviso cuando la IA llegó al largo máximo de respuesta y el texto quedó por la mitad. */
export const LENGTH_MESSAGE = "(La respuesta se cortó por ser muy larga. Pedime que siga o hacé una pregunta más puntual.)";

export type LoopResult =
  | { ok: true; text: string; toolsUsed: string[]; /** Por qué se cortó antes de terminar, si pasó */ cut: "none" | "steps" | "time" | "error" | "length" }
  | { ok: false; reason: AiFailure };

export async function runToolLoop(o: {
  messages: Msg[];
  /** Una llamada a la IA con la conversación hasta acá */
  send: (m: Msg[]) => Promise<Turn>;
  runTool: (name: string, input: unknown) => Promise<{ content: string; isError?: boolean }>;
  /** Máximo de llamadas a la IA */
  maxSteps: number;
  /** Momento (ms) a partir del cual no se hacen más llamadas */
  deadlineAt: number;
  now?: () => number;
}): Promise<LoopResult> {
  const now = o.now ?? Date.now;
  const msgs = [...o.messages];
  const toolsUsed: string[] = [];
  let lastText = "";
  // Si se corta con un texto a medias (por ejemplo "Voy a buscar…"), el aviso va pegado a ese texto.
  const stop = (cut: "steps" | "time" | "error"): LoopResult => ({ ok: true, text: lastText ? `${lastText}\n\n${CUT_MESSAGE}` : CUT_MESSAGE, toolsUsed, cut });

  for (let step = 0; ; step++) {
    if (step >= o.maxSteps) return stop("steps");
    if (now() >= o.deadlineAt) return stop("time");

    const turn = await o.send(msgs);
    if (!turn.ok) return step === 0 ? { ok: false, reason: turn.reason } : stop("error");

    lastText = turn.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    const uses = turn.content.filter((b): b is Extract<Block, { type: "tool_use" }> => b.type === "tool_use");
    if (!uses.length) {
      // La IA llegó al tope de largo: el texto está incompleto y hay que decirlo.
      if (turn.stopReason === "max_tokens") return { ok: true, text: lastText ? `${lastText}\n\n${LENGTH_MESSAGE}` : LENGTH_MESSAGE, toolsUsed, cut: "length" };
      return { ok: true, text: lastText || CUT_MESSAGE, toolsUsed, cut: "none" };
    }

    const results: Block[] = [];
    for (const u of uses) {
      toolsUsed.push(u.name);
      let r: { content: string; isError?: boolean };
      try {
        r = await o.runTool(u.name, u.input);
      } catch {
        r = { content: "Error al consultar.", isError: true };
      }
      results.push({ type: "tool_result", tool_use_id: u.id, content: r.content, ...(r.isError ? { is_error: true } : {}) });
    }
    msgs.push({ role: "assistant", content: turn.content }, { role: "user", content: results });
  }
}
