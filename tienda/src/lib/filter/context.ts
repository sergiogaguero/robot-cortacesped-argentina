import "server-only";
import { listActiveProducts } from "@/lib/catalog";
import { env } from "@/lib/env";
import { getExchangeRate } from "@/lib/exchange";
import { formatMoney, toARS } from "@/lib/pricing";
import type { Settings } from "@/lib/settings-schema";
import type { Control } from "./control";
import { nombreVersion, type Oferta } from "./models";
import type { Contexto } from "./think";

/** Lo que el filtro toma de la tienda: catálogo con precios, cotización, textos y direcciones. */

/** Cada producto, o cada versión si las tiene. Los textos ponen el precio en dólares: con otra moneda no hay ofertas. */
export async function ofertasDelCatalogo(s: Settings): Promise<Oferta[]> {
  if (s.currency.base !== "USD") return [];
  const productos = await listActiveProducts({ sort: "superficie" });
  return productos.flatMap((p): Oferta[] => {
    const url = `${env.appUrl}/productos/${p.slug}`;
    if (!p.variants.length) return p.price ? [{ slug: p.slug, version: null, nombre: p.name, precio: p.price, enStock: p.inStock, url }] : [];
    return p.variants.flatMap((v) =>
      v.price ? [{ slug: p.slug, version: v.name, nombre: nombreVersion(p.name, v.name), precio: v.price, enStock: p.inStock && (v.stock == null || v.stock > 0), url }] : [],
    );
  });
}

export async function contextoDe(s: Settings, nombre: string | null): Promise<Contexto> {
  const [catalogo, cotizacion] = await Promise.all([ofertasDelCatalogo(s), getExchangeRate(s)]);
  const sitio = s.store.mainSiteUrl.replace(/\/$/, "");
  return {
    nombre,
    filas: s.filter.models,
    chico: s.filter.smaller,
    catalogo,
    pesos: (usd) => (s.currency.showARS ? formatMoney(toARS(usd, "USD", cotizacion.rate), "ARS") : null),
    plantillas: s.filter.texts,
    contestaDudas: s.filter.answerQuestions,
    whatsapp: s.store.whatsapp.replace(/\D/g, ""),
    sitios: [env.appUrl, ...(sitio ? [sitio, sitio.replace("://www.", "://")] : [])],
    ahora: new Date(),
  };
}

/** Para trabajar tienen que estar prendidas la IA general y la de respuestas. */
export const controlDe = (s: Settings): Control => ({ ...s.filter, enabled: s.filter.enabled && s.ai.enabled, desde: s.notifications.push.soundFrom, hasta: s.notifications.push.soundTo });
