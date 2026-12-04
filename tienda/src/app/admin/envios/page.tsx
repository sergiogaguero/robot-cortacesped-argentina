import Link from "next/link";
import { Alert, Badge, Card, CardBody, CardHeader, Checkbox, EmptyState, Field, Input, LinkButton, PageHeader, Table, Td, Th } from "@/components/ui";
import { ActionForm } from "@/components/admin/action-form";
import { deleteShippingZone, saveShippingZone } from "@/lib/admin/catalog-actions";
import { db } from "@/lib/db";
import { formatMoney, PROVINCES, type Currency } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Envíos" };

type Zone = Awaited<ReturnType<typeof db.shippingZone.findMany>>[number];

function ZoneForm({ zone, currency }: { zone?: Zone; currency: Currency }) {
  return (
    <ActionForm
      action={saveShippingZone}
      submitLabel={zone ? "Guardar zona" : "Crear zona"}
      resetOnSuccess={!zone}
      footer={zone && <LinkButton href="/admin/envios" variant="ghost">Cancelar</LinkButton>}
    >
      {zone && <input type="hidden" name="id" value={zone.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Nombre" htmlFor="name" className="sm:col-span-2">
          <Input id="name" name="name" defaultValue={zone?.name} required placeholder="Ej. AMBA, Interior, Patagonia" />
        </Field>
        <Field label={`Precio (${currency})`} htmlFor="price">
          <Input id="price" name="price" type="number" min={0} step="0.01" defaultValue={zone ? Number(zone.price) : undefined} required />
        </Field>
        <Field label={`Gratis desde (${currency})`} htmlFor="freeFrom" hint="Subtotal mínimo. Vacío = nunca gratis.">
          <Input id="freeFrom" name="freeFrom" type="number" min={0} step="0.01" defaultValue={zone?.freeFrom != null ? Number(zone.freeFrom) : undefined} />
        </Field>
        <Field label="Plazo de entrega" htmlFor="eta" className="sm:col-span-2">
          <Input id="eta" name="eta" defaultValue={zone?.eta ?? ""} placeholder="Ej. 3 a 5 días hábiles" />
        </Field>
        <Field label="Orden" htmlFor="sortOrder" hint="Menor = aparece primero.">
          <Input id="sortOrder" name="sortOrder" type="number" step={1} defaultValue={zone?.sortOrder ?? 0} />
        </Field>
        <div className="flex items-end pb-2">
          <Checkbox name="active" defaultChecked={zone?.active ?? true} label="Activa" />
        </div>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-fg">Provincias</legend>
        <p className="mb-3 text-xs text-muted">Sin ninguna marcada, la zona cubre todo el país. Si una provincia está en una zona específica, esa gana sobre “todo el país”.</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {PROVINCES.map((p) => (
            <Checkbox key={p} name="provinces" value={p} label={p} defaultChecked={zone?.provinces.includes(p)} />
          ))}
        </div>
      </fieldset>
    </ActionForm>
  );
}

export default async function ShippingPage({ searchParams }: { searchParams: Promise<{ editar?: string }> }) {
  const { editar } = await searchParams;
  const [zones, settings] = await Promise.all([db.shippingZone.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }), getSettings()]);
  const currency = settings.currency.base as Currency;
  const editing = editar ? zones.find((z) => z.id === editar) : undefined;

  return (
    <>
      <PageHeader title="Envíos" description="Zonas y costos de envío a domicilio según la provincia del comprador." />
      {!settings.features.shipping.enabled && (
        <Alert tone="info" className="mb-6">
          El envío a domicilio está <strong>apagado</strong>: estas zonas no se usan en el checkout hasta que lo actives en{" "}
          <Link href="/admin/configuracion?tab=funcionalidades" className="font-semibold underline">
            Configuración → Funcionalidades
          </Link>
          .
        </Alert>
      )}

      <Card className="mb-6">
        <CardHeader title={editing ? `Editar zona: ${editing.name}` : "Nueva zona"} />
        <CardBody>
          <ZoneForm key={editing?.id ?? "new"} zone={editing} currency={currency} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Zonas cargadas" description={`${zones.length} ${zones.length === 1 ? "zona" : "zonas"}`} />
        {zones.length === 0 ? (
          <EmptyState title="Todavía no hay zonas" description="Creá al menos una zona (por ejemplo “Todo el país”) para poder ofrecer envío a domicilio." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Zona</Th>
                <Th className="hidden md:table-cell">Provincias</Th>
                <Th className="text-right">Precio</Th>
                <Th className="text-right hidden md:table-cell">Gratis desde</Th>
                <Th className="hidden md:table-cell">Plazo</Th>
                <Th>Estado</Th>
                <Th className="text-right">Acciones</Th>
              </tr>
            </thead>
            <tbody>
              {zones.map((z) => (
                <tr key={z.id}>
                  <Td className="font-medium">
                    {z.name}
                    <span className="block text-xs text-muted">Orden {z.sortOrder}</span>
                  </Td>
                  <Td className="max-w-xs text-xs text-muted hidden md:table-cell">{z.provinces.length ? z.provinces.join(", ") : <Badge tone="info">Todo el país</Badge>}</Td>
                  <Td className="text-right tabular-nums">{Number(z.price) === 0 ? "Gratis" : formatMoney(Number(z.price), currency)}</Td>
                  <Td className="text-right tabular-nums hidden md:table-cell">{z.freeFrom != null ? formatMoney(Number(z.freeFrom), currency) : "—"}</Td>
                  <Td className="text-xs hidden md:table-cell">{z.eta ?? "—"}</Td>
                  <Td>{z.active ? <Badge tone="success">Activa</Badge> : <Badge>Inactiva</Badge>}</Td>
                  <Td className="text-right whitespace-nowrap">
                    <div className="flex justify-end gap-2">
                      <LinkButton href={`/admin/envios?editar=${z.id}`} variant="outline" size="sm">
                        Editar
                      </LinkButton>
                      <ActionForm action={deleteShippingZone} inline submitLabel="Borrar" pendingLabel="Borrando…" submitVariant="ghost" confirm={`¿Borrar la zona “${z.name}”?`}>
                        <input type="hidden" name="id" value={z.id} />
                      </ActionForm>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
