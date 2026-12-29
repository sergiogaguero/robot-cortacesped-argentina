import "server-only";
import type { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { capReached } from "./cost";
import { anthropicHeaders } from "./headers";
import type { AiFailure } from "./failure";
import { extractJson } from "./json";
import { assistantSystem } from "./system-core";
import type { Block, Msg, Turn } from "./tool-loop-core";
import { monthSpentUsd, recordUsage, type AiFeature } from "./usage";

/**
 * Única puerta de entrada a la API de Anthropic. Chequea que la IA esté activada, que haya clave y que no
 * se haya alcanzado el tope mensual; llama a la API; valida que la respuesta sea el JSON pedido y registra
 * el uso. Nunca lanza: quien llama decide qué hacer si no hay resultado (el panel sigue como siempre).
 */

export { AI_FAILURE_MESSAGE, type AiFailure } from "./failure";
export type AiResult<T> = { ok: true; data: T } | { ok: false; reason: AiFailure };

type ApiResponse = {
  content?: { type: string; text?: string; id?: string; name?: string; input?: unknown }[];
  stop_reason?: string;
  usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
};

async function logError(feature: AiFeature, detail: string) {
  console.error("ai_error", feature, detail);
  // Sin la clave ni el texto del cliente: solo qué función falló y por qué.
  await db.auditLog.create({ data: { action: "ai_error", entity: "ai", entityId: feature, data: { detail: detail.slice(0, 300) } } }).catch(() => {});
}

export async function callAi<T>(opts: {
  feature: AiFeature;
  /** Instrucciones de la tarea */
  system: string;
  /** Conocimiento de la tienda: va en un bloque aparte con caché, porque se repite en cada llamada */
  knowledge?: string;
  /** Contenido a procesar (la conversación, los datos del día…) */
  user: string;
  maxTokens: number;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  /** Cuánto piensa antes de contestar. Sin esto, lo que use el modelo por defecto. */
  effort?: "low" | "medium" | "high";
  timeoutMs?: number;
}): Promise<AiResult<T>> {
  const settings = await getSettings();
  const ai = settings.ai;
  if (!ai.enabled) return { ok: false, reason: "disabled" };
  if (!env.anthropicKey) return { ok: false, reason: "no_key" };
  if (capReached(await monthSpentUsd().catch(() => 0), ai.monthlyCapUsd)) return { ok: false, reason: "cap_reached" };

  let json: ApiResponse;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
      headers: anthropicHeaders({ key: env.anthropicKey, version: env.anthropicVersion, workspaceId: env.anthropicWorkspaceId }),
      body: JSON.stringify({
        model: ai.model,
        max_tokens: opts.maxTokens,
        ...(opts.effort ? { output_config: { effort: opts.effort } } : {}),
        system: [
          { type: "text", text: opts.system },
          ...(opts.knowledge ? [{ type: "text", text: opts.knowledge, cache_control: { type: "ephemeral" } }] : []),
        ],
        messages: [{ role: "user", content: opts.user }],
      }),
    });
    if (!res.ok) {
      await logError(opts.feature, `HTTP ${res.status}: ${(await res.text().catch(() => "")).slice(0, 280)}`);
      return { ok: false, reason: "api_error" };
    }
    json = (await res.json()) as ApiResponse;
  } catch (e) {
    await logError(opts.feature, String(e));
    return { ok: false, reason: "api_error" };
  }

  // Si la API respondió, hubo consumo: se registra aunque después la salida no sirva.
  await recordUsage(opts.feature, ai.model, {
    input: json.usage?.input_tokens ?? 0,
    output: json.usage?.output_tokens ?? 0,
    cacheRead: json.usage?.cache_read_input_tokens ?? 0,
    cacheWrite: json.usage?.cache_creation_input_tokens ?? 0,
  });

  const text = (json.content ?? []).map((b) => (b.type === "text" ? (b.text ?? "") : "")).join("");
  const parsed = opts.schema.safeParse(extractJson(text));
  if (!parsed.success) {
    await logError(opts.feature, `salida inválida: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.code}`).join(", ")}`);
    return { ok: false, reason: "invalid_output" };
  }
  return { ok: true, data: parsed.data };
}

/**
 * Una vuelta de conversación con herramientas (la usa el asistente del vendedor). Mismas compuertas que
 * callAi: IA activada, clave presente y tope mensual sin alcanzar. Registra el uso de cada llamada.
 */
export async function sendMessages(opts: {
  feature: AiFeature;
  system: string;
  /** Conocimiento de la tienda: va antes de las instrucciones y con caché, para que la regla de alcance quede última */
  knowledge?: string;
  messages: Msg[];
  tools: { name: string; description: string; input_schema: Record<string, unknown> }[];
  maxTokens: number;
  timeoutMs: number;
}): Promise<Turn> {
  const settings = await getSettings();
  const ai = settings.ai;
  if (!ai.enabled) return { ok: false, reason: "disabled" };
  if (!env.anthropicKey) return { ok: false, reason: "no_key" };
  if (capReached(await monthSpentUsd().catch(() => 0), ai.monthlyCapUsd)) return { ok: false, reason: "cap_reached" };

  let json: ApiResponse;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(opts.timeoutMs),
      headers: anthropicHeaders({ key: env.anthropicKey, version: env.anthropicVersion, workspaceId: env.anthropicWorkspaceId }),
      body: JSON.stringify({
        model: ai.model,
        max_tokens: opts.maxTokens,
        system: assistantSystem(opts.system, opts.knowledge ?? ""),
        tools: opts.tools,
        messages: opts.messages,
      }),
    });
    if (!res.ok) {
      await logError(opts.feature, `HTTP ${res.status}: ${(await res.text().catch(() => "")).slice(0, 280)}`);
      return { ok: false, reason: "api_error" };
    }
    json = (await res.json()) as ApiResponse;
  } catch (e) {
    await logError(opts.feature, String(e));
    return { ok: false, reason: "api_error" };
  }

  await recordUsage(opts.feature, ai.model, {
    input: json.usage?.input_tokens ?? 0,
    output: json.usage?.output_tokens ?? 0,
    cacheRead: json.usage?.cache_read_input_tokens ?? 0,
    cacheWrite: json.usage?.cache_creation_input_tokens ?? 0,
  });

  // Solo se conservan los bloques que el ciclo entiende: texto y pedidos de herramienta.
  const content: Block[] = [];
  for (const b of json.content ?? []) {
    if (b.type === "text" && b.text) content.push({ type: "text", text: b.text });
    else if (b.type === "tool_use" && b.id && b.name) content.push({ type: "tool_use", id: b.id, name: b.name, input: b.input ?? {} });
  }
  return { ok: true, content, stopReason: json.stop_reason ?? "" };
}
