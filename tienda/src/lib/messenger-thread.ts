/** Nombre y enlace de una charla de Messenger, tal como los da Meta. Sin dependencias del servidor, para poder probarlo. */
export type GraphThread = { participants?: { data?: { id: string; name?: string }[] }; link?: string };
export type ThreadInfo = { name: string | null; link: string | null };

/** Meta manda el enlace sin dominio ("/pagina/inbox/123"). Solo se aceptan direcciones de Facebook: el botón lo abre. */
export function enlaceBandeja(link: string | undefined): string | null {
  if (!link) return null;
  try {
    const url = new URL(link, "https://www.facebook.com");
    return url.protocol === "https:" && /(^|\.)facebook\.com$/.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

export function datosDeCharla(threads: GraphThread[] | undefined, participantId: string): ThreadInfo {
  for (const t of threads ?? []) {
    const persona = t.participants?.data?.find((p) => p.id === participantId);
    if (persona) return { name: persona.name?.trim() || null, link: enlaceBandeja(t.link) };
  }
  return { name: null, link: null };
}

/** Rechazos que van a repetirse con cualquier charla (permiso, clave vencida, límite de uso): no sirve seguir probando. */
export function rechazoGeneral(code: number | undefined): boolean {
  return code != null && ([3, 4, 10, 17, 32, 190, 613, 80006].includes(code) || (code >= 200 && code < 300));
}
