export async function downloadCanvasPng(
  canvas: HTMLCanvasElement,
  filename: string
): Promise<"shared" | "downloaded" | "opened"> {
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), "image/png", 1.0);
    } catch {
      resolve(null);
    }
  });

  if (!blob) {
    throw new Error("Nie udało się wygenerować pliku PNG.");
  }

  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  // Na iPhone Safari Web Share API zapisuje PNG bezpośrednio do Zdjęć / Plików
  if (isIOS && typeof navigator !== "undefined" && "share" in navigator) {
    try {
      const file = new File([blob], filename, { type: "image/png" });
      if ((navigator as any).canShare?.({ files: [file] })) {
        await (navigator as any).share({
          files: [file],
          title: filename.replace(/\.png$/i, ""),
        });
        return "shared";
      }
    } catch (err: any) {
      if (err?.name === "AbortError") return "shared";
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 15000);
    return "downloaded";
  } catch {
    window.open(url, "_blank", "noopener");
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    return "opened";
  }
}