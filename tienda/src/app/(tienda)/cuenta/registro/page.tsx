import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/auth";
import { Card } from "@/components/ui";
import { RegisterForm } from "@/components/store/register-form";

export const metadata: Metadata = { title: "Crear cuenta", robots: { index: false } };

export default async function RegisterPage() {
  const settings = await getSettings();
  if (!settings.features.customerAccounts.enabled) notFound();
  if (await getCurrentUser()) redirect("/cuenta");
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="p-6 sm:p-8">
        <h1 className="mb-1 text-2xl font-bold text-fg">Crear cuenta</h1>
        <p className="mb-6 text-sm text-muted">Con tu cuenta vas a poder seguir tus pedidos. Si ya compraste con este email, vas a ver tus pedidos anteriores.</p>
        <RegisterForm />
        <p className="mt-6 text-center text-sm text-muted">
          ¿Ya tenés cuenta?{" "}
          <Link href="/cuenta/ingresar" className="font-semibold text-primary hover:underline">
            Ingresá
          </Link>
        </p>
      </Card>
    </div>
  );
}
