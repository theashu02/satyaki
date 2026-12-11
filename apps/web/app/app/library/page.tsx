import type { Metadata } from "next";
import { LibraryView } from "@/components/gemini/views/libraryView";

export const metadata: Metadata = {
  title: "Library · Satyaki",
  description: "Canvas documents, code prototypes, and generated visuals.",
};

export default function AppLibraryPage() {
  return <LibraryView mode="library" />;
}
