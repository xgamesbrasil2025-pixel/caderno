import "server-only";

import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";

type ManuscriptMetadata = { userId: string; essayId: string; contentType: string; originalName: string };

const dataDirectory = path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || path.join(process.cwd(), "data"));
const manuscriptDirectory = path.join(dataDirectory, "writing-manuscripts");
const bodyFile = (id: string) => path.join(manuscriptDirectory, `${id}.bin`);
const metadataFile = (id: string) => path.join(manuscriptDirectory, `${id}.json`);

const useCloudStorage = () => process.env.VERCEL === "1" || Boolean(process.env.TURSO_DATABASE_URL);
const bodyBlob = (id: string) => `writing-manuscripts/${id}.bin`;
const metaBlob = (id: string) => `writing-manuscripts/${id}.json`;

export async function saveWritingManuscript(id: string, bytes: Uint8Array, metadata: ManuscriptMetadata) {
  if (useCloudStorage()) {
    await put(bodyBlob(id), Buffer.from(bytes), { access: "private", contentType: metadata.contentType, addRandomSuffix: false });
    try {
      await put(metaBlob(id), JSON.stringify(metadata), { access: "private", contentType: "application/json", addRandomSuffix: false });
    } catch (error) {
      await del(bodyBlob(id)).catch(() => undefined);
      throw error;
    }
    return;
  }
  await mkdir(manuscriptDirectory, { recursive: true });
  await Promise.all([writeFile(bodyFile(id), bytes), writeFile(metadataFile(id), JSON.stringify(metadata), "utf8")]);
}

export async function readWritingManuscript(id: string) {
  if (useCloudStorage()) {
    const meta = await get(metaBlob(id), { access: "private" });
    if (!meta || meta.statusCode !== 200) return null;
    const metadata = await new Response(meta.stream).json() as ManuscriptMetadata;
    const image = await get(bodyBlob(id), { access: "private" });
    if (!image || image.statusCode !== 200) return null;
    return { body: image.stream, metadata, etag: image.blob.etag };
  }
  try {
    const [body, rawMetadata, details] = await Promise.all([readFile(bodyFile(id)), readFile(metadataFile(id), "utf8"), stat(bodyFile(id))]);
    return { body, metadata: JSON.parse(rawMetadata) as ManuscriptMetadata, etag: `W/\"${details.size}-${Math.round(details.mtimeMs)}\"` };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function deleteWritingManuscript(id: string) {
  if (useCloudStorage()) {
    await del([bodyBlob(id), metaBlob(id)]);
    return;
  }
  await Promise.all([rm(bodyFile(id), { force: true }), rm(metadataFile(id), { force: true })]);
}
