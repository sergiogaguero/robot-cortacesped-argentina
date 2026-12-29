import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { endpointValido } from "@/lib/push-core";
import { probarDispositivo, pushConfigurado } from "@/lib/push";

/** Alta, prueba y baja de los dispositivos que reciben avisos push. Solo para el equipo. */

const endpoint = z.string().max(1000).refine(endpointValido, "Dirección no permitida");
const clave = z.string().min(1).max(200).regex(/^[A-Za-z0-9_=-]+$/);

const postSchema = z.discriminatedUnion("accion", [
  z.object({ accion: z.literal("alta"), endpoint, p256dh: clave, auth: clave, label: z.string().trim().min(1).max(80) }),
  z.object({ accion: z.literal("probar"), endpoint }),
]);

async function staff() {
  const user = await getCurrentUser();
  return user && user.role !== "CUSTOMER" && !user.mustChangePassword ? user : null;
}

const error = (mensaje: string, status: number) => Response.json({ error: mensaje }, { status });

export async function POST(req: Request) {
  const user = await staff();
  if (!user) return error("Volvé a ingresar al panel", 401);
  if (!pushConfigurado()) return error("Faltan las claves de avisos en el servidor", 503);
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error("Este navegador mandó datos que no se reconocen", 400);
  const d = parsed.data;
  if (d.accion === "probar") {
    const r = await probarDispositivo(user.id, d.endpoint);
    return r.enviados ? Response.json({ ok: true }) : error("No se pudo mandar el aviso. Quitá este dispositivo y volvé a activarlo", 502);
  }
  // Si en este mismo navegador había ingresado otra persona, el dispositivo pasa a quien lo activa ahora.
  const data = { userId: user.id, p256dh: d.p256dh, auth: d.auth, label: d.label };
  await db.pushDevice.upsert({ where: { endpoint: d.endpoint }, create: { endpoint: d.endpoint, ...data }, update: data });
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await staff();
  if (!user) return error("Volvé a ingresar al panel", 401);
  const parsed = z.object({ id: z.string().min(1).max(60) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error("Falta el dispositivo", 400);
  const r = await db.pushDevice.deleteMany({ where: { id: parsed.data.id, ...(user.role === "ADMIN" ? {} : { userId: user.id }) } });
  return r.count ? Response.json({ ok: true }) : error("Ese dispositivo ya no está", 404);
}
