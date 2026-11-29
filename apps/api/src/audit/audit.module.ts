import {MemoryModule} from '../memory/memory.module';
import { Module } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';

@Module({ imports:[MemoryModule], controllers: [AuditController], providers: [AuditService] })
export class AuditModule {}
