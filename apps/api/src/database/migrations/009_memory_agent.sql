-- Additive Memory Agent metadata. Existing content, validity, expiry and ownership are not rewritten.
ALTER TABLE memory_approvals ADD COLUMN cancelled_at timestamptz;
ALTER TABLE structured_memories DROP CONSTRAINT structured_memories_category_check;
ALTER TABLE structured_memories ADD CONSTRAINT structured_memories_category_check CHECK(category IN ('preference','fact','project','business','decision','summary'));
ALTER TABLE structured_memories DROP CONSTRAINT structured_memories_status_check;
ALTER TABLE structured_memories ADD CONSTRAINT structured_memories_status_check CHECK(status IN ('draft','confirmed','disputed','superseded'));
ALTER TABLE structured_memories ALTER COLUMN status SET DEFAULT 'draft';
ALTER TABLE structured_memories DROP CONSTRAINT structured_memories_source_type_check;
ALTER TABLE structured_memories ADD CONSTRAINT structured_memories_source_type_check CHECK(source_type IN ('manual','conversation','task'));
ALTER TABLE structured_memories ADD COLUMN subject_key text CHECK(length(subject_key) BETWEEN 1 AND 120),
 ADD COLUMN supersedes_id uuid, ADD COLUMN source_task_id uuid REFERENCES tasks(id) ON DELETE RESTRICT,
 ADD COLUMN long_term boolean NOT NULL DEFAULT false, ADD COLUMN sensitive_consent_at timestamptz;
CREATE UNIQUE INDEX memory_active_subject_idx ON structured_memories(owner_id,subject_key) WHERE subject_key IS NOT NULL AND status<>'superseded';
ALTER TABLE memory_conversations ADD COLUMN long_term boolean NOT NULL DEFAULT false, ADD COLUMN sensitive_consent_at timestamptz;
ALTER TABLE memory_audit_events DROP CONSTRAINT memory_audit_events_action_check;
ALTER TABLE memory_audit_events ADD CONSTRAINT memory_audit_events_action_check CHECK(action IN ('created','updated','deleted','messages_appended','approval_cancelled'));
