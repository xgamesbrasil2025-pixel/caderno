"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, Check, CheckCircle2, ChevronDown, ChevronRight, NotebookPen, RotateCcw, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import styles from "./error-review-reminder.module.css";

type ReviewNote = { type: "question" | "legacy"; id: string; subjectName: string; title: string; isPriority: boolean; contentHtml: string; question: string; correctAnswer: string; incorrectAnswers: string[]; incorrectExplanations: { alternative: string; explanation: string }[]; correctExplanation: string; summary: string; bankTraps: string; conflictWarning: string; reason: string; reviewed: boolean };
type ReviewState = { cycle: { id: string; startDate: string } | null; day: number | null; notes: ReviewNote[] };

function localDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function SummaryText({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => part.startsWith("**") && part.endsWith("**") ? <strong key={index}>{part.slice(2, -2)}</strong> : part)}</>;
}

export function ErrorReviewReminder() {
  const [state, setState] = useState<ReviewState | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const request = useCallback(async (action?: string, extra: Record<string, unknown> = {}) => {
    const date = localDate();
    const response = await fetch(action ? "/api/error-reviews" : `/api/error-reviews?date=${date}`, action ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, date, ...extra }) } : { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Não foi possível carregar a revisão.");
    return result as ReviewState;
  }, []);

  const load = useCallback(async () => {
    try {
      let next = await request();
      if (next.notes.length && (!next.cycle || (next.day !== null && next.day > 7))) next = await request("start");
      setState(next);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível carregar a revisão."); }
  }, [request]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void load(), 0);
    const onVisibility = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => void load(), 60000);
    return () => { window.clearTimeout(initialLoad); document.removeEventListener("visibilitychange", onVisibility); window.clearInterval(timer); };
  }, [load]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (busy) return;
    setBusy(true);
    try { setState(await request(action, extra)); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível salvar a revisão."); }
    finally { setBusy(false); }
  }

  if (!state && !error) return null;
  const active = !!state?.cycle && state.day !== null && state.day >= 1 && state.day <= 7;
  const expired = !!state?.cycle && (state.day ?? 0) > 7;
  const pending = state?.notes.filter((note) => !note.reviewed) ?? [];
  const done = (state?.notes.length ?? 0) - pending.length;

  return <>
    <div className="stat"><span><NotebookPen /></span><p>Caderno de erros</p><strong>{state ? state.notes.length : "—"}</strong></div>
    <section className={`${styles.card} ${active && pending.length ? styles.pending : ""}`} aria-label="Revisão dos erros">
      <div className={styles.topline}><span>REVISÃO DOS ERROS</span>{active && <span className={styles.day}>DIÁRIA</span>}</div>
      <div className={styles.main}>
        <div className={styles.icon}>{active && !pending.length ? <CheckCircle2 size={21} /> : <BellRing size={21} />}</div>
        <div className={styles.copy}>
          <h2>{!state ? "Revisão indisponível" : !state.notes.length ? "Seu caderno está esperando seus erros" : !active ? "Sua revisão está sendo preparada" : pending.length ? `${pending.length} ${pending.length === 1 ? "erro para revisar hoje" : "erros para revisar hoje"}` : "Revisão de hoje concluída!"}</h2>
          <p className={styles.detail}>{error || (!state?.notes.length ? "Ao registrar um erro, sua revisão diária começa aqui." : active ? `${done} de ${state.notes.length} revisados hoje` : "Acompanhe seus erros todos os dias.")}</p>
        </div>
      </div>
      <div className={styles.bottom}>
        {active && <div className={styles.progress} role="progressbar" aria-label="Erros revisados hoje" aria-valuemin={0} aria-valuemax={state.notes.length} aria-valuenow={done}><span style={{ width: `${state.notes.length ? done / state.notes.length * 100 : 0}%` }} /></div>}
        {active && pending.length > 0 && <button className={styles.action} onClick={() => setOpen(true)}>Revisar agora <ChevronRight size={16} /></button>}
        {active && !pending.length && state.notes.length > 0 && <button className={styles.action} onClick={() => setOpen(true)}><Check size={14} /> Ver revisões</button>}
        {expired && !!state?.notes.length && <button className={styles.action} disabled={busy} onClick={() => void act("start")}><RotateCcw size={14} /> Atualizar revisão</button>}
        {error && <button className={styles.action} onClick={() => void load()}>Tentar novamente</button>}
      </div>
    </section>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className={styles.dialog}>
        <DialogHeader><DialogTitle>Revisão dos seus erros</DialogTitle><DialogDescription>{active ? `${done} de ${state?.notes.length ?? 0} revisados hoje` : "Sua revisão diária"}</DialogDescription></DialogHeader>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {active && state.notes.length ? <div className={styles.reviewList}>
          <p className={styles.listHint}>Abra um erro para ler o conteúdo e marcar a revisão.</p>
          {state.notes.map((note) => <details key={`${note.type}:${note.id}`} className={`${styles.reviewItem} ${note.reviewed ? styles.reviewed : styles.awaiting}`}>
            <summary className={styles.reviewSummary}>
              <span className={styles.statusDot} aria-hidden="true" />
              <span className={styles.itemHeading}><strong>{note.title}</strong><small>{note.subjectName}{note.isPriority && <span className={styles.priority}><Star size={11} aria-hidden="true" /> Prioridade</span>}</small></span>
              <span className={styles.statusText}>{note.reviewed ? "Revisado" : "Pendente"}</span>
              <ChevronDown size={17} className={styles.chevron} aria-hidden="true" />
            </summary>
            <div className={styles.itemContent}>
              {note.contentHtml && <div className="summary-preview-content error-rich-preview" dangerouslySetInnerHTML={{ __html: note.contentHtml }} />}
              {(note.question || note.correctAnswer || note.summary || note.reason || note.bankTraps || note.conflictWarning || note.incorrectAnswers.length > 0 || note.incorrectExplanations.length > 0) && <div className={styles.noteText}>
                {note.question && <p><strong>Registro</strong><br />{note.question}</p>}
                {note.correctAnswer && <p><strong>Resposta correta</strong><br />{note.correctAnswer}</p>}
                {note.incorrectAnswers.length > 0 && <div><strong>Respostas incorretas</strong><ul>{note.incorrectAnswers.map((answer, index) => <li key={index}>{answer}</li>)}</ul></div>}
                {note.correctExplanation && <p><strong>Explicação</strong><br />{note.correctExplanation}</p>}
                {note.incorrectExplanations.length > 0 && <div><strong>Por que as outras estão erradas?</strong><ul>{note.incorrectExplanations.map((item, index) => <li key={index}><strong>{item.alternative}</strong>: {item.explanation}</li>)}</ul></div>}
                {note.summary && <p><strong>Resumo</strong><br /><SummaryText text={note.summary} /></p>}
                {note.reason && <p><strong>Observações</strong><br />{note.reason}</p>}
                {note.bankTraps && <p><strong>Pegadinhas</strong><br />{note.bankTraps}</p>}
                {note.conflictWarning && <p><strong>Atenção ao gabarito</strong><br />{note.conflictWarning}</p>}
              </div>}
              {note.reviewed ? <p className={styles.reviewedMessage}><CheckCircle2 size={16} /> Revisão concluída hoje</p> : <Button disabled={busy} onClick={() => void act("review", { cycleId: state.cycle?.id, type: note.type, id: note.id })}><Check size={17} /> Concluir revisão</Button>}
            </div>
          </details>)}
        </div> : <div className={styles.finished}><CheckCircle2 size={32} /><strong>{active ? "Nenhum erro registrado." : "Revisão indisponível no momento."}</strong><p>{active ? "Seus erros aparecerão aqui quando forem cadastrados." : "Volte ao início para atualizar sua revisão."}</p><Button variant="outline" onClick={() => setOpen(false)}>Fechar</Button></div>}
      </DialogContent>
    </Dialog>
  </>;
}
