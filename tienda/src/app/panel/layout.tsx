import { PanelShell } from "@/components/panel/shell";
import { requireStaff } from "@/lib/auth";
import { panelMetadata } from "@/lib/panel/pwa-metadata";

export const metadata = panelMetadata;
// El asistente se puede usar desde cualquier pantalla del panel y una pregunta puede tardar varios segundos.
export const maxDuration = 60;

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return <PanelShell user={user}>{children}</PanelShell>;
}
