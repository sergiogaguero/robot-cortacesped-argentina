import Link from "next/link";
import { Badge, type Tone } from "@/components/ui";
import { formatDate, orderCode, timeAgo } from "@/lib/format";
import { ACTIVITY_LABEL } from "@/lib/panel/common";
import type { TimelineActivity } from "@/lib/panel/queries";

const TONE: Record<string, Tone> = {
  STATUS_CHANGE: "info",
  NOTE: "neutral",
  EMAIL: "accent",
  CALL: "success",
  WHATSAPP: "success",
  SYSTEM: "neutral",
};

/** Línea de tiempo del CRM (más nuevo arriba). */
export function Timeline({
  activities,
  showContext = false,
  empty = "Todavía no hay actividad.",
}: {
  activities: TimelineActivity[];
  /** Muestra a qué pedido / lead pertenece cada actividad */
  showContext?: boolean;
  empty?: string;
}) {
  if (!activities.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {activities.map((a) => (
        <li key={a.id} className="relative">
          <span className="absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full border-2 border-surface bg-primary" aria-hidden />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <Badge tone={TONE[a.type] ?? "neutral"}>{ACTIVITY_LABEL[a.type] ?? a.type}</Badge>
            <span title={formatDate(a.createdAt, true)}>{timeAgo(a.createdAt)}</span>
            <span>· {a.user?.name ?? "Sistema"}</span>
            {showContext && a.order && (
              <Link href={`/panel/pedidos/${a.order.id}`} className="font-medium text-primary hover:underline">
                {orderCode(a.order.number)}
              </Link>
            )}
            {showContext && a.lead && (
              <Link href={`/panel/leads/${a.lead.id}`} className="font-medium text-primary hover:underline">
                Lead {a.lead.name ?? ""}
              </Link>
            )}
          </div>
          <p className="mt-1 text-sm whitespace-pre-wrap text-fg">{a.message}</p>
        </li>
      ))}
    </ol>
  );
}
