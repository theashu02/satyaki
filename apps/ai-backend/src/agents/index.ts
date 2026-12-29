import { Mastra } from "@mastra/core";
import { getMongoStore } from "../db";
import { logger } from "../logger";
import { chatAgent } from "./chat.agent";

let mastra: Mastra | null = null;

export function getChatAgent() {
  mastra ??= new Mastra({ agents: { chatAgent }, storage: getMongoStore(), logger });
  return mastra.getAgent("chatAgent");
}
