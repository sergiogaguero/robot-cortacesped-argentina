#!/usr/bin/env node
/**
 * Despliegue completo en Vercel + Neon con un solo comando.
 *
 *   VERCEL_TOKEN=… NEON_API_KEY=… node scripts/deploy-vercel-neon.mjs [opciones]
 *
 * Qué hace (idempotente: se puede correr de nuevo para redeployar):
 *   1. Crea (o reutiliza) el proyecto de Neon y su base PostgreSQL.
 *   2. Crea (o reutiliza) el proyecto de Vercel.
 *   3. Carga las variables de entorno (DATABASE_URL, DIRECT_URL, AUTH_SECRET, APP_URL, usuarios iniciales…).
 *   4. Despliega con la CLI de Vercel. El build aplica las migraciones y siembra la base si está vacía.
 *   5. (Opcional) agrega un dominio propio, ej. tienda.robotscortacesped.com.ar.
 *
 * Opciones:
 *   --name <nombre>        nombre del proyecto en Vercel y Neon (default: robots-cortacesped-tienda)
 *   --domain <dominio>     dominio propio a agregar al proyecto de Vercel
 *   --admin-email <email>  email del administrador inicial (default: admin@robotscortacesped.com.ar)
 *   --demo                 ambiente de PRUEBA: carga datos y usuarios de ejemplo (contraseña Demo1234)
 *   --yes                  no pedir confirmación
 *
 * Variables opcionales: VERCEL_TEAM_ID (deploy en un equipo de Vercel en vez de la cuenta personal),
 * NEON_ORG_ID (organización de Neon), NEON_REGION (default aws-sa-east-1, São Paulo),
 * RESEND_API_KEY, SMTP_URL, EMAIL_FROM, MP_ACCESS_TOKEN, META_* (se copian a Vercel si están definidas).
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : def;
};
const NAME = opt("name", process.argv.includes("--demo") ? "robots-cortacesped-tienda-demo" : "robots-cortacesped-tienda");
const DOMAIN = opt("domain", "");
const ADMIN_EMAIL = opt("admin-email", "admin@robotscortacesped.com.ar");
const YES = argv.includes("--yes");
const DEMO = argv.includes("--demo");

const { VERCEL_TOKEN, NEON_API_KEY, VERCEL_TEAM_ID, NEON_ORG_ID } = process.env;
const NEON_REGION = process.env.NEON_REGION || "aws-sa-east-1";
if (!VERCEL_TOKEN || !NEON_API_KEY) {
  console.error("Faltan VERCEL_TOKEN y/o NEON_API_KEY. Ver docs/DEPLOY.md.");
  process.exit(1);
}

const step = (s) => console.log(`\n▸ ${s}`);

async function api(base, token, method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const err = new Error(`${method} ${path} → ${res.status}: ${json.error?.message ?? json.message ?? text}`);
    err.status = res.status;
    throw err;
  }
  return json;
}
const vercel = (method, path, body) => {
  const sep = path.includes("?") ? "&" : "?";
  return api("https://api.vercel.com", VERCEL_TOKEN, method, VERCEL_TEAM_ID ? `${path}${sep}teamId=${VERCEL_TEAM_ID}` : path, body);
};
const neon = (method, path, body) => api("https://console.neon.tech/api/v2", NEON_API_KEY, method, path, body);

// ── 0. Confirmar cuentas ─────────────────────────────────────────
step("Verificando cuentas");
const { user } = await vercel("GET", "/v2/user");
const scope = VERCEL_TEAM_ID ? (await vercel("GET", `/v2/teams/${VERCEL_TEAM_ID}`)).name : `${user.username} (cuenta personal)`;
console.log(`  Vercel: ${scope}`);
const neonOrgs = await neon("GET", "/users/me/organizations").catch(() => ({ organizations: [] }));
const orgName = NEON_ORG_ID ? neonOrgs.organizations?.find((o) => o.id === NEON_ORG_ID)?.name ?? NEON_ORG_ID : "cuenta personal / default";
console.log(`  Neon:   ${orgName}`);
if (!YES) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ans = await rl.question(`\n¿Desplegar "${NAME}" en estas cuentas? (s/N) `);
  rl.close();
  if (!/^s/i.test(ans)) process.exit(0);
}

// ── 1. Neon ─────────────────────────────────────────────────────
step("Base de datos en Neon");
const projects = await neon("GET", `/projects?limit=100${NEON_ORG_ID ? `&org_id=${NEON_ORG_ID}` : ""}`);
let neonProject = projects.projects.find((p) => p.name === NAME);
if (!neonProject) {
  const created = await neon("POST", "/projects", {
    project: { name: NAME, region_id: NEON_REGION, pg_version: 17, ...(NEON_ORG_ID ? { org_id: NEON_ORG_ID } : {}) },
  });
  neonProject = created.project;
  console.log(`  creado proyecto ${neonProject.id} en ${NEON_REGION}`);
  // Esperar a que terminen las operaciones iniciales
  for (let i = 0; i < 30; i++) {
    const ops = await neon("GET", `/projects/${neonProject.id}/operations`);
    if (ops.operations.every((o) => o.status === "finished")) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
} else console.log(`  reutilizando proyecto ${neonProject.id}`);

const roles = await neon("GET", `/projects/${neonProject.id}/branches/${neonProject.default_branch_id ?? (await neon("GET", `/projects/${neonProject.id}`)).project.default_branch_id}/roles`).catch(() => null);
const roleName = roles?.roles?.find((r) => !r.protected)?.name ?? "neondb_owner";
const dbName = "neondb";
const uri = async (pooled) =>
  (await neon("GET", `/projects/${neonProject.id}/connection_uri?database_name=${dbName}&role_name=${roleName}&pooled=${pooled}`)).uri;
const withSsl = (u) => (u.includes("sslmode=") ? u : `${u}${u.includes("?") ? "&" : "?"}sslmode=require`);
const DATABASE_URL = withSsl(await uri(true));
const DIRECT_URL = withSsl(await uri(false));
console.log("  connection strings obtenidas (pooled + directa)");

// ── 2. Vercel ───────────────────────────────────────────────────
step("Proyecto en Vercel");
let project;
try {
  project = await vercel("GET", `/v9/projects/${NAME}`);
  console.log(`  reutilizando proyecto ${project.id}`);
} catch (e) {
  if (e.status !== 404) throw e;
  project = await vercel("POST", "/v11/projects", { name: NAME, framework: "nextjs", buildCommand: "npm run vercel-build" });
  console.log(`  creado proyecto ${project.id}`);
}
const APP_URL = DOMAIN ? `https://${DOMAIN}` : `https://${NAME}.vercel.app`;

// ── 3. Variables ────────────────────────────────────────────────
step("Variables de entorno");
const existing = await vercel("GET", `/v10/projects/${project.id}/env`);
const has = (k) => existing.envs?.some((e) => e.key === k);
const adminPassword = has("SEED_ADMIN_PASSWORD") ? null : randomBytes(9).toString("base64url");
const vars = {
  DATABASE_URL,
  DIRECT_URL,
  APP_URL,
  ...(has("AUTH_SECRET") ? {} : { AUTH_SECRET: randomBytes(48).toString("base64url") }),
  ...(adminPassword ? { SEED_ADMIN_EMAIL: ADMIN_EMAIL, SEED_ADMIN_PASSWORD: adminPassword } : {}),
  ...(DEMO ? { SEED_DEMO: "true" } : {}),
};
for (const k of ["RESEND_API_KEY", "SMTP_URL", "EMAIL_FROM", "MP_ACCESS_TOKEN", "MP_WEBHOOK_SECRET", "META_ACCESS_TOKEN", "META_APP_SECRET", "META_VERIFY_TOKEN", "META_CAPI_TOKEN", "SEED_SELLER_EMAIL", "SEED_SELLER_PASSWORD"]) {
  if (process.env[k]) vars[k] = process.env[k];
}
for (const [key, value] of Object.entries(vars)) {
  await vercel("POST", `/v10/projects/${project.id}/env?upsert=true`, { key, value, type: "encrypted", target: ["production", "preview"] });
  console.log(`  ${key}`);
}

// ── 4. Deploy ───────────────────────────────────────────────────
step("Desplegando (la CLI de Vercel compila, migra y siembra la base)");
const cli = ["--yes", "vercel@latest"];
const common = ["--token", VERCEL_TOKEN, ...(VERCEL_TEAM_ID ? ["--scope", VERCEL_TEAM_ID] : [])];
execFileSync("npx", [...cli, "link", "--yes", "--project", NAME, ...common], { cwd: ROOT, stdio: "inherit" });
execFileSync("npx", [...cli, "deploy", "--prod", "--yes", ...common], { cwd: ROOT, stdio: "inherit" });

// ── 5. Dominio ──────────────────────────────────────────────────
if (DOMAIN) {
  step(`Dominio ${DOMAIN}`);
  try {
    await vercel("POST", `/v10/projects/${project.id}/domains`, { name: DOMAIN });
  } catch (e) {
    if (!String(e.message).includes("already")) throw e;
  }
  console.log(`  Agregá en tu DNS (Cloudflare): CNAME ${DOMAIN.split(".")[0]} → cname.vercel-dns.com (proxy desactivado / nube gris)`);
}

console.log(`\n✔ Listo: ${APP_URL}`);
console.log(`  Panel: ${APP_URL}/ingresar`);
if (adminPassword) console.log(`  Admin inicial: ${ADMIN_EMAIL} / ${adminPassword}  ← guardala y cambiala al ingresar`);
if (DEMO) console.log("  Ambiente de prueba: admin@demo.com, vendedor1@demo.com, vendedor2@demo.com, cliente@demo.com — contraseña Demo1234");
