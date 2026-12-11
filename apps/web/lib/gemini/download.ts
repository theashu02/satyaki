/**
 * Triggers browser file downloads from Blobs/strings and tracks pending object URLs
 * so they can be revoked deterministically on timeout or store disposal.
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

export function downloadBlobFile(filename: string, blob: Blob): void {
  if (typeof window === "undefined") return;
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

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = "text/plain;charset=utf-8",
): void {
  downloadBlobFile(filename, new Blob([content], { type: mimeType }));
}

export async function convertImageBlobToPng(blob: Blob): Promise<Blob> {
  if (blob.type === "image/png") {
    return blob;
  }

  const objectUrl = URL.createObjectURL(blob);
  const imgElement = new window.Image();
  const canvasElement = document.createElement("canvas");
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      imgElement.crossOrigin = "anonymous";
      imgElement.onload = () => resolve(imgElement);
      imgElement.onerror = () => reject(new Error("Image decode failed"));
      imgElement.src = objectUrl;
    });

    canvasElement.width = img.naturalWidth;
    canvasElement.height = img.naturalHeight;
    const context = canvasElement.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D context is unavailable");
    }

    context.drawImage(img, 0, 0);
    return await new Promise<Blob>((resolve, reject) => {
      canvasElement.toBlob(
        (png) =>
          png ? resolve(png) : reject(new Error("PNG conversion failed")),
        "image/png",
      );
    });
  } finally {
    imgElement.onload = null;
    imgElement.onerror = null;
    imgElement.src = "";
    canvasElement.width = 0;
    canvasElement.height = 0;
    URL.revokeObjectURL(objectUrl);
  }
}
