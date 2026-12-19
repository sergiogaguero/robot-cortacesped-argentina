import { getCurrentUser } from "@/lib/auth";
import { canSeeCash, CASH_TYPE_LABEL } from "@/lib/cash/core";
import { csvResponse } from "@/lib/csv";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Planilla con todos los movimientos de la caja (solo socios). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || !canSeeCash(user)) return Response.json({ error: "No autorizado" }, { status: 401 });
  const rows = await db.cashEntry.findMany({
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    select: { date: true, type: true, concept: true, category: true, amount: true, currency: true, rate: true, usd: true, note: true, partner: { select: { name: true } }, createdBy: { select: { name: true } } },
  });
  return csvResponse(
    "caja",
    ["Fecha", "Tipo", "Concepto", "Categoría", "Monto", "Moneda", "Cotización", "Equivalente USD", "Quién", "Nota", "Cargado por"],
    rows.map((r) => [
      r.date.toISOString().slice(0, 10),
      CASH_TYPE_LABEL[r.type],
      r.concept,
      r.category ?? "",
      Number(r.amount),
      r.currency,
      r.rate == null ? "" : Number(r.rate),
      Number(r.usd),
      r.partner?.name ?? "Caja del negocio",
      r.note ?? "",
      r.createdBy.name,
    ]),
  );
}
