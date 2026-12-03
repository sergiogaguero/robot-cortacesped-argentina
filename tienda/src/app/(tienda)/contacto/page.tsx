import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { listActiveProducts } from "@/lib/catalog";
import { whatsappLink } from "@/lib/format";
import { buttonClass, Card } from "@/components/ui";
import { ContactForm } from "@/components/store/contact-form";
import { WhatsAppLink } from "@/components/store/tracker";
import { InstagramIcon, MailIcon, PhoneIcon, PinIcon, WhatsAppIcon } from "@/components/store/icons";

export const metadata: Metadata = {
  title: "Contacto",
  description: "Escribinos y te ayudamos a elegir el robot cortacésped ideal para tu jardín.",
  alternates: { canonical: "/contacto" },
};

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ producto?: string }> }) {
  const [{ producto }, settings, products] = await Promise.all([searchParams, getSettings(), listActiveProducts()]);
  const s = settings.store;
  const row = "flex items-center gap-3 text-sm text-fg";

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-bold text-fg">Contacto</h1>
      <p className="mt-1 text-muted">¿Tenés dudas sobre qué modelo elegir? Escribinos y te asesoramos sin compromiso.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <Card className="p-5 sm:p-6">
          <ContactForm products={products.map((p) => p.name)} defaultProduct={producto} />
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-bold text-fg">Otras formas de contactarnos</h2>
          {s.whatsapp && (
            <WhatsAppLink href={whatsappLink(s.whatsapp, "¡Hola! Tengo una consulta.")} className={buttonClass("primary", "lg", "w-full")}>
              <WhatsAppIcon width={20} height={20} /> WhatsApp
            </WhatsAppLink>
          )}
          <ul className="space-y-3">
            {s.phone && (
              <li>
                <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className={`${row} hover:underline`}>
                  <PhoneIcon className="text-primary" /> {s.phone}
                </a>
              </li>
            )}
            {s.email && (
              <li>
                <a href={`mailto:${s.email}`} className={`${row} break-all hover:underline`}>
                  <MailIcon className="shrink-0 text-primary" /> {s.email}
                </a>
              </li>
            )}
            {s.instagram && (
              <li>
                <a href={s.instagram} target="_blank" rel="noopener noreferrer" className={`${row} hover:underline`}>
                  <InstagramIcon className="text-primary" /> Instagram
                </a>
              </li>
            )}
            {s.address && (
              <li className={row}>
                <PinIcon className="text-primary" /> {s.address}
              </li>
            )}
          </ul>
        </Card>
      </div>
    </div>
  );
}
