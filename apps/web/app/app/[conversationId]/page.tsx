import { GeminiWorkspace } from "@/components/gemini/geminiWorkspace";

interface ConversationPageProps {
  params: Promise<{ conversationId: string }>;
}

export default async function ConversationPage({
  params,
}: ConversationPageProps) {
  const { conversationId } = await params;

  return (
    <GeminiWorkspace
      routeMode="conversation"
      routeConversationId={decodeURIComponent(conversationId)}
    />
  );
}

