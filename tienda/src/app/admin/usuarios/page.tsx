import type { Prisma, Role } from "@prisma/client";
import Link from "next/link";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, EmptyState, Field, Input, LinkButton, PageHeader, Select, Table, Td, Th, cn } from "@/components/ui";
import { ActionForm } from "@/components/admin/action-form";
import { Pager } from "@/components/admin/pager";
import { createStaffUser, resetUserPassword, updateUser } from "@/lib/admin/user-actions";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, ROLE_LABEL, timeAgo } from "@/lib/format";

export const metadata = { title: "Usuarios" };

const PER_PAGE = 50;
const ROLES: Role[] = ["ADMIN", "SELLER", "CUSTOMER"];
const ROLE_PLURAL: Record<Role, string> = { ADMIN: "Administradores", SELLER: "Vendedores", CUSTOMER: "Clientes" };
const ROLE_TONE = { ADMIN: "accent", SELLER: "info", CUSTOMER: "neutral" } as const;

type SP = { rol?: string; q?: string; pagina?: string; editar?: string };

export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const me = await requireAdmin();
  const role = ROLES.includes(sp.rol as Role) ? (sp.rol as Role) : undefined;
  const q = sp.q?.trim() || undefined;
  const page = Math.max(1, Number(sp.pagina) || 1);
  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [users, total, counts, editing] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: [{ role: "asc" }, { name: "asc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      select: { id: true, name: true, email: true, phone: true, role: true, active: true, isPartner: true, partnerShare: true, mustChangePassword: true, lastLoginAt: true, createdAt: true },
    }),
    db.user.count({ where }),
    db.user.groupBy({ by: ["role"], _count: { _all: true } }),
    sp.editar ? db.user.findUnique({ where: { id: sp.editar }, select: { id: true, name: true, email: true, phone: true, role: true, active: true, isPartner: true, partnerShare: true } }) : null,
  ]);
  const countOf = (r: Role) => counts.find((c) => c.role === r)?._count._all ?? 0;
  const isMe = editing?.id === me.id;
  const filterHref = (r?: Role) => {
    const p = new URLSearchParams();
    if (r) p.set("rol", r);
    if (q) p.set("q", q);
    const s = p.toString();
    return s ? `/admin/usuarios?${s}` : "/admin/usuarios";
  };

  return (
    <>
      <PageHeader title="Usuarios" description="Equipo con acceso al panel y clientes registrados." />

      {editing ? (
        <Card className="mb-6">
          <CardHeader title={`Editar: ${editing.name}`} description={editing.email} actions={<LinkButton href="/admin/usuarios" variant="ghost" size="sm">Cerrar</LinkButton>} />
          <CardBody className="grid gap-8 lg:grid-cols-2">
            <ActionForm action={updateUser} submitLabel="Guardar usuario">
              <input type="hidden" name="id" value={editing.id} />
              {isMe && <Alert tone="info">Es tu usuario: no podés quitarte el rol de administrador ni desactivarte.</Alert>}
              <Field label="Nombre" htmlFor="edit-name">
                <Input id="edit-name" name="name" defaultValue={editing.name} required />
              </Field>
              <Field label="Teléfono" htmlFor="edit-phone">
                <Input id="edit-phone" name="phone" defaultValue={editing.phone ?? ""} />
              </Field>
              <Field label="Rol" htmlFor="edit-role" hint="Administrador: todo. Vendedor: pedidos, leads, clientes y productos. Cliente: solo su cuenta.">
                {isMe ? (
                  <>
                    <Select id="edit-role" defaultValue="ADMIN" disabled>
                      <option value="ADMIN">{ROLE_LABEL.ADMIN}</option>
                    </Select>
                    <input type="hidden" name="role" value="ADMIN" />
                  </>
                ) : (
                  <Select id="edit-role" name="role" defaultValue={editing.role}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {isMe ? (
                <input type="hidden" name="active" value="on" />
              ) : (
                <Checkbox name="active" defaultChecked={editing.active} label="Activo" hint="Un usuario inactivo pierde el acceso al instante." />
              )}
              <Checkbox name="isPartner" defaultChecked={editing.isPartner} label="Es socio" hint="Los socios ven la caja (gastos, ingresos y reparto). Nadie más la ve." />
              <Field label="Participación en el resultado (%)" htmlFor="edit-share" hint="La suma entre todos los socios tiene que dar 100 %.">
                <Input id="edit-share" name="partnerShare" type="number" min={0} max={100} step="0.01" defaultValue={Number(editing.partnerShare)} />
              </Field>
            </ActionForm>
            <ActionForm action={resetUserPassword} submitLabel="Cambiar contraseña" submitVariant="outline" resetOnSuccess>
              <input type="hidden" name="id" value={editing.id} />
              <p className="text-sm font-semibold text-fg">Restablecer contraseña</p>
              <Field label="Nueva contraseña" htmlFor="reset-password" hint="Mínimo 8 caracteres. Pasásela al usuario por un canal seguro.">
                <Input id="reset-password" name="password" type="text" minLength={8} required autoComplete="new-password" />
              </Field>
              {!isMe && <Checkbox name="mustChange" defaultChecked label="Pedirle que la cambie al ingresar" />}
            </ActionForm>
          </CardBody>
        </Card>
      ) : (
        <Card className="mb-6">
          <CardHeader title="Nuevo usuario del equipo" description="Para vendedores y administradores. Los clientes se registran solos desde la tienda." />
          <CardBody>
            <ActionForm action={createStaffUser} submitLabel="Crear usuario" resetOnSuccess>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Field label="Nombre" htmlFor="name">
                  <Input id="name" name="name" required />
                </Field>
                <Field label="Email" htmlFor="email">
                  <Input id="email" name="email" type="email" required autoComplete="off" />
                </Field>
                <Field label="Teléfono" htmlFor="phone">
                  <Input id="phone" name="phone" />
                </Field>
                <Field label="Rol" htmlFor="role">
                  <Select id="role" name="role" defaultValue="SELLER">
                    <option value="SELLER">{ROLE_LABEL.SELLER}</option>
                    <option value="ADMIN">{ROLE_LABEL.ADMIN}</option>
                  </Select>
                </Field>
                <Field label="Contraseña inicial" htmlFor="password" hint="Mínimo 8 caracteres.">
                  <Input id="password" name="password" type="text" minLength={8} required autoComplete="new-password" />
                </Field>
              </div>
              <Checkbox name="mustChange" defaultChecked label="Pedirle que la cambie al ingresar" hint="La primera vez que entre va a tener que elegir su propia contraseña." />
            </ActionForm>
          </CardBody>
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <nav aria-label="Filtrar por rol" className="flex flex-wrap gap-1">
            {[undefined, ...ROLES].map((r) => (
              <Link
                key={r ?? "all"}
                href={filterHref(r)}
                aria-current={role === r ? "page" : undefined}
                className={cn("rounded-[var(--radius-sm)] px-3 py-1.5 text-sm font-medium", role === r ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-fg")}
              >
                {r ? ROLE_PLURAL[r] : "Todos"}{" "}
                <span className="text-xs tabular-nums">({r ? countOf(r) : ROLES.reduce((s, x) => s + countOf(x), 0)})</span>
              </Link>
            ))}
          </nav>
          <form className="flex gap-2" action="/admin/usuarios">
            {role && <input type="hidden" name="rol" value={role} />}
            <Input name="q" defaultValue={q} placeholder="Buscar por nombre o email" aria-label="Buscar usuarios" className="w-56" />
            <Button type="submit" variant="outline">
              Buscar
            </Button>
          </form>
        </div>
        {users.length === 0 ? (
          <EmptyState title="No hay usuarios con esos filtros" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Nombre</Th>
                <Th className="hidden md:table-cell">Rol</Th>
                <Th>Estado</Th>
                <Th className="hidden md:table-cell">Último ingreso</Th>
                <Th className="hidden md:table-cell">Alta</Th>
                <Th className="text-right">Acciones</Th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <Td>
                    <span className="font-medium">{u.name}</span>
                    {u.id === me.id && <span className="ml-2 text-xs text-muted">(vos)</span>}
                    <span className="block text-xs text-muted">
                      {u.email}
                      {u.phone && ` · ${u.phone}`}
                    </span>
                    <span className="mt-1 block md:hidden">
                      <Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge>
                    </span>
                  </Td>
                  <Td className="hidden md:table-cell">
                    <Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge>
                    {u.isPartner && (
                      <span className="ml-1">
                        <Badge tone="accent">Socio · {Number(u.partnerShare)} %</Badge>
                      </span>
                    )}
                  </Td>
                  <Td>
                    {u.active ? <Badge tone="success">Activo</Badge> : <Badge tone="danger">Inactivo</Badge>}
                    {u.active && u.mustChangePassword && (
                      <Badge tone="warning" className="ml-1">
                        Cambio de contraseña pendiente
                      </Badge>
                    )}
                  </Td>
                  <Td className="text-xs text-muted hidden md:table-cell">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : "Nunca"}</Td>
                  <Td className="text-xs text-muted hidden md:table-cell">{formatDate(u.createdAt)}</Td>
                  <Td className="text-right">
                    <LinkButton href={`/admin/usuarios?editar=${u.id}`} variant="outline" size="sm">
                      Editar
                    </LinkButton>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pager page={page} pages={Math.ceil(total / PER_PAGE)} basePath="/admin/usuarios" params={{ rol: role, q }} />
      </Card>
    </>
  );
}
