import "server-only";
import { db } from "./db";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"]);
const MAX = 5 * 1024 * 1024;

/** Guarda un archivo subido (File de un FormData) en la tabla Media. Devuelve el id. */
export async function saveUpload(file: File): Promise<string> {
  if (!ALLOWED.has(file.type)) throw new Error(`Formato no permitido: ${file.type || "desconocido"}`);
  if (file.size > MAX) throw new Error("La imagen supera los 5 MB");
  const buf = Buffer.from(await file.arrayBuffer());
  const media = await db.media.create({ data: { filename: file.name, mimeType: file.type, size: buf.length, data: buf } });
  return media.id;
}
