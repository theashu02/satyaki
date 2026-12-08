import { Elysia, sse } from "elysia";
import { isMockStreamEnabled } from "../../shared/config.js";
import { CompareBodySchema } from "./compare.schema.js";
import { streamCompare } from "./compare.service.js";

export const compareRoutes = new Elysia({
  name: "module:compare",
  prefix: "/compare",
}).post(
  "/",
  ({ body, request }) =>
    (async function* () {
      for await (const event of streamCompare({
        input: body,
        signal: request.signal,
        isMock: isMockStreamEnabled(),
      })) {
        yield sse({ event: event.event, data: event.data });
      }
    })(),
  {
    body: CompareBodySchema,
  },
);
