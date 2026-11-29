import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { errorNotes, errorReviewCycles, errorReviewMarks, questionNotes } from "@/db/schema";
import { AuthError, authErrorResponse, requireSameOrigin, requireUser } from "@/lib/auth";

function dayNumber(value: unknown): number {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AuthError(400, "Data inválida.");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new AuthError(400, "Data inválida.");
  return Math.floor(date.getTime() / 86400000);
}

function fail(error: unknown) {
  if (error instanceof AuthError) return authErrorResponse(error);
  console.error("Error review API failure", error);
  return Response.json({ error: "Não foi possível carregar a revisão. Tente novamente." }, { status: 500 });
}

function parseArray(value: string): unknown[] {
  try { const parsed: unknown = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
}

async function getReview(userId: string, date: string) {
  const db = await getDb();
  const [cycles, notes, legacy, marks] = await Promise.all([
    db.select().from(errorReviewCycles).where(eq(errorReviewCycles.userId, userId)),
    db.select().from(questionNotes).where(eq(questionNotes.userId, userId)),
    db.select().from(errorNotes).where(eq(errorNotes.userId, userId)),
    db.select().from(errorReviewMarks).where(and(eq(errorReviewMarks.userId, userId), eq(errorReviewMarks.reviewDate, date))),
  ]);
  const cycle = cycles[0] ?? null;
  const day = cycle ? dayNumber(date) - dayNumber(cycle.startDate) + 1 : null;
  const reviewed = new Set(marks.filter((mark) => mark.cycleId === cycle?.id).map((mark) => `${mark.noteType}:${mark.noteId}`));
  return {
    cycle, day,
    notes: [
      ...notes.map((note) => ({ type: "question" as const, id: note.id, subjectName: note.subjectName, title: note.title, isPriority: note.isPriority, contentHtml: note.contentHtml, question: note.question, correctAnswer: note.correctAnswer, incorrectAnswers: parseArray(note.incorrectAnswers).filter((value): value is string => typeof value === "string"), incorrectExplanations: parseArray(note.incorrectExplanations).filter((value): value is { alternative: string; explanation: string } => typeof value === "object" && value !== null && "alternative" in value && typeof value.alternative === "string" && "explanation" in value && typeof value.explanation === "string"), summary: note.summary, correctExplanation: note.correctExplanation, bankTraps: note.bankTraps, conflictWarning: note.conflictWarning, reason: "", reviewed: reviewed.has(`question:${note.id}`) })),
      ...legacy.map((note) => ({ type: "legacy" as const, id: note.id, subjectName: note.subjectName, title: note.title, isPriority: false, contentHtml: "", question: note.mistake, correctAnswer: note.correctAnswer, incorrectAnswers: [], incorrectExplanations: [], summary: "", correctExplanation: "", bankTraps: "", conflictWarning: "", reason: note.reason, reviewed: reviewed.has(`legacy:${note.id}`) })),
    ].sort((left, right) => Number(right.isPriority) - Number(left.isPriority)),
  };
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const date = new URL(request.url).searchParams.get("date") || "";
    dayNumber(date);
    return Response.json(await getReview(user.id, date), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(request);
    const body = await request.json() as Record<string, unknown>;
    const date = typeof body.date === "string" ? body.date : "";
    const today = dayNumber(date);
    const db = await getDb();
    const [cycle] = await db.select().from(errorReviewCycles).where(eq(errorReviewCycles.userId, user.id));
    if (body.action === "start") {
      if (!cycle || today - dayNumber(cycle.startDate) >= 7) {
        const existing = await getReview(user.id, date);
        if (!existing.notes.length) throw new AuthError(400, "Registre um erro antes de iniciar a revisão.");
        const nextCycle = { id: randomUUID(), startDate: date, createdAt: new Date().toISOString() };
        if (cycle) {
          await db.update(errorReviewCycles).set(nextCycle).where(and(eq(errorReviewCycles.userId, user.id), eq(errorReviewCycles.id, cycle.id)));
        } else {
          await db.insert(errorReviewCycles).values({ userId: user.id, ...nextCycle }).onConflictDoNothing();
        }
      }
    } else if (body.action === "restart") {
      if (!cycle || today - dayNumber(cycle.startDate) < 7) throw new AuthError(400, "O ciclo atual ainda não terminou.");
      await db.update(errorReviewCycles).set({ id: randomUUID(), startDate: date, createdAt: new Date().toISOString() }).where(and(eq(errorReviewCycles.userId, user.id), eq(errorReviewCycles.id, cycle.id)));
    } else if (body.action === "review") {
      if (!cycle || body.cycleId !== cycle.id || today - dayNumber(cycle.startDate) < 0 || today - dayNumber(cycle.startDate) >= 7) throw new AuthError(400, "O ciclo de revisão não está ativo.");
      const id = typeof body.id === "string" ? body.id : "";
      const table = body.type === "question" ? questionNotes : body.type === "legacy" ? errorNotes : null;
      if (!table) throw new AuthError(400, "Tipo de erro inválido.");
      const [note] = await db.select({ id: table.id }).from(table).where(and(eq(table.id, id), eq(table.userId, user.id))).limit(1);
      if (!note) throw new AuthError(404, "Erro não encontrado.");
      await db.insert(errorReviewMarks).values({ userId: user.id, cycleId: cycle.id, reviewDate: date, noteType: body.type as string, noteId: id, reviewedAt: new Date().toISOString() }).onConflictDoNothing();
    } else throw new AuthError(400, "Ação inválida.");
    return Response.json(await getReview(user.id, date), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return fail(error); }
}
