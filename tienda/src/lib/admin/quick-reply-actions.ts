"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { checked, fail, num, ok, text, type ActionState } from "./form";

function refresh() {
  revalidatePath("/admin/respuestas");
  revalidatePath("/panel", "layout");
}

/** Crea o edita una respuesta rápida. */
export async function saveQuickReply(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = text(fd, "id");
  const title = text(fd, "title").slice(0, 60);
  const body = text(fd, "body").slice(0, 1000);
  const rawOrder = num(fd, "sortOrder");
  const sortOrder = rawOrder != null && Number.isFinite(rawOrder) ? Math.round(rawOrder) : 0;
  const active = id ? checked(fd, "active") : true;
  if (!title) return fail("Poné un título corto (ej. Precios)");
  if (!body) return fail("Escribí el texto de la respuesta");
  if (id) {
    const exists = await db.quickReply.findUnique({ where: { id } });
    if (!exists) return fail("La respuesta no existe");
    await db.quickReply.update({ where: { id }, data: { title, body, sortOrder, active } });
  } else {
    await db.quickReply.create({ data: { title, body, sortOrder } });
  }
  await audit(user.id, id ? "quick_reply.update" : "quick_reply.create", "QuickReply", id || undefined, { title });
  refresh();
  return ok(id ? "Respuesta guardada" : "Respuesta creada");
}

export async function deleteQuickReply(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = text(fd, "id");
  const r = await db.quickReply.findUnique({ where: { id } });
  if (!r) return fail("La respuesta no existe");
  await db.quickReply.delete({ where: { id } });
  await audit(user.id, "quick_reply.delete", "QuickReply", id, { title: r.title });
  refresh();
  return ok("Respuesta eliminada");
}
