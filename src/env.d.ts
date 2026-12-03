/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_GA_ID?: string;
  /** URL de la tienda online (ej. https://tienda.robotscortacesped.com.ar). Vacío = sin botón "Comprar online". */
  readonly PUBLIC_STORE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// gtag.js se inserta solo cuando PUBLIC_GA_ID está definido (ver BaseLayout.astro)
declare function gtag(...args: unknown[]): void;
