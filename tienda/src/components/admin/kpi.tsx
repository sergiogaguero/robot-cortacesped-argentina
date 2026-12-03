import Link from "next/link";
import { Card, cn } from "@/components/ui";
import { PERIODS, type PeriodKey } from "@/lib/admin/period";

/**
 * Tarjeta de indicador con variación vs. período anterior.
 * `lowerIsBetter` invierte el color (ej. tiempo de respuesta: bajar es bueno).
 */
export function KpiCard({
  label,
  value,
  sub,
  trend,
  trendLabel,
  lowerIsBetter,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  trend?: number | null;
  trendLabel?: string;
  lowerIsBetter?: boolean;
  tone?: "warning";
}) {
  const hasTrend = trend !== undefined;
  const good = trend != null && (lowerIsBetter ? trend <= 0 : trend >= 0);
  const flat = trend != null && Math.abs(trend) < 0.5;
  return (
    <Card className={cn("p-4", tone === "warning" && "border-warning/40 bg-warning-soft")}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-fg">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted tabular-nums">{sub}</p>}
      {hasTrend && (
        <p className="mt-1.5 text-xs text-muted">
          {trend == null ? (
            <span>sin datos para comparar</span>
          ) : (
            <>
              <span className={cn("font-semibold", flat ? "text-muted" : good ? "text-success" : "text-danger")}>
                <span aria-hidden>{flat ? "■" : trend > 0 ? "▲" : "▼"}</span> {trend > 0 ? "+" : ""}
                {new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(trend)} %
              </span>{" "}
              {trendLabel}
            </>
          )}
        </p>
      )}
    </Card>
  );
}

/** Selector de período (links con ?periodo=). */
export function PeriodSelect({ current }: { current: PeriodKey }) {
  return (
    <nav aria-label="Período" className="flex flex-wrap gap-1 rounded-[var(--radius-sm)] border border-line bg-surface p-1">
      {PERIODS.map((p) => (
        <Link
          key={p.key}
          href={p.key === "30d" ? "/admin" : `/admin?periodo=${p.key}`}
          aria-current={p.key === current ? "page" : undefined}
          className={cn(
            "rounded-[var(--radius-sm)] px-3 py-1.5 text-sm font-medium",
            p.key === current ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-fg",
          )}
        >
          {p.label}
        </Link>
      ))}
    </nav>
  );
}
