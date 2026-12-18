CREATE TABLE `volt_charges` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`booking` text NOT NULL,
	`passenger` text NOT NULL,
	`ride` text NOT NULL,
	`cents` integer NOT NULL,
	`method` text NOT NULL,
	`state` text NOT NULL,
	`remote` text,
	`url` text,
	`updated` integer NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `volt_charges_remote_unique` ON `volt_charges` (`remote`);