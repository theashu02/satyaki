import type { Metadata } from "next";
import { ImageStudioWorkspace } from "@/components/images/imageStudioWorkspace";

export const metadata: Metadata = {
  title: "Images · Google Gemini",
  description:
    "Create, edit, and refine images interactively in Gemini Image Studio.",
};

export default function ImageStudioPage() {
  return <ImageStudioWorkspace />;
}
