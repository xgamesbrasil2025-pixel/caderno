import "server-only";

import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";

type StoredImageMetadata = {
  userId: string;
  topicId: string;
  summaryId: string;
  contentType: string;
};

const dataDirectory = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || path.join(process.cwd(), "data"));
const imageDirectory = path.join(dataDirectory, "summary-images");

function useCloudStorage() {
  return process.env.VERCEL === "1" || Boolean(process.env.TURSO_DATABASE_URL);
}

function imageBlobPath(id: string) {
  return `summary-images/${id}.bin`;
}

function metadataBlobPath(id: string) {
  return `summary-images/${id}.json`;
}

function imageFile(id: string) {
  return path.join(imageDirectory, `${id}.bin`);
}

function metadataFile(id: string) {
  return path.join(imageDirectory, `${id}.json`);
}

export async function saveSummaryImage(id: string, bytes: Uint8Array, metadata: StoredImageMetadata) {
  if (useCloudStorage()) {
    await put(imageBlobPath(id), Buffer.from(bytes), {
      access: "private",
      contentType: metadata.contentType,
      addRandomSuffix: false,
    });
    try {
      await put(metadataBlobPath(id), JSON.stringify(metadata), {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
      });
    } catch (error) {
      await del(imageBlobPath(id)).catch(() => undefined);
      throw error;
    }
    return;
  }
  await mkdir(imageDirectory, { recursive: true });
  await Promise.all([
    writeFile(imageFile(id), bytes),
    writeFile(metadataFile(id), JSON.stringify(metadata), "utf8"),
  ]);
}

export async function readSummaryImage(id: string) {
  if (useCloudStorage()) {
    const meta = await get(metadataBlobPath(id), { access: "private" });
    if (!meta || meta.statusCode !== 200) return null;
    const metadata = await new Response(meta.stream).json() as StoredImageMetadata;
    const image = await get(imageBlobPath(id), { access: "private" });
    if (!image || image.statusCode !== 200) return null;
    return { body: image.stream, metadata, etag: image.blob.etag };
  }
  try {
    const [body, metadataText, details] = await Promise.all([
      readFile(imageFile(id)),
      readFile(metadataFile(id), "utf8"),
      stat(imageFile(id)),
    ]);
    return {
      body,
      metadata: JSON.parse(metadataText) as StoredImageMetadata,
      etag: `W/\"${details.size}-${Math.round(details.mtimeMs)}\"`,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function deleteSummaryImage(id: string) {
  if (useCloudStorage()) {
    await del([imageBlobPath(id), metadataBlobPath(id)]);
    return;
  }
  await Promise.all([
    rm(imageFile(id), { force: true }),
    rm(metadataFile(id), { force: true }),
  ]);
}

export async function deleteSummaryImages(ids: string[]) {
  await Promise.all(ids.map((id) => deleteSummaryImage(id)));
}
