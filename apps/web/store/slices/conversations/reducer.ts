import { INITIAL_DEMO_CONVERSATIONS } from "@/common/config/demoConversations";
import { DEFAULT_GEMS } from "@/common/config/gems";
import type {
  GeminiConversation,
  GeminiGem,
  GeminiSettings,
} from "@/common/types";
import { normalizeConversations } from "./adapters";
import { conversationsSliceReducer, initialConversationsState } from "./slice";
import type { ConversationsState } from "./types";

export default function conversationsReducer(
  state: ConversationsState | undefined,
  action: Parameters<typeof conversationsSliceReducer>[1],
): ConversationsState {
  if (
    state &&
    (!Array.isArray(state.order) || !state.byId || !state.messagesById)
  ) {
    const legacy = state as unknown as {
      items?: GeminiConversation[];
      gems?: GeminiGem[];
      settings?: GeminiSettings;
      hydrated?: boolean;
    };
    const migrated = normalizeConversations(
      Array.isArray(legacy.items) ? legacy.items : INITIAL_DEMO_CONVERSATIONS,
    );
    return conversationsSliceReducer(
      {
        order: migrated.order,
        byId: migrated.byId,
        messagesById: migrated.messagesById,
        gems: Array.isArray(legacy.gems) ? legacy.gems : [...DEFAULT_GEMS],
        settings: legacy.settings ?? initialConversationsState.settings,
        hydrated: Boolean(legacy.hydrated),
      },
      action,
    );
  }
  return conversationsSliceReducer(state, action);
}
