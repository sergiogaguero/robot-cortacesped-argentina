import "server-only";
import { db } from "./db";
import { emailEnabled, emailLayout, sendMail } from "./email";
import { env } from "./env";
import { getTodayData } from "./panel/today";
import { getSettings } from "./settings";

/**
 * Resumen diario por email para cada admin y vendedor activo: seguimientos de hoy, leads y pedidos
 * sin contactar, mensajes sin responder y comentarios pendientes. Solo se manda si hay algo.
 */
export async function sendDailyDigest(): Promise<{ sent: number; skipped: number; reason?: string }> {
  const settings = await getSettings();
  if (!settings.notifications.dailyDigest) return { sent: 0, skipped: 0, reason: "desactivado" };
  if (!emailEnabled()) return { sent: 0, skipped: 0, reason: "sin proveedor de email" };
  const staff = await db.user.findMany({ where: { active: true, role: { in: ["ADMIN", "SELLER"] } }, select: { id: true, name: true, email: true, role: true } });
  let sent = 0;
  let skipped = 0;
  for (const u of staff) {
    const d = await getTodayData(u.role === "SELLER" ? u.id : null);
    const followUps = d.leadFollowUps.length + d.orderFollowUps.length;
    if (!d.total) {
      skipped++;
      continue;
    }
    const rows: [string, string][] = [
      ["Seguimientos para hoy", String(followUps)],
      ["Charlas para atender", String(d.attention.length)],
      ["Mensajes sin responder", String(d.unanswered.length)],
      ["Leads nuevos sin contactar", String(d.newLeads.length)],
      ["Pedidos nuevos sin contactar", String(d.newOrders.length)],
      ["Comentarios pendientes", String(d.pendingCommentsCount)],
    ];
    const r = await sendMail({
      to: u.email,
      subject: `☀️ Para hoy: ${followUps ? `${followUps} seguimiento${followUps === 1 ? "" : "s"}, ` : ""}${d.attention.length + d.unanswered.length + d.newLeads.length + d.newOrders.length} por responder`,
      html: emailLayout({
        storeName: settings.store.name,
        title: `Buen día, ${u.name.split(" ")[0]}`,
        intro: "Esto es lo que está esperando respuesta hoy:",
        rows,
        cta: { label: "Abrir la lista Hoy", url: `${env.appUrl}/panel/hoy` },
      }),
    });
    if (r.sent) sent++;
    else skipped++;
  }
  return { sent, skipped };
}
