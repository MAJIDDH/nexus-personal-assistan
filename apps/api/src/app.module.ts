import {AgentModule} from './agent/agent.module';
import {RemoteAccessService} from './ai/remote-access.service';
import {RemoteAccessController} from './ai/remote-access.controller';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { MockModelProvider } from './ai/mock-model.provider';
import { ModelService } from './ai/model.service';
import { MODEL_PROVIDERS } from './ai/model-provider';
import { OllamaModelProvider } from './ai/ollama-model.provider';
import {compatibleProviders} from './ai/openai-compatible.provider';
import {ConfigService} from '@nestjs/config';
import { ChatController } from './ai/chat.controller';
import { environmentSchema } from './config/env.validation';
import { HealthController } from './health/health.controller';
import { ToolPolicyService } from './security/tool-policy.service';
import { DatabaseModule } from './database/database.module';
import { ContentIdeasModule } from './content-ideas/content-ideas.module';
import { TasksModule } from './tasks/tasks.module';
import { AuditModule } from './audit/audit.module';
import { MemoryModule } from './memory/memory.module';
import { FeedbackModule } from './feedback/feedback.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: environmentSchema,
      validationOptions: {
        abortEarly: false,
        allowUnknown: true,
      },
    }),
    DatabaseModule,
    ContentIdeasModule,
    TasksModule,
    AuditModule,
    FeedbackModule,
    MemoryModule,
    AgentModule,
  ],
  controllers: [AppController, HealthController, ChatController,RemoteAccessController],
  providers: [ToolPolicyService, MockModelProvider, ModelService, OllamaModelProvider,RemoteAccessService,
    { provide: MODEL_PROVIDERS, useFactory: (ollama: OllamaModelProvider,config:ConfigService) => [ollama,...compatibleProviders(name=>config.get<string>(name))], inject: [OllamaModelProvider,ConfigService] },
  ],
})
export class AppModule {}
