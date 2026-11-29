-- Preserve linked memory provenance: deletion must be approved separately for dependencies.
DO $$
DECLARE fk_name text;
BEGIN
 SELECT conname INTO fk_name FROM pg_constraint
 WHERE conrelid='structured_memories'::regclass
   AND confrelid='memory_conversations'::regclass AND contype='f';
 IF fk_name IS NOT NULL THEN
  EXECUTE format('ALTER TABLE structured_memories DROP CONSTRAINT %I',fk_name);
 END IF;
 ALTER TABLE structured_memories ADD CONSTRAINT memory_source_conversation_fk
  FOREIGN KEY(owner_id,source_conversation_id)
  REFERENCES memory_conversations(owner_id,id) ON DELETE RESTRICT;
END $$;
