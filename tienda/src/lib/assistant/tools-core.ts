/**
 * Lista cerrada de herramientas del asistente del vendedor (sin acceso a la base: se puede probar sola).
 *
 * Es la única puerta que tiene la IA hacia el CRM: lo que no está acá, no lo puede hacer. Agregar o quitar
 * una herramienta obliga a tocar la lista aprobada de tests/assistant-tools.test.ts. A propósito no hay
 * ninguna que lea o cambie ajustes de la tienda, cuentas del equipo, credenciales ni registros internos.
 */
import { z } from "zod";

export type StaffRole = "ADMIN" | "SELLER";

export type ToolDef = {
  name: string;
  /** read = consulta; action = propone un cambio que la persona tiene que confirmar */
  kind: "read" | "action";
  adminOnly: boolean;
  /** Texto que se muestra mientras se ejecuta ("Buscando leads…") */
  label: string;
  /** Lo que lee la IA para decidir cuándo usarla */
  description: string;
  input: z.ZodTypeAny;
  /** JSON Schema de la entrada, tal como se manda a la API */
  inputSchema: Record<string, unknown>;
};

type Field = { zod: z.ZodTypeAny; json: Record<string, unknown>; required: boolean };

const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST"] as const;
const ORDER_STATUSES = ["NEW", "CONTACTED", "AWAITING_PAYMENT", "PAID", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

const id = (description: string): Field => ({ zod: z.string().min(1).max(40), json: { type: "string", description }, required: true });
const text = (description: string, max: number): Field => ({ zod: z.string().trim().min(1).max(max), json: { type: "string", description, maxLength: max }, required: true });
const ymd = (description: string): Field => ({
  // Ida y vuelta: descarta fechas que no existen (31 de febrero), que el motor "corrige" a otro día.
  zod: z.string().regex(YMD).refine((v) => { const d = new Date(`${v}T12:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v; }),
  json: { type: "string", description: `${description} Formato AAAA-MM-DD.` },
  required: true,
});
const oneOf = <T extends readonly [string, ...string[]]>(values: T, description: string): Field => ({ zod: z.enum(values), json: { type: "string", enum: [...values], description }, required: true });
const flag = (description: string): Field => ({ zod: z.boolean(), json: { type: "boolean", description }, required: true });
const opt = (f: Field): Field => ({ ...f, zod: f.zod.optional(), required: false });

function def(name: string, kind: ToolDef["kind"], label: string, description: string, fields: Record<string, Field> = {}, adminOnly = false): ToolDef {
  const shape: Record<string, z.ZodTypeAny> = {};
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const [key, f] of Object.entries(fields)) {
    shape[key] = f.zod;
    properties[key] = f.json;
    if (f.required) required.push(key);
  }
  return { name, kind, adminOnly, label, description, input: z.object(shape).strict(), inputSchema: { type: "object", properties, required, additionalProperties: false } };
}

const money = (description: string): Field => ({ zod: z.number().min(0).max(100_000_000), json: { type: "number", minimum: 0, description }, required: true });
const int = (description: string, max: number): Field => ({ zod: z.number().int().min(0).max(max), json: { type: "integer", minimum: 0, maximum: max, description }, required: true });

/** Datos de un producto que se pueden cargar o cambiar desde el asistente. */
const PRODUCT_FIELDS: Record<string, Field> = {
  nombre: text("Nombre del producto.", 160),
  marca: text("Marca.", 80),
  modelo: opt(text("Modelo.", 80)),
  frase: opt(text("Frase corta que se muestra debajo del nombre.", 200)),
  descripcion: opt(text("Descripción.", 20000)),
  precio: opt(money("Precio de venta, en la moneda de la tienda.")),
  precioAnterior: opt(money("Precio anterior, que se muestra tachado.")),
  sku: opt(text("Código interno (SKU).", 60)),
  stock: opt(int("Unidades en stock.", 100_000)),
  hayStock: opt(flag("false = mostrar como sin stock.")),
  estado: opt(oneOf(["DRAFT", "ACTIVE", "ARCHIVED"] as const, "DRAFT = borrador (no se ve), ACTIVE = publicado, ARCHIVED = archivado.")),
  destacado: opt(flag("true = mostrar entre los destacados de la tienda.")),
  coberturaM2: opt(int("Superficie máxima que cubre, en m².", 1_000_000)),
  pendienteMaxima: opt(int("Pendiente máxima, en grados.", 90)),
  garantiaMeses: opt(int("Garantía, en meses.", 240)),
  pesoKg: opt({ zod: z.number().min(0).max(9999), json: { type: "number", minimum: 0, description: "Peso, en kg." }, required: true }),
};

const LEAD_STATUS_HELP = "NEW = nuevo, CONTACTED = contactado, QUALIFIED = calificado, WON = ganado, LOST = perdido.";
const PROPOSAL = "No ejecuta nada: deja la propuesta pendiente y la persona la confirma o la cancela con un botón.";

export const TOOLS: ToolDef[] = [
  def("pendientes_hoy", "read", "Revisando los pendientes de hoy…", "Lo que hay para hacer hoy, igual que la pantalla Hoy: seguimientos agendados, mensajes de redes sin responder, leads y pedidos nuevos sin contactar y comentarios sin atender."),
  def("buscar_leads", "read", "Buscando leads…", "Busca leads (posibles clientes). Sin filtros devuelve los más recientes.", {
    texto: opt(text("Nombre, email, teléfono, producto de interés o parte del mensaje.", 120)),
    estado: opt(oneOf(LEAD_STATUSES, LEAD_STATUS_HELP)),
    sinContactar: opt(flag("true = solo los que todavía nadie contactó.")),
    asignado: opt(oneOf(["mios", "sin_asignar", "todos"] as const, "mios = asignados a quien pregunta.")),
    desde: opt(ymd("Creados desde este día.")),
    hasta: opt(ymd("Creados hasta este día.")),
  }),
  def("ver_lead", "read", "Abriendo el lead…", "Ficha completa de un lead: datos, estado, seguimiento agendado, actividad y los últimos mensajes de su conversación de redes.", {
    leadId: id("Identificador del lead, tal como vino en una búsqueda."),
  }),
  def("buscar_conversaciones", "read", "Buscando conversaciones…", "Busca conversaciones de mensajes directos de Instagram y Facebook. Sin filtros devuelve las de actividad más reciente.", {
    texto: opt(text("Nombre o cuenta de la persona, o parte del último mensaje.", 120)),
    sinResponder: opt(flag("true = solo aquellas donde el último mensaje es de la persona.")),
  }),
  def("ver_conversacion", "read", "Leyendo la conversación…", "Los últimos mensajes de una conversación de redes, en orden.", {
    conversationId: id("Identificador de la conversación, tal como vino en una búsqueda."),
  }),
  def("comentarios_pendientes", "read", "Revisando comentarios…", "Comentarios de publicaciones de Instagram y Facebook. Por defecto, los que todavía nadie atendió; se puede filtrar por texto y por fecha.", {
    texto: opt(text("Palabra o frase del comentario, del autor o de la publicación (por ejemplo, precio).", 120)),
    desde: opt(ymd("Comentarios desde este día.")),
    hasta: opt(ymd("Comentarios hasta este día.")),
    incluirAtendidos: opt(flag("true = incluir también los ya atendidos o respondidos.")),
  }),
  def("buscar_pedidos", "read", "Buscando pedidos…", "Busca pedidos de la tienda. Sin filtros devuelve los más recientes.", {
    texto: opt(text("Número de pedido, nombre, email o teléfono de quien compró.", 120)),
    estado: opt(oneOf(ORDER_STATUSES, "NEW = nuevo, CONTACTED = contactado, AWAITING_PAYMENT = esperando pago, PAID = pagado, PREPARING = en preparación, SHIPPED = enviado, DELIVERED = entregado, CANCELLED = cancelado.")),
    desde: opt(ymd("Creados desde este día.")),
    hasta: opt(ymd("Creados hasta este día.")),
  }),
  def("ver_pedido", "read", "Abriendo el pedido…", "Detalle de un pedido: productos, importes, estado, pago, envío, seguimiento agendado y actividad.", {
    pedidoId: id("Identificador del pedido, tal como vino en una búsqueda."),
  }),
  def("buscar_clientes", "read", "Buscando clientes…", "Busca clientes por nombre, email o teléfono.", {
    texto: text("Nombre, email o teléfono.", 120),
  }),
  def("buscar_productos", "read", "Buscando productos…", "Productos del catálogo con su identificador, precio, stock, estado y variantes. Usala antes de proponer un pedido o un cambio de producto, para obtener los identificadores exactos.", {
    texto: opt(text("Nombre, marca, modelo o SKU. Vacío = todo el catálogo.", 120)),
    todos: opt(flag("true = incluir también borradores y archivados (por defecto solo los publicados).")),
  }),
  def("listar_vendedores", "read", "Consultando el equipo…", "Personas del equipo de ventas a las que se puede asignar un lead. Devuelve solo nombre e identificador."),
  def("ayuda_app", "read", "Buscando en la ayuda…", "Instrucciones de uso del panel de ventas: cómo se hace cada tarea paso a paso. Usala para toda pregunta del tipo “cómo hago…”.", {
    consulta: text("Qué se quiere hacer, en pocas palabras.", 200),
  }),
  def("ventas_del_mes", "read", "Calculando las ventas…", "Resumen del mes en curso: pedidos recibidos, ventas cerradas e importe total.", {}, true),

  def("agendar_seguimiento", "action", "Preparando el seguimiento…", `Propone agendar el próximo contacto de un lead o de un pedido. ${PROPOSAL}`, {
    entidad: oneOf(["lead", "pedido"] as const, "A qué se le agenda el seguimiento."),
    id: id("Identificador del lead o del pedido."),
    fecha: ymd("Día del próximo contacto."),
    nota: opt(text("Qué hay que hacer ese día.", 300)),
  }),
  def("cambiar_estado_lead", "action", "Preparando el cambio de estado…", `Propone pasar un lead a otro estado. ${PROPOSAL}`, {
    leadId: id("Identificador del lead."),
    estado: oneOf(LEAD_STATUSES, LEAD_STATUS_HELP),
  }),
  def("asignar_lead", "action", "Preparando la asignación…", `Propone asignar un lead a una persona del equipo de ventas, o dejarlo sin asignar. ${PROPOSAL}`, {
    leadId: id("Identificador del lead."),
    vendedorId: {
      zod: z.string().min(1).max(40).nullable(),
      json: { type: ["string", "null"], description: "Identificador de la persona (de listar_vendedores), o null para dejarlo sin asignar." },
      required: true,
    },
  }),
  def("agregar_nota", "action", "Preparando la nota…", `Propone dejar una nota interna en la ficha de un lead. ${PROPOSAL}`, {
    leadId: id("Identificador del lead."),
    texto: text("Texto de la nota.", 2000),
  }),
  def("marcar_comentario_atendido", "action", "Preparando el cambio…", `Propone dar por atendido un comentario de redes. ${PROPOSAL}`, {
    comentarioId: id("Identificador del comentario."),
  }),
  def("crear_lead", "action", "Preparando el lead…", `Propone cargar un lead nuevo (un posible comprador). Hace falta al menos nombre, email o teléfono. Usá solo los datos que te dieron; no inventes ninguno. ${PROPOSAL}`, {
    nombre: opt(text("Nombre de la persona.", 120)),
    email: opt(text("Email.", 160)),
    telefono: opt(text("Teléfono.", 40)),
    interes: opt(text("Producto o modelo que le interesa.", 160)),
    mensaje: opt(text("Consulta o comentario de la persona.", 2000)),
    origen: opt(oneOf(["MANUAL", "WHATSAPP", "INSTAGRAM"] as const, "Por dónde llegó. MANUAL si no se sabe.")),
    asignarme: opt(flag("true = dejarlo asignado a quien pregunta.")),
  }),
  def("crear_cliente", "action", "Preparando el cliente…", `Propone dar de alta la ficha de un cliente. El nombre es obligatorio. Usá solo los datos que te dieron; no inventes ninguno. ${PROPOSAL}`, {
    nombre: text("Nombre y apellido o razón social.", 120),
    email: opt(text("Email.", 160)),
    telefono: opt(text("Teléfono.", 40)),
    provincia: opt(text("Provincia.", 80)),
    ciudad: opt(text("Ciudad o localidad.", 120)),
    direccion: opt(text("Calle y número.", 200)),
    codigoPostal: opt(text("Código postal.", 20)),
    documento: opt(text("Número de documento o CUIT.", 30)),
    notas: opt(text("Notas internas.", 2000)),
  }),
  def(
    "crear_pedido",
    "action",
    "Preparando el pedido…",
    `Propone cargar un pedido. Los precios salen del catálogo: no se pueden indicar precios ni descuentos. Antes de usarla tené confirmados con la persona el comprador (nombre y teléfono), los productos y cantidades, la entrega y el medio de pago. ${PROPOSAL}`,
    {
      nombre: text("Nombre del comprador.", 120),
      telefono: text("Teléfono del comprador.", 40),
      email: opt(text("Email del comprador.", 160)),
      productos: {
        zod: z
          .array(z.object({ productoId: z.string().min(1).max(40), varianteId: z.string().min(1).max(40).optional(), cantidad: z.number().int().min(1).max(20) }).strict())
          .min(1)
          .max(5),
        json: {
          type: "array",
          minItems: 1,
          maxItems: 5,
          description: "Productos del pedido, con los identificadores que devolvió buscar_productos.",
          items: {
            type: "object",
            properties: {
              productoId: { type: "string", description: "Identificador del producto." },
              varianteId: { type: "string", description: "Identificador de la variante, si el producto tiene variantes." },
              cantidad: { type: "integer", minimum: 1, maximum: 20 },
            },
            required: ["productoId", "cantidad"],
            additionalProperties: false,
          },
        },
        required: true,
      },
      entrega: oneOf(["PICKUP", "DELIVERY"] as const, "PICKUP = retiro o entrega a coordinar; DELIVERY = envío a domicilio."),
      provincia: opt(text("Provincia de entrega.", 80)),
      ciudad: opt(text("Ciudad de entrega.", 80)),
      direccion: opt(text("Calle y número de entrega.", 200)),
      codigoPostal: opt(text("Código postal.", 12)),
      medioDePago: oneOf(["TRANSFER", "CASH", "CARD", "OTHER"] as const, "TRANSFER = transferencia, CASH = efectivo, CARD = tarjeta, OTHER = a convenir."),
      cupon: opt(text("Código de cupón, si el comprador tiene uno.", 40)),
      notas: opt(text("Lo acordado con el comprador.", 1000)),
      leadId: opt(id("Identificador del lead del que sale el pedido, si hay uno.")),
    },
  ),
  def("crear_producto", "action", "Preparando el producto…", `Propone dar de alta un producto en el catálogo. Nombre y marca son obligatorios. Queda en borrador (no se ve en la tienda) salvo que pidan publicarlo. Usá solo los datos que te dieron. ${PROPOSAL}`, PRODUCT_FIELDS),
  def(
    "editar_producto",
    "action",
    "Preparando el cambio del producto…",
    `Propone cambiar datos de un producto: precio, precio anterior, stock, estado, nombre, descripción, etc. Mandá solo los campos que cambian. Si el producto tiene variantes, el precio y el stock se cambian en cada variante. ${PROPOSAL}`,
    {
      productoId: id("Identificador del producto, de buscar_productos."),
      ...Object.fromEntries(Object.entries(PRODUCT_FIELDS).map(([k, f]) => [k, f.required ? opt(f) : f])),
      precioAnterior: {
        zod: z.number().min(0).max(100_000_000).nullable().optional(),
        json: { type: ["number", "null"], description: "Precio anterior que se muestra tachado. null = quitarlo." },
        required: false,
      },
      variantes: opt({
        zod: z
          .array(
            z
              .object({
                varianteId: z.string().min(1).max(40),
                precio: z.number().min(0).max(100_000_000).optional(),
                precioAnterior: z.number().min(0).max(100_000_000).nullable().optional(),
                stock: z.number().int().min(0).max(100_000).optional(),
                activa: z.boolean().optional(),
              })
              .strict(),
          )
          .min(1)
          .max(50),
        json: {
          type: "array",
          description: "Cambios por variante, con los identificadores de buscar_productos.",
          items: {
            type: "object",
            properties: {
              varianteId: { type: "string" },
              precio: { type: "number", minimum: 0 },
              precioAnterior: { type: ["number", "null"], minimum: 0 },
              stock: { type: "integer", minimum: 0 },
              activa: { type: "boolean" },
            },
            required: ["varianteId"],
            additionalProperties: false,
          },
        },
        required: true,
      }),
    },
  ),
  def("cambiar_estado_pedido", "action", "Preparando el cambio de estado…", `Propone pasar un pedido a otro estado, con un comentario opcional. ${PROPOSAL}`, {
    pedidoId: id("Identificador del pedido."),
    estado: oneOf(ORDER_STATUSES, "NEW = nuevo, CONTACTED = contactado, AWAITING_PAYMENT = esperando pago, PAID = pagado, PREPARING = en preparación, SHIPPED = enviado, DELIVERED = entregado, CANCELLED = cancelado."),
    nota: opt(text("Comentario que queda en el historial (por ejemplo, el número de seguimiento del envío).", 500)),
  }),
  def("asignar_pedido", "action", "Preparando la asignación…", `Propone asignar un pedido a una persona del equipo de ventas, o dejarlo sin asignar. ${PROPOSAL}`, {
    pedidoId: id("Identificador del pedido."),
    vendedorId: {
      zod: z.string().min(1).max(40).nullable(),
      json: { type: ["string", "null"], description: "Identificador de la persona (de listar_vendedores), o null para dejarlo sin asignar." },
      required: true,
    },
  }),
  def("agregar_nota_pedido", "action", "Preparando la nota…", `Propone dejar una nota interna en un pedido o registrar un contacto con el comprador. ${PROPOSAL}`, {
    pedidoId: id("Identificador del pedido."),
    texto: text("Texto de la nota o del contacto.", 2000),
    tipo: opt(oneOf(["NOTE", "CALL", "EMAIL", "WHATSAPP"] as const, "NOTE = nota interna, CALL = llamada, EMAIL = email, WHATSAPP = WhatsApp.")),
  }),
  def(
    "responder_comentarios",
    "action",
    "Preparando las respuestas…",
    `Propone responder uno o varios comentarios de redes (hasta 20 de una vez), cada uno con su texto: en público, debajo de la publicación, o por privado, con un mensaje directo a quien comentó. Si piden variaciones, escribí un texto distinto para cada uno. ${PROPOSAL}`,
    {
      respuestas: {
        zod: z
          .array(z.object({ comentarioId: z.string().min(1).max(40), texto: z.string().trim().min(1).max(1000), modo: z.enum(["PUBLICO", "PRIVADO"]) }).strict())
          .min(1)
          .max(20),
        json: {
          type: "array",
          minItems: 1,
          maxItems: 20,
          description: "Una respuesta por comentario, con los identificadores de comentarios_pendientes.",
          items: {
            type: "object",
            properties: {
              comentarioId: { type: "string" },
              texto: { type: "string", maxLength: 1000, description: "Texto exacto que se va a publicar o enviar." },
              modo: { type: "string", enum: ["PUBLICO", "PRIVADO"], description: "PUBLICO = respuesta debajo de la publicación; PRIVADO = mensaje directo a quien comentó." },
            },
            required: ["comentarioId", "texto", "modo"],
            additionalProperties: false,
          },
        },
        required: true,
      },
    },
  ),
  def("responder_mensaje", "action", "Preparando el mensaje…", `Propone enviar un mensaje directo de Instagram o Messenger en una conversación. Meta lo permite hasta 24 horas después del último mensaje de la persona, o hasta 7 días si llegó por un anuncio (ver tiempoParaResponder; null = vencido). ${PROPOSAL}`, {
    conversacionId: id("Identificador de la conversación, de buscar_conversaciones."),
    texto: text("Texto exacto que se va a enviar.", 1000),
  }),
  def(
    "borrar_lead",
    "action",
    "Preparando el borrado…",
    `Propone borrar un lead junto con todo su historial. No se puede deshacer. Usala solo si lo piden de forma explícita y para un lead puntual. ${PROPOSAL}`,
    { leadId: id("Identificador del lead a borrar.") },
    true,
  ),
];

const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

const allowed = (t: ToolDef, role: StaffRole, opts: { allowActions: boolean }) => (!t.adminOnly || role === "ADMIN") && (t.kind === "read" || opts.allowActions);

/** Herramientas que se le ofrecen a la IA para este usuario. */
export function toolsFor(role: StaffRole, opts: { allowActions: boolean }): ToolDef[] {
  return TOOLS.filter((t) => allowed(t, role, opts));
}

/**
 * Valida una llamada pedida por la IA antes de ejecutarla. No alcanza con no ofrecerle una herramienta:
 * el permiso y los parámetros se vuelven a chequear acá, en el servidor, en cada ejecución.
 */
export function parseToolCall(
  name: string,
  raw: unknown,
  role: StaffRole,
  opts: { allowActions: boolean },
): { ok: true; def: ToolDef; input: unknown } | { ok: false; error: string } {
  const tool = BY_NAME.get(name);
  if (!tool) return { ok: false, error: "Esa herramienta no existe." };
  if (tool.adminOnly && role !== "ADMIN") return { ok: false, error: "No tenés permiso para eso." };
  if (tool.kind === "action" && !opts.allowActions) return { ok: false, error: "Las acciones del asistente están desactivadas." };
  const parsed = tool.input.safeParse(raw ?? {});
  if (!parsed.success) return { ok: false, error: `Parámetros inválidos: ${parsed.error.issues.map((i) => `${i.path.join(".") || "entrada"} (${i.code})`).join(", ")}` };
  return { ok: true, def: tool, input: parsed.data };
}

/** Formato de herramientas que pide la API de Anthropic. */
export function apiTools(defs: ToolDef[]): { name: string; description: string; input_schema: Record<string, unknown> }[] {
  return defs.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
}
