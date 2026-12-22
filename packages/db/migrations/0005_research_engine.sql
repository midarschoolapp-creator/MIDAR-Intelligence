CREATE TABLE IF NOT EXISTS `research_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`org_id` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`contacts_status` text DEFAULT 'not_completed' NOT NULL,
	`summary` text,
	`queries` text DEFAULT '[]' NOT NULL,
	`stats` text DEFAULT '{}' NOT NULL,
	`notes` text DEFAULT '[]' NOT NULL,
	`provider` text,
	`error` text,
	`started_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`finished_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `research_runs_org_idx` ON `research_runs` (`tenant_id`,`org_id`,`started_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `research_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`tenant_id` text NOT NULL,
	`org_id` text NOT NULL,
	`url` text NOT NULL,
	`kind` text NOT NULL,
	`platform` text,
	`status` text NOT NULL,
	`http_status` integer,
	`title` text,
	`depth` integer DEFAULT 0 NOT NULL,
	`contact_hints` integer DEFAULT 0 NOT NULL,
	`error` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `research_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `research_sources_run_idx` ON `research_sources` (`run_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `research_sources_org_idx` ON `research_sources` (`tenant_id`,`org_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `contact_evidence` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`org_id` text NOT NULL,
	`run_id` text,
	`channel` text NOT NULL,
	`value` text NOT NULL,
	`normalized_value` text NOT NULL,
	`label` text,
	`source_kind` text NOT NULL,
	`platform` text,
	`source_url` text NOT NULL,
	`page_title` text,
	`evidence_text` text,
	`confidence` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'single_source' NOT NULL,
	`times_seen` integer DEFAULT 1 NOT NULL,
	`first_seen_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`last_seen_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`run_id`) REFERENCES `research_runs`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `contact_evidence_org_channel_value_idx` ON `contact_evidence` (`tenant_id`,`org_id`,`channel`,`normalized_value`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `contact_evidence_org_idx` ON `contact_evidence` (`org_id`);
