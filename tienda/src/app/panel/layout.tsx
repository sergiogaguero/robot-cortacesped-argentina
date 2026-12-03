import { PanelShell } from "@/components/panel/shell";
import { requireStaff } from "@/lib/auth";

export const metadata = { robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return <PanelShell user={user}>{children}</PanelShell>;
}
