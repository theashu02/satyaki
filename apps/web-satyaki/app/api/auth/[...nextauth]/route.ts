import { NextResponse, type NextRequest } from "next/server";
import { handlers } from "@/auth";
import { extractClientIp } from "@/lib/authSecurity";
import { createRateLimiter } from "@/lib/rateLimit";

const limiter = createRateLimiter({
  prefix: "auth-api",
  maxRequests: 30,
  windowMs: 15 * 60 * 1000,
});

function withRateLimit(handler: (request: NextRequest) => Promise<Response>) {
  return async (request: NextRequest) => {
    const { allowed, retryAfterSeconds } = await limiter(
      `${request.method}:${extractClientIp(request.headers)}`,
    );
    if (allowed) return handler(request);

    const headers = { "Retry-After": String(retryAfterSeconds) };
    if (request.headers.get("accept")?.includes("text/html")) {
      const url = new URL("/auth/login?error=RateLimited", request.url);
      return NextResponse.redirect(url, { headers });
    }
    return NextResponse.json(
      { error: "Too many authentication attempts." },
      { status: 429, headers },
    );
  };
}

export const GET = withRateLimit(handlers.GET);
export const POST = withRateLimit(handlers.POST);
