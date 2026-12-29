/**
 * Ayuda del panel de ventas que consulta el asistente (herramienta ayuda_app). Una entrada por tarea del
 * vendedor, escrita a partir de las pantallas reales. Si cambia una pantalla, se actualiza acá.
 * No incluye pantallas de administración: el asistente no explica ni toca esa parte.
 */
export const HELP: { title: string; keywords: string[]; text: string }[] = [
  {
    title: "Pantalla Hoy: qué hay pendiente",
    keywords: ["hoy", "pendientes", "urgente", "atrasado", "tareas", "inicio"],
    text: "Panel → Hoy muestra lo que está esperando respuesta, de lo más urgente a lo menos: charlas para atender, seguimientos agendados para hoy o atrasados, mensajes de Instagram y Messenger sin responder (con el tiempo que queda del plazo de Meta), leads y pedidos nuevos sin contactar, y comentarios pendientes. Un vendedor ve lo suyo y lo sin asignar; un administrador puede ver todo el equipo desde el selector de arriba a la derecha.",
  },
  {
    title: "Agendar un seguimiento o próximo contacto",
    keywords: ["seguimiento", "agendar", "recordatorio", "proximo", "contacto", "llamar", "volver"],
    text: "Abrí la ficha del lead o del pedido y buscá el cuadro “Próximo contacto”. Elegí la fecha (hay atajos: mañana, en 3 días, en 1 semana, en 2 semanas), escribí una nota corta con lo que hay que hacer y guardá. Ese día aparece en Panel → Hoy y queda registrado en el historial. Para quitarlo, usá la opción de quitar el próximo contacto en el mismo cuadro.",
  },
  {
    title: "Cargar un lead a mano",
    keywords: ["lead", "nuevo", "cargar", "crear", "agregar", "consulta"],
    text: "Panel → Leads → botón para cargar un lead nuevo. Completá al menos nombre, email o teléfono; podés sumar producto de interés, campaña y el mensaje o consulta. Si marcás que es para vos, queda asignado a tu nombre.",
  },
  {
    title: "Buscar y filtrar leads",
    keywords: ["lead", "buscar", "filtrar", "encontrar", "listado", "asignados"],
    text: "Panel → Leads. El buscador acepta nombre, email, teléfono, campaña o producto. Arriba están las pestañas por estado y la casilla “Asignados a mí”. Tocá un lead para abrir su ficha.",
  },
  {
    title: "Cambiar el estado de un lead",
    keywords: ["estado", "lead", "contactado", "calificado", "ganado", "perdido", "cambiar"],
    text: "En la ficha del lead, cuadro “Estado”: elegí Nuevo, Contactado, Calificado, Ganado o Perdido y guardá. El cambio queda en el historial. El primer contacto que registres marca el lead como contactado.",
  },
  {
    title: "Asignar un lead a un vendedor",
    keywords: ["asignar", "vendedor", "lead", "derivar", "pasar", "reasignar"],
    text: "En la ficha del lead, cuadro “Vendedor asignado”: elegí a la persona (o “Sin asignar”) y guardá. Desde el listado de leads también podés elegir varios y asignarlos juntos con “Con los elegidos”.",
  },
  {
    title: "Dejar una nota o registrar un contacto en un lead",
    keywords: ["nota", "comentario", "interno", "registrar", "llamada", "whatsapp", "email", "historial"],
    text: "En la ficha del lead, cuadro “Nota o contacto”: elegí el tipo (Nota, Llamada, Email o WhatsApp), escribí el comentario y guardá. Las notas son internas: el cliente no las ve. Todo queda en el Historial de la ficha.",
  },
  {
    title: "Convertir un lead en cliente",
    keywords: ["convertir", "cliente", "lead", "ficha", "crear"],
    text: "En la ficha del lead, cuadro “Cliente”: creá la ficha de cliente con los datos del lead para seguirlo en el CRM. Después lo encontrás en Panel → Clientes con sus pedidos y leads.",
  },
  {
    title: "Importar leads de Meta",
    keywords: ["importar", "meta", "csv", "archivo", "sincronizar", "facebook", "formulario"],
    text: "Panel → Leads → Importar. Hay dos caminos: “Sincronizar con Meta” trae los leads de tus formularios de Facebook e Instagram; “Importar archivo CSV / TSV” acepta el archivo exportado desde Meta Business Suite (Centro de clientes potenciales) o Ads Manager y muestra una vista previa antes de importar.",
  },
  {
    title: "Exportar leads a una planilla",
    keywords: ["exportar", "descargar", "planilla", "excel", "csv", "leads"],
    text: "Panel → Leads → botón de descarga (“Descargar todos los leads en una planilla”). Baja un archivo CSV que se abre con Excel o Google Sheets.",
  },
  {
    title: "Ver y buscar pedidos",
    keywords: ["pedido", "pedidos", "buscar", "codigo", "compra", "orden"],
    text: "Panel → Pedidos lista las solicitudes de compra de la tienda. El buscador acepta nombre, email, teléfono o código (por ejemplo RC-00012). Hay pestañas por estado y la casilla “Asignados a mí”. Tocá un pedido para ver productos, importes, entrega, pago e historial.",
  },
  {
    title: "Cargar un pedido a mano",
    keywords: ["pedido", "nuevo", "cargar", "crear", "venta", "manual"],
    text: "Panel → Pedidos → nuevo pedido. Completá los datos del comprador (nombre, email, teléfono, documento y condición frente al IVA), elegí los productos, la entrega y el medio de pago, y en Notas dejá lo acordado con el comprador. Al final tocá “Crear pedido”.",
  },
  {
    title: "Cambiar el estado o el vendedor de un pedido",
    keywords: ["pedido", "estado", "pagado", "enviado", "entregado", "cancelar", "asignar"],
    text: "En la ficha del pedido, en “Acciones”: elegí el nuevo estado (contactado, esperando pago, pagado, en preparación, enviado, entregado o cancelado) con un comentario opcional, y el vendedor asignado. Los cambios quedan en el historial del pedido.",
  },
  {
    title: "Responder mensajes de Instagram y Facebook",
    keywords: ["mensaje", "mensajes", "responder", "instagram", "facebook", "messenger", "redes", "chat", "directo"],
    text: "Panel → Mensajes de redes. Elegí la conversación a la izquierda, escribí tu respuesta y enviá. “Para atender” junta las charlas que esperan a una persona: con “Lo tomo yo” el equipo ve quién la tiene, y con “Resuelto” sale de la lista. Meta deja responder hasta 24 horas después del último mensaje de la persona, o hasta 7 días si llegó por un anuncio: pasado ese plazo hay que contestar desde la app de Instagram o Facebook. Con “⚡ Respuesta rápida” insertás un texto ya armado y lo podés editar antes de enviar.",
  },
  {
    title: "Crear un lead desde una conversación de redes",
    keywords: ["lead", "conversacion", "redes", "crear", "mensaje"],
    text: "En Panel → Mensajes de redes, con la conversación abierta, usá la opción para crear el lead: queda vinculado a esa conversación y desde su ficha podés volver al chat.",
  },
  {
    title: "Respuestas rápidas",
    keywords: ["respuesta", "rapida", "plantilla", "texto", "armado", "precio"],
    text: "Son textos listos con datos que se completan solos (nombre, vendedor, precios y enlaces del catálogo). Se usan con “⚡ Respuesta rápida” en Mensajes de redes y Comentarios, y con “💬 WhatsApp con plantilla” en la ficha de lead y de pedido. El texto se puede editar antes de enviar. Las carga y edita un administrador.",
  },
  {
    title: "Responder comentarios de publicaciones",
    keywords: ["comentario", "comentarios", "responder", "publicacion", "publica", "privado", "atendido"],
    text: "Panel → Comentarios muestra los comentarios nuevos de tus publicaciones. “Responder” publica una respuesta pública. “Responder por privado” le manda un mensaje directo a quien comentó (ideal para “¿Precio?”): Meta permite uno por comentario y dentro de los 7 días. “Marcar atendido” lo saca de pendientes sin responder.",
  },
  {
    title: "Buscar clientes y ver su historial",
    keywords: ["cliente", "clientes", "buscar", "historial", "compras", "ficha"],
    text: "Panel → Clientes. El buscador acepta nombre, email, teléfono, documento, localidad o etiqueta. La ficha muestra sus datos, pedidos, leads, total comprado y el historial, y permite dejar una nota o registrar un contacto.",
  },
  {
    title: "Exportar clientes a una planilla",
    keywords: ["exportar", "descargar", "planilla", "excel", "csv", "clientes"],
    text: "Panel → Clientes → botón de descarga (“Descargar todos los clientes en una planilla”). Baja un archivo CSV que se abre con Excel o Google Sheets.",
  },
  {
    title: "Consultar productos, precios y stock",
    keywords: ["producto", "productos", "precio", "stock", "catalogo", "variantes"],
    text: "Panel → Productos muestra el catálogo de la tienda con marca, precio, variantes, estado y si hay stock. El buscador acepta nombre, marca, modelo o SKU.",
  },
  {
    title: "Contactar por WhatsApp a un lead o comprador",
    keywords: ["whatsapp", "escribir", "contactar", "telefono", "plantilla"],
    text: "En la ficha del lead o del pedido están los botones de contacto. “💬 WhatsApp con plantilla” abre WhatsApp con un texto ya armado que podés editar. Después registrá el contacto en “Nota o contacto” para que quede en el historial.",
  },
  {
    title: "Qué puede hacer el asistente",
    keywords: ["asistente", "ayuda", "chat", "preguntar", "acciones", "puede"],
    text: "Panel → Asistente, o el botón flotante de abajo a la derecha, que lo abre como un panel al costado sin sacarte de la pantalla en la que estás. Con “🗑 Limpiar chat” borrás la conversación. Le podés preguntar por tus pendientes, leads, mensajes y comentarios de redes, pedidos y clientes, y cómo se hace algo en el panel. También puede proponer acciones: cargar un lead nuevo, dar de alta un cliente, cargar un pedido (con los precios del catálogo), cambiar el estado de un pedido, asignarlo o dejarle una nota, dar de alta o editar un producto (precio, stock, estado, descripción…), responder comentarios (de a varios, en público o por privado) o un mensaje directo, agendar un seguimiento, cambiar el estado de un lead, asignarlo, dejar una nota o dar por atendido un comentario. A un administrador, además, le puede proponer borrar un lead. Cada acción aparece como una tarjeta y no se hace hasta que tocás Confirmar; una propuesta sin confirmar vence a las 24 horas. En Chrome y Safari podés dictar la pregunta con el botón del micrófono (🎤): lo que decís queda escrito en la caja para revisarlo antes de enviar. Lo que envía a un cliente aparece entero en la tarjeta antes de confirmar. no borra pedidos ni clientes, no cambia los productos ni los importes de un pedido ya cargado y no toca la configuración. Solo responde sobre la tienda, las ventas y el panel, y la conversación la ves solo vos.",
  },
  {
    title: "Modo claro u oscuro del panel",
    keywords: ["modo", "oscuro", "claro", "tema", "apariencia", "noche", "colores"],
    text: "Cada persona elige cómo ve el panel: con el botón “☾ Oscuro / ☀ Claro” abajo del menú, o en Mi perfil → Apariencia. Por defecto es claro. Se guarda en tu cuenta y no cambia lo que ven las demás personas ni la tienda.",
  },
  {
    title: "Cambiar mis datos o mi contraseña",
    keywords: ["perfil", "contrasena", "nombre", "telefono", "datos", "cuenta"],
    text: "Panel → Mi perfil (abajo a la izquierda). En “Mis datos” cambiás nombre y teléfono; en “Cambiar contraseña” ponés la actual y la nueva dos veces.",
  },
];

const STOP = new Set(["como", "para", "puedo", "puede", "hacer", "hago", "quiero", "donde", "cual", "cuando", "tengo", "sobre", "desde", "esta", "este", "unos", "unas", "algo", "debo", "que", "los", "las", "una", "del", "con", "por", "mis", "mas", "hay"]);

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const words = (s: string) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
/** Compara por el comienzo de la palabra, para que "agendo" encuentre "agendar". */
const stem = (w: string) => w.slice(0, 5);

/** Entradas de ayuda más parecidas a la consulta (por palabras del título y las palabras de búsqueda). */
export function searchHelp(query: string, max = 3): { title: string; text: string }[] {
  const q = [...new Set(words(query).map(stem))];
  if (!q.length) return [];
  return HELP.map((h, i) => {
    const hay = new Set(words(`${h.title} ${h.keywords.join(" ")}`).map(stem));
    return { h, i, score: q.filter((w) => hay.has(w)).length };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, max)
    .map(({ h }) => ({ title: h.title, text: h.text }));
}
