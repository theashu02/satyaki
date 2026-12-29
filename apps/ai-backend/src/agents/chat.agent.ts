import { Agent } from "@mastra/core/agent";
import { AGENT_PROMPTS } from "../config/descriptions";
import { getMemory } from "../db";
import { getChatModel } from "../llm";
import { tools } from "../tools";

export const chatAgent = new Agent({
  id: "chat",
  name: "Chat Agent",
  description: AGENT_PROMPTS.chat.description,
  instructions: AGENT_PROMPTS.chat.instructions,
  model: () => getChatModel(),
  memory: () => getMemory(),
  tools,
});
