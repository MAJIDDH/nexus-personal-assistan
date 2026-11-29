-- Additive, synthetic-data-only Phase 1 storage. Existing task/audit tables are untouched.
CREATE TABLE memory_approvals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, operation text NOT NULL,
 target_id uuid, payload_digest text NOT NULL CHECK(length(payload_digest)=64),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes', used_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX memory_approvals_owner_idx ON memory_approvals(owner_id,expires_at);
CREATE TABLE memory_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 sensitivity text NOT NULL CHECK(sensitivity IN ('standard','sensitive')),
 version integer NOT NULL DEFAULT 1, expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner_id,id)
);
CREATE TABLE memory_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, conversation_id uuid NOT NULL,
 ordinal bigserial NOT NULL, role text NOT NULL CHECK(role IN ('user','assistant')),
 content text NOT NULL CHECK(length(content) BETWEEN 1 AND 2000), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(owner_id,conversation_id) REFERENCES memory_conversations(owner_id,id) ON DELETE CASCADE
);
CREATE INDEX memory_messages_thread_idx ON memory_messages(owner_id,conversation_id,ordinal);
CREATE TABLE structured_memories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL,
 category text NOT NULL CHECK(category IN ('preference','fact','project','business')),
 content text NOT NULL CHECK(length(content) BETWEEN 1 AND 2000),
 sensitivity text NOT NULL CHECK(sensitivity IN ('standard','sensitive')),
 source_type text NOT NULL CHECK(source_type IN ('manual','conversation')),
 source_reference text NOT NULL CHECK(length(source_reference) BETWEEN 1 AND 200),
 source_conversation_id uuid, content_hash text NOT NULL CHECK(length(content_hash)=64),
 status text NOT NULL DEFAULT 'confirmed' CHECK(status='confirmed'), version integer NOT NULL DEFAULT 1,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner_id,content_hash),
 FOREIGN KEY(owner_id,source_conversation_id) REFERENCES memory_conversations(owner_id,id) ON DELETE SET NULL(source_conversation_id)
);
CREATE INDEX structured_memories_owner_idx ON structured_memories(owner_id,category,updated_at DESC);
CREATE TABLE memory_audit_events (
 id bigserial PRIMARY KEY, owner_id uuid NOT NULL, entity_type text NOT NULL CHECK(entity_type IN ('memory','conversation')),
 entity_id uuid NOT NULL, action text NOT NULL CHECK(action IN ('created','updated','deleted','messages_appended')),
 metadata jsonb NOT NULL DEFAULT '{}', occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX memory_audit_owner_idx ON memory_audit_events(owner_id,occurred_at DESC,id DESC);
