import { environmentSchema } from './env.validation';

describe('environmentSchema', () => {
  it('applies safe local defaults when optional variables are absent', () => {
    const { error, value } = environmentSchema.validate({});

    expect(error).toBeUndefined();
    expect(value).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      AI_PROVIDER: 'mock',
      AI_TIMEOUT_MS: 30000,
      DATABASE_URL:
        'postgresql://nexus:nexus_local_only@localhost:5432/nexus_dev',
    });
  });

  it('accepts a valid local PostgreSQL URL and numeric port', () => {
    const { error, value } = environmentSchema.validate({
      PORT: '3100',
      DATABASE_URL: 'postgres://nexus:example@localhost:5432/nexus_test',
    });

    expect(error).toBeUndefined();
    expect(value.PORT).toBe(3100);
  });

  it('rejects invalid ports', () => {
    const { error } = environmentSchema.validate({ PORT: 70000 });

    expect(error).toBeDefined();
  });

  it.each(['mock', 'local', 'remote'])('accepts the future %s provider selection without configuring a transport', AI_PROVIDER => {
    const { error, value } = environmentSchema.validate({ AI_PROVIDER, AI_TIMEOUT_MS: '1000' });
    expect(error).toBeUndefined();
    expect(value.AI_TIMEOUT_MS).toBe(1000);
  });

  it.each([{ AI_PROVIDER: 'unknown' }, { AI_TIMEOUT_MS: 0 }, { AI_TIMEOUT_MS: 99 },
    { AI_TIMEOUT_MS: 30001 }, { AI_TIMEOUT_MS: 100.5 }, { AI_TIMEOUT_MS: 'bad' },
  ])('rejects unsafe provider configuration: %p', config => {
    expect(environmentSchema.validate(config).error).toBeDefined();
  });

  it('rejects non-PostgreSQL database URL schemes', () => {
    const { error } = environmentSchema.validate({
      DATABASE_URL: 'https://example.invalid/database',
    });

    expect(error).toBeDefined();
  });
});
