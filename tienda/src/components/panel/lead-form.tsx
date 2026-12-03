"use client";

import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import type { ActionState } from "@/lib/panel/common";
import { ActionForm, SubmitButton, useFieldError } from "./action-form";

function F({ name, label, children, className }: { name: string; label: string; children: React.ReactNode; className?: string }) {
  return (
    <Field label={label} htmlFor={`l-${name}`} error={useFieldError(name)} className={className}>
      {children}
    </Field>
  );
}

/** Alta manual de un lead. */
export function LeadForm({ action }: { action: (prev: ActionState, fd: FormData) => Promise<ActionState> }) {
  return (
    <ActionForm action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <F name="source" label="Origen">
          <Select id="l-source" name="source" defaultValue="WHATSAPP">
            <option value="WHATSAPP">WhatsApp</option>
            <option value="INSTAGRAM">Instagram</option>
            <option value="MANUAL">Otro (teléfono, en persona…)</option>
          </Select>
        </F>
        <F name="name" label="Nombre">
          <Input id="l-name" name="name" maxLength={120} />
        </F>
        <F name="phone" label="Teléfono / WhatsApp">
          <Input id="l-phone" name="phone" type="tel" maxLength={40} placeholder="+54 9 11 1234-5678" />
        </F>
        <F name="email" label="Email">
          <Input id="l-email" name="email" type="email" maxLength={160} />
        </F>
        <F name="productInterest" label="Producto de interés">
          <Input id="l-productInterest" name="productInterest" maxLength={160} placeholder="Ej.: Mammotion Yuka 1500" />
        </F>
        <F name="campaign" label="Campaña / referencia">
          <Input id="l-campaign" name="campaign" maxLength={160} placeholder="Opcional" />
        </F>
        <F name="message" label="Consulta" className="sm:col-span-2">
          <Textarea id="l-message" name="message" maxLength={5000} rows={4} placeholder="¿Qué preguntó? Tamaño del jardín, pendiente, zona…" />
        </F>
      </div>
      <Checkbox name="assignToMe" defaultChecked label="Asignármelo" />
      <div className="flex justify-end">
        <SubmitButton>Crear lead</SubmitButton>
      </div>
    </ActionForm>
  );
}
