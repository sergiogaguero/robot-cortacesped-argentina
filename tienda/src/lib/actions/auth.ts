"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { endSession, hashPassword, startSession, verifyPassword } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";

export type AuthState = { error?: string } | undefined;

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1), next: z.string().optional() });

function safeNext(next: string | undefined, fallback: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

export async function loginAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`login:${ip}`, 10, 10 * 60_000)) return { error: "Demasiados intentos. Probá de nuevo en unos minutos." };
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Completá email y contraseña" };
  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !user.active || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return { error: "Email o contraseña incorrectos" };
  }
  await startSession(user);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const home = user.role === "ADMIN" ? "/admin" : user.role === "SELLER" ? "/panel" : "/cuenta";
  redirect(safeNext(parsed.data.next, home));
}

const registerSchema = z.object({
  name: z.string().trim().min(2, "Ingresá tu nombre").max(120),
  email: z.string().trim().toLowerCase().email("Email inválido"),
  phone: z.string().trim().max(40).optional(),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres").max(100),
});

export async function registerAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  const settings = await getSettings();
  if (!settings.features.customerAccounts.enabled) return { error: "El registro de clientes no está habilitado" };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`register:${ip}`, 5, 60 * 60_000)) return { error: "Demasiados intentos. Probá más tarde." };
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const { name, email, phone, password } = parsed.data;
  if (await db.user.findUnique({ where: { email } })) return { error: "Ya existe una cuenta con ese email" };
  const user = await db.user.create({ data: { name, email, phone: phone || null, passwordHash: await hashPassword(password), role: "CUSTOMER" } });
  // Vincula el cliente del CRM existente (si ya compró antes) o crea uno nuevo
  const customer = await db.customer.findFirst({ where: { email, userId: null } });
  if (customer) await db.customer.update({ where: { id: customer.id }, data: { userId: user.id } });
  else await db.customer.create({ data: { name, email, phone: phone || null, source: "registro web", userId: user.id } });
  await startSession(user);
  redirect("/cuenta");
}

export async function logoutAction() {
  await endSession();
  redirect("/");
}
