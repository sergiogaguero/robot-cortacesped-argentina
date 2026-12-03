"use client";

import { useEffect, useState } from "react";
import { Button, Field, Input, Textarea, cn } from "@/components/ui";
import type { ActionState } from "@/lib/admin/form";
import type { Settings, ThemeName } from "@/lib/settings-schema";
import { THEME_LABELS, themeOverrides } from "@/themes";
import { ActionForm } from "./action-form";

const THEMES_README = "https://github.com/sergiogaguero/robot-cortacesped-argentina/blob/master/tienda/src/themes/README.md";

/** Formulario de Marca y tema con selector de tema, color, logo y vista previa en vivo. */
export function BrandingForm({
  action,
  initial,
  storeName,
}: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  initial: Settings["branding"];
  storeName: string;
}) {
  const [theme, setTheme] = useState<ThemeName>(initial.theme);
  const [useThemeColor, setUseThemeColor] = useState(!initial.primaryColor);
  const [color, setColor] = useState(initial.primaryColor || THEME_LABELS[initial.theme].swatch[0]);
  const [logoUrl, setLogoUrl] = useState(initial.logoUrl);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [texts, setTexts] = useState({
    tagline: initial.tagline,
    heroTitle: initial.heroTitle,
    heroSubtitle: initial.heroSubtitle,
    announcement: initial.announcement,
    footerText: initial.footerText,
  });

  // Libera la URL temporal de la imagen elegida
  useEffect(() => () => void (filePreview && URL.revokeObjectURL(filePreview)), [filePreview]);

  const set = (k: keyof typeof texts) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setTexts((t) => ({ ...t, [k]: e.target.value }));
  const previewLogo = filePreview ?? logoUrl;
  const previewStyle = useThemeColor ? undefined : themeOverrides(color);

  return (
    <ActionForm action={action}>
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {/* Tema */}
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-fg">Tema</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(Object.keys(THEME_LABELS) as ThemeName[]).map((key) => {
                const t = THEME_LABELS[key];
                const active = theme === key;
                return (
                  <label
                    key={key}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border p-3",
                      active ? "border-primary bg-primary-soft" : "border-line bg-surface hover:bg-surface-2",
                    )}
                  >
                    <input
                      type="radio"
                      name="theme"
                      value={key}
                      checked={active}
                      onChange={() => {
                        setTheme(key);
                        if (useThemeColor) setColor(t.swatch[0]);
                      }}
                      className="mt-1 accent-[var(--color-primary)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-fg">{t.label}</span>
                      <span className="block text-xs text-muted">{t.description}</span>
                      <span className="mt-2 flex gap-1" aria-hidden>
                        {t.swatch.map((c) => (
                          // Colores de muestra del tema (dato de THEME_LABELS, no estilo de la UI)
                          <span key={c} className="h-5 w-5 rounded-full border border-line" style={{ backgroundColor: c }} />
                        ))}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted">
              ¿Querés otro tema? Se agrega con un bloque de variables CSS:{" "}
              <a href={THEMES_README} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                cómo crear un tema (src/themes/README.md)
              </a>
              .
            </p>
          </fieldset>

          {/* Color principal */}
          <Field label="Color principal" hint={useThemeColor ? "Se usa el color del tema elegido." : "Pisa el color principal del tema (botones, links, acentos)."}>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="color"
                aria-label="Elegir color principal"
                value={color}
                onChange={(e) => {
                  setColor(e.target.value);
                  setUseThemeColor(false);
                }}
                className="h-10 w-14 cursor-pointer rounded-[var(--radius-sm)] border border-line bg-surface p-1"
              />
              <Input
                name="primaryColor"
                value={useThemeColor ? "" : color}
                placeholder="Color del tema"
                onChange={(e) => {
                  setColor(e.target.value);
                  setUseThemeColor(e.target.value === "");
                }}
                className="w-36 font-mono"
                pattern="^#[0-9a-fA-F]{6}$"
              />
              {useThemeColor && <input type="hidden" name="useThemeColor" value="on" />}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={useThemeColor}
                onClick={() => {
                  setUseThemeColor(true);
                  setColor(THEME_LABELS[theme].swatch[0]);
                }}
              >
                Usar el del tema
              </Button>
            </div>
          </Field>

          {/* Logo */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Subir logo" htmlFor="logoFile" hint="PNG, JPG, WebP o SVG de hasta 5 MB. Ideal: cuadrado.">
              <Input
                id="logoFile"
                name="logoFile"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                className="h-auto py-1.5"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setFilePreview(f ? URL.createObjectURL(f) : null);
                }}
              />
            </Field>
            <Field label="…o URL del logo" htmlFor="logoUrl" hint="Si subís un archivo, reemplaza esta URL.">
              <Input id="logoUrl" name="logoUrl" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="/brand/logo.png o https://…" />
            </Field>
          </div>

          {/* Textos */}
          <Field label="Bajada / tagline" htmlFor="tagline" hint="Se usa como descripción del sitio (SEO) y en el encabezado.">
            <Input id="tagline" name="tagline" value={texts.tagline} onChange={set("tagline")} maxLength={160} />
          </Field>
          <Field label="Título de portada" htmlFor="heroTitle">
            <Input id="heroTitle" name="heroTitle" value={texts.heroTitle} onChange={set("heroTitle")} maxLength={120} />
          </Field>
          <Field label="Subtítulo de portada" htmlFor="heroSubtitle">
            <Textarea id="heroSubtitle" name="heroSubtitle" value={texts.heroSubtitle} onChange={set("heroSubtitle")} rows={3} />
          </Field>
          <Field label="Barra de anuncios" htmlFor="announcement" hint="Franja arriba de todo. Dejala vacía para ocultarla.">
            <Input id="announcement" name="announcement" value={texts.announcement} onChange={set("announcement")} />
          </Field>
          <Field label="Texto del pie de página" htmlFor="footerText">
            <Textarea id="footerText" name="footerText" value={texts.footerText} onChange={set("footerText")} rows={2} />
          </Field>
        </div>

        {/* Vista previa en vivo: aplica el tema elegido solo dentro de este bloque */}
        <div className="xl:sticky xl:top-6 xl:self-start">
          <p className="mb-2 text-sm font-semibold text-fg">Vista previa</p>
          <div data-theme={theme} style={previewStyle} className="overflow-hidden rounded-[var(--radius)] border border-line bg-bg text-fg shadow-[var(--shadow)]" aria-label="Vista previa de la tienda">
            {texts.announcement && <div className="bg-primary px-3 py-1.5 text-center text-[11px] font-medium text-primary-fg">{texts.announcement}</div>}
            <div className="flex items-center gap-2 bg-header px-3 py-2.5 text-header-fg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {previewLogo && <img src={previewLogo} alt="" className="h-7 w-7 rounded-full object-cover" />}
              <span className="truncate text-sm font-bold">{storeName}</span>
            </div>
            <div className="space-y-2 px-4 py-6">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">{texts.tagline}</p>
              <p className="text-xl font-bold leading-tight">{texts.heroTitle || "Título de portada"}</p>
              <p className="text-xs text-muted">{texts.heroSubtitle}</p>
              <div className="flex gap-2 pt-2">
                <span className="rounded-[var(--radius-sm)] bg-primary px-3 py-1.5 text-xs font-semibold text-primary-fg">Ver robots</span>
                <span className="rounded-[var(--radius-sm)] border border-line bg-surface px-3 py-1.5 text-xs font-semibold">WhatsApp</span>
              </div>
            </div>
            <div className="mx-4 mb-4 rounded-[var(--radius-sm)] border border-line bg-surface p-3">
              <p className="text-sm font-semibold">Robot de ejemplo</p>
              <p className="text-sm font-bold text-primary">US$ 1.990</p>
              <span className="mt-1 inline-block rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary">En stock</span>
            </div>
            {texts.footerText && <p className="border-t border-line bg-surface-2 px-4 py-3 text-[11px] text-muted">{texts.footerText}</p>}
          </div>
          <p className="mt-2 text-xs text-muted">La vista previa es aproximada. Los cambios se ven en la tienda al guardar.</p>
        </div>
      </div>
    </ActionForm>
  );
}
