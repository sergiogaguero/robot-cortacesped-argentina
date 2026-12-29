/** Datos para instalar el panel como app. Es público a propósito: no contiene información privada. */
export const dynamic = "force-static";

export function GET() {
  return new Response(
    JSON.stringify({
      id: "/panel",
      name: "Robots CRM",
      short_name: "Robots CRM",
      description: "Panel de ventas",
      lang: "es-AR",
      start_url: "/panel/redes?atender=1",
      scope: "/",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#ffffff",
      icons: [
        { src: "/panel-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/panel-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/panel-icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    }),
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
