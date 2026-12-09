import "server-only";
import { audit } from "@/lib/audit";
import { sendMessages } from "@/lib/ai/client";
import { failureText } from "@/lib/ai/failure";
import { loadKnowledge } from "@/lib/ai/knowledge";
import { runToolLoop, type Msg } from "@/lib/ai/tool-loop-core";
import { db } from "@/lib/db";
import { todayYmdAR } from "@/lib/panel/common";
import { getSettings } from "@/lib/settings";
import { checkQuestion, hourBucket, mergeTurns, overHourlyLimit, proposalNote, trimHistory } from "./format-core";
import { buildSystemPrompt } from "./prompt-core";
import { runTool, type ToolUser } from "./tools";
import { apiTools, toolsFor } from "./tools-core";

/** Tiempo total por pregunta. La función de Vercel corta a los 60 s: se deja margen para guardar la respuesta. */
const LOOP_BUDGET_MS = 40_000;
const HARD_LIMIT_MS = 50_000;

/**
 * Suma una pregunta al cupo de esta hora y devuelve cuántas lleva. El incremento es atómico, así varias
 * preguntas a la vez (dos pestañas) no pasan todas por debajo del límite.
 */
async function takeQuota(userId: string, now: Date): Promise<number> {
  const hour = hourBucket(now);
  const where = { userId_hour: { userId, hour } };
  let count: number;
  try {
    count = (await db.assistantQuota.upsert({ where, create: { userId, hour, count: 1 }, update: { count: { increment: 1 } }, select: { count: true } })).count;
  } catch {
    // Dos altas a la vez: la que pierde la carrera suma sobre la fila que ya existe.
    count = (await db.assistantQuota.update({ where, data: { count: { increment: 1 } }, select: { count: true } })).count;
  }
  if (count === 1) await db.assistantQuota.deleteMany({ where: { userId, hour: { lt: new Date(hour.getTime() - 48 * 60 * 60 * 1000) } } }).catch(() => {});
  return count;
}

export type AskResult = { ok: true; text: string; toolsUsed: string[] } | { ok: false; error: string };

/**
 * Una pregunta del vendedor al asistente. Todo corre con el usuario que pregunta: sus permisos deciden qué
 * herramientas existen para él y qué devuelve cada una. La conversación se guarda por usuario.
 */
export async function askAssistant(user: ToolUser, rawQuestion: string): Promise<AskResult> {
  const settings = await getSettings();
  const cfg = settings.assistant;
  if (!settings.ai.enabled || !cfg.enabled) return { ok: false, error: "El asistente está apagado." };

  const checked = checkQuestion(rawQuestion, cfg.maxQuestionChars);
  if (!checked.ok) return checked;

  // El cupo se descuenta antes de llamar a la IA y vive aparte de la conversación: borrarla no lo reinicia.
  const used = await takeQuota(user.id, new Date());
  if (overHourlyLimit(used - 1, cfg.maxQuestionsPerHour)) return { ok: false, error: "Llegaste al máximo de preguntas por hora. Probá más tarde." };

  // Historial: solo los textos de preguntas y respuestas anteriores (no los datos que devolvieron las herramientas).
  const previous = cfg.historyTurns
    ? (await db.assistantMessage.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: cfg.historyTurns * 2, select: { role: true, text: true } })).reverse()
    : [];
  const history = trimHistory(
    previous.map((m) => ({ role: m.role === "assistant" ? ("assistant" as const) : ("user" as const), text: m.text })),
    cfg.historyTurns,
  );
  await db.assistantMessage.create({ data: { userId: user.id, role: "user", text: checked.question } });

  const allowActions = cfg.allowActions;
  const system = buildSystemPrompt({
    storeName: settings.store.name,
    userName: user.name,
    role: user.role,
    todayYmd: todayYmdAR(),
    tone: settings.ai.tone,
    instructions: settings.ai.instructions,
    allowActions,
  });
  // Sin las instrucciones del dueño ni el tono: ya van en `system`, antes de la regla de alcance.
  const knowledge = await loadKnowledge({ owner: false }).catch(() => "");
  const tools = apiTools(toolsFor(user.role, { allowActions }));
  const messages: Msg[] = mergeTurns([...history, { role: "user", text: checked.question }]);
  const startedAt = Date.now();

  const res = await runToolLoop({
    messages,
    send: (m) =>
      sendMessages({
        feature: "assistant",
        system,
        knowledge: knowledge || undefined,
        messages: m,
        tools,
        maxTokens: cfg.maxAnswerTokens,
        timeoutMs: Math.max(3000, Math.min(20_000, startedAt + HARD_LIMIT_MS - Date.now())),
      }),
    runTool: (name, input) => runTool(name, input, user, { allowActions, maxResults: cfg.maxResults, currency: settings.currency.base }),
    maxSteps: cfg.maxSteps,
    deadlineAt: startedAt + LOOP_BUDGET_MS,
  });

  const text = res.ok ? (allowActions ? proposalNote(res.text, res.toolsUsed) : res.text) : failureText(user.role, res.reason);
  const toolsUsed = res.ok ? res.toolsUsed : [];
  await db.assistantMessage.create({ data: { userId: user.id, role: "assistant", text } });
  // En auditoría queda que se usó y qué consultó, no el texto de la pregunta.
  await audit(user.id, "assistant.ask", "Assistant", undefined, { tools: toolsUsed, cut: res.ok ? res.cut : res.reason });
  return { ok: true, text, toolsUsed };
}
