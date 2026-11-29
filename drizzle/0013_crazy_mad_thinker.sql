CREATE TABLE `contestant_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`contest_name` text DEFAULT 'Polícia Militar da Bahia (PMBA)' NOT NULL,
	`position` text DEFAULT 'Soldado' NOT NULL,
	`examining_board` text DEFAULT '' NOT NULL,
	`notice` text DEFAULT '' NOT NULL,
	`current_level` text DEFAULT 'INTERMEDIÁRIO' NOT NULL,
	`answer_style` text DEFAULT 'CURTA' NOT NULL,
	`question_difficulty` text DEFAULT 'MISTA' NOT NULL,
	`question_quantity` integer DEFAULT 10 NOT NULL,
	`subject_ids` text DEFAULT '[]' NOT NULL,
	`allowed_topics` text DEFAULT '' NOT NULL,
	`difficulties` text DEFAULT '' NOT NULL,
	`summary_preference` text DEFAULT 'Resumos curtos, objetivos e fáceis de memorizar.' NOT NULL,
	`flashcard_preference` text DEFAULT 'Flashcards diretos, com uma ideia por cartão.' NOT NULL,
	`custom_instructions` text DEFAULT '' NOT NULL,
	`syllabus_only` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `contestant_profiles_user_idx` ON `contestant_profiles` (`user_id`);