"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { syncSocialMetrics } from "@/lib/social-metrics";
import { fail, ok, type ActionState } from "./form";

/** Admin → Métricas de redes → Actualizar ahora. */
export async function syncSocialNow(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const r = await syncSocialMetrics();
  await audit(user.id, "social.sync", "social", undefined, { days: r.days, igPosts: r.igPosts, fbPosts: r.fbPosts, errors: r.errors.slice(0, 10) });
  revalidatePath("/admin/redes");
  if (!r.ok) return fail(r.errors[0] ?? "No se pudo sincronizar");
  const warn = r.errors.length ? ` Algunas métricas no estuvieron disponibles (${r.errors.length}); el detalle queda en Auditoría.` : "";
  return ok(`Actualizado: ${r.days} días, ${r.igPosts} publicaciones de Instagram y ${r.fbPosts} de Facebook.${warn}`);
}
