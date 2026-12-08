import { getCurrentUser } from "@/lib/auth";
import { csvResponse } from "@/lib/csv";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Exporta todos los clientes (solo administradores): los datos son de la tienda y se pueden llevar. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return Response.json({ error: "No autorizado" }, { status: 401 });
  const customers = await db.customer.findMany({
    orderBy: { createdAt: "desc" },
    take: 50000,
    include: { _count: { select: { orders: true, leads: true } } },
  });
  return csvResponse(
    "clientes",
    ["Nombre", "Email", "Teléfono", "Documento", "Condición IVA", "Provincia", "Ciudad", "Dirección", "CP", "Etiquetas", "Origen", "Notas", "Pedidos", "Leads", "Alta"],
    customers.map((c) => [
      c.name,
      c.email,
      c.phone,
      [c.docType, c.docNumber].filter(Boolean).join(" "),
      c.taxCondition,
      c.province,
      c.city,
      c.address,
      c.zip,
      c.tags.join(", "),
      c.source,
      c.notes,
      c._count.orders,
      c._count.leads,
      formatDate(c.createdAt, true),
    ]),
  );
}
