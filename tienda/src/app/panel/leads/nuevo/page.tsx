import Link from "next/link";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { LeadForm } from "@/components/panel/lead-form";
import { createLead } from "@/lib/panel/leads";

export const metadata = { title: "Nuevo lead · Panel" };

export default function NewLeadPage() {
  return (
    <>
      <div className="mb-3 text-sm">
        <Link href="/panel/leads" className="text-muted hover:text-fg">
          ← Leads
        </Link>
      </div>
      <PageHeader title="Nuevo lead" description="Cargá una consulta que llegó por WhatsApp, Instagram, teléfono o en persona." />
      <Card className="max-w-3xl">
        <CardBody>
          <LeadForm action={createLead} />
        </CardBody>
      </Card>
    </>
  );
}
