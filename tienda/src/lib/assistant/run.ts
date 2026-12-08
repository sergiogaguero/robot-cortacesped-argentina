import "server-only";
import { arDay } from "@/lib/admin/period";
import { audit } from "@/lib/audit";
import { sendMessages } from "@/lib/ai/client";
import { AI_FAILURE_MESSAGE } from "@/lib/ai/failure";
import { loadKnowledge } from "@/lib/ai/knowledge";
import { runToolLoop, type Msg } from "@/lib/ai/tool-loop-core";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { checkQuestion, mergeTurns, overHourlyLimit, trimHistory } from "./format-core";
import { buildSystemPrompt } from "./prompt-core";
import { runTool, type ToolUser } from "./tools";
import { apiTools, toolsFor } from "./tools-core";

/** Las acciones con confirmación llegan en la segunda entrega: hasta entonces el asistente solo consulta. */
const ACTIONS_READY = false;

/** Tiempo total por pregunta. La función de Vercel corta a los 60 s: se deja margen para guardar la respuesta. */
const LOOP_BUDGET_MS = 40_000;
const HARD_LIMIT_MS = 50_000;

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

  const lastHour = await db.assistantMessage.count({ where: { userId: user.id, role: "user", createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } });
  if (overHourlyLimit(lastHour, cfg.maxQuestionsPerHour)) return { ok: false, error: "Llegaste al máximo de preguntas por hora. Probá más tarde." };

  // Historial: solo los textos de preguntas y respuestas anteriores (no los datos que devolvieron las herramientas).
  const previous = cfg.historyTurns
    ? (await db.assistantMessage.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: cfg.historyTurns * 2, select: { role: true, text: true } })).reverse()
    : [];
  const history = trimHistory(
    previous.map((m) => ({ role: m.role === "assistant" ? ("assistant" as const) : ("user" as const), text: m.text })),
    cfg.historyTurns,
  );
  await db.assistantMessage.create({ data: { userId: user.id, role: "user", text: checked.question } });

  const allowActions = ACTIONS_READY && cfg.allowActions;
  const system = buildSystemPrompt({
    storeName: settings.store.name,
    userName: user.name,
    role: user.role,
    todayYmd: arDay(new Date()),
    tone: settings.ai.tone,
    instructions: settings.ai.instructions,
    allowActions,
  });
  const knowledge = await loadKnowledge().catch(() => "");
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
        maxTokens: 1200,
        timeoutMs: Math.max(3000, Math.min(20_000, startedAt + HARD_LIMIT_MS - Date.now())),
      }),
    runTool: (name, input) => runTool(name, input, user, { allowActions, maxResults: cfg.maxResults }),
    maxSteps: cfg.maxSteps,
    deadlineAt: startedAt + LOOP_BUDGET_MS,
  });

  const text = res.ok ? res.text : AI_FAILURE_MESSAGE[res.reason];
  const toolsUsed = res.ok ? res.toolsUsed : [];
  await db.assistantMessage.create({ data: { userId: user.id, role: "assistant", text } });
  // En auditoría queda que se usó y qué consultó, no el texto de la pregunta.
  await audit(user.id, "assistant.ask", "Assistant", undefined, { tools: toolsUsed, cut: res.ok ? res.cut : res.reason });
  return { ok: true, text, toolsUsed };
}
