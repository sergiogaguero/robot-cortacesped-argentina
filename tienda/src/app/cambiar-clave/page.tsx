import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/panel/action-form";
import { Card, Field, Input } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { forcedPasswordChange } from "@/lib/force-password";

export const metadata = { title: "Elegí tu contraseña", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ForcedPasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/ingresar?next=/cambiar-clave");
  if (!user.mustChangePassword) redirect(user.role === "CUSTOMER" ? "/" : "/panel");
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4">
      <Card className="w-full max-w-sm p-8">
        <h1 className="mb-1 text-xl font-bold text-fg">Hola, {user.name.split(" ")[0]}</h1>
        <p className="mb-6 text-sm text-muted">Antes de seguir, elegí tu propia contraseña. La que te pasaron deja de funcionar.</p>
        <ActionForm action={forcedPasswordChange} className="space-y-4">
          <Field label="Contraseña que te pasaron" htmlFor="current">
            <Input id="current" name="current" type="password" autoComplete="current-password" required />
          </Field>
          <Field label="Nueva contraseña" htmlFor="next" hint="Mínimo 8 caracteres">
            <Input id="next" name="next" type="password" autoComplete="new-password" minLength={8} required />
          </Field>
          <Field label="Repetir nueva contraseña" htmlFor="confirm">
            <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
          </Field>
          <SubmitButton className="w-full">Guardar y entrar</SubmitButton>
        </ActionForm>
        <form action="/salir" method="post" className="mt-4 text-center">
          <button type="submit" className="text-sm text-muted underline hover:text-fg">
            Salir
          </button>
        </form>
      </Card>
    </main>
  );
}
