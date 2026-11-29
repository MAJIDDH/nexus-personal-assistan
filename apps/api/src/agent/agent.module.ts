import {Module} from '@nestjs/common';
import {MemoryModule} from '../memory/memory.module';
import {TasksModule} from '../tasks/tasks.module';
import {AgentController} from './agent.controller';
import {AutonomousRunController} from './autonomous.controller';
import {PostgresRunStore} from './autonomous-store';
import {AgentToolRegistry} from './autonomous-tools';
import {AutonomousRunService,SyntheticRunPlanner} from './autonomous-run';
@Module({imports:[MemoryModule,TasksModule],controllers:[AgentController,AutonomousRunController],providers:[PostgresRunStore,AgentToolRegistry,{provide:AutonomousRunService,useFactory:(store:PostgresRunStore,tools:AgentToolRegistry)=>new AutonomousRunService(store,tools,new SyntheticRunPlanner()),inject:[PostgresRunStore,AgentToolRegistry]}]})
export class AgentModule{}
