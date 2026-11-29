-- Additive schema only. Run transactionally; never rewrite 010 or historical liabilities.
ALTER TABLE remote_consents DROP CONSTRAINT remote_consents_provider_check;
ALTER TABLE remote_consents ADD CONSTRAINT remote_consents_provider_check CHECK(provider IN ('openai','anthropic','gemini','groq','openrouter','bigmodel'));
ALTER TABLE remote_consents ADD COLUMN recipients text[];
ALTER TABLE remote_limits DROP CONSTRAINT remote_limits_provider_check;
ALTER TABLE remote_limits ADD CONSTRAINT remote_limits_provider_check CHECK(provider IN ('openai','anthropic','gemini','groq','openrouter','bigmodel'));
-- NULL preserves historical metered policy. New rows default deny.
ALTER TABLE remote_limits ADD COLUMN minute_requests integer CHECK(minute_requests>=0);
ALTER TABLE remote_limits ADD COLUMN concurrent_requests integer CHECK(concurrent_requests>=0);
ALTER TABLE remote_limits ALTER COLUMN minute_requests SET DEFAULT 0;
ALTER TABLE remote_limits ALTER COLUMN concurrent_requests SET DEFAULT 0;
CREATE TABLE remote_provider_limits (
 provider text PRIMARY KEY CHECK(provider IN ('openai','anthropic','gemini','groq','openrouter','bigmodel')),
 minute_requests integer NOT NULL DEFAULT 0 CHECK(minute_requests>=0),
 daily_requests integer NOT NULL DEFAULT 0 CHECK(daily_requests>=0),
 monthly_requests integer NOT NULL DEFAULT 0 CHECK(monthly_requests>=0),
 concurrent_requests integer NOT NULL DEFAULT 0 CHECK(concurrent_requests>=0)
);
INSERT INTO remote_provider_limits(provider) VALUES('openai'),('anthropic'),('gemini'),('groq'),('openrouter'),('bigmodel');
ALTER TABLE remote_reservations ADD COLUMN cost_mode text NOT NULL DEFAULT 'metered' CHECK(cost_mode IN ('metered','zero_price'));
ALTER TABLE remote_reservations ADD COLUMN price_valid_until timestamptz;
ALTER TABLE remote_reservations DROP CONSTRAINT remote_reservations_reserved_micro_usd_check;
ALTER TABLE remote_reservations ADD CONSTRAINT remote_reservations_reserved_micro_usd_check CHECK(
 (cost_mode='metered' AND reserved_micro_usd>0) OR
 (cost_mode='zero_price' AND reserved_micro_usd=0 AND input_rate=0 AND output_rate=0 AND price_valid_until IS NOT NULL AND price_version<>''));
CREATE INDEX remote_reservations_provider_quota_idx ON remote_reservations(provider,created_at,state);
