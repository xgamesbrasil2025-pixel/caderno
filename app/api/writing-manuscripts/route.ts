import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { writingEssays, writingManuscripts } from "@/db/schema";
import { AuthError, authErrorResponse, requireSameOrigin, requireUser } from "@/lib/auth";
import { deleteWritingManuscript, readWritingManuscript, saveWritingManuscript } from "@/lib/writing-storage";

import { MAX_UPLOAD_BYTES as MAX_IMAGE_BYTES } from "@/lib/study-image-policy";
import { prepareStoredImage } from "@/lib/study-image-server";
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const ID = /^[0-9a-f-]{36}$/i;

function errorResponse(error: unknown) {
  if (error instanceof AuthError) return authErrorResponse(error);
  console.error("Writing manuscript API failure", error);
  return Response.json({ error: "Não foi possível processar a página manuscrita." }, { status: 503 });
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!ID.test(id)) throw new AuthError(400, "Imagem inválida.");
    const db = await getDb();
    const [row] = await db.select().from(writingManuscripts).where(and(eq(writingManuscripts.fileId, id), eq(writingManuscripts.userId, user.id))).limit(1);
    const file = await readWritingManuscript(id);
    if (!row || !file || file.metadata.userId !== user.id) throw new AuthError(404, "Imagem não encontrada.");
    return new Response(file.body, { headers: { "Cache-Control": "private, no-store", "Content-Type": row.contentType, "ETag": file.etag, "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request);
    const form = await request.formData();
    const file = form.get("image");
    const essayId = String(form.get("essayId") || "").slice(0, 80);
    if (!(file instanceof File) || !IMAGE_TYPES.has(file.type)) throw new AuthError(400, "Envie uma imagem JPG, PNG, WEBP ou AVIF.");
    if (file.size < 1 || file.size > MAX_IMAGE_BYTES) throw new AuthError(400, "Cada página deve ter no máximo 4 MB.");
    const db = await getDb();
    const [essay] = await db.select().from(writingEssays).where(and(eq(writingEssays.id, essayId), eq(writingEssays.userId, user.id))).limit(1);
    if (!essay) throw new AuthError(404, "Crie a redação manuscrita antes de enviar as páginas.");
    const existing = await db.select().from(writingManuscripts).where(and(eq(writingManuscripts.essayId, essayId), eq(writingManuscripts.userId, user.id)));
    const id = crypto.randomUUID();
    const fileId = crypto.randomUUID();
    const timestamp = new Date().toISOString();
    const processed = await prepareStoredImage(new Uint8Array(await file.arrayBuffer()), file.type, form.get("browserPrepared") === "1");
    await saveWritingManuscript(fileId, processed.bytes, { userId: user.id, essayId, contentType: processed.contentType, originalName: file.name.slice(0, 240) });
    await db.insert(writingManuscripts).values({ id, userId: user.id, essayId, fileId, pageNumber: existing.length + 1, contentType: processed.contentType, transcription: "", uncertaintyNotes: "", confirmed: false, createdAt: timestamp, updatedAt: timestamp });
    return Response.json({ id, fileId, pageNumber: existing.length + 1, url: `/api/writing-manuscripts?id=${fileId}` }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request);
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!ID.test(id)) throw new AuthError(400, "Página inválida.");
    const db = await getDb();
    const [row] = await db.select().from(writingManuscripts).where(and(eq(writingManuscripts.id, id), eq(writingManuscripts.userId, user.id))).limit(1);
    if (!row) throw new AuthError(404, "Página não encontrada.");
    await db.delete(writingManuscripts).where(and(eq(writingManuscripts.id, id), eq(writingManuscripts.userId, user.id)));
    await deleteWritingManuscript(row.fileId);
    return Response.json({ ok: true });
  } catch (error) { return errorResponse(error); }
}
