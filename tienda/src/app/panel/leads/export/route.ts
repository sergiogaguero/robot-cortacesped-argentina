import { getCurrentUser } from "@/lib/auth";
import { csvResponse } from "@/lib/csv";
import { db } from "@/lib/db";
import { formatDate, LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Exporta todos los leads (solo administradores). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return Response.json({ error: "No autorizado" }, { status: 401 });
  const leads = await db.lead.findMany({
    orderBy: { createdAt: "desc" },
    take: 50000,
    include: { assignedTo: { select: { name: true } }, customer: { select: { name: true } } },
  });
  return csvResponse(
    "leads",
    ["Fecha", "Estado", "Origen", "Nombre", "Email", "Teléfono", "Interés", "Mensaje", "Campaña", "Anuncio", "Formulario", "Asignado", "Cliente", "Contactado", "Próximo contacto", "Nota del próximo contacto"],
    leads.map((l) => [
      formatDate(l.createdAt, true),
      LEAD_STATUS_LABEL[l.status] ?? l.status,
      LEAD_SOURCE_LABEL[l.source] ?? l.source,
      l.name,
      l.email,
      l.phone,
      l.productInterest,
      l.message,
      l.campaign,
      l.adName,
      l.formName,
      l.assignedTo?.name,
      l.customer?.name,
      l.contactedAt ? formatDate(l.contactedAt, true) : "",
      l.nextFollowUpAt ? formatDate(l.nextFollowUpAt) : "",
      l.nextFollowUpNote,
    ]),
  );
}
