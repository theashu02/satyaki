import { app } from "./app.js";

export { app, eventHub } from "./app.js";
export type { App } from "./app.js";

if (import.meta.main) {
  const port = Number(Bun.env.PORT ?? "4000");

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError("PORT must be an integer between 1 and 65535");
  }

  app.listen(port);
  console.info(`API listening on http://localhost:${port}`);
}
