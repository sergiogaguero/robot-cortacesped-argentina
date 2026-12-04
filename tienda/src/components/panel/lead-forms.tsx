"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { bulkLeads, deleteLead, updateLead } from "@/lib/panel/leads";
import { deleteCustomer } from "@/lib/panel/customers";
import type { ActionState } from "@/lib/panel/common";
import { ActionForm, SubmitButton, useActionForm } from "./action-form";

type LeadData = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  productInterest: string | null;
  campaign: string | null;
  message: string | null;
};

/** Edición de los datos de contacto del lead (se abre con "Editar"). */
export function LeadEditForm({ lead }: { lead: LeadData }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        Editar datos
      </Button>
    );
  }
  return (
    <ActionForm action={updateLead} className="space-y-3" onResult={(s) => s?.ok && setOpen(false)}>
      <input type="hidden" name="leadId" value={lead.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="lead-name">
          <Input id="lead-name" name="name" defaultValue={lead.name ?? ""} maxLength={120} />
        </Field>
        <Field label="Teléfono" htmlFor="lead-phone">
          <Input id="lead-phone" name="phone" defaultValue={lead.phone ?? ""} maxLength={40} />
        </Field>
        <Field label="Email" htmlFor="lead-email">
          <Input id="lead-email" name="email" type="email" defaultValue={lead.email ?? ""} maxLength={160} />
        </Field>
        <Field label="Producto de interés" htmlFor="lead-interest">
          <Input id="lead-interest" name="productInterest" defaultValue={lead.productInterest ?? ""} maxLength={160} />
        </Field>
        <Field label="Campaña" htmlFor="lead-campaign">
          <Input id="lead-campaign" name="campaign" defaultValue={lead.campaign ?? ""} maxLength={160} />
        </Field>
      </div>
      <Field label="Mensaje / consulta" htmlFor="lead-message">
        <Textarea id="lead-message" name="message" rows={3} defaultValue={lead.message ?? ""} maxLength={5000} />
      </Field>
      <div className="flex gap-2">
        <SubmitButton size="sm">Guardar</SubmitButton>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </ActionForm>
  );
}

function DangerForm({
  action,
  idName,
  idValue,
  label,
  warning,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  idName: string;
  idValue: string;
  label: string;
  warning: string;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <ActionForm action={action} className="space-y-3">
      <input type="hidden" name={idName} value={idValue} />
      <p className="text-sm text-muted">{warning}</p>
      <Checkbox name="confirm" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} label="Entiendo que no se puede deshacer" />
      <SubmitButton size="sm" variant="danger" disabled={!confirm} pendingText="Borrando…">
        {label}
      </SubmitButton>
    </ActionForm>
  );
}

export function DeleteLeadForm({ leadId }: { leadId: string }) {
  return (
    <DangerForm
      action={deleteLead}
      idName="leadId"
      idValue={leadId}
      label="Borrar lead"
      warning="Se borra el lead con su historial. Si ya es cliente, el cliente y sus pedidos quedan. Queda registrado en Auditoría."
    />
  );
}

export function DeleteCustomerForm({ customerId, orders }: { customerId: string; orders: number }) {
  if (orders > 0) {
    return <p className="text-sm text-muted">No se puede borrar porque tiene {orders === 1 ? "un pedido" : `${orders} pedidos`}: el historial de ventas se conserva.</p>;
  }
  return (
    <DangerForm
      action={deleteCustomer}
      idName="customerId"
      idValue={customerId}
      label="Borrar cliente"
      warning="Se borra el cliente con sus notas. Los leads vinculados quedan, pero sin cliente. Queda registrado en Auditoría."
    />
  );
}

/** Fila de tabla que abre la ficha al hacer clic (menos en casillas, links y botones). */
export function ClickableRow({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  const router = useRouter();
  return (
    <tr
      className={className}
      style={{ cursor: "pointer" }}
      onClick={(e) => {
        const t = e.target as HTMLElement;
        if (t.closest("a,button,input,label,select,textarea")) return;
        if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
        else router.push(href);
      }}
    >
      {children}
    </tr>
  );
}

/** Casilla para elegir todos los leads de la página. */
export function SelectAllCheckbox({ formId }: { formId: string }) {
  return (
    <input
      type="checkbox"
      aria-label="Elegir todos"
      className="h-4 w-4 accent-[var(--color-primary)]"
      onChange={(e) => {
        document.querySelectorAll<HTMLInputElement>(`#${formId} input[name="ids"]`).forEach((c) => {
          c.checked = e.target.checked;
        });
      }}
    />
  );
}

function BulkBar({ sellers, meId, isAdmin, statuses }: { sellers: { id: string; name: string }[]; meId: string; isAdmin: boolean; statuses: { value: string; label: string }[] }) {
  const [op, setOp] = useState("");
  const { pending } = useActionForm();
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2 px-4 py-2">
      <span className="text-sm text-muted">Con los elegidos:</span>
      <Select name="op" value={op} onChange={(e) => setOp(e.target.value)} className="w-60" aria-label="Acción">
        <option value="">Elegí qué hacer…</option>
        <optgroup label="Asignar a">
          {sellers.map((s) => (
            <option key={s.id} value={`assign:${s.id}`}>
              {s.name}
              {s.id === meId ? " (yo)" : ""}
            </option>
          ))}
          <option value="assign:">Sin asignar</option>
        </optgroup>
        <optgroup label="Cambiar estado a">
          {statuses.map((s) => (
            <option key={s.value} value={`status:${s.value}`}>
              {s.label}
            </option>
          ))}
        </optgroup>
        {isAdmin && (
          <optgroup label="Administrador">
            <option value="delete">Borrar</option>
          </optgroup>
        )}
      </Select>
      {op === "delete" && <Checkbox name="confirmDelete" label="Confirmo borrar (no se puede deshacer)" />}
      <Button type="submit" size="sm" variant={op === "delete" ? "danger" : "primary"} disabled={!op || pending}>
        {pending ? "Aplicando…" : "Aplicar"}
      </Button>
    </div>
  );
}

/** Envuelve la tabla de leads: casillas por fila + barra de acciones en lote. */
export function LeadsBulkForm({
  formId,
  sellers,
  meId,
  isAdmin,
  statuses,
  children,
}: {
  formId: string;
  sellers: { id: string; name: string }[];
  meId: string;
  isAdmin: boolean;
  statuses: { value: string; label: string }[];
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  const recount = () => setCount(ref.current?.querySelectorAll('input[name="ids"]:checked').length ?? 0);
  return (
    <ActionForm
      action={bulkLeads}
      onResult={(s) => {
        if (s?.ok) {
          ref.current?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((c) => (c.checked = false));
          setCount(0);
        }
      }}
    >
      <div id={formId} ref={ref} onChange={recount}>
        {count > 0 && <BulkBar sellers={sellers} meId={meId} isAdmin={isAdmin} statuses={statuses} />}
        {count > 0 && <p className="px-4 pt-2 text-xs text-muted">{count === 1 ? "1 lead elegido" : `${count} leads elegidos`}</p>}
        {children}
      </div>
    </ActionForm>
  );
}
