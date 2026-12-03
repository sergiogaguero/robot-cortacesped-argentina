import "server-only";
import { env } from "./env";

export type Mail = { to: string | string[]; subject: string; html: string; replyTo?: string };

/** Envía un email por Resend o SMTP según lo configurado. Sin proveedor: lo registra y sigue. */
export async function sendMail(mail: Mail): Promise<{ sent: boolean; provider: string; error?: string }> {
  const to = (Array.isArray(mail.to) ? mail.to : [mail.to]).filter(Boolean);
  if (!to.length) return { sent: false, provider: "none", error: "sin destinatarios" };
  try {
    if (env.resendKey) {
      const { Resend } = await import("resend");
      const resend = new Resend(env.resendKey);
      const { error } = await resend.emails.send({ from: env.emailFrom, to, subject: mail.subject, html: mail.html, replyTo: mail.replyTo });
      if (error) throw new Error(error.message);
      return { sent: true, provider: "resend" };
    }
    if (env.smtpUrl) {
      const nodemailer = await import("nodemailer");
      const transport = nodemailer.createTransport(env.smtpUrl);
      await transport.sendMail({ from: env.emailFrom, to, subject: mail.subject, html: mail.html, replyTo: mail.replyTo });
      return { sent: true, provider: "smtp" };
    }
    console.info(`[email desactivado] ${mail.subject} → ${to.join(", ")}`);
    return { sent: false, provider: "none" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Error enviando email:", message);
    return { sent: false, provider: env.resendKey ? "resend" : "smtp", error: message };
  }
}

export const emailEnabled = () => Boolean(env.resendKey || env.smtpUrl);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Plantilla simple y compatible con clientes de correo. */
export function emailLayout(opts: { storeName: string; title: string; intro?: string; rows?: [string, string][]; body?: string; cta?: { label: string; url: string } }) {
  const rows = (opts.rows ?? [])
    .map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#5b6b55;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;color:#14210f">${v}</td></tr>`)
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#f6f8f4;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:12px;border:1px solid #dde5d7">
<tr><td style="background:#10240d;color:#fff;padding:18px 24px;border-radius:12px 12px 0 0;font-weight:bold;font-size:16px">${esc(opts.storeName)}</td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 12px;font-size:20px;color:#14210f">${esc(opts.title)}</h1>
${opts.intro ? `<p style="margin:0 0 16px;color:#14210f;line-height:1.5">${esc(opts.intro)}</p>` : ""}
${rows ? `<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;margin-bottom:16px">${rows}</table>` : ""}
${opts.body ?? ""}
${opts.cta ? `<p style="margin:20px 0 0"><a href="${esc(opts.cta.url)}" style="background:#2f8f2f;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;display:inline-block">${esc(opts.cta.label)}</a></p>` : ""}
</td></tr></table></td></tr></table></body></html>`;
}

export { esc as escapeHtml };
