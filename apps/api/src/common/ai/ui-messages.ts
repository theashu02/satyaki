import { t } from "elysia";
import { isTextUIPart, type UIMessage } from "@satyaki/ai";

export const UIMessagePartSchema = t.Object(
  { type: t.String({ minLength: 1 }) },
  { additionalProperties: true },
);

export const UIMessageSchema = t.Object(
  {
    id: t.String({ minLength: 1 }),
    role: t.Union([
      t.Literal("user"),
      t.Literal("assistant"),
      t.Literal("system"),
    ]),
    parts: t.Array(UIMessagePartSchema),
  },
  { additionalProperties: true },
);

export function extractLatestUserText(messages: readonly UIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg?.role !== "user") continue;
    const text = msg.parts
      .filter(isTextUIPart)
      .map((part) => part.text.trim())
      .filter(Boolean)
      .join("\n");
    if (text) return text;
  }
  return "";
}
