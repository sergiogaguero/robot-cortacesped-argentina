import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineCollection } from "astro:content";
import { glob, type Loader } from "astro/loaders";
import { blogSchema, faqSchema, productSchema } from "./content/schemas";
import { DEFAULT_CRM_URL, fetchCrmProducts, mergeWithCrm, type LocalProduct } from "./lib/crm";

/**
 * Productos: las fichas de src/content/products + precio, versiones y stock del CRM (ver src/lib/crm.ts).
 * Se lee al publicar: cada cambio de producto en el CRM vuelve a publicar la web (WEB_DEPLOY_HOOK_URL).
 */
function productsFromCrm(): Loader {
  return {
    name: "productos-crm",
    load: async ({ store, parseData, generateDigest, logger }) => {
      const dir = join(process.cwd(), "src/content/products");
      const local = readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as LocalProduct);
      const crmUrl = process.env.PUBLIC_CRM_URL || process.env.PUBLIC_STORE_URL || DEFAULT_CRM_URL;
      const crm = await fetchCrmProducts(crmUrl);
      const { products, warnings } = mergeWithCrm(local, crm);
      for (const w of warnings) logger.warn(w);
      logger.info(crm ? `${products.length} productos desde el CRM (${crmUrl})` : `${products.length} productos desde los JSON`);
      store.clear();
      for (const p of products) {
        const data = await parseData({ id: p.slug, data: p });
        store.set({ id: p.slug, data, digest: generateDigest(data) });
      }
    },
  };
}

const products = defineCollection({
  loader: productsFromCrm(),
  schema: productSchema,
});

const faq = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/faq" }),
  schema: faqSchema,
});

const blog = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/blog" }),
  schema: ({ image }) => blogSchema.extend({ cover: image() }),
});

export const collections = { products, faq, blog };
