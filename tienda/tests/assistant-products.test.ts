import { describe, expect, it } from "vitest";
import { checkProductEdit, productChangeLines, productCreateLines, productFormEntries, type ProductSnapshot } from "@/lib/assistant/product-core";

const base: ProductSnapshot = {
  slug: "terramow-v1000",
  name: "TerraMow V1000",
  brand: "TerraMow",
  model: "V1000",
  categoryId: "cat1",
  tagline: "Hasta 1200 m²",
  description: "Descripción larga",
  highlights: ["Sin cable", "Triple cámara"],
  specs: [{ category: "General", items: [{ label: "Batería", value: "5 Ah" }] }],
  price: 2100,
  compareAtPrice: null,
  sku: "TM-V1000",
  stock: 5,
  inStock: true,
  status: "ACTIVE",
  featured: false,
  coverageM2: 1200,
  maxSlopeDeg: 18,
  warrantyMonths: 24,
  weightKg: 12.5,
  seoTitle: null,
  seoDescription: null,
  sortOrder: 3,
  variants: [],
};

describe("editar un producto", () => {
  it("cambia solo lo pedido y conserva todo lo demás", () => {
    const fd = productFormEntries("p1", base, { precio: 1990, stock: 3 });
    expect(fd).toMatchObject({ productId: "p1", slug: "terramow-v1000", name: "TerraMow V1000", price: "1990", stock: "3", inStock: "on", status: "ACTIVE", featured: "", sortOrder: "3" });
    expect(fd.highlights).toBe("Sin cable\nTriple cámara");
    expect(JSON.parse(fd.specs)).toEqual(base.specs);
    expect(fd.variants).toBe("[]");
    expect(fd.compareAtPrice).toBe("");
    expect(fd.weightKg).toBe("12.5");
  });
  it("puede quitar el precio anterior (tachado) y marcar sin stock", () => {
    const fd = productFormEntries("p1", { ...base, compareAtPrice: 2500 }, { precioAnterior: null, hayStock: false });
    expect(fd.compareAtPrice).toBe("");
    expect(fd.inStock).toBe("");
  });
  it("edita el precio y el stock de una variante sin tocar las otras", () => {
    const withVariants: ProductSnapshot = {
      ...base,
      variants: [
        { id: "v1", name: "Estándar", sku: null, price: 2100, compareAtPrice: null, stock: 2, coverageM2: null, active: true },
        { id: "v2", name: "Pro", sku: "PRO", price: 2600, compareAtPrice: null, stock: 1, coverageM2: 1500, active: true },
      ],
    };
    const v = JSON.parse(productFormEntries("p1", withVariants, { variantes: [{ varianteId: "v2", precio: 2490, stock: 0 }] }).variants);
    expect(v).toEqual([
      { id: "v1", name: "Estándar", sku: null, price: 2100, compareAtPrice: null, stock: 2, coverageM2: null, active: true },
      { id: "v2", name: "Pro", sku: "PRO", price: 2490, compareAtPrice: null, stock: 0, coverageM2: 1500, active: true },
    ]);
  });
  it("muestra cada cambio con el valor de antes y el de después", () => {
    expect(productChangeLines(base, { precio: 1990, stock: 3, estado: "ARCHIVED", destacado: true }, "USD")).toEqual([
      "Precio: USD 2.100 → USD 1.990",
      "Stock: 5 → 3",
      "Estado: Publicado → Archivado",
      "Destacado: no → sí",
    ]);
  });
  it("muestra el cambio de una variante por su nombre", () => {
    const p = { ...base, variants: [{ id: "v2", name: "Pro", sku: null, price: 2600, compareAtPrice: null, stock: 1, coverageM2: null, active: true }] };
    expect(productChangeLines(p, { variantes: [{ varianteId: "v2", precio: 2490, activa: false }] }, "USD")).toEqual(["Variante Pro: precio USD 2.600 → USD 2.490, activa sí → no"]);
  });
  it("rechaza lo que no se puede aplicar", () => {
    const p = { ...base, variants: [{ id: "v2", name: "Pro", sku: null, price: 2600, compareAtPrice: null, stock: 1, coverageM2: null, active: true }] };
    expect(checkProductEdit(base, {})).toBe("No hay ningún cambio para hacer.");
    expect(checkProductEdit(base, { precio: 2100 })).toBe("No hay ningún cambio para hacer.");
    expect(checkProductEdit(p, { precio: 1 })).toMatch(/tiene variantes/);
    expect(checkProductEdit(p, { variantes: [{ varianteId: "otra", precio: 1 }] })).toMatch(/variante/);
    expect(checkProductEdit(base, { precio: 1990 })).toBeNull();
  });
});

describe("crear un producto", () => {
  it("arma el formulario de alta: queda en borrador si no se indica otra cosa", () => {
    const fd = productFormEntries(null, null, { nombre: "Hookii Neomow L SE", marca: "Hookii", precio: 1600, coberturaM2: 800 });
    expect(fd).toMatchObject({ name: "Hookii Neomow L SE", brand: "Hookii", slug: "", price: "1600", coverageM2: "800", status: "DRAFT", inStock: "on", variants: "[]", specs: "[]", highlights: "" });
    expect(fd.productId).toBeUndefined();
  });
  it("muestra los datos del alta", () => {
    expect(productCreateLines({ nombre: "Hookii Neomow L SE", marca: "Hookii", precio: 1600, stock: 2 }, "USD")).toEqual([
      "Nombre: Hookii Neomow L SE",
      "Marca: Hookii",
      "Precio: USD 1.600",
      "Stock: 2",
      "Estado: Borrador (no se ve en la tienda)",
    ]);
  });
});
