/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_GA_ID?: string;
  /** URL de la tienda online (ej. https://tienda.robotscortacesped.com.ar). Vacío = sin botón "Comprar online". */
  readonly PUBLIC_STORE_URL?: string;
  /** URL del CRM de donde salen los productos y la cotización. Vacío = PUBLIC_STORE_URL o la tienda por defecto. */
  readonly PUBLIC_CRM_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// gtag.js se inserta solo cuando PUBLIC_GA_ID está definido (ver BaseLayout.astro)
declare function gtag(...args: unknown[]): void;
