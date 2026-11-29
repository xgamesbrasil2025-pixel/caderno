CREATE TABLE `writing_conversations` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`thread_id` text NOT NULL,
	`mode` text DEFAULT 'TREINAMENTO' NOT NULL,
	`role` text NOT NULL,
	`content` text NOT NULL,
	`context_json` text DEFAULT '{}' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_conversations_user_thread_idx` ON `writing_conversations` (`user_id`,`thread_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `writing_corrections` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`essay_id` text NOT NULL,
	`bank` text DEFAULT 'Concurso público' NOT NULL,
	`score` integer DEFAULT 0 NOT NULL,
	`max_score` integer DEFAULT 100 NOT NULL,
	`criteria_json` text DEFAULT '[]' NOT NULL,
	`feedback` text DEFAULT '' NOT NULL,
	`model` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_corrections_user_essay_idx` ON `writing_corrections` (`user_id`,`essay_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `writing_errors` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`correction_id` text,
	`essay_id` text,
	`type` text NOT NULL,
	`excerpt` text DEFAULT '' NOT NULL,
	`explanation` text NOT NULL,
	`frequency` integer DEFAULT 1 NOT NULL,
	`gravity` text DEFAULT 'MÉDIA' NOT NULL,
	`exercise` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'PENDENTE' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_errors_user_status_idx` ON `writing_errors` (`user_id`,`status`,`updated_at`);--> statement-breakpoint
CREATE TABLE `writing_essay_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`essay_id` text NOT NULL,
	`version` integer NOT NULL,
	`content` text NOT NULL,
	`word_count` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_versions_user_essay_idx` ON `writing_essay_versions` (`user_id`,`essay_id`,`version`);--> statement-breakpoint
CREATE TABLE `writing_essays` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`theme_id` text,
	`title` text NOT NULL,
	`mode` text DEFAULT 'DIGITAL' NOT NULL,
	`status` text DEFAULT 'RASCUNHO' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`planning_json` text DEFAULT '{}' NOT NULL,
	`word_count` integer DEFAULT 0 NOT NULL,
	`line_estimate` integer DEFAULT 0 NOT NULL,
	`duration_seconds` integer DEFAULT 0 NOT NULL,
	`current_version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_essays_user_updated_idx` ON `writing_essays` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `writing_introductions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`theme_id` text,
	`theme_title` text NOT NULL,
	`understanding` text DEFAULT '' NOT NULL,
	`thesis` text DEFAULT '' NOT NULL,
	`argument_1` text DEFAULT '' NOT NULL,
	`argument_2` text DEFAULT '' NOT NULL,
	`assembled` text DEFAULT '' NOT NULL,
	`mode` text DEFAULT 'GUIADO' NOT NULL,
	`analysis_json` text DEFAULT '{}' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_introductions_user_updated_idx` ON `writing_introductions` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `writing_manuscripts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`essay_id` text NOT NULL,
	`file_id` text NOT NULL,
	`page_number` integer DEFAULT 1 NOT NULL,
	`content_type` text NOT NULL,
	`transcription` text DEFAULT '' NOT NULL,
	`uncertainty_notes` text DEFAULT '' NOT NULL,
	`confirmed` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_manuscripts_user_essay_page_idx` ON `writing_manuscripts` (`user_id`,`essay_id`,`page_number`);--> statement-breakpoint
CREATE TABLE `writing_progress` (
	`user_id` text NOT NULL,
	`lesson_id` text NOT NULL,
	`completed` integer DEFAULT false NOT NULL,
	`score` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `lesson_id`)
);
--> statement-breakpoint
CREATE TABLE `writing_repertoires` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`category` text DEFAULT 'Sociedade' NOT NULL,
	`content` text NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`verified` integer DEFAULT false NOT NULL,
	`favorite` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_repertoires_user_updated_idx` ON `writing_repertoires` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `writing_simulations` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`theme_id` text NOT NULL,
	`essay_id` text,
	`mode` text DEFAULT 'DIGITAL' NOT NULL,
	`bank` text DEFAULT 'Concurso público' NOT NULL,
	`time_limit_minutes` integer DEFAULT 90 NOT NULL,
	`line_limit` integer DEFAULT 30 NOT NULL,
	`status` text DEFAULT 'PRONTO' NOT NULL,
	`started_at` text,
	`finished_at` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_simulations_user_created_idx` ON `writing_simulations` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `writing_skeletons` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`introduction` text DEFAULT '' NOT NULL,
	`development_1` text DEFAULT '' NOT NULL,
	`development_2` text DEFAULT '' NOT NULL,
	`conclusion` text DEFAULT '' NOT NULL,
	`custom_markers` text DEFAULT '[]' NOT NULL,
	`favorite` integer DEFAULT false NOT NULL,
	`original_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_skeletons_user_updated_idx` ON `writing_skeletons` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `writing_themes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`prompt` text DEFAULT '' NOT NULL,
	`category` text DEFAULT 'Sociedade' NOT NULL,
	`difficulty` text DEFAULT 'INTERMEDIÁRIO' NOT NULL,
	`source_type` text DEFAULT 'SIMULADO' NOT NULL,
	`rules` text DEFAULT '' NOT NULL,
	`favorite` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `writing_themes_user_updated_idx` ON `writing_themes` (`user_id`,`updated_at`);