import { decodeRouteParam } from "@/common";
import { ConversationRoute } from "@/components/gemini/routes/conversationRoute";

interface ConversationPageProps {
  params: Promise<{ conversationId: string }>;
}

export default async function ConversationPage({
  params,
}: ConversationPageProps) {
  const { conversationId } = await params;

  return <ConversationRoute conversationId={decodeRouteParam(conversationId)} />;
}
