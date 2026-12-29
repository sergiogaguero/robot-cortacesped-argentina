/** Armado de los avisos push. Sin dependencias del servidor, para poder probarlo. */

export type Aviso = { titulo: string; texto: string; url: string; tag: string; silencioso: boolean; tomarId?: string };

const MAX_TEXTO = 140;

const horaArgentina = new Intl.DateTimeFormat("en-US", { timeZone: "America/Argentina/Buenos_Aires", hour: "numeric", hourCycle: "h23" });

/** ¿La hora de Argentina está entre `desde` (incluida) y `hasta` (excluida)? Admite horarios que cruzan la medianoche. */
export function enHorario(ahora: Date, desde: number, hasta: number): boolean {
  const h = Number(horaArgentina.format(ahora));
  return desde <= hasta ? h >= desde && h < hasta : h >= desde || h < hasta;
}

export function avisoMensaje(c: { id: string; nombre: string; red: string; texto: string | null }): Aviso {
  const t = c.texto?.trim() || "Mensaje nuevo";
  return {
    titulo: `${c.nombre} · ${c.red}`,
    texto: t.length > MAX_TEXTO ? `${t.slice(0, MAX_TEXTO - 1)}…` : t,
    url: `/panel/redes?c=${c.id}`,
    tag: `conv-${c.id}`, // un aviso por charla: el nuevo reemplaza al anterior
    silencioso: false,
  };
}

/** Varios mensajes seguidos de la misma persona dan un solo aviso, salvo que en el medio ya le hayamos contestado. */
export function debeAvisar(c: { ultimoAvisoAt: Date | null; contestadoDesdeUltimoAviso: boolean }, ahora: Date, minGapMin: number): boolean {
  if (!c.ultimoAvisoAt || c.contestadoDesdeUltimoAviso) return true;
  return ahora.getTime() - c.ultimoAvisoAt.getTime() >= minGapMin * 60_000;
}

/** Servicios de avisos de Chrome / Samsung / Edge, Firefox y Safari. */
const PUSH_HOSTS = ["googleapis.com", "google.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];

/** El servidor le hace pedidos a esta dirección, que manda el navegador: solo se aceptan los servicios conocidos. */
export function endpointValido(endpoint: string): boolean {
  let u: URL;
  try {
    u = new URL(endpoint);
  } catch {
    return false;
  }
  return u.protocol === "https:" && !u.port && PUSH_HOSTS.some((h) => u.hostname.endsWith(`.${h}`));
}
