import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, Card, CardBody, CardHeader, ExternalButton, PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/panel/action-form";
import { ProductForm } from "@/components/panel/product-form";
import { ProductImages } from "@/components/panel/product-images";
import { requireStaff } from "@/lib/auth";
import { listCategories } from "@/lib/catalog";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PRODUCT_STATUS_LABEL, PRODUCT_STATUS_TONE, sp } from "@/lib/panel/common";
import { productToFormValues } from "@/lib/panel/product-values";
import { deleteProduct, duplicateProduct, saveProduct } from "@/lib/panel/products";
import { getSettings } from "@/lib/settings";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const p = await db.product.findUnique({ where: { id }, select: { name: true } });
  return { title: `${p?.name ?? "Producto"} · Productos` };
}

export default async function EditProductPage({ params, searchParams }: Props) {
  await requireStaff();
  const { id } = await params;
  const query = await searchParams;
  const product = await db.product.findUnique({
    where: { id },
    include: { variants: true, images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }, _count: { select: { orderItems: true } } },
  });
  if (!product) notFound();
  const [settings, categories] = await Promise.all([getSettings(), listCategories()]);
  const notice = sp(query, "creado") ? "Producto creado. Ahora podés agregarle imágenes." : sp(query, "duplicado") ? "Copia creada como borrador." : sp(query, "archivado") ? "El producto tiene pedidos asociados, así que se archivó en lugar de eliminarse." : null;
  const used = product._count.orderItems;

  return (
    <>
      <div className="mb-3 text-sm">
        <Link href="/panel/productos" className="text-muted hover:text-fg">
          ← Productos
        </Link>
      </div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {product.name} <Badge tone={PRODUCT_STATUS_TONE[product.status]}>{PRODUCT_STATUS_LABEL[product.status]}</Badge>
          </span>
        }
        description={`Creado el ${formatDate(product.createdAt)} · Última modificación ${formatDate(product.updatedAt, true)}`}
        actions={
          product.status === "ACTIVE" ? (
            <ExternalButton href={`/productos/${product.slug}`} target="_blank" variant="outline" size="sm">
              Ver en la tienda ↗
            </ExternalButton>
          ) : null
        }
      />
      {notice && (
        <Alert tone="success" className="mb-4">
          {notice}
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <ProductForm
            action={saveProduct}
            values={productToFormValues(product)}
            categories={categories.map((c) => ({ id: c.id, name: c.name }))}
            stockTracking={settings.features.stockTracking.enabled}
            currency={settings.currency.base}
          />
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Imágenes" description="La primera es la portada." />
            <CardBody>
              <ProductImages productId={product.id} images={product.images} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Acciones" />
            <CardBody className="space-y-3">
              <form action={duplicateProduct}>
                <input type="hidden" name="productId" value={product.id} />
                <ConfirmButton message="¿Crear una copia de este producto (como borrador)?" variant="outline" size="sm" className="w-full">
                  Duplicar producto
                </ConfirmButton>
              </form>
              <form action={deleteProduct}>
                <input type="hidden" name="productId" value={product.id} />
                <ConfirmButton
                  message={used ? "Este producto tiene pedidos: se va a archivar (no se ve en la tienda). ¿Continuar?" : "¿Eliminar definitivamente este producto? No se puede deshacer."}
                  variant="danger"
                  size="sm"
                  className="w-full"
                  disabled={used > 0 && product.status === "ARCHIVED"}
                >
                  {used ? "Archivar producto" : "Eliminar producto"}
                </ConfirmButton>
              </form>
              <p className="text-xs text-muted">
                {used
                  ? `Aparece en ${used} ${used === 1 ? "línea de pedido" : "líneas de pedido"}: no se puede eliminar, solo archivar.`
                  : "No tiene pedidos asociados."}
              </p>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
