import {MemoryModule} from '../memory/memory.module';
import { Module } from '@nestjs/common';
import { ContentIdeasController } from './content-ideas.controller';
import { ContentIdeasService } from './content-ideas.service';

@Module({
  imports:[MemoryModule],
  controllers: [ContentIdeasController],
  providers: [ContentIdeasService],
})
export class ContentIdeasModule {}
