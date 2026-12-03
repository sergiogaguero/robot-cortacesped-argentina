# Temas de branding

Toda la UI usa **tokens** (variables CSS), nunca colores fijos. Un tema es solo un bloque de variables.

- `tokens.css` — la lista de tokens y el tema por defecto (`pasto`).
- `themes.css` — los demás temas (`noche`, `tierra`, `minimal`), activados con `<html data-theme="…">`.
- El tema activo se elige en **Admin → Configuración → Marca y tema** (se guarda en la base).
- El "color principal" de la configuración pisa `--color-primary` sin tocar el tema.

## Crear un tema nuevo

1. Copiar un bloque de `themes.css` con un nombre nuevo: `[data-theme="mi-marca"] { … }`.
2. Agregar el nombre a `THEMES` en `src/lib/settings-schema.ts` (y su etiqueta en `THEME_LABELS` de `src/themes/index.ts`).
3. Elegirlo en Admin → Configuración.

En Tailwind los tokens se usan como clases: `bg-primary`, `text-fg`, `text-muted`, `border-line`, `bg-surface`,
`rounded-[--radius]`, etc. (ver `@theme inline` en `tokens.css`). Los componentes de `src/components/ui/` son la única
capa que define estilos de botones, campos, tarjetas y badges: cambiar su look cambia todo el sitio.
