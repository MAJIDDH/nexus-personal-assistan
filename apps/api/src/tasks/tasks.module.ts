import {TaskAgentExecutor} from '../agent/task-agent.executor';
import {MemoryModule} from '../memory/memory.module';
import { Module } from '@nestjs/common';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

@Module({ imports:[MemoryModule], controllers: [TasksController], providers: [TasksService,TaskAgentExecutor], exports:[TasksService,TaskAgentExecutor] })
export class TasksModule {}
