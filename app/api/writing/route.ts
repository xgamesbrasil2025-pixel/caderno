import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  writingConversations, writingCorrections, writingErrors, writingEssayVersions, writingEssays, writingIntroductions,
  writingManuscripts, writingProgress, writingRepertoires, writingSimulations, writingSkeletons, writingThemes,
} from "@/db/schema";
import { AuthError, authErrorResponse, requireSameOrigin, requireUser } from "@/lib/auth";
import { getContestantProfileContext } from "@/lib/contestant-profile";
import {
  adaptWritingSkeleton, analyzeIntroductionPart, analyzeWritingTheme, assembleIntroduction, correctWritingEssay,
  professorWritingReply, rewriteWritingSection, transcribeWritingImage,
} from "@/lib/openai-writing";
import { OpenAIStudyError } from "@/lib/openai-study";
import { readWritingManuscript } from "@/lib/writing-storage";

const now = () => new Date().toISOString();
const safeText = (value: unknown, max = 20000) => typeof value === "string" ? value.replace(/\0/g, "").trim().slice(0, max) : "";
const safeBoolean = (value: unknown) => value === true;
const jsonText = (value: unknown, fallback: unknown, max = 30000) => {
  try { return JSON.stringify(value ?? fallback).slice(0, max); } catch { return JSON.stringify(fallback); }
};
const parseJson = <T,>(value: string, fallback: T): T => { try { return JSON.parse(value) as T; } catch { return fallback; } };

const starterThemes = [
  ["Violência doméstica e a proteção efetiva das vítimas", "Direitos e cidadania", "INTERMEDIÁRIO"],
  ["Desinformação digital e seus impactos na segurança pública", "Tecnologia e sociedade", "AVANÇADO"],
  ["O papel da educação na prevenção da violência", "Educação", "INTERMEDIÁRIO"],
  ["Desafios para a valorização dos profissionais de segurança pública", "Segurança pública", "AVANÇADO"],
  ["Cidadania e respeito à diversidade na sociedade brasileira", "Direitos humanos", "INICIANTE"],
] as const;

function requestError(error: unknown) {
  if (error instanceof AuthError) return authErrorResponse(error);
  if (error instanceof OpenAIStudyError) return Response.json({ error: error.publicMessage }, { status: error.httpStatus });
  console.error("Writing API failure", error);
  return Response.json({ error: "Não foi possível concluir esta ação agora." }, { status: 503 });
}

async function ensureStarterThemes(userId: string) {
  const db = await getDb();
  const existing = await db.select({ id: writingThemes.id }).from(writingThemes).where(eq(writingThemes.userId, userId)).limit(1);
  if (existing.length) return;
  const timestamp = now();
  await db.insert(writingThemes).values(starterThemes.map(([title, category, difficulty]) => ({
    id: crypto.randomUUID(), userId, title, prompt: `Produza um texto dissertativo-argumentativo sobre: ${title}.`, category,
    difficulty, sourceType: "SIMULADO" as const, rules: "Observe clareza, coerência, coesão e argumentação. Ajuste a estrutura às regras da banca escolhida.",
    favorite: false, createdAt: timestamp, updatedAt: timestamp,
  })));
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    await ensureStarterThemes(user.id);
    const db = await getDb();
    const [themes, skeletons, introductions, essays, versions, manuscripts, corrections, errors, repertoires, conversations, progress, simulations] = await Promise.all([
      db.select().from(writingThemes).where(eq(writingThemes.userId, user.id)).orderBy(desc(writingThemes.favorite), desc(writingThemes.updatedAt)),
      db.select().from(writingSkeletons).where(eq(writingSkeletons.userId, user.id)).orderBy(desc(writingSkeletons.favorite), desc(writingSkeletons.updatedAt)),
      db.select().from(writingIntroductions).where(eq(writingIntroductions.userId, user.id)).orderBy(desc(writingIntroductions.updatedAt)),
      db.select().from(writingEssays).where(eq(writingEssays.userId, user.id)).orderBy(desc(writingEssays.updatedAt)),
      db.select().from(writingEssayVersions).where(eq(writingEssayVersions.userId, user.id)).orderBy(desc(writingEssayVersions.createdAt)),
      db.select().from(writingManuscripts).where(eq(writingManuscripts.userId, user.id)).orderBy(asc(writingManuscripts.pageNumber)),
      db.select().from(writingCorrections).where(eq(writingCorrections.userId, user.id)).orderBy(desc(writingCorrections.createdAt)),
      db.select().from(writingErrors).where(eq(writingErrors.userId, user.id)).orderBy(desc(writingErrors.updatedAt)),
      db.select().from(writingRepertoires).where(eq(writingRepertoires.userId, user.id)).orderBy(desc(writingRepertoires.favorite), desc(writingRepertoires.updatedAt)),
      db.select().from(writingConversations).where(eq(writingConversations.userId, user.id)).orderBy(asc(writingConversations.createdAt)),
      db.select().from(writingProgress).where(eq(writingProgress.userId, user.id)),
      db.select().from(writingSimulations).where(eq(writingSimulations.userId, user.id)).orderBy(desc(writingSimulations.createdAt)),
    ]);
    return Response.json({ themes, skeletons: skeletons.map((item) => ({ ...item, customMarkers: parseJson(item.customMarkers, []) })), introductions: introductions.map((item) => ({ ...item, analysis: parseJson(item.analysisJson, {}) })), essays: essays.map((item) => ({ ...item, planning: parseJson(item.planningJson, {}) })), versions, manuscripts, corrections: corrections.map((item) => ({ ...item, criteria: parseJson(item.criteriaJson, []) })), errors, repertoires, conversations: conversations.map((item) => ({ ...item, context: parseJson(item.contextJson, {}) })), progress, simulations }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return requestError(error); }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request);
    const body = await request.json() as Record<string, unknown>;
    const action = safeText(body.action, 50);
    const timestamp = now();
    const db = await getDb();
    let profileContextPromise: Promise<string> | undefined;
    const profileContext = () => {
      profileContextPromise ??= getContestantProfileContext(user.id);
      return profileContextPromise;
    };

    if (action === "themeSave") {
      const id = safeText(body.id, 80) || crypto.randomUUID();
      const title = safeText(body.title, 500);
      if (title.length < 8) throw new AuthError(400, "Informe um tema mais completo.");
      const row = { id, userId: user.id, title, prompt: safeText(body.prompt, 3000) || `Produza um texto dissertativo-argumentativo sobre: ${title}.`, category: safeText(body.category, 100) || "Sociedade", difficulty: (["INICIANTE", "INTERMEDIÁRIO", "AVANÇADO"].includes(safeText(body.difficulty, 30)) ? safeText(body.difficulty, 30) : "INTERMEDIÁRIO") as "INICIANTE" | "INTERMEDIÁRIO" | "AVANÇADO", sourceType: (["OFICIAL", "SIMULADO", "PRÓPRIO"].includes(safeText(body.sourceType, 30)) ? safeText(body.sourceType, 30) : "PRÓPRIO") as "OFICIAL" | "SIMULADO" | "PRÓPRIO", rules: safeText(body.rules, 3000), favorite: safeBoolean(body.favorite), createdAt: timestamp, updatedAt: timestamp };
      await db.insert(writingThemes).values(row).onConflictDoUpdate({ target: writingThemes.id, set: { title: row.title, prompt: row.prompt, category: row.category, difficulty: row.difficulty, sourceType: row.sourceType, rules: row.rules, favorite: row.favorite, updatedAt: timestamp } });
      return Response.json({ row });
    }

    if (action === "themeFavorite") {
      const id = safeText(body.id, 80);
      await db.update(writingThemes).set({ favorite: safeBoolean(body.favorite), updatedAt: timestamp }).where(and(eq(writingThemes.id, id), eq(writingThemes.userId, user.id)));
      return Response.json({ ok: true });
    }

    if (action === "skeletonSave") {
      const id = safeText(body.id, 80) || crypto.randomUUID();
      const title = safeText(body.title, 180) || "Meu esqueleto";
      const [existing] = await db.select().from(writingSkeletons).where(and(eq(writingSkeletons.id, id), eq(writingSkeletons.userId, user.id))).limit(1);
      const row = { id, userId: user.id, title, introduction: safeText(body.introduction), development1: safeText(body.development1), development2: safeText(body.development2), conclusion: safeText(body.conclusion), customMarkers: jsonText(body.customMarkers, []), favorite: safeBoolean(body.favorite), originalId: safeText(body.originalId, 80) || null, createdAt: existing?.createdAt || timestamp, updatedAt: timestamp };
      await db.insert(writingSkeletons).values(row).onConflictDoUpdate({ target: writingSkeletons.id, set: { title: row.title, introduction: row.introduction, development1: row.development1, development2: row.development2, conclusion: row.conclusion, customMarkers: row.customMarkers, favorite: row.favorite, updatedAt: timestamp } });
      return Response.json({ row });
    }

    if (action === "skeletonDelete") {
      await db.delete(writingSkeletons).where(and(eq(writingSkeletons.id, safeText(body.id, 80)), eq(writingSkeletons.userId, user.id)));
      return Response.json({ ok: true });
    }

    if (action === "skeletonFavorite") {
      await db.update(writingSkeletons).set({ favorite: safeBoolean(body.favorite), updatedAt: timestamp }).where(and(eq(writingSkeletons.id, safeText(body.id, 80)), eq(writingSkeletons.userId, user.id)));
      return Response.json({ ok: true });
    }

    if (action === "introductionSave") {
      const id = safeText(body.id, 80) || crypto.randomUUID();
      const [existing] = await db.select().from(writingIntroductions).where(and(eq(writingIntroductions.id, id), eq(writingIntroductions.userId, user.id))).limit(1);
      const row = { id, userId: user.id, themeId: safeText(body.themeId, 80) || null, themeTitle: safeText(body.themeTitle, 800), understanding: safeText(body.understanding, 4000), thesis: safeText(body.thesis, 3000), argument1: safeText(body.argument1, 3000), argument2: safeText(body.argument2, 3000), assembled: safeText(body.assembled, 6000), mode: (["APRENDIZADO", "GUIADO", "PROVA"].includes(safeText(body.mode, 30)) ? safeText(body.mode, 30) : "GUIADO") as "APRENDIZADO" | "GUIADO" | "PROVA", analysisJson: jsonText(body.analysis, {}), createdAt: existing?.createdAt || timestamp, updatedAt: timestamp };
      await db.insert(writingIntroductions).values(row).onConflictDoUpdate({ target: writingIntroductions.id, set: { themeId: row.themeId, themeTitle: row.themeTitle, understanding: row.understanding, thesis: row.thesis, argument1: row.argument1, argument2: row.argument2, assembled: row.assembled, mode: row.mode, analysisJson: row.analysisJson, updatedAt: timestamp } });
      return Response.json({ row });
    }

    if (action === "analyzeTheme") {
      const result = await analyzeWritingTheme(safeText(body.theme, 800), safeText(body.understanding, 4000), await profileContext());
      return Response.json({ ...result.value, model: result.model });
    }
    if (action === "analyzePart") {
      const part = safeText(body.part, 30);
      if (!["thesis", "argument1", "argument2"].includes(part)) throw new AuthError(400, "Etapa inválida.");
      const result = await analyzeIntroductionPart({ theme: safeText(body.theme, 800), thesis: safeText(body.thesis, 3000), argument1: safeText(body.argument1, 3000), argument2: safeText(body.argument2, 3000), part: part as "thesis" | "argument1" | "argument2" }, await profileContext());
      return Response.json({ ...result.value, model: result.model });
    }
    if (action === "assembleIntroduction") {
      const result = await assembleIntroduction({ theme: safeText(body.theme, 800), thesis: safeText(body.thesis, 3000), argument1: safeText(body.argument1, 3000), argument2: safeText(body.argument2, 3000) }, await profileContext());
      return Response.json({ ...result.value, model: result.model });
    }
    if (action === "adaptSkeleton") {
      const skeletonId = safeText(body.skeletonId, 80);
      const [skeleton] = await db.select().from(writingSkeletons).where(and(eq(writingSkeletons.id, skeletonId), eq(writingSkeletons.userId, user.id))).limit(1);
      if (!skeleton) throw new AuthError(404, "Esqueleto não encontrado.");
      const result = await adaptWritingSkeleton({ theme: safeText(body.theme, 800), mode: safeText(body.mode, 30), sections: { introduction: skeleton.introduction, development1: skeleton.development1, development2: skeleton.development2, conclusion: skeleton.conclusion } }, await profileContext());
      return Response.json({ ...result.value, model: result.model, originalId: skeleton.id });
    }

    if (action === "essaySave") {
      const id = safeText(body.id, 80) || crypto.randomUUID();
      const [existing] = await db.select().from(writingEssays).where(and(eq(writingEssays.id, id), eq(writingEssays.userId, user.id))).limit(1);
      const content = safeText(body.content, 50000);
      const words = content ? content.split(/\s+/).filter(Boolean).length : 0;
      const nextVersion = existing?.currentVersion || 1;
      const row = { id, userId: user.id, themeId: safeText(body.themeId, 80) || null, title: safeText(body.title, 240) || "Redação sem título", mode: (safeText(body.mode, 20) === "MANUSCRITO" ? "MANUSCRITO" : "DIGITAL") as "DIGITAL" | "MANUSCRITO", status: (["RASCUNHO", "FINALIZADA", "CORRIGIDA"].includes(safeText(body.status, 30)) ? safeText(body.status, 30) : "RASCUNHO") as "RASCUNHO" | "FINALIZADA" | "CORRIGIDA", content, planningJson: jsonText(body.planning, {}), wordCount: words, lineEstimate: Math.max(content ? 1 : 0, Math.ceil(words / 10)), durationSeconds: Math.max(0, Math.min(86400, Math.round(Number(body.durationSeconds) || 0))), currentVersion: nextVersion, createdAt: existing?.createdAt || timestamp, updatedAt: timestamp };
      await db.insert(writingEssays).values(row).onConflictDoUpdate({ target: writingEssays.id, set: { themeId: row.themeId, title: row.title, mode: row.mode, status: row.status, content: row.content, planningJson: row.planningJson, wordCount: row.wordCount, lineEstimate: row.lineEstimate, durationSeconds: row.durationSeconds, updatedAt: timestamp } });
      if (safeBoolean(body.snapshot)) {
        const [latestVersion] = await db.select().from(writingEssayVersions).where(and(eq(writingEssayVersions.essayId, id), eq(writingEssayVersions.userId, user.id))).orderBy(desc(writingEssayVersions.version)).limit(1);
        if (!latestVersion || latestVersion.content !== content) {
          const version = Math.max(existing?.currentVersion || 0, latestVersion?.version || 0) + 1;
          await db.batch([
            db.insert(writingEssayVersions).values({ id: crypto.randomUUID(), userId: user.id, essayId: id, version, content, wordCount: words, createdAt: timestamp }),
            db.update(writingEssays).set({ currentVersion: version }).where(and(eq(writingEssays.id, id), eq(writingEssays.userId, user.id))),
          ]);
          row.currentVersion = version;
        }
      }
      return Response.json({ row });
    }

    if (action === "professor") {
      const message = safeText(body.message, 3000);
      if (!message) throw new AuthError(400, "Escreva sua dúvida.");
      const threadId = safeText(body.threadId, 80) || crypto.randomUUID();
      const mode = safeText(body.mode, 20) === "ENSINO" ? "ENSINO" : "TREINAMENTO";
      const historyRows = await db.select().from(writingConversations).where(and(eq(writingConversations.userId, user.id), eq(writingConversations.threadId, threadId))).orderBy(asc(writingConversations.createdAt));
      const providedContext = body.context && typeof body.context === "object" ? body.context as Record<string, unknown> : {};
      const [recentCorrections, recurrentErrors] = await Promise.all([
        db.select({ score: writingCorrections.score, maxScore: writingCorrections.maxScore, bank: writingCorrections.bank, feedback: writingCorrections.feedback }).from(writingCorrections).where(eq(writingCorrections.userId, user.id)).orderBy(desc(writingCorrections.createdAt)).limit(3),
        db.select({ type: writingErrors.type, explanation: writingErrors.explanation, gravity: writingErrors.gravity, status: writingErrors.status }).from(writingErrors).where(eq(writingErrors.userId, user.id)).orderBy(desc(writingErrors.frequency), desc(writingErrors.updatedAt)).limit(6),
      ]);
      const context = { ...providedContext, recentCorrections, recurrentErrors };
      const result = await professorWritingReply({ mode, message, context, history: historyRows.map((item) => ({ role: item.role, content: item.content })) }, await profileContext());
      await db.insert(writingConversations).values([
        { id: crypto.randomUUID(), userId: user.id, threadId, mode, role: "user", content: message, contextJson: jsonText(context, {}), createdAt: timestamp },
        { id: crypto.randomUUID(), userId: user.id, threadId, mode, role: "assistant", content: result.value.reply, contextJson: jsonText({ suggestedAction: result.value.suggestedAction, detectedDifficulty: result.value.detectedDifficulty }, {}), createdAt: new Date(Date.now() + 1).toISOString() },
      ]);
      return Response.json({ threadId, ...result.value, model: result.model });
    }

    if (action === "correctEssay") {
      const essayId = safeText(body.essayId, 80);
      const [essay] = await db.select().from(writingEssays).where(and(eq(writingEssays.id, essayId), eq(writingEssays.userId, user.id))).limit(1);
      if (!essay) throw new AuthError(404, "Redação não encontrada.");
      const [theme] = essay.themeId ? await db.select().from(writingThemes).where(and(eq(writingThemes.id, essay.themeId), eq(writingThemes.userId, user.id))).limit(1) : [];
      const bank = safeText(body.bank, 200) || "Concurso público";
      const criteria = Array.isArray(body.criteria) ? body.criteria.map((item) => safeText(item, 100)).filter(Boolean).slice(0, 12) : ["Atendimento ao tema", "Estrutura", "Tese", "Argumentação", "Coerência", "Coesão", "Gramática", "Ortografia", "Pontuação", "Conclusão"];
      const result = await correctWritingEssay({ theme: theme?.title || essay.title, essay: essay.content, bank, rules: theme?.rules || safeText(body.rules, 3000), criteria }, await profileContext());
      const correctionId = crypto.randomUUID();
      await db.batch([
        db.insert(writingCorrections).values({ id: correctionId, userId: user.id, essayId, bank, score: result.value.score, maxScore: result.value.maxScore, criteriaJson: jsonText(result.value.criteria, []), feedback: JSON.stringify({ summary: result.value.summary, strengths: result.value.strengths, nextTraining: result.value.nextTraining }), model: result.model, createdAt: timestamp }),
        ...(result.value.errors.length ? [db.insert(writingErrors).values(result.value.errors.map((item) => ({ id: crypto.randomUUID(), userId: user.id, correctionId, essayId, type: item.type, excerpt: item.excerpt, explanation: item.explanation, frequency: 1, gravity: item.gravity, exercise: item.exercise, status: "PENDENTE" as const, createdAt: timestamp, updatedAt: timestamp })))] : []),
        db.update(writingEssays).set({ status: "CORRIGIDA", updatedAt: timestamp }).where(and(eq(writingEssays.id, essayId), eq(writingEssays.userId, user.id))),
      ]);
      return Response.json({ correctionId, ...result.value, model: result.model });
    }

    if (action === "rewrite") {
      const result = await rewriteWritingSection({ theme: safeText(body.theme, 800), section: safeText(body.section, 80), text: safeText(body.text, 10000) }, await profileContext());
      return Response.json({ ...result.value, model: result.model });
    }

    if (action === "transcribeManuscript") {
      const manuscriptId = safeText(body.manuscriptId, 80);
      const [manuscript] = await db.select().from(writingManuscripts).where(and(eq(writingManuscripts.id, manuscriptId), eq(writingManuscripts.userId, user.id))).limit(1);
      if (!manuscript) throw new AuthError(404, "Página não encontrada.");
      const file = await readWritingManuscript(manuscript.fileId);
      if (!file || file.metadata.userId !== user.id) throw new AuthError(404, "Imagem não encontrada.");
      const result = await transcribeWritingImage(new Uint8Array(await new Response(file.body).arrayBuffer()), manuscript.contentType, await profileContext());
      await db.update(writingManuscripts).set({ transcription: result.value.transcription, uncertaintyNotes: result.value.uncertaintyNotes, confirmed: false, updatedAt: timestamp }).where(and(eq(writingManuscripts.id, manuscriptId), eq(writingManuscripts.userId, user.id)));
      return Response.json({ ...result.value, model: result.model });
    }

    if (action === "manuscriptConfirm") {
      const manuscriptId = safeText(body.manuscriptId, 80);
      const [manuscript] = await db.select().from(writingManuscripts).where(and(eq(writingManuscripts.id, manuscriptId), eq(writingManuscripts.userId, user.id))).limit(1);
      if (!manuscript) throw new AuthError(404, "Página não encontrada.");
      const transcription = safeText(body.transcription, 30000);
      await db.update(writingManuscripts).set({ transcription, confirmed: true, updatedAt: timestamp }).where(and(eq(writingManuscripts.id, manuscriptId), eq(writingManuscripts.userId, user.id)));
      const pages = await db.select().from(writingManuscripts).where(and(eq(writingManuscripts.essayId, manuscript.essayId), eq(writingManuscripts.userId, user.id))).orderBy(asc(writingManuscripts.pageNumber));
      const content = pages.map((page) => page.id === manuscriptId ? transcription : page.confirmed ? page.transcription : "").filter(Boolean).join("\n\n");
      const wordCount = content ? content.split(/\s+/).filter(Boolean).length : 0;
      await db.update(writingEssays).set({ content, wordCount, lineEstimate: Math.max(content ? 1 : 0, Math.ceil(wordCount / 10)), updatedAt: timestamp }).where(and(eq(writingEssays.id, manuscript.essayId), eq(writingEssays.userId, user.id)));
      return Response.json({ ok: true });
    }

    if (action === "manuscriptMove") {
      const manuscriptId = safeText(body.manuscriptId, 80);
      const direction = safeText(body.direction, 10);
      const [current] = await db.select().from(writingManuscripts).where(and(eq(writingManuscripts.id, manuscriptId), eq(writingManuscripts.userId, user.id))).limit(1);
      if (!current || !["UP", "DOWN"].includes(direction)) throw new AuthError(400, "Movimento inválido.");
      const pages = await db.select().from(writingManuscripts).where(and(eq(writingManuscripts.essayId, current.essayId), eq(writingManuscripts.userId, user.id))).orderBy(asc(writingManuscripts.pageNumber));
      const index = pages.findIndex((page) => page.id === current.id);
      const swapIndex = direction === "UP" ? index - 1 : index + 1;
      if (index < 0 || swapIndex < 0 || swapIndex >= pages.length) return Response.json({ ok: true });
      const other = pages[swapIndex];
      await db.batch([
        db.update(writingManuscripts).set({ pageNumber: other.pageNumber, updatedAt: timestamp }).where(and(eq(writingManuscripts.id, current.id), eq(writingManuscripts.userId, user.id))),
        db.update(writingManuscripts).set({ pageNumber: current.pageNumber, updatedAt: timestamp }).where(and(eq(writingManuscripts.id, other.id), eq(writingManuscripts.userId, user.id))),
      ]);
      return Response.json({ ok: true });
    }

    if (action === "repertoireSave") {
      const id = safeText(body.id, 80) || crypto.randomUUID();
      const [existing] = await db.select().from(writingRepertoires).where(and(eq(writingRepertoires.id, id), eq(writingRepertoires.userId, user.id))).limit(1);
      const row = { id, userId: user.id, title: safeText(body.title, 220), category: safeText(body.category, 100) || "Sociedade", content: safeText(body.content, 6000), source: safeText(body.source, 1000), verified: safeBoolean(body.verified), favorite: safeBoolean(body.favorite), createdAt: existing?.createdAt || timestamp, updatedAt: timestamp };
      if (!row.title || !row.content) throw new AuthError(400, "Informe título e conteúdo do repertório.");
      await db.insert(writingRepertoires).values(row).onConflictDoUpdate({ target: writingRepertoires.id, set: { title: row.title, category: row.category, content: row.content, source: row.source, verified: row.verified, favorite: row.favorite, updatedAt: timestamp } });
      return Response.json({ row });
    }

    if (action === "repertoireFavorite") {
      await db.update(writingRepertoires).set({ favorite: safeBoolean(body.favorite), updatedAt: timestamp }).where(and(eq(writingRepertoires.id, safeText(body.id, 80)), eq(writingRepertoires.userId, user.id)));
      return Response.json({ ok: true });
    }

    if (action === "progress") {
      const lessonId = safeText(body.lessonId, 100);
      await db.insert(writingProgress).values({ userId: user.id, lessonId, completed: safeBoolean(body.completed), score: Math.max(0, Math.min(100, Math.round(Number(body.score) || 0))), updatedAt: timestamp }).onConflictDoUpdate({ target: [writingProgress.userId, writingProgress.lessonId], set: { completed: safeBoolean(body.completed), score: Math.max(0, Math.min(100, Math.round(Number(body.score) || 0))), updatedAt: timestamp } });
      return Response.json({ ok: true });
    }

    if (action === "errorStatus") {
      const status = safeText(body.status, 30);
      if (!["PENDENTE", "EM_REVISÃO", "SUPERADO"].includes(status)) throw new AuthError(400, "Estado inválido.");
      await db.update(writingErrors).set({ status: status as "PENDENTE" | "EM_REVISÃO" | "SUPERADO", updatedAt: timestamp }).where(and(eq(writingErrors.id, safeText(body.id, 80)), eq(writingErrors.userId, user.id)));
      return Response.json({ ok: true });
    }

    if (action === "simulationSave") {
      const id = safeText(body.id, 80) || crypto.randomUUID();
      await db.insert(writingSimulations).values({ id, userId: user.id, themeId: safeText(body.themeId, 80), essayId: safeText(body.essayId, 80) || null, mode: safeText(body.mode, 20) === "MANUSCRITO" ? "MANUSCRITO" : "DIGITAL", bank: safeText(body.bank, 200) || "Concurso público", timeLimitMinutes: Math.max(10, Math.min(300, Math.round(Number(body.timeLimitMinutes) || 90))), lineLimit: Math.max(10, Math.min(100, Math.round(Number(body.lineLimit) || 30))), status: "PRONTO", startedAt: null, finishedAt: null, createdAt: timestamp });
      return Response.json({ id });
    }

    throw new AuthError(400, "Ação inválida.");
  } catch (error) { return requestError(error); }
}
