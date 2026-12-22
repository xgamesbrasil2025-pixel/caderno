"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown, ArrowUp, Award, BarChart3, BookMarked, Bot, BrainCircuit, Check, ChevronRight, ClipboardCheck, Clock3, Copy,
  FileCheck2, FilePenLine, FileText, GraduationCap, Heart, History, ImagePlus, Lightbulb, ListChecks, MessageCircle,
  NotebookPen, PanelRightClose, Play, Plus, RefreshCw, Save, Search, Send, ShieldCheck, Sparkles, Target,
  TimerReset, Trash2, Upload, WandSparkles, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { compressStudyImage } from "@/lib/study-image-client";

type WritingSection = "dashboard" | "learn" | "builder" | "skeletons" | "adapt" | "practice" | "notebook" | "themes" | "repertoires" | "models" | "simulations" | "corrections" | "errors" | "training" | "evolution";
type Theme = { id: string; title: string; prompt: string; category: string; difficulty: string; sourceType: string; rules: string; favorite: boolean; updatedAt: string };
type Skeleton = { id: string; title: string; introduction: string; development1: string; development2: string; conclusion: string; customMarkers: string[]; favorite: boolean; originalId: string | null; updatedAt: string };
type Introduction = { id: string; themeId: string | null; themeTitle: string; understanding: string; thesis: string; argument1: string; argument2: string; assembled: string; mode: string; analysis: Record<string, unknown>; updatedAt: string };
type Essay = { id: string; themeId: string | null; title: string; mode: "DIGITAL" | "MANUSCRITO"; status: string; content: string; planning: Record<string, string>; wordCount: number; lineEstimate: number; durationSeconds: number; currentVersion: number; updatedAt: string };
type EssayVersion = { id: string; essayId: string; version: number; content: string; wordCount: number; createdAt: string };
type Manuscript = { id: string; essayId: string; fileId: string; pageNumber: number; contentType: string; transcription: string; uncertaintyNotes: string; confirmed: boolean };
type Criterion = { name: string; score: number; maxScore: number; justification: string; suggestion: string };
type Correction = { id: string; essayId: string; bank: string; score: number; maxScore: number; criteria: Criterion[]; feedback: string; model: string; createdAt: string };
type WritingError = { id: string; essayId: string | null; type: string; excerpt: string; explanation: string; gravity: string; exercise: string; status: string; updatedAt: string };
type Repertoire = { id: string; title: string; category: string; content: string; source: string; verified: boolean; favorite: boolean; updatedAt: string };
type Conversation = { id: string; threadId: string; mode: string; role: "user" | "assistant"; content: string; context: Record<string, unknown>; createdAt: string };
type LessonProgress = { lessonId: string; completed: boolean; score: number };
type Simulation = { id: string; themeId: string; essayId: string | null; mode: string; bank: string; timeLimitMinutes: number; lineLimit: number; status: string; createdAt: string };
type EssayPlanning = { thesis: string; argument1: string; argument2: string; conclusion: string };
type WritingData = { themes: Theme[]; skeletons: Skeleton[]; introductions: Introduction[]; essays: Essay[]; versions: EssayVersion[]; manuscripts: Manuscript[]; corrections: Correction[]; errors: WritingError[]; repertoires: Repertoire[]; conversations: Conversation[]; progress: LessonProgress[]; simulations: Simulation[] };

const emptyData: WritingData = { themes: [], skeletons: [], introductions: [], essays: [], versions: [], manuscripts: [], corrections: [], errors: [], repertoires: [], conversations: [], progress: [], simulations: [] };
const lessonModules = [
  { id: "fundamentos", title: "Fundamentos", subtitle: "Tema, problema central e tese", lessons: ["Dissertação argumentativa", "Interpretação do tema", "Problema central", "Formulação da tese"] },
  { id: "introducao", title: "Introdução", subtitle: "Tese + argumento 1 + argumento 2", lessons: ["Construção de frases", "Seleção de argumentos", "Conectivos", "Clareza e objetividade"] },
  { id: "desenvolvimento", title: "Desenvolvimento", subtitle: "Explicar, fundamentar e relacionar", lessons: ["Tópico frasal", "Fundamentação", "Repertório", "Causa e consequência"] },
  { id: "conclusao", title: "Conclusão", subtitle: "Síntese e fechamento coerente", lessons: ["Retomada da tese", "Síntese", "Intervenção quando exigida", "Fechamento"] },
  { id: "adaptacao", title: "Adaptação de esqueletos", subtitle: "Estrutura sem texto genérico", lessons: ["Campos adaptáveis", "Argumentos pertinentes", "Repertórios", "Temas diferentes"] },
];
const criteria = ["Atendimento ao tema", "Estrutura", "Tese", "Argumentação", "Coerência", "Coesão", "Gramática", "Ortografia", "Pontuação", "Repertório", "Conclusão"];
const sections: Array<{ id: WritingSection; label: string; icon: ReactNode }> = [
  { id: "dashboard", label: "Painel", icon: <Target /> }, { id: "learn", label: "Aprender", icon: <GraduationCap /> },
  { id: "builder", label: "Construir introdução", icon: <WandSparkles /> }, { id: "skeletons", label: "Meus esqueletos", icon: <BookMarked /> },
  { id: "adapt", label: "Adaptar esqueleto", icon: <RefreshCw /> }, { id: "practice", label: "Praticar redação", icon: <FilePenLine /> },
  { id: "notebook", label: "Redação no caderno", icon: <NotebookPen /> }, { id: "themes", label: "Temas", icon: <Search /> },
  { id: "repertoires", label: "Repertórios", icon: <Lightbulb /> }, { id: "models", label: "Modelos", icon: <FileCheck2 /> },
  { id: "simulations", label: "Simulados", icon: <Clock3 /> }, { id: "corrections", label: "Correções", icon: <ClipboardCheck /> },
  { id: "errors", label: "Meus erros", icon: <ListChecks /> }, { id: "training", label: "Treinamentos", icon: <BrainCircuit /> },
  { id: "evolution", label: "Minha evolução", icon: <BarChart3 /> },
];

const words = (value: string) => value.trim() ? value.trim().split(/\s+/).length : 0;
const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

export function WritingModule({ onStatus }: { onStatus: (value: string) => void }) {
  const [data, setData] = useState<WritingData>(emptyData);
  const [section, setSection] = useState<WritingSection>("dashboard");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [professorOpen, setProfessorOpen] = useState(false);
  const [professorMode, setProfessorMode] = useState<"ENSINO" | "TREINAMENTO">("TREINAMENTO");
  const [threadId, setThreadId] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState("");
  const [themeId, setThemeId] = useState("");
  const [understanding, setUnderstanding] = useState("");
  const [thesis, setThesis] = useState("");
  const [argument1, setArgument1] = useState("");
  const [argument2, setArgument2] = useState("");
  const [assembled, setAssembled] = useState("");
  const [builderMode, setBuilderMode] = useState("GUIADO");
  const [analysis, setAnalysis] = useState<Record<string, unknown>>({});
  const [marksOn, setMarksOn] = useState(true);
  const [skeletonForm, setSkeletonForm] = useState({ id: "", title: "Meu esqueleto", introduction: "[TESE]. Nesse contexto, [ARGUMENTO 1] e [ARGUMENTO 2] merecem análise.", development1: "Em primeiro lugar, [ARGUMENTO 1]. [REPERTÓRIO]. [EXPLICAÇÃO].", development2: "Além disso, [ARGUMENTO 2]. [REPERTÓRIO]. [EXPLICAÇÃO].", conclusion: "Portanto, [AGENTE] deve [AÇÃO], por meio de [MEIO], a fim de [FINALIDADE].", customMarkers: [] as string[] });
  const [adaptSkeletonId, setAdaptSkeletonId] = useState("");
  const [adaptMode, setAdaptMode] = useState("APRENDIZADO");
  const [adapted, setAdapted] = useState<Record<string, string | number | string[]> | null>(null);
  const [essayId, setEssayId] = useState("");
  const [essayTitle, setEssayTitle] = useState("Minha redação");
  const [essayContent, setEssayContent] = useState("");
  const [planning, setPlanning] = useState({ thesis: "", argument1: "", argument2: "", conclusion: "" });
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [planningOpen, setPlanningOpen] = useState(true);
  const [bank, setBank] = useState("Concurso público / PMBA");
  const [latestCorrection, setLatestCorrection] = useState<Record<string, unknown> | null>(null);
  const [themeForm, setThemeForm] = useState({ title: "", category: "Sociedade", difficulty: "INTERMEDIÁRIO", sourceType: "PRÓPRIO", prompt: "", rules: "" });
  const [repertoireForm, setRepertoireForm] = useState({ title: "", category: "Sociedade", content: "", source: "", verified: false });
  const uploadRef = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/writing", { cache: "no-store" });
    const result = await response.json().catch(() => ({})) as WritingData & { error?: string };
    if (!response.ok) throw new Error(result.error || "Não foi possível carregar o módulo de Redação.");
    setData(result);
    setThemeId((current) => current || result.themes[0]?.id || "");
    setAdaptSkeletonId((current) => current || result.skeletons[0]?.id || "");
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/writing", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json().catch(() => ({})) as WritingData & { error?: string };
        if (!response.ok) throw new Error(result.error || "Não foi possível carregar o módulo de Redação.");
        return result;
      })
      .then((result) => {
        if (!active) return;
        setData(result);
        setThemeId((current) => current || result.themes[0]?.id || "");
        setAdaptSkeletonId((current) => current || result.skeletons[0]?.id || "");
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setLoading(false);
        onStatus(error instanceof Error ? error.message : "Falha ao carregar Redação.");
      });
    return () => { active = false; };
  }, [onStatus]);
  useEffect(() => { if (!timerRunning) return; const timer = window.setInterval(() => setTimerSeconds((value) => value + 1), 1000); return () => window.clearInterval(timer); }, [timerRunning]);
  useEffect(() => {
    if (!essayId) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => void post({ action: "essaySave", id: essayId, themeId, title: essayTitle, mode: "DIGITAL", status: "RASCUNHO", content: essayContent, planning, durationSeconds: timerSeconds }, false).then(() => onStatus("Rascunho salvo automaticamente.")).catch(() => onStatus("O rascunho continua aberto; não foi possível salvar agora.")), 1200);
    return () => { if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [essayContent, planning, timerSeconds, essayId]);

  async function post(payload: Record<string, unknown>, reload = true) {
    const response = await fetch("/api/writing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json().catch(() => ({})) as Record<string, unknown> & { error?: string };
    if (!response.ok) throw new Error(result.error || "Não foi possível concluir esta ação.");
    if (reload) await load();
    return result;
  }

  const selectedTheme = data.themes.find((item) => item.id === themeId);
  const selectedEssay = data.essays.find((item) => item.id === essayId);
  const activeMessages = data.conversations.filter((item) => item.threadId === threadId);
  const completedLessons = new Set(data.progress.filter((item) => item.completed).map((item) => item.lessonId));
  const averageScore = data.corrections.length ? Math.round(data.corrections.reduce((sum, item) => sum + item.score, 0) / data.corrections.length) : 0;
  const bestScore = data.corrections.length ? Math.max(...data.corrections.map((item) => item.score)) : 0;

  function startNewEssay(mode: "DIGITAL" | "MANUSCRITO" = "DIGITAL") {
    const id = crypto.randomUUID();
    setEssayId(id); setEssayTitle(selectedTheme?.title || "Minha redação"); setEssayContent(""); setPlanning({ thesis: "", argument1: "", argument2: "", conclusion: "" }); setTimerSeconds(0);
    void post({ action: "essaySave", id, themeId, title: selectedTheme?.title || "Minha redação", mode, status: "RASCUNHO", content: "", planning: {}, durationSeconds: 0 }).then(() => { setSection(mode === "MANUSCRITO" ? "notebook" : "practice"); onStatus("Rascunho criado."); }).catch((error) => onStatus(error instanceof Error ? error.message : "Não foi possível criar o rascunho."));
  }

  function openEssay(essay: Essay) {
    setEssayId(essay.id); setThemeId(essay.themeId || data.themes[0]?.id || ""); setEssayTitle(essay.title); setEssayContent(essay.content); setPlanning({ thesis: essay.planning.thesis || "", argument1: essay.planning.argument1 || "", argument2: essay.planning.argument2 || "", conclusion: essay.planning.conclusion || "" }); setTimerSeconds(essay.durationSeconds); setSection(essay.mode === "MANUSCRITO" ? "notebook" : "practice");
  }

  async function runAi(payload: Record<string, unknown>, success: string) {
    if (busy) return null;
    setBusy(true); onStatus("Professor IA está analisando…");
    try { const result = await post(payload, false); onStatus(success); return result; }
    catch (error) { onStatus(error instanceof Error ? error.message : "Não foi possível usar a IA agora."); return null; }
    finally { setBusy(false); }
  }

  async function analyzeTheme() {
    const result = await runAi({ action: "analyzeTheme", theme: selectedTheme?.title || "", understanding }, "Tema analisado. Continue pela tese.");
    if (result) setAnalysis((current) => ({ ...current, theme: result }));
  }
  async function analyzePart(part: "thesis" | "argument1" | "argument2") {
    const result = await runAi({ action: "analyzePart", part, theme: selectedTheme?.title || "", thesis, argument1, argument2 }, "Análise pronta. Veja o retorno do professor.");
    if (result) setAnalysis((current) => ({ ...current, [part]: result }));
  }
  async function buildIntroduction() {
    const result = await runAi({ action: "assembleIntroduction", theme: selectedTheme?.title || "", thesis, argument1, argument2 }, "Introdução montada para sua revisão.");
    if (result) { setAssembled(String(result.introduction || "")); setAnalysis((current) => ({ ...current, assembled: result })); }
  }
  async function saveIntroduction() {
    await post({ action: "introductionSave", themeId, themeTitle: selectedTheme?.title || "", understanding, thesis, argument1, argument2, assembled, mode: builderMode, analysis });
    onStatus("Introdução salva no seu histórico.");
  }
  async function saveAsSkeleton() {
    await post({ action: "skeletonSave", title: `Introdução — ${selectedTheme?.title || "Tema"}`, introduction: assembled.replace(selectedTheme?.title || "", "[TEMA]"), development1: "[ARGUMENTO 1]. [REPERTÓRIO]. [EXPLICAÇÃO].", development2: "[ARGUMENTO 2]. [REPERTÓRIO]. [EXPLICAÇÃO].", conclusion: "[AGENTE] deve [AÇÃO], por meio de [MEIO], a fim de [FINALIDADE].", customMarkers: [] });
    onStatus("Introdução transformada em esqueleto reutilizável."); setSection("skeletons");
  }
  async function saveSkeleton() {
    await post({ action: "skeletonSave", ...skeletonForm });
    setSkeletonForm((current) => ({ ...current, id: "" })); onStatus("Esqueleto salvo.");
  }

  async function rewriteSection(sectionName: string, text: string) {
    return runAi({ action: "rewrite", theme: selectedTheme?.title || "", section: sectionName, text }, "Análise de reescrita pronta. Você decide o que aplicar.");
  }
  async function adaptSkeleton() {
    const result = await runAi({ action: "adaptSkeleton", skeletonId: adaptSkeletonId, theme: selectedTheme?.title || "", mode: adaptMode }, "Adaptação pronta. O esqueleto original foi preservado.");
    if (result) setAdapted(result as Record<string, string | number | string[]>);
  }
  async function saveAdapted() {
    if (!adapted) return;
    await post({ action: "skeletonSave", title: `Adaptação — ${selectedTheme?.title || "Tema"}`, introduction: adapted.introduction, development1: adapted.development1, development2: adapted.development2, conclusion: adapted.conclusion, originalId: String(adapted.originalId || adaptSkeletonId), customMarkers: [] });
    onStatus("Versão adaptada salva sem alterar o original.");
  }
  async function sendProfessor() {
    const outgoing = message.trim(); if (!outgoing || busy) return; setMessage("");
    const result = await runAi({ action: "professor", threadId, mode: professorMode, message: outgoing, context: { section, theme: selectedTheme?.title, essayId, essay: essayContent.slice(0, 8000), thesis, argument1, argument2, skeletonId: adaptSkeletonId } }, "Professor IA respondeu.");
    if (result?.threadId) setThreadId(String(result.threadId)); await load();
  }
  async function saveEssaySnapshot() {
    if (!essayId) return;
    await post({ action: "essaySave", id: essayId, themeId, title: essayTitle, mode: selectedEssay?.mode || "DIGITAL", status: "FINALIZADA", content: essayContent, planning, durationSeconds: timerSeconds, snapshot: true });
    onStatus("Versão salva no histórico.");
  }
  async function correctEssay() {
    if (!essayId) return;
    const result = await runAi({ action: "correctEssay", essayId, bank, criteria }, "Correção estimada salva e Raio-X atualizado.");
    if (result) { setLatestCorrection(result); await load(); setSection("corrections"); }
  }
  async function uploadPages(files: FileList | null) {
    if (!files?.length || !essayId) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const optimized = await compressStudyImage(file);
        const form = new FormData(); form.append("image", optimized); form.append("browserPrepared", "1"); form.append("essayId", essayId);
        const response = await fetch("/api/writing-manuscripts", { method: "POST", body: form });
        const result = await response.json().catch(() => ({})) as { error?: string };
        if (!response.ok) throw new Error(result.error || "Falha no envio.");
      }
      await load(); onStatus("Páginas otimizadas e enviadas em ordem.");
    } catch (error) { onStatus(error instanceof Error ? error.message : "Não foi possível enviar as páginas."); }
    finally { setBusy(false); if (uploadRef.current) uploadRef.current.value = ""; }
  }
  async function transcribePage(page: Manuscript) {
    const result = await runAi({ action: "transcribeManuscript", manuscriptId: page.id }, `Página ${page.pageNumber} transcrita para sua revisão.`);
    if (result) await load();
  }

  if (loading) return <div className="writing-loading"><RefreshCw className="spin" /><p>Preparando seu espaço de Redação…</p></div>;

  return <div className="writing-page">
    <header className="writing-header"><div><p className="eyebrow">PREPARAÇÃO DISCURSIVA</p><h1>Redação</h1><p>Aprenda, pratique no digital ou no caderno e evolua com orientação contextual.</p></div><div className="writing-header-stats"><span><b>{data.essays.length}</b> redações</span><span><b>{averageScore || "—"}</b> média</span></div></header>
    <div className="writing-layout">
      <aside className="writing-nav" aria-label="Navegação de Redação">{sections.map((item) => <button key={item.id} className={section === item.id ? "active" : ""} onClick={() => setSection(item.id)}>{item.icon}<span>{item.label}</span></button>)}</aside>
      <section className="writing-workspace">
        {section === "dashboard" && <WritingDashboard data={data} averageScore={averageScore} bestScore={bestScore} onSection={setSection} onNew={() => startNewEssay("DIGITAL")} />}
        {section === "learn" && <LearnView progress={completedLessons} onToggle={async (lessonId, completed) => { await post({ action: "progress", lessonId, completed, score: completed ? 100 : 0 }); onStatus(completed ? "Aula concluída." : "Aula reaberta."); }} onBuilder={() => setSection("builder")} />}
        {section === "builder" && <BuilderView themes={data.themes} themeId={themeId} setThemeId={setThemeId} mode={builderMode} setMode={setBuilderMode} understanding={understanding} setUnderstanding={setUnderstanding} thesis={thesis} setThesis={setThesis} argument1={argument1} setArgument1={setArgument1} argument2={argument2} setArgument2={setArgument2} assembled={assembled} setAssembled={setAssembled} analysis={analysis} marksOn={marksOn} setMarksOn={setMarksOn} busy={busy} onAnalyzeTheme={analyzeTheme} onAnalyzePart={analyzePart} onBuild={buildIntroduction} onSave={saveIntroduction} onSkeleton={saveAsSkeleton} />}
        {section === "skeletons" && <SkeletonsView items={data.skeletons} form={skeletonForm} setForm={setSkeletonForm} busy={busy} onSave={saveSkeleton} onEdit={(item) => setSkeletonForm({ id: item.id, title: item.title, introduction: item.introduction, development1: item.development1, development2: item.development2, conclusion: item.conclusion, customMarkers: item.customMarkers })} onDuplicate={(item) => setSkeletonForm({ id: "", title: `${item.title} — cópia`, introduction: item.introduction, development1: item.development1, development2: item.development2, conclusion: item.conclusion, customMarkers: item.customMarkers })} onFavorite={async (item) => { await post({ action: "skeletonFavorite", id: item.id, favorite: !item.favorite }); onStatus(item.favorite ? "Esqueleto removido dos favoritos." : "Esqueleto favoritado."); }} onDelete={async (id) => { await post({ action: "skeletonDelete", id }); onStatus("Esqueleto excluído."); }} />}
        {section === "adapt" && <AdaptView themes={data.themes} skeletons={data.skeletons} themeId={themeId} setThemeId={setThemeId} skeletonId={adaptSkeletonId} setSkeletonId={setAdaptSkeletonId} mode={adaptMode} setMode={setAdaptMode} adapted={adapted} busy={busy} onAdapt={adaptSkeleton} onSave={saveAdapted} onPractice={() => { if (!adapted) return; const id = crypto.randomUUID(); setEssayId(id); setEssayTitle(selectedTheme?.title || "Redação adaptada"); setEssayContent([adapted.introduction, adapted.development1, adapted.development2, adapted.conclusion].map(String).join("\n\n")); setSection("practice"); }} />}
        {section === "practice" && <PracticeView themes={data.themes} essays={data.essays.filter((item) => item.mode === "DIGITAL")} versions={data.versions.filter((item) => item.essayId === essayId)} selectedTheme={themeId} setTheme={setThemeId} essayId={essayId} title={essayTitle} setTitle={setEssayTitle} content={essayContent} setContent={setEssayContent} planning={planning} setPlanning={setPlanning} planningOpen={planningOpen} setPlanningOpen={setPlanningOpen} seconds={timerSeconds} running={timerRunning} setRunning={setTimerRunning} onNew={() => startNewEssay("DIGITAL")} onOpen={openEssay} onSnapshot={saveEssaySnapshot} onCorrect={correctEssay} onRewrite={rewriteSection} busy={busy} />}
        {section === "notebook" && <NotebookView themes={data.themes} essays={data.essays.filter((item) => item.mode === "MANUSCRITO")} manuscripts={data.manuscripts.filter((item) => item.essayId === essayId)} themeId={themeId} setThemeId={setThemeId} essayId={essayId} seconds={timerSeconds} running={timerRunning} setRunning={setTimerRunning} uploadRef={uploadRef} onNew={() => startNewEssay("MANUSCRITO")} onOpen={openEssay} onUpload={uploadPages} onTranscribe={transcribePage} onConfirm={async (page, transcription) => { await post({ action: "manuscriptConfirm", manuscriptId: page.id, transcription }); onStatus("Transcrição confirmada e texto consolidado."); }} onMove={async (page, direction) => { await post({ action: "manuscriptMove", manuscriptId: page.id, direction }); onStatus("Ordem das páginas atualizada."); }} onCorrect={correctEssay} busy={busy} />}
        {section === "themes" && <ThemesView themes={data.themes} form={themeForm} setForm={setThemeForm} onSave={async () => { await post({ action: "themeSave", ...themeForm }); setThemeForm({ title: "", category: "Sociedade", difficulty: "INTERMEDIÁRIO", sourceType: "PRÓPRIO", prompt: "", rules: "" }); onStatus("Tema salvo."); }} onFavorite={async (item) => { await post({ action: "themeFavorite", id: item.id, favorite: !item.favorite }); }} onUse={(id) => { setThemeId(id); setSection("builder"); }} />}
        {section === "repertoires" && <RepertoiresView items={data.repertoires} form={repertoireForm} setForm={setRepertoireForm} onSave={async () => { await post({ action: "repertoireSave", ...repertoireForm }); setRepertoireForm({ title: "", category: "Sociedade", content: "", source: "", verified: false }); onStatus("Repertório salvo."); }} onFavorite={async (item) => { await post({ action: "repertoireFavorite", id: item.id, favorite: !item.favorite }); onStatus(item.favorite ? "Repertório removido dos favoritos." : "Repertório favoritado."); }} />}
        {section === "models" && <ModelsView skeletons={data.skeletons} introductions={data.introductions} />}
        {section === "simulations" && <SimulationsView themes={data.themes} items={data.simulations} themeId={themeId} setThemeId={setThemeId} onCreate={async (values) => { await post({ action: "simulationSave", themeId, ...values }); onStatus("Simulado criado. Durante a prova, o Professor IA fica indisponível."); }} />}
        {section === "corrections" && <CorrectionsView corrections={data.corrections} essays={data.essays} latest={latestCorrection} bank={bank} setBank={setBank} onOpenEssay={openEssay} />}
        {section === "errors" && <ErrorsView items={data.errors} onStatusChange={async (id, status) => { await post({ action: "errorStatus", id, status }); onStatus("Revisão do erro atualizada."); }} />}
        {section === "training" && <TrainingView onGo={(target) => setSection(target)} />}
        {section === "evolution" && <EvolutionView data={data} averageScore={averageScore} bestScore={bestScore} />}
      </section>
    </div>
    <button className="professor-fab" onClick={() => setProfessorOpen(true)}><Bot /><span>Professor IA</span></button>
    {professorOpen && <aside className="professor-panel" role="dialog" aria-label="Professor IA"><header><div><span><Bot /></span><div><strong>Professor IA</strong><small>Contexto desta atividade</small></div></div><button onClick={() => setProfessorOpen(false)} aria-label="Fechar Professor IA"><X /></button></header><div className="professor-modes"><button className={professorMode === "ENSINO" ? "active" : ""} onClick={() => setProfessorMode("ENSINO")}>Modo Ensino</button><button className={professorMode === "TREINAMENTO" ? "active" : ""} onClick={() => setProfessorMode("TREINAMENTO")}>Modo Treinamento</button></div><div className="professor-context"><span>{selectedTheme?.title || "Sem tema selecionado"}</span><span>{sections.find((item) => item.id === section)?.label}</span></div><div className="professor-messages">{activeMessages.length ? activeMessages.map((item) => <div key={item.id} className={item.role === "assistant" ? "assistant" : "student"}><b>{item.role === "assistant" ? "Professor" : "Você"}</b><p>{item.content}</p></div>) : <div className="professor-empty"><MessageCircle /><p>{professorMode === "TREINAMENTO" ? "Conte o que você tentou. Vou orientar com perguntas e pistas." : "Pergunte um conceito ou peça uma demonstração."}</p></div>}</div><div className="professor-compose"><Textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Escreva sua dúvida…" onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendProfessor(); } }} /><Button onClick={() => void sendProfessor()} disabled={busy || !message.trim()}><Send /></Button></div></aside>}
  </div>;
}

function PanelTitle({ eyebrow, title, text, action }: { eyebrow: string; title: string; text: string; action?: ReactNode }) { return <header className="writing-panel-title"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2><p>{text}</p></div>{action}</header>; }
function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) { return <label className="writing-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }
function AiFeedback({ value }: { value: unknown }) { if (!value || typeof value !== "object") return null; const row = value as Record<string, unknown>; return <div className="ai-feedback"><Sparkles /><div><b>{typeof row.feedback === "string" ? row.feedback : typeof row.understandingFeedback === "string" ? row.understandingFeedback : "Análise concluída."}</b>{typeof row.guidingQuestion === "string" && <p>{row.guidingQuestion}</p>}{Array.isArray(row.improvements) && <ul>{row.improvements.map((item) => <li key={String(item)}>{String(item)}</li>)}</ul>}</div></div>; }

function WritingDashboard({ data, averageScore, bestScore, onSection, onNew }: { data: WritingData; averageScore: number; bestScore: number; onSection: (value: WritingSection) => void; onNew: () => void }) { const pending = data.errors.filter((item) => item.status !== "SUPERADO").length; return <><PanelTitle eyebrow="SEU PERCURSO" title="Escrever bem é treino guiado." text="Construa uma parte por vez, pratique e transforme cada correção em um próximo passo." action={<Button onClick={onNew}><Plus /> Nova redação</Button>} /><section className="writing-hero"><div><span className="writing-formula"><i>TESE</i><b>+</b><i>ARG. 1</i><b>+</b><i>ARG. 2</i></span><h3>Comece pela introdução</h3><p>A metodologia de três componentes é um treino adaptável — não uma regra para todas as bancas.</p><Button variant="outline" onClick={() => onSection("builder")}>Construir introdução <ChevronRight /></Button></div><div className="writing-score-orbit"><strong>{averageScore || "—"}</strong><span>média estimada</span></div></section><div className="writing-stats"><article><FilePenLine /><span><b>{data.essays.length}</b> redações</span></article><article><Award /><span><b>{bestScore || "—"}</b> melhor nota</span></article><article><BookMarked /><span><b>{data.skeletons.length}</b> esqueletos</span></article><article><ListChecks /><span><b>{pending}</b> erros ativos</span></article></div><section className="writing-next"><h3>Continue de onde parou</h3><div>{[{ id: "learn", icon: <GraduationCap />, title: "Aprender Redação", text: "Aulas e exercícios progressivos" }, { id: "adapt", icon: <RefreshCw />, title: "Adaptar um esqueleto", text: "Pratique sem tornar o texto genérico" }, { id: "notebook", icon: <NotebookPen />, title: "Escrever no caderno", text: "Envie páginas e revise a transcrição" }].map((item) => <button key={item.id} onClick={() => onSection(item.id as WritingSection)}>{item.icon}<span><b>{item.title}</b><small>{item.text}</small></span><ChevronRight /></button>)}</div></section></>; }

function LearnView({ progress, onToggle, onBuilder }: { progress: Set<string>; onToggle: (id: string, completed: boolean) => void; onBuilder: () => void }) { return <><PanelTitle eyebrow="APRENDER REDAÇÃO" title="Da leitura do tema ao texto completo" text="Cada módulo reúne explicação, exemplo, exercício e checagem de aprendizagem." /><div className="lesson-grid">{lessonModules.map((module, index) => { const done = progress.has(module.id); return <article key={module.id} className={done ? "done" : ""}><header><span>{String(index + 1).padStart(2, "0")}</span><div><h3>{module.title}</h3><p>{module.subtitle}</p></div>{done && <Check />}</header><ul>{module.lessons.map((lesson) => <li key={lesson}>{lesson}</li>)}</ul><div><Button variant={done ? "outline" : "default"} onClick={() => void onToggle(module.id, !done)}>{done ? "Reabrir módulo" : "Concluir módulo"}</Button>{module.id === "introducao" && <Button variant="ghost" onClick={onBuilder}>Praticar agora</Button>}</div></article>; })}</div></>; }

function BuilderView(props: { themes: Theme[]; themeId: string; setThemeId: (v: string) => void; mode: string; setMode: (v: string) => void; understanding: string; setUnderstanding: (v: string) => void; thesis: string; setThesis: (v: string) => void; argument1: string; setArgument1: (v: string) => void; argument2: string; setArgument2: (v: string) => void; assembled: string; setAssembled: (v: string) => void; analysis: Record<string, unknown>; marksOn: boolean; setMarksOn: (v: boolean) => void; busy: boolean; onAnalyzeTheme: () => void; onAnalyzePart: (v: "thesis" | "argument1" | "argument2") => void; onBuild: () => void; onSave: () => void; onSkeleton: () => void }) { const theme = props.themes.find((item) => item.id === props.themeId); return <><PanelTitle eyebrow="CONSTRUTOR INTELIGENTE" title="Introdução, parte por parte" text="Pense primeiro. A IA analisa sua tentativa e ajuda você a melhorar sem substituir sua autoria." action={<div className="writing-segmented">{["APRENDIZADO", "GUIADO", "PROVA"].map((item) => <button key={item} className={props.mode === item ? "active" : ""} onClick={() => props.setMode(item)}>{item === "GUIADO" ? "Prática guiada" : item[0] + item.slice(1).toLowerCase()}</button>)}</div>} /><div className="builder-grid"><div className="builder-steps"><Field label="1. Entender o tema"><select value={props.themeId} onChange={(event) => props.setThemeId(event.target.value)}>{props.themes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></Field><div className="theme-strip"><span>TEMA</span><b>{theme?.title}</b><small>{theme?.category} • {theme?.difficulty}</small></div><Field label="O que você entendeu?" hint="Explique com suas palavras antes de pedir a análise."><Textarea value={props.understanding} onChange={(event) => props.setUnderstanding(event.target.value)} placeholder="O tema pede que eu discuta…" /></Field><Button variant="outline" onClick={props.onAnalyzeTheme} disabled={props.busy || props.understanding.length < 8}><Sparkles /> Analisar entendimento</Button><AiFeedback value={props.analysis.theme} /><Field label="2. Qual é sua afirmação sobre o tema?"><Textarea value={props.thesis} onChange={(event) => props.setThesis(event.target.value)} placeholder="Minha tese é…" /></Field><Button variant="outline" onClick={() => props.onAnalyzePart("thesis")} disabled={props.busy || props.thesis.length < 8}>Analisar tese</Button><AiFeedback value={props.analysis.thesis} /><Field label="3. Qual será seu primeiro argumento?"><Textarea value={props.argument1} onChange={(event) => props.setArgument1(event.target.value)} /></Field><Button variant="outline" onClick={() => props.onAnalyzePart("argument1")} disabled={props.busy || props.argument1.length < 8}>Analisar argumento 1</Button><AiFeedback value={props.analysis.argument1} /><Field label="4. Qual será seu segundo argumento?"><Textarea value={props.argument2} onChange={(event) => props.setArgument2(event.target.value)} /></Field><Button variant="outline" onClick={() => props.onAnalyzePart("argument2")} disabled={props.busy || props.argument2.length < 8}>Analisar argumento 2</Button><AiFeedback value={props.analysis.argument2} /></div><aside className="builder-preview"><header><div><p className="kicker">MAPA DA INTRODUÇÃO</p><h3>Tese + dois argumentos</h3></div><label><input type="checkbox" checked={props.marksOn} onChange={(event) => props.setMarksOn(event.target.checked)} /> Cores</label></header><div className={props.marksOn ? "structure-map colors" : "structure-map"}><span className="theme" title="Tema">{theme?.title || "Tema"}</span><span className="thesis" title="Tese">{props.thesis || "Sua tese"}</span><span className="arg1" title="Argumento 1">{props.argument1 || "Argumento 1"}</span><span className="arg2" title="Argumento 2">{props.argument2 || "Argumento 2"}</span></div><Button onClick={props.onBuild} disabled={props.busy}><WandSparkles /> Montar introdução</Button><Field label="5. Introdução completa"><Textarea className="assembled-text" value={props.assembled} onChange={(event) => props.setAssembled(event.target.value)} placeholder="A introdução montada aparecerá aqui e continuará editável." /></Field><small className="builder-note">A referência de 5 a 6 linhas é didática e só deve ser usada quando adequada à proposta.</small><div className="builder-actions"><Button variant="outline" onClick={props.onSave} disabled={!props.assembled}><Save /> Salvar</Button><Button variant="ghost" onClick={props.onSkeleton} disabled={!props.assembled}><BookMarked /> Virar esqueleto</Button></div></aside></div></>; }

function SkeletonsView({ items, form, setForm, busy, onSave, onEdit, onDuplicate, onFavorite, onDelete }: {
  items: Skeleton[];
  form: { id: string; title: string; introduction: string; development1: string; development2: string; conclusion: string; customMarkers: string[] };
  setForm: (value: typeof form) => void;
  busy: boolean;
  onSave: () => void;
  onEdit: (item: Skeleton) => void;
  onDuplicate: (item: Skeleton) => void;
  onFavorite: (item: Skeleton) => void;
  onDelete: (id: string) => void;
}) {
  return <>
    <PanelTitle eyebrow="MEUS ESQUELETOS" title="Estruturas que continuam sendo suas" text="Use marcadores adaptáveis. A adaptação sempre cria uma cópia e preserva o original." />
    <div className="skeleton-layout">
      <section className="writing-form-card">
        <Field label="Nome"><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></Field>
        {(["introduction", "development1", "development2", "conclusion"] as const).map((key, index) => <Field key={key} label={["Introdução", "Desenvolvimento 1", "Desenvolvimento 2", "Conclusão"][index]}><Textarea value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></Field>)}
        <Field label="Marcadores personalizados" hint="Separe por vírgula. Ex.: CONTEXTO, CAUSA, CONSEQUÊNCIA"><input value={form.customMarkers.join(", ")} onChange={(event) => setForm({ ...form, customMarkers: event.target.value.split(",").map((item) => item.trim().replace(/^\[|\]$/g, "")).filter(Boolean).slice(0, 20) })} /></Field>
        <p className="marker-help">Marcadores reconhecidos: [TEMA], [TESE], [ARGUMENTO 1], [ARGUMENTO 2], [REPERTÓRIO], [EXPLICAÇÃO], [AGENTE], [AÇÃO], [MEIO], [FINALIDADE].</p>
        <Button onClick={onSave} disabled={busy}><Save /> {form.id ? "Salvar alterações" : "Criar esqueleto"}</Button>
      </section>
      <section className="saved-list">{items.length ? items.map((item) => <article key={item.id}>
        <div><BookMarked /><span><b>{item.title}</b><small>{item.originalId ? "Versão adaptada" : "Esqueleto original"}{item.customMarkers.length ? ` • ${item.customMarkers.length} marcador(es) próprio(s)` : ""}</small></span><button className="favorite-button" onClick={() => onFavorite(item)} aria-label={item.favorite ? "Remover esqueleto dos favoritos" : "Favoritar esqueleto"}><Heart fill={item.favorite ? "currentColor" : "none"} /></button></div>
        <p>{item.introduction}</p>
        <footer><button onClick={() => onEdit(item)}>Editar</button><button onClick={() => onDuplicate(item)}><Copy /> Duplicar</button><button className="danger" onClick={() => onDelete(item.id)}><Trash2 /> Excluir</button></footer>
      </article>) : <Empty icon={<BookMarked />} title="Nenhum esqueleto salvo" text="Crie uma estrutura própria ou transforme uma introdução do construtor." />}</section>
    </div>
  </>;
}

function AdaptView({ themes, skeletons, themeId, setThemeId, skeletonId, setSkeletonId, mode, setMode, adapted, busy, onAdapt, onSave, onPractice }: { themes: Theme[]; skeletons: Skeleton[]; themeId: string; setThemeId: (v: string) => void; skeletonId: string; setSkeletonId: (v: string) => void; mode: string; setMode: (v: string) => void; adapted: Record<string, string | number | string[]> | null; busy: boolean; onAdapt: () => void; onSave: () => void; onPractice: () => void }) { return <><PanelTitle eyebrow="ADAPTAR ESQUELETO" title="Mesma estrutura, ideias realmente específicas" text="A IA verifica coerência e risco de texto genérico; o original nunca é alterado." /><section className="adapt-controls"><Field label="Esqueleto"><select value={skeletonId} onChange={(event) => setSkeletonId(event.target.value)}><option value="">Selecione</option>{skeletons.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></Field><Field label="Tema"><select value={themeId} onChange={(event) => setThemeId(event.target.value)}>{themes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></Field><Field label="Modo"><select value={mode} onChange={(event) => setMode(event.target.value)}><option value="APRENDIZADO">Aprendizado</option><option value="GUIADO">Prática guiada</option><option value="PROVA">Modo prova</option></select></Field><Button onClick={onAdapt} disabled={busy || !skeletonId}><WandSparkles /> Adaptar cópia</Button></section>{adapted ? <section className="adapt-result"><header><div><p className="kicker">COMPATIBILIDADE</p><strong>{String(adapted.compatibilityScore)}%</strong></div><p>{String(adapted.explanation || "")}</p></header>{["introduction", "development1", "development2", "conclusion"].map((key) => <article key={key}><span>{({ introduction: "Introdução", development1: "Desenvolvimento 1", development2: "Desenvolvimento 2", conclusion: "Conclusão" } as Record<string, string>)[key]}</span><p>{String(adapted[key] || "")}</p></article>)}{Array.isArray(adapted.warnings) && adapted.warnings.length > 0 && <div className="adapt-warnings"><b>Atenção</b>{adapted.warnings.map((item) => <p key={item}>{item}</p>)}</div>}<footer><Button onClick={onSave}><Save /> Salvar versão adaptada</Button><Button variant="outline" onClick={onPractice}><Play /> Iniciar prática</Button></footer></section> : <Empty icon={<RefreshCw />} title="Escolha um esqueleto e um tema" text="A prévia adaptada e o verificador de compatibilidade aparecerão aqui." />}</>; }

function PracticeView(props: {
  themes: Theme[]; essays: Essay[]; versions: EssayVersion[]; selectedTheme: string; setTheme: (v: string) => void;
  essayId: string; title: string; setTitle: (v: string) => void; content: string; setContent: (v: string) => void;
  planning: EssayPlanning; setPlanning: (v: EssayPlanning) => void; planningOpen: boolean; setPlanningOpen: (v: boolean) => void;
  seconds: number; running: boolean; setRunning: (v: boolean) => void; onNew: () => void; onOpen: (v: Essay) => void;
  onSnapshot: () => void; onCorrect: () => void; onRewrite: (section: string, text: string) => Promise<Record<string, unknown> | null>; busy: boolean;
}) {
  const wordCount = words(props.content);
  const [rewriteOpen, setRewriteOpen] = useState(false);
  const [rewriteSectionName, setRewriteSectionName] = useState("Introdução");
  const [rewriteText, setRewriteText] = useState("");
  const [rewriteResult, setRewriteResult] = useState<Record<string, unknown> | null>(null);
  const [compareVersion, setCompareVersion] = useState<EssayVersion | null>(null);

  async function analyzeRewrite() {
    const result = await props.onRewrite(rewriteSectionName, rewriteText);
    if (result) setRewriteResult(result);
  }

  return <>
    <PanelTitle eyebrow="EDITOR DE REDAÇÃO" title="Prática digital" text="Seu texto não é alterado pela IA. O rascunho é salvo automaticamente e versões são criadas quando você decide." action={<Button onClick={props.onNew}><Plus /> Nova redação</Button>} />
    <div className="essay-toolbar">
      <select value={props.selectedTheme} onChange={(event) => props.setTheme(event.target.value)}>{props.themes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
      <button onClick={() => props.setRunning(!props.running)}><Clock3 /> {props.running ? "Pausar" : "Iniciar"} <b>{clock(props.seconds)}</b></button>
      <span>{wordCount} palavras</span><span>≈ {Math.max(props.content ? 1 : 0, Math.ceil(wordCount / 10))} linhas</span>
      <button onClick={() => props.setPlanningOpen(!props.planningOpen)}><PanelRightClose /> Planejamento</button>
    </div>
    <div className={props.planningOpen ? "essay-editor-layout" : "essay-editor-layout plan-closed"}>
      <section className="essay-sheet">
        <input className="essay-title-input" value={props.title} onChange={(event) => props.setTitle(event.target.value)} />
        <Textarea value={props.content} onChange={(event) => props.setContent(event.target.value)} placeholder="Comece a escrever sua redação…" />
        <footer>
          <span><ShieldCheck /> Salvamento automático</span>
          <Button variant="ghost" onClick={() => { setRewriteText(props.content); setRewriteOpen((value) => !value); }} disabled={!props.content.trim()}><WandSparkles /> Reescrita guiada</Button>
          <Button variant="outline" onClick={props.onSnapshot} disabled={!props.essayId || !props.content.trim()}><History /> Salvar versão</Button>
          <Button onClick={props.onCorrect} disabled={props.busy || wordCount < 50}><Sparkles /> Solicitar correção</Button>
        </footer>
      </section>
      {props.planningOpen && <aside className="essay-plan"><p className="kicker">PLANEJAMENTO</p>{(["thesis", "argument1", "argument2", "conclusion"] as const).map((key) => <Field key={key} label={{ thesis: "Tese", argument1: "Argumento 1", argument2: "Argumento 2", conclusion: "Conclusão" }[key]}><Textarea value={props.planning[key]} onChange={(event) => props.setPlanning({ ...props.planning, [key]: event.target.value })} /></Field>)}</aside>}
    </div>
    {rewriteOpen && <section className="rewrite-panel">
      <header><div><p className="kicker">REESCRITA INTELIGENTE</p><h3>Analise um trecho sem alterar seu texto</h3></div><button onClick={() => setRewriteOpen(false)} aria-label="Fechar reescrita"><X /></button></header>
      <div className="rewrite-inputs"><Field label="Parte"><select value={rewriteSectionName} onChange={(event) => setRewriteSectionName(event.target.value)}><option>Introdução</option><option>Desenvolvimento 1</option><option>Desenvolvimento 2</option><option>Conclusão</option></select></Field><Field label="Trecho escolhido"><Textarea value={rewriteText} onChange={(event) => setRewriteText(event.target.value)} /></Field><Button onClick={() => void analyzeRewrite()} disabled={props.busy || rewriteText.length < 20}><Sparkles /> Analisar trecho</Button></div>
      {rewriteResult && <div className="rewrite-result"><article><span>Problema encontrado</span><p>{String(rewriteResult.problem || "")}</p></article><article><span>Explicação</span><p>{String(rewriteResult.explanation || "")}</p></article><article><span>Exemplo de melhoria</span><p>{String(rewriteResult.improvedExample || "")}</p><small>Exemplo apenas: você decide se e como aplicar.</small></article>{Array.isArray(rewriteResult.comparison) && <ul>{rewriteResult.comparison.map((item) => <li key={String(item)}>{String(item)}</li>)}</ul>}</div>}
    </section>}
    {props.essays.length > 0 && <section className="draft-strip"><h3>Rascunhos</h3><div>{props.essays.map((item) => <button key={item.id} className={props.essayId === item.id ? "active" : ""} onClick={() => props.onOpen(item)}><FileText /><span><b>{item.title}</b><small>{item.wordCount} palavras • versão {item.currentVersion}</small></span></button>)}</div></section>}
    {props.versions.length > 0 && <section className="version-history"><header><div><p className="kicker">HISTÓRICO</p><h3>Versões salvas</h3></div><small>Compare sem substituir o texto atual.</small></header><div>{props.versions.map((item) => <button key={item.id} className={compareVersion?.id === item.id ? "active" : ""} onClick={() => setCompareVersion(item)}><History /><span><b>Versão {item.version}</b><small>{item.wordCount} palavras • {new Date(item.createdAt).toLocaleString("pt-BR")}</small></span></button>)}</div>{compareVersion && <div className="version-comparison"><article><span>Versão {compareVersion.version}</span><p>{compareVersion.content}</p></article><article><span>Texto atual</span><p>{props.content}</p></article></div>}</section>}
  </>;
}

function NotebookView({ themes, essays, manuscripts, themeId, setThemeId, essayId, seconds, running, setRunning, uploadRef, onNew, onOpen, onUpload, onTranscribe, onConfirm, onMove, onCorrect, busy }: {
  themes: Theme[]; essays: Essay[]; manuscripts: Manuscript[]; themeId: string; setThemeId: (v: string) => void; essayId: string;
  seconds: number; running: boolean; setRunning: (v: boolean) => void; uploadRef: React.RefObject<HTMLInputElement | null>;
  onNew: () => void; onOpen: (v: Essay) => void; onUpload: (v: FileList | null) => void; onTranscribe: (v: Manuscript) => void;
  onConfirm: (v: Manuscript, transcription: string) => void; onMove: (v: Manuscript, direction: "UP" | "DOWN") => void; onCorrect: () => void; busy: boolean;
}) {
  const allConfirmed = manuscripts.length > 0 && manuscripts.every((item) => item.confirmed);
  return <>
    <PanelTitle eyebrow="PAPEL E CANETA" title="Redação no caderno físico" text="Fotografe as páginas, ajuste a ordem, revise a transcrição e só então solicite a correção." action={<Button onClick={onNew}><Plus /> Nova prática manuscrita</Button>} />
    <section className="notebook-setup">
      <Field label="Tema"><select value={themeId} onChange={(event) => setThemeId(event.target.value)}>{themes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></Field>
      <button onClick={() => setRunning(!running)}><Clock3 /><span><b>{clock(seconds)}</b><small>{running ? "Cronômetro em andamento" : "Iniciar quando começar"}</small></span></button>
      <input ref={uploadRef} hidden multiple type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void onUpload(event.target.files)} />
      <Button variant="outline" onClick={() => uploadRef.current?.click()} disabled={!essayId || busy}><Upload /> Enviar páginas</Button>
      <Button onClick={onCorrect} disabled={busy || !allConfirmed}><Sparkles /> Solicitar correção</Button>
    </section>
    {manuscripts.length > 0 && <p className={`manuscript-status ${allConfirmed ? "ready" : ""}`}>{allConfirmed ? "Todas as páginas foram confirmadas. A redação está pronta para correção." : "Revise e confirme cada transcrição antes da correção."}</p>}
    {essays.length > 0 && <div className="notebook-drafts">{essays.map((item) => <button key={item.id} className={essayId === item.id ? "active" : ""} onClick={() => onOpen(item)}>{item.title}</button>)}</div>}
    {essayId ? manuscripts.length ? <div className="manuscript-grid">{manuscripts.map((page, index) => <ManuscriptCard key={`${page.id}:${page.transcription}`} page={page} busy={busy} canMoveUp={index > 0} canMoveDown={index < manuscripts.length - 1} onMove={onMove} onTranscribe={() => onTranscribe(page)} onConfirm={(text) => onConfirm(page, text)} />)}</div> : <Empty icon={<ImagePlus />} title="Envie as páginas na ordem" text="As imagens ficam privadas e vinculadas somente à sua conta." /> : <Empty icon={<NotebookPen />} title="Crie uma prática manuscrita" text="Depois você poderá iniciar o cronômetro e enviar várias páginas." />}
  </>;
}

function ManuscriptCard({ page, busy, canMoveUp, canMoveDown, onMove, onTranscribe, onConfirm }: { page: Manuscript; busy: boolean; canMoveUp: boolean; canMoveDown: boolean; onMove: (page: Manuscript, direction: "UP" | "DOWN") => void; onTranscribe: () => void; onConfirm: (value: string) => void }) {
  const [text, setText] = useState(page.transcription);
  return <article className="manuscript-card">
    <header><span>Página {page.pageNumber}</span><div className="page-order"><button onClick={() => onMove(page, "UP")} disabled={!canMoveUp} aria-label="Mover página para cima"><ArrowUp /></button><button onClick={() => onMove(page, "DOWN")} disabled={!canMoveDown} aria-label="Mover página para baixo"><ArrowDown /></button></div>{page.confirmed && <b><Check /> Confirmada</b>}</header>
    <img src={`/api/writing-manuscripts?id=${page.fileId}`} alt={`Página manuscrita ${page.pageNumber}`} />
    <Textarea value={text} onChange={(event) => setText(event.target.value)} placeholder="A transcrição aparecerá aqui. Revise antes de confirmar." />
    {page.uncertaintyNotes && <p className="uncertainty">Incertezas: {page.uncertaintyNotes}</p>}
    <footer><Button variant="outline" onClick={onTranscribe} disabled={busy}><Sparkles /> Transcrever com IA</Button><Button onClick={() => onConfirm(text)} disabled={!text.trim()}><Check /> Confirmar texto</Button></footer>
  </article>;
}

function ThemesView({ themes, form, setForm, onSave, onFavorite, onUse }: { themes: Theme[]; form: { title: string; category: string; difficulty: string; sourceType: string; prompt: string; rules: string }; setForm: (v: typeof form) => void; onSave: () => void; onFavorite: (v: Theme) => void; onUse: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("TODAS");
  const [difficulty, setDifficulty] = useState("TODAS");
  const categories = Array.from(new Set(themes.map((item) => item.category))).sort();
  const filtered = themes.filter((item) => `${item.title} ${item.category}`.toLowerCase().includes(query.toLowerCase()) && (category === "TODAS" || item.category === category) && (difficulty === "TODAS" || item.difficulty === difficulty));
  const drawTheme = () => { const pool = filtered.length ? filtered : themes; const choice = pool[Math.floor(Math.random() * pool.length)]; if (choice) onUse(choice.id); };
  return <>
    <PanelTitle eyebrow="BANCO DE TEMAS" title="Temas para concursos" text="Temas oficiais só recebem essa identificação quando a origem é conhecida. Os demais permanecem como simulados ou próprios." action={<Button variant="outline" onClick={drawTheme} disabled={!themes.length}><RefreshCw /> Sortear tema</Button>} />
    <div className="theme-layout"><section>
      <div className="theme-filters"><div className="writing-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar tema ou área…" /></div><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="TODAS">Todas as áreas</option>{categories.map((item) => <option key={item}>{item}</option>)}</select><select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}><option value="TODAS">Todas as dificuldades</option><option>INICIANTE</option><option>INTERMEDIÁRIO</option><option>AVANÇADO</option></select></div>
      <div className="theme-list">{filtered.map((item) => <article key={item.id}><header><span className={`source ${item.sourceType.toLowerCase()}`}>{item.sourceType}</span><button onClick={() => onFavorite(item)} aria-label={item.favorite ? "Remover tema dos favoritos" : "Favoritar tema"}>{item.favorite ? <Heart fill="currentColor" /> : <Heart />}</button></header><h3>{item.title}</h3><p>{item.category} • {item.difficulty}</p><Button variant="outline" onClick={() => onUse(item.id)}>Usar</Button></article>)}</div>
      {!filtered.length && <Empty icon={<Search />} title="Nenhum tema encontrado" text="Ajuste os filtros ou crie um tema próprio." />}
    </section><section className="writing-form-card"><h3>Criar tema próprio</h3><Field label="Tema"><Textarea value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></Field><div className="form-two"><Field label="Área"><input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></Field><Field label="Dificuldade"><select value={form.difficulty} onChange={(event) => setForm({ ...form, difficulty: event.target.value })}><option>INICIANTE</option><option>INTERMEDIÁRIO</option><option>AVANÇADO</option></select></Field></div><Field label="Origem"><select value={form.sourceType} onChange={(event) => setForm({ ...form, sourceType: event.target.value })}><option>PRÓPRIO</option><option>SIMULADO</option><option>OFICIAL</option></select></Field><Field label="Regras da proposta"><Textarea value={form.rules} onChange={(event) => setForm({ ...form, rules: event.target.value })} /></Field><Button onClick={onSave} disabled={form.title.length < 8}><Save /> Salvar tema</Button></section></div>
  </>;
}

function RepertoiresView({ items, form, setForm, onSave, onFavorite }: { items: Repertoire[]; form: { title: string; category: string; content: string; source: string; verified: boolean }; setForm: (v: typeof form) => void; onSave: () => void; onFavorite: (item: Repertoire) => void }) {
  const [query, setQuery] = useState("");
  const filtered = items.filter((item) => `${item.title} ${item.category} ${item.content}`.toLowerCase().includes(query.toLowerCase()));
  return <><PanelTitle eyebrow="REPERTÓRIOS E ARGUMENTOS" title="Referências com origem visível" text="A IA pode sugerir caminhos, mas dados, leis e citações só devem ser usados após conferência." /><div className="repertoire-layout"><section className="writing-form-card"><Field label="Título"><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></Field><Field label="Área"><input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></Field><Field label="Como usar"><Textarea value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} /></Field><Field label="Fonte"><input value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value })} /></Field><label className="check-row"><input type="checkbox" checked={form.verified} onChange={(event) => setForm({ ...form, verified: event.target.checked })} /> Fonte conferida por mim</label><Button onClick={onSave}><Save /> Salvar repertório</Button></section><section><div className="writing-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar repertório…" /></div><div className="repertoire-list">{filtered.length ? filtered.map((item) => <article key={item.id}><header><Lightbulb /><span>{item.category}</span>{item.verified && <b><ShieldCheck /> Conferido</b>}<button className="favorite-button" onClick={() => onFavorite(item)} aria-label={item.favorite ? "Remover repertório dos favoritos" : "Favoritar repertório"}><Heart fill={item.favorite ? "currentColor" : "none"} /></button></header><h3>{item.title}</h3><p>{item.content}</p>{item.source && <small>Fonte: {item.source}</small>}</article>) : <Empty icon={<Lightbulb />} title="Sua biblioteca começa vazia" text="Cadastre referências que você realmente conferiu e sabe aplicar." />}</div></section></div></>;
}

function ModelsView({ skeletons, introductions }: { skeletons: Skeleton[]; introductions: Introduction[] }) { return <><PanelTitle eyebrow="MODELOS DE REDAÇÃO" title="Seus exemplos reutilizáveis" text="Modelos são referências de estrutura; adapte sempre ao tema e à banca." /><div className="models-grid">{skeletons.map((item) => <article key={item.id}><BookMarked /><h3>{item.title}</h3><p>{item.introduction}</p><small>Esqueleto {item.originalId ? "adaptado" : "original"}</small></article>)}{introductions.map((item) => <article key={item.id}><FileCheck2 /><h3>{item.themeTitle}</h3><p>{item.assembled}</p><small>Introdução salva</small></article>)}</div>{!skeletons.length && !introductions.length && <Empty icon={<FileCheck2 />} title="Nenhum modelo salvo" text="Use o construtor ou crie um esqueleto próprio." />}</>; }

function SimulationsView({ themes, items, themeId, setThemeId, onCreate }: { themes: Theme[]; items: Simulation[]; themeId: string; setThemeId: (v: string) => void; onCreate: (v: Record<string, unknown>) => void }) { const [time, setTime] = useState(90); const [lines, setLines] = useState(30); const [mode, setMode] = useState("DIGITAL"); return <><PanelTitle eyebrow="MODO PROVA" title="Simulados sem dicas durante a execução" text="Configure tempo, limite de linhas e formato. A correção é liberada após o encerramento." /><section className="simulation-create"><Field label="Tema"><select value={themeId} onChange={(event) => setThemeId(event.target.value)}>{themes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></Field><Field label="Tempo (min)"><input type="number" value={time} onChange={(event) => setTime(Number(event.target.value))} /></Field><Field label="Limite de linhas"><input type="number" value={lines} onChange={(event) => setLines(Number(event.target.value))} /></Field><Field label="Formato"><select value={mode} onChange={(event) => setMode(event.target.value)}><option>DIGITAL</option><option>MANUSCRITO</option></select></Field><Button onClick={() => onCreate({ timeLimitMinutes: time, lineLimit: lines, mode, bank: "Concurso público / PMBA" })}><TimerReset /> Criar simulado</Button></section><div className="simulation-list">{items.map((item) => <article key={item.id}><Clock3 /><span><b>{themes.find((theme) => theme.id === item.themeId)?.title || "Tema"}</b><small>{item.timeLimitMinutes} min • {item.lineLimit} linhas • {item.mode}</small></span><em>{item.status}</em></article>)}</div></>; }

function CorrectionsView({ corrections, essays, latest, bank, setBank, onOpenEssay }: { corrections: Correction[]; essays: Essay[]; latest: Record<string, unknown> | null; bank: string; setBank: (v: string) => void; onOpenEssay: (v: Essay) => void }) { const rows = corrections; return <><PanelTitle eyebrow="CORRETOR INTELIGENTE" title="Correções por critérios configuráveis" text="A nota é estimativa pedagógica. Não é uma nota oficial da banca." action={<Field label="Banca / referência"><input value={bank} onChange={(event) => setBank(event.target.value)} /></Field>} />{latest && <div className="correction-highlight"><Sparkles /><span><b>Nova correção concluída</b><p>{String(latest.summary || "O resultado completo foi salvo no histórico.")}</p></span></div>}<div className="correction-list">{rows.map((item) => { const essay = essays.find((row) => row.id === item.essayId); let feedback: { summary?: string; strengths?: string[]; nextTraining?: string } = {}; try { feedback = JSON.parse(item.feedback); } catch {} return <article key={item.id}><header><div className="score-badge"><strong>{item.score}</strong><span>/ {item.maxScore}</span></div><div><h3>{essay?.title || "Redação"}</h3><p>{item.bank} • {new Date(item.createdAt).toLocaleDateString("pt-BR")}</p></div><button onClick={() => essay && onOpenEssay(essay)}>Abrir texto</button></header><p>{feedback.summary}</p><div className="criteria-list">{item.criteria.map((criterion) => <div key={criterion.name}><span><b>{criterion.name}</b><small>{criterion.justification}</small></span><strong>{criterion.score}/{criterion.maxScore}</strong></div>)}</div>{feedback.nextTraining && <footer><Target /><span><b>Próximo treino</b>{feedback.nextTraining}</span></footer>}</article>; })}</div>{!rows.length && <Empty icon={<ClipboardCheck />} title="Ainda não há correções" text="Finalize uma redação digital ou confirme a transcrição manuscrita para solicitar a primeira." />}</>; }

function ErrorsView({ items, onStatusChange }: { items: WritingError[]; onStatusChange: (id: string, status: string) => void }) { return <><PanelTitle eyebrow="RAIO-X DOS ERROS" title="Erros de redação, separados das matérias" text="Acompanhe frequência, gravidade, exercício recomendado e estado da revisão." /><div className="writing-errors">{items.map((item) => <article key={item.id}><header><span className={`gravity ${item.gravity.toLowerCase()}`}>{item.gravity}</span><select value={item.status} onChange={(event) => onStatusChange(item.id, event.target.value)}><option value="PENDENTE">Pendente</option><option value="EM_REVISÃO">Em revisão</option><option value="SUPERADO">Superado</option></select></header><h3>{item.type}</h3>{item.excerpt && <blockquote>“{item.excerpt}”</blockquote>}<p>{item.explanation}</p><footer><BrainCircuit /><span><b>Exercício recomendado</b>{item.exercise}</span></footer></article>)}</div>{!items.length && <Empty icon={<ListChecks />} title="Nenhum erro registrado" text="Os pontos encontrados nas correções aparecerão aqui, sem misturar com o Caderno de Erros." />}</>; }

function TrainingView({ onGo }: { onGo: (v: WritingSection) => void }) { const cards = [{ title: "Construção de tese", text: "Defina uma afirmação específica e defensável.", target: "builder" }, { title: "Introdução", text: "Treine tese + dois argumentos sem fórmulas rígidas.", target: "builder" }, { title: "Adaptação em cinco temas", text: "Use o mesmo esqueleto sem deixar o texto artificial.", target: "adapt" }, { title: "Desenvolvimento e repertório", text: "Pratique explicação, fundamento e causa-consequência.", target: "practice" }, { title: "Coesão e conclusão", text: "Revise conectivos, retomada e fechamento.", target: "practice" }]; return <><PanelTitle eyebrow="TREINAMENTO POR PARÁGRAFO" title="Treinos curtos para dificuldades específicas" text="Pratique partes isoladas antes de voltar à redação completa." /><div className="training-grid">{cards.map((item, index) => <button key={item.title} onClick={() => onGo(item.target as WritingSection)}><span>{index + 1}</span><BrainCircuit /><h3>{item.title}</h3><p>{item.text}</p><b>Começar <ChevronRight /></b></button>)}</div></>; }

function EvolutionView({ data, averageScore, bestScore }: { data: WritingData; averageScore: number; bestScore: number }) { const completed = data.progress.filter((item) => item.completed).length; const recurrent = Object.entries(data.errors.reduce<Record<string, number>>((map, item) => ({ ...map, [item.type]: (map[item.type] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 5); const totalSeconds = data.essays.reduce((sum, item) => sum + item.durationSeconds, 0); return <><PanelTitle eyebrow="MINHA EVOLUÇÃO" title="Progresso que vira próximo treino" text="Indicadores são construídos somente com seus dados deste módulo." /><div className="evolution-stats"><article><FilePenLine /><b>{data.essays.length}</b><span>Redações realizadas</span></article><article><BarChart3 /><b>{averageScore || "—"}</b><span>Nota média estimada</span></article><article><Award /><b>{bestScore || "—"}</b><span>Melhor nota</span></article><article><Clock3 /><b>{data.essays.length ? Math.round(totalSeconds / 60 / data.essays.length) : 0} min</b><span>Tempo médio</span></article><article><GraduationCap /><b>{completed}/{lessonModules.length}</b><span>Módulos concluídos</span></article><article><Target /><b>{new Set(data.essays.map((item) => item.themeId).filter(Boolean)).size}</b><span>Temas praticados</span></article></div><div className="evolution-columns"><section><h3>Evolução das notas</h3><div className="score-bars">{data.corrections.slice().reverse().slice(-10).map((item, index) => <div key={item.id}><span>T{index + 1}</span><i style={{ height: `${Math.max(8, item.score)}%` }} /><b>{item.score}</b></div>)}</div></section><section><h3>Erros recorrentes</h3>{recurrent.length ? recurrent.map(([type, count]) => <div className="recurring-error" key={type}><span>{type}</span><b>{count}×</b></div>) : <p className="muted-copy">Faça uma correção para receber recomendações personalizadas.</p>}</section></div></>; }

function Empty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) { return <div className="writing-empty">{icon}<h3>{title}</h3><p>{text}</p></div>; }
