import { edenTreaty } from "@elysiajs/eden/treaty";
import type { EdenTreaty } from "@elysiajs/eden/treaty";
import type { App } from "@satyaki/api";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export const api: EdenTreaty.Create<App> = edenTreaty<App>(apiUrl);
