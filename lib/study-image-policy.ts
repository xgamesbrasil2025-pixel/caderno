// Shared limits: leave room for multipart headers under Vercel's 4.5 MB body limit.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_ORIGINAL_BYTES = 32 * 1024 * 1024;
export const MAX_REMOTE_IMAGE_BYTES = 12 * 1024 * 1024;
export const TARGET_IMAGE_BYTES = 280 * 1024;
export const MAX_IMAGE_EDGE = 3200;
export const MAX_IMAGE_PIXELS = 60_000_000;
export const IMAGE_QUALITIES = [0.92, 0.88, 0.84] as const;
export const STUDY_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

// Keep animations intact instead of flattening them to one canvas frame.
export function hasAnimationHeader(bytes: Uint8Array, type: string) {
  if (type === "image/gif") return true;
  const text = (offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  if (type === "image/webp") {
    return text(12, 4) === "VP8X" && Boolean(bytes[20] & 0x02);
  }
  if (type === "image/png") {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let i = 8; i + 12 <= bytes.length;) {
      const length = view.getUint32(i);
      const tag = text(i + 4, 4);
      if (tag === "acTL") return true;
      if (tag === "IDAT" || length > bytes.length - i - 12) break;
      i += length + 12;
    }
  }
  if (type === "image/avif") return text(4, 4) === "ftyp" && text(8, Math.min(56, bytes.length - 8)).includes("avis");
  return false;
}

export function imageSizeLabel(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
