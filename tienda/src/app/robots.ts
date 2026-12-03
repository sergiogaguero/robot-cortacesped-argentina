import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/panel", "/admin", "/api", "/checkout", "/cuenta", "/carrito", "/pedido", "/ingresar"] }],
    sitemap: `${env.appUrl}/sitemap.xml`,
  };
}
