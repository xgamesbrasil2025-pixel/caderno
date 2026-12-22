"use client";

import { useEffect, useRef, useState } from "react";
import { AlignCenter, AlignLeft, AlignRight, Bold, Eraser, Heading1, Heading2, Highlighter, ImagePlus, Italic, List, ListOrdered, Pilcrow, Trash2, Underline } from "lucide-react";

import { compressStudyImage } from "@/lib/study-image-client";

const colors = ["#172033", "#2563eb", "#15803d", "#b91c1c", "#7e22ce"];

export function ErrorRichEditor({ initialHtml, subjectId, onChange, onBusyChange }: { initialHtml: string; subjectId: string; onChange: (html: string) => void; onBusyChange: (busy: boolean) => void }) {
  const editor = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const savedRange = useRef<Range | null>(null);
  const selectedImage = useRef<HTMLImageElement | null>(null);
  const [hasSelectedImage, setHasSelectedImage] = useState(false);
  const [width, setWidth] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [floating, setFloating] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => { if (editor.current) editor.current.innerHTML = initialHtml; }, [initialHtml]);
  useEffect(() => {
    function updateToolbar() {
      const selection = window.getSelection();
      const container = shell.current;
      if (!selection || selection.isCollapsed || !selection.rangeCount || !container || !editor.current?.contains(selection.anchorNode) || !editor.current.contains(selection.focusNode)) { setFloating(null); return; }
      const range = selection.getRangeAt(0);
      savedRange.current = range.cloneRange();
      const rects = range.getClientRects();
      const rect = rects[rects.length - 1] || range.getBoundingClientRect();
      const bounds = container.getBoundingClientRect();
      const toolbarWidth = Math.min(590, bounds.width - 12);
      const left = Math.max(6, Math.min(bounds.width - toolbarWidth - 6, rect.left - bounds.left + rect.width / 2 - toolbarWidth / 2));
      const top = rect.top - bounds.top >= 58 ? rect.top - bounds.top - 56 : rect.bottom - bounds.top + 8;
      setFloating({ top, left });
    }
    document.addEventListener("selectionchange", updateToolbar);
    window.addEventListener("resize", updateToolbar);
    return () => { document.removeEventListener("selectionchange", updateToolbar); window.removeEventListener("resize", updateToolbar); };
  }, []);

  function rememberSelection() {
    const selection = window.getSelection();
    if (selection?.rangeCount && editor.current?.contains(selection.anchorNode)) savedRange.current = selection.getRangeAt(0).cloneRange();
  }
  function restoreSelection() {
    editor.current?.focus();
    const selection = window.getSelection();
    if (savedRange.current && editor.current?.contains(savedRange.current.commonAncestorContainer)) {
      selection?.removeAllRanges(); selection?.addRange(savedRange.current);
    }
  }
  function changed() { onChange(editor.current?.innerHTML || ""); }
  function format(command: string, value?: string) {
    restoreSelection(); document.execCommand(command, false, value); rememberSelection(); changed();
  }
  function insertImage(url: string) {
    if (!/^\/api\/summary-images\?id=[0-9a-f-]{36}$/i.test(url)) throw new Error("Imagem recebida inválida.");
    restoreSelection(); document.execCommand("insertHTML", false, `<img src="${url}" alt="Imagem do registro" style="max-width:100%;width:640px;display:block">`); rememberSelection(); changed();
  }
  async function upload(file: File) {
    if (uploading) return;
    if (!subjectId) { setError("Selecione a matéria antes de adicionar uma imagem."); return; }
    if (!file.type.startsWith("image/")) { setError("Escolha uma imagem compatível."); return; }
    setUploading(true); onBusyChange(true); setError("");
    try {
      const optimized = await compressStudyImage(file);
      const form = new FormData(); form.append("image", optimized); form.append("browserPrepared", "1"); form.append("topicId", subjectId); form.append("summaryId", "");
      const response = await fetch("/api/summary-images", { method: "POST", body: form });
      const result = await response.json() as { id?: string; url?: string; error?: string };
      if (!response.ok || !result.url || !/^\/api\/summary-images\?id=[0-9a-f-]{36}$/i.test(result.url)) throw new Error(result.error || "Não foi possível enviar a imagem.");
      insertImage(result.url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível enviar a imagem."); }
    finally { setUploading(false); onBusyChange(false); if (input.current) input.current.value = ""; }
  }
  async function importImage(sourceUrl: string) {
    if (!subjectId) { setError("Selecione a matéria antes de adicionar uma imagem."); return; }
    if (sourceUrl.startsWith("data:") || sourceUrl.startsWith("blob:")) {
      try { const blob = await (await fetch(sourceUrl)).blob(); await upload(new File([blob], "imagem-colada", { type: blob.type || "image/png" })); }
      catch { setError("Não foi possível abrir a imagem copiada."); }
      return;
    }
    setUploading(true); onBusyChange(true); setError("");
    try {
      const response = await fetch("/api/summary-images", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceUrl, topicId: subjectId, summaryId: "" }) });
      const result = await response.json() as { url?: string; error?: string };
      if (!response.ok || !result.url) throw new Error(result.error || "Não foi possível importar a imagem.");
      insertImage(result.url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível importar a imagem."); }
    finally { setUploading(false); onBusyChange(false); }
  }
  function resizeImage(value: number) {
    if (!selectedImage.current || !Number.isFinite(value)) return;
    const next = Math.max(40, Math.min(2000, value)); selectedImage.current.style.width = `${next}px`; selectedImage.current.style.height = "auto"; setWidth(next); changed();
  }
  function alignImage(align: "left" | "center" | "right") {
    if (!selectedImage.current) return;
    selectedImage.current.style.display = "block"; selectedImage.current.style.marginLeft = align === "left" ? "0" : "auto"; selectedImage.current.style.marginRight = align === "right" ? "0" : "auto"; changed();
  }
  const preserve = (event: React.MouseEvent<HTMLButtonElement>) => event.preventDefault();
  const formattingButtons = () => <>
      <div className="toolbar-group">
        <button type="button" title="Título" aria-label="Título" onMouseDown={preserve} onClick={() => format("formatBlock", "h1")}><Heading1 /></button>
        <button type="button" title="Subtítulo" aria-label="Subtítulo" onMouseDown={preserve} onClick={() => format("formatBlock", "h2")}><Heading2 /></button>
        <button type="button" title="Texto normal" aria-label="Texto normal" onMouseDown={preserve} onClick={() => format("formatBlock", "p")}><Pilcrow /></button>
      </div><div className="toolbar-group">
        <button type="button" title="Negrito" aria-label="Negrito" onMouseDown={preserve} onClick={() => format("bold")}><Bold /></button>
        <button type="button" title="Itálico" aria-label="Itálico" onMouseDown={preserve} onClick={() => format("italic")}><Italic /></button>
        <button type="button" title="Sublinhar" aria-label="Sublinhar" onMouseDown={preserve} onClick={() => format("underline")}><Underline /></button>
        <button type="button" title="Destacar em amarelo" aria-label="Destacar em amarelo" onMouseDown={preserve} onClick={() => format("hiliteColor", "#fef08a")}><Highlighter /></button>
      </div><div className="toolbar-group">
        <button type="button" title="Lista com marcadores" aria-label="Lista com marcadores" onMouseDown={preserve} onClick={() => format("insertUnorderedList")}><List /></button>
        <button type="button" title="Lista numerada" aria-label="Lista numerada" onMouseDown={preserve} onClick={() => format("insertOrderedList")}><ListOrdered /></button>
      </div><div className="toolbar-group color-swatches">{colors.map((color) => <button type="button" key={color} title={`Cor ${color}`} aria-label={`Usar cor ${color}`} onMouseDown={preserve} onClick={() => format("foreColor", color)}><span style={{ backgroundColor: color }} /></button>)}</div>
      <div className="toolbar-group"><button type="button" title="Adicionar imagem" aria-label="Adicionar imagem" disabled={uploading} onMouseDown={preserve} onClick={() => input.current?.click()}><ImagePlus /></button><button type="button" title="Limpar formatação" aria-label="Limpar formatação" onMouseDown={preserve} onClick={() => format("removeFormat")}><Eraser /></button></div>
  </>
  return <div ref={shell} className="editor-shell error-rich-shell">
    <div className="editor-toolbar" role="toolbar" aria-label="Formatação do erro">{formattingButtons()}</div>
    {floating && <div className="selection-format-toolbar error-floating-toolbar" role="toolbar" aria-label="Formatar texto selecionado" style={{ top: floating.top, left: floating.left }}>{formattingButtons()}</div>}
    <input ref={input} className="image-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); }} />
    {hasSelectedImage && <div className="error-rich-image-controls"><label>Largura <input type="number" min="40" max="2000" value={width} onChange={(event) => resizeImage(Number(event.target.value))} /> px</label><button type="button" aria-label="Alinhar à esquerda" onClick={() => alignImage("left")}><AlignLeft /></button><button type="button" aria-label="Centralizar imagem" onClick={() => alignImage("center")}><AlignCenter /></button><button type="button" aria-label="Alinhar à direita" onClick={() => alignImage("right")}><AlignRight /></button><button type="button" onClick={() => { selectedImage.current?.remove(); selectedImage.current = null; setHasSelectedImage(false); changed(); }}><Trash2 /> Remover imagem</button></div>}
    {error && <p className="question-form-error" role="alert">{error}</p>}
    {uploading && <p className="error-rich-uploading">Otimizando e enviando imagem…</p>}
    <div ref={editor} className="summary-editor" contentEditable suppressContentEditableWarning role="textbox" aria-label="Texto do erro" aria-multiline="true" data-placeholder="Escreva seu erro e organize como quiser…" onInput={changed} onKeyUp={rememberSelection} onMouseUp={rememberSelection} onClick={(event) => { const target = event.target as HTMLElement; selectedImage.current = target instanceof HTMLImageElement ? target : null; setHasSelectedImage(Boolean(selectedImage.current)); if (selectedImage.current) setWidth(Math.round(selectedImage.current.getBoundingClientRect().width)); }} onPaste={(event) => { const item = [...event.clipboardData.items].find((entry) => entry.kind === "file" && entry.type.startsWith("image/")); const file = item?.getAsFile(); const html = event.clipboardData.getData("text/html"); const source = html ? new DOMParser().parseFromString(html, "text/html").querySelector("img")?.getAttribute("src")?.trim() : ""; if (file) { event.preventDefault(); rememberSelection(); void upload(file); } else if (source && /^(https?:|data:image\/|blob:)/i.test(source)) { event.preventDefault(); rememberSelection(); void importImage(source); } else if (html) { event.preventDefault(); document.execCommand("insertText", false, event.clipboardData.getData("text/plain")); changed(); } }} />
  </div>;
}
