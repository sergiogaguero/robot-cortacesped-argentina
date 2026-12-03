"use client";

import { useState } from "react";
import { Alert, Field, Input, Select, Textarea } from "@/components/ui";
import type { ActionState } from "@/lib/panel/common";
import { ActionForm, SubmitButton } from "./action-form";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Nota interna o registro de contacto (llamada / email / WhatsApp). */
export function ActivityForm({ action, idName, idValue }: { action: Action; idName: string; idValue: string }) {
  const [type, setType] = useState("NOTE");
  return (
    <ActionForm action={action} resetOnSuccess className="space-y-3">
      <input type="hidden" name={idName} value={idValue} />
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo">
        {[
          ["NOTE", "Nota"],
          ["CALL", "Llamada"],
          ["WHATSAPP", "WhatsApp"],
          ["EMAIL", "Email"],
        ].map(([v, label]) => (
          <label
            key={v}
            className={
              type === v
                ? "cursor-pointer rounded-full border border-primary bg-primary-soft px-3 py-1 text-xs font-semibold text-primary"
                : "cursor-pointer rounded-full border border-line px-3 py-1 text-xs font-medium text-muted hover:bg-surface-2"
            }
          >
            <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
      <Textarea
        name="message"
        required
        maxLength={5000}
        rows={3}
        placeholder={type === "NOTE" ? "Nota interna (no la ve el cliente)…" : "¿Qué hablaron? Resultado del contacto, próximos pasos…"}
      />
      <div className="flex justify-end">
        <SubmitButton size="sm">{type === "NOTE" ? "Agregar nota" : "Registrar contacto"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Cambio de estado (pedido o lead), con nota opcional. */
export function StatusForm({
  action,
  idName,
  idValue,
  current,
  options,
  withNote = false,
}: {
  action: Action;
  idName: string;
  idValue: string;
  current: string;
  options: { value: string; label: string }[];
  withNote?: boolean;
}) {
  const [value, setValue] = useState(current);
  return (
    <ActionForm action={action} className="space-y-3">
      <input type="hidden" name={idName} value={idValue} />
      <div className="flex gap-2">
        <Select name="status" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Estado">
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
              {o.value === current ? " (actual)" : ""}
            </option>
          ))}
        </Select>
        <SubmitButton size="md" disabled={value === current} pendingText="…">
          Cambiar
        </SubmitButton>
      </div>
      {withNote && value !== current && <Input name="note" maxLength={2000} placeholder="Comentario (opcional)" />}
      {value === "CANCELLED" && value !== current && <Alert tone="warning">El pedido quedará cancelado.</Alert>}
    </ActionForm>
  );
}

/** Asignación a un vendedor. */
export function AssignForm({
  action,
  idName,
  idValue,
  current,
  sellers,
  meId,
}: {
  action: Action;
  idName: string;
  idValue: string;
  current: string | null;
  sellers: { id: string; name: string }[];
  meId: string;
}) {
  const [value, setValue] = useState(current ?? "");
  return (
    <ActionForm action={action}>
      <input type="hidden" name={idName} value={idValue} />
      <div className="flex gap-2">
        <Select name="assignedToId" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Vendedor asignado">
          <option value="">Sin asignar</option>
          {sellers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.id === meId ? " (yo)" : ""}
            </option>
          ))}
        </Select>
        <SubmitButton variant="secondary" disabled={value === (current ?? "")} pendingText="…">
          Asignar
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Email al comprador desde el panel. */
export function EmailForm({
  action,
  idName,
  idValue,
  to,
  defaultSubject,
  defaultBody,
  enabled,
}: {
  action: Action;
  idName: string;
  idValue: string;
  to: string;
  defaultSubject: string;
  defaultBody: string;
  enabled: boolean;
}) {
  return (
    <ActionForm action={action} className="space-y-3">
      <input type="hidden" name={idName} value={idValue} />
      {!enabled && (
        <Alert tone="warning">
          El envío de emails no está configurado. Pedile a un administrador que cargue RESEND_API_KEY o SMTP_URL. Mientras tanto usá el botón “Email” para
          escribir desde tu correo.
        </Alert>
      )}
      <p className="text-xs text-muted">
        Para: <span className="font-medium text-fg">{to}</span> · Las respuestas llegan a tu email.
      </p>
      <Field label="Asunto">
        <Input name="subject" required maxLength={200} defaultValue={defaultSubject} disabled={!enabled} />
      </Field>
      <Field label="Mensaje">
        <Textarea name="body" required maxLength={10000} rows={6} defaultValue={defaultBody} disabled={!enabled} />
      </Field>
      <div className="flex justify-end">
        <SubmitButton size="sm" disabled={!enabled} pendingText="Enviando…">
          Enviar email
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
