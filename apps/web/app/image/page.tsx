import type { Metadata } from "next";
import { GeminiWorkspace } from "@/components/gemini/geminiWorkspace";

export const metadata: Metadata = {
  title: "Images · Satyaki",
  description: "Create images in the Satyaki chat workspace.",
};

export default function ImagePage() {
  return <GeminiWorkspace routeMode="image" />;
}
