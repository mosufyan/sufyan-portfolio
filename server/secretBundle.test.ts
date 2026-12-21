import { describe, expect, it } from 'vitest';
import { applySecretBundle } from './secretBundle.ts';

describe('applySecretBundle', () => {
  it('does nothing without a bundle', () => {
    const env = { SESSION_SECRET: 'kept' } as NodeJS.ProcessEnv;
    expect(applySecretBundle(env)).toEqual([]);
    expect(env).toEqual({ SESSION_SECRET: 'kept' });
  });

  it('spreads values exactly, replaces older ones, and drops the bundle', () => {
    const key = '{"private_key":"line one\\nabc=\\n"}';
    const env = {
      SESSION_SECRET: 'old',
      APP_SECRETS: JSON.stringify({ SESSION_SECRET: 'new', FIREBASE_SERVICE_ACCOUNT_JSON: key }),
    } as NodeJS.ProcessEnv;
    expect(applySecretBundle(env)).toEqual(['SESSION_SECRET', 'FIREBASE_SERVICE_ACCOUNT_JSON']);
    expect(env).toEqual({ SESSION_SECRET: 'new', FIREBASE_SERVICE_ACCOUNT_JSON: key });
  });

  it.each(['hunter2-not-json', '["hunter2"]', '{"SESSION_SECRET":["hunter2"]}', '{"bad name":"hunter2"}'])(
    'refuses a malformed bundle without repeating it: %s',
    (raw) => {
      const env = { APP_SECRETS: raw } as NodeJS.ProcessEnv;
      expect(() => applySecretBundle(env)).toThrow(/^(?!.*hunter2).*APP_SECRETS/);
    },
  );
});
