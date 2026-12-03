"use client";

import { useActionState } from "react";
import { regretAction } from "@/lib/store/regret-actions";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";

/** Formulario del botón de arrepentimiento. */
export function RegretForm({ defaultCode }: { defaultCode?: string }) {
  const [state, action, pending] = useActionState(regretAction, undefined);
  const e = state?.fieldErrors ?? {};

  if (state?.ok && state.code) {
    return (
      <Alert tone="success" className="space-y-2 text-base">
        <strong className="block">Recibimos tu solicitud de arrepentimiento</strong>
        <span className="block">
          Tu código de trámite es <strong className="font-mono text-lg">{state.code}</strong>. Guardalo: también te lo enviamos por email.
        </span>
        <span className="block text-sm">Nos vamos a comunicar con vos para coordinar la devolución del producto y el reintegro del dinero, sin costo para vos.</span>
      </Alert>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error && <Alert tone="danger" role="alert">{state.error}</Alert>}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="r-website">No completar</label>
        <input id="r-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Número de pedido" htmlFor="r-code" error={e.code} hint="Ej.: RC-00012">
          <Input id="r-code" name="code" defaultValue={defaultCode} required autoComplete="off" aria-invalid={!!e.code} />
        </Field>
        <Field label="Email usado en la compra" htmlFor="r-email" error={e.email}>
          <Input id="r-email" name="email" type="email" autoComplete="email" required aria-invalid={!!e.email} />
        </Field>
      </div>
      <Field label="Motivo (opcional)" htmlFor="r-reason">
        <Textarea id="r-reason" name="reason" rows={3} maxLength={1000} />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Enviando…" : "Quiero arrepentirme de la compra"}
      </Button>
    </form>
  );
}
