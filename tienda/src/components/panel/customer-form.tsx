"use client";

import { Field, Input, Select, Textarea } from "@/components/ui";
import type { ActionState } from "@/lib/panel/common";
import { PROVINCES } from "@/lib/pricing";
import { ActionForm, SubmitButton, useFieldError } from "./action-form";

export type CustomerFormValues = {
  id?: string;
  name: string;
  email: string | null;
  phone: string | null;
  docType: string | null;
  docNumber: string | null;
  taxCondition: string | null;
  province: string | null;
  city: string | null;
  address: string | null;
  zip: string | null;
  tags: string[];
  notes: string | null;
};

const TAX_CONDITIONS = ["Consumidor final", "Responsable inscripto", "Monotributista", "Exento"];

function F({ name, label, children, className, hint }: { name: string; label: string; children: React.ReactNode; className?: string; hint?: string }) {
  const error = useFieldError(name);
  return (
    <Field label={label} htmlFor={`c-${name}`} error={error} hint={hint} className={className}>
      {children}
    </Field>
  );
}

/** Alta / edición de cliente del CRM. */
export function CustomerForm({
  action,
  values,
  submitLabel = "Guardar",
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  values?: CustomerFormValues;
  submitLabel?: string;
}) {
  const v = values;
  return (
    <ActionForm action={action} className="space-y-4">
      {v?.id && <input type="hidden" name="customerId" value={v.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <F name="name" label="Nombre y apellido / razón social" className="sm:col-span-2">
          <Input id="c-name" name="name" required maxLength={120} defaultValue={v?.name ?? ""} />
        </F>
        <F name="email" label="Email">
          <Input id="c-email" name="email" type="email" maxLength={160} defaultValue={v?.email ?? ""} />
        </F>
        <F name="phone" label="Teléfono / WhatsApp">
          <Input id="c-phone" name="phone" type="tel" maxLength={40} defaultValue={v?.phone ?? ""} placeholder="+54 9 11 1234-5678" />
        </F>
        <div className="grid grid-cols-[110px_1fr] gap-2">
          <F name="docType" label="Documento">
            <Select id="c-docType" name="docType" defaultValue={v?.docType ?? ""}>
              <option value="">—</option>
              <option value="DNI">DNI</option>
              <option value="CUIT">CUIT</option>
              <option value="CUIL">CUIL</option>
            </Select>
          </F>
          <F name="docNumber" label="Número">
            <Input id="c-docNumber" name="docNumber" maxLength={30} defaultValue={v?.docNumber ?? ""} />
          </F>
        </div>
        <F name="taxCondition" label="Condición frente al IVA">
          <Select id="c-taxCondition" name="taxCondition" defaultValue={v?.taxCondition ?? ""}>
            <option value="">—</option>
            {[...new Set([...TAX_CONDITIONS, ...(v?.taxCondition ? [v.taxCondition] : [])])].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </F>
        <F name="province" label="Provincia">
          <Select id="c-province" name="province" defaultValue={v?.province ?? ""}>
            <option value="">—</option>
            {[...new Set([...PROVINCES, ...(v?.province ? [v.province] : [])])].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
        </F>
        <F name="city" label="Localidad">
          <Input id="c-city" name="city" maxLength={120} defaultValue={v?.city ?? ""} />
        </F>
        <F name="address" label="Dirección">
          <Input id="c-address" name="address" maxLength={200} defaultValue={v?.address ?? ""} />
        </F>
        <F name="zip" label="Código postal">
          <Input id="c-zip" name="zip" maxLength={20} defaultValue={v?.zip ?? ""} />
        </F>
        <F name="tags" label="Etiquetas" hint="Separadas por coma. Ej.: mayorista, zona norte, recompra" className="sm:col-span-2">
          <Input id="c-tags" name="tags" maxLength={500} defaultValue={v?.tags.join(", ") ?? ""} />
        </F>
        <F name="notes" label="Notas internas" className="sm:col-span-2">
          <Textarea id="c-notes" name="notes" maxLength={5000} rows={4} defaultValue={v?.notes ?? ""} />
        </F>
      </div>
      <div className="flex justify-end">
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </ActionForm>
  );
}
