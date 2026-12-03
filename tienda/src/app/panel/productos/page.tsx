import Link from "next/link";
import type { Prisma, ProductStatus } from "@prisma/client";
import { Alert, Badge, Button, Card, EmptyState, Input, LinkButton, PageHeader, Table, Td, Th } from "@/components/ui";
import { FilterTabs } from "@/components/panel/pagination";
import { requireStaff } from "@/lib/auth";
import { imageUrl } from "@/lib/catalog";
import { db } from "@/lib/db";
import { formatMoney, type Currency } from "@/lib/pricing";
import { PRODUCT_STATUS_LABEL, PRODUCT_STATUS_TONE, sp } from "@/lib/panel/common";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Productos · Panel" };


export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaff();
  const params = await searchParams;
  const status = ["DRAFT", "ACTIVE", "ARCHIVED"].includes(sp(params, "estado").toUpperCase()) ? sp(params, "estado").toUpperCase() : "";
  const q = sp(params, "q").slice(0, 100);
  const settings = await getSettings();
  const cur = settings.currency.base as Currency;
  const stockTracking = settings.features.stockTracking.enabled;

  const base: Prisma.ProductWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { brand: { contains: q, mode: "insensitive" } },
          { model: { contains: q, mode: "insensitive" } },
          { sku: { contains: q, mode: "insensitive" } },
          { slug: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};
  const where: Prisma.ProductWhereInput = status ? { AND: [base, { status: status as ProductStatus }] } : base;
  const [counts, products] = await Promise.all([
    db.product.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
    db.product.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
        category: { select: { name: true } },
        variants: { select: { stock: true, active: true } },
        _count: { select: { variants: true, orderItems: true } },
      },
    }),
  ]);
  const countBy = Object.fromEntries(counts.map((c) => [c.status, c._count._all]));
  const href = (st: string) => {
    const u = new URLSearchParams();
    if (st) u.set("estado", st);
    if (q) u.set("q", q);
    const s = u.toString();
    return `/panel/productos${s ? `?${s}` : ""}`;
  };
  const deleted = sp(params, "eliminado") === "1";

  return (
    <>
      <PageHeader
        title="Productos"
        description="Catálogo de la tienda."
        actions={
          <LinkButton href="/panel/productos/nuevo" size="sm">
            + Nuevo producto
          </LinkButton>
        }
      />
      {deleted && (
        <Alert tone="success" className="mb-4">
          Producto eliminado.
        </Alert>
      )}
      <FilterTabs
        tabs={[
          { key: "", label: "Todos", count: counts.reduce((s, c) => s + c._count._all, 0), href: href(""), active: !status },
          ...["ACTIVE", "DRAFT", "ARCHIVED"].map((s) => ({ key: s, label: PRODUCT_STATUS_LABEL[s], count: countBy[s] ?? 0, href: href(s), active: status === s })),
        ]}
      />
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          {status && <input type="hidden" name="estado" value={status} />}
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-muted">
              Buscar
            </label>
            <Input id="q" name="q" defaultValue={q} placeholder="Nombre, marca, modelo o SKU" />
          </div>
          <Button type="submit" variant="secondary">
            Buscar
          </Button>
          {q && (
            <LinkButton href={href(status)} variant="ghost">
              Limpiar
            </LinkButton>
          )}
        </form>
        {products.length === 0 ? (
          <EmptyState
            title="No hay productos"
            description={q || status ? "Probá con otra búsqueda." : "Cargá el primer producto del catálogo."}
            action={
              <LinkButton href="/panel/productos/nuevo" size="sm">
                + Nuevo producto
              </LinkButton>
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-16" />
                <Th>Producto</Th>
                <Th>Marca</Th>
                <Th>Estado</Th>
                <Th className="text-right">Precio</Th>
                <Th>{stockTracking ? "Stock" : "Disponibilidad"}</Th>
                <Th className="text-right">Variantes</Th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const img = p.images[0];
                const variantStock = p.variants.filter((v) => v.active && v.stock != null).reduce((s, v) => s + (v.stock ?? 0), 0);
                const stock = p.variants.some((v) => v.active && v.stock != null) ? variantStock : p.stock;
                return (
                  <tr key={p.id} className="hover:bg-surface-2">
                    <Td className="py-2">
                      {img ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={imageUrl(img)} alt="" className="h-12 w-12 rounded-[var(--radius-sm)] bg-surface-2 object-contain" />
                      ) : (
                        <div className="h-12 w-12 rounded-[var(--radius-sm)] bg-surface-2" />
                      )}
                    </Td>
                    <Td>
                      <Link href={`/panel/productos/${p.id}`} className="font-medium text-fg hover:text-primary">
                        {p.name}
                      </Link>
                      <div className="text-xs text-muted">
                        {[p.model, p.category?.name, p.sku].filter(Boolean).join(" · ") || p.slug}
                        {p.featured && (
                          <Badge tone="accent" className="ml-2">
                            Destacado
                          </Badge>
                        )}
                      </div>
                    </Td>
                    <Td className="text-sm">{p.brand}</Td>
                    <Td>
                      <Badge tone={PRODUCT_STATUS_TONE[p.status]}>{PRODUCT_STATUS_LABEL[p.status]}</Badge>
                    </Td>
                    <Td className="text-right whitespace-nowrap tabular-nums">
                      {p.price != null ? (
                        <>
                          {p._count.variants > 0 && <span className="text-xs text-muted">desde </span>}
                          {formatMoney(Number(p.price), cur)}
                          {p.compareAtPrice != null && Number(p.compareAtPrice) > Number(p.price) && (
                            <div className="text-xs text-muted line-through">{formatMoney(Number(p.compareAtPrice), cur)}</div>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-muted">Consultar</span>
                      )}
                    </Td>
                    <Td className="text-sm whitespace-nowrap">
                      {stockTracking && stock != null ? (
                        <span className={stock > 0 ? "text-fg" : "font-semibold text-danger"}>{stock} u.</span>
                      ) : p.inStock ? (
                        <Badge tone="success">En stock</Badge>
                      ) : (
                        <Badge tone="danger">Sin stock</Badge>
                      )}
                    </Td>
                    <Td className="text-right tabular-nums">{p._count.variants || "—"}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
