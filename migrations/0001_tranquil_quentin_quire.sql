CREATE TABLE `entry_limits` (
	`id` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `entry_expiry` ON `entry_limits` (`expires_at`);--> statement-breakpoint
ALTER TABLE `rooms` ADD `expires_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `rooms_expiry` ON `rooms` (`expires_at`);