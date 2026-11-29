import {MemoryModule} from '../memory/memory.module';
import { Module } from '@nestjs/common';
import { FeedbackController } from './feedback.controller';
import { FeedbackService } from './feedback.service';

@Module({ imports:[MemoryModule], controllers: [FeedbackController], providers: [FeedbackService] })
export class FeedbackModule {}
