/**
 * Siembra la base: usuarios iniciales, configuración, categoría, productos (desde el sitio
 * principal), zonas de envío de ejemplo y un cupón de ejemplo.
 *
 *   npm run db:seed                 siembra (idempotente: actualiza productos existentes por slug)
 *   npm run db:seed -- --if-empty   solo si la base no tiene usuarios (lo usa el deploy)
 *   npm run db:seed -- --demo       además crea pedidos, leads y eventos de ejemplo (para probar métricas)
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { defaultSettings } from "../src/lib/settings-schema";

const db = new PrismaClient();
const args = new Set(process.argv.slice(2));
// SEED_DEMO=true equivale a --demo (lo usa el deploy de un ambiente de prueba)
if (process.env.SEED_DEMO === "true") args.add("--demo");
const DATA = join(__dirname, "seed-data");

type SourceProduct = {
  name: string;
  slug: string;
  brand: string;
  series: string;
  segment: string;
  navigation: string;
  model: string;
  draft?: boolean;
  tagline: string;
  coverageM2: number;
  priceUSD: number | null;
  variants?: { id: string; label: string; coverageM2: number; priceUSD: number | null }[];
  inStock: boolean;
  highlights: string[];
  fit: { maxSlopeDeg: number };
  specs: { category: string; items: { label: string; value: string }[] }[];
  image: string;
  imageAlt: string;
  why: { title: string; text: string };
  specsNote?: string;
  seo: { title: string; description: string };
};

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

async function upsertUser(email: string | undefined, password: string | undefined, name: string, role: "ADMIN" | "SELLER") {
  if (!email || !password) return;
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return;
  await db.user.create({ data: { email: email.toLowerCase(), name, role, passwordHash: await bcrypt.hash(password, 10) } });
  console.log(`  usuario ${role}: ${email}`);
}

function descriptionFor(p: SourceProduct): string {
  return [
    `## ${p.why.title}`,
    "",
    p.why.text,
    "",
    "## Lo más destacado",
    "",
    ...p.highlights.map((h) => `- ${h}`),
    "",
    `**Navegación:** ${p.navigation}. **Ideal para:** ${p.segment.toLowerCase()}.`,
    ...(p.specsNote ? ["", `_${p.specsNote}_`] : []),
  ].join("\n");
}

async function seedProducts() {
  const category = await db.category.upsert({
    where: { slug: "robots-cortacesped" },
    create: { name: "Robots cortacésped", slug: "robots-cortacesped", description: "Robots cortacésped con IA, sin cables perimetrales.", sortOrder: 0 },
    update: {},
  });
  await db.category.upsert({
    where: { slug: "accesorios" },
    create: { name: "Accesorios y repuestos", slug: "accesorios", description: "Cuchillas, bases y accesorios.", sortOrder: 1 },
    update: {},
  });

  const files = readdirSync(DATA).filter((f) => f.endsWith(".json"));
  const order = ["v600", "v1000", "neomow-l", "neomow-x2"];
  for (const file of files) {
    const p = JSON.parse(readFileSync(join(DATA, file), "utf8")) as SourceProduct;
    const data = {
      name: p.name,
      brand: p.brand,
      model: p.model,
      tagline: p.tagline,
      description: descriptionFor(p),
      highlights: p.highlights,
      specs: p.specs as unknown as Prisma.InputJsonValue,
      price: p.priceUSD,
      inStock: p.inStock,
      status: p.draft ? ("DRAFT" as const) : ("ACTIVE" as const),
      featured: p.slug === "v1000",
      coverageM2: p.coverageM2,
      maxSlopeDeg: Math.round(p.fit.maxSlopeDeg),
      warrantyMonths: 12,
      seoTitle: p.seo.title,
      seoDescription: p.seo.description,
      sortOrder: order.indexOf(p.slug) >= 0 ? order.indexOf(p.slug) : 99,
      categoryId: category.id,
    };
    const product = await db.product.upsert({ where: { slug: p.slug }, create: { slug: p.slug, ...data }, update: data });

    // Imágenes: solo si el producto todavía no tiene
    if ((await db.productImage.count({ where: { productId: product.id } })) === 0) {
      const stem = p.image.replace(/\.[a-z]+$/, "");
      const imgs = readdirSync(join(DATA, "images"))
        .filter((f) => f === p.image || f.startsWith(`${stem}-`))
        .sort((a, b) => (a === p.image ? -1 : b === p.image ? 1 : a.localeCompare(b)));
      for (const [i, f] of imgs.entries()) {
        const buf = readFileSync(join(DATA, "images", f));
        const media = await db.media.create({ data: { filename: f, mimeType: MIME[f.split(".").pop()!] ?? "image/jpeg", size: buf.length, data: buf } });
        await db.productImage.create({ data: { productId: product.id, mediaId: media.id, alt: i === 0 ? p.imageAlt : `${p.name} — foto ${i + 1}`, sortOrder: i } });
      }
    }

    if (p.variants && (await db.productVariant.count({ where: { productId: product.id } })) === 0) {
      for (const [i, v] of p.variants.entries()) {
        await db.productVariant.create({ data: { productId: product.id, name: v.label, sku: `${p.slug}-${v.id}`.toUpperCase(), price: v.priceUSD, coverageM2: v.coverageM2, sortOrder: i } });
      }
    }
    console.log(`  producto: ${p.slug}${p.draft ? " (borrador)" : ""}`);
  }
}

async function seedCommerce() {
  if ((await db.shippingZone.count()) === 0) {
    await db.shippingZone.createMany({
      data: [
        { name: "AMBA", provinces: ["Ciudad Autónoma de Buenos Aires", "Buenos Aires"], price: 0, eta: "2 a 4 días hábiles", sortOrder: 0 },
        { name: "Resto del país", provinces: [], price: 40, freeFrom: 3000, eta: "4 a 8 días hábiles", sortOrder: 1 },
      ],
    });
    console.log("  zonas de envío de ejemplo");
  }
  await db.coupon.upsert({ where: { code: "BIENVENIDA" }, create: { code: "BIENVENIDA", type: "PERCENT", value: 5, active: false }, update: {} });
  if (!(await db.storeSettings.findUnique({ where: { id: "store" } }))) {
    await db.storeSettings.create({
      data: {
        id: "store",
        data: { ...defaultSettings, store: { ...defaultSettings.store, notifyEmails: process.env.SEED_NOTIFY_EMAIL ? [process.env.SEED_NOTIFY_EMAIL] : [] } },
      },
    });
    console.log("  configuración por defecto");
  }
}

/** Datos de ejemplo para ver el CRM y las métricas con contenido. NO usar en producción. */
/** Usuarios de prueba (solo con --demo). Contraseña común: DEMO_PASSWORD. */
const DEMO_PASSWORD = "Demo1234";
const DEMO_USERS = [
  { email: "admin@demo.com", name: "Ana Admin", role: "ADMIN" as const },
  { email: "vendedor1@demo.com", name: "Víctor Vendedor", role: "SELLER" as const },
  { email: "vendedor2@demo.com", name: "Valeria Ventas", role: "SELLER" as const },
  { email: "cliente@demo.com", name: "Carlos Cliente", role: "CUSTOMER" as const },
];

async function seedDemoUsers() {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const u of DEMO_USERS) {
    const user = await db.user.upsert({ where: { email: u.email }, create: { ...u, passwordHash: hash }, update: {} });
    if (u.role === "CUSTOMER" && !(await db.customer.findUnique({ where: { userId: user.id } }))) {
      await db.customer.create({ data: { name: u.name, email: u.email, phone: "+54 9 11 5555-0000", province: "Buenos Aires", city: "Tandil", source: "registro web", userId: user.id } });
    }
  }
  // Las cuentas de cliente vienen apagadas; en el ambiente de prueba se encienden para poder probarlas.
  const row = await db.storeSettings.findUnique({ where: { id: "store" } });
  const data = (row?.data ?? {}) as Record<string, any>;
  data.features = { ...(data.features ?? {}), customerAccounts: { enabled: true } };
  await db.storeSettings.upsert({ where: { id: "store" }, create: { id: "store", data }, update: { data } });
  console.log(`  usuarios de prueba (${DEMO_USERS.map((u) => u.email).join(", ")}) con contraseña ${DEMO_PASSWORD}`);
}

async function seedDemo() {
  await seedDemoUsers();
  if ((await db.order.count()) > 0) return console.log("  (pedidos de ejemplo omitidos: ya hay pedidos)");
  const products = await db.product.findMany({ where: { status: "ACTIVE" }, include: { variants: true } });
  const sellers = await db.user.findMany({ where: { role: "SELLER", active: true } });
  const demoCustomer = await db.customer.findFirst({ where: { email: "cliente@demo.com" } });
  const names = ["Martín Gómez", "Lucía Fernández", "Diego Pereyra", "Carolina Ruiz", "Santiago López", "Valeria Sosa", "Pablo Medina", "Florencia Díaz", "Joaquín Romero", "Agustina Castro", "Federico Álvarez", "Camila Torres", "Nicolás Herrera", "Julieta Molina"];
  const provinces = ["Buenos Aires", "Ciudad Autónoma de Buenos Aires", "Córdoba", "Santa Fe", "Mendoza", "Neuquén", "Entre Ríos"];
  const statuses = ["NEW", "NEW", "CONTACTED", "AWAITING_PAYMENT", "PAID", "PREPARING", "SHIPPED", "DELIVERED", "DELIVERED", "CANCELLED"] as const;
  const payments = ["TRANSFER", "TRANSFER", "CARD", "CASH", "OTHER"];
  const rand = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!;
  const now = Date.now();
  const sessions: string[] = [];

  for (let d = 45; d >= 0; d--) {
    const day = new Date(now - d * 86400_000);
    const visits = 20 + Math.floor(Math.random() * 40);
    for (let v = 0; v < visits; v++) {
      const sid = `demo-${d}-${v}`;
      sessions.push(sid);
      const p = rand(products);
      const at = new Date(day.getTime() - Math.floor(Math.random() * 8 * 3600_000));
      const utm = Math.random() < 0.35 ? { utmSource: rand(["instagram", "facebook", "google"]), utmMedium: "paid", utmCampaign: "temporada-verano" } : {};
      await db.analyticsEvent.create({ data: { type: "page_view", path: "/", sessionId: sid, createdAt: at, device: Math.random() < 0.7 ? "mobile" : "desktop", ...utm } });
      if (Math.random() < 0.6) await db.analyticsEvent.create({ data: { type: "product_view", productId: p.id, sessionId: sid, createdAt: at, ...utm } });
      if (Math.random() < 0.12) await db.analyticsEvent.create({ data: { type: "add_to_cart", productId: p.id, sessionId: sid, createdAt: at, ...utm } });
      if (Math.random() < 0.06) await db.analyticsEvent.create({ data: { type: "begin_checkout", sessionId: sid, createdAt: at, ...utm } });
    }
    const ordersToday = Math.random() < 0.55 ? 1 + Math.floor(Math.random() * 2) : 0;
    for (let o = 0; o < ordersToday; o++) {
      const p = rand(products);
      const variant = p.variants.length ? rand(p.variants) : null;
      const price = Number(variant?.price ?? p.price ?? 2000);
      const name = rand(names);
      const email = `${name.split(" ")[0]!.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}.${Math.floor(Math.random() * 900 + 100)}@ejemplo.com`;
      const province = rand(provinces);
      const status = d < 2 ? "NEW" : rand(statuses);
      const created = new Date(day.getTime() - Math.floor(Math.random() * 10 * 3600_000));
      const customer = await db.customer.create({ data: { name, email, phone: `+54 9 11 ${Math.floor(Math.random() * 9000 + 1000)}-${Math.floor(Math.random() * 9000 + 1000)}`, province, city: "—", source: "web", createdAt: created } });
      await db.order.create({
        data: {
          publicToken: `demo${d}${o}${Math.random().toString(36).slice(2, 10)}`,
          status,
          paymentStatus: ["PAID", "PREPARING", "SHIPPED", "DELIVERED"].includes(status) ? "PAID" : "PENDING",
          customerId: customer.id,
          name,
          email,
          phone: customer.phone!,
          shippingMethod: Math.random() < 0.5 ? "DELIVERY" : "PICKUP",
          province,
          paymentMethod: rand(payments),
          currency: "USD",
          exchangeRate: 1565,
          subtotal: price,
          total: price,
          totalARS: Math.round(price * 1565),
          assignedToId: status !== "NEW" && sellers.length ? rand(sellers).id : null,
          contactedAt: status !== "NEW" ? new Date(created.getTime() + Math.floor(Math.random() * 20 + 1) * 3600_000) : null,
          paidAt: ["PAID", "PREPARING", "SHIPPED", "DELIVERED"].includes(status) ? new Date(created.getTime() + 2 * 86400_000) : null,
          utmSource: Math.random() < 0.4 ? rand(["instagram", "facebook", "google"]) : null,
          createdAt: created,
          items: { create: { productId: p.id, variantId: variant?.id, name: p.name, variantName: variant?.name, unitPrice: price, quantity: 1, total: price } },
          activities: { create: { type: "SYSTEM", customerId: customer.id, message: "Solicitud de compra recibida desde la tienda (demo)", createdAt: created } },
        },
      });
      await db.analyticsEvent.create({ data: { type: "purchase_request", sessionId: rand(sessions), value: price, createdAt: created } });
    }
    if (Math.random() < 0.7) {
      const name = rand(names);
      await db.lead.create({
        data: {
          source: rand(["META_LEAD_ADS", "META_LEAD_ADS", "WEB_CONTACT", "WHATSAPP", "INSTAGRAM"] as const),
          name,
          email: `${name.split(" ")[1]!.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}${d}@ejemplo.com`,
          phone: `+54 9 11 ${Math.floor(Math.random() * 9000 + 1000)}-${Math.floor(Math.random() * 9000 + 1000)}`,
          productInterest: rand(products).name,
          campaign: "Temporada verano",
          formName: "Consulta robot cortacésped",
          status: d < 3 ? "NEW" : rand(["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST"] as const),
          createdAt: new Date(day.getTime() - Math.floor(Math.random() * 8 * 3600_000)),
        },
      });
    }
  }
  // Pedidos del cliente de prueba (se ven en /cuenta) y leads repartidos entre vendedores
  if (demoCustomer) {
    const mine = await db.order.findMany({ where: { status: { in: ["DELIVERED", "AWAITING_PAYMENT"] } }, orderBy: { createdAt: "desc" }, take: 2 });
    for (const o of mine) {
      await db.order.update({ where: { id: o.id }, data: { customerId: demoCustomer.id, name: demoCustomer.name, email: demoCustomer.email!, phone: demoCustomer.phone! } });
    }
  }
  if (sellers.length) {
    const leads = await db.lead.findMany({ where: { status: { not: "NEW" } } });
    for (const l of leads) await db.lead.update({ where: { id: l.id }, data: { assignedToId: rand(sellers).id } });
  }
  console.log("  datos de ejemplo (pedidos, leads y eventos de 45 días)");
}

async function main() {
  if (args.has("--if-empty") && (await db.user.count()) > 0) {
    console.log("Seed omitido: la base ya tiene datos.");
    return;
  }
  console.log("Sembrando base…");
  await upsertUser(process.env.SEED_ADMIN_EMAIL, process.env.SEED_ADMIN_PASSWORD, "Administrador", "ADMIN");
  await upsertUser(process.env.SEED_SELLER_EMAIL, process.env.SEED_SELLER_PASSWORD, "Ventas", "SELLER");
  await seedCommerce();
  await seedProducts();
  if (args.has("--demo")) await seedDemo();
  console.log("Listo.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
