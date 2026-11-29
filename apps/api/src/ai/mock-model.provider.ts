import { Injectable } from '@nestjs/common';
import { ModelProvider, ModelRequest } from './model-provider';

export type MockModelRequest = ModelRequest;

export type MockModelResponse = {
  provider: 'mock';
  task: string;
  output: string;
};

@Injectable()
export class MockModelProvider implements ModelProvider {
  readonly kind = 'mock' as const;
  async complete(request: MockModelRequest): Promise<MockModelResponse> {
    return {
      provider: 'mock',
      task: request.task,
      output: `MOCK_RESPONSE: ${request.input}`,
    };
  }
}
