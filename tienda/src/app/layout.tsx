import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { getSettings } from "@/lib/settings";
import { themeOverrides } from "@/themes";
import { env } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    metadataBase: new URL(env.appUrl),
    title: { default: `${s.store.name} — Tienda online`, template: `%s | ${s.store.name}` },
    description: s.branding.tagline,
    icons: { icon: "/brand/logo.png" },
    openGraph: { siteName: s.store.name, locale: "es_AR", type: "website" },
  };
}

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  return (
    <html lang="es-AR" data-theme={s.branding.theme} style={themeOverrides(s.branding.primaryColor)}>
      <body>{children}</body>
    </html>
  );
}
