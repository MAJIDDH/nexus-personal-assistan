import {createHash} from 'node:crypto';
export type RunState='running'|'paused'|'awaiting_owner'|'cancelled'|'failed'|'unknown'|'succeeded';
export type Proposal={kind:'tool';tool:string;version:1;input:unknown}|{kind:'finish'}|{kind:'ask';question:string};
export type Observation={step:number;tool:string;status:'verified'|'failed'|'unknown';source:string;digest:string};
export type AgentRun={id:string;owner:string;session:string;requestId:string;goal:string;digest:string;version:number;mode:'synthetic';state:RunState;phase:'plan'|'validate'|'execute'|'observe';steps:number;plans:number;maxSteps:number;deadline:number;lease:string|null;leaseUntil:number;proposal:Proposal|null;observations:Observation[];reason:string;createdAt:number;updatedAt:number};
export type RunScope={owner:string;session:string};
export interface RunStore{
 create(run:AgentRun):Promise<AgentRun>;
 read(scope:RunScope,id:string):Promise<AgentRun>;
 change(scope:RunScope,id:string,change:(run:AgentRun,now:number)=>void):Promise<AgentRun>;
}
export interface RunPlanner{next(run:Readonly<AgentRun>,signal:AbortSignal):Promise<unknown>}
export const digest=(data:unknown)=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
export const runView=(run:AgentRun)=>{const {owner,lease,leaseUntil,digest:hash,...view}=run;return view;};
