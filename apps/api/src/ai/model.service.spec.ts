import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MockModelProvider } from './mock-model.provider';
import { ModelProvider, ModelProviderKind, ModelRequest } from './model-provider';
import { ModelService } from './model.service';

describe('ModelService text-only boundary', () => {
  const request = { task: 'summarize', input: 'synthetic fixture' };
  const mockResult = { provider: 'mock', task: 'summarize', output: 'MOCK_RESPONSE: synthetic fixture' };
  const service = (kind: ModelProviderKind = 'mock', providers: ModelProvider[] = []) =>
    new ModelService(new ConfigService({ AI_PROVIDER: kind, AI_TIMEOUT_MS: 100 }), new MockModelProvider(), providers);

  afterEach(() => { jest.useRealTimers(); });

  it('preserves the existing mock behavior by default', async () => {
    await expect(service().complete(request)).resolves.toEqual(mockResult);
  });

  it.each(['local'] as const)('accepts an injected %s adapter and projects only text fields', async kind => {
    const adapter: ModelProvider = { kind, async complete(input, options) {
      expect(options.signal).toBeInstanceOf(AbortSignal);
      expect(Object.isFrozen(input)).toBe(true);
      return { provider: kind, task: input.task, output: 'adapter text',
        actions: [{ tool: 'tasks', action: 'create' }], approval: { confirmed: true } };
    } };
    await expect(service(kind, [adapter]).complete(request)).resolves.toEqual({ provider: kind, task: 'summarize', output: 'adapter text' });
  });

  it('falls back without any adapter/network call when the selected adapter is unavailable', async () => {
    await expect(service('remote').complete(request)).resolves.toEqual({ ...mockResult, fallback: 'unavailable' });
  });

  it('does not choose arbitrarily between duplicate adapter registrations', async () => {
    const complete = jest.fn();
    const adapter: ModelProvider = { kind: 'local', complete };
    await expect(service('local', [adapter, adapter]).complete(request)).resolves.toEqual({ ...mockResult, fallback: 'unavailable' });
    expect(complete).not.toHaveBeenCalled();
  });

  it('enforces a timeout even if the adapter ignores abort, and releases its timer', async () => {
    jest.useFakeTimers();
    let signal: AbortSignal | undefined;
    const adapter: ModelProvider = { kind: 'local', complete(_request, options) {
      signal = options.signal;
      return new Promise(() => {});
    } };
    const result = service('local', [adapter]).complete(request);
    await jest.advanceTimersByTimeAsync(100);
    await expect(result).resolves.toEqual({ ...mockResult, fallback: 'timeout' });
    expect(signal?.aborted).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('uses a 30-second local deadline when no timeout override is configured', async () => {
    jest.useFakeTimers();
    const adapter: ModelProvider = { kind: 'local', complete() { return new Promise(() => {}); } };
    const models = new ModelService(new ConfigService({ AI_PROVIDER: 'local' }), new MockModelProvider(), [adapter]);
    let settled = false;
    const result = models.complete(request).then(value => { settled = true; return value; });
    await jest.advanceTimersByTimeAsync(29999);
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toEqual({ ...mockResult, fallback: 'timeout' });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('aborts an active adapter on caller cancellation without waiting for timeout', async () => {
    jest.useFakeTimers();
    const controller = new AbortController();
    let signal: AbortSignal | undefined;
    const adapter: ModelProvider = { kind: 'local', complete(_request, options) {
      signal = options.signal;
      return new Promise(() => {});
    } };
    const result = service('local', [adapter]).complete(request, controller.signal);
    await Promise.resolve();
    controller.abort();
    await expect(result).resolves.toEqual({ ...mockResult, fallback: 'cancelled' });
    expect(signal?.aborted).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('does not invoke an adapter for a request already cancelled', async () => {
    const controller = new AbortController(); controller.abort();
    const complete = jest.fn();
    await expect(service('remote', [{ kind: 'local', complete }]).complete(request, controller.signal))
      .resolves.toEqual({ ...mockResult, fallback: 'cancelled' });
    expect(complete).not.toHaveBeenCalled();
  });

  it('falls back on adapter errors without leaking the error message', async () => {
    const adapter: ModelProvider = { kind: 'local', async complete() { throw new Error('private adapter details'); } };
    await expect(service('local', [adapter]).complete(request)).resolves.toEqual({ ...mockResult, fallback: 'error' });
  });

  it.each([null, { provider: 'local', task: 'summarize', output: 12 },
    { provider: 'mock', task: 'summarize', output: 'wrong provider' },
    { provider: 'local', task: 'other', output: 'wrong task' },
    { provider: 'local', task: 'summarize', output: ' ' },
  ])('treats invalid responses as unavailable text, never executable actions: %p', async response => {
    const adapter = { kind: 'local', async complete() { return response; } } as ModelProvider;
    await expect(service('local', [adapter]).complete(request)).resolves.toEqual({ ...mockResult, fallback: 'invalid_response' });
  });

  it.each([{ task: '', input: 'text' }, { task: 'a'.repeat(101), input: 'text' },
    { task: 'summarize', input: 'a'.repeat(16001) }, { task: 'summarize', input: 12 },
  ])('rejects invalid requests before any provider call', async input => {
    const complete = jest.fn();
    await expect(service('remote', [{ kind: 'local', complete }]).complete(input as ModelRequest)).rejects.toBeInstanceOf(BadRequestException);
    expect(complete).not.toHaveBeenCalled();
  });
});
