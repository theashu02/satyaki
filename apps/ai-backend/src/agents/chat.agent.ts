import { Agent } from "@mastra/core/agent";
import { AGENT_PROMPTS } from "../config/descriptions";
import { getMemory } from "../db";
import { getChatModel, getFastModel } from "../llm";
import { tools } from "../tools";

export const FAST_WRAPUP_KEY = "fastWrapup";

export const chatAgent = new Agent({
  id: "chat",
  name: "Chat Agent",
  description: AGENT_PROMPTS.chat.description,
  instructions: AGENT_PROMPTS.chat.instructions,
  model: ({ requestContext }) =>
    requestContext?.get(FAST_WRAPUP_KEY)
      ? getFastModel({ reasoning: { enabled: false, exclude: true, effort: "minimal" } })
      : getChatModel(),
  memory: () => getMemory(),
  tools,
});
