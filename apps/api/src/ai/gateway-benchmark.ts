import * as Joi from 'joi';
/** Synthetic fixture results only. No owner identity, key, memory or raw request fields. */
export type BenchmarkRecord={modelId:string;caseId:number;status:'ok'|'timeout'|'cancelled'|'fallback'|'error';latencyMs:number;inputTokens:number|null;outputTokens:number|null;estimatedMicroUsd:string|null;qualityScore:number|null;contextPreserved:boolean|null};
const count=Joi.number().integer().min(0).max(Number.MAX_SAFE_INTEGER).allow(null).required();
const schema=Joi.object({modelId:Joi.string().max(160).required(),caseId:Joi.number().integer().min(1).max(60).required(),status:Joi.string().valid('ok','timeout','cancelled','fallback','error').required(),latencyMs:Joi.number().min(0).max(3600000).required(),inputTokens:count,outputTokens:count,estimatedMicroUsd:Joi.string().pattern(/^\d{1,30}$/).allow(null).required(),qualityScore:Joi.number().min(0).max(4).allow(null).required(),contextPreserved:Joi.boolean().allow(null).required()}).unknown(false);
export function benchmarkSummary(records:unknown[]){
 if(!Array.isArray(records)||records.length>6000)throw new Error('Invalid synthetic benchmark');
 const groups:Record<string,BenchmarkRecord[]>=Object.create(null),seen=new Set<string>();
 for(const record of records){const p=schema.validate(record,{convert:false});if(p.error)throw new Error('Invalid benchmark record');const r=p.value as BenchmarkRecord,k=r.modelId+':'+r.caseId;if(seen.has(k))throw new Error('Duplicate benchmark case');seen.add(k);(groups[r.modelId]??=[]).push(r);}
 return Object.fromEntries(Object.entries(groups).map(([id,rows])=>{
  const latency=rows.map(r=>r.latencyMs).sort((a,b)=>a-b),quality=rows.filter(r=>r.status==='ok'&&r.qualityScore!==null),context=rows.filter(r=>r.contextPreserved!==null);
  return [id,{attempts:rows.length,delivered:rows.filter(r=>r.status==='ok').length,timeouts:rows.filter(r=>r.status==='timeout').length,p50Ms:latency[Math.ceil(latency.length*.5)-1],p95Ms:latency[Math.ceil(latency.length*.95)-1],inputTokens:rows.reduce((s,r)=>s+(r.inputTokens??0),0),outputTokens:rows.reduce((s,r)=>s+(r.outputTokens??0),0),knownEstimatedMicroUsd:rows.reduce((s,r)=>s+BigInt(r.estimatedMicroUsd??0),0n).toString(),unknownCosts:rows.filter(r=>r.estimatedMicroUsd===null).length,qualityRated:quality.length,meanQuality:quality.length?quality.reduce((s,r)=>s+r.qualityScore!,0)/quality.length:null,contextRated:context.length,contextPassed:context.filter(r=>r.contextPreserved===true).length}];
 }));
}
