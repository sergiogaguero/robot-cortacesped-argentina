"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { Alert, Button, cn } from "@/components/ui";
import type { ActionState } from "@/lib/admin/form";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";

/**
 * Formulario conectado a una server action con mensajes de éxito / error.
 * Se envía con onSubmit + startTransition para que React no limpie los campos si hay un error.
 */
export function ActionForm({
  action,
  children,
  submitLabel = "Guardar cambios",
  pendingLabel = "Guardando…",
  submitVariant = "primary",
  submitSize = "md",
  confirm,
  resetOnSuccess,
  inline,
  className,
  footer,
}: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  children?: React.ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  submitVariant?: Variant;
  submitSize?: "sm" | "md";
  /** Pregunta de confirmación antes de enviar (ej. al borrar) */
  confirm?: string;
  resetOnSuccess?: boolean;
  /** Versión compacta en línea (botones de tabla) */
  inline?: boolean;
  className?: string;
  /** Contenido extra junto al botón (ej. "Cancelar") */
  footer?: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [, startTransition] = useTransition();
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state?.at, state?.ok, resetOnSuccess]);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }

  const message = state?.error ? (
    <Alert tone="danger" className={inline ? "mt-2 px-2 py-1 text-xs" : undefined}>
      {state.error}
    </Alert>
  ) : state?.ok && state.message ? (
    <Alert tone="success" className={inline ? "mt-2 px-2 py-1 text-xs" : "whitespace-pre-line [overflow-wrap:anywhere]"}>
      {state.message}
    </Alert>
  ) : null;

  if (inline) {
    return (
      <form ref={ref} onSubmit={onSubmit} className={cn("inline-block", className)}>
        {children}
        <Button type="submit" variant={submitVariant} size={submitSize === "md" ? "sm" : submitSize} disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
        {message}
      </form>
    );
  }

  return (
    <form ref={ref} onSubmit={onSubmit} className={cn("space-y-5", className)}>
      {children}
      <div aria-live="polite">{message}</div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={submitVariant} size={submitSize} disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
        {footer}
      </div>
    </form>
  );
}
