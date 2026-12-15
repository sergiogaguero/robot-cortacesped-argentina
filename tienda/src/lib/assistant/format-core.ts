/**
 * Piezas chicas del asistente que no tocan la base (se pueden probar solas): cómo se le pasan los datos a
 * la IA, cuánto historial recuerda, los límites de uso y qué enlaces de su respuesta se pueden abrir.
 */

/**
 * Encierra el resultado de una herramienta como dato. Los textos de clientes viajan adentro, así que se
 * neutraliza cualquier intento de abrir o cerrar el bloque desde el contenido.
 */
export function asData(tool: string, payload: unknown, maxChars = 6000): string {
  let body = JSON.stringify(payload ?? null).replace(/<(\s*\/?\s*datos)/gi, "‹$1");
  if (body.length > maxChars) body = `${body.slice(0, maxChars)}…(recortado)`;
  return `<datos herramienta="${tool.replace(/[^a-z_]/gi, "")}">${body}</datos>`;
}

/** Últimos `turns` intercambios (pregunta + respuesta), empezando siempre por una pregunta. */
export function trimHistory<T extends { role: "user" | "assistant" }>(msgs: T[], turns: number): T[] {
  if (turns <= 0) return [];
  const out = msgs.slice(-turns * 2);
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

export function overHourlyLimit(countLastHour: number, max: number): boolean {
  return countLastHour >= max;
}

export type Segment = { type: "text"; text: string } | { type: "link"; text: string; href: string };

/** Solo rutas del panel de ventas: letras, números, guiones, barras y parámetros simples. */
const SAFE_HREF = /^\/panel\/[A-Za-z0-9\-_/]*(\?[A-Za-z0-9\-_=&]*)?$/;

/**
 * Parte la respuesta de la IA en texto y enlaces. Solo se convierte en enlace lo que apunta al panel de
 * ventas; cualquier otro destino (otro sitio, administración, javascript:) queda como texto plano.
 */
export function toSegments(text: string): Segment[] {
  const out: Segment[] = [];
  const push = (t: string) => {
    if (!t) return;
    const last = out[out.length - 1];
    if (last?.type === "text") last.text += t;
    else out.push({ type: "text", text: t });
  };
  const re = /\[([^\]\n]+)\]\(([^)\n]*)\)/g;
  let at = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    push(text.slice(at, m.index));
    const [, label, href] = m;
    if (SAFE_HREF.test(href) && !href.includes("//")) out.push({ type: "link", text: label, href });
    else push(label);
    at = m.index + m[0].length;
  }
  push(text.slice(at));
  return out;
}

/** Valida la pregunta antes de gastar una llamada a la IA. */
export function checkQuestion(q: string, maxChars: number): { ok: true; question: string } | { ok: false; error: string } {
  const question = q.trim();
  if (!question) return { ok: false, error: "Escribí una pregunta." };
  if (question.length > maxChars) return { ok: false, error: `La pregunta es muy larga (máximo ${maxChars} caracteres).` };
  return { ok: true, question };
}

/** Arma los turnos para la API, que exige que alternen: si quedaron dos seguidos del mismo lado, los junta. */
export function mergeTurns(msgs: { role: "user" | "assistant"; text: string }[]): { role: "user" | "assistant"; content: string }[] {
  const out: { role: "user" | "assistant"; content: string }[] = [];
  for (const m of msgs) {
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += `\n\n${m.text}`;
    else out.push({ role: m.role, content: m.text });
  }
  return out;
}

/** Inicio de la hora de reloj: la clave del cupo de preguntas por hora. */
export function hourBucket(now: Date): Date {
  const HOUR = 60 * 60 * 1000;
  return new Date(Math.floor(now.getTime() / HOUR) * HOUR);
}

/**
 * Como asData, pero para resultados con una lista que puede no entrar. En vez de cortar el texto por el
 * final (y perder justo lo último, o dejar una cantidad que no coincide), saca ítems enteros hasta que
 * entra: de una conversación se conservan los más nuevos; de una búsqueda, los primeros. `mostrados` y
 * `recortado` dicen la verdad sobre lo que quedó.
 */
export function asDataList(tool: string, base: Record<string, unknown>, key: string, items: unknown[], opts: { keep: "first" | "last"; maxChars?: number }): string {
  const maxChars = opts.maxChars ?? 6000;
  let kept = items;
  const build = () => asData(tool, { ...base, mostrados: kept.length, recortado: kept.length < items.length, [key]: kept }, Number.POSITIVE_INFINITY);
  let out = build();
  while (out.length > maxChars && kept.length > 1) {
    kept = opts.keep === "last" ? kept.slice(1) : kept.slice(0, -1);
    out = build();
  }
  // Un solo ítem que no entra: se corta el texto, que es lo único que queda por hacer.
  return out.length > maxChars ? asData(tool, { ...base, mostrados: kept.length, recortado: true, [key]: kept }, maxChars) : out;
}

const ACTION_TOOLS = ["agendar_seguimiento", "cambiar_estado_lead", "asignar_lead", "agregar_nota", "marcar_comentario_atendido", "borrar_lead", "crear_lead", "crear_cliente", "crear_pedido", "crear_producto", "editar_producto", "cambiar_estado_pedido", "asignar_pedido", "agregar_nota_pedido", "responder_comentarios", "responder_mensaje"];
const CLAIMS_PROPOSAL = /propus|propuesta|falta\s+(que\s+)?confirm|toc[aá]\s+(en\s+)?confirmar|pendiente de confirm/i;

/**
 * Si la respuesta habla de una propuesta pero en esta vuelta no se usó ninguna herramienta de acción, no
 * hay tarjeta para confirmar: se avisa, para que nadie crea que algo quedó agendado.
 */
export function proposalNote(text: string, toolsUsed: string[]): string {
  if (!CLAIMS_PROPOSAL.test(text) || toolsUsed.some((t) => ACTION_TOOLS.includes(t))) return text;
  return `${text}\n\n(No se creó ninguna propuesta. Pedímelo de nuevo.)`;
}

export type ChatItem =
  | { kind: "message"; at: number; id: string; role: "user" | "assistant"; text: string }
  | { kind: "action"; at: number; id: string; /** Nombre de la acción (para marcar las que no se pueden deshacer) */ type?: string; summary: string; status: "PENDING" | "CONFIRMED" | "CANCELLED" | "FAILED"; result: string | null };

/**
 * Mensajes y propuestas en una sola línea de tiempo. Las propuestas anteriores al primer mensaje visible no
 * se muestran, y sin mensajes no se muestra ninguna. Una propuesta se crea mientras se arma la respuesta,
 * así que queda justo antes del mensaje que la anuncia.
 */
export function buildTimeline(
  messages: { id: string; role: string; text: string; createdAt: Date }[],
  actions: { id: string; type?: string; summary: string; status: "PENDING" | "CONFIRMED" | "CANCELLED" | "FAILED"; result: string | null; createdAt: Date }[],
): ChatItem[] {
  if (!messages.length) return [];
  const oldest = Math.min(...messages.map((m) => m.createdAt.getTime()));
  const items: ChatItem[] = [
    ...messages.map((m) => ({ kind: "message" as const, at: m.createdAt.getTime(), id: m.id, role: m.role === "assistant" ? ("assistant" as const) : ("user" as const), text: m.text })),
    ...actions.filter((a) => a.createdAt.getTime() >= oldest).map((a) => ({ kind: "action" as const, at: a.createdAt.getTime(), id: a.id, type: a.type, summary: a.summary, status: a.status, result: a.result })),
  ];
  return items.sort((x, y) => x.at - y.at);
}

/** Une lo que ya estaba escrito con lo que se va dictando por voz, sin pasar el largo máximo de la pregunta. */
export function mergeDictation(base: string, transcript: string, maxChars: number): string {
  const said = transcript.trim();
  if (!said) return base;
  const start = base.trimEnd();
  return (start ? `${start} ${said}` : said).slice(0, maxChars);
}
