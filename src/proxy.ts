import { NextResponse, type NextRequest } from "next/server";

// Gerbang ringan (konvensi "proxy" Next.js 16): redirect ke /login bila tidak ada
// cookie sesi. Validasi sesi & role sesungguhnya tetap dilakukan server-side
// di layout/server action/route handler.
export function proxy(req: NextRequest) {
  const hasSession = req.cookies.has("ps_session");
  if (!hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*"],
};