import { PluginsDirectorySkeleton } from "@/components/gemini/views/plugins/pluginsLoading";

export default function PluginsLoading() {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-16 sm:px-5 sm:pt-3">
      <div className="mx-auto w-full max-w-4xl">
        <PluginsDirectorySkeleton />
      </div>
    </div>
  );
}
