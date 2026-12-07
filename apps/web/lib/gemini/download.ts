/**
 * Triggers a browser file download from an in-memory string/blob and schedules
 * URL revocation so object URLs do not leak across interactions.
 */
const pendingDownloads = new Map<string, number>();

export function revokePendingDownloads(): void {
  if (typeof window === "undefined") return;
  for (const [url, timerId] of pendingDownloads) {
    window.clearTimeout(timerId);
    URL.revokeObjectURL(url);
  }
  pendingDownloads.clear();
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = "text/plain;charset=utf-8",
): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  const timerId = window.setTimeout(() => {
    pendingDownloads.delete(url);
    URL.revokeObjectURL(url);
  }, 1500);
  pendingDownloads.set(url, timerId);
}
