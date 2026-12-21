CREATE TABLE IF NOT EXISTS `source_registry` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`adapter_id` text NOT NULL,
	`name` text NOT NULL,
	`access` text NOT NULL,
	`url` text,
	`terms_url` text,
	`license` text,
	`automated_extraction_allowed` integer DEFAULT true NOT NULL,
	`check_robots` integer DEFAULT true NOT NULL,
	`rate_limit_per_minute` integer DEFAULT 6 NOT NULL,
	`base_confidence` integer DEFAULT 60 NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`last_run_at` integer,
	`last_status` text,
	`last_error` text,
	`total_runs` integer DEFAULT 0 NOT NULL,
	`total_created` integer DEFAULT 0 NOT NULL,
	`total_records` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `source_registry_tenant_adapter_idx` ON `source_registry` (`tenant_id`,`adapter_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `source_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`source_id` text,
	`adapter_id` text NOT NULL,
	`query` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`records_seen` integer DEFAULT 0 NOT NULL,
	`records_taken` integer DEFAULT 0 NOT NULL,
	`records_created` integer DEFAULT 0 NOT NULL,
	`records_matched` integer DEFAULT 0 NOT NULL,
	`skipped` integer DEFAULT 0 NOT NULL,
	`assertions_created` integer DEFAULT 0 NOT NULL,
	`assertions_verified` integer DEFAULT 0 NOT NULL,
	`conflicts` integer DEFAULT 0 NOT NULL,
	`needs_review` integer DEFAULT 0 NOT NULL,
	`error` text,
	`started_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`finished_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `source_runs_tenant_idx` ON `source_runs` (`tenant_id`,`started_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `source_records` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`source_id` text NOT NULL,
	`external_id` text NOT NULL,
	`raw_name` text NOT NULL,
	`raw_json` text DEFAULT '{}' NOT NULL,
	`raw_url` text,
	`fetched_at` integer NOT NULL,
	`org_id` text,
	`match_type` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `source_records_source_external_idx` ON `source_records` (`tenant_id`,`source_id`,`external_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `source_records_org_idx` ON `source_records` (`org_id`);
