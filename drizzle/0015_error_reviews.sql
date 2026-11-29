CREATE TABLE IF NOT EXISTS `error_review_cycles` (
  `user_id` text PRIMARY KEY NOT NULL,
  `id` text NOT NULL,
  `start_date` text NOT NULL,
  `created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `error_review_marks` (
  `user_id` text NOT NULL,
  `cycle_id` text NOT NULL,
  `review_date` text NOT NULL,
  `note_type` text NOT NULL,
  `note_id` text NOT NULL,
  `reviewed_at` text NOT NULL,
  PRIMARY KEY(`user_id`, `cycle_id`, `review_date`, `note_type`, `note_id`)
);
