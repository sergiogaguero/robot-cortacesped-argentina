"use client";

import { Button, Input } from "@/components/ui";
import { setFollowUp } from "@/lib/panel/follow-ups";
import { ActionForm, SubmitButton } from "./action-form";

const TZ = "America/Argentina/Buenos_Aires";
function ymdIn(days: number): string {
  const d = new Date(Date.now() + days * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Próximo contacto de un lead o pedido: fecha (con atajos), nota corta y botón para quitarlo. */
export function FollowUpForm({ entity, id, current, note }: { entity: "lead" | "order"; id: string; current: string | null; note: string | null }) {
  const set = (e: React.MouseEvent<HTMLButtonElement>, days: number) => {
    const input = e.currentTarget.form?.querySelector<HTMLInputElement>('input[name="date"]');
    if (input) input.value = ymdIn(days);
  };
  return (
    <ActionForm action={setFollowUp} className="space-y-3">
      <input type="hidden" name="entity" value={entity} />
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-1.5">
        {[
          [1, "Mañana"],
          [3, "En 3 días"],
          [7, "En 1 semana"],
          [14, "En 2 semanas"],
        ].map(([d, label]) => (
          <Button key={label} type="button" size="sm" variant="outline" onClick={(e) => set(e, d as number)}>
            {label}
          </Button>
        ))}
      </div>
      <Input type="date" name="date" defaultValue={current ?? ""} aria-label="Fecha del próximo contacto" />
      <Input name="note" defaultValue={note ?? ""} maxLength={300} placeholder="Qué hay que hacer (ej. llamar para cerrar el V1000)" aria-label="Nota" />
      <div className="flex flex-wrap gap-2">
        <SubmitButton size="sm" pendingText="Guardando…">
          Guardar
        </SubmitButton>
        {current && (
          <SubmitButton size="sm" variant="ghost" name="clear" value="1" pendingText="…">
            Quitar
          </SubmitButton>
        )}
      </div>
    </ActionForm>
  );
}
