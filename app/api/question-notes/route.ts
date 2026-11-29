import { and, desc, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { activities, questionNotes, summaries, topicState } from "@/db/schema";
import { AuthError, authErrorResponse, requireSameOrigin, requireUser } from "@/lib/auth";
import { getContestantProfileContext } from "@/lib/contestant-profile";
import { curriculum, GENERAL_TOPIC_NAME } from "@/lib/curriculum";
import { generateQuestionSummary, OpenAIStudyError } from "@/lib/openai-study";
import { formatQuestionSummaryHtml, questionSummaryId } from "@/lib/question-summary-format";
import sanitizeHtml from "sanitize-html";

const now = () => new Date().toISOString();
const safeText = (value: unknown, max: number) => typeof value === "string" ? value.slice(0, max).trim() : "";
const wordCount = (value: string) => value.trim() ? value.trim().split(/\s+/).length : 0;

function cleanManualInput(body: Record<string, unknown>) {
  const subject = selectedSubject(safeText(body.subjectId, 80));
  const title = safeText(body.title, 120);
  const rawHtml = typeof body.contentHtml === "string" ? body.contentHtml : "";
  if (rawHtml.length > 250000) throw new AuthError(400, "O registro é muito grande.");
  const contentHtml = sanitizeHtml(rawHtml, {
    allowedTags: ["p", "div", "h1", "h2", "b", "strong", "i", "em", "u", "s", "strike", "br", "ul", "ol", "li", "span", "font", "mark", "img"],
    allowedAttributes: { "*": ["style"], font: ["color"], img: ["src", "alt", "width", "height"] },
    allowedStyles: { "*": { color: [/^#[0-9a-f]{3,8}$/i, /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/i], "background-color": [/^#[0-9a-f]{3,8}$/i, /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/i], "text-align": [/^(left|center|right)$/], width: [/^\d{1,4}px$/], height: [/^\d{1,4}px$/], "max-width": [/^100%$/], display: [/^(block|inline-block)$/], "margin-left": [/^(auto|0(?:px)?)$/], "margin-right": [/^(auto|0(?:px)?)$/] } },
    exclusiveFilter: (frame) => frame.tag === "img" && !/^\/api\/summary-images\?id=[0-9a-f-]{36}$/i.test(frame.attribs.src || ""),
  });
  if (!title) throw new AuthError(400, "Informe um título para o erro.");
  if (!sanitizeHtml(contentHtml, { allowedTags: [], allowedAttributes: {} }).trim() && !contentHtml.includes("<img")) throw new AuthError(400, "Escreva seu registro antes de salvar.");
  return { subjectId: subject.id, subjectName: subject.name, topicId: subject.id, topicName: GENERAL_TOPIC_NAME, title, contentHtml };
}
type IncorrectExplanation = { alternative: string; explanation: string };

function cleanIncorrectAnswers(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((answer) => safeText(answer, 1600))
    .filter(Boolean)
    .slice(0, 8);
}

function cleanIncorrectExplanations(value: unknown, alternatives: string[]) {
  const items = Array.isArray(value) ? value : [];
  return alternatives.map((alternative, index) => {
    const item = items[index] && typeof items[index] === "object" ? items[index] as Record<string, unknown> : {};
    return { alternative, explanation: safeText(item.explanation, 700) };
  });
}

function parseStoredArray<T>(value: string, fallback: T[]) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed as T[] : fallback;
  } catch {
    return fallback;
  }
}

function presentNote(note: typeof questionNotes.$inferSelect) {
  return {
    ...note,
    incorrectAnswers: parseStoredArray<string>(note.incorrectAnswers, []),
    incorrectExplanations: parseStoredArray<IncorrectExplanation>(note.incorrectExplanations, []),
  };
}

function selectedSubject(subjectId: string) {
  const subject = curriculum.find((item) => item.id === subjectId);
  if (!subject) throw new AuthError(400, "Selecione uma matéria válida.");
  return subject;
}

function cleanNoteInput(body: Record<string, unknown>) {
  const subjectId = safeText(body.subjectId, 80);
  const subject = selectedSubject(subjectId);
  const topicId = subject.id;
  const question = safeText(body.question, 7000);
  const correctAnswer = safeText(body.correctAnswer, 3000);
  const incorrectAnswers = cleanIncorrectAnswers(body.incorrectAnswers);
  const title = safeText(body.title, 90);
  const correctExplanation = safeText(body.correctExplanation, 1000);
  const incorrectExplanations = cleanIncorrectExplanations(body.incorrectExplanations, incorrectAnswers);
  const bankTraps = safeText(body.bankTraps, 600);
  const summary = safeText(body.summary, 900);
  const factualConflict = body.factualConflict === true;
  const conflictWarning = factualConflict ? safeText(body.conflictWarning, 320) : "";
  if (question.length < 10) throw new AuthError(400, "Informe o enunciado da questão.");
  if (correctAnswer.length < 2) throw new AuthError(400, "Informe a resposta correta.");
  if (title.length < 3) throw new AuthError(400, "Gere ou informe um título para o resumo.");
  if (correctExplanation.length < 10) throw new AuthError(400, "Gere a explicação da resposta correta antes de salvar.");
  if (incorrectExplanations.some((item) => item.explanation.length < 5)) {
    throw new AuthError(400, "Gere uma justificativa para cada resposta incorreta.");
  }
  if (bankTraps.length < 3) throw new AuthError(400, "Gere a análise das pegadinhas da banca antes de salvar.");
  if (summary.length < 20) throw new AuthError(400, "Gere ou escreva um resumo antes de salvar.");
  if (wordCount(summary) > 80) throw new AuthError(400, "O resumo deve ter no máximo 80 palavras.");
  if (factualConflict && conflictWarning.length < 5) throw new AuthError(400, "Descreva a divergência encontrada no gabarito.");
  return {
    subjectId,
    subjectName: subject.name,
    topicId,
    topicName: GENERAL_TOPIC_NAME,
    question,
    correctAnswer,
    incorrectAnswers: JSON.stringify(incorrectAnswers),
    title,
    correctExplanation,
    incorrectExplanations: JSON.stringify(incorrectExplanations),
    bankTraps,
    summary,
    factualConflict,
    conflictWarning,
  };
}

function apiError(error: unknown) {
  if (error instanceof AuthError) return authErrorResponse(error);
  if (error instanceof OpenAIStudyError) {
    return Response.json({ error: error.publicMessage }, { status: error.httpStatus });
  }
  console.error("Question notes API failure", error);
  const message = error instanceof Error ? error.message : "";
  const unavailable = message.includes("no such table") || message.includes("binding `DB`");
  return Response.json(
    { error: unavailable ? "O armazenamento está sendo preparado. Tente novamente em instantes." : "Não foi possível concluir esta ação." },
    { status: 503 },
  );
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const db = await getDb();
    const notes = await db.select().from(questionNotes)
      .where(eq(questionNotes.userId, user.id))
      .orderBy(desc(questionNotes.updatedAt), desc(questionNotes.createdAt));
    const subjects = curriculum.map((subject) => ({ id: subject.id, name: subject.name }));
    return Response.json({ notes: notes.map(presentNote), subjects }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request);
    const body = await request.json() as Record<string, unknown>;
    const action = safeText(body.action, 30);

    if (action === "generate") {
      const subjectId = safeText(body.subjectId, 80);
      const subject = selectedSubject(subjectId);
      const profileContext = await getContestantProfileContext(user.id);
      const generated = await generateQuestionSummary({
        subjectName: subject.name,
        topicName: GENERAL_TOPIC_NAME,
        question: safeText(body.question, 7000),
        correctAnswer: safeText(body.correctAnswer, 3000),
        incorrectAnswers: cleanIncorrectAnswers(body.incorrectAnswers),
        profileContext,
      });
      return Response.json(generated, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "create" || action === "createManual") {
      const values = action === "createManual" ? { question: "", correctAnswer: "", incorrectAnswers: "[]", correctExplanation: "", incorrectExplanations: "[]", bankTraps: "", summary: "", factualConflict: false, conflictWarning: "", ...cleanManualInput(body) } : cleanNoteInput(body);
      const timestamp = now();
      const note = { id: crypto.randomUUID(), userId: user.id, ...values, isPriority: body.isPriority === true, createdAt: timestamp, updatedAt: timestamp };
      const db = await getDb();
      await db.batch([
        db.insert(questionNotes).values(note),
        db.insert(activities).values({
          userId: user.id,
          type: "Questão registrada",
          topicId: values.topicId,
          topicName: values.topicName,
          subjectName: values.subjectName,
          createdAt: timestamp,
        }),
      ]);
      return Response.json({ note: presentNote({ contentHtml: "", ...note }) }, { status: 201, headers: { "Cache-Control": "no-store" } });
    }

    if (action === "sendToSummaries") {
      const id = safeText(body.id, 80);
      if (!id) throw new AuthError(400, "Registro inválido.");
      const db = await getDb();
      const [storedNote] = await db.select().from(questionNotes)
        .where(and(eq(questionNotes.id, id), eq(questionNotes.userId, user.id))).limit(1);
      if (!storedNote) throw new AuthError(404, "Questão registrada não encontrada.");
      if (!storedNote.summary.trim() && !storedNote.contentHtml.trim()) throw new AuthError(400, "O registro está vazio.");
      const note = presentNote(storedNote);
      const subject = selectedSubject(note.subjectId);
      const topicId = subject.id;
      const summaryId = questionSummaryId(note.id);
      const contentHtml = note.contentHtml || formatQuestionSummaryHtml(note);
      const timestamp = now();
      const [existing] = await db.select().from(summaries)
        .where(and(eq(summaries.id, summaryId), eq(summaries.userId, user.id))).limit(1);
      const summaryWrite = existing
        ? db.update(summaries).set({ topicId, title: note.title, contentHtml, updatedAt: timestamp })
          .where(and(eq(summaries.id, summaryId), eq(summaries.userId, user.id)))
        : db.insert(summaries).values({
          id: summaryId,
          userId: user.id,
          topicId,
          title: note.title,
          contentHtml,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      const previousTopicWrites = [];
      if (existing && existing.topicId !== topicId) {
        const [fallback] = await db.select().from(summaries)
          .where(and(eq(summaries.userId, user.id), eq(summaries.topicId, existing.topicId), ne(summaries.id, summaryId)))
          .orderBy(desc(summaries.updatedAt)).limit(1);
        previousTopicWrites.push(db.insert(topicState).values({
          userId: user.id,
          topicId: existing.topicId,
          summaryHtml: fallback?.contentHtml || "",
          reviewText: fallback?.reviewText || "",
          updatedAt: timestamp,
        }).onConflictDoUpdate({
          target: [topicState.userId, topicState.topicId],
          set: { summaryHtml: fallback?.contentHtml || "", reviewText: fallback?.reviewText || "", updatedAt: timestamp },
        }));
      }
      await db.batch([
        summaryWrite,
        db.insert(topicState).values({ userId: user.id, topicId, summaryHtml: contentHtml, updatedAt: timestamp })
          .onConflictDoUpdate({ target: [topicState.userId, topicState.topicId], set: { summaryHtml: contentHtml, updatedAt: timestamp } }),
        ...previousTopicWrites,
        db.insert(activities).values({
          userId: user.id,
          type: existing ? "Resumo de questão atualizado" : "Questão enviada para resumos",
          topicId,
          topicName: GENERAL_TOPIC_NAME,
          subjectName: subject.name,
          createdAt: timestamp,
        }),
      ]);
      const [savedSummary] = await db.select().from(summaries)
        .where(and(eq(summaries.id, summaryId), eq(summaries.userId, user.id))).limit(1);
      return Response.json({
        summary: savedSummary,
        updated: Boolean(existing),
        destination: { subjectName: subject.name },
      }, { headers: { "Cache-Control": "no-store" } });
    }

    throw new AuthError(400, "Ação inválida.");
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request);
    const body = await request.json() as Record<string, unknown>;
    const id = safeText(body.id, 80);
    if (!id) throw new AuthError(400, "Registro inválido.");
    const values = body.action === "updateManual" ? cleanManualInput(body) : cleanNoteInput(body);
    const db = await getDb();
    const [existing] = await db.select({ id: questionNotes.id }).from(questionNotes)
      .where(and(eq(questionNotes.id, id), eq(questionNotes.userId, user.id))).limit(1);
    if (!existing) throw new AuthError(404, "Questão registrada não encontrada.");
    await db.update(questionNotes).set({ ...values, ...(typeof body.isPriority === "boolean" ? { isPriority: body.isPriority } : {}), updatedAt: now() })
      .where(and(eq(questionNotes.id, id), eq(questionNotes.userId, user.id)));
    const [note] = await db.select().from(questionNotes)
      .where(and(eq(questionNotes.id, id), eq(questionNotes.userId, user.id))).limit(1);
    return Response.json({ note: presentNote(note) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request);
    const body = await request.json() as Record<string, unknown>;
    const id = safeText(body.id, 80);
    if (!id) throw new AuthError(400, "Registro inválido.");
    const db = await getDb();
    const [existing] = await db.select({ id: questionNotes.id }).from(questionNotes)
      .where(and(eq(questionNotes.id, id), eq(questionNotes.userId, user.id))).limit(1);
    if (!existing) throw new AuthError(404, "Questão registrada não encontrada.");
    await db.delete(questionNotes).where(and(eq(questionNotes.id, id), eq(questionNotes.userId, user.id)));
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
