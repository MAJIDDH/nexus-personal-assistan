-- PROPOSED ONLY. Outside the migration runner. Do not apply to the primary DB without owner approval.
-- Additive; does not edit tasks, memory, approvals, identities, remote budgets or existing audit records.
-- Extend existing audit allowlists, retaining every previous value and row.
ALTER TABLE audit_events DROP CONSTRAINT audit_events_entity_type_check;
ALTER TABLE audit_events ADD CONSTRAINT audit_events_entity_type_check CHECK(entity_type IN ('task','agent_run'));
ALTER TABLE audit_events DROP CONSTRAINT audit_events_action_check;
ALTER TABLE audit_events ADD CONSTRAINT audit_events_action_check CHECK(action IN ('created','updated','status_changed','checkpoint'));
CREATE TABLE agent_runs (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL,
 session_id uuid NOT NULL,
 request_id uuid NOT NULL,
 state text NOT NULL CHECK(state IN ('running','paused','awaiting_owner','cancelled','failed','unknown','succeeded')),
 version integer NOT NULL CHECK(version>=1),
 document jsonb NOT NULL CHECK(jsonb_typeof(document)='object' AND document ?& ARRAY['id','owner','session','mode','state'] AND document->>'mode'='synthetic'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(owner_id,request_id),
 CHECK(document->>'id'=id::text AND document->>'owner'=owner_id::text AND document->>'session'=session_id::text AND document->>'state'=state)
);
CREATE INDEX agent_runs_owner_session ON agent_runs(owner_id,session_id,created_at DESC,id);
CREATE INDEX agent_runs_open ON agent_runs(owner_id,state) WHERE state IN ('running','paused','awaiting_owner','unknown');
