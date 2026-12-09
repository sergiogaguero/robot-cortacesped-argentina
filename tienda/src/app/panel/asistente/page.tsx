import { Alert, PageHeader } from "@/components/ui";
import { AssistantChat } from "@/components/panel/assistant-chat";
import { FullHeight } from "@/components/panel/full-height";
import { loadThread } from "@/lib/assistant/thread";
import { requireStaff } from "@/lib/auth";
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

  const items = await loadThread(user.id);

  return (
    <>
      <div className="mb-3">
        <h1 className="text-2xl font-bold text-fg">Asistente</h1>
        <p className="mt-1 hidden text-sm text-muted sm:block">Preguntale sobre tus leads, mensajes, comentarios, pedidos y clientes, o cómo hacer algo en el panel. Solo vos ves esta conversación.</p>
      </div>
      {/* El chat ocupa el resto de la pantalla: la página no se desplaza, solo los mensajes. */}
      <FullHeight>
        <AssistantChat items={items} name={firstName(user.name)} maxChars={settings.assistant.maxQuestionChars} variant="fill" />
      </FullHeight>
    </>
  );
}
