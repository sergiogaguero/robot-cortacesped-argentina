import "server-only";
import { db } from "./db";
import type { Prisma } from "@prisma/client";

/** Registro de acciones de usuarios del panel (visible en Admin → Auditoría). */
export async function audit(userId: string | null, action: string, entity: string, entityId?: string, data?: Prisma.InputJsonValue) {
  try {
    await db.auditLog.create({ data: { userId, action, entity, entityId, data } });
  } catch (err) {
    console.error("audit log failed", err);
  }
}
