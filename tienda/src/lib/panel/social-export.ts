/**
 * Filas del export de conversaciones de redes: una por mensaje (sin acceso a la base: se puede probar solo).
 */
import { LEAD_STATUS_LABEL, SOCIAL_PLATFORM_LABEL } from "@/lib/format";

export const CONVERSATION_EXPORT_HEADERS = ["Conversación", "Red", "Persona", "Usuario", "Lead", "Estado del lead", "Fecha", "De", "Texto"];

export function conversationExportRows(
  conversations: {
    id: string;
    platform: string;
    participantName: string | null;
    participantUsername: string | null;
    lead: { id: string; status: string } | null;
    messages: { direction: string; text: string | null; createdAt: Date; sentByName: string | null }[];
  }[],
): string[][] {
  return conversations.flatMap((c) =>
    c.messages.map((m) => [
      c.id,
      SOCIAL_PLATFORM_LABEL[c.platform] ?? c.platform,
      c.participantName ?? "",
      c.participantUsername ?? "",
      c.lead?.id ?? "",
      c.lead ? (LEAD_STATUS_LABEL[c.lead.status] ?? c.lead.status) : "",
      m.createdAt.toISOString(),
      m.direction === "INBOUND" ? "cliente" : (m.sentByName ?? "tienda"),
      m.text?.trim() || "(adjunto)",
    ]),
  );
}
