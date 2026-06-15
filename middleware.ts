import { NextRequest, NextResponse } from "next/server";

// Гейт по общему паролю. Включается только если задан APP_PASSWORD
// (в проде через .env). Локально без пароля — приложение открыто.
export function middleware(req: NextRequest) {
  if (!process.env.APP_PASSWORD) return NextResponse.next();

  const token = req.cookies.get("auth")?.value;
  if (token && token === process.env.AUTH_TOKEN) return NextResponse.next();

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return new NextResponse(JSON.stringify({ error: "Не авторизовано." }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|login|api/login).*)"],
};
