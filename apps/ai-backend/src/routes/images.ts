import { Elysia, t } from "elysia";
import { resolveSession } from "../config/mock-user";
import { BadRequestError } from "../lib/utils";
import { uploadUserImage } from "../tools/image";

export const imageRoutes = new Elysia({ prefix: "/api/images" }).post(
  "/upload",
  async ({ body, set }) => {
    try {
      const bytes = new Uint8Array(await body.file.arrayBuffer());
      return await uploadUserImage({
        bytes,
        session: resolveSession(body),
      });
    } catch (error) {
      if (error instanceof BadRequestError) {
        set.status = 400;
        return { error: error.message };
      }
      set.status = 502;
      return { error: "Image upload failed" };
    }
  },
  {
    body: t.Object({
      file: t.File({ maxSize: "10m" }),
      threadId: t.Optional(t.String({ minLength: 1 })),
      userId: t.Optional(t.String({ minLength: 1 })),
    }),
  },
);
