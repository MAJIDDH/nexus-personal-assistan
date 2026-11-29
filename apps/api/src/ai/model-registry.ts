import type {ModelProviderKind} from './model-provider';

export const REMOTE_PROVIDERS=['openai','anthropic','gemini','groq','openrouter','bigmodel'] as const;
export type ProviderId='mock'|'ollama'|typeof REMOTE_PROVIDERS[number];
export type ModelRegistration=Readonly<{
 id:string;providerId:ProviderId;adapterId?:string;kind:ModelProviderKind;model:string;
 contextLimit?:number;capabilities?:Readonly<{toolCalling:boolean;structuredOutput:boolean;verified?:boolean}>;
 enabled:boolean;contractVersion:1;maxTimeoutMs:number;maxOutputCharacters:number;
 remoteMemoryAllowed:boolean;
 remote?:Readonly<{priceVersion:string;inputRate:number;outputRate:number;maxInputTokens:number;maxOutputTokens:number;promptTokenAllowance:number;costMode?:'metered'|'zero_price';zeroPriceVerified?:boolean;priceValidUntil?:string;recipients?:readonly string[];quota?:Readonly<{minute:number;daily:number;concurrent:number}>}>;
}>;
const entry=(id:string,providerId:ProviderId,kind:ModelProviderKind,model:string,enabled:boolean):ModelRegistration=>Object.freeze({id,providerId,kind,model,enabled,contractVersion:1,maxTimeoutMs:30000,maxOutputCharacters:32000,remoteMemoryAllowed:false});
/** Server-owned allowlist. Remote entries are placeholders, not installed adapters. */
export const MODEL_REGISTRY:readonly ModelRegistration[]=Object.freeze([
 entry('mock/default','mock','mock','mock',true),
 entry('ollama/qwen3:1.7b','ollama','local','qwen3:1.7b',true),
 entry('openai/default','openai','remote','unselected',false),
 entry('anthropic/default','anthropic','remote','unselected',false),
 entry('gemini/default','gemini','remote','unselected',false),
 Object.freeze({...entry('groq/qwen','groq','remote','qwen/qwen3.8-27b',false),adapterId:'groq',capabilities:Object.freeze({toolCalling:true,structuredOutput:true,verified:false})}),
 Object.freeze({...entry('openrouter/ling','openrouter','remote','inclusionai/ling-3.2-flash:free',false),adapterId:'openrouter',contextLimit:1048576,capabilities:Object.freeze({toolCalling:true,structuredOutput:true,verified:false})}),
 Object.freeze({...entry('bigmodel/glm-flash','bigmodel','remote','glm-4.7-flash',false),adapterId:'bigmodel',contextLimit:200000,capabilities:Object.freeze({toolCalling:true,structuredOutput:true,verified:false})}),
]);
export const MODEL_REGISTRY_TOKEN=Symbol('NEXUS_MODEL_REGISTRY');
export function selectModel(kind:ModelProviderKind,id?:string,registry:readonly ModelRegistration[]=MODEL_REGISTRY){
 const selected=id??(kind==='mock'?'mock/default':kind==='local'?'ollama/qwen3:1.7b':'');
 return registry.find(model=>model.id===selected&&model.kind===kind&&model.enabled);
}
