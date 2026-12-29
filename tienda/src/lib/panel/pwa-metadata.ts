import type { Metadata } from "next";

/** Metadatos comunes del panel y de administración: no se indexan y se pueden instalar como app. */
export const panelMetadata: Metadata = {
  robots: { index: false },
  manifest: "/panel.webmanifest",
  icons: { icon: "/brand/logo.png", apple: "/panel-icon-192.png" },
  appleWebApp: { capable: true, title: "Robots CRM" },
};
