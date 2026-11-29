import * as Joi from 'joi';

/** Provider-neutral projection of server-authorized memory, not a write/approval contract. */
export const MEMORY_CATEGORIES=Object.freeze(['preference','fact','project','business','decision','summary'] as const);
export const MEMORY_SOURCE_TYPES=Object.freeze(['manual','conversation','task'] as const);
export type MemoryContextRecord={
 id:string;category:typeof MEMORY_CATEGORIES[number];content:string;
 source_type:typeof MEMORY_SOURCE_TYPES[number];source_reference:string;
 source_conversation_id:string|null;
 /** Optional only for older projections; current producers include null for non-task sources. */
 source_task_id?:string|null;
};
export const memoryContextRecordSchema=Joi.object({
 id:Joi.string().uuid().required(),category:Joi.string().valid(...MEMORY_CATEGORIES).required(),
 content:Joi.string().max(700).required(),source_type:Joi.string().valid(...MEMORY_SOURCE_TYPES).required(),
 source_reference:Joi.string().max(200).required(),
 source_conversation_id:Joi.when('source_type',{is:'conversation',then:Joi.string().uuid().required(),otherwise:Joi.valid(null).required()}),
 source_task_id:Joi.when('source_type',{is:'task',then:Joi.string().uuid().required(),otherwise:Joi.valid(null)}),
}).unknown(false);

