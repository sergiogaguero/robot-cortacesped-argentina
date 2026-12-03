import Script from "next/script";
import type { Settings } from "@/lib/settings";

/** Scripts opcionales de terceros: Píxel de Meta y Google Analytics 4 (solo si están activados). */
export function StoreScripts({ settings }: { settings: Settings }) {
  const { metaPixel, ga4 } = settings.integrations;
  const pixelId = metaPixel.enabled ? metaPixel.pixelId.replace(/[^\d]/g, "") : "";
  const gaId = ga4.enabled ? ga4.measurementId.replace(/[^A-Za-z0-9-]/g, "") : "";

  return (
    <>
      {pixelId && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');fbq('track','PageView');`}
        </Script>
      )}
      {gaId && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${gaId}');`}
          </Script>
        </>
      )}
    </>
  );
}
