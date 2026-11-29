// Test-only persistence double. Runtime always uses PostgreSQL and never imports this file.
import {ConflictException,NotFoundException} from '@nestjs/common';
import {AgentRun,RunScope,RunStore} from '../../src/agent/autonomous-contract';
export class TestRunStore implements RunStore{
 readonly rows=new Map<string,AgentRun>();
 constructor(private readonly now=()=>Date.now()){}
 async create(run:AgentRun){const previous=[...this.rows.values()].find(r=>r.owner===run.owner&&r.requestId===run.requestId);if(previous){if(previous.digest!==run.digest||previous.session!==run.session)throw new ConflictException();return structuredClone(previous);}this.rows.set(run.id,structuredClone(run));return structuredClone(run);}
 async read(scope:RunScope,id:string){const run=this.rows.get(id);if(!run||run.owner!==scope.owner||run.session!==scope.session)throw new NotFoundException();return structuredClone(run);}
 async change(scope:RunScope,id:string,change:(run:AgentRun,now:number)=>void){const original=this.rows.get(id);if(!original||original.owner!==scope.owner||original.session!==scope.session)throw new NotFoundException();const run=structuredClone(original);change(run,this.now());run.version++;this.rows.set(id,structuredClone(run));return structuredClone(run);}
}
