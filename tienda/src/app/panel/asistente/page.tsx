import { Alert, PageHeader } from "@/components/ui";
import { AssistantChat, type ChatItem } from "@/components/panel/assistant-chat";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { firstName } from "@/lib/panel/common";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Asistente · Panel" };
export const dynamic = "force-dynamic";
// Una pregunta puede encadenar varias consultas a la IA.
export const maxDuration = 60;

export default async function AssistantPage() {
  const user = await requireStaff();
  const settings = await getSettings();
  const on = settings.ai.enabled && settings.assistant.enabled;

  if (!on) {
    return (
      <>
        <PageHeader title="Asistente" description="Preguntale al panel sobre tus leads, mensajes, pedidos y clientes." />
        <Alert tone="info">El asistente está apagado. Un administrador lo puede activar en Configuración → IA.</Alert>
      </>
    );
  }

  const [messages, actions] = await Promise.all([
    db.assistantMessage.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 40, select: { id: true, role: true, text: true, createdAt: true } }),
    db.assistantAction.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, summary: true, status: true, result: true, createdAt: true } }),
  ]);
  // Mensajes y propuestas en una sola línea de tiempo. Una propuesta se crea mientras se arma la respuesta,
  // así que queda justo antes del mensaje que la anuncia.
  const oldest = messages.length ? messages[messages.length - 1].createdAt.getTime() : 0;
  const items: ChatItem[] = [
    ...messages.map((m) => ({ kind: "message" as const, at: m.createdAt.getTime(), id: m.id, role: m.role === "assistant" ? ("assistant" as const) : ("user" as const), text: m.text })),
    ...actions
      .filter((a) => a.createdAt.getTime() >= oldest)
      .map((a) => ({ kind: "action" as const, at: a.createdAt.getTime(), id: a.id, summary: a.summary, status: a.status, result: a.result })),
  ].sort((x, y) => x.at - y.at);

  return (
    <>
      <PageHeader title="Asistente" description="Preguntale sobre tus leads, mensajes, comentarios, pedidos y clientes, o cómo hacer algo en el panel. Solo vos ves esta conversación." />
      <AssistantChat
        items={items}
        name={firstName(user.name)}
        maxChars={settings.assistant.maxQuestionChars}
      />
    </>
  );
}
