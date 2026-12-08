import Link from "next/link";
import type { Settings } from "@/lib/settings";
import { whatsappLink } from "@/lib/format";
import { InstagramIcon, MailIcon, PhoneIcon, PinIcon, WhatsAppIcon } from "./icons";
import { WhatsAppLink } from "./tracker";

/** Pie de página con datos de contacto y links legales obligatorios (según la configuración). */
export function StoreFooter({ settings }: { settings: Settings }) {
  const { store, branding, features: f } = settings;
  const year = new Date().getFullYear();
  const linkCls = "text-sm text-muted hover:text-fg hover:underline";

  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2">
          <p className="font-bold text-fg">{store.name}</p>
          {branding.tagline && <p className="text-sm text-muted">{branding.tagline}</p>}
          {store.legalName && <p className="text-xs text-muted">{store.legalName}</p>}
          {store.cuit && <p className="text-xs text-muted">CUIT {store.cuit}</p>}
          {store.sellerLegend && <p className="text-xs font-medium text-fg">{store.sellerLegend}</p>}
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold text-fg">Contacto</h2>
          <ul className="space-y-2">
            {store.whatsapp && (
              <li>
                <WhatsAppLink href={whatsappLink(store.whatsapp, "¡Hola! Quiero hacer una consulta.")} className={`${linkCls} inline-flex items-center gap-2`}>
                  <WhatsAppIcon width={16} height={16} /> WhatsApp
                </WhatsAppLink>
              </li>
            )}
            {store.phone && (
              <li>
                <a href={`tel:${store.phone.replace(/[^\d+]/g, "")}`} className={`${linkCls} inline-flex items-center gap-2`}>
                  <PhoneIcon width={16} height={16} /> {store.phone}
                </a>
              </li>
            )}
            {store.email && (
              <li>
                <a href={`mailto:${store.email}`} className={`${linkCls} inline-flex items-center gap-2 break-all`}>
                  <MailIcon width={16} height={16} /> {store.email}
                </a>
              </li>
            )}
            {store.instagram && (
              <li>
                <a href={store.instagram} target="_blank" rel="noopener noreferrer" className={`${linkCls} inline-flex items-center gap-2`}>
                  <InstagramIcon width={16} height={16} /> Instagram
                </a>
              </li>
            )}
            {store.address && (
              <li className="inline-flex items-center gap-2 text-sm text-muted">
                <PinIcon width={16} height={16} /> {store.address}
              </li>
            )}
          </ul>
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold text-fg">Tienda</h2>
          <ul className="space-y-2">
            <li><Link href="/productos" className={linkCls}>Productos</Link></li>
            <li><Link href="/carrito" className={linkCls}>Carrito</Link></li>
            <li><Link href="/contacto" className={linkCls}>Contacto</Link></li>
            {f.customerAccounts.enabled && <li><Link href="/cuenta" className={linkCls}>Mi cuenta</Link></li>}
            {store.mainSiteUrl && (
              <li><a href={store.mainSiteUrl} target="_blank" rel="noopener noreferrer" className={linkCls}>Sitio principal</a></li>
            )}
          </ul>
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold text-fg">Legales</h2>
          <ul className="space-y-2">
            <li><Link href="/legales/terminos" className={linkCls}>Términos y condiciones</Link></li>
            <li><Link href="/legales/privacidad" className={linkCls}>Política de privacidad</Link></li>
            {f.consumerDefense.enabled && f.consumerDefense.url && (
              <li>
                <a href={f.consumerDefense.url} target="_blank" rel="noopener noreferrer" className={linkCls}>
                  Defensa de las y los consumidores. Para reclamos ingresá acá
                </a>
              </li>
            )}
          </ul>
          {f.regretButton.enabled && (
            <Link
              href="/arrepentimiento"
              className="mt-4 inline-flex h-9 items-center rounded-[var(--radius-sm)] border border-line px-3 text-sm font-semibold text-fg hover:bg-surface-2"
            >
              Botón de arrepentimiento
            </Link>
          )}
          {f.dataFiscal.enabled && (f.dataFiscal.imageUrl || f.dataFiscal.url) && (
            <div className="mt-4">
              <a href={f.dataFiscal.url || undefined} target="_blank" rel="noopener noreferrer" className="inline-block" aria-label="Data Fiscal (ARCA)">
                {f.dataFiscal.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.dataFiscal.imageUrl} alt="Código QR de Data Fiscal" width={72} height={98} className="h-auto w-[72px]" />
                ) : (
                  <span className={linkCls}>Data Fiscal</span>
                )}
              </a>
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto max-w-6xl space-y-1 px-4 py-5 text-xs text-muted">
          {branding.footerText && <p>{branding.footerText}</p>}
          <p>
            © {year} {store.legalName || store.name}. Todos los derechos reservados.
          </p>
        </div>
      </div>
    </footer>
  );
}
