import { PanelShell } from "@/components/panel/shell";
import { requireAdmin } from "@/lib/auth";
import { panelMetadata } from "@/lib/panel/pwa-metadata";

export const metadata = panelMetadata;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return <PanelShell user={user}>{children}</PanelShell>;
}
