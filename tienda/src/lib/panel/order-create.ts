"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { orderCode } from "@/lib/format";
import { CheckoutError, createOrder } from "@/lib/orders";
import { formObject, type ActionState } from "./common";

const MAX_LINES = 5;
const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

const schema = z.object({
  leadId: opt(40),
  name: z.string().trim().min(2, "Ingresá el nombre del comprador").max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .optional()
    .transform((v) => v || "")
    .refine((v) => !v || z.string().email().safeParse(v).success, "Email inválido"),
  phone: z.string().trim().min(6, "Ingresá un teléfono").max(40),
  docType: z.enum(["DNI", "CUIT", "CUIL"]).optional().or(z.literal("").transform(() => undefined)),
  docNumber: opt(20),
  taxCondition: opt(60),
  shippingMethod: z.enum(["PICKUP", "DELIVERY"]),
  province: opt(80),
  city: opt(80),
  address: opt(200),
  zip: opt(12),
  paymentMethod: z.enum(["TRANSFER", "CASH", "CARD", "OTHER"], { errorMap: () => ({ message: "Elegí el medio de pago" }) }),
  couponCode: z
    .string()
    .trim()
    .toUpperCase()
    .max(40)
    .optional()
    .transform((v) => v || null),
  extraDiscount: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? Number(v.replace(",", ".")) : 0))
    .refine((v) => Number.isFinite(v) && v >= 0, "El descuento tiene que ser un número"),
  notes: opt(1000),
});

/** Panel → Nuevo pedido (desde un lead o desde cero). Usa los precios del catálogo, igual que la tienda. */
export async function createPanelOrder(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const obj = formObject(fd);
  const parsed = schema.safeParse(obj);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisá los datos" };
  const d = parsed.data;

  const items: { productId: string; variantId: string | null; quantity: number }[] = [];
  for (let i = 0; i < MAX_LINES; i++) {
    const ref = obj[`item${i}`];
    if (!ref) continue;
    const qty = Number.parseInt(obj[`qty${i}`] || "1", 10);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) return { error: "La cantidad tiene que ser entre 1 y 20" };
    const [productId, variantId] = ref.split(":");
    if (!productId) continue;
    items.push({ productId, variantId: variantId || null, quantity: qty });
  }
  if (!items.length) return { error: "Elegí al menos un producto" };

  const lead = d.leadId ? await db.lead.findUnique({ where: { id: d.leadId }, select: { id: true, customerId: true, status: true } }) : null;

  let result: Awaited<ReturnType<typeof createOrder>>;
  try {
    result = await createOrder(
      {
        items,
        name: d.name,
        email: d.email,
        phone: d.phone,
        docType: d.docType ?? null,
        docNumber: d.docNumber,
        taxCondition: d.taxCondition,
        shippingMethod: d.shippingMethod,
        province: d.province,
        city: d.city,
        address: d.address,
        zip: d.zip,
        paymentMethod: d.paymentMethod,
        couponCode: d.couponCode,
        notes: d.notes,
        acceptTerms: true,
      },
      { panel: { sellerId: user.id, sellerName: user.name, customerId: lead?.customerId ?? null, extraDiscount: d.extraDiscount } },
    );
  } catch (e) {
    if (e instanceof CheckoutError) return { error: e.message };
    throw e;
  }

  if (lead) {
    const promote = lead.status === "NEW" || lead.status === "CONTACTED";
    await db.$transaction([
      db.lead.update({ where: { id: lead.id }, data: { customerId: result.customerId, ...(promote ? { status: "QUALIFIED", contactedAt: new Date() } : {}) } }),
      db.activity.create({
        data: { type: "SYSTEM", leadId: lead.id, userId: user.id, message: `Pedido ${orderCode(result.number)} creado desde este lead${promote ? " · pasa a Calificado" : ""}` },
      }),
    ]);
    revalidatePath(`/panel/leads/${lead.id}`);
  }
  await audit(user.id, "order.create_panel", "Order", result.id, { number: result.number, leadId: lead?.id ?? null });
  revalidatePath("/panel/pedidos");
  revalidatePath("/panel");
  redirect(`/panel/pedidos/${result.id}`);
}
