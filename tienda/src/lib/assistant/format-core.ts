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
