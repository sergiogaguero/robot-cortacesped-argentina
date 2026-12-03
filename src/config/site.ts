export const site = {
  url: "https://www.robotscortacesped.com.ar",
  name: "Robot Cortacésped Argentina",
  tagline: "Robots cortacésped con inteligencia artificial en Argentina",
  hookii: "https://hookii.com/",
  locale: "es_AR",
  lang: "es-AR",
  whatsapp: {
    number: "5492494028837",
    display: "+54 9 2494 02-8837",
  },
  email: "ventas@robotscortacesped.com.ar",
  instagram: "https://www.instagram.com/robotscortacesped_argentina/",
  terramow: "https://www.terramow.com/",
  location: { locality: "Buenos Aires", country: "AR" },
  exchangeRate: { fallback: 1565, ttlMinutes: 60, timeoutMs: 4000 },
  /** IVA que se suma a los precios de los productos (en los JSON van sin IVA; el sitio muestra el final). */
  iva: 0.21,
  googleSiteVerification: "1yzojphGNe10deN-CMqx2NHtcYYhzQPkoySsWLobITI",
} as const;

/** ID de Google Analytics 4 (G-XXXXXXX). Vacío = GA desactivado. */
export const gaId: string = import.meta.env.PUBLIC_GA_ID ?? "";

/** URL de la tienda online. Vacío = los botones "Comprar online" no se muestran. */
export const storeUrl: string = (import.meta.env.PUBLIC_STORE_URL ?? "").replace(/\/$/, "");
