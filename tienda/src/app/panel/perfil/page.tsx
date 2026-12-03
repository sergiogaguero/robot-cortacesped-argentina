import { ActionForm, SubmitButton } from "@/components/panel/action-form";
import { Card, CardBody, CardHeader, Field, Input, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { changePassword, updateProfile } from "@/lib/panel/profile";

export const metadata = { title: "Mi perfil" };

export default async function ProfilePage() {
  const user = await requireStaff();
  return (
    <>
      <PageHeader title="Mi perfil" description={`${ROLE_LABEL[user.role]} · ${user.email}`} />
      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Mis datos" />
          <CardBody>
            <ActionForm action={updateProfile} className="space-y-4">
              <Field label="Nombre" htmlFor="name">
                <Input id="name" name="name" defaultValue={user.name} required />
              </Field>
              <Field label="Teléfono" htmlFor="phone">
                <Input id="phone" name="phone" defaultValue={user.phone ?? ""} />
              </Field>
              <SubmitButton>Guardar</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Cambiar contraseña" />
          <CardBody>
            <ActionForm action={changePassword} className="space-y-4" resetOnSuccess>
              <Field label="Contraseña actual" htmlFor="current">
                <Input id="current" name="current" type="password" autoComplete="current-password" required />
              </Field>
              <Field label="Nueva contraseña" htmlFor="next" hint="Mínimo 8 caracteres">
                <Input id="next" name="next" type="password" autoComplete="new-password" required />
              </Field>
              <Field label="Repetir nueva contraseña" htmlFor="confirm">
                <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
              </Field>
              <SubmitButton>Cambiar contraseña</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
