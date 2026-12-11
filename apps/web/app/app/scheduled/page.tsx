import type { Metadata } from "next";
import { LibraryView } from "@/components/gemini/views/libraryView";

export const metadata: Metadata = {
  title: "Scheduled · Satyaki",
  description: "Automated tasks and recurring workflow digests.",
};

export default function AppScheduledPage() {
  return <LibraryView mode="scheduled" />;
}
