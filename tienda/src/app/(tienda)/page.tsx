import Link from "next/link";
import { listActiveProducts } from "@/lib/catalog";
import { whatsappLink } from "@/lib/format";
import { buttonClass, LinkButton } from "@/components/ui";
import { getStore, productPriceView } from "@/lib/store/server";
import { ProductCard } from "@/components/store/product-card";
import { WhatsAppLink } from "@/components/store/tracker";
import { ChatIcon, ShieldIcon, TruckIcon, WalletIcon, WhatsAppIcon } from "@/components/store/icons";

export default async function HomePage() {
  const { settings, rate } = await getStore();
  const products = await listActiveProducts();
  const featured = products.filter((p) => p.featured);
  const f = settings.features;
  const wa = settings.store.whatsapp;

  const steps = [
    { title: "Elegís tu robot", text: "Compará modelos según la superficie y la pendiente de tu terreno." },
    { title: "Hacés tu pedido", text: "Completás tus datos en un minuto. No se cobra nada en ese momento." },
    { title: "Te contactamos", text: "Confirmamos stock y precio final, y coordinamos el pago y la entrega." },
  ];

  const trust = [
    { icon: ShieldIcon, title: "Garantía del fabricante", text: "Productos nuevos, con la garantía de cada marca." },
    f.shipping.enabled
      ? { icon: TruckIcon, title: "Envíos a todo el país", text: "Calculá el costo de envío en el checkout." }
      : { icon: TruckIcon, title: "Entrega coordinada", text: "Acordamos con vos la forma de entrega." },
    { icon: WalletIcon, title: "Pagás cuando confirmamos", text: "Sin cobros automáticos: primero hablamos." },
    { icon: ChatIcon, title: "Asesoramiento real", text: "Te ayudamos a elegir el modelo indicado." },
  ];

  return (
    <>
      {/* Portada */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 md:grid-cols-[1.1fr_1fr] md:py-16">
          <div>
            {settings.branding.tagline && <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">{settings.branding.tagline}</p>}
            <h1 className="text-balance text-4xl font-extrabold leading-tight text-fg sm:text-5xl">{settings.branding.heroTitle}</h1>
            {settings.branding.heroSubtitle && <p className="mt-4 max-w-xl text-pretty text-lg text-muted">{settings.branding.heroSubtitle}</p>}
            <div className="mt-7 flex flex-wrap gap-3">
              <LinkButton href="/productos" size="lg">
                Ver modelos
              </LinkButton>
              {wa && (
                <WhatsAppLink href={whatsappLink(wa, "¡Hola! Quiero asesoramiento para elegir un robot cortacésped.")} className={buttonClass("outline", "lg")}>
                  <WhatsAppIcon width={20} height={20} /> Asesorame por WhatsApp
                </WhatsAppLink>
              )}
            </div>
          </div>
          {featured[0]?.images[0] && (
            <Link
              href={`/productos/${featured[0].slug}`}
              className="relative mx-auto block aspect-square w-full max-w-md overflow-hidden rounded-[var(--radius)] bg-surface-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={featured[0].images[0].src} alt={featured[0].images[0].alt} className="h-full w-full object-contain p-6" />
              <span className="absolute bottom-3 left-3 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-fg shadow-[var(--shadow)]">
                {featured[0].name}
              </span>
            </Link>
          )}
        </div>
      </section>

      {/* Confianza */}
      <section aria-label="Por qué comprarnos" className="border-b border-line bg-bg">
        <ul className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-6 lg:grid-cols-4">
          {trust.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                <Icon />
              </span>
              <span>
                <span className="block text-sm font-semibold text-fg">{title}</span>
                <span className="block text-xs text-muted">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {featured.length > 0 && featured.length < products.length && (
        <section className="mx-auto max-w-6xl px-4 pt-12">
          <h2 className="mb-5 text-2xl font-bold text-fg">Destacados</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((p, i) => (
              <ProductCard key={p.id} product={p} view={productPriceView(p, settings, rate)} rate={rate} priority={i < 2} />
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 pt-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-bold text-fg">Todos los modelos</h2>
          <Link href="/productos" className="text-sm font-semibold text-primary hover:underline">
            Ver catálogo con filtros →
          </Link>
        </div>
        {products.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p, i) => (
              <ProductCard key={p.id} product={p} view={productPriceView(p, settings, rate)} rate={rate} priority={i < 3 && !featured.length} />
            ))}
          </div>
        ) : (
          <p className="rounded-[var(--radius)] border border-line bg-surface p-8 text-center text-muted">Muy pronto vas a ver nuestros productos acá.</p>
        )}
      </section>

      {/* Cómo comprar */}
      <section className="mx-auto max-w-6xl px-4 pt-14">
        <h2 className="mb-6 text-2xl font-bold text-fg">Cómo comprar</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="rounded-[var(--radius)] border border-line bg-surface p-5 shadow-[var(--shadow)]">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-fg">{i + 1}</span>
              <h3 className="mt-3 font-bold text-fg">{s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* CTA WhatsApp */}
      {wa && (
        <section className="mx-auto max-w-6xl px-4 pt-14">
          <div className="flex flex-col items-start gap-4 rounded-[var(--radius)] bg-header p-6 text-header-fg sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <h2 className="text-xl font-bold">¿No sabés qué modelo te conviene?</h2>
              <p className="mt-1 text-sm opacity-80">Contanos cuántos m² tiene tu jardín y si tiene pendientes, y te recomendamos el ideal.</p>
            </div>
            <WhatsAppLink href={whatsappLink(wa, "¡Hola! Quiero que me recomienden un robot cortacésped para mi jardín.")} className={buttonClass("primary", "lg")}>
              <WhatsAppIcon width={20} height={20} /> Escribinos
            </WhatsAppLink>
          </div>
        </section>
      )}
    </>
  );
}
