import type { Metadata } from "next";
import { ImageStudioRoute } from "@/components/gemini/routes/imageStudioRoute";
import { fetchInitialImageTemplates } from "@/lib/server/imageTemplates";

export const metadata: Metadata = {
  title: "Images · Satyaki",
  description: "Create images in the Satyaki chat workspace.",
};

export default async function AppImagePage() {
  const initialTemplates = await fetchInitialImageTemplates();
  return <ImageStudioRoute initialTemplates={initialTemplates} />;
}
