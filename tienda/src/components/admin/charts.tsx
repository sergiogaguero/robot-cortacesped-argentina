/**
 * Gráficos del tablero de métricas, hechos a mano (sin librerías).
 * Reglas: un solo color de acento (var(--color-primary)) + su versión tenue para comparar,
 * textos con tokens del tema (text-fg / text-muted), tooltips con <title> y una tabla
 * visualmente oculta con los datos para lectores de pantalla.
 */
import { cn } from "@/components/ui";
import { fmtInt, fmtPct } from "@/lib/admin/fmt";

/** Máximo "redondo" para el eje Y y sus divisiones. */
function niceScale(max: number, ticks = 4): { max: number; step: number } {
  if (max <= 0) return { max: ticks, step: 1 };
  const raw = max / ticks;
  const pow = 10 ** Math.floor(Math.log10(raw));
  // Conteos: el paso siempre es entero (1, 2, 5, 10, 20…)
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow);
  return { max: Math.ceil(max / step) * step, step };
}

function SrTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    // El div recorta la tabla (una tabla no respeta el ancho de sr-only y desbordaba en celulares)
    <div className="sr-only">
    <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          {headers.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; tone: "primary" | "soft" | "muted" | "line" }[] }) {
  const sw = { primary: "bg-primary", soft: "bg-primary/35", muted: "bg-muted/50", line: "bg-line" };
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className={cn("inline-block h-2.5 w-2.5 rounded-sm", sw[i.tone])} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

// ─────────────────────────── Columnas por día ───────────────────────────

export type ColumnDatum = {
  /** Etiqueta corta del eje X (ej. "03/12") */
  label: string;
  /** Etiqueta completa para tooltip / tabla (ej. "jue 03/12") */
  full: string;
  value: number;
  /** Serie superpuesta (debe ser ≤ value, ej. ventas cerradas dentro de solicitudes) */
  overlay?: number;
};

/**
 * Columnas verticales responsivas. Las barras se dibujan en un SVG que se estira (preserveAspectRatio="none")
 * y los textos de los ejes van en HTML para que sigan legibles en cualquier ancho.
 */
export function ColumnChart({
  title,
  data,
  valueLabel,
  overlayLabel,
  height = 200,
}: {
  title: string;
  data: ColumnDatum[];
  valueLabel: string;
  overlayLabel?: string;
  height?: number;
}) {
  const n = Math.max(data.length, 1);
  const { max, step } = niceScale(Math.max(0, ...data.map((d) => d.value)));
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const labelEvery = Math.ceil(n / 8);
  const gap = n > 45 ? 0.15 : 0.25;
  const total = data.reduce((s, d) => s + d.value, 0);
  const totalOverlay = data.reduce((s, d) => s + (d.overlay ?? 0), 0);

  return (
    <figure aria-label={`${title}: ${fmtInt(total)} ${valueLabel.toLowerCase()}${overlayLabel ? `, ${fmtInt(totalOverlay)} ${overlayLabel.toLowerCase()}` : ""}`}>
      <div className="flex gap-2" aria-hidden>
        <div className="relative w-8 shrink-0 text-right text-[11px] tabular-nums text-muted" style={{ height }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - (t / max) * 100}%` }}>
              {fmtInt(t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height }}>
          <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" role="presentation">
            {ticks.map((t) => (
              <line key={t} x1={0} x2={n} y1={100 - (t / max) * 100} y2={100 - (t / max) * 100} stroke="var(--color-line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            ))}
            {data.map((d, i) => {
              const h = (d.value / max) * 100;
              const ho = ((d.overlay ?? 0) / max) * 100;
              return (
                <g key={i}>
                  <title>{`${d.full}: ${fmtInt(d.value)} ${valueLabel.toLowerCase()}${overlayLabel ? ` · ${fmtInt(d.overlay ?? 0)} ${overlayLabel.toLowerCase()}` : ""}`}</title>
                  {/* Zona de hover más grande que la barra */}
                  <rect x={i} y={0} width={1} height={100} fill="transparent" />
                  {h > 0 && <rect x={i + gap / 2} y={100 - h} width={1 - gap} height={h} fill="var(--color-primary)" fillOpacity={overlayLabel ? 0.3 : 0.85} />}
                  {ho > 0 && <rect x={i + gap / 2} y={100 - ho} width={1 - gap} height={ho} fill="var(--color-primary)" />}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      <div className="relative ml-10 mt-1 h-4 text-[11px] text-muted" aria-hidden>
        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${((i + 0.5) / n) * 100}%` }}>
              {d.label}
            </span>
          ) : null,
        )}
      </div>
      <SrTable
        caption={title}
        headers={["Día", valueLabel, ...(overlayLabel ? [overlayLabel] : [])]}
        rows={data.map((d) => [d.full, d.value, ...(overlayLabel ? [d.overlay ?? 0] : [])])}
      />
    </figure>
  );
}

// ─────────────────────────── Barras horizontales ───────────────────────────

export type BarRow = {
  label: string;
  value: number;
  /** Parte destacada dentro de value (ej. cerradas dentro de solicitudes) */
  overlay?: number;
  /** Texto a la derecha (por defecto el valor) */
  display?: string;
  /** Texto chico bajo la etiqueta */
  sub?: string;
};

export function BarList({
  title,
  rows,
  valueLabel,
  overlayLabel,
  empty = "Sin datos en el período",
}: {
  title: string;
  rows: BarRow[];
  valueLabel: string;
  overlayLabel?: string;
  empty?: string;
}) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure aria-label={title}>
      <ul className="space-y-3" aria-hidden>
        {rows.map((r) => (
          <li key={r.label} title={`${r.label}: ${fmtInt(r.value)} ${valueLabel.toLowerCase()}${overlayLabel ? ` · ${fmtInt(r.overlay ?? 0)} ${overlayLabel.toLowerCase()}` : ""}`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-fg">{r.label}</span>
              <span className="shrink-0 tabular-nums font-semibold text-fg">{r.display ?? fmtInt(r.value)}</span>
            </div>
            <div className="relative mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
              <div className={cn("absolute inset-y-0 left-0 rounded-full", overlayLabel ? "bg-primary/35" : "bg-primary")} style={{ width: `${(r.value / max) * 100}%` }} />
              {overlayLabel && (r.overlay ?? 0) > 0 && (
                <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${((r.overlay ?? 0) / max) * 100}%` }} />
              )}
            </div>
            {r.sub && <p className="mt-0.5 text-xs text-muted">{r.sub}</p>}
          </li>
        ))}
      </ul>
      <SrTable
        caption={title}
        headers={["", valueLabel, ...(overlayLabel ? [overlayLabel] : [])]}
        rows={rows.map((r) => [r.label, r.value, ...(overlayLabel ? [r.overlay ?? 0] : [])])}
      />
    </figure>
  );
}

// ─────────────────────────── Embudo ───────────────────────────

export function Funnel({ title, steps }: { title: string; steps: { label: string; value: number }[] }) {
  const first = steps[0]?.value ?? 0;
  return (
    <figure aria-label={title}>
      <ol className="space-y-3" aria-hidden>
        {steps.map((s, i) => {
          const prev = i > 0 ? steps[i - 1]!.value : null;
          const stepRate = prev ? s.value / prev : null;
          const width = first ? Math.max((s.value / first) * 100, s.value > 0 ? 1.5 : 0) : 0;
          return (
            <li key={s.label} title={`${s.label}: ${fmtInt(s.value)}${stepRate != null ? ` (${fmtPct(stepRate)} del paso anterior)` : ""}`}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-fg">
                  <span className="mr-2 text-xs text-muted tabular-nums">{i + 1}.</span>
                  {s.label}
                </span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-semibold text-fg">{fmtInt(s.value)}</span>
                  {i > 0 && <span className="ml-2 text-xs text-muted">{fmtPct(first ? s.value / first : null)} del total</span>}
                </span>
              </div>
              <div className="mt-1 h-6 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2">
                <div className="h-full rounded-[var(--radius-sm)] bg-primary" style={{ width: `${width}%`, opacity: 1 - i * 0.12 }} />
              </div>
              {stepRate != null && <p className="mt-0.5 text-xs text-muted">↳ {fmtPct(stepRate)} del paso anterior</p>}
            </li>
          );
        })}
      </ol>
      <SrTable
        caption={title}
        headers={["Paso", "Cantidad", "% del paso anterior", "% del total"]}
        rows={steps.map((s, i) => [
          s.label,
          s.value,
          i > 0 ? fmtPct(steps[i - 1]!.value ? s.value / steps[i - 1]!.value : null) : "—",
          fmtPct(first ? s.value / first : null),
        ])}
      />
    </figure>
  );
}

// ─────────────────────────── Barra de participación ───────────────────────────

const SHARE_TONES = ["bg-primary", "bg-primary/45", "bg-muted/40", "bg-line"] as const;

/** Una barra apilada con la participación de cada parte (ej. mobile vs desktop). Hasta 4 partes. */
export function ShareBar({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return <p className="py-6 text-center text-sm text-muted">Sin datos en el período</p>;
  const parts = items.slice(0, 4);
  return (
    <figure aria-label={title}>
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {parts.map((p, i) =>
          p.value > 0 ? (
            <div key={p.label} className={SHARE_TONES[i]} style={{ width: `${(p.value / total) * 100}%` }} title={`${p.label}: ${fmtInt(p.value)} (${fmtPct(p.value / total)})`} />
          ) : null,
        )}
      </div>
      <ul className="mt-3 space-y-1.5 text-sm" aria-hidden>
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-fg">
              <span className={cn("inline-block h-2.5 w-2.5 rounded-sm", SHARE_TONES[i])} />
              {p.label}
            </span>
            <span className="tabular-nums text-fg">
              <span className="font-semibold">{fmtPct(p.value / total, 0)}</span> <span className="text-xs text-muted">({fmtInt(p.value)})</span>
            </span>
          </li>
        ))}
      </ul>
      <SrTable caption={title} headers={["", "Cantidad", "%"]} rows={parts.map((p) => [p.label, p.value, fmtPct(p.value / total)])} />
    </figure>
  );
}

// ─────────────────────────── Medidor simple ───────────────────────────

/** Tasa (0–1) con barra de progreso, para conversión de leads, tasa de cierre, etc. */
export function RateMeter({ label, ratio, detail }: { label: string; ratio: number | null; detail?: string }) {
  const pct = ratio == null ? 0 : Math.min(1, Math.max(0, ratio)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-fg">{label}</span>
        <span className="text-xl font-bold tabular-nums text-fg">{fmtPct(ratio)}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      {detail && <p className="mt-1 text-xs text-muted">{detail}</p>}
    </div>
  );
}
