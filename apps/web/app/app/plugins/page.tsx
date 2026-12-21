import type { Metadata } from "next";
import { PluginsView } from "@/components/gemini/views/pluginsView";

export const metadata: Metadata = {
  title: "Plugins · Satyaki",
  description: "Connect and manage MCP connectors for your workspace.",
};

export default function AppPluginsPage() {
  return <PluginsView />;
}
