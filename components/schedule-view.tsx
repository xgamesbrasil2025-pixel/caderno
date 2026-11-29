"use client";

import { useState, type CSSProperties, type DragEvent } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Clock3, Copy, GripVertical, MoreHorizontal, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { curriculum } from "@/lib/curriculum";

export type ScheduleDay = "segunda" | "terca" | "quarta" | "quinta" | "sexta" | "sabado" | "domingo";
export type ScheduleBlock = {
  id: string;
  day: ScheduleDay;
  subjectId: string;
  title: string;
  topic: string;
  startMinutes: number;
  durationMinutes: number;
  position: number;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
};
export type ScheduleSettings = {
  availableDays: ScheduleDay[];
  minutesPerDay: number;
  dailyMinutes: Record<ScheduleDay, number>;
  includedSubjectIds: string[];
  subjectColors: Record<string, string>;
  subjectPriorities: Record<string, number>;
  sessionMinutes: number;
  updatedAt: string;
};

export const scheduleDays: Array<{ id: ScheduleDay; label: string; short: string }> = [
  { id: "segunda", label: "Segunda", short: "SEG" },
  { id: "terca", label: "Terça", short: "TER" },
  { id: "quarta", label: "Quarta", short: "QUA" },
  { id: "quinta", label: "Quinta", short: "QUI" },
  { id: "sexta", label: "Sexta", short: "SEX" },
  { id: "sabado", label: "Sábado", short: "SÁB" },
  { id: "domingo", label: "Domingo", short: "DOM" },
];

const palette = ["#2f7eea", "#7656d8", "#e45786", "#0f9b8e", "#ef8b3a", "#4b8fdb", "#db5b4f", "#6d8b3d", "#9b5de5", "#00a6a6", "#d97706", "#475569"];
const defaultDailyMinutes = Object.fromEntries(scheduleDays.map((day) => [day.id, ["sabado", "domingo"].includes(day.id) ? 0 : 180])) as Record<ScheduleDay, number>;
const defaultColors = Object.fromEntries(curriculum.map((subject, index) => [subject.id, palette[index % palette.length]]));
const defaultPriorities = Object.fromEntries(curriculum.map((subject) => [subject.id, 2]));

export const defaultScheduleSettings: ScheduleSettings = {
  availableDays: ["segunda", "terca", "quarta", "quinta", "sexta"],
  minutesPerDay: 180,
  dailyMinutes: defaultDailyMinutes,
  includedSubjectIds: curriculum.map((subject) => subject.id),
  subjectColors: defaultColors,
  subjectPriorities: defaultPriorities,
  sessionMinutes: 60,
  updatedAt: "",
};

const pad = (value: number) => String(value).padStart(2, "0");
const durationOptions = [30, 45, 60, 90, 120, 150, 180];

function durationChoices(current: number) {
  return [...new Set([...durationOptions, current])].sort((a, b) => a - b);
}

function minutesToTime(value: number) {
  if (value < 0) return "";
  const minutes = Math.max(0, Math.min(1439, Math.round(value)));
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function timeToMinutes(value: string) {
  if (!value) return -1;
  const [hours, minutes] = value.split(":").map(Number);
  return Math.max(0, Math.min(1439, (hours || 0) * 60 + (minutes || 0)));
}

function formatDuration(value: number) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (!hours) return `${minutes}min`;
  return minutes ? `${hours}h${pad(minutes)}` : `${hours}h`;
}

function normalizeSettings(settings: ScheduleSettings): ScheduleSettings {
  return {
    ...defaultScheduleSettings,
    ...settings,
    dailyMinutes: { ...defaultDailyMinutes, ...(settings.dailyMinutes || {}) },
    subjectColors: defaultColors,
    subjectPriorities: { ...defaultPriorities, ...(settings.subjectPriorities || {}) },
  };
}

function buildAutomaticSchedule(days: ScheduleDay[], dailyMinutes: Record<ScheduleDay, number>, priorities: Record<string, number>, sessionMinutes: number) {
  const activeDays = scheduleDays.map((day) => day.id).filter((day) => days.includes(day) && dailyMinutes[day] > 0);
  if (!activeDays.length) return [];
  const subjectIds = curriculum.map((subject) => subject.id);
  const totalCapacity = activeDays.reduce((sum, day) => sum + dailyMinutes[day], 0);
  const slotCount = Math.max(subjectIds.length, Math.floor(totalCapacity / Math.max(1, sessionMinutes)));
  const requiredSubjects = [...subjectIds].sort((a, b) => (priorities[b] || 2) - (priorities[a] || 2));
  const weightedSubjects = requiredSubjects.flatMap((subjectId) => Array.from({ length: priorities[subjectId] || 2 }, () => subjectId));
  const sequence = [...requiredSubjects];
  let weightedCursor = 0;
  while (sequence.length < slotCount) {
    let subjectId = weightedSubjects[weightedCursor % weightedSubjects.length];
    weightedCursor += 1;
    if (subjectId === sequence.at(-1) && weightedSubjects.length > 1) {
      subjectId = weightedSubjects[weightedCursor % weightedSubjects.length];
      weightedCursor += 1;
    }
    sequence.push(subjectId);
  }

  const assignments = new Map(activeDays.map((day) => [day, [] as string[]]));
  sequence.forEach((subjectId) => {
    const targetDay = activeDays.reduce((best, day) => {
      const bestRatio = (assignments.get(best)?.length || 0) / dailyMinutes[best];
      const dayRatio = (assignments.get(day)?.length || 0) / dailyMinutes[day];
      return dayRatio < bestRatio ? day : best;
    });
    assignments.get(targetDay)?.push(subjectId);
  });

  const topicCursors = new Map<string, number>();
  const generated: ScheduleBlock[] = [];
  activeDays.forEach((day) => {
    const assignedSubjects = assignments.get(day) || [];
    if (!assignedSubjects.length) return;
    const capacity = dailyMinutes[day];
    const rawDuration = Math.max(1, Math.floor(capacity / assignedSubjects.length));
    const fittedDuration = rawDuration >= 5 ? Math.floor(rawDuration / 5) * 5 : rawDuration;
    const durationMinutes = Math.min(sessionMinutes, fittedDuration);
    const startMinutes = capacity >= 360 ? 8 * 60 : 18 * 60;
    assignedSubjects.forEach((subjectId, position) => {
      const subject = curriculum.find((item) => item.id === subjectId) || curriculum[0];
      const topicIndex = topicCursors.get(subjectId) || 0;
      const topic = subject.topics[topicIndex % subject.topics.length];
      topicCursors.set(subjectId, topicIndex + 1);
      generated.push({
        id: crypto.randomUUID(),
        day,
        subjectId,
        title: `Estudo de ${subject.shortName}`,
        topic: topic?.name || "",
        startMinutes: startMinutes + position * durationMinutes,
        durationMinutes,
        position,
        completed: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    });
  });
  return generated;
}

type Props = {
  blocks: ScheduleBlock[];
  settings: ScheduleSettings;
  saving: boolean;
  onSave: (blocks: ScheduleBlock[], settings?: ScheduleSettings) => Promise<boolean>;
};

export function ScheduleView({ blocks, settings: sourceSettings, saving, onSave }: Props) {
  const settings = normalizeSettings(sourceSettings);
  const [viewMode, setViewMode] = useState<"week" | "today">("week");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [mode, setMode] = useState<"choice" | "manual" | "automatic" | "preview">("choice");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ day: ScheduleDay; index: number } | null>(null);
  const [manualDays, setManualDays] = useState<ScheduleDay[]>(settings.availableDays.slice(0, 1));
  const [manualSubject, setManualSubject] = useState(settings.includedSubjectIds[0] || curriculum[0].id);
  const [manualTitle, setManualTitle] = useState("Estudo");
  const [manualTopic, setManualTopic] = useState("");
  const [manualDuration, setManualDuration] = useState(60);
  const [manualHasTime, setManualHasTime] = useState(true);
  const [manualTime, setManualTime] = useState("18:00");
  const [selectedDays, setSelectedDays] = useState<ScheduleDay[]>(settings.availableDays);
  const [dailyMinutes, setDailyMinutes] = useState<Record<ScheduleDay, number>>(settings.dailyMinutes);
  const [priorities, setPriorities] = useState<Record<string, number>>(settings.subjectPriorities);
  const [sessionMinutes, setSessionMinutes] = useState(settings.sessionMinutes || 60);
  const [previewBlocks, setPreviewBlocks] = useState<ScheduleBlock[]>([]);

  const weeklyMinutes = blocks.reduce((sum, block) => sum + block.durationMinutes, 0);
  const weeklyCapacity = scheduleDays.reduce((sum, day) => sum + (settings.dailyMinutes[day.id] || 0), 0);
  const todayDay = viewMode === "today" ? scheduleDays[(new Date().getDay() + 6) % 7].id : null;
  const visibleDays = todayDay ? scheduleDays.filter((day) => day.id === todayDay) : scheduleDays;

  function openCreate() {
    setMode("choice");
    setSelectedDays(settings.availableDays.length ? settings.availableDays : defaultScheduleSettings.availableDays);
    setDailyMinutes(settings.dailyMinutes);
    setPriorities(settings.subjectPriorities);
    setSessionMinutes(settings.sessionMinutes || 60);
    setPreviewBlocks([]);
    setDialogOpen(true);
  }

  function toggleDay(day: ScheduleDay, checked: boolean, setter: (value: ScheduleDay[]) => void, current: ScheduleDay[]) {
    setter(checked ? scheduleDays.map((item) => item.id).filter((item) => [...current, day].includes(item)) : current.filter((item) => item !== day));
  }

  function toggleAutomaticDay(day: ScheduleDay, checked: boolean) {
    toggleDay(day, checked, setSelectedDays, selectedDays);
    if (checked && !dailyMinutes[day]) setDailyMinutes((current) => ({ ...current, [day]: 180 }));
  }

  function ordered(nextBlocks: ScheduleBlock[]) {
    return scheduleDays.flatMap((day) => nextBlocks.filter((block) => block.day === day.id).sort((a, b) => a.position - b.position || a.startMinutes - b.startMinutes).map((block, position) => ({ ...block, position })));
  }

  function updateBlock(id: string, patch: Partial<Pick<ScheduleBlock, "day" | "subjectId" | "title" | "topic" | "startMinutes" | "durationMinutes">>) {
    const current = blocks.find((block) => block.id === id);
    if (!current) return;
    const next = blocks.map((block) => block.id === id ? { ...block, ...patch } : block);
    void onSave(ordered(next));
  }

  function moveBlock(id: string, direction: -1 | 1) {
    const current = blocks.find((block) => block.id === id);
    if (!current) return;
    const dayBlocks = blocks.filter((block) => block.day === current.day).sort((a, b) => a.position - b.position);
    const index = dayBlocks.findIndex((block) => block.id === id);
    const target = index + direction;
    if (target < 0 || target >= dayBlocks.length) return;
    [dayBlocks[index], dayBlocks[target]] = [dayBlocks[target], dayBlocks[index]];
    const order = new Map(dayBlocks.map((block, position) => [block.id, position]));
    void onSave(ordered(blocks.map((block) => block.day === current.day ? { ...block, position: order.get(block.id) ?? block.position } : block)));
  }

  function moveTo(id: string, targetDay: ScheduleDay, targetIndex: number) {
    const moving = blocks.find((block) => block.id === id);
    if (!moving) return;
    const rest = blocks.filter((block) => block.id !== id);
    const target = rest.filter((block) => block.day === targetDay).sort((a, b) => a.position - b.position);
    target.splice(Math.max(0, Math.min(targetIndex, target.length)), 0, { ...moving, day: targetDay });
    const untouched = rest.filter((block) => block.day !== targetDay);
    void onSave(ordered([...untouched, ...target]));
  }

  function onDrop(day: ScheduleDay, index: number) {
    if (draggedId) moveTo(draggedId, day, index);
    setDraggedId(null);
    setDropTarget(null);
  }

  function duplicateBlock(block: ScheduleBlock) {
    const copy = { ...block, id: crypto.randomUUID(), completed: false, position: block.position + 1, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    const next = blocks.map((item) => item.day === block.day && item.position > block.position ? { ...item, position: item.position + 1 } : item);
    void onSave(ordered([...next, copy]));
  }

  function deleteBlock(id: string) {
    void onSave(ordered(blocks.filter((block) => block.id !== id)));
  }

  function submitManual() {
    if (!manualDays.length) return;
    const now = new Date().toISOString();
    const additions = manualDays.map((day) => ({
      id: crypto.randomUUID(), day, subjectId: manualSubject, title: manualTitle.trim() || "Estudo", topic: manualTopic, startMinutes: manualHasTime ? timeToMinutes(manualTime) : -1,
      durationMinutes: manualDuration, position: blocks.filter((block) => block.day === day).length, completed: false, createdAt: now, updatedAt: now,
    }));
    void onSave(ordered([...blocks, ...additions])).then((ok) => { if (ok) setDialogOpen(false); });
  }

  function createPreview() {
    const next = buildAutomaticSchedule(selectedDays, dailyMinutes, priorities, sessionMinutes);
    setPreviewBlocks(next);
    setMode("preview");
  }

  function applyPreview() {
    const nextSettings = {
      ...settings,
      availableDays: selectedDays,
      minutesPerDay: Math.max(30, Math.round(selectedDays.reduce((sum, day) => sum + dailyMinutes[day], 0) / Math.max(1, selectedDays.length))),
      dailyMinutes,
      includedSubjectIds: curriculum.map((subject) => subject.id),
      subjectPriorities: priorities,
      sessionMinutes,
    };
    void onSave(previewBlocks, nextSettings).then((ok) => { if (ok) setDialogOpen(false); });
  }

  return <div className="page schedule-page">
    <header className="page-header schedule-header">
      <div><p className="eyebrow">PLANEJAMENTO SEMANAL</p><h1>Cronograma</h1><p>Monte sua semana, mova os cartões e acompanhe as horas em um só lugar.</p></div>
      <Button type="button" onClick={openCreate}><Plus /> Criar cronograma</Button>
    </header>

    <section className="schedule-overview" aria-label="Resumo do cronograma">
      <div className="schedule-total"><span><Clock3 /></span><div><p>PLANEJADO NA SEMANA</p><strong>{formatDuration(weeklyMinutes)}</strong><small>{blocks.length} {blocks.length === 1 ? "atividade" : "atividades"}</small></div></div>
      <div className="schedule-capacity"><span>{weeklyCapacity ? Math.min(100, Math.round(weeklyMinutes / weeklyCapacity * 100)) : 0}%</span><div><p>USO DA DISPONIBILIDADE</p><div className="capacity-track"><i style={{ width: `${weeklyCapacity ? Math.min(100, weeklyMinutes / weeklyCapacity * 100) : 0}%` }} /></div><small>{formatDuration(weeklyCapacity)} disponíveis</small></div></div>
    </section>

    <div className="schedule-save-state" role="status"><span className={saving ? "saving-dot active" : "saving-dot"} />{saving ? "Salvando alterações…" : "Alterações salvas automaticamente"}</div>

    <div className="schedule-view-tabs" role="tablist" aria-label="Período do cronograma">
      <button type="button" role="tab" aria-selected={viewMode === "week"} aria-controls="schedule-board" className={viewMode === "week" ? "active" : ""} onClick={() => setViewMode("week")}>Semana</button>
      <button type="button" role="tab" aria-selected={viewMode === "today"} aria-controls="schedule-board" className={viewMode === "today" ? "active" : ""} onClick={() => setViewMode("today")}>Hoje</button>
    </div>

    <div className="schedule-board-scroll">
      <section id="schedule-board" className={`schedule-board${viewMode === "today" ? " today-view" : ""}`} aria-label={viewMode === "today" ? "Cronograma de hoje" : "Cronograma de segunda a domingo"}>
        {visibleDays.map((day) => {
          const dayBlocks = blocks.filter((block) => block.day === day.id).sort((a, b) => a.position - b.position || a.startMinutes - b.startMinutes);
          const dayMinutes = dayBlocks.reduce((sum, block) => sum + block.durationMinutes, 0);
          const available = settings.dailyMinutes[day.id] || 0;
          const targetActive = dropTarget?.day === day.id;
          return <article className={targetActive ? "schedule-column drag-over" : "schedule-column"} key={day.id} onDragOver={(event) => { if (!draggedId) return; event.preventDefault(); setDropTarget({ day: day.id, index: dayBlocks.length }); }} onDrop={() => onDrop(day.id, dayBlocks.length)}>
            <header><div><h2>{day.label}</h2><p>{formatDuration(dayMinutes)}{available ? ` / ${formatDuration(available)}` : ""}</p></div><button type="button" disabled={saving} onClick={() => { setManualDays([day.id]); setMode("manual"); setDialogOpen(true); }} aria-label={`Adicionar atividade em ${day.label}`} title={`Adicionar em ${day.label}`}><Plus /></button></header>
            <div className="column-progress"><i style={{ width: `${available ? Math.min(100, dayMinutes / available * 100) : 0}%` }} /></div>
            <div className="schedule-column-body">
              {dayBlocks.map((block, index) => {
                const subject = curriculum.find((item) => item.id === block.subjectId) || curriculum[0];
                const color = settings.subjectColors[subject.id];
                const isEditing = editingId === block.id;
                return <div key={block.id} onDragOver={(event) => { if (!draggedId) return; event.preventDefault(); event.stopPropagation(); setDropTarget({ day: day.id, index }); }} onDrop={(event) => { event.stopPropagation(); onDrop(day.id, index); }}>
                  {dropTarget?.day === day.id && dropTarget.index === index && draggedId !== block.id && <div className="schedule-drop-marker" />}
                  <article className={`study-task${draggedId === block.id ? " dragging" : ""}`} style={{ "--subject-color": color } as CSSProperties}>
                    <div className="task-topline"><span>{block.title || "Estudo"}</span><button className="drag-handle" type="button" draggable={!saving} disabled={saving} onDragStart={(event: DragEvent<HTMLButtonElement>) => { setDraggedId(block.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", block.id); }} onDragEnd={() => { setDraggedId(null); setDropTarget(null); }} aria-label={`Arrastar ${block.title || subject.name}`} title="Arraste para reorganizar"><GripVertical aria-hidden="true" /></button><button className="task-menu-button" type="button" onClick={() => setEditingId(isEditing ? null : block.id)} aria-label={`Ações de ${subject.name}`} title="Editar atividade"><MoreHorizontal /></button></div>
                    <h3>{subject.shortName}</h3>
                    {block.topic && <p>{block.topic}</p>}
                    <div className="task-meta"><span><Clock3 /> {formatDuration(block.durationMinutes)}</span>{block.startMinutes >= 0 && <span>{minutesToTime(block.startMinutes)}</span>}</div>
                    {isEditing && <div className="task-editor">
                      <label className="full-field">Título<input key={`${block.id}-${block.title}`} defaultValue={block.title || "Estudo"} placeholder="Ex.: Revisão de Português" maxLength={120} disabled={saving} onBlur={(event) => { const title = event.target.value.trim() || "Estudo"; if (title !== block.title) updateBlock(block.id, { title }); }} /></label>
                      <label>Matéria<select value={block.subjectId} disabled={saving} onChange={(event) => updateBlock(block.id, { subjectId: event.target.value, topic: "" })}>{curriculum.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                      <label className="full-field">Assunto<input key={`${block.id}-${block.topic}`} defaultValue={block.topic} placeholder="Conteúdo ou tópico" disabled={saving} onBlur={(event) => { if (event.target.value !== block.topic) updateBlock(block.id, { topic: event.target.value }); }} /></label>
                      <label>Dia<select value={block.day} disabled={saving} onChange={(event) => moveTo(block.id, event.target.value as ScheduleDay, blocks.filter((item) => item.day === event.target.value).length)}>{scheduleDays.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
                      <label>Horário<input type="time" value={minutesToTime(block.startMinutes)} disabled={saving} onChange={(event) => updateBlock(block.id, { startMinutes: timeToMinutes(event.target.value) })} /></label>
                      <label>Duração<select value={block.durationMinutes} disabled={saving} onChange={(event) => updateBlock(block.id, { durationMinutes: Number(event.target.value) })}>{durationChoices(block.durationMinutes).map((minutes) => <option key={minutes} value={minutes}>{formatDuration(minutes)}</option>)}</select></label>
                      <div className="task-editor-actions"><button type="button" disabled={saving || index === 0} onClick={() => moveBlock(block.id, -1)} title="Mover para cima"><ChevronUp /></button><button type="button" disabled={saving || index === dayBlocks.length - 1} onClick={() => moveBlock(block.id, 1)} title="Mover para baixo"><ChevronDown /></button><button type="button" disabled={saving} onClick={() => duplicateBlock(block)} title="Duplicar"><Copy /></button><button type="button" disabled={saving} onClick={() => setEditingId(null)} title="Fechar edição"><CheckCircle2 /></button>
                        <AlertDialog><AlertDialogTrigger asChild><button type="button" className="delete-task" disabled={saving} title="Excluir"><Trash2 /></button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir esta atividade?</AlertDialogTitle><AlertDialogDescription>Ela será removida do cronograma. As outras atividades permanecem como estão.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => deleteBlock(block.id)}>Excluir atividade</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
                      </div>
                    </div>}
                  </article>
                </div>;
              })}
              {!dayBlocks.length && <button className="empty-day-slot" type="button" disabled={saving} onClick={() => { setManualDays([day.id]); setMode("manual"); setDialogOpen(true); }}><Plus /><span>Adicionar atividade</span></button>}
            </div>
          </article>;
        })}
      </section>
    </div>

    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
      <DialogContent className="schedule-dialog">
        {mode === "choice" && <><DialogHeader><DialogTitle>Criar cronograma</DialogTitle><DialogDescription>Escolha como deseja montar sua semana.</DialogDescription></DialogHeader><div className="schedule-mode-grid"><button type="button" onClick={() => setMode("manual")}><span><Pencil /></span><b>Criar manualmente</b><small>Escolha matéria, assunto, dias e duração.</small></button><button type="button" onClick={() => setMode("automatic")}><span><Sparkles /></span><b>Gerar automaticamente</b><small>Distribua as matérias de acordo com tempo e prioridade.</small></button></div></>}

        {mode === "manual" && <><DialogHeader><DialogTitle>Nova atividade</DialogTitle><DialogDescription>Adicione a mesma atividade a um ou mais dias.</DialogDescription></DialogHeader><div className="manual-schedule-form">
          <label className="full-field">Título<input value={manualTitle} maxLength={120} placeholder="Ex.: Revisão de Português" onChange={(event) => setManualTitle(event.target.value)} /></label>
          <label>Matéria<select value={manualSubject} onChange={(event) => { setManualSubject(event.target.value); setManualTopic(""); }}>{curriculum.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
          <label>Assunto<select value={manualTopic} onChange={(event) => setManualTopic(event.target.value)}><option value="">Estudo geral</option>{curriculum.find((subject) => subject.id === manualSubject)?.topics.map((topic) => <option key={topic.id} value={topic.name}>{topic.name}</option>)}</select></label>
          <fieldset><legend>Dias de estudo</legend><div className="generator-days">{scheduleDays.map((day) => <label key={day.id}><Checkbox checked={manualDays.includes(day.id)} onCheckedChange={(checked) => toggleDay(day.id, Boolean(checked), setManualDays, manualDays)} /><span>{day.short}</span></label>)}</div></fieldset>
          <label>Duração<select value={manualDuration} onChange={(event) => setManualDuration(Number(event.target.value))}>{durationOptions.map((minutes) => <option key={minutes} value={minutes}>{formatDuration(minutes)}</option>)}</select></label>
          <label className="optional-time"><Checkbox checked={manualHasTime} onCheckedChange={(checked) => setManualHasTime(Boolean(checked))} /><span>Definir horário</span><input type="time" value={manualTime} disabled={!manualHasTime} onChange={(event) => setManualTime(event.target.value)} /></label>
        </div><DialogFooter><Button type="button" variant="outline" onClick={() => setMode("choice")}>Voltar</Button><Button type="button" disabled={saving || !manualDays.length} onClick={submitManual}><Plus /> Adicionar ao cronograma</Button></DialogFooter></>}

        {mode === "automatic" && <><DialogHeader><DialogTitle>Gerar automaticamente</DialogTitle><DialogDescription>As 12 matérias do edital sempre serão incluídas e distribuídas entre os dias escolhidos.</DialogDescription></DialogHeader><div className="generator-form">
          <fieldset><legend>Dias e horas disponíveis</legend><div className="generator-availability">{scheduleDays.map((day) => <label key={day.id}><span><Checkbox checked={selectedDays.includes(day.id)} onCheckedChange={(checked) => toggleAutomaticDay(day.id, Boolean(checked))} />{day.short}</span><input type="number" min="0.5" max="12" step="0.5" disabled={!selectedDays.includes(day.id)} value={(dailyMinutes[day.id] || 0) / 60} onChange={(event) => setDailyMinutes((current) => ({ ...current, [day.id]: Math.max(30, Math.round((Number(event.target.value) || .5) * 60)) }))} /><small>horas</small></label>)}</div></fieldset>
          <label className="session-field">Duração preferida por sessão<select value={sessionMinutes} onChange={(event) => setSessionMinutes(Number(event.target.value))}>{[30, 45, 60, 90, 120].map((minutes) => <option key={minutes} value={minutes}>{formatDuration(minutes)}</option>)}</select></label>
          <fieldset><legend>Prioridade das 12 matérias</legend><div className="all-subjects-note">Nenhuma matéria será excluída. A prioridade define quais recebem mais sessões quando houver tempo extra.</div><div className="priority-subjects">{curriculum.map((subject) => <label key={subject.id}><span>{subject.name}</span><select aria-label={`Prioridade de ${subject.name}`} value={priorities[subject.id] || 2} onChange={(event) => setPriorities((current) => ({ ...current, [subject.id]: Number(event.target.value) }))}><option value="1">Baixa</option><option value="2">Média</option><option value="3">Alta</option></select></label>)}</div></fieldset>
        </div><DialogFooter><Button type="button" variant="outline" onClick={() => setMode("choice")}>Voltar</Button><Button type="button" disabled={!selectedDays.length} onClick={createPreview}>Ver prévia</Button></DialogFooter></>}

        {mode === "preview" && <><DialogHeader><DialogTitle>Prévia da semana</DialogTitle><DialogDescription>Revise a distribuição antes de substituir o cronograma atual.</DialogDescription></DialogHeader><div className="schedule-preview">{scheduleDays.map((day) => <div key={day.id}><b>{day.label}</b>{previewBlocks.filter((block) => block.day === day.id).map((block) => { const subject = curriculum.find((item) => item.id === block.subjectId) || curriculum[0]; return <span key={block.id} style={{ borderColor: settings.subjectColors[subject.id] }}>{subject.shortName}<small>{formatDuration(block.durationMinutes)}</small></span>; })}</div>)}</div>{blocks.length > 0 && <p className="replace-warning">Ao aplicar, o cronograma atual será substituído por esta distribuição.</p>}<DialogFooter><Button type="button" variant="outline" onClick={() => setMode("automatic")}>Editar distribuição</Button><Button type="button" disabled={saving || !previewBlocks.length} onClick={applyPreview}>{saving ? "Salvando…" : "Aplicar cronograma"}</Button></DialogFooter></>}
      </DialogContent>
    </Dialog>
  </div>;
}
