import * as Joi from 'joi';
import {memoryContextRecordSchema} from '../memory/memory-context';

/** Provider-neutral, text-only envelope. Memory authorization remains on the server. */
export const modelChatContextSchema=Joi.object({
 message:Joi.string().max(2000).required(),
 history:Joi.array().max(24).items(Joi.object({role:Joi.string().valid('user','assistant').required(),content:Joi.string().max(2000).required()}).unknown(false)).required(),
 timeZone:Joi.string().valid('Asia/Tehran').required(),
 memories:Joi.array().max(4).items(memoryContextRecordSchema),
}).unknown(false).required();
