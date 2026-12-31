import { NextResponse } from "next/server";
import { NO_STORE_CACHE_CONTROL } from "@/lib/authSecurity";
import { getCurrentSession } from "@/lib/authSession";

export async function GET() {
  const session = await getCurrentSession();
  const headers = { "Cache-Control": NO_STORE_CACHE_CONTROL };

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }
  return NextResponse.json({ user: session.user }, { headers });
}
