import "server-only";
import { db } from "./db";
import { getSettings } from "./settings";
import { emailLayout, escapeHtml, sendMail } from "./email";
import { env } from "./env";
import { formatMoney, type Currency } from "./pricing";
import { LEAD_SOURCE_LABEL, orderCode, PAYMENT_METHOD_LABEL, SHIPPING_METHOD_LABEL, timeAgo, whatsappLink } from "./format";

/** Destinatarios del equipo: los de la configuración, o si no hay, los admins y vendedores activos. */
async function teamRecipients(): Promise<string[]> {
  const settings = await getSettings();
  if (settings.store.notifyEmails.length) return settings.store.notifyEmails;
  const staff = await db.user.findMany({ where: { active: true, role: { in: ["ADMIN", "SELLER"] } }, select: { email: true } });
  return staff.map((s) => s.email);
}

export async function notifyNewOrder(orderId: string) {
  const settings = await getSettings();
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return;
  const cur = order.currency as Currency;
  const code = orderCode(order.number);
  const itemsHtml = `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px;border-top:1px solid #dde5d7;margin:8px 0 16px">${order.items
    .map(
      (i) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #dde5d7">${i.quantity} × ${escapeHtml(i.name)}${i.variantName ? ` (${escapeHtml(i.variantName)})` : ""}</td><td style="padding:8px 0;border-bottom:1px solid #dde5d7;text-align:right">${formatMoney(Number(i.total), cur)}</td></tr>`,
    )
    .join("")}<tr><td style="padding:8px 0;font-weight:bold">Total</td><td style="padding:8px 0;text-align:right;font-weight:bold">${formatMoney(Number(order.total), cur)}${order.totalARS && cur === "USD" ? `<br><span style="font-weight:normal;color:#5b6b55">≈ ${formatMoney(Number(order.totalARS), "ARS")}</span>` : ""}</td></tr></table>`;

  const tasks: Promise<unknown>[] = [];

  if (settings.notifications.notifyTeam) {
    const wa = whatsappLink(order.phone, `Hola ${order.name.split(" ")[0]}, te escribimos de ${settings.store.name} por tu pedido ${code}.`);
    tasks.push(
      teamRecipients().then((to) =>
        sendMail({
          to,
          replyTo: order.email,
          subject: `🛒 Nuevo pedido ${code} — ${order.name} — ${formatMoney(Number(order.total), cur)}`,
          html: emailLayout({
            storeName: settings.store.name,
            title: `Nuevo pedido ${code}`,
            intro: "Entró una nueva solicitud de compra. Contactá al comprador para coordinar pago y entrega.",
            rows: [
              ["Comprador", escapeHtml(order.name)],
              ["Email", `<a href="mailto:${escapeHtml(order.email)}">${escapeHtml(order.email)}</a>`],
              ["Teléfono", `<a href="tel:${escapeHtml(order.phone)}">${escapeHtml(order.phone)}</a> · <a href="${wa}">WhatsApp</a>`],
              ["Entrega", `${SHIPPING_METHOD_LABEL[order.shippingMethod] ?? order.shippingMethod}${order.city ? ` — ${escapeHtml(order.city)}, ${escapeHtml(order.province ?? "")}` : ""}`],
              ["Pago preferido", PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod],
              ...(order.notes ? ([["Comentarios", escapeHtml(order.notes)]] as [string, string][]) : []),
            ],
            body: itemsHtml,
            cta: { label: "Abrir en el panel", url: `${env.appUrl}/panel/pedidos/${order.id}` },
          }),
        }).then((r) =>
          db.activity.create({
            data: { type: "SYSTEM", orderId: order.id, message: r.sent ? `Aviso enviado al equipo por email (${to.join(", ")})` : "Aviso por email al equipo no enviado (email no configurado)" },
          }),
        ),
      ),
    );
  }

  if (settings.notifications.confirmToCustomer) {
    tasks.push(
      sendMail({
        to: order.email,
        replyTo: settings.store.email,
        subject: `Recibimos tu pedido ${code} — ${settings.store.name}`,
        html: emailLayout({
          storeName: settings.store.name,
          title: `¡Gracias, ${order.name.split(" ")[0]}!`,
          intro: settings.checkout.thankYouMessage,
          body: `${itemsHtml}<p style="color:#14210f;line-height:1.5">${escapeHtml(settings.checkout.transferInstructions)}</p>${settings.store.sellerLegend ? `<p style="color:#14210f;font-size:13px;font-weight:600">${escapeHtml(settings.store.sellerLegend)}</p>` : ""}<p style="color:#5b6b55;font-size:13px">¿Dudas? Escribinos a ${escapeHtml(settings.store.email)} o por WhatsApp al ${escapeHtml(settings.store.phone)}.</p>`,
          cta: { label: "Ver mi pedido", url: `${env.appUrl}/pedido/${order.publicToken}` },
        }),
      }),
    );
  }

  await Promise.allSettled(tasks);
}

/** Email por las charlas "Para atender" que nadie tomó. Devuelve si salió. */
export async function notifyPendingAttention(cs: { id: string; nombre: string; motivo: string | null; desde: Date }[]): Promise<boolean> {
  const settings = await getSettings();
  const una = cs.length === 1;
  const r = await sendMail({
    to: await teamRecipients(),
    subject: una ? `⏰ Sin atender: ${cs[0]!.nombre}` : `⏰ ${cs.length} charlas para atender`,
    html: emailLayout({
      storeName: settings.store.name,
      title: una ? "Una charla espera respuesta" : `${cs.length} charlas esperan respuesta`,
      intro: "Nadie las tomó todavía en Mensajes de redes.",
      rows: cs.slice(0, 20).map((c) => [c.nombre, `${escapeHtml(c.motivo ?? "")} · ${timeAgo(c.desde)}`] as [string, string]),
      cta: { label: "Abrir Para atender", url: `${env.appUrl}/panel/redes?atender=1${una ? `&c=${cs[0]!.id}` : ""}` },
    }),
  });
  return r.sent;
}

export async function notifyNewLead(leadId: string) {
  const settings = await getSettings();
  if (!settings.notifications.notifyTeam) return;
  const lead = await db.lead.findUnique({ where: { id: leadId } });
  if (!lead) return;
  const to = await teamRecipients();
  await sendMail({
    to,
    replyTo: lead.email ?? undefined,
    subject: `📣 Nuevo lead (${LEAD_SOURCE_LABEL[lead.source] ?? lead.source}) — ${lead.name ?? lead.email ?? lead.phone ?? "sin nombre"}`,
    html: emailLayout({
      storeName: settings.store.name,
      title: "Nuevo lead",
      rows: [
        ["Origen", LEAD_SOURCE_LABEL[lead.source] ?? lead.source],
        ["Nombre", escapeHtml(lead.name ?? "—")],
        ["Email", escapeHtml(lead.email ?? "—")],
        ["Teléfono", escapeHtml(lead.phone ?? "—")],
        ...(lead.productInterest ? ([["Interés", escapeHtml(lead.productInterest)]] as [string, string][]) : []),
        ...(lead.campaign ? ([["Campaña", escapeHtml(lead.campaign)]] as [string, string][]) : []),
        ...(lead.message ? ([["Mensaje", escapeHtml(lead.message)]] as [string, string][]) : []),
      ],
      cta: { label: "Abrir en el panel", url: `${env.appUrl}/panel/leads/${lead.id}` },
    }),
  });
}
