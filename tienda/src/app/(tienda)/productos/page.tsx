import type { Metadata } from "next";
import Link from "next/link";
import { listActiveProducts, listBrands, listCategories } from "@/lib/catalog";
import { Button, EmptyState, Field, Input, LinkButton, Select } from "@/components/ui";
import { getStore, productPriceView } from "@/lib/store/server";
import { ProductCard } from "@/components/store/product-card";

export const metadata: Metadata = {
  title: "Productos",
  description: "Catálogo de robots cortacésped: compará modelos, superficies, pendientes y precios.",
  alternates: { canonical: "/productos" },
};

const SORTS = [
  { value: "", label: "Relevancia" },
  { value: "precio-asc", label: "Precio: menor a mayor" },
  { value: "precio-desc", label: "Precio: mayor a menor" },
  { value: "superficie", label: "Superficie" },
];

type SP = { categoria?: string; marca?: string; q?: string; orden?: string };

export default async function CatalogPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const category = sp.categoria?.slice(0, 80) || undefined;
  const brand = sp.marca?.slice(0, 80) || undefined;
  const q = sp.q?.trim().slice(0, 80) || undefined;
  const sort = SORTS.some((s) => s.value === sp.orden) ? sp.orden : undefined;

  const [{ settings, rate }, products, brands, categories] = await Promise.all([
    getStore(),
    listActiveProducts({ category, brand, q, sort }),
    listBrands(),
    listCategories(),
  ]);
  const filtered = Boolean(category || brand || q || sort);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <nav aria-label="Ruta de navegación" className="mb-3 text-sm text-muted">
        <Link href="/" className="hover:underline">Inicio</Link> <span aria-hidden>/</span> Productos
      </nav>
      <h1 className="text-3xl font-bold text-fg">Productos</h1>
      <p className="mt-1 text-sm text-muted">Elegí el robot ideal para tu jardín. Pedilo online y te contactamos para coordinar pago y entrega.</p>

      {/* Filtros: formulario GET, funciona sin JavaScript */}
      <form method="get" action="/productos" role="search" aria-label="Filtrar productos" className="mt-6 grid gap-3 rounded-[var(--radius)] border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
        <Field label="Buscar" htmlFor="f-q">
          <Input id="f-q" name="q" type="search" defaultValue={q ?? ""} placeholder="Modelo, marca…" />
        </Field>
        {categories.length > 1 && (
          <Field label="Categoría" htmlFor="f-cat">
            <Select id="f-cat" name="categoria" defaultValue={category ?? ""}>
              <option value="">Todas</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>{c.name}</option>
              ))}
            </Select>
          </Field>
        )}
        {brands.length > 1 && (
          <Field label="Marca" htmlFor="f-brand">
            <Select id="f-brand" name="marca" defaultValue={brand ?? ""}>
              <option value="">Todas</option>
              {brands.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Ordenar por" htmlFor="f-sort">
          <Select id="f-sort" name="orden" defaultValue={sort ?? ""}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </Select>
        </Field>
        <div className="flex gap-2">
          <Button type="submit" className="flex-1 lg:flex-none">Filtrar</Button>
          {filtered && (
            <LinkButton href="/productos" variant="ghost">Limpiar</LinkButton>
          )}
        </div>
      </form>

      <p className="mt-6 text-sm text-muted" aria-live="polite">
        {products.length === 1 ? "1 producto" : `${products.length} productos`}
      </p>
      {products.length ? (
        <div className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p, i) => (
            <ProductCard key={p.id} product={p} view={productPriceView(p, settings, rate)} rate={rate} priority={i < 3} />
          ))}
        </div>
      ) : (
        <div className="mt-3 rounded-[var(--radius)] border border-line bg-surface">
          <EmptyState
            title="No encontramos productos con esos filtros"
            description="Probá con otra búsqueda o escribinos y te ayudamos a encontrar lo que necesitás."
            action={<LinkButton href="/productos" variant="outline">Ver todos</LinkButton>}
          />
        </div>
      )}
    </div>
  );
}
