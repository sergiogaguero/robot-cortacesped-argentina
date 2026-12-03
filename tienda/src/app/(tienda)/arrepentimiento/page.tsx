import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { Card } from "@/components/ui";
import { RegretForm } from "@/components/store/regret-form";

export const metadata: Metadata = {
  title: "Botón de arrepentimiento",
  description: "Revocá tu compra dentro de los 10 días corridos (Res. 424/2020).",
};

export default async function RegretPage({ searchParams }: { searchParams: Promise<{ pedido?: string }> }) {
  const [settings, { pedido }] = await Promise.all([getSettings(), searchParams]);
  if (!settings.features.regretButton.enabled) notFound();
  const store = settings.store;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-bold text-fg">Botón de arrepentimiento</h1>
      <p className="mt-2 text-muted">
        Si compraste a distancia, tenés derecho a revocar la aceptación de la compra dentro de los <strong className="text-fg">10 (diez) días corridos</strong> contados
        desde la entrega del producto o la celebración del contrato, lo último que ocurra, sin costo ni responsabilidad alguna.
      </p>

      <Card className="mt-6 p-5 sm:p-6">
        <RegretForm defaultCode={pedido?.slice(0, 20)} />
      </Card>

      <section className="prose-theme mt-8 text-sm">
        <h2>¿Cómo funciona?</h2>
        <ul>
          <li>Completá el número de pedido y el email con el que hiciste la compra.</li>
          <li>Al enviar el formulario te mostramos un <strong>código de trámite</strong> (y te lo enviamos por email) dentro de las 24 horas, como indica la normativa.</li>
          <li>El producto debe devolverse en las mismas condiciones en que fue recibido. Los gastos de devolución están a nuestro cargo.</li>
          <li>Te reintegramos el importe abonado por el mismo medio de pago utilizado.</li>
        </ul>
        <p>
          Este derecho está previsto en el artículo 34 de la Ley 24.240 de Defensa del Consumidor, el artículo 1110 del Código Civil y Comercial de la Nación y la
          Resolución 424/2020 de la Secretaría de Comercio Interior.
        </p>
        <p>
          ¿Dudas? Escribinos a <a href={`mailto:${store.email}`}>{store.email}</a>
          {store.phone ? <> o llamanos al {store.phone}</> : null}.
        </p>
      </section>
    </div>
  );
}
