import "server-only";
import { env } from "./env";

/**
 * El sitio principal (robotscortacesped.com.ar) es estático y lee los productos del CRM al publicarse.
 * Cuando cambia un producto se le pide a Vercel que lo vuelva a publicar (Deploy Hook en
 * WEB_DEPLOY_HOOK_URL). Sin la variable no hace nada. Nunca frena el guardado: si falla, solo avisa.
 */
export async function rebuildWeb(reason: string): Promise<void> {
  if (!env.webDeployHook) return;
  try {
    const res = await fetch(env.webDeployHook, { method: "POST", signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!res.ok) console.warn(`Deploy de la web (${reason}): respondió ${res.status}`);
  } catch (e) {
    console.warn(`Deploy de la web (${reason}): no se pudo pedir`, e);
  }
}
