"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  FileQuestion,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ErrorNote } from "@/components/error-notebook";
import { ErrorRichEditor } from "@/components/error-rich-editor";
import priorityStyles from "./error-priority.module.css";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type SubjectOption = { id: string; name: string };
type IncorrectExplanation = { alternative: string; explanation: string };
export type RegisteredQuestion = {
  id: string;
  subjectId: string;
  subjectName: string;
  topicId: string;
  topicName: string;
  question: string;
  correctAnswer: string;
  incorrectAnswers: string[];
  title: string;
  correctExplanation: string;
  incorrectExplanations: IncorrectExplanation[];
  bankTraps: string;
  summary: string;
  contentHtml: string;
  isPriority: boolean;
  factualConflict: boolean;
  conflictWarning: string;
  createdAt: string;
  updatedAt: string;
};
type Draft = {
  subjectId: string;
  question: string;
  correctAnswer: string;
  incorrectAnswers: string[];
  title: string;
  isPriority: boolean;
  correctExplanation: string;
  incorrectExplanations: IncorrectExplanation[];
  bankTraps: string;
  summary: string;
  factualConflict: boolean;
  conflictWarning: string;
};
type SortMode = "recent" | "alphabetical";

const emptyDraft = (): Draft => ({
  subjectId: "",
  question: "",
  correctAnswer: "",
  incorrectAnswers: [""],
  title: "",
  isPriority: false,
  correctExplanation: "",
  incorrectExplanations: [],
  bankTraps: "",
  summary: "",
  factualConflict: false,
  conflictWarning: "",
});
const plainSummary = (value: string) => value.replace(/\*\*/g, "").trim();


function SummaryText({ children }: { children: string }) {
  const pieces = children.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return <>{pieces.map((piece, index) => piece.startsWith("**") && piece.endsWith("**")
    ? <strong key={`${piece}-${index}`}>{piece.slice(2, -2)}</strong>
    : <span key={`${piece}-${index}`}>{piece}</span>)}</>;
}

function formattedDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

async function readError(response: Response) {
  const body = await response.json().catch(() => ({})) as { error?: string };
  return body.error || "Não foi possível concluir esta ação.";
}

export function RegisteredQuestions({
  legacyNotes,
  onStatus,
  onSessionExpired,
}: {
  legacyNotes: ErrorNote[];
  onStatus: (message: string) => void;
  onSessionExpired: () => void;
}) {
  const [notes, setNotes] = useState<RegisteredQuestion[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("TODAS");
  const [sort, setSort] = useState<SortMode>("recent");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editorInitialHtml, setEditorInitialHtml] = useState("");
  const [editorHtml, setEditorHtml] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewSubjectId, setReviewSubjectId] = useState<string | null>(null);
  const [openSubjects, setOpenSubjects] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/question-notes", { cache: "no-store" });
      if (response.status === 401 || response.status === 403) {
        onSessionExpired();
        return;
      }
      if (!response.ok) throw new Error(await readError(response));
      const data = await response.json() as { notes: RegisteredQuestion[]; subjects: SubjectOption[] };
      setNotes(data.notes);
      setSubjects(data.subjects);
    } catch (error) {
      onStatus(error instanceof Error ? error.message : "Não foi possível carregar as questões registradas.");
    } finally {
      setLoading(false);
    }
  }, [onSessionExpired, onStatus]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    const result = notes.filter((note) => {
      if (subjectFilter !== "TODAS" && note.subjectId !== subjectFilter) return false;
      if (!normalized) return true;
      return [
        note.title,
        note.subjectName,
        note.summary,
        note.contentHtml.replace(/<[^>]*>/g, " "),
        note.question,
        note.correctAnswer,
        note.correctExplanation,
        note.bankTraps,
        ...note.incorrectAnswers,
        ...note.incorrectExplanations.map((item) => item.explanation),
      ]
        .some((value) => value.toLocaleLowerCase("pt-BR").includes(normalized));
    });
    return [...result].sort((left, right) => Number(right.isPriority) - Number(left.isPriority) || (sort === "alphabetical"
      ? left.title.localeCompare(right.title, "pt-BR")
      : new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()));
  }, [notes, query, sort, subjectFilter]);

  function updateDraft<K extends keyof Draft>(field: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function openNew(subjectId = "") {
    setEditingId(null);
    setDraft({ ...emptyDraft(), subjectId });
    setEditorInitialHtml(""); setEditorHtml("");
    setFormError("");
    setDialogOpen(true);
  }

  function openEdit(note: RegisteredQuestion) {
    setEditingId(note.id);
    setDraft({
      subjectId: note.subjectId,
      question: note.question,
      correctAnswer: note.correctAnswer,
      incorrectAnswers: note.incorrectAnswers.length ? note.incorrectAnswers : [""],
      title: note.title,
      isPriority: note.isPriority,
      correctExplanation: note.correctExplanation,
      incorrectExplanations: note.incorrectExplanations,
      bankTraps: note.bankTraps,
      summary: note.summary,
      factualConflict: note.factualConflict,
      conflictWarning: note.conflictWarning,
    });
    setFormError("");
    const initial = note.contentHtml || `<p>${note.summary.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\n", "<br>")}</p>`;
    setEditorInitialHtml(initial); setEditorHtml(initial);
    setDialogOpen(true);
  }

  async function saveNote(event: React.FormEvent) {
    event.preventDefault();
    setFormError("");
    if (!draft.subjectId || !draft.title.trim() || (!editorHtml.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() && !editorHtml.includes("<img"))) {
      setFormError("Preencha a matéria, o título e o conteúdo do erro.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/question-notes", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: editingId ? "updateManual" : "createManual", id: editingId, subjectId: draft.subjectId, title: draft.title, isPriority: draft.isPriority, contentHtml: editorHtml }),
      });
      if (response.status === 401 || response.status === 403) {
        onSessionExpired();
        return;
      }
      if (!response.ok) throw new Error(await readError(response));
      const { note } = await response.json() as { note: RegisteredQuestion };
      setNotes((current) => editingId
        ? current.map((item) => item.id === note.id ? note : item)
        : [note, ...current]);
      setDialogOpen(false);
      onStatus(editingId ? "Questão atualizada." : "Questão registrada.");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Não foi possível salvar a questão.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteNote(note: RegisteredQuestion) {
    try {
      const response = await fetch("/api/question-notes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: note.id }),
      });
      if (response.status === 401 || response.status === 403) {
        onSessionExpired();
        return;
      }
      if (!response.ok) throw new Error(await readError(response));
      setNotes((current) => current.filter((item) => item.id !== note.id));
      onStatus("Questão excluída.");
    } catch (error) {
      onStatus(error instanceof Error ? error.message : "Não foi possível excluir a questão.");
    }
  }

  async function copyNote(note: RegisteredQuestion) {
    try {
      if (note.contentHtml) {
        const container = document.createElement("div"); container.innerHTML = note.contentHtml;
        await navigator.clipboard.writeText(`${note.title}\n\n${container.innerText || container.textContent || ""}`);
        onStatus("Registro copiado.");
        return;
      }
      const incorrect = note.incorrectExplanations
        .map((item) => `- ${item.alternative}\n  ${item.explanation}`)
        .join("\n");
      await navigator.clipboard.writeText([
        note.title,
        `Por que está correta?\n${note.correctExplanation}`,
        incorrect ? `Por que as outras estão erradas?\n${incorrect}` : "",
        note.bankTraps ? `Pegadinhas da banca\n${note.bankTraps}` : "",
        `Resumo para memorizar\n${plainSummary(note.summary)}`,
        note.conflictWarning ? `Atenção ao gabarito\n${note.conflictWarning}` : "",
      ].filter(Boolean).join("\n\n"));
      onStatus("Análise copiada.");
    } catch {
      onStatus("Não foi possível copiar o resumo.");
    }
  }

  function toggleExpanded(id: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const reviewNotes = reviewSubjectId ? filtered.filter((note) => note.subjectId === reviewSubjectId) : filtered;
  const safeReviewIndex = Math.min(reviewIndex, Math.max(0, reviewNotes.length - 1));
  const reviewNote = reviewNotes[safeReviewIndex];

  if (reviewing && reviewNote) {
    return <div className="page registered-questions-page question-review-page">
      <header className="question-review-header">
        <button type="button" className="question-back-button" onClick={() => setReviewing(false)}><ArrowLeft /> Voltar à lista</button>
        <span>{safeReviewIndex + 1} de {reviewNotes.length}</span>
      </header>
      <section className="question-review-card">
        <div className="question-review-marker"><ListChecks /></div>
        <p className="eyebrow">REVISÃO RÁPIDA</p>
        <h1>{reviewNote.title}</h1>
        <div className="question-card-meta"><span>{reviewNote.subjectName}</span></div>
        {reviewNote.contentHtml ? <div className="summary-preview-content error-rich-preview" dangerouslySetInnerHTML={{ __html: reviewNote.contentHtml }} /> : <>
        {reviewNote.factualConflict && <div className="question-conflict question-review-conflict" role="alert"><AlertTriangle /><div><strong>Atenção ao gabarito</strong><p>{reviewNote.conflictWarning}</p></div></div>}
        {reviewNote.correctExplanation && <div className="question-review-analysis">
          <section><span>Por que está correta?</span><p>{reviewNote.correctExplanation}</p></section>
          {reviewNote.incorrectExplanations.length > 0 && <section><span>Por que as outras estão erradas?</span><ul>{reviewNote.incorrectExplanations.map((item, index) => <li key={`${item.alternative}-${index}`}><strong>{item.alternative}</strong><p>{item.explanation}</p></li>)}</ul></section>}
          {reviewNote.bankTraps && <section><span>Pegadinhas da banca</span><p>{reviewNote.bankTraps}</p></section>}
        </div>}
        <span className="question-summary-label">Resumo para memorizar</span>
        <p className="question-review-summary"><SummaryText>{reviewNote.summary}</SummaryText></p>
        <details>
          <summary>Consultar questão original</summary>
          <div><span>Enunciado</span><p>{reviewNote.question}</p><span>Resposta correta</span><p>{reviewNote.correctAnswer}</p>{reviewNote.incorrectAnswers.length > 0 && <><span>Respostas incorretas</span><ul>{reviewNote.incorrectAnswers.map((answer, index) => <li key={`${answer}-${index}`}>{answer}</li>)}</ul></>}</div>
        </details></>}
      </section>
      <footer className="question-review-controls">
        <Button variant="outline" onClick={() => setReviewIndex(Math.max(0, safeReviewIndex - 1))} disabled={safeReviewIndex === 0}><ChevronLeft /> Anterior</Button>
        <Button onClick={() => setReviewIndex(Math.min(reviewNotes.length - 1, safeReviewIndex + 1))} disabled={safeReviewIndex === reviewNotes.length - 1}>Próximo <ChevronRight /></Button>
      </footer>
    </div>;
  }

  return <div className="page registered-questions-page">
    <header className="page-header question-page-header">
      <div><p className="eyebrow">APRENDER COM OS ERROS</p><h1>Caderno de erros</h1><p>Escreva seus erros do seu jeito e revise por matéria.</p></div>
      <Button onClick={() => openNew()}><Plus /> Registrar erro</Button>
    </header>

    <section className="question-toolbar" aria-label="Filtros do caderno de erros">
      <label className="question-search"><Search /><span className="sr-only">Pesquisar</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar nos registros" /></label>
      <label><span>Matéria</span><select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}><option value="TODAS">Todas</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
      <label><span>Ordenar</span><select value={sort} onChange={(event) => setSort(event.target.value as SortMode)}><option value="recent">Mais recentes</option><option value="alphabetical">Ordem alfabética</option></select></label>
    </section>

    <div className="question-list-heading">
      <p><strong>{filtered.length}</strong> {filtered.length === 1 ? "registro encontrado" : "registros encontrados"}</p>
      <Button variant="outline" onClick={() => { setReviewSubjectId(null); setReviewIndex(0); setReviewing(true); }} disabled={!filtered.length}><ListChecks /> Revisar todos</Button>
    </div>

    {loading ? <div className="question-empty"><Loader2 className="question-spinner" /><h2>Carregando seus registros</h2></div>
      : <section className="question-subject-list" aria-label="Erros por matéria">
        {subjects.filter((subject) => subjectFilter === "TODAS" || subject.id === subjectFilter).map((subject) => {
          const subjectNotes = filtered.filter((note) => note.subjectId === subject.id);
          const oldNotes = legacyNotes.filter((note) => note.subjectId === subject.id && (!query.trim() || [note.title, note.mistake, note.correctAnswer, note.reason].some((value) => value.toLocaleLowerCase("pt-BR").includes(query.trim().toLocaleLowerCase("pt-BR")))));
          const isOpen = openSubjects.has(subject.id);
          return <section className="question-subject" key={subject.id}>
            <button type="button" className="question-subject-toggle" aria-expanded={isOpen} onClick={() => setOpenSubjects((current) => { const next = new Set(current); if (next.has(subject.id)) next.delete(subject.id); else next.add(subject.id); return next; })}>
              <span className="question-subject-icon"><FileQuestion /></span><span className="question-subject-title"><strong>{subject.name}</strong><small>{subjectNotes.length + oldNotes.length} {subjectNotes.length + oldNotes.length === 1 ? "registro" : "registros"}</small></span><ChevronDown className="question-subject-chevron" />
            </button>
            {isOpen && <div className="question-subject-content">
              <div className="question-subject-actions"><Button type="button" onClick={() => openNew(subject.id)}><Plus /> Adicionar erro</Button><Button type="button" variant="outline" disabled={!subjectNotes.length} onClick={() => { setReviewSubjectId(subject.id); setReviewIndex(0); setReviewing(true); }}><ListChecks /> Revisar matéria</Button></div>
              {subjectNotes.length ? <div className="question-card-list">{subjectNotes.map((note) => {
          const expanded = expandedIds.has(note.id);
          return <article className="question-note-card" key={note.id}>
            <div className="question-note-accent"><FileQuestion /></div>
            <div className="question-note-body">
              <header><div><h2>{note.title}</h2><div className="question-card-meta"><span>{note.subjectName}</span><i /> <time>{formattedDate(note.updatedAt)}</time>{note.isPriority && <span className={priorityStyles.badge}><Star aria-hidden="true" /> Prioridade</span>}</div></div><button type="button" className="question-expand" aria-label={`${expanded ? "Recolher" : "Abrir"} conteúdo de ${note.title}`} aria-expanded={expanded} aria-controls={`question-content-${note.id}`} onClick={() => toggleExpanded(note.id)}><ChevronDown /></button></header>
              {note.factualConflict && <div className="question-card-warning"><AlertTriangle /> Gabarito com possível divergência</div>}
              <div id={`question-content-${note.id}`} hidden={!expanded}>
              {note.contentHtml ? <div className="summary-preview-content error-rich-preview" dangerouslySetInnerHTML={{ __html: note.contentHtml }} /> : <p className="question-note-summary"><SummaryText>{note.summary}</SummaryText></p>}
              {note.question && <div className="question-note-details">
                <div className="question-detail-wide"><span>Enunciado original</span><p>{note.question}</p></div>
                <div><span>Resposta correta</span><p>{note.correctAnswer}</p></div>
                {note.incorrectAnswers.length > 0 && <div><span>Respostas incorretas</span><ul>{note.incorrectAnswers.map((answer, index) => <li key={`${answer}-${index}`}>{answer}</li>)}</ul></div>}
                {note.correctExplanation && <div className="question-detail-correct"><span>Por que está correta?</span><p>{note.correctExplanation}</p></div>}
                {note.incorrectExplanations.length > 0 && <div className="question-detail-wide"><span>Por que as outras estão erradas?</span><ul className="question-explanation-list">{note.incorrectExplanations.map((item, index) => <li key={`${item.alternative}-${index}`}><strong>{item.alternative}</strong><p>{item.explanation}</p></li>)}</ul></div>}
                {note.bankTraps && <div><span>Pegadinhas da banca</span><p>{note.bankTraps}</p></div>}
                {note.conflictWarning && <div className="question-detail-warning"><span>Atenção ao gabarito</span><p>{note.conflictWarning}</p></div>}
              </div>}
              </div>
              <footer>
                <button type="button" onClick={() => toggleExpanded(note.id)}><Eye /> {expanded ? "Recolher" : "Visualizar"}</button>
                <button type="button" onClick={() => openEdit(note)}><Pencil /> Editar</button>
                <button type="button" onClick={() => void copyNote(note)}><Copy /> Copiar</button>
                <AlertDialog><AlertDialogTrigger asChild><button type="button" className="danger"><Trash2 /> Excluir</button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir este registro?</AlertDialogTitle><AlertDialogDescription>O resumo e a questão original serão removidos permanentemente.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => void deleteNote(note)}>Excluir</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
              </footer>
            </div>
          </article>;
              })}</div> : oldNotes.length === 0 && <p className="question-subject-empty">{query.trim() ? "Nenhum registro encontrado nesta pesquisa." : "Nenhum erro registrado nesta matéria ainda."}</p>}
              {oldNotes.length > 0 && <details className="legacy-error-records"><summary>Registros anteriores ({oldNotes.length})</summary><p>Registros anteriores e seus flashcards continuam salvos para consulta.</p><div className="legacy-error-list">{oldNotes.map((note) => <article className="legacy-error-card" key={note.id}><span>{note.subjectName}</span><h3>{note.title}</h3><dl><dt>O que eu errei?</dt><dd>{note.mistake}</dd><dt>Resposta correta</dt><dd>{note.correctAnswer}</dd>{note.reason && <><dt>Por que eu errei?</dt><dd>{note.reason}</dd></>}</dl></article>)}</div></details>}
            </div>}
          </section>;
        })}
      </section>}

    <Dialog open={dialogOpen} onOpenChange={(open) => { if (!saving && !uploading) setDialogOpen(open); }}>
      <DialogContent className="question-note-dialog">
        <DialogHeader><DialogTitle>{editingId ? "Editar erro" : "Registrar erro"}</DialogTitle><DialogDescription>Escreva e formate seu registro do seu jeito.</DialogDescription></DialogHeader>
        <form id="question-note-form" className="question-note-form" onSubmit={saveNote}>
          <div className="question-form-row">
            <label><span>Matéria</span><select required value={draft.subjectId} onChange={(event) => updateDraft("subjectId", event.target.value)}><option value="">Selecione</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
          </div>
          <label><span>Título do erro</span><input required value={draft.title} maxLength={120} onChange={(event) => updateDraft("title", event.target.value)} placeholder="Ex.: Regra da crase" /></label>
          <label className={priorityStyles.option}><input type="checkbox" checked={draft.isPriority} onChange={(event) => updateDraft("isPriority", event.target.checked)} /><span><strong>Marcar como prioridade</strong><small>Este erro aparecerá primeiro na matéria.</small></span><Star aria-hidden="true" /></label>
          <ErrorRichEditor initialHtml={editorInitialHtml} subjectId={draft.subjectId} onChange={setEditorHtml} onBusyChange={setUploading} />
          {formError && <p className="question-form-error" role="alert">{formError}</p>}
        </form>
        <DialogFooter><Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={saving || uploading}>Cancelar</Button><Button type="submit" form="question-note-form" disabled={saving || uploading}><Save /> {saving ? "Salvando…" : "Salvar erro"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
