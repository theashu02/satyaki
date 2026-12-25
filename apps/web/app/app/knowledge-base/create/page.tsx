import type { Metadata } from "next";
import { KnowledgeBaseCreateView } from "@/components/gemini/knowledge-base";

export const metadata: Metadata = {
  title: "Create Knowledge Base · Satyaki",
  description: "Create a new knowledge base to organize ideas or study.",
};

export default function AppKnowledgeBaseCreatePage() {
  return <KnowledgeBaseCreateView />;
}
