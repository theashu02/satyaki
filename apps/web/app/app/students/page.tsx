import type { Metadata } from "next";
import { LibraryView } from "@/components/gemini/views/libraryView";

export const metadata: Metadata = {
  title: "Students · Satyaki",
  description: "Guided Learning sessions, study guides, and exam prep.",
};

export default function AppStudentsPage() {
  return <LibraryView mode="students" />;
}
