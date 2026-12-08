import { Alert, PageHeader } from "@/components/ui";
import { AssistantChat } from "@/components/panel/assistant-chat";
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

  const messages = (await db.assistantMessage.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 40, select: { id: true, role: true, text: true } })).reverse();

  return (
    <>
      <PageHeader title="Asistente" description="Preguntale sobre tus leads, mensajes, comentarios, pedidos y clientes, o cómo hacer algo en el panel. Solo vos ves esta conversación." />
      <AssistantChat
        messages={messages.map((m) => ({ id: m.id, role: m.role === "assistant" ? "assistant" : "user", text: m.text }))}
        name={firstName(user.name)}
        maxChars={settings.assistant.maxQuestionChars}
      />
    </>
  );
}
