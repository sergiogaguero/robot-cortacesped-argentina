import "server-only";
import { sendNotification, type RequestOptions } from "web-push"; // la versión 4 no tiene export default
import { audit } from "./audit";
import { db } from "./db";
import { env } from "./env";
import type { Aviso } from "./push-core";

/** Envío de avisos push a los celulares y computadoras del equipo (Mi perfil → Avisos en este dispositivo). */

export const pushConfigurado = () => Boolean(env.vapidPublicKey && env.vapidPrivateKey);

type Dispositivo = { id: string; endpoint: string; p256dh: string; auth: string };
type Resultado = { enviados: number; fallidos: number };

/** Nunca lanza: un aviso que falla no puede frenar el guardado del mensaje. */
async function enviar(dispositivos: Dispositivo[], a: Aviso): Promise<Resultado> {
  if (!pushConfigurado() || !dispositivos.length) return { enviados: 0, fallidos: 0 };
  const cuerpo = JSON.stringify(a);
  const opciones: RequestOptions = {
    vapidDetails: { subject: env.vapidSubject, publicKey: env.vapidPublicKey, privateKey: env.vapidPrivateKey },
    TTL: 3600,
    urgency: "high",
    timeout: 10_000,
  };
  const ok: string[] = [];
  const vencidos: string[] = [];
  const errores: { id: string; codigo: number | string }[] = [];
  await Promise.all(
    dispositivos.map(async (d) => {
      try {
        await sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, cuerpo, opciones);
        ok.push(d.id);
      } catch (e) {
        const codigo = (e as { statusCode?: number }).statusCode;
        // El navegador dio de baja la suscripción (app desinstalada, permiso quitado): ya no sirve.
        if (codigo === 404 || codigo === 410) vencidos.push(d.id);
        else errores.push({ id: d.id, codigo: codigo ?? (e as { code?: string }).code ?? (e as Error).name });
      }
    }),
  );
  try {
    if (ok.length) await db.pushDevice.updateMany({ where: { id: { in: ok } }, data: { lastOkAt: new Date() } });
    if (vencidos.length) await db.pushDevice.deleteMany({ where: { id: { in: vencidos } } });
  } catch (e) {
    console.error("push_devices", e);
  }
  // Sin el texto del aviso: puede tener datos del cliente.
  if (errores.length) await audit(null, "push_error", "push", undefined, { dispositivos: errores });
  return { enviados: ok.length, fallidos: vencidos.length + errores.length };
}

/** Avisa a todos los dispositivos de administradores y vendedores activos. */
export async function pushAlEquipo(a: Aviso, opts?: { exceptoUserId?: string }): Promise<Resultado> {
  if (!pushConfigurado()) return { enviados: 0, fallidos: 0 };
  try {
    const dispositivos = await db.pushDevice.findMany({
      where: {
        user: { active: true, role: { in: ["ADMIN", "SELLER"] } },
        ...(opts?.exceptoUserId ? { userId: { not: opts.exceptoUserId } } : {}),
      },
    });
    return await enviar(dispositivos, a);
  } catch (e) {
    console.error("push", e);
    return { enviados: 0, fallidos: 0 };
  }
}

/** Aviso de prueba a un solo dispositivo del propio usuario. */
export async function probarDispositivo(userId: string, endpoint: string): Promise<Resultado> {
  const d = await db.pushDevice.findFirst({ where: { endpoint, userId } });
  if (!d) return { enviados: 0, fallidos: 0 };
  return enviar([d], { titulo: "Robots CRM", texto: "Los avisos funcionan en este dispositivo.", url: "/panel/redes", tag: "prueba", silencioso: false });
}
