import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/auth";
import { logoutAction } from "@/lib/actions/auth";
import { formatMoney, type Currency } from "@/lib/pricing";
import { formatDate, orderCode } from "@/lib/format";
import { Button, Card, EmptyState, LinkButton, OrderStatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Mi cuenta", robots: { index: false } };

export default async function AccountPage() {
  const settings = await getSettings();
  if (!settings.features.customerAccounts.enabled) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/cuenta/ingresar");

  const orders = await db.order.findMany({
    where: { OR: [{ customer: { userId: user.id } }, { email: { equals: user.email, mode: "insensitive" } }] },
    orderBy: { createdAt: "desc" },
    include: { items: { select: { name: true, variantName: true, quantity: true } } },
    take: 50,
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-fg">Mi cuenta</h1>
          <p className="mt-1 text-sm text-muted">
            {user.name} · {user.email}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user.role !== "CUSTOMER" && (
            <LinkButton href={user.role === "ADMIN" ? "/admin" : "/panel"} variant="outline">
              Ir al panel
            </LinkButton>
          )}
          <form action={logoutAction}>
            <Button type="submit" variant="ghost">
              Cerrar sesión
            </Button>
          </form>
        </div>
      </div>

      <Card>
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-lg font-bold text-fg">Mis pedidos</h2>
        </div>
        {orders.length ? (
          <ul className="divide-y divide-line">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/pedido/${o.publicToken}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-surface-2">
                  <span className="font-semibold text-fg">{orderCode(o.number)}</span>
                  <span className="text-sm text-muted">{formatDate(o.createdAt)}</span>
                  <OrderStatusBadge status={o.status} />
                  <span className="ml-auto font-semibold tabular-nums text-fg">{formatMoney(Number(o.total), o.currency as Currency)}</span>
                  <span className="w-full truncate text-sm text-muted">
                    {o.items.map((i) => `${i.quantity}× ${i.name}${i.variantName ? ` (${i.variantName})` : ""}`).join(", ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Todavía no hiciste pedidos"
            description="Cuando hagas un pedido con este email lo vas a ver acá."
            action={<LinkButton href="/productos">Ver productos</LinkButton>}
          />
        )}
      </Card>
    </div>
  );
}
