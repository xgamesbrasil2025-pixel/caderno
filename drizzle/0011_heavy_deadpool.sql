CREATE TABLE `question_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`subject_id` text NOT NULL,
	`subject_name` text NOT NULL,
	`topic_id` text NOT NULL,
	`topic_name` text NOT NULL,
	`question` text NOT NULL,
	`correct_answer` text NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `question_notes_user_updated_idx` ON `question_notes` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `question_notes_user_subject_topic_idx` ON `question_notes` (`user_id`,`subject_id`,`topic_id`);