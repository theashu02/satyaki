import type { Metadata } from "next";
import { decodeRouteParam } from "@/common";
import { PluginDetailRoute } from "@/components/gemini/routes/pluginDetailRoute";

interface PluginPageProps {
  params: Promise<{ pluginId: string }>;
}

export async function generateMetadata({
  params,
}: PluginPageProps): Promise<Metadata> {
  const { pluginId } = await params;
  const decoded = decodeRouteParam(pluginId);
  const label = decoded.charAt(0).toUpperCase() + decoded.slice(1);
  return {
    title: `${label} · Plugins · Satyaki`,
    description: `Connect and manage the ${label} MCP connector in Satyaki.`,
  };
}

export default async function AppPluginDetailPage({ params }: PluginPageProps) {
  const { pluginId } = await params;
  return <PluginDetailRoute pluginId={decodeRouteParam(pluginId)} />;
}
