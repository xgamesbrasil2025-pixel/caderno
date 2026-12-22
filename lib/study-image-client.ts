import { hasAnimationHeader, IMAGE_QUALITIES, MAX_IMAGE_EDGE, MAX_IMAGE_PIXELS, MAX_ORIGINAL_BYTES, MAX_UPLOAD_BYTES, STUDY_IMAGE_TYPES, TARGET_IMAGE_BYTES } from "./study-image-policy";

function canvasWebp(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
}

// Compress in the browser before upload, so even a large phone photo can fit
// beneath the server limit. Never upscale, force a tiny target, or save a larger copy.
export async function compressStudyImage(file: File): Promise<File> {
  if (!STUDY_IMAGE_TYPES.has(file.type) || file.size < 1) throw new Error("Escolha uma imagem JPG, PNG, WEBP, GIF ou AVIF.");
  if (file.size > MAX_ORIGINAL_BYTES) throw new Error("Escolha uma foto de até 32 MB para otimização.");
  const header = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  if (hasAnimationHeader(header, file.type) || file.size <= TARGET_IMAGE_BYTES) {
    if (file.size > MAX_UPLOAD_BYTES) throw new Error("A imagem animada deve ter no máximo 4 MB para manter a animação.");
    return file;
  }

  const url = URL.createObjectURL(file);
  let canvas: HTMLCanvasElement | undefined;
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Não foi possível abrir a imagem."));
      image.src = url;
    });
    const width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height || width * height > MAX_IMAGE_PIXELS) throw new Error("A resolução da imagem é muito alta. Use uma foto de até 60 megapixels.");
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height));
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Seu navegador não conseguiu otimizar a imagem.");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let best: Blob | null = null;
    for (const quality of IMAGE_QUALITIES) {
      const candidate = await canvasWebp(canvas, quality);
      if (!candidate || candidate.type !== "image/webp" || !candidate.size) break;
      if (!best || candidate.size < best.size) best = candidate;
      if (candidate.size <= TARGET_IMAGE_BYTES) break;
    }
    if (best && (best.size <= file.size * 0.9 || file.size > MAX_UPLOAD_BYTES) && best.size <= MAX_UPLOAD_BYTES) {
      return new File([best], `${file.name.replace(/\.[^.]+$/, "") || "imagem"}.webp`, { type: "image/webp", lastModified: file.lastModified });
    }
    if (file.size <= MAX_UPLOAD_BYTES) return file;
    throw new Error("A imagem ainda é maior que 4 MB depois da otimização. Recorte as margens ou use uma foto menor.");
  } catch (error) {
    // A compatible, small original is preferable to losing an upload if canvas fails.
    if (file.size <= MAX_UPLOAD_BYTES) return file;
    throw error;
  } finally {
    URL.revokeObjectURL(url);
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}
