import { getCurrentUser } from "@/lib/auth";
import { csvResponse } from "@/lib/csv";
import { db } from "@/lib/db";
import { CONVERSATION_EXPORT_HEADERS, conversationExportRows } from "@/lib/panel/social-export";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Exporta las conversaciones de redes con sus mensajes, una fila por mensaje (solo administradores).
 * Es solo lectura: a diferencia de abrir una conversación en el panel, no la marca como leída.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return Response.json({ error: "No autorizado" }, { status: 401 });
  const conversations = await db.socialConversation.findMany({
    orderBy: { lastMessageAt: "desc" },
    take: 5000,
    select: {
      id: true,
      platform: true,
      participantName: true,
      participantUsername: true,
      lead: { select: { id: true, status: true } },
      messages: { orderBy: { createdAt: "asc" }, take: 200, select: { direction: true, text: true, createdAt: true, sentByName: true } },
    },
  });
  return csvResponse("conversaciones", CONVERSATION_EXPORT_HEADERS, conversationExportRows(conversations));
}
