import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, ORDER_STATUS_LABEL, orderCode, PAYMENT_METHOD_LABEL, SHIPPING_METHOD_LABEL } from "@/lib/format";
import { orderWhere, parseOrderFilters, withStatus } from "@/lib/panel/queries";

export const dynamic = "force-dynamic";

/** Celda CSV (con protección contra inyección de fórmulas en Excel). */
function cell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Exporta los pedidos con los filtros actuales (separador ";" para Excel en castellano). */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "ADMIN" && user.role !== "SELLER")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const f = parseOrderFilters(Object.fromEntries(req.nextUrl.searchParams));
  const where = withStatus(await orderWhere(f, user.id), f.status);
  const orders = await db.order.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 10000,
    include: { items: true, assignedTo: { select: { name: true } } },
  });

  const header = [
    "Código", "Fecha", "Estado", "Cliente", "Email", "Teléfono", "Documento", "Condición IVA", "Factura",
    "Entrega", "Provincia", "Ciudad", "Dirección", "CP", "Pago preferido", "Moneda", "Subtotal", "Descuento",
    "Envío", "Total", "Total ARS", "Cupón", "Productos", "Asignado", "Contactado", "Pagado", "Cancelado",
    "UTM source", "UTM medium", "UTM campaign", "Comentarios",
  ];
  const lines = orders.map((o) =>
    [
      orderCode(o.number),
      formatDate(o.createdAt, true),
      ORDER_STATUS_LABEL[o.status],
      o.name,
      o.email,
      o.phone,
      [o.docType, o.docNumber].filter(Boolean).join(" "),
      o.taxCondition,
      o.invoiceType,
      SHIPPING_METHOD_LABEL[o.shippingMethod] ?? o.shippingMethod,
      o.province,
      o.city,
      o.address,
      o.zip,
      PAYMENT_METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod,
      o.currency,
      Number(o.subtotal).toFixed(2).replace(".", ","),
      Number(o.discount).toFixed(2).replace(".", ","),
      Number(o.shippingCost).toFixed(2).replace(".", ","),
      Number(o.total).toFixed(2).replace(".", ","),
      o.totalARS != null ? Number(o.totalARS).toFixed(0) : "",
      o.couponCode,
      o.items.map((i) => `${i.quantity}x ${i.name}${i.variantName ? ` (${i.variantName})` : ""}`).join(" | "),
      o.assignedTo?.name,
      o.contactedAt ? formatDate(o.contactedAt, true) : "",
      o.paidAt ? formatDate(o.paidAt, true) : "",
      o.cancelledAt ? formatDate(o.cancelledAt, true) : "",
      o.utmSource,
      o.utmMedium,
      o.utmCampaign,
      o.notes,
    ]
      .map(cell)
      .join(";"),
  );
  const csv = "﻿" + [header.join(";"), ...lines].join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pedidos-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
