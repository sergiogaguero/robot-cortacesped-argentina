import { LinkButton } from "@/components/ui";

/** Paginador simple con links (conserva los demás filtros). */
export function Pager({ page, pages, basePath, params }: { page: number; pages: number; basePath: string; params: Record<string, string | undefined> }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    if (p > 1) q.set("pagina", String(p));
    const s = q.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  return (
    <nav aria-label="Paginación" className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm">
      <span className="text-muted">
        Página {page} de {pages}
      </span>
      <div className="flex gap-2">
        {page > 1 && (
          <LinkButton href={href(page - 1)} variant="outline" size="sm">
            ← Anterior
          </LinkButton>
        )}
        {page < pages && (
          <LinkButton href={href(page + 1)} variant="outline" size="sm">
            Siguiente →
          </LinkButton>
        )}
      </div>
    </nav>
  );
}
