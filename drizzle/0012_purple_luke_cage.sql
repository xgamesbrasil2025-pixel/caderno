ALTER TABLE `question_notes` ADD `incorrect_answers` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `question_notes` ADD `correct_explanation` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `question_notes` ADD `incorrect_explanations` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `question_notes` ADD `bank_traps` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `question_notes` ADD `factual_conflict` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `question_notes` ADD `conflict_warning` text DEFAULT '' NOT NULL;