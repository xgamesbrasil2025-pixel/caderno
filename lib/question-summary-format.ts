type IncorrectExplanation = {
  alternative: string;
  explanation: string;
};

export type QuestionSummarySource = {
  title: string;
  subjectName: string;
  topicName: string;
  correctAnswer: string;
  correctExplanation: string;
  incorrectExplanations: IncorrectExplanation[];
  bankTraps: string;
  summary: string;
  factualConflict: boolean;
  conflictWarning: string;
};

const importantTermPattern = /\b(?:1[5-9]\d{2}|20\d{2}|Constituição Federal|CF\/?88|Código (?:Penal|Civil|Eleitoral|de Processo Penal)|Lei(?:\s+(?:n[.º°o]?\s*)?[\d./-]+)?|Decreto(?:-Lei)?(?:\s+(?:n[.º°o]?\s*)?[\d./-]+)?|Art(?:igo)?[.]?\s*\d+[º°]?|uti possidetis)\b/giu;

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function emphasizePlainText(value: string) {
  return escapeHtml(value).replace(importantTermPattern, "<strong>$&</strong>");
}

function richText(value: string) {
  return value
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((piece) => piece.startsWith("**") && piece.endsWith("**")
      ? `<strong>${escapeHtml(piece.slice(2, -2))}</strong>`
      : emphasizePlainText(piece))
    .join("")
    .replaceAll("\n", "<br />");
}

export function questionSummaryId(questionId: string) {
  return `question-${questionId}`;
}

export function formatQuestionSummaryHtml(source: QuestionSummarySource) {
  const incorrectSection = source.incorrectExplanations.length
    ? `<section class="question-import-section">
        <h2>Por que as outras estão erradas?</h2>
        <ul class="question-import-list">
          ${source.incorrectExplanations.map((item) => `<li><strong>${richText(item.alternative)}</strong><span>${richText(item.explanation)}</span></li>`).join("")}
        </ul>
      </section>`
    : "";
  const trapsSection = source.bankTraps
    ? `<aside class="question-import-callout question-import-trap"><span>ATENÇÃO NA PROVA</span><h2>Pegadinhas da banca</h2><p>${richText(source.bankTraps)}</p></aside>`
    : "";
  const conflictSection = source.factualConflict && source.conflictWarning
    ? `<aside class="question-import-callout question-import-warning"><span>CONFIRA O GABARITO</span><p>${richText(source.conflictWarning)}</p></aside>`
    : "";

  return `<article class="question-import-summary">
    <header class="question-import-header">
      <p class="question-import-kicker">RESUMO DE QUESTÃO</p>
      <h1>${richText(source.title)}</h1>
      <p class="question-import-context">${escapeHtml(source.subjectName)}</p>
    </header>
    <section class="question-import-essential">
      <span>PARA MEMORIZAR</span>
      <p>${richText(source.summary)}</p>
    </section>
    <section class="question-import-section">
      <h2>Por que está correta?</h2>
      <p class="question-import-answer"><span>Resposta correta</span><strong>${richText(source.correctAnswer)}</strong></p>
      <p>${richText(source.correctExplanation)}</p>
    </section>
    ${incorrectSection}
    ${trapsSection}
    ${conflictSection}
  </article>`;
}
