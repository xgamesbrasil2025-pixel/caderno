import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { and, eq, like } from "drizzle-orm";
import { getDb } from "@/db";
import { summaries } from "@/db/schema";
import { AuthError, authErrorResponse, requireSameOrigin, requireUser } from "@/lib/auth";
import { deleteSummaryImage, readSummaryImage, saveSummaryImage } from "@/lib/image-storage";

import { MAX_UPLOAD_BYTES as MAX_IMAGE_BYTES, MAX_REMOTE_IMAGE_BYTES } from "@/lib/study-image-policy";
import { prepareStoredImage } from "@/lib/study-image-server";
const MAX_REMOTE_REDIRECTS = 3;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);
const IMAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function imageId(request: Request) {
  const id = new URL(request.url).searchParams.get("id") || "";
  return IMAGE_ID.test(id) ? id : null;
}

function privateIpv4(address: string) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19));
}

function privateAddress(address: string) {
  const normalized = address.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice(7);
    return isIP(mapped) !== 4 || privateIpv4(mapped);
  }
  if (isIP(normalized) === 4) return privateIpv4(normalized);
  if (isIP(normalized) !== 6) return true;
  return normalized === "::" || normalized === "::1" || normalized.startsWith("fc") || normalized.startsWith("fd")
    || /^fe[89ab]/.test(normalized) || normalized.startsWith("ff") || normalized.startsWith("2001:db8:");
}

async function validateRemoteUrl(rawUrl: string) {
  let url: URL;
  try { url = new URL(rawUrl); }
  catch { throw new AuthError(400, "O endereço da imagem copiada é inválido."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new AuthError(400, "Use uma imagem pública com endereço HTTP ou HTTPS.");
  const hostname = url.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local") || hostname.endsWith(".internal") || hostname.endsWith(".home.arpa")) {
    throw new AuthError(400, "Esse endereço de imagem não é público.");
  }
  let addresses: Array<{ address: string; family: number }>;
  try { addresses = await lookup(hostname.replace(/^\[|\]$/g, ""), { all: true, verbatim: true }); }
  catch { throw new AuthError(400, "Não foi possível localizar a imagem copiada."); }
  if (!addresses.length || addresses.some((entry) => privateAddress(entry.address))) throw new AuthError(400, "Esse endereço de imagem não é público.");
  return url;
}

function detectedImageType(bytes: Uint8Array) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 6 && String.fromCharCode(...bytes.slice(0, 6)).startsWith("GIF8")) return "image/gif";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 12)).includes("ftypavif")) return "image/avif";
  return "";
}

async function downloadRemoteImage(rawUrl: string) {
  let url = await validateRemoteUrl(rawUrl);
  for (let redirect = 0; redirect <= MAX_REMOTE_REDIRECTS; redirect += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
        headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif", "User-Agent": "Caderno-PMBA/1.0" },
      });
    } catch {
      throw new AuthError(400, "O site de origem não permitiu baixar a imagem. Tente copiar a própria imagem ou use o botão de upload.");
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirect === MAX_REMOTE_REDIRECTS) throw new AuthError(400, "A imagem possui redirecionamentos demais.");
      url = await validateRemoteUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok || !response.body) throw new AuthError(400, "O site de origem não permitiu baixar a imagem. Tente copiar a própria imagem ou use o botão de upload.");
    const declaredLength = Number(response.headers.get("content-length") || 0);
    if (declaredLength > MAX_REMOTE_IMAGE_BYTES) throw new AuthError(400, "A imagem online deve ter no máximo 12 MB.");
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REMOTE_IMAGE_BYTES) {
        await reader.cancel();
        throw new AuthError(400, "A imagem online deve ter no máximo 12 MB.");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const headerType = (response.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase();
    const contentType = IMAGE_TYPES.has(headerType) ? headerType : detectedImageType(bytes);
    if (!contentType || !IMAGE_TYPES.has(contentType)) throw new AuthError(400, "O conteúdo copiado não é uma imagem compatível.");
    return { bytes, contentType };
  }
  throw new AuthError(400, "Não foi possível importar a imagem copiada.");
}

async function canAccessImage(userId: string, id: string, ownerId?: string) {
  if (ownerId) return ownerId === userId;
  const db = await getDb();
  const [owner] = await db.select({ id: summaries.id }).from(summaries).where(and(
    eq(summaries.userId, userId),
    like(summaries.contentHtml, `%${id}%`),
  )).limit(1);
  return Boolean(owner);
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const id = imageId(request);
    if (!id) throw new AuthError(400, "Imagem inválida.");
    const object = await readSummaryImage(id);
    if (!object || !(await canAccessImage(user.id, id, object.metadata.userId))) throw new AuthError(404, "Imagem não encontrada.");
    return new Response(object.body, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": object.metadata.contentType || "application/octet-stream",
        "ETag": object.etag,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AuthError) return authErrorResponse(error);
    return Response.json({ error: "Não foi possível carregar a imagem." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request);
    const requestType = (request.headers.get("content-type") || "").toLowerCase();
    let bytes: Uint8Array;
    let contentType: string;
    let topicId: string;
    let summaryId: string;
    let browserPrepared = false;
    if (requestType.includes("application/json")) {
      const body = await request.json() as Record<string, unknown>;
      const remote = await downloadRemoteImage(String(body.sourceUrl || "").slice(0, 4000));
      bytes = remote.bytes;
      contentType = remote.contentType;
      topicId = String(body.topicId || "").slice(0, 80);
      summaryId = String(body.summaryId || "").slice(0, 80);
    } else {
      const form = await request.formData();
      const file = form.get("image");
      if (!(file instanceof File) || !IMAGE_TYPES.has(file.type)) throw new AuthError(400, "Envie uma imagem JPG, PNG, WEBP, GIF ou AVIF.");
      if (file.size < 1 || file.size > MAX_IMAGE_BYTES) throw new AuthError(400, "A imagem deve ter no máximo 4 MB.");
      bytes = new Uint8Array(await file.arrayBuffer());
      contentType = file.type;
      browserPrepared = form.get("browserPrepared") === "1";
      topicId = String(form.get("topicId") || "").slice(0, 80);
      summaryId = String(form.get("summaryId") || "").slice(0, 80);
    }
    const processed = await prepareStoredImage(bytes, contentType, browserPrepared);
    const id = crypto.randomUUID();
    await saveSummaryImage(id, processed.bytes, {
      userId: user.id,
      topicId,
      summaryId,
      contentType: processed.contentType,
    });
    return Response.json({ id, size: processed.bytes.length, url: `/api/summary-images?id=${encodeURIComponent(id)}` });
  } catch (error) {
    if (error instanceof AuthError) return authErrorResponse(error);
    return Response.json({ error: "Não foi possível enviar a imagem agora." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request);
    const id = imageId(request);
    if (!id) throw new AuthError(400, "Imagem inválida.");
    const object = await readSummaryImage(id);
    if (!object || !(await canAccessImage(user.id, id, object.metadata.userId))) throw new AuthError(404, "Imagem não encontrada.");
    await deleteSummaryImage(id);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) return authErrorResponse(error);
    return Response.json({ error: "Não foi possível excluir a imagem agora." }, { status: 503 });
  }
}
