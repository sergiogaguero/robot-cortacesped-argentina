import { Badge, Card, CardBody, CardHeader, EmptyState, Field, Input, LinkButton, PageHeader, Table, Td, Textarea, Th } from "@/components/ui";
import { ActionForm } from "@/components/admin/action-form";
import { deleteCategory, saveCategory } from "@/lib/admin/catalog-actions";
import { db } from "@/lib/db";

export const metadata = { title: "Categorías" };

type Category = { id: string; name: string; slug: string; description: string | null; sortOrder: number };

function CategoryForm({ category }: { category?: Category }) {
  return (
    <ActionForm
      action={saveCategory}
      submitLabel={category ? "Guardar categoría" : "Crear categoría"}
      resetOnSuccess={!category}
      footer={category && <LinkButton href="/admin/categorias" variant="ghost">Cancelar</LinkButton>}
    >
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Nombre" htmlFor="name" className="sm:col-span-2">
          <Input id="name" name="name" defaultValue={category?.name} required maxLength={80} placeholder="Ej. Robots sin cable perimetral" />
        </Field>
        <Field label="Slug (URL)" htmlFor="slug" hint="Vacío = se arma solo a partir del nombre.">
          <Input id="slug" name="slug" defaultValue={category?.slug} className="font-mono" placeholder="robots-sin-cable" />
        </Field>
        <Field label="Orden" htmlFor="sortOrder" hint="Menor = aparece primero.">
          <Input id="sortOrder" name="sortOrder" type="number" step={1} defaultValue={category?.sortOrder ?? 0} />
        </Field>
        <Field label="Descripción" htmlFor="description" className="sm:col-span-2 lg:col-span-4">
          <Textarea id="description" name="description" defaultValue={category?.description ?? ""} rows={2} maxLength={500} />
        </Field>
      </div>
    </ActionForm>
  );
}

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ editar?: string }> }) {
  const { editar } = await searchParams;
  const categories = await db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: true } } } });
  const editing = editar ? categories.find((c) => c.id === editar) : undefined;

  return (
    <>
      <PageHeader title="Categorías" description="Agrupan los productos en la tienda." />
      <Card className="mb-6">
        <CardHeader title={editing ? `Editar categoría: ${editing.name}` : "Nueva categoría"} />
        <CardBody>
          <CategoryForm key={editing?.id ?? "new"} category={editing} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Categorías" description={`${categories.length} en total`} />
        {categories.length === 0 ? (
          <EmptyState title="No hay categorías" description="Creá la primera con el formulario de arriba." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Nombre</Th>
                <Th>Slug</Th>
                <Th className="text-right">Productos</Th>
                <Th className="text-right">Orden</Th>
                <Th className="text-right">Acciones</Th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id}>
                  <Td className="font-medium">
                    {c.name}
                    {c.description && <span className="block max-w-md truncate text-xs text-muted">{c.description}</span>}
                  </Td>
                  <Td className="font-mono text-xs">{c.slug}</Td>
                  <Td className="text-right tabular-nums">{c._count.products ? <Badge tone="info">{c._count.products}</Badge> : <span className="text-muted">0</span>}</Td>
                  <Td className="text-right tabular-nums">{c.sortOrder}</Td>
                  <Td className="text-right whitespace-nowrap">
                    <div className="flex justify-end gap-2">
                      <LinkButton href={`/admin/categorias?editar=${c.id}`} variant="outline" size="sm">
                        Editar
                      </LinkButton>
                      {c._count.products > 0 ? (
                        <span className="self-center text-xs text-muted" title="Cambiá la categoría de esos productos para poder borrarla">
                          En uso
                        </span>
                      ) : (
                        <ActionForm action={deleteCategory} inline submitLabel="Borrar" pendingLabel="Borrando…" submitVariant="ghost" confirm={`¿Borrar la categoría “${c.name}”?`}>
                          <input type="hidden" name="id" value={c.id} />
                        </ActionForm>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
