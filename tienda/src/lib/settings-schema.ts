import { z } from "zod";
import { TEXTOS } from "./filter/decide";
import { CHICO_INICIAL, FILAS_INICIALES, TEXTOS_INICIALES } from "./filter/defaults";

/**
 * Configuración de la tienda. Se guarda como JSON en la tabla StoreSettings y se edita desde
 * Admin → Configuración. Todo campo tiene un valor por defecto, así que agregar opciones nuevas
 * no rompe una base existente: el valor guardado se completa con estos defaults.
 *
 * Las funcionalidades propias del e-commerce argentino están en `features` y arrancan apagadas.
 */

const str = (d = "") => z.string().default(d);
const bool = (d = false) => z.boolean().default(d);

export const THEMES = ["pasto", "noche", "tierra", "minimal"] as const;
export type ThemeName = (typeof THEMES)[number];

export const PAYMENT_METHODS = ["TRANSFER", "CASH", "MERCADOPAGO", "CARD", "OTHER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const AI_MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5"] as const;
export type AiModel = (typeof AI_MODELS)[number];

const filaModelo = z.object({
  hastaM2: z.number().int().min(10).max(1_000_000),
  slug: z.string().min(1).max(200),
  version: z.string().max(200).nullable(),
  detalle: z.string().trim().max(300),
});
const modoCanal = z.enum(["off", "prueba"]).default("prueba");
const texto = (d: string) => z.string().trim().min(1).max(1000).default(d);
const T = TEXTOS_INICIALES;

export const settingsSchema = z.object({
  store: z
    .object({
      name: str("Robots Cortacésped Argentina"),
      legalName: str(""),
      /** Leyenda de quién vende, factura y garantiza (tienda, pedido y emails). Vacío = no se muestra. */
      sellerLegend: str(""),
      cuit: str(""),
      email: str("ventas@robotscortacesped.com.ar"),
      phone: str("+54 9 2494 02-8837"),
      /** WhatsApp en formato internacional sin "+" (549…) */
      whatsapp: str("5492494028837"),
      address: str("Buenos Aires, Argentina"),
      instagram: str("https://www.instagram.com/robotscortacesped_argentina/"),
      facebook: str(""),
      mainSiteUrl: str("https://www.robotscortacesped.com.ar"),
      /** Emails que reciben el aviso de cada pedido / lead */
      notifyEmails: z.array(z.string().email()).default([]),
    })
    .default({}),

  branding: z
    .object({
      theme: z.enum(THEMES).default("pasto"),
      /** Color principal opcional (hex). Vacío = el del tema. */
      primaryColor: str(""),
      logoUrl: str("/brand/logo.png"),
      tagline: str("Robots cortacésped con inteligencia artificial"),
      heroTitle: str("Tu césped, cortado solo"),
      heroSubtitle: str(
        "Robots cortacésped con IA, sin cables perimetrales. Elegí tu modelo, pedilo online y te contactamos para coordinar el pago y la entrega.",
      ),
      announcement: str("Envíos a todo el país · Garantía del fabricante · Asesoramiento por WhatsApp"),
      footerText: str("Precios sujetos a confirmación. Te contactamos para coordinar pago y entrega."),
    })
    .default({}),

  currency: z
    .object({
      /** Moneda en la que se cargan los precios */
      base: z.enum(["USD", "ARS"]).default("USD"),
      /** Mostrar también el equivalente en pesos (solo si base = USD) */
      showARS: bool(true),
      /** De dónde sale la cotización */
      rateSource: z.enum(["oficial", "blue", "manual"]).default("oficial"),
      manualRate: z.number().positive().default(1565),
      /** Recargo % sobre la cotización (para cubrir variaciones) */
      markupPct: z.number().min(0).max(100).default(0),
    })
    .default({}),

  checkout: z
    .object({
      paymentMethods: z.array(z.enum(PAYMENT_METHODS)).default(["TRANSFER", "CASH", "CARD"]),
      /** Texto que ve el comprador tras confirmar (ej. alias / CBU) */
      transferInstructions: str(
        "Te vamos a contactar por teléfono o email para confirmar stock, el precio final y los datos de pago.",
      ),
      thankYouMessage: str("¡Gracias! Recibimos tu solicitud de compra. Te contactamos dentro de las próximas 24 h hábiles."),
      requirePhone: bool(true),
      termsUrl: str("/legales/terminos"),
    })
    .default({}),

  features: z
    .object({
      /** Cuotas: muestra "N cuotas sin interés de $X" */
      installments: z
        .object({ enabled: bool(), count: z.number().int().min(2).max(24).default(6), surchargePct: z.number().min(0).default(0), label: str("sin interés") })
        .default({}),
      /** Descuento por pago con transferencia / efectivo */
      transferDiscount: z.object({ enabled: bool(), pct: z.number().min(0).max(50).default(10) }).default({}),
      /** Ley 27.743 (Régimen de Transparencia Fiscal): mostrar precio sin impuestos nacionales */
      taxTransparency: z.object({ enabled: bool(), ivaPct: z.number().min(0).max(30).default(21) }).default({}),
      /** Pedir DNI/CUIT y condición frente al IVA (Factura A / B) */
      invoicing: z.object({ enabled: bool(), askTaxCondition: bool(true) }).default({}),
      /** Botón de arrepentimiento (Res. 424/2020) */
      regretButton: z.object({ enabled: bool() }).default({}),
      /** Link a Defensa del Consumidor (Res. 38/2017) */
      consumerDefense: z
        .object({ enabled: bool(), url: str("https://www.argentina.gob.ar/produccion/defensadelconsumidor/formulario") })
        .default({}),
      /** QR de Data Fiscal de ARCA (ex AFIP) */
      dataFiscal: z.object({ enabled: bool(), url: str(""), imageUrl: str("") }).default({}),
      /** Envío a domicilio con zonas y costos por provincia */
      shipping: z.object({ enabled: bool() }).default({}),
      /** Retiro en punto de entrega */
      pickup: z.object({ enabled: bool(true), address: str("A coordinar") }).default({}),
      /** Cupones de descuento */
      coupons: z.object({ enabled: bool() }).default({}),
      /** Cobro con Mercado Pago (Checkout Pro). Requiere MP_ACCESS_TOKEN. */
      mercadopago: z.object({ enabled: bool() }).default({}),
      /** Cuentas de cliente (registro / historial de pedidos) */
      customerAccounts: z.object({ enabled: bool() }).default({}),
      /** Control de stock (si está apagado, solo se usa "en stock / sin stock") */
      stockTracking: z.object({ enabled: bool() }).default({}),
    })
    .default({}),

  integrations: z
    .object({
      /** Recibir leads de formularios de Meta (Facebook / Instagram Lead Ads) */
      metaLeads: z.object({ enabled: bool(), pageId: str(""), autoAssignToId: str("") }).default({}),
      /**
       * Redes: mensajes directos (Instagram / Messenger), comentarios y métricas.
       * Usa la misma página de Facebook que metaLeads.pageId (y su Instagram vinculado).
       */
      social: z.object({ enabled: bool(), /** Si está apagado (por defecto), el lead lo crea la persona desde la conversación */ createLeads: bool(false), /** Meta tiene que habilitar pages_messaging (docs/REDES.md). Mientras tanto, Messenger se contesta desde Business Suite */ messengerDirect: bool(false), autoAssignToId: str("") }).default({}),
      /** Píxel de Meta en la tienda + Conversions API para pedidos */
      metaPixel: z.object({ enabled: bool(), pixelId: str(""), capiEnabled: bool() }).default({}),
      /** Google Analytics 4 */
      ga4: z.object({ enabled: bool(), measurementId: str("") }).default({}),
      /**
       * Catálogo compartido: tomar modelos, precios y stock de otra instalación de esta tienda
       * (ej. https://tienda.robotscortacesped.com.ar). Se sincroniza a mano o con la tarea diaria.
       */
      catalogSource: z.object({ enabled: bool(), url: str("") }).default({}),
    })
    .default({}),

  notifications: z
    .object({
      /** Aviso por email al equipo en cada pedido / lead */
      notifyTeam: bool(true),
      /** Email de confirmación al comprador */
      confirmToCustomer: bool(true),
      /** Resumen "Para hoy" por email a cada vendedor (todas las mañanas) */
      dailyDigest: bool(true),
      /** Avisos push en los dispositivos del equipo (se activan en Mi perfil) */
      push: z
        .object({
          /** Avisar por cada mensaje nuevo de Instagram o Messenger */
          newMessage: bool(true),
          /** Horario con sonido, en hora de Argentina. Fuera de ese horario el aviso llega en silencio. */
          soundFrom: z.number().int().min(0).max(23).default(9),
          soundTo: z.number().int().min(1).max(24).default(21),
          /** Minutos mínimos entre dos avisos de la misma charla sin contestar */
          minGapMin: z.number().int().min(0).max(1440).default(10),
          /** Cada mensaje nuevo entra en "Para atender" (mientras no filtre la IA) */
          attentionAll: bool(true),
          /** Minutos sin que nadie tome una charla hasta el segundo aviso. 0 = no insistir. */
          escalateMin: z.number().int().min(0).max(1440).default(15),
          /** El segundo aviso sale también por email */
          escalateEmail: bool(true),
        })
        .default({}),
    })
    .default({}),

  /**
   * Copiloto de IA para el vendedor (Admin → Configuración → IA). Nada de esto queda fijo en el código:
   * modelo, tono, tope de gasto, funciones activas y límites se cambian desde el panel.
   * La clave va en la variable de entorno ANTHROPIC_API_KEY.
   */
  ai: z
    .object({
      enabled: bool(false),
      model: z.enum(AI_MODELS).default("claude-haiku-5-5"),
      tone: z.string().max(500).default("Cercano y claro, de vos, sin tecnicismos. Respuestas cortas."),
      /** Instrucciones propias del dueño: qué decir, qué no, datos que la IA tiene que conocer. */
      instructions: z.string().max(4000).default(""),
      /** Tope de gasto mensual en dólares. 0 = sin tope. */
      monthlyCapUsd: z.number().min(0).max(10000).default(15),
      /** Clasificar y resumir cada conversación */
      triage: bool(true),
      /** Respuesta sugerida */
      drafts: bool(true),
      /** Detectar teléfono, email, localidad y tamaño del jardín en los mensajes */
      extractContact: bool(true),
      /** Resumen diario con IA en "Hoy" y en el email */
      dailyBrief: bool(true),
      /** Segundos mínimos entre dos clasificaciones de la misma conversación */
      triageMinIntervalSec: z.number().int().min(0).max(3600).default(60),
      /** Cuántos mensajes de la conversación ve la IA (los más recientes) */
      maxMessages: z.number().int().min(4).max(200).default(30),
      /** Largo máximo del conocimiento de la tienda que se le pasa a la IA */
      maxKnowledgeChars: z.number().int().min(2000).max(100000).default(24000),
      /** Largo máximo de la respuesta sugerida */
      draftMaxChars: z.number().int().min(100).max(2000).default(600),
      /** Cuántos ítems por lista entran en el resumen diario */
      briefMaxItems: z.number().int().min(3).max(100).default(20),
    })
    .default({}),
  /**
   * Asistente del vendedor: chat del panel que consulta el CRM y propone acciones. Además de estar activado
   * acá, necesita que la IA esté activada. Los temas permitidos y la lista de herramientas no se configuran.
   */
  assistant: z
    .object({
      enabled: bool(true),
      /** Deja que proponga acciones (seguimientos, estados, notas). Siempre con confirmación del usuario. */
      allowActions: bool(true),
      /** Máximo de llamadas a la IA por pregunta */
      maxSteps: z.number().int().min(1).max(12).default(6),
      /** Cuántos intercambios anteriores recuerda */
      historyTurns: z.number().int().min(0).max(20).default(6),
      /** Resultados por búsqueda */
      maxResults: z.number().int().min(3).max(30).default(10),
      maxQuestionsPerHour: z.number().int().min(1).max(500).default(30),
      maxQuestionChars: z.number().int().min(100).max(4000).default(1000),
      /** Largo máximo de cada respuesta, en tokens (unas 3 letras cada uno). Si se queda corto, la respuesta sale cortada. */
      maxAnswerTokens: z.number().int().min(500).max(8000).default(3000),
    })
    .default({}),

  /**
   * IA de respuestas (Admin → IA de respuestas): prepara la respuesta de cada mensaje de redes y una persona la envía.
   * Necesita además que la IA esté activada. Con `auto` apagado nada sale sin que alguien toque Enviar.
   */
  filter: z
    .object({
      enabled: bool(false),
      /** Fecha ISO, o "manual" = hasta que alguien la reanude */
      pausedUntil: z.string().nullable().default(null),
      channels: z.object({ FACEBOOK: modoCanal, INSTAGRAM: modoCanal }).default({}),
      maxPerDay: z.number().int().min(10).max(1000).default(150),
      /** Segundos que espera por si la persona sigue escribiendo */
      waitSec: z.number().int().min(0).max(25).default(20),
      /** Contestar dudas del robot antes de pasar el precio */
      answerQuestions: bool(true),
      /** Respuesta automática: contesta sola hasta el precio. Viene apagada. */
      auto: z
        .object({
          enabled: bool(false),
          channels: z.object({ FACEBOOK: bool(true), INSTAGRAM: bool(false) }).default({}),
          /** Desde cuándo contesta sola en cada canal: no escribe en charlas anteriores */
          since: z.object({ FACEBOOK: z.string().nullable().default(null), INSTAGRAM: z.string().nullable().default(null) }).default({}),
          schedule: z.enum(["siempre", "fuera", "dentro"]).default("siempre"),
          maxPerChat: z.number().int().min(1).max(10).default(4),
          /** Textos que esperan a que los apruebe una persona */
          approve: z.array(z.enum(TEXTOS)).max(TEXTOS.length).default([]),
          reminder: bool(true),
          reminderHours: z.number().int().min(1).max(23).default(12),
        })
        .default({}),
      models: z.array(filaModelo).max(20).default(FILAS_INICIALES),
      /** El que se ofrece a quien pide uno más chico */
      smaller: filaModelo.nullable().default(CHICO_INICIAL),
      texts: z
        .object({
          apertura: texto(T.apertura),
          pedir_m2: texto(T.pedir_m2),
          aclarar: texto(T.aclarar),
          precio: texto(T.precio),
          zona: texto(T.zona),
          condicion: texto(T.condicion),
          respuesta: texto(T.respuesta),
          gracias: texto(T.gracias),
          caro: texto(T.caro),
          cuotas: texto(T.cuotas),
          mas_chico: texto(T.mas_chico),
          no_mas_chico: texto(T.no_mas_chico),
          soy_asistente: texto(T.soy_asistente),
          pase: texto(T.pase),
          recordatorio: texto(T.recordatorio),
        })
        .default({}),
    })
    .default({}),
});

export type Settings = z.infer<typeof settingsSchema>;

export const defaultSettings: Settings = settingsSchema.parse({});

/** Completa un objeto guardado (posiblemente viejo o parcial) con los defaults. */
export function normalizeSettings(raw: unknown): Settings {
  const parsed = settingsSchema.safeParse(raw ?? {});
  if (parsed.success) return parsed.data;
  // Si algún campo guardado es inválido, se descarta solo esa sección.
  const out: Record<string, unknown> = {};
  const obj = (raw ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(settingsSchema.shape) as (keyof Settings)[]) {
    const section = settingsSchema.shape[key].safeParse(obj[key]);
    out[key] = section.success ? section.data : settingsSchema.shape[key].parse(undefined);
  }
  return out as Settings;
}
