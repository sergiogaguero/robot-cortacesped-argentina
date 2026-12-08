import "server-only";
import type { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { capReached } from "./cost";
import { anthropicHeaders } from "./headers";
import { extractJson } from "./json";
import { monthSpentUsd, recordUsage, type AiFeature } from "./usage";

/**
 * Única puerta de entrada a la API de Anthropic. Chequea que la IA esté activada, que haya clave y que no
 * se haya alcanzado el tope mensual; llama a la API; valida que la respuesta sea el JSON pedido y registra
 * el uso. Nunca lanza: quien llama decide qué hacer si no hay resultado (el panel sigue como siempre).
 */

export type AiFailure = "disabled" | "no_key" | "cap_reached" | "api_error" | "invalid_output";
export type AiResult<T> = { ok: true; data: T } | { ok: false; reason: AiFailure };

export const AI_FAILURE_MESSAGE: Record<AiFailure, string> = {
  disabled: "La IA está apagada (Admin → Configuración → IA).",
  no_key: "Falta la clave ANTHROPIC_API_KEY en Vercel.",
  cap_reached: "Se alcanzó el tope mensual de IA. Subilo en Admin → Configuración → IA o esperá al mes que viene.",
  api_error: "La IA no respondió. Probá de nuevo en un momento.",
  invalid_output: "La IA respondió algo que no se pudo usar. Probá de nuevo.",
};

type ApiResponse = {
  content?: { type: string; text?: string }[];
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
  schema: z.ZodType<T>;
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
      signal: AbortSignal.timeout(20000),
      headers: anthropicHeaders({ key: env.anthropicKey, version: env.anthropicVersion, workspaceId: env.anthropicWorkspaceId }),
      body: JSON.stringify({
        model: ai.model,
        max_tokens: opts.maxTokens,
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
