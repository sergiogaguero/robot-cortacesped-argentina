import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_ROLES, PANEL_ROLES, SESSION_COOKIE, sessionCookieOptions, shouldRenewSession, signSession, verifySession } from "@/lib/session-token";

/** Protección por rol de las secciones privadas (se revalida también en cada página). */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  const needs = pathname.startsWith("/admin") ? ADMIN_ROLES : pathname.startsWith("/panel") ? PANEL_ROLES : null;
  if (needs) {
    if (!session) {
      const url = new URL("/ingresar", req.url);
      url.searchParams.set("next", pathname + req.nextUrl.search);
      return NextResponse.redirect(url);
    }
    if (!needs.includes(session.role)) return NextResponse.redirect(new URL("/", req.url));
  }
  if (pathname.startsWith("/cuenta") && !pathname.startsWith("/cuenta/ingresar") && !pathname.startsWith("/cuenta/registro") && !session) {
    return NextResponse.redirect(new URL("/cuenta/ingresar", req.url));
  }
  const res = NextResponse.next();
  // El equipo no tiene que volver a ingresar mientras use el panel (si no, un aviso del celular abriría el login).
  // Solo en navegaciones (GET, sin precarga), para no pisar una salida que esté en curso.
  const navigation = req.method === "GET" && !req.headers.has("next-router-prefetch");
  if (needs && session && navigation && shouldRenewSession(session.issuedAt, Math.floor(Date.now() / 1000))) {
    const { issuedAt: _, ...payload } = session;
    res.cookies.set(SESSION_COOKIE, await signSession(payload), sessionCookieOptions());
  }
  return res;
}

export const config = { matcher: ["/admin/:path*", "/panel/:path*", "/cuenta/:path*"] };
