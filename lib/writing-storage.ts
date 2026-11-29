import "server-only";

import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

type ManuscriptMetadata = { userId: string; essayId: string; contentType: string; originalName: string };

const dataDirectory = path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || path.join(process.cwd(), "data"));
const manuscriptDirectory = path.join(dataDirectory, "writing-manuscripts");
const bodyFile = (id: string) => path.join(manuscriptDirectory, `${id}.bin`);
const metadataFile = (id: string) => path.join(manuscriptDirectory, `${id}.json`);

export async function saveWritingManuscript(id: string, bytes: Uint8Array, metadata: ManuscriptMetadata) {
  await mkdir(manuscriptDirectory, { recursive: true });
  await Promise.all([writeFile(bodyFile(id), bytes), writeFile(metadataFile(id), JSON.stringify(metadata), "utf8")]);
}

export async function readWritingManuscript(id: string) {
  try {
    const [body, rawMetadata, details] = await Promise.all([readFile(bodyFile(id)), readFile(metadataFile(id), "utf8"), stat(bodyFile(id))]);
    return { body, metadata: JSON.parse(rawMetadata) as ManuscriptMetadata, etag: `W/\"${details.size}-${Math.round(details.mtimeMs)}\"` };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function deleteWritingManuscript(id: string) {
  await Promise.all([rm(bodyFile(id), { force: true }), rm(metadataFile(id), { force: true })]);
}
