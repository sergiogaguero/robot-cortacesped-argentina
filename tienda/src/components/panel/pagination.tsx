import Link from "next/link";
import { LinkButton } from "@/components/ui";

/** Paginación por searchParams. */
export function Pagination({ page, total, perPage, href }: { page: number; total: number; perPage: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (total === 0) return null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-muted">
      <span>
        {from}–{to} de {total}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          {page > 1 ? (
            <LinkButton href={href(page - 1)} variant="outline" size="sm">
              ← Anterior
            </LinkButton>
          ) : null}
          <span className="tabular-nums">
            Página {page} de {pages}
          </span>
          {page < pages ? (
            <LinkButton href={href(page + 1)} variant="outline" size="sm">
              Siguiente →
            </LinkButton>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** Pestañas de filtro (por estado) con contadores. */
export function FilterTabs({ tabs }: { tabs: { key: string; label: string; count?: number; href: string; active: boolean }[] }) {
  return (
    <div className="-mx-1 mb-4 flex gap-1 overflow-x-auto pb-1">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={
            t.active
              ? "flex shrink-0 items-center gap-2 rounded-[var(--radius-sm)] bg-primary-soft px-3 py-1.5 text-sm font-semibold text-primary"
              : "flex shrink-0 items-center gap-2 rounded-[var(--radius-sm)] px-3 py-1.5 text-sm font-medium text-muted hover:bg-surface-2 hover:text-fg"
          }
        >
          {t.label}
          {t.count != null && <span className="rounded-full bg-surface-2 px-1.5 text-xs tabular-nums text-muted">{t.count}</span>}
        </Link>
      ))}
    </div>
  );
}
