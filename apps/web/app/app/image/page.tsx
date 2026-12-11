import type { Metadata } from "next";
import { ImageStudioRoute } from "@/components/gemini/routes/imageStudioRoute";

export const metadata: Metadata = {
  title: "Images · Satyaki",
  description: "Create images in the Satyaki chat workspace.",
};

export default function AppImagePage() {
  return <ImageStudioRoute />;
}
