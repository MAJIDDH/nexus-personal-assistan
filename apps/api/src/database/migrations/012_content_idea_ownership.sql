-- Preserve existing records without guessing an owner. Unowned legacy rows remain hidden.
ALTER TABLE content_ideas ADD COLUMN owner_id uuid;
CREATE INDEX content_ideas_owner_created_idx ON content_ideas(owner_id,created_at DESC,id DESC);
