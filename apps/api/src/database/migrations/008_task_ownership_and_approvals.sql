-- Add ownership without rewriting or assigning any existing task/audit row.
CREATE TABLE task_ownership (
 task_id uuid PRIMARY KEY REFERENCES tasks(id) ON DELETE RESTRICT,
 owner_id uuid NOT NULL, version integer NOT NULL DEFAULT 1 CHECK(version>0),
 assigned_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX task_ownership_owner_idx ON task_ownership(owner_id,task_id);
CREATE TABLE task_approvals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL,
 operation text NOT NULL CHECK(operation IN ('task.create','task.update','task.status')),
 target_id uuid, expected_version integer NOT NULL, payload_digest text NOT NULL CHECK(length(payload_digest)=64),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes',
 used_at timestamptz, cancelled_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX task_approvals_owner_idx ON task_approvals(owner_id,expires_at);
CREATE OR REPLACE FUNCTION record_task_audit_event() RETURNS trigger AS $$
DECLARE before_json jsonb; action_name text;
BEGIN
 IF TG_OP='INSERT' THEN before_json:=NULL;action_name:='created';
 ELSE before_json:=to_jsonb(OLD);action_name:=CASE WHEN OLD.status IS DISTINCT FROM NEW.status THEN 'status_changed' ELSE 'updated' END;
 END IF;
 INSERT INTO audit_events(entity_type,entity_id,action,actor,source,before_data,after_data)
 VALUES('task',NEW.id,action_name,coalesce(nullif(current_setting('nexus.owner_id',true),''),'local-user'),'local-api',before_json,to_jsonb(NEW));
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
