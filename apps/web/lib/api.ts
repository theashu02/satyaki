import { treaty } from "@elysiajs/eden";
import type { Treaty } from "@elysiajs/eden";
import type { App } from "@satyaki/api";

export const api: Treaty.Create<App> = treaty<App>(
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000",
  {
    fetch: { credentials: "include" },
    throwHttpError: true,
  },
);
