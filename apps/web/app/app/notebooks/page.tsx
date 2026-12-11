import type { Metadata } from "next";
import { LibraryView } from "@/components/gemini/views/libraryView";

export const metadata: Metadata = {
  title: "Notebooks · Satyaki",
  description: "Structured research notebooks and multi-source notes.",
};

export default function AppNotebooksPage() {
  return <LibraryView mode="notebooks" />;
}
