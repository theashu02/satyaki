import type { Metadata } from "next";
import { GemsView } from "@/components/gemini/views/gemsView";

export const metadata: Metadata = {
  title: "Gems · Satyaki",
  description: "Customize specialized AI personas for repeat tasks.",
};

export default function AppGemsPage() {
  return <GemsView />;
}
