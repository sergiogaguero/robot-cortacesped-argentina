import Link from "next/link";
import { cn } from "@/components/ui";

/** Pestañas con links (?tab=…), sin JS. */
export function Tabs({ items, current, basePath }: { items: { key: string; label: string }[]; current: string; basePath: string }) {
  return (
    <nav aria-label="Secciones" className="-mx-4 mb-6 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1">
        {items.map((t, i) => {
          const active = t.key === current;
          return (
            <li key={t.key}>
              <Link
                href={i === 0 ? basePath : `${basePath}?tab=${t.key}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px block border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap",
                  active ? "border-primary text-primary" : "border-transparent text-muted hover:text-fg",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
