import "server-only";

/** Variables de entorno con nombre y valores por defecto en un solo lugar. */
export const env = {
  appUrl: (process.env.APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")).replace(/\/$/, ""),
  authSecret: process.env.AUTH_SECRET || "",
  resendKey: process.env.RESEND_API_KEY || "",
  smtpUrl: process.env.SMTP_URL || "",
  emailFrom: process.env.EMAIL_FROM || "Tienda <onboarding@resend.dev>",
  mpAccessToken: process.env.MP_ACCESS_TOKEN || "",
  mpWebhookSecret: process.env.MP_WEBHOOK_SECRET || "",
  metaAccessToken: process.env.META_ACCESS_TOKEN || "",
  metaAppSecret: process.env.META_APP_SECRET || "",
  metaVerifyToken: process.env.META_VERIFY_TOKEN || "",
  metaCapiToken: process.env.META_CAPI_TOKEN || "",
  metaGraphVersion: process.env.META_GRAPH_VERSION || "v23.0",
  /** Lo manda Vercel Cron en Authorization: Bearer … */
  cronSecret: process.env.CRON_SECRET || "",
  /** Clave de la API de Anthropic para el copiloto de IA (Admin → Configuración → IA). */
  anthropicKey: process.env.ANTHROPIC_API_KEY || "",
  /** ID del espacio de trabajo de Anthropic: solo hace falta si la clave es de toda la organización. */
  anthropicWorkspaceId: process.env.ANTHROPIC_WORKSPACE_ID || "",
  /** Versión de la API de Anthropic (encabezado anthropic-version). */
  anthropicVersion: process.env.ANTHROPIC_VERSION || "2023-06-01",
  /** Deploy Hook de Vercel del sitio principal: se llama al cambiar productos para que la web los tome. */
  webDeployHook: process.env.WEB_DEPLOY_HOOK_URL || "",
  /** Claves de los avisos push del panel (opcional): si faltan, la tienda genera las suyas y las guarda en la base. */
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || "",
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || "",
  /** Contacto que ven Google, Apple y Mozilla: mailto:… o la dirección de la tienda. */
  vapidSubject: process.env.VAPID_SUBJECT || "mailto:ventas@robotscortacesped.com.ar",
};
