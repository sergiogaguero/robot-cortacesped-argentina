"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef } from "react";
import { Alert, Button, cn } from "@/components/ui";
import type { ActionState } from "@/lib/panel/common";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

const Ctx = createContext<{ pending: boolean; state: ActionState }>({ pending: false, state: undefined });

/** Estado de la acción del formulario más cercano (pendiente, resultado, errores por campo). */
export const useActionForm = () => useContext(Ctx);

export function useFieldError(name: string): string | undefined {
  return useContext(Ctx).state?.fieldErrors?.[name];
}

/**
 * Formulario conectado a una server action. No resetea los campos si hay error (a diferencia
 * de <form action>), así no se pierde lo que se escribió. Muestra el resultado abajo.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  hideMessage = false,
  encType,
  onResult,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  hideMessage?: boolean;
  encType?: string;
  onResult?: (state: ActionState) => void;
}) {
  const [state, dispatch, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    if (!state) return;
    if (state.ok && resetOnSuccess) ref.current?.reset();
    onResultRef.current?.(state);
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      className={className}
      encType={encType}
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter;
        const fd = new FormData(e.currentTarget, submitter instanceof HTMLElement ? submitter : null);
        startTransition(() => dispatch(fd));
      }}
    >
      <Ctx.Provider value={{ pending, state }}>
        {children}
        {!hideMessage && <ActionMessage />}
      </Ctx.Provider>
    </form>
  );
}

/** Mensaje de éxito / error de la acción (se puede ubicar a mano con hideMessage). */
export function ActionMessage({ className }: { className?: string }) {
  const { state } = useActionForm();
  if (!state || (!state.error && !state.message)) return null;
  return (
    <Alert tone={state.error ? "danger" : "success"} className={cn("mt-3", className)}>
      {state.error ?? state.message}
    </Alert>
  );
}

export function SubmitButton({
  children,
  pendingText = "Guardando…",
  ...props
}: React.ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useActionForm();
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled} aria-busy={pending}>
      {pending ? pendingText : children}
    </Button>
  );
}

/** Botón de envío que pide confirmación antes (para acciones destructivas). */
export function ConfirmButton({ message, ...props }: React.ComponentProps<typeof Button> & { message: string }) {
  return (
    <Button
      type="submit"
      {...props}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    />
  );
}
