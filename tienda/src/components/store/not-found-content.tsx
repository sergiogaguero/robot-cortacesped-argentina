import { LinkButton } from "@/components/ui";

/** Contenido de la página 404 (se usa dentro y fuera del layout de la tienda). */
export function NotFoundContent() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
      <p className="text-6xl font-extrabold text-primary">404</p>
      <h1 className="mt-4 text-2xl font-bold text-fg">No encontramos esta página</h1>
      <p className="mt-2 text-muted">Puede que el link esté mal escrito o que el producto ya no esté disponible.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <LinkButton href="/productos">Ver productos</LinkButton>
        <LinkButton href="/" variant="outline">
          Ir al inicio
        </LinkButton>
      </div>
    </div>
  );
}
