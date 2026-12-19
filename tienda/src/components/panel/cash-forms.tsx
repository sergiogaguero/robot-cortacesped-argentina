"use client";

import { useState } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/panel/action-form";
import { deleteCashEntry, dismissSale, restoreSale, saveCashEntry, settleSale } from "@/lib/cash/actions";
import { CASH_CATEGORIES, CASH_TYPE_LABEL, CASH_TYPES } from "@/lib/cash/core";

type Partner = { id: string; name: string };
export type EntryValues = {
  id?: string;
  date: string;
  type: string;
  concept: string;
  category: string;
  amount: string;
  currency: string;
  rate: string;
  partnerId: string;
  note: string;
  fromSale?: boolean;
};

/** Alta / edición de un movimiento. La cotización se propone desde la tienda y se puede corregir. */
export function EntryForm({ partners, values, defaultRate, onDone }: { partners: Partner[]; values: EntryValues; defaultRate: number; onDone?: () => void }) {
  const [type, setType] = useState(values.type);
  const [currency, setCurrency] = useState(values.currency);
  const needsPartner = type === "APORTE" || type === "RETIRO";
  return (
    <ActionForm action={saveCashEntry} resetOnSuccess={!values.id} onResult={(s) => s?.ok && onDone?.()} className="grid gap-3 sm:grid-cols-2">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <Field label="Tipo" htmlFor="cash-tipo">
        <Select id="cash-tipo" name="tipo" value={type} onChange={(e) => setType(e.target.value)} disabled={values.fromSale}>
          {CASH_TYPES.map((t) => (
            <option key={t} value={t}>
              {CASH_TYPE_LABEL[t]}
            </option>
          ))}
        </Select>
        {values.fromSale && <input type="hidden" name="tipo" value="INGRESO" />}
      </Field>
      <Field label="Fecha" htmlFor="cash-fecha">
        <Input id="cash-fecha" name="fecha" type="date" required defaultValue={values.date} />
      </Field>
      <Field label="Concepto" htmlFor="cash-concepto" className="sm:col-span-2">
        <Input id="cash-concepto" name="concepto" required maxLength={200} defaultValue={values.concept} placeholder="Ej.: Anuncio de Instagram de diciembre" />
      </Field>
      {type === "GASTO" && (
        <Field label="Categoría" htmlFor="cash-cat">
          <Select id="cash-cat" name="categoria" defaultValue={values.category || CASH_CATEGORIES[0]}>
            {CASH_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
      )}
      <Field label={type === "GASTO" ? "¿Quién lo pagó?" : type === "INGRESO" ? "¿Quién lo cobró?" : "Socio"} htmlFor="cash-quien">
        <Select id="cash-quien" name="quien" defaultValue={values.partnerId || (needsPartner ? partners[0]?.id : "CAJA")}>
          {!needsPartner && <option value="CAJA">Caja del negocio</option>}
          {partners.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Monto" htmlFor="cash-monto">
        <Input id="cash-monto" name="monto" inputMode="decimal" required defaultValue={values.amount} placeholder="0" />
      </Field>
      <Field label="Moneda" htmlFor="cash-moneda">
        <Select id="cash-moneda" name="moneda" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="ARS">Pesos (ARS)</option>
          <option value="USD">Dólares (USD)</option>
        </Select>
      </Field>
      {currency === "ARS" && (
        <Field label="Cotización (ARS por USD)" htmlFor="cash-cot" hint="Se guarda con el movimiento para pasarlo a dólares.">
          <Input id="cash-cot" name="cotizacion" inputMode="decimal" required defaultValue={values.rate || String(defaultRate || "")} />
        </Field>
      )}
      <Field label="Nota (opcional)" htmlFor="cash-nota" className="sm:col-span-2">
        <Textarea id="cash-nota" name="nota" rows={2} maxLength={500} defaultValue={values.note} />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton>{values.id ? "Guardar cambios" : "Cargar movimiento"}</SubmitButton>
        {onDone && (
          <Button type="button" variant="secondary" onClick={onDone}>
            Cancelar
          </Button>
        )}
      </div>
    </ActionForm>
  );
}

/** Fila editable de la lista de movimientos: muestra un botón que abre el formulario. */
export function EntryActions({ partners, values, defaultRate }: { partners: Partner[]; values: EntryValues; defaultRate: number }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <div className="flex gap-1">
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)}>
          Editar
        </Button>
        <ActionForm action={deleteCashEntry} hideMessage>
          <input type="hidden" name="id" value={values.id} />
          <SubmitButton
            size="sm"
            variant="ghost"
            pendingText="Borrando…"
            onClick={(e) => {
              if (!confirm(values.fromSale ? "¿Borrar este ingreso? La venta vuelve a Ventas a asentar." : "¿Borrar este movimiento?")) e.preventDefault();
            }}
          >
            Borrar
          </SubmitButton>
        </ActionForm>
      </div>
    );
  return (
    <div className="mt-3 w-full rounded-lg border border-border p-3">
      <EntryForm partners={partners} values={values} defaultRate={defaultRate} onDone={() => setOpen(false)} />
    </div>
  );
}

/** Asentar una venta cerrada: cuánto entra realmente (todo, un % o un monto) y quién lo cobró. */
export function SettleForm({ orderId, total, currency, partners, today }: { orderId: string; total: number; currency: string; partners: Partner[]; today: string }) {
  const [mode, setMode] = useState("FULL");
  return (
    <div className="flex flex-wrap items-end gap-2">
      <ActionForm action={settleSale} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="orderId" value={orderId} />
        <Field label="Qué entra" htmlFor={`m-${orderId}`}>
          <Select id={`m-${orderId}`} name="modo" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="FULL">Venta completa ({currency} {total.toLocaleString("es-AR")})</option>
            <option value="PCT">Comisión en %</option>
            <option value="FIXED">Comisión: monto fijo ({currency})</option>
          </Select>
        </Field>
        {mode !== "FULL" && (
          <Field label={mode === "PCT" ? "%" : "Monto"} htmlFor={`v-${orderId}`}>
            <Input id={`v-${orderId}`} name="valor" inputMode="decimal" required className="w-28" />
          </Field>
        )}
        <Field label="¿Quién cobró?" htmlFor={`q-${orderId}`}>
          <Select id={`q-${orderId}`} name="quien" defaultValue="CAJA">
            <option value="CAJA">Caja del negocio</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Fecha" htmlFor={`f-${orderId}`}>
          <Input id={`f-${orderId}`} name="fecha" type="date" required defaultValue={today} />
        </Field>
        <SubmitButton size="sm" pendingText="Asentando…">
          Asentar
        </SubmitButton>
      </ActionForm>
      <ActionForm action={dismissSale}>
        <input type="hidden" name="orderId" value={orderId} />
        <SubmitButton size="sm" variant="ghost" pendingText="…">
          No corresponde
        </SubmitButton>
      </ActionForm>
    </div>
  );
}

export function RestoreSaleButton({ orderId }: { orderId: string }) {
  return (
    <ActionForm action={restoreSale} hideMessage>
      <input type="hidden" name="orderId" value={orderId} />
      <SubmitButton size="sm" variant="ghost" pendingText="…">
        Volver a la lista
      </SubmitButton>
    </ActionForm>
  );
}
