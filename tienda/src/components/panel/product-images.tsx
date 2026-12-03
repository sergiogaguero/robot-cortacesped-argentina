import { Button, Input } from "@/components/ui";
import { imageUrl } from "@/lib/catalog";
import { addProductImageUrl, deleteProductImage, moveProductImage, updateImageAlt, uploadProductImages } from "@/lib/panel/products";
import { ActionForm, ConfirmButton, SubmitButton } from "./action-form";

type Img = { id: string; mediaId: string | null; url: string | null; alt: string };

/** Gestión de imágenes del producto: subir, agregar por URL, texto alternativo, orden y borrado. */
export function ProductImages({ productId, images }: { productId: string; images: Img[] }) {
  return (
    <div className="space-y-5">
      {images.length === 0 ? (
        <p className="text-sm text-muted">Todavía no hay imágenes. La primera es la portada.</p>
      ) : (
        <ul className="space-y-3">
          {images.map((img, i) => (
            <li key={img.id} className="flex gap-3 rounded-[var(--radius-sm)] border border-line p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl(img)} alt={img.alt} className="h-20 w-20 shrink-0 rounded-[var(--radius-sm)] bg-surface-2 object-contain" />
              <div className="min-w-0 flex-1 space-y-2">
                <ActionForm action={updateImageAlt} className="flex gap-1.5">
                  <input type="hidden" name="imageId" value={img.id} />
                  <Input name="alt" defaultValue={img.alt} maxLength={200} aria-label="Texto alternativo" placeholder="Texto alternativo" className="h-8 text-xs" />
                  <SubmitButton size="sm" variant="secondary" pendingText="…">
                    OK
                  </SubmitButton>
                </ActionForm>
                <div className="flex flex-wrap items-center gap-1">
                  {i === 0 && <span className="mr-1 text-xs font-semibold text-primary">Portada</span>}
                  <form action={moveProductImage}>
                    <input type="hidden" name="imageId" value={img.id} />
                    <input type="hidden" name="dir" value="up" />
                    <Button type="submit" variant="ghost" size="sm" disabled={i === 0} aria-label="Subir">
                      ↑
                    </Button>
                  </form>
                  <form action={moveProductImage}>
                    <input type="hidden" name="imageId" value={img.id} />
                    <input type="hidden" name="dir" value="down" />
                    <Button type="submit" variant="ghost" size="sm" disabled={i === images.length - 1} aria-label="Bajar">
                      ↓
                    </Button>
                  </form>
                  <form action={deleteProductImage} className="ml-auto">
                    <input type="hidden" name="imageId" value={img.id} />
                    <ConfirmButton message="¿Eliminar esta imagen?" variant="ghost" size="sm" className="text-danger">
                      Eliminar
                    </ConfirmButton>
                  </form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ActionForm action={uploadProductImages} resetOnSuccess className="space-y-2">
        <input type="hidden" name="productId" value={productId} />
        <label className="block text-sm font-medium text-fg" htmlFor="img-files">
          Subir imágenes
        </label>
        <Input id="img-files" type="file" name="files" multiple required accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml" className="h-auto py-2 text-xs" />
        <p className="text-xs text-muted">JPG, PNG, WebP, GIF o SVG. Hasta 5 MB cada una.</p>
        <SubmitButton size="sm" pendingText="Subiendo…">
          Subir
        </SubmitButton>
      </ActionForm>

      <ActionForm action={addProductImageUrl} resetOnSuccess className="space-y-2">
        <input type="hidden" name="productId" value={productId} />
        <label className="block text-sm font-medium text-fg" htmlFor="img-url">
          Agregar por URL
        </label>
        <div className="flex gap-1.5">
          <Input id="img-url" name="url" required maxLength={1000} placeholder="https://…" className="text-xs" />
          <SubmitButton size="md" variant="secondary" pendingText="…">
            Agregar
          </SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
