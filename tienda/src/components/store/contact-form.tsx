"use client";

import { useActionState } from "react";
import { contactAction } from "@/lib/store/contact-actions";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";

/** Formulario de contacto (crea un lead en el CRM). */
export function ContactForm({ products, defaultProduct }: { products: string[]; defaultProduct?: string }) {
  const [state, action, pending] = useActionState(contactAction, undefined);
  const e = state?.fieldErrors ?? {};

  if (state?.ok) {
    return (
      <Alert tone="success" className="text-base">
        <strong className="block">¡Gracias por escribirnos!</strong>
        Recibimos tu mensaje y te respondemos a la brevedad.
      </Alert>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error && <Alert tone="danger" role="alert">{state.error}</Alert>}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="c-website">No completar</label>
        <input id="c-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <Field label="Nombre" htmlFor="c-name" error={e.name}>
        <Input id="c-name" name="name" autoComplete="name" required aria-invalid={!!e.name} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" htmlFor="c-email" error={e.email}>
          <Input id="c-email" name="email" type="email" autoComplete="email" aria-invalid={!!e.email} />
        </Field>
        <Field label="Teléfono / WhatsApp" htmlFor="c-phone" error={e.phone}>
          <Input id="c-phone" name="phone" type="tel" autoComplete="tel" aria-invalid={!!e.phone} />
        </Field>
      </div>
      {products.length > 0 && (
        <Field label="¿Qué producto te interesa? (opcional)" htmlFor="c-product">
          <Select id="c-product" name="productInterest" defaultValue={defaultProduct && products.includes(defaultProduct) ? defaultProduct : ""}>
            <option value="">Todavía no sé / otro</option>
            {products.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Mensaje" htmlFor="c-message" error={e.message} hint="Contanos cuántos m² tiene tu jardín, si tiene pendientes, etc.">
        <Textarea id="c-message" name="message" rows={5} required maxLength={2000} aria-invalid={!!e.message} />
      </Field>
      <p className="text-xs text-muted">
        Usamos tus datos solo para responderte. Ver{" "}
        <a href="/legales/privacidad" className="underline">política de privacidad</a>.
      </p>
      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Enviando…" : "Enviar mensaje"}
      </Button>
    </form>
  );
}
