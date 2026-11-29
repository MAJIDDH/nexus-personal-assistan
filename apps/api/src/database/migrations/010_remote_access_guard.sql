-- Additive only. No existing domain data, keys or configuration is changed.
CREATE TABLE remote_consents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL,
 provider text NOT NULL CHECK(provider IN ('openai','anthropic','gemini')),
 policy_version text NOT NULL CHECK(policy_version='remote-v1'),
 scopes text[] NOT NULL CHECK(cardinality(scopes)>0 AND scopes <@ ARRAY['message','history','memory']::text[]),
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 revoked_at timestamptz, UNIQUE(owner_id,id)
);
CREATE TABLE remote_limits (
 owner_id uuid NOT NULL, provider text NOT NULL CHECK(provider IN ('openai','anthropic','gemini')),
 daily_requests integer NOT NULL DEFAULT 0 CHECK(daily_requests>=0),
 monthly_requests integer NOT NULL DEFAULT 0 CHECK(monthly_requests>=0),
 daily_micro_usd bigint NOT NULL DEFAULT 0 CHECK(daily_micro_usd>=0),
 monthly_micro_usd bigint NOT NULL DEFAULT 0 CHECK(monthly_micro_usd>=0),
 PRIMARY KEY(owner_id,provider)
);
CREATE TABLE remote_reservations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, provider text NOT NULL,
 request_id uuid NOT NULL, consent_id uuid NOT NULL, policy_version text NOT NULL,
 model text NOT NULL, scopes text[] NOT NULL, payload_digest text NOT NULL CHECK(length(payload_digest)=64),
 price_version text NOT NULL, input_rate bigint NOT NULL CHECK(input_rate>=0), output_rate bigint NOT NULL CHECK(output_rate>=0),
 max_input_tokens integer NOT NULL CHECK(max_input_tokens>0), max_output_tokens integer NOT NULL CHECK(max_output_tokens>0),
 reserved_micro_usd bigint NOT NULL CHECK(reserved_micro_usd>0),
 calculated_micro_usd bigint CHECK(calculated_micro_usd>=0), billed_micro_usd bigint CHECK(billed_micro_usd>=0),
 input_tokens integer CHECK(input_tokens>=0), output_tokens integer CHECK(output_tokens>=0),
 state text NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','unknown','released','settled')),
 created_at timestamptz NOT NULL DEFAULT now(), dispatched_at timestamptz, settled_at timestamptz, outcome_at timestamptz,
 error_code text CHECK(error_code IN ('unavailable','timeout','cancelled','error','invalid_response','authentication','rate_limited','budget_exceeded','policy_denied')),
 evidence_sha256 text CHECK(evidence_sha256 ~ '^[0-9a-f]{64}$'),
 settlement_reason text CHECK(settlement_reason IN ('invoice_confirmed','provider_usage_confirmed','provider_no_charge')),
 UNIQUE(owner_id,provider,request_id),
 FOREIGN KEY(owner_id,consent_id) REFERENCES remote_consents(owner_id,id),
 FOREIGN KEY(owner_id,provider) REFERENCES remote_limits(owner_id,provider),
 CHECK(state<>'released' OR dispatched_at IS NULL),
 CHECK(state<>'unknown' OR dispatched_at IS NOT NULL),
 CHECK(state<>'settled' OR settled_at IS NOT NULL)
);
CREATE INDEX remote_reservations_budget_idx ON remote_reservations(owner_id,provider,state,created_at);
CREATE TABLE remote_audit_events (
 id bigserial PRIMARY KEY, owner_id uuid NOT NULL, provider text NOT NULL,
 reservation_id uuid, consent_id uuid, action text NOT NULL,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb, occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX remote_audit_owner_idx ON remote_audit_events(owner_id,id DESC);
