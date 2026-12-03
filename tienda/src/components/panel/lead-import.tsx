"use client";

import { useState } from "react";
import { Alert, Input, Table, Td, Th } from "@/components/ui";
import { csvRowToLead, parseDelimited } from "@/lib/meta-leads-parse";
import { decodeCsvBytes, type ActionState } from "@/lib/panel/common";
import { ActionForm, SubmitButton, useActionForm } from "./action-form";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;
type Preview = {
  file: string;
  total: number;
  withContact: number;
  withId: number;
  columns: string[];
  sample: { name: string | null; email: string | null; phone: string | null; campaign: string | null; date: string | null }[];
};

/** Resultado de una importación / sincronización (creados, duplicados, errores). */
function ImportResult() {
  const { state } = useActionForm();
  const d = state?.data as { total?: number; created?: number; duplicates?: number; errors?: string[] } | undefined;
  if (!state?.ok || !d) return null;
  return (
    <div className="mt-4 space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Filas leídas", d.total ?? 0, "text-fg"],
          ["Nuevos", d.created ?? 0, "text-success"],
          ["Duplicados", d.duplicates ?? 0, "text-muted"],
          ["Con error", d.errors?.length ?? 0, d.errors?.length ? "text-danger" : "text-muted"],
        ].map(([label, n, cls]) => (
          <div key={label as string} className="rounded-[var(--radius-sm)] border border-line bg-surface-2 p-3">
            <p className="text-xs text-muted">{label}</p>
            <p className={`text-xl font-bold tabular-nums ${cls}`}>{n}</p>
          </div>
        ))}
      </div>
      {!!d.errors?.length && (
        <details className="text-sm">
          <summary className="cursor-pointer text-danger">Ver errores</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted">
            {d.errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function LeadImportForm({ action }: { action: Action }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [readError, setReadError] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    setPreview(null);
    setReadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = parseDelimited(decodeCsvBytes(new Uint8Array(await file.arrayBuffer())));
      if (!rows.length) {
        setReadError("El archivo no tiene filas de datos.");
        return;
      }
      const leads = rows.map(csvRowToLead);
      setPreview({
        file: file.name,
        total: rows.length,
        withContact: leads.filter((l) => l.name || l.email || l.phone).length,
        withId: leads.filter((l) => l.externalId).length,
        columns: Object.keys(rows[0]),
        sample: leads.slice(0, 5).map((l) => ({
          name: l.name,
          email: l.email,
          phone: l.phone,
          campaign: l.campaign ?? l.formName,
          date: l.createdAt ? l.createdAt.toLocaleDateString("es-AR") : null,
        })),
      });
    } catch {
      setReadError("No se pudo leer el archivo. Asegurate de que sea un CSV o TSV.");
    }
  }

  return (
    <ActionForm action={action} resetOnSuccess onResult={(s) => s?.ok && setPreview(null)} className="space-y-4">
      <Input type="file" name="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" required onChange={onFile} className="h-auto py-2" />
      {readError && <Alert tone="danger">{readError}</Alert>}
      {preview && (
        <div className="space-y-3">
          <Alert tone={preview.withContact ? "info" : "warning"}>
            <strong>{preview.file}</strong>: {preview.total} filas · {preview.withContact} con datos de contacto · {preview.withId} con ID de Meta (los que
            ya estén cargados se saltean).
          </Alert>
          <Table>
            <thead>
              <tr>
                <Th>Nombre</Th>
                <Th>Email</Th>
                <Th>Teléfono</Th>
                <Th>Campaña / formulario</Th>
                <Th>Fecha</Th>
              </tr>
            </thead>
            <tbody>
              {preview.sample.map((r, i) => (
                <tr key={i}>
                  <Td>{r.name ?? "—"}</Td>
                  <Td className="text-xs">{r.email ?? "—"}</Td>
                  <Td className="text-xs">{r.phone ?? "—"}</Td>
                  <Td className="text-xs">{r.campaign ?? "—"}</Td>
                  <Td className="text-xs">{r.date ?? "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="text-xs text-muted">
            Vista previa de las primeras {preview.sample.length} filas. Columnas detectadas: {preview.columns.slice(0, 12).join(", ")}
            {preview.columns.length > 12 ? "…" : ""}
          </p>
        </div>
      )}
      <div className="flex justify-end">
        <SubmitButton disabled={!preview || !preview.withContact} pendingText="Importando…">
          {preview ? `Importar ${preview.total} filas` : "Importar"}
        </SubmitButton>
      </div>
      <ImportResult />
    </ActionForm>
  );
}

export function MetaSyncForm({ action }: { action: Action }) {
  return (
    <ActionForm action={action}>
      <SubmitButton variant="secondary" pendingText="Sincronizando… (puede tardar)">
        Sincronizar leads de Meta ahora
      </SubmitButton>
      <ImportResult />
    </ActionForm>
  );
}
