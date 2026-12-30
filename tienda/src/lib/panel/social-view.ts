/** Qué charlas muestra Mensajes de redes y cómo se responde. Sin dependencias del servidor, para poder probarlo. */
export type Vista = "atender" | "sinleer" | "todas" | "esperan" | "ia" | "precio";
export type FiltroCharlas = { vista: Vista; red: "INSTAGRAM" | "FACEBOOK" | ""; q: string };

/** "Para atender" abre con ?atender=1: así la abren la app y los avisos. */
export function vistaDe(p: (clave: string) => string): Vista {
  if (p("atender") === "1") return "atender";
  if (p("ver") === "ia" || p("ver") === "precio") return p("ver") as Vista;
  if (p("esperan") === "1") return "esperan";
  if (p("sinleer") === "1") return "sinleer";
  return "todas";
}

export function redDe(valor: string): FiltroCharlas["red"] {
  const r = valor.toUpperCase();
  return r === "INSTAGRAM" || r === "FACEBOOK" ? r : "";
}

/** Los parámetros de la dirección, sin la charla abierta. */
export function parametros(f: FiltroCharlas): Record<string, string> {
  const vista: Record<string, string> = f.vista === "todas" ? {} : f.vista === "ia" || f.vista === "precio" ? { ver: f.vista } : { [f.vista]: "1" };
  return { ...vista, ...(f.red ? { red: f.red.toLowerCase() } : {}), ...(f.q ? { q: f.q } : {}) };
}

export function enlace(f: FiltroCharlas, charla?: string): string {
  const s = new URLSearchParams({ ...parametros(f), ...(charla ? { c: charla } : {}) }).toString();
  return `/panel/redes${s ? `?${s}` : ""}`;
}

/** Desde el CRM no se puede enviar si Meta no habilitó Messenger o si venció el plazo: se copia y se pega en Business Suite. */
export function porBusinessSuite(platform: string, messengerDirecto: boolean, enPlazo: boolean): boolean {
  return !enPlazo || (platform === "FACEBOOK" && !messengerDirecto);
}
