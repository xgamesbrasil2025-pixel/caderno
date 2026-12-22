import "server-only";
import sharp, { type Metadata } from "sharp";
import { AuthError } from "./auth";
import { hasAnimationHeader, IMAGE_QUALITIES, MAX_IMAGE_EDGE, MAX_IMAGE_PIXELS, MAX_UPLOAD_BYTES, STUDY_IMAGE_TYPES, TARGET_IMAGE_BYTES } from "./study-image-policy";

const sharpOptions = { limitInputPixels: MAX_IMAGE_PIXELS, sequentialRead: true };

// Server fallback for images copied from a URL (no browser file available) and
// older clients. Fresh browser uploads are validated, not lossy-compressed twice.
export async function prepareStoredImage(bytes: Uint8Array, declaredType: string, browserPrepared = false) {
  if (!STUDY_IMAGE_TYPES.has(declaredType) || !bytes.length) throw new AuthError(400, "Imagem incompatível.");
  let metadata: Metadata;
  try { metadata = await sharp(bytes, sharpOptions).metadata(); }
  catch { throw new AuthError(400, "A imagem está inválida ou tem resolução muito alta."); }
  const contentType = metadata.format === "jpeg" ? "image/jpeg" : metadata.format === "png" ? "image/png" : metadata.format === "webp" ? "image/webp" : metadata.format === "gif" ? "image/gif" : metadata.format === "heif" && metadata.compression === "av1" ? "image/avif" : "";
  if (!contentType || !STUDY_IMAGE_TYPES.has(contentType)) throw new AuthError(400, "Imagem incompatível.");
  const animated = (metadata.pages || 1) > 1 || hasAnimationHeader(bytes.subarray(0, 65536), contentType);
  if (!metadata.width || !metadata.height || metadata.width * metadata.height > MAX_IMAGE_PIXELS) throw new AuthError(400, "A resolução da imagem é muito alta.");
  if (!browserPrepared && !animated && bytes.length > TARGET_IMAGE_BYTES) {
    let best: Buffer | undefined;
    try {
      const image = sharp(bytes, sharpOptions).autoOrient().resize({ width: MAX_IMAGE_EDGE, height: MAX_IMAGE_EDGE, fit: "inside", withoutEnlargement: true });
      for (const quality of IMAGE_QUALITIES) {
        const candidate = await image.clone().webp({ quality: Math.round(quality * 100), effort: 3, smartSubsample: true }).toBuffer();
        if (!best || candidate.length < best.length) best = candidate;
        if (candidate.length <= TARGET_IMAGE_BYTES) break;
      }
    } catch { /* Keep a valid original when the optimization is unsupported. */ }
    if (best && (best.length <= bytes.length * 0.9 || bytes.length > MAX_UPLOAD_BYTES) && best.length <= MAX_UPLOAD_BYTES) return { bytes: new Uint8Array(best), contentType: "image/webp" };
  }
  if (bytes.length > MAX_UPLOAD_BYTES) throw new AuthError(400, "A imagem deve ficar abaixo de 4 MB após a otimização.");
  return { bytes, contentType };
}
