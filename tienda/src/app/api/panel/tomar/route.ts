import { z } from "zod";
import { tomar } from "@/lib/attention";
import { getStaffUser } from "@/lib/auth";

/** Botón "Lo tomo yo" de los avisos del celular (lo llama public/panel-sw.js). */
export async function POST(req: Request) {
  const user = await getStaffUser();
  if (!user) return Response.json({ ok: false, mensaje: "Volvé a ingresar al panel" }, { status: 401 });
  const parsed = z.object({ id: z.string().min(1).max(40) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, mensaje: "Falta la charla" }, { status: 400 });
  const r = await tomar(parsed.data.id, user);
  return Response.json(r, { status: r.ok ? 200 : 409 });
}
