import "server-only";
import { cache } from "react";
import { db } from "./db";
import { normalizeSettings, type Settings } from "./settings-schema";

const ID = "store";

/** Configuración actual (una lectura por request). */
export const getSettings = cache(async (): Promise<Settings> => {
  try {
    const row = await db.storeSettings.findUnique({ where: { id: ID } });
    return normalizeSettings(row?.data);
  } catch {
    return normalizeSettings({});
  }
});

export async function saveSettings(next: Settings): Promise<void> {
  const data = normalizeSettings(next);
  await db.storeSettings.upsert({
    where: { id: ID },
    create: { id: ID, data },
    update: { data },
  });
}

export { type Settings };
