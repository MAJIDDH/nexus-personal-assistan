import {MemoryAgentExecutor} from './memory-agent.executor';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { MemoryIdentityService, MemoryAccessGuard } from './memory-access';
import { MemoryService } from './memory.service';
import { MemoryController } from './memory.controller';
@Module({imports:[DatabaseModule],controllers:[MemoryController],providers:[MemoryAgentExecutor,MemoryService,MemoryIdentityService,MemoryAccessGuard],exports:[MemoryAgentExecutor,MemoryService,MemoryIdentityService,MemoryAccessGuard]})
export class MemoryModule {}
