export type ModelProviderKind = 'mock' | 'local' | 'remote';
export type ModelRequest = Readonly<{ task: string; input: string }>;
export type ModelUsage=Readonly<{inputTokens:number;outputTokens:number}>;
export type ModelResponse = { provider: ModelProviderKind; task: string; output: string;usage?:ModelUsage };

export const MODEL_CONTRACT_VERSION=1 as const;
/** Trusted server transport options; never accepted from chat bodies or model output. */
export type ModelProviderOptions={signal:AbortSignal;contractVersion?:1;model?:string;maxOutputCharacters?:number;maxInputTokens?:number;maxOutputTokens?:number;zeroPriceOnly?:boolean;recipients?:readonly string[]};
export type ProviderErrorCode='unavailable'|'timeout'|'cancelled'|'error'|'invalid_response'|'authentication'|'rate_limited'|'budget_exceeded'|'policy_denied';
export class ModelProviderError extends Error {
 constructor(readonly code:ProviderErrorCode){super(code);}
}

/** Text only. Model output is untrusted data, never an executable tool/action. */
export interface ModelProvider {
  readonly adapterId?: string;
  readonly kind: ModelProviderKind;
  /** Synchronous validation/serialization only: MUST NOT open a transport. */
  prepare?(request:ModelRequest,options:ModelProviderOptions):()=>Promise<ModelResponse>;
  complete(request: ModelRequest, options: ModelProviderOptions): Promise<ModelResponse>;
}

/** Future adapters register here through Nest DI; no transports are installed by default. */
export const MODEL_PROVIDERS = Symbol('NEXUS_MODEL_PROVIDERS');
