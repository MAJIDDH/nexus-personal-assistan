import * as Joi from 'joi';
import { parseMemoryAccessKeys } from '../memory/memory-access';
import {MODEL_REGISTRY} from '../ai/model-registry';

export const environmentSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  AI_PROVIDER: Joi.string().valid('mock', 'local', 'remote').default('mock'),
  AI_MODEL:Joi.string().valid(...MODEL_REGISTRY.map(model=>model.id)),
  AI_TIMEOUT_MS: Joi.number().integer().min(100).max(30000).default(30000),
  MEMORY_ACCESS_KEYS_JSON: Joi.string().custom((value, helpers) => { try { parseMemoryAccessKeys(value); return value; } catch { return helpers.error('any.invalid'); } }),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .default('postgresql://nexus:nexus_local_only@localhost:5432/nexus_dev'),
});
