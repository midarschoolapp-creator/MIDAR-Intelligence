-- مراجعة بشرية لأدلة بيانات التواصل: pending / confirmed / rejected
ALTER TABLE contact_evidence ADD COLUMN review_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE contact_evidence ADD COLUMN reviewed_by TEXT;
ALTER TABLE contact_evidence ADD COLUMN reviewed_at INTEGER;
CREATE INDEX IF NOT EXISTS contact_evidence_review_idx ON contact_evidence (tenant_id, review_status, created_at);
