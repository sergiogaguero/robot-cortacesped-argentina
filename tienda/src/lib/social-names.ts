import "server-only";
import { db } from "./db";
import { rechazoGeneral } from "./messenger-thread";
import { getSettings } from "./settings";
import { getMessengerThread, GraphError } from "./social-graph";

const HORA = 60 * 60_000;
const POR_TANDA = 10;
const RECHAZO = "social_names_error";
/** El nombre que lleva el lead cuando Meta no dijo quién es (ver createLeadForConversation) */
const SIN_NOMBRE = "Contacto de Messenger";

/**
 * Cada 5 minutos: busca nombre y enlace de las charlas de Messenger que no los tienen, de a pocas y primero las más nuevas.
 * Si Meta rechaza por permisos, el motivo queda en Auditoría y se vuelve a probar a las 6 horas.
 */
export async function completarNombres(ahora = new Date()): Promise<{ revisadas: number; nombres: number }> {
  const r = { revisadas: 0, nombres: 0 };
  const { integrations } = await getSettings();
  const pageId = integrations.metaLeads.pageId;
  if (!integrations.social.enabled || !pageId) return r;
  const charlas = await db.socialConversation.findMany({
    where: {
      platform: "FACEBOOK",
      participantName: null,
      OR: [{ profileTriedAt: null }, { profileTriedAt: { lt: new Date(ahora.getTime() - 24 * HORA) } }],
    },
    orderBy: { lastMessageAt: "desc" },
    take: POR_TANDA,
    select: { id: true, participantId: true, leadId: true },
  });
  if (!charlas.length) return r;
  if (await db.auditLog.findFirst({ where: { action: RECHAZO, createdAt: { gt: new Date(ahora.getTime() - 6 * HORA) } }, select: { id: true } })) return r;

  // La primera va sola: si Meta rechaza, no se hacen las demás consultas.
  const [primera, ...resto] = charlas;
  const revisar = async (c: (typeof charlas)[number]) => {
    try {
      const { name, link } = await getMessengerThread(pageId, c.participantId);
      await db.socialConversation.update({ where: { id: c.id }, data: { profileTriedAt: ahora, ...(name ? { participantName: name } : {}), ...(link ? { inboxLink: link } : {}) } });
      if (name && c.leadId) await db.lead.updateMany({ where: { id: c.leadId, name: SIN_NOMBRE }, data: { name } });
      r.revisadas++;
      if (name) r.nombres++;
      return true;
    } catch (e) {
      const general = e instanceof GraphError && rechazoGeneral(e.code);
      if (!general) await db.socialConversation.update({ where: { id: c.id }, data: { profileTriedAt: ahora } });
      return general ? e : true;
    }
  };
  let rechazo = await revisar(primera!);
  if (rechazo === true) rechazo = (await Promise.all(resto.map(revisar))).find((x) => x !== true) ?? true;
  if (rechazo !== true) await db.auditLog.create({ data: { action: RECHAZO, entity: "social", data: { error: String(rechazo) } } });
  return r;
}
