import Link from "next/link";
import { LoginForm } from "@/components/login-form";
import { Card } from "@/components/ui";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Ingresar", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const s = await getSettings();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4">
      <Card className="w-full max-w-sm p-8">
        <Link href="/" className="mb-6 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.branding.logoUrl} alt="" className="h-10 w-auto max-w-[120px] object-contain" />
          <span className="font-bold text-fg">{s.store.name}</span>
        </Link>
        <h1 className="mb-1 text-xl font-bold text-fg">Ingresar</h1>
        <p className="mb-6 text-sm text-muted">Acceso para el equipo de ventas y administración.</p>
        <LoginForm next={next} />
      </Card>
    </main>
  );
}
