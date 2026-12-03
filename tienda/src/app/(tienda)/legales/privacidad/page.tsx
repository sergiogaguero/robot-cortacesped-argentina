import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Política de privacidad", alternates: { canonical: "/legales/privacidad" } };

export default async function PrivacyPage() {
  const s = await getSettings();
  const { store, integrations: i } = s;
  const owner = store.legalName || store.name;
  const analytics = [i.metaPixel.enabled && "Píxel de Meta", i.ga4.enabled && "Google Analytics"].filter(Boolean).join(" y ");

  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-bold text-fg">Política de privacidad</h1>
      <div className="prose-theme mt-4">
        <p>
          En <strong>{store.name}</strong> cuidamos tus datos personales. Esta política explica qué datos recolectamos, para qué los usamos y cuáles son
          tus derechos, de acuerdo con la Ley 25.326 de Protección de Datos Personales y su normativa complementaria.
        </p>

        <h2>Responsable</h2>
        <p>
          {owner}
          {store.cuit ? `, CUIT ${store.cuit}` : ""}
          {store.address ? `, ${store.address}` : ""}. Contacto: {store.email}.
        </p>

        <h2>Qué datos recolectamos</h2>
        <ul>
          <li>Los que nos das al hacer un pedido o una consulta: nombre, email, teléfono, dirección de entrega y, si corresponde, datos de facturación.</li>
          <li>Datos de navegación anónimos (páginas visitadas, origen de la visita) para mejorar la tienda.</li>
          {analytics && <li>Usamos herramientas de terceros ({analytics}) que pueden instalar cookies para medir campañas y visitas.</li>}
        </ul>

        <h2>Para qué los usamos</h2>
        <ul>
          <li>Gestionar tu pedido: contactarte, confirmar precio y stock, coordinar el pago, la entrega y la facturación.</li>
          <li>Responder tus consultas y brindarte atención posventa y de garantía.</li>
          <li>Cumplir obligaciones legales y fiscales.</li>
        </ul>
        <p>No vendemos ni cedemos tus datos a terceros, salvo a proveedores necesarios para operar (logística, medios de pago, envío de emails) o cuando lo exija la ley.</p>

        <h2>Tus derechos</h2>
        <p>
          Podés acceder, rectificar, actualizar o pedir la supresión de tus datos escribiendo a {store.email}. El acceso es gratuito en intervalos no
          inferiores a seis meses, salvo interés legítimo (art. 14, inc. 3 de la Ley 25.326).
        </p>
        <p className="text-sm">
          La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las
          denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de
          protección de datos personales.
        </p>

        <h2>Seguridad y conservación</h2>
        <p>Aplicamos medidas técnicas razonables para proteger tus datos y los conservamos solo mientras sean necesarios para las finalidades indicadas o lo exija la ley.</p>
      </div>
    </article>
  );
}
