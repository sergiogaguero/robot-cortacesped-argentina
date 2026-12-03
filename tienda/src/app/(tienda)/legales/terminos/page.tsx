import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Términos y condiciones", alternates: { canonical: "/legales/terminos" } };

export default async function TermsPage() {
  const s = await getSettings();
  const { store, features: f } = s;
  const owner = store.legalName || store.name;

  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-bold text-fg">Términos y condiciones</h1>
      <div className="prose-theme mt-4">
        <p>
          Estos términos regulan el uso de la tienda online de <strong>{store.name}</strong>
          {store.legalName && store.legalName !== store.name ? <>, operada por <strong>{store.legalName}</strong></> : null}
          {store.cuit ? <> (CUIT {store.cuit})</> : null}
          {store.address ? <>, con domicilio en {store.address}</> : null}. Al hacer un pedido aceptás estas condiciones.
        </p>

        <h2>1. Cómo funcionan los pedidos</h2>
        <p>
          Los pedidos realizados en este sitio son <strong>solicitudes de compra</strong>. Al enviarlos no se realiza ningún cobro automático
          {f.mercadopago.enabled ? " (salvo que elijas pagar con Mercado Pago)" : ""}. Recibida la solicitud, nos comunicamos con vos para confirmar
          disponibilidad de stock, el precio final, la forma de pago y la entrega. La venta se perfecciona cuando ambas partes confirman estas condiciones.
        </p>

        <h2>2. Precios</h2>
        <ul>
          <li>Los precios publicados pueden expresarse en {s.currency.base === "USD" ? "dólares estadounidenses" : "pesos argentinos"} e incluyen IVA, salvo indicación en contrario.</li>
          {s.currency.base === "USD" && (
            <li>
              Los importes en pesos que se muestran son aproximados, calculados con la cotización del dólar vigente al momento de la consulta. El importe
              final en pesos se confirma al momento de coordinar el pago.
            </li>
          )}
          <li>El precio final se confirma al contactarte. Si hubiera una diferencia con el precio publicado, podés cancelar la solicitud sin costo.</li>
          <li>Las promociones, descuentos y cupones tienen las condiciones y vigencia que se indican en cada caso y no son acumulables salvo aclaración.</li>
          {f.taxTransparency.enabled && <li>Conforme a la Ley 27.743 (Régimen de Transparencia Fiscal al Consumidor) se informa el precio sin impuestos nacionales.</li>}
        </ul>

        <h2>3. Pagos</h2>
        <p>
          Los medios de pago disponibles se informan en el checkout. El pedido se prepara una vez acreditado el pago. No solicitamos datos de tarjetas
          por teléfono, email ni WhatsApp.
        </p>

        <h2>4. Entrega</h2>
        <p>
          {f.shipping.enabled
            ? "Realizamos envíos a domicilio según las zonas y costos que se informan en el checkout, o podés coordinar el retiro."
            : "La entrega o el retiro se coordinan con vos una vez confirmado el pedido."}{" "}
          Los plazos de entrega son estimados y pueden variar por causas ajenas a nosotros (transporte, clima, feriados).
        </p>

        <h2>5. Garantía</h2>
        <p>
          Los productos nuevos cuentan con la garantía legal prevista en la Ley 24.240 de Defensa del Consumidor y, cuando corresponda, con la garantía
          del fabricante por el plazo informado en cada producto. La garantía no cubre daños por uso indebido, instalación incorrecta o desgaste normal
          de piezas consumibles (por ejemplo, cuchillas).
        </p>

        <h2>6. Derecho de revocación (arrepentimiento)</h2>
        <p>
          En las compras a distancia tenés derecho a revocar la aceptación dentro de los 10 (diez) días corridos desde la entrega del producto o la
          celebración del contrato, lo último que ocurra, sin costo ni responsabilidad (art. 34 de la Ley 24.240 y art. 1110 del Código Civil y
          Comercial).{" "}
          {f.regretButton.enabled ? (
            <>
              Podés hacerlo desde el <Link href="/arrepentimiento">botón de arrepentimiento</Link>.
            </>
          ) : (
            <>Para ejercerlo escribinos a {store.email}.</>
          )}
        </p>

        <h2>7. Datos personales</h2>
        <p>
          Tratamos tus datos de acuerdo con la Ley 25.326 de Protección de Datos Personales. Más información en nuestra{" "}
          <Link href="/legales/privacidad">política de privacidad</Link>.
        </p>

        <h2>8. Defensa del consumidor</h2>
        <p>
          Ante cualquier reclamo podés contactarnos a {store.email}
          {store.phone ? ` o al ${store.phone}` : ""}. También podés acudir a la autoridad de aplicación de la Ley 24.240
          {f.consumerDefense.enabled && f.consumerDefense.url ? (
            <>
              {" "}
              a través de{" "}
              <a href={f.consumerDefense.url} target="_blank" rel="noopener noreferrer">
                Defensa de las y los Consumidores
              </a>
            </>
          ) : null}
          .
        </p>

        <h2>9. Ley aplicable</h2>
        <p>Estos términos se rigen por las leyes de la República Argentina. Podemos actualizarlos; la versión vigente es la publicada en este sitio.</p>
        <p className="text-sm text-muted">Titular: {owner}{store.cuit ? ` · CUIT ${store.cuit}` : ""}</p>
      </div>
    </article>
  );
}
