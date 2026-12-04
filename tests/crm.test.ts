import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { productSchema } from "@/content/schemas";
import { fetchCrmProducts, mergeWithCrm, parseCrmResponse, slugify, type CrmProduct, type LocalProduct } from "@/lib/crm";
import { parseTiendaRate } from "@/lib/exchange-rate";

const dir = join(process.cwd(), "src/content/products");
const local = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as LocalProduct);

const crm = (p: Partial<CrmProduct> & { slug: string }): CrmProduct => ({
  name: p.slug,
  price: 1000,
  inStock: true,
  coverageM2: 600,
  variants: [],
  ...p,
});

describe("parseCrmResponse", () => {
  it("lee productos válidos y descarta lo que no sirve", () => {
    const out = parseCrmResponse({
      products: [
        { slug: "v600", name: "TerraMow V600", price: 1750, inStock: true, coverageM2: 600, variants: [] },
        { slug: "Mal Slug", price: 1 },
        null,
        { slug: "x2", price: 0, inStock: false, variants: [{ name: "3000 m²", price: 3166, coverageM2: 3000 }] },
      ],
    });
    expect(out).toEqual([
      { slug: "v600", name: "TerraMow V600", price: 1750, inStock: true, coverageM2: 600, variants: [] },
      { slug: "x2", name: "", price: null, inStock: false, coverageM2: null, variants: [{ name: "3000 m²", price: 3166, coverageM2: 3000 }] },
    ]);
  });
  it("devuelve null si la respuesta no tiene la lista", () => {
    expect(parseCrmResponse({})).toBeNull();
    expect(parseCrmResponse(null)).toBeNull();
  });
});

describe("mergeWithCrm", () => {
  it("sin CRM se publican las fichas como están, con aviso", () => {
    const r = mergeWithCrm(local, null);
    expect(r.products).toBe(local);
    expect(r.warnings).toHaveLength(1);
  });

  it("solo se publican los productos activos en el CRM que tienen ficha", () => {
    const r = mergeWithCrm(local, [crm({ slug: "v600" }), crm({ slug: "robot-nuevo" })]);
    expect(r.products.map((p) => p.slug)).toEqual(["v600"]);
    expect(r.warnings.some((w) => w.startsWith("robot-nuevo:"))).toBe(true);
    expect(r.warnings.some((w) => w.startsWith("v1000:"))).toBe(true);
  });

  it("precio y stock salen del CRM, el resto de la ficha queda igual", () => {
    const ficha = local.find((p) => p.slug === "v1000")!;
    const [p] = mergeWithCrm([ficha], [crm({ slug: "v1000", price: 2500, inStock: false, coverageM2: 1200 })]).products;
    expect(p!.priceUSD).toBe(2500);
    expect(p!.inStock).toBe(false);
    expect(p!.coverageM2).toBe(1200);
    expect(p!.tagline).toBe(ficha.tagline);
    expect(productSchema.safeParse(p).success).toBe(true);
  });

  it("las versiones toman precio del CRM y conservan id y etiqueta de la ficha", () => {
    const ficha = local.find((p) => p.slug === "neomow-x2")!;
    const [p] = mergeWithCrm(
      [ficha],
      [
        crm({
          slug: "neomow-x2",
          price: 3000,
          coverageM2: 6000,
          variants: [
            { name: "6000 m²", price: 4000, coverageM2: 6000 },
            { name: "3000 m²", price: 3000, coverageM2: 3000 },
          ],
        }),
      ],
    ).products;
    expect(p!.variants!.map((v) => [v.coverageM2, v.priceUSD])).toEqual([[3000, 3000], [6000, 4000]]);
    expect(p!.variants!.map((v) => v.id)).toEqual(ficha.variants!.filter((v) => v.coverageM2 !== 4000).map((v) => v.id));
    expect(p!.priceUSD).toBe(3000);
    expect(p!.coverageM2).toBe(6000);
    expect(productSchema.safeParse(p).success).toBe(true);
  });

  it("si en el CRM queda una sola versión, se publica como producto simple", () => {
    const ficha = local.find((p) => p.slug === "neomow-x2")!;
    const [p] = mergeWithCrm([ficha], [crm({ slug: "neomow-x2", variants: [{ name: "4000", price: 3520, coverageM2: 4000 }] })]).products;
    expect(p!.variants).toBeUndefined();
    expect(p!.priceUSD).toBe(3520);
    expect(p!.coverageM2).toBe(4000);
    expect(productSchema.safeParse(p).success).toBe(true);
  });

  it("una versión nueva del CRM se agrega con id a partir del nombre", () => {
    const ficha = local.find((p) => p.slug === "neomow-x2")!;
    const [p] = mergeWithCrm(
      [ficha],
      [crm({ slug: "neomow-x2", variants: [{ name: "3000", price: 3166, coverageM2: 3000 }, { name: "X2 Ultra 8000", price: 5000, coverageM2: 8000 }] })],
    ).products;
    expect(p!.variants!.at(-1)).toEqual({ id: "x2-ultra-8000", label: "X2 Ultra 8000", coverageM2: 8000, priceUSD: 5000 });
  });
});

describe("fetchCrmProducts", () => {
  it("lee /api/public/products y devuelve null si falla", async () => {
    let pedida = "";
    const ok = (async (url: string) => {
      pedida = url;
      return { ok: true, json: async () => ({ products: [{ slug: "v600", price: 1750 }] }) };
    }) as unknown as typeof fetch;
    expect((await fetchCrmProducts("https://crm.test/", ok))?.map((p) => p.slug)).toEqual(["v600"]);
    expect(pedida).toBe("https://crm.test/api/public/products");
    const falla = (async () => {
      throw new Error("red");
    }) as unknown as typeof fetch;
    expect(await fetchCrmProducts("https://crm.test", falla)).toBeNull();
  });
});

describe("varios", () => {
  it("slugify", () => {
    expect(slugify("L Pro · 2000 m²")).toBe("l-pro-2000-m2");
    expect(slugify("Versión Única")).toBe("version-unica");
  });
  it("parseTiendaRate lee rate de /api/exchange-rate", () => {
    expect(parseTiendaRate({ rate: 1645.5, source: "dolarapi:oficial" })).toBe(1645.5);
    expect(parseTiendaRate({ rate: "1645" })).toBeNull();
    expect(parseTiendaRate(null)).toBeNull();
  });
});
