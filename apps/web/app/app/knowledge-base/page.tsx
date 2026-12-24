import type { Metadata } from "next";
import { KnowledgeBaseListView } from "@/components/gemini/knowledge-base";

export const metadata: Metadata = {
  title: "Knowledge Base · Satyaki",
  description: "Manage your knowledge bases and source collections.",
};

export default function AppKnowledgeBasePage() {
  return <KnowledgeBaseListView />;
}
