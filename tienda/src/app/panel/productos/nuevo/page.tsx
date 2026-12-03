import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "@/components/panel/product-form";
import { requireStaff } from "@/lib/auth";
import { listCategories } from "@/lib/catalog";
import { saveProduct } from "@/lib/panel/products";
import { emptyProductValues } from "@/lib/panel/product-values";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Nuevo producto · Panel" };

export default async function NewProductPage() {
  await requireStaff();
  const [settings, categories] = await Promise.all([getSettings(), listCategories()]);
  return (
    <>
      <div className="mb-3 text-sm">
        <Link href="/panel/productos" className="text-muted hover:text-fg">
          ← Productos
        </Link>
      </div>
      <PageHeader title="Nuevo producto" description="Se crea como borrador: las imágenes se cargan después de crearlo." />
      <div className="max-w-4xl">
        <ProductForm
          action={saveProduct}
          values={emptyProductValues}
          categories={categories.map((c) => ({ id: c.id, name: c.name }))}
          stockTracking={settings.features.stockTracking.enabled}
          currency={settings.currency.base}
        />
      </div>
    </>
  );
}
