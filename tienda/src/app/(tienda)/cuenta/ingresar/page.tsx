import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";
import { Card } from "@/components/ui";

export const metadata: Metadata = { title: "Ingresar a mi cuenta", robots: { index: false } };

export default async function CustomerLoginPage() {
  const settings = await getSettings();
  if (!settings.features.customerAccounts.enabled) notFound();
  if (await getCurrentUser()) redirect("/cuenta");
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="p-6 sm:p-8">
        <h1 className="mb-1 text-2xl font-bold text-fg">Ingresar</h1>
        <p className="mb-6 text-sm text-muted">Accedé para ver tus pedidos y comprar más rápido.</p>
        <LoginForm next="/cuenta" />
        <p className="mt-6 text-center text-sm text-muted">
          ¿No tenés cuenta?{" "}
          <Link href="/cuenta/registro" className="font-semibold text-primary hover:underline">
            Registrate
          </Link>
        </p>
      </Card>
    </div>
  );
}
