import Link from "next/link";
import { Alert, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { LeadImportForm, MetaSyncForm } from "@/components/panel/lead-import";
import { requireStaff } from "@/lib/auth";
import { importLeadsCsv, syncMetaLeads } from "@/lib/panel/leads";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Importar leads · Panel" };

export default async function ImportLeadsPage() {
  const user = await requireStaff();
  const settings = await getSettings();
  const meta = settings.integrations.metaLeads;
  const canSync = Boolean(meta.enabled && meta.pageId && process.env.META_ACCESS_TOKEN);

  return (
    <>
      <div className="mb-3 text-sm">
        <Link href="/panel/leads" className="text-muted hover:text-fg">
          ← Leads
        </Link>
      </div>
      <PageHeader title="Importar leads" description="Traé los leads de tus formularios de Facebook e Instagram (Meta Lead Ads)." />

      <div className="grid max-w-4xl gap-6">
        {canSync ? (
          <Card>
            <CardHeader title="Sincronizar con Meta" description="Trae los leads de los últimos 30 días de todos los formularios de la página. Los que ya están cargados se saltean." />
            <CardBody>
              <MetaSyncForm action={syncMetaLeads} />
            </CardBody>
          </Card>
        ) : (
          user.role === "ADMIN" && (
            <Alert tone="info">
              La sincronización automática con Meta no está activa. Para habilitarla, activá “Leads de Meta” en{" "}
              <Link href="/admin/configuracion" className="font-semibold underline">
                Configuración
              </Link>
              , cargá el ID de la página y la variable META_ACCESS_TOKEN. Mientras tanto podés importar el CSV.
            </Alert>
          )
        )}

        <Card>
          <CardHeader title="Importar archivo CSV / TSV" description="Exportado desde Meta Business Suite (Centro de clientes potenciales) o Ads Manager." />
          <CardBody>
            <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-muted">
              <li>En Meta Business Suite andá a Todas las herramientas → Formularios instantáneos (o Centro de clientes potenciales).</li>
              <li>Elegí el formulario y descargá los clientes potenciales como CSV.</li>
              <li>Subí el archivo acá: vas a ver una vista previa antes de importar.</li>
            </ol>
            <LeadImportForm action={importLeadsCsv} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
