"use client";

import { marked } from "marked";
import { useMemo, useState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Checkbox, Field, Input, Select, Textarea, cn } from "@/components/ui";
import { slugify } from "@/lib/format";
import type { ActionState } from "@/lib/panel/common";
import { ActionForm, SubmitButton, useActionForm, useFieldError } from "./action-form";

export type SpecGroup = { category: string; items: { label: string; value: string }[] };
export type VariantRow = {
  key: string;
  id?: string | null;
  name: string;
  sku: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  coverageM2: string;
  active: boolean;
};

export type ProductFormValues = {
  id?: string;
  name: string;
  slug: string;
  brand: string;
  model: string;
  categoryId: string;
  tagline: string;
  description: string;
  highlights: string[];
  specs: SpecGroup[];
  price: string;
  compareAtPrice: string;
  sku: string;
  stock: string;
  inStock: boolean;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  featured: boolean;
  coverageM2: string;
  maxSlopeDeg: string;
  warrantyMonths: string;
  weightKg: string;
  seoTitle: string;
  seoDescription: string;
  sortOrder: string;
  variants: Omit<VariantRow, "key">[];
};

let keySeq = 0;
const newKey = () => `k${++keySeq}`;

function F({ name, label, hint, className, children }: { name: string; label: React.ReactNode; hint?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <Field label={label} hint={hint} error={useFieldError(name)} htmlFor={`p-${name}`} className={className}>
      {children}
    </Field>
  );
}

/** Contador de caracteres para los campos SEO. */
function Counter({ value, max }: { value: string; max: number }) {
  const n = value.length;
  return <span className={cn("tabular-nums", n > max ? "font-semibold text-danger" : n > max * 0.9 ? "text-warning" : "text-muted")}>{`${n}/${max}`}</span>;
}

function FieldErrorsSummary() {
  const { state } = useActionForm();
  const variantErrors = Object.entries(state?.fieldErrors ?? {}).filter(([k]) => k.startsWith("variants.") || k.startsWith("specs."));
  if (!variantErrors.length) return null;
  return (
    <Alert tone="danger">
      {variantErrors.map(([k, v]) => {
        const m = k.match(/^variants\.(\d+)\.(\w+)/);
        return <p key={k}>{m ? `Variante ${Number(m[1]) + 1}: ${v}` : v}</p>;
      })}
    </Alert>
  );
}

/** Editor completo de producto (datos, descripción Markdown, especificaciones, variantes y SEO). */
export function ProductForm({
  action,
  values,
  categories,
  stockTracking,
  currency,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  values: ProductFormValues;
  categories: { id: string; name: string }[];
  stockTracking: boolean;
  currency: string;
}) {
  const isNew = !values.id;
  const [name, setName] = useState(values.name);
  const [slug, setSlug] = useState(values.slug);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [description, setDescription] = useState(values.description);
  const [showPreview, setShowPreview] = useState(false);
  const [specs, setSpecs] = useState<SpecGroup[]>(values.specs);
  const [variants, setVariants] = useState<VariantRow[]>(values.variants.map((v) => ({ ...v, key: newKey() })));
  const [seoTitle, setSeoTitle] = useState(values.seoTitle);
  const [seoDescription, setSeoDescription] = useState(values.seoDescription);

  const html = useMemo(() => (showPreview ? (marked.parse(description || "", { async: false }) as string) : ""), [description, showPreview]);

  const specsJson = JSON.stringify(specs);
  const variantsJson = JSON.stringify(variants.map(({ key: _k, ...v }) => v));

  const setGroup = (gi: number, g: SpecGroup) => setSpecs((s) => s.map((x, i) => (i === gi ? g : x)));
  const setVariant = (key: string, patch: Partial<VariantRow>) => setVariants((vs) => vs.map((v) => (v.key === key ? { ...v, ...patch } : v)));

  return (
    <ActionForm
      action={action}
      className="space-y-6"
      hideMessage
      onResult={(st) => {
        // Las variantes nuevas reciben su ID al guardar (para no recrearlas en el próximo guardado)
        const ids = st?.data?.variantIds;
        if (Array.isArray(ids)) setVariants((vs) => vs.map((v, i) => ({ ...v, id: typeof ids[i] === "string" ? ids[i] : v.id })));
      }}
    >
      {values.id && <input type="hidden" name="productId" value={values.id} />}
      <input type="hidden" name="specs" value={specsJson} />
      <input type="hidden" name="variants" value={variantsJson} />

      <Card>
        <CardHeader title="Datos principales" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <F name="name" label="Nombre" className="sm:col-span-2">
            <Input
              id="p-name"
              name="name"
              required
              maxLength={160}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
            />
          </F>
          <F name="slug" label="URL (slug)" hint={`/productos/${slug || "…"}`} className="sm:col-span-2">
            <Input
              id="p-slug"
              name="slug"
              maxLength={120}
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              onBlur={() => setSlug((s) => slugify(s))}
            />
          </F>
          <F name="brand" label="Marca">
            <Input id="p-brand" name="brand" required maxLength={80} defaultValue={values.brand} />
          </F>
          <F name="model" label="Modelo">
            <Input id="p-model" name="model" maxLength={80} defaultValue={values.model} />
          </F>
          <F name="categoryId" label="Categoría">
            <Select id="p-categoryId" name="categoryId" defaultValue={values.categoryId}>
              <option value="">Sin categoría</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </F>
          <F name="status" label="Estado">
            <Select id="p-status" name="status" defaultValue={values.status}>
              <option value="DRAFT">Borrador (no se ve en la tienda)</option>
              <option value="ACTIVE">Activo (publicado)</option>
              <option value="ARCHIVED">Archivado</option>
            </Select>
          </F>
          <F name="tagline" label="Bajada" hint="Una línea que resume el producto." className="sm:col-span-2">
            <Input id="p-tagline" name="tagline" maxLength={200} defaultValue={values.tagline} />
          </F>
          <div className="flex flex-wrap gap-6 sm:col-span-2">
            <Checkbox name="featured" defaultChecked={values.featured} label="Destacado" hint="Aparece primero en la tienda" />
            <Checkbox name="inStock" defaultChecked={values.inStock} label="En stock" hint="Si no, se muestra “Sin stock” / a pedido" />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Precio e inventario" description={`Precios en ${currency === "USD" ? "dólares (US$)" : "pesos"}, la moneda base de la tienda.`} />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <F name="price" label="Precio" hint={variants.some((v) => v.active && v.price) ? "Con variantes se usa el de la más barata" : "Vacío = “Consultar precio”"}>
            <Input id="p-price" name="price" inputMode="decimal" defaultValue={values.price} />
          </F>
          <F name="compareAtPrice" label="Precio anterior" hint="Se muestra tachado si es mayor">
            <Input id="p-compareAtPrice" name="compareAtPrice" inputMode="decimal" defaultValue={values.compareAtPrice} />
          </F>
          <F name="sku" label="SKU">
            <Input id="p-sku" name="sku" maxLength={60} defaultValue={values.sku} />
          </F>
          {stockTracking ? (
            <F name="stock" label="Stock (unidades)">
              <Input id="p-stock" name="stock" inputMode="numeric" defaultValue={values.stock} />
            </F>
          ) : (
            <input type="hidden" name="stock" value={values.stock} />
          )}
          <F name="sortOrder" label="Orden" hint="Menor = aparece antes">
            <Input id="p-sortOrder" name="sortOrder" inputMode="numeric" defaultValue={values.sortOrder} />
          </F>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Ficha técnica rápida" />
        <CardBody className="grid gap-4 sm:grid-cols-4">
          <F name="coverageM2" label="Superficie (m²)">
            <Input id="p-coverageM2" name="coverageM2" inputMode="numeric" defaultValue={values.coverageM2} />
          </F>
          <F name="maxSlopeDeg" label="Pendiente máx. (°)">
            <Input id="p-maxSlopeDeg" name="maxSlopeDeg" inputMode="numeric" defaultValue={values.maxSlopeDeg} />
          </F>
          <F name="warrantyMonths" label="Garantía (meses)">
            <Input id="p-warrantyMonths" name="warrantyMonths" inputMode="numeric" defaultValue={values.warrantyMonths} />
          </F>
          <F name="weightKg" label="Peso (kg)">
            <Input id="p-weightKg" name="weightKg" inputMode="decimal" defaultValue={values.weightKg} />
          </F>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Descripción"
          description="Admite Markdown: ## títulos, **negrita**, listas con - y links."
          actions={
            <Button type="button" variant="outline" size="sm" onClick={() => setShowPreview((v) => !v)}>
              {showPreview ? "Ocultar vista previa" : "Vista previa"}
            </Button>
          }
        />
        <CardBody className={cn("grid gap-4", showPreview && "lg:grid-cols-2")}>
          <Textarea
            name="description"
            aria-label="Descripción en Markdown"
            rows={16}
            maxLength={50000}
            className="font-mono text-xs"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          {showPreview && (
            <div className="prose-theme max-h-[32rem] overflow-auto rounded-[var(--radius-sm)] border border-line p-4 text-sm" dangerouslySetInnerHTML={{ __html: html }} />
          )}
          <F name="highlights" label="Puntos destacados" hint="Uno por línea (se muestran como viñetas)." className={cn(showPreview && "lg:col-span-2")}>
            <Textarea id="p-highlights" name="highlights" rows={5} maxLength={5000} defaultValue={values.highlights.join("\n")} />
          </F>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Especificaciones"
          description="Agrupadas por categoría (ej. Corte, Navegación, Batería)."
          actions={
            <Button type="button" variant="outline" size="sm" onClick={() => setSpecs((s) => [...s, { category: "", items: [{ label: "", value: "" }] }])}>
              + Grupo
            </Button>
          }
        />
        <CardBody className="space-y-5">
          {specs.length === 0 && <p className="text-sm text-muted">Sin especificaciones.</p>}
          {specs.map((g, gi) => (
            <div key={gi} className="rounded-[var(--radius-sm)] border border-line p-3">
              <div className="mb-2 flex gap-2">
                <Input
                  aria-label="Nombre del grupo"
                  placeholder="Nombre del grupo (ej. Corte)"
                  value={g.category}
                  onChange={(e) => setGroup(gi, { ...g, category: e.target.value })}
                  className="font-semibold"
                />
                <Button type="button" variant="ghost" size="md" disabled={gi === 0} onClick={() => setSpecs((s) => { const n = [...s]; [n[gi - 1], n[gi]] = [n[gi], n[gi - 1]]; return n; })} aria-label="Subir grupo">
                  ↑
                </Button>
                <Button type="button" variant="ghost" size="md" onClick={() => setSpecs((s) => s.filter((_, i) => i !== gi))} aria-label="Quitar grupo" className="text-danger">
                  ✕
                </Button>
              </div>
              <div className="space-y-2">
                {g.items.map((it, ii) => (
                  <div key={ii} className="grid grid-cols-[1fr_1.5fr_auto] gap-2">
                    <Input
                      aria-label="Característica"
                      placeholder="Característica"
                      value={it.label}
                      onChange={(e) => setGroup(gi, { ...g, items: g.items.map((x, j) => (j === ii ? { ...x, label: e.target.value } : x)) })}
                    />
                    <Input
                      aria-label="Valor"
                      placeholder="Valor"
                      value={it.value}
                      onChange={(e) => setGroup(gi, { ...g, items: g.items.map((x, j) => (j === ii ? { ...x, value: e.target.value } : x)) })}
                    />
                    <Button type="button" variant="ghost" onClick={() => setGroup(gi, { ...g, items: g.items.filter((_, j) => j !== ii) })} aria-label="Quitar fila">
                      ✕
                    </Button>
                  </div>
                ))}
              </div>
              <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setGroup(gi, { ...g, items: [...g.items, { label: "", value: "" }] })}>
                + Fila
              </Button>
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Variantes"
          description="Opcional. Ej.: versiones por superficie de corte. Si cargás variantes, el comprador elige una."
          actions={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setVariants((vs) => [...vs, { key: newKey(), id: null, name: "", sku: "", price: "", compareAtPrice: "", stock: "", coverageM2: "", active: true }])
              }
            >
              + Variante
            </Button>
          }
        />
        {variants.length === 0 ? (
          <CardBody>
            <p className="text-sm text-muted">Sin variantes.</p>
          </CardBody>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="text-xs font-semibold uppercase tracking-wide text-muted">
                  <th className="border-b border-line bg-surface-2 px-3 py-2">Nombre</th>
                  <th className="border-b border-line bg-surface-2 px-3 py-2">SKU</th>
                  <th className="border-b border-line bg-surface-2 px-3 py-2">Precio</th>
                  <th className="border-b border-line bg-surface-2 px-3 py-2">Precio ant.</th>
                  {stockTracking && <th className="border-b border-line bg-surface-2 px-3 py-2">Stock</th>}
                  <th className="border-b border-line bg-surface-2 px-3 py-2">m²</th>
                  <th className="border-b border-line bg-surface-2 px-3 py-2">Activa</th>
                  <th className="border-b border-line bg-surface-2 px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {variants.map((v, i) => (
                  <tr key={v.key}>
                    <td className="border-b border-line px-2 py-2">
                      <Input aria-label={`Nombre variante ${i + 1}`} value={v.name} required onChange={(e) => setVariant(v.key, { name: e.target.value })} placeholder="Ej.: 1500 m²" />
                    </td>
                    <td className="w-32 border-b border-line px-2 py-2">
                      <Input aria-label="SKU" value={v.sku} onChange={(e) => setVariant(v.key, { sku: e.target.value })} />
                    </td>
                    <td className="w-28 border-b border-line px-2 py-2">
                      <Input aria-label="Precio" inputMode="decimal" value={v.price} onChange={(e) => setVariant(v.key, { price: e.target.value })} />
                    </td>
                    <td className="w-28 border-b border-line px-2 py-2">
                      <Input aria-label="Precio anterior" inputMode="decimal" value={v.compareAtPrice} onChange={(e) => setVariant(v.key, { compareAtPrice: e.target.value })} />
                    </td>
                    {stockTracking && (
                      <td className="w-20 border-b border-line px-2 py-2">
                        <Input aria-label="Stock" inputMode="numeric" value={v.stock} onChange={(e) => setVariant(v.key, { stock: e.target.value })} />
                      </td>
                    )}
                    <td className="w-24 border-b border-line px-2 py-2">
                      <Input aria-label="Superficie m²" inputMode="numeric" value={v.coverageM2} onChange={(e) => setVariant(v.key, { coverageM2: e.target.value })} />
                    </td>
                    <td className="border-b border-line px-2 py-2 text-center">
                      <input
                        type="checkbox"
                        aria-label="Activa"
                        checked={v.active}
                        onChange={(e) => setVariant(v.key, { active: e.target.checked })}
                        className="h-4 w-4 accent-[var(--color-primary)]"
                      />
                    </td>
                    <td className="border-b border-line px-2 py-2 whitespace-nowrap">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={i === 0}
                        aria-label="Subir"
                        onClick={() => setVariants((vs) => { const n = [...vs]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })}
                      >
                        ↑
                      </Button>
                      <Button type="button" variant="ghost" size="sm" aria-label="Quitar variante" className="text-danger" onClick={() => setVariants((vs) => vs.filter((x) => x.key !== v.key))}>
                        ✕
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="SEO" description="Cómo aparece el producto en Google. Vacío = se usan el nombre y la bajada." />
        <CardBody className="space-y-4">
          <F name="seoTitle" label={<span className="flex justify-between">Título <Counter value={seoTitle} max={60} /></span>}>
            <Input id="p-seoTitle" name="seoTitle" maxLength={60} value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} placeholder={name} />
          </F>
          <F name="seoDescription" label={<span className="flex justify-between">Descripción <Counter value={seoDescription} max={160} /></span>}>
            <Textarea id="p-seoDescription" name="seoDescription" maxLength={160} rows={3} value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} />
          </F>
        </CardBody>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-bg/95 px-1 py-3 backdrop-blur">
        <div className="mr-auto min-w-0 flex-1">
          <FieldErrorsSummary />
          <SaveMessage />
        </div>
        <SubmitButton>{isNew ? "Crear producto" : "Guardar cambios"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

function SaveMessage() {
  const { state } = useActionForm();
  if (!state || (!state.error && !state.message)) return null;
  return (
    <p role="status" className={cn("text-sm font-medium", state.error ? "text-danger" : "text-success")}>
      {state.error ?? `✓ ${state.message}`}
    </p>
  );
}
