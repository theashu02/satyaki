import { NextResponse, type NextRequest } from "next/server";
import {
  hasSessionCookie,
  NO_STORE_CACHE_CONTROL,
  sanitizeRelativeCallbackUrl,
} from "@/lib/authSecurity";

export function proxy(request: NextRequest) {
  if (hasSessionCookie(request.cookies)) {
    return NextResponse.next();
  }

  const requestedPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  const loginUrl = new URL("/auth/login", request.url);
  loginUrl.searchParams.set("callbackUrl", sanitizeRelativeCallbackUrl(requestedPath));

  const response = NextResponse.redirect(loginUrl);
  response.headers.set("Cache-Control", NO_STORE_CACHE_CONTROL);
  return response;
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
