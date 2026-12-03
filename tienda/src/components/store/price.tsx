import { formatMoney, type PriceView } from "@/lib/pricing";
import { cn } from "@/components/ui/cn";

/**
 * Bloque de precio. Recibe la vista ya calculada (priceView) y muestra cada línea solo si la
 * función correspondiente está activa en la configuración. Sirve en servidor y en cliente.
 */
export function PriceBlock({
  view,
  rate,
  variant = "full",
  fromLabel = false,
  className,
}: {
  view: PriceView | null;
  rate: number;
  /** "full" = ficha de producto · "compact" = tarjeta del catálogo */
  variant?: "full" | "compact";
  /** Antepone "Desde" (productos con varias versiones) */
  fromLabel?: boolean;
  className?: string;
}) {
  if (!view) {
    return <p className={cn("font-semibold text-fg", variant === "full" ? "text-2xl" : "text-base", className)}>Consultar precio</p>;
  }
  const money = (n: number) => formatMoney(n, view.currency);
  const ars = (n: number) => formatMoney(n, "ARS");
  const full = variant === "full";

  return (
    <div className={cn("space-y-1", className)}>
      {view.compareAt != null && (
        <p className="text-sm text-muted">
          <span className="sr-only">Precio anterior: </span>
          <s>{money(view.compareAt)}</s>
          <span className="ml-2 rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
            -{Math.round((1 - view.amount / view.compareAt) * 100)}%
          </span>
        </p>
      )}
      <p className={cn("font-bold tabular-nums text-fg", full ? "text-3xl" : "text-xl")}>
        {fromLabel && <span className={cn("mr-1 font-medium text-muted", full ? "text-base" : "text-sm")}>Desde</span>}
        {money(view.amount)}
      </p>
      {view.ars != null && (
        <p className={cn("tabular-nums text-muted", full ? "text-sm" : "text-xs")}>
          ≈ {ars(view.ars)} <span className="whitespace-nowrap">al dólar {ars(rate)}</span>
        </p>
      )}
      {view.transfer && (
        <p className={cn("font-semibold text-success", full ? "text-sm" : "text-xs")}>
          {money(view.transfer.amount)}
          {view.transfer.ars != null && full && <span className="font-normal"> (≈ {ars(view.transfer.ars)})</span>} con transferencia o
          efectivo (-{view.transfer.pct}%)
        </p>
      )}
      {view.installments && full && (
        <p className="text-sm text-fg">
          {view.installments.count} cuotas{view.installments.label ? ` ${view.installments.label}` : ""} de{" "}
          <strong className="tabular-nums">{money(view.installments.each)}</strong>
          {view.installments.eachArs != null && <span className="text-muted"> (≈ {ars(view.installments.eachArs)})</span>}
        </p>
      )}
      {view.installments && !full && (
        <p className="text-xs text-fg">
          {view.installments.count} cuotas{view.installments.label ? ` ${view.installments.label}` : ""}
        </p>
      )}
      {view.withoutTaxes && (
        <p className={cn("text-muted", full ? "text-xs" : "text-[11px]")}>
          Precio sin impuestos nacionales: {money(view.withoutTaxes.amount)}
          {view.withoutTaxes.ars != null && full && ` (≈ ${ars(view.withoutTaxes.ars)})`}
          {full && " — Ley 27.743"}
        </p>
      )}
    </div>
  );
}
