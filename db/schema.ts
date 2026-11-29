import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "user"] }).notNull().default("user"),
  status: text("status", { enum: ["PENDING", "ACTIVE", "BLOCKED"] }).notNull().default("ACTIVE"),
  emailVerifiedAt: text("email_verified_at"),
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  lastAccessAt: text("last_access_at"),
}, (table) => [uniqueIndex("users_email_unique").on(table.email)]);

export const contestantProfiles = sqliteTable("contestant_profiles", {
  userId: text("user_id").primaryKey(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  contestName: text("contest_name").notNull().default("Polícia Militar da Bahia (PMBA)"),
  position: text("position").notNull().default("Soldado"),
  examiningBoard: text("examining_board").notNull().default(""),
  notice: text("notice").notNull().default(""),
  currentLevel: text("current_level", { enum: ["INICIANTE", "INTERMEDIÁRIO", "AVANÇADO"] }).notNull().default("INTERMEDIÁRIO"),
  answerStyle: text("answer_style", { enum: ["CURTA", "EQUILIBRADA", "DETALHADA"] }).notNull().default("CURTA"),
  questionDifficulty: text("question_difficulty", { enum: ["INICIANTE", "INTERMEDIÁRIO", "AVANÇADO", "MISTA"] }).notNull().default("MISTA"),
  questionQuantity: integer("question_quantity").notNull().default(10),
  subjectIds: text("subject_ids").notNull().default("[]"),
  allowedTopics: text("allowed_topics").notNull().default(""),
  difficulties: text("difficulties").notNull().default(""),
  summaryPreference: text("summary_preference").notNull().default("Resumos curtos, objetivos e fáceis de memorizar."),
  flashcardPreference: text("flashcard_preference").notNull().default("Flashcards diretos, com uma ideia por cartão."),
  customInstructions: text("custom_instructions").notNull().default(""),
  syllabusOnly: integer("syllabus_only", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("contestant_profiles_user_idx").on(table.userId)]);

export const userSessions = sqliteTable("user_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  tokenHash: text("token_hash").notNull(),
  createdAt: text("created_at").notNull(),
  lastSeenAt: text("last_seen_at").notNull(),
  expiresAt: text("expires_at").notNull(),
}, (table) => [
  uniqueIndex("user_sessions_token_unique").on(table.tokenHash),
  index("user_sessions_user_idx").on(table.userId),
]);

export const authTokens = sqliteTable("auth_tokens", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  kind: text("kind", { enum: ["verify_email", "reset_password"] }).notNull(),
  tokenHash: text("token_hash").notNull(),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
  usedAt: text("used_at"),
}, (table) => [
  uniqueIndex("auth_tokens_token_unique").on(table.tokenHash),
  index("auth_tokens_user_kind_idx").on(table.userId, table.kind),
]);

export const authRateLimits = sqliteTable("auth_rate_limits", {
  keyHash: text("key_hash").primaryKey(),
  attempts: integer("attempts").notNull().default(0),
  windowStartedAt: text("window_started_at").notNull(),
  blockedUntil: text("blocked_until"),
});

export const topicState = sqliteTable("topic_state", {
  userId: text("user_id").notNull(),
  topicId: text("topic_id").notNull(),
  summaryHtml: text("summary_html").notNull().default(""),
  reviewText: text("review_text").notNull().default(""),
  completed: integer("completed", { mode: "boolean" }).notNull().default(false),
  totalSeconds: integer("total_seconds").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.topicId] }),
  index("topic_state_user_idx").on(table.userId),
]);

export const summaries = sqliteTable("summaries", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  topicId: text("topic_id").notNull(),
  title: text("title").notNull().default("Resumo"),
  contentHtml: text("content_html").notNull().default(""),
  reviewText: text("review_text").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [
  index("summaries_user_topic_idx").on(table.userId, table.topicId),
]);

export const activities = sqliteTable("activities", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull(),
  type: text("type").notNull(),
  topicId: text("topic_id").notNull(),
  topicName: text("topic_name").notNull(),
  subjectName: text("subject_name").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("activities_user_created_idx").on(table.userId, table.createdAt)]);

export const studyLogs = sqliteTable("study_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull(),
  topicId: text("topic_id").notNull(),
  seconds: integer("seconds").notNull(),
  studiedAt: text("studied_at").notNull(),
}, (table) => [index("study_logs_user_idx").on(table.userId)]);

export const errorNotes = sqliteTable("error_notes", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  topicId: text("topic_id").notNull(),
  subjectId: text("subject_id").notNull(),
  subjectName: text("subject_name").notNull(),
  topicName: text("topic_name").notNull(),
  priority: text("priority").notNull(),
  title: text("title").notNull().default("Erro registrado"),
  mistake: text("mistake").notNull(),
  correctAnswer: text("correct_answer").notNull(),
  reason: text("reason").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [
  index("error_notes_user_updated_idx").on(table.userId, table.updatedAt),
  index("error_notes_user_topic_idx").on(table.userId, table.topicId),
]);

export const questionNotes = sqliteTable("question_notes", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  subjectId: text("subject_id").notNull(),
  subjectName: text("subject_name").notNull(),
  topicId: text("topic_id").notNull(),
  topicName: text("topic_name").notNull(),
  question: text("question").notNull(),
  correctAnswer: text("correct_answer").notNull(),
  incorrectAnswers: text("incorrect_answers").notNull().default("[]"),
  title: text("title").notNull(),
  correctExplanation: text("correct_explanation").notNull().default(""),
  incorrectExplanations: text("incorrect_explanations").notNull().default("[]"),
  bankTraps: text("bank_traps").notNull().default(""),
  summary: text("summary").notNull(),
  contentHtml: text("content_html").notNull().default(""),
  factualConflict: integer("factual_conflict", { mode: "boolean" }).notNull().default(false),
  isPriority: integer("is_priority", { mode: "boolean" }).notNull().default(false),
  conflictWarning: text("conflict_warning").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [
  index("question_notes_user_updated_idx").on(table.userId, table.updatedAt),
  index("question_notes_user_subject_topic_idx").on(table.userId, table.subjectId, table.topicId),
]);

export const errorReviewCycles = sqliteTable("error_review_cycles", {
  userId: text("user_id").primaryKey(),
  id: text("id").notNull(),
  startDate: text("start_date").notNull(),
  createdAt: text("created_at").notNull(),
});

export const errorReviewMarks = sqliteTable("error_review_marks", {
  userId: text("user_id").notNull(),
  cycleId: text("cycle_id").notNull(),
  reviewDate: text("review_date").notNull(),
  noteType: text("note_type").notNull(),
  noteId: text("note_id").notNull(),
  reviewedAt: text("reviewed_at").notNull(),
}, (table) => [primaryKey({ columns: [table.userId, table.cycleId, table.reviewDate, table.noteType, table.noteId] })]);

export const flashcards = sqliteTable("flashcards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull(),
  topicId: text("topic_id").notNull(),
  sourceSummaryId: text("source_summary_id"),
  sourceErrorId: text("source_error_id"),
  topicName: text("topic_name").notNull(),
  subjectName: text("subject_name").notNull(),
  priority: text("priority").notNull(),
  sourceReview: text("source_review").notNull(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  dueAt: text("due_at").notNull(),
  intervalDays: integer("interval_days").notNull().default(0),
  lastReviewedAt: text("last_reviewed_at"),
  createdAt: text("created_at").notNull(),
}, (table) => [
  index("flashcards_user_due_idx").on(table.userId, table.dueAt),
  index("flashcards_source_summary_idx").on(table.sourceSummaryId),
  index("flashcards_source_error_idx").on(table.sourceErrorId),
]);

export const studyScheduleSettings = sqliteTable("study_schedule_settings", {
  userId: text("user_id").notNull(),
  id: text("id").notNull(),
  availableDays: text("available_days").notNull().default("[]"),
  minutesPerDay: integer("minutes_per_day").notNull().default(180),
  dailyMinutes: text("daily_minutes").notNull().default("{}"),
  includedSubjectIds: text("included_subject_ids").notNull().default("[]"),
  subjectColors: text("subject_colors").notNull().default("{}"),
  subjectPriorities: text("subject_priorities").notNull().default("{}"),
  sessionMinutes: integer("session_minutes").notNull().default(60),
  updatedAt: text("updated_at").notNull(),
}, (table) => [primaryKey({ columns: [table.userId, table.id] })]);

export const studyScheduleBlocks = sqliteTable("study_schedule_blocks", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  day: text("day").notNull(),
  subjectId: text("subject_id").notNull(),
  title: text("title").notNull().default("Estudo"),
  topic: text("topic").notNull().default(""),
  startMinutes: integer("start_minutes").notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  position: integer("position").notNull().default(0),
  completed: integer("completed", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("study_schedule_user_day_position_idx").on(table.userId, table.day, table.position)]);

export const writingThemes = sqliteTable("writing_themes", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  prompt: text("prompt").notNull().default(""),
  category: text("category").notNull().default("Sociedade"),
  difficulty: text("difficulty", { enum: ["INICIANTE", "INTERMEDIÁRIO", "AVANÇADO"] }).notNull().default("INTERMEDIÁRIO"),
  sourceType: text("source_type", { enum: ["OFICIAL", "SIMULADO", "PRÓPRIO"] }).notNull().default("SIMULADO"),
  rules: text("rules").notNull().default(""),
  favorite: integer("favorite", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("writing_themes_user_updated_idx").on(table.userId, table.updatedAt)]);

export const writingSkeletons = sqliteTable("writing_skeletons", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  introduction: text("introduction").notNull().default(""),
  development1: text("development_1").notNull().default(""),
  development2: text("development_2").notNull().default(""),
  conclusion: text("conclusion").notNull().default(""),
  customMarkers: text("custom_markers").notNull().default("[]"),
  favorite: integer("favorite", { mode: "boolean" }).notNull().default(false),
  originalId: text("original_id"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("writing_skeletons_user_updated_idx").on(table.userId, table.updatedAt)]);

export const writingIntroductions = sqliteTable("writing_introductions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  themeId: text("theme_id"),
  themeTitle: text("theme_title").notNull(),
  understanding: text("understanding").notNull().default(""),
  thesis: text("thesis").notNull().default(""),
  argument1: text("argument_1").notNull().default(""),
  argument2: text("argument_2").notNull().default(""),
  assembled: text("assembled").notNull().default(""),
  mode: text("mode", { enum: ["APRENDIZADO", "GUIADO", "PROVA"] }).notNull().default("GUIADO"),
  analysisJson: text("analysis_json").notNull().default("{}"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("writing_introductions_user_updated_idx").on(table.userId, table.updatedAt)]);

export const writingEssays = sqliteTable("writing_essays", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  themeId: text("theme_id"),
  title: text("title").notNull(),
  mode: text("mode", { enum: ["DIGITAL", "MANUSCRITO"] }).notNull().default("DIGITAL"),
  status: text("status", { enum: ["RASCUNHO", "FINALIZADA", "CORRIGIDA"] }).notNull().default("RASCUNHO"),
  content: text("content").notNull().default(""),
  planningJson: text("planning_json").notNull().default("{}"),
  wordCount: integer("word_count").notNull().default(0),
  lineEstimate: integer("line_estimate").notNull().default(0),
  durationSeconds: integer("duration_seconds").notNull().default(0),
  currentVersion: integer("current_version").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("writing_essays_user_updated_idx").on(table.userId, table.updatedAt)]);

export const writingEssayVersions = sqliteTable("writing_essay_versions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  essayId: text("essay_id").notNull(),
  version: integer("version").notNull(),
  content: text("content").notNull(),
  wordCount: integer("word_count").notNull().default(0),
  createdAt: text("created_at").notNull(),
}, (table) => [index("writing_versions_user_essay_idx").on(table.userId, table.essayId, table.version)]);

export const writingManuscripts = sqliteTable("writing_manuscripts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  essayId: text("essay_id").notNull(),
  fileId: text("file_id").notNull(),
  pageNumber: integer("page_number").notNull().default(1),
  contentType: text("content_type").notNull(),
  transcription: text("transcription").notNull().default(""),
  uncertaintyNotes: text("uncertainty_notes").notNull().default(""),
  confirmed: integer("confirmed", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("writing_manuscripts_user_essay_page_idx").on(table.userId, table.essayId, table.pageNumber)]);

export const writingCorrections = sqliteTable("writing_corrections", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  essayId: text("essay_id").notNull(),
  bank: text("bank").notNull().default("Concurso público"),
  score: integer("score").notNull().default(0),
  maxScore: integer("max_score").notNull().default(100),
  criteriaJson: text("criteria_json").notNull().default("[]"),
  feedback: text("feedback").notNull().default(""),
  model: text("model").notNull().default(""),
  createdAt: text("created_at").notNull(),
}, (table) => [index("writing_corrections_user_essay_idx").on(table.userId, table.essayId, table.createdAt)]);

export const writingErrors = sqliteTable("writing_errors", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  correctionId: text("correction_id"),
  essayId: text("essay_id"),
  type: text("type").notNull(),
  excerpt: text("excerpt").notNull().default(""),
  explanation: text("explanation").notNull(),
  frequency: integer("frequency").notNull().default(1),
  gravity: text("gravity", { enum: ["LEVE", "MÉDIA", "GRAVE"] }).notNull().default("MÉDIA"),
  exercise: text("exercise").notNull().default(""),
  status: text("status", { enum: ["PENDENTE", "EM_REVISÃO", "SUPERADO"] }).notNull().default("PENDENTE"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("writing_errors_user_status_idx").on(table.userId, table.status, table.updatedAt)]);

export const writingRepertoires = sqliteTable("writing_repertoires", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  category: text("category").notNull().default("Sociedade"),
  content: text("content").notNull(),
  source: text("source").notNull().default(""),
  verified: integer("verified", { mode: "boolean" }).notNull().default(false),
  favorite: integer("favorite", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("writing_repertoires_user_updated_idx").on(table.userId, table.updatedAt)]);

export const writingConversations = sqliteTable("writing_conversations", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  threadId: text("thread_id").notNull(),
  mode: text("mode", { enum: ["ENSINO", "TREINAMENTO"] }).notNull().default("TREINAMENTO"),
  role: text("role", { enum: ["user", "assistant"] }).notNull(),
  content: text("content").notNull(),
  contextJson: text("context_json").notNull().default("{}"),
  createdAt: text("created_at").notNull(),
}, (table) => [index("writing_conversations_user_thread_idx").on(table.userId, table.threadId, table.createdAt)]);

export const writingProgress = sqliteTable("writing_progress", {
  userId: text("user_id").notNull(),
  lessonId: text("lesson_id").notNull(),
  completed: integer("completed", { mode: "boolean" }).notNull().default(false),
  score: integer("score").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
}, (table) => [primaryKey({ columns: [table.userId, table.lessonId] })]);

export const writingSimulations = sqliteTable("writing_simulations", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  themeId: text("theme_id").notNull(),
  essayId: text("essay_id"),
  mode: text("mode", { enum: ["DIGITAL", "MANUSCRITO"] }).notNull().default("DIGITAL"),
  bank: text("bank").notNull().default("Concurso público"),
  timeLimitMinutes: integer("time_limit_minutes").notNull().default(90),
  lineLimit: integer("line_limit").notNull().default(30),
  status: text("status", { enum: ["PRONTO", "EM_ANDAMENTO", "FINALIZADO"] }).notNull().default("PRONTO"),
  startedAt: text("started_at"),
  finishedAt: text("finished_at"),
  createdAt: text("created_at").notNull(),
}, (table) => [index("writing_simulations_user_created_idx").on(table.userId, table.createdAt)]);
