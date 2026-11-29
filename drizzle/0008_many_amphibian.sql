ALTER TABLE `study_schedule_blocks` ADD `topic` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `study_schedule_blocks` ADD `completed` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `study_schedule_settings` ADD `daily_minutes` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `study_schedule_settings` ADD `subject_colors` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `study_schedule_settings` ADD `subject_priorities` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `study_schedule_settings` ADD `session_minutes` integer DEFAULT 60 NOT NULL;