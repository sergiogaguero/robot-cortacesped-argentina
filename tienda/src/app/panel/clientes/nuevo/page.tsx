import Link from "next/link";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { CustomerForm } from "@/components/panel/customer-form";
import { createCustomer } from "@/lib/panel/customers";

export const metadata = { title: "Nuevo cliente · Panel" };

export default function NewCustomerPage() {
  return (
    <>
      <div className="mb-3 text-sm">
        <Link href="/panel/clientes" className="text-muted hover:text-fg">
          ← Clientes
        </Link>
      </div>
      <PageHeader title="Nuevo cliente" description="Carga manual de un cliente (por ejemplo, una venta por teléfono o en persona)." />
      <Card className="max-w-3xl">
        <CardBody>
          <CustomerForm action={createCustomer} submitLabel="Crear cliente" />
        </CardBody>
      </Card>
    </>
  );
}
