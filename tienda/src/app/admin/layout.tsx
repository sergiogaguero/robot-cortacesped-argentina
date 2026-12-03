import { PanelShell } from "@/components/panel/shell";
import { requireAdmin } from "@/lib/auth";

export const metadata = { robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return <PanelShell user={user}>{children}</PanelShell>;
}
