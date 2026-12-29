import "server-only";
import { db } from "@/lib/db";
import { monthStartAR } from "@/lib/panel/common";
import { estimateCostUsd, type Usage } from "./cost";

/** Para qué se usó la IA: sirve para ver en qué se va el gasto. */
export type AiFeature = "triage" | "draft" | "brief" | "test" | "assistant" | "filter";

/** Registra una llamada a la IA con su costo estimado. Si falla el registro, no se frena la función. */
export async function recordUsage(feature: AiFeature, model: string, u: Usage): Promise<void> {
  await db.aiUsage
    .create({
      data: {
        feature,
        model,
        inputTokens: u.input,
        outputTokens: u.output,
        cacheReadTokens: u.cacheRead,
        cacheWriteTokens: u.cacheWrite,
        costUsd: estimateCostUsd(model, u),
      },
    })
    .catch((e) => console.error("ai_usage_error", e));
}

/** Gasto estimado del mes calendario en curso (hora de Argentina). */
export async function monthSpentUsd(): Promise<number> {
  const r = await db.aiUsage.aggregate({ where: { createdAt: { gte: monthStartAR() } }, _sum: { costUsd: true } });
  return Number(r._sum.costUsd ?? 0);
}
