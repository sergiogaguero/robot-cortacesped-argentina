import "server-only";
import { cache } from "react";
import { db } from "./db";
import { marcarInicio } from "./filter/auto-core";
import { controlDe } from "./filter/control";
import { normalizeSettings, type Settings } from "./settings-schema";

const ID = "store";

/** Configuración leída en el momento. La usa lo que espera varios segundos: un apagado tiene que valer enseguida. */
export async function getSettingsFresh(): Promise<Settings> {
  try {
    const row = await db.storeSettings.findUnique({ where: { id: ID } });
    return normalizeSettings(row?.data);
  } catch {
    return normalizeSettings({});
  }
}

/** Configuración actual (una lectura por request). */
export const getSettings = cache(getSettingsFresh);

export async function saveSettings(next: Settings): Promise<void> {
  const data = normalizeSettings(next);
  // Desde cuándo contesta sola la IA: se anota acá porque también depende de la IA general, que se guarda en otra pantalla.
  const antes = await getSettingsFresh();
  data.filter.auto.since = marcarInicio(controlDe(antes), controlDe(data), antes.filter.auto.since, new Date());
  await db.storeSettings.upsert({
    where: { id: ID },
    create: { id: ID, data },
    update: { data },
  });
}

export { type Settings };
