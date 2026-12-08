import { ActionForm, SubmitButton } from "@/components/panel/action-form";
import { Card, CardBody, CardHeader, Field, Input, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { COLOR_MODE_LABEL, parseColorMode, type ColorMode } from "@/lib/panel/color-mode";
import { changePassword, setColorMode, updateProfile } from "@/lib/panel/profile";

export const metadata = { title: "Mi perfil" };

export default async function ProfilePage() {
  const user = await requireStaff();
  const mode = parseColorMode(user.colorMode);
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
          <CardHeader title="Apariencia" description="Cómo ves el panel. Es tu preferencia: no cambia la de otras personas ni la tienda." />
          <CardBody>
            <ActionForm action={setColorMode} className="space-y-4">
              <fieldset className="flex flex-wrap gap-4">
                <legend className="sr-only">Modo del panel</legend>
                {(Object.keys(COLOR_MODE_LABEL) as ColorMode[]).map((m) => (
                  <label key={m} className="flex items-center gap-2 text-sm text-fg">
                    <input type="radio" name="colorMode" value={m} defaultChecked={mode === m} />
                    {COLOR_MODE_LABEL[m]}
                  </label>
                ))}
              </fieldset>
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
