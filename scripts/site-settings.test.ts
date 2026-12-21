import { describe, expect, it } from 'vitest';
import { separateSecrets, withBundle } from './site-settings.mjs';

const ref = (name: string) => ({ name, valueFrom: { secretKeyRef: { name, key: 'latest' } } });
const service = {
  metadata: { name: 'site' },
  spec: {
    template: {
      metadata: { name: 'site-00001' },
      spec: {
        containers: [
          { image: 'x', env: [{ name: 'NODE_ENV', value: 'production' }, ref('APP_URL'), ref('SESSION_SECRET')] },
        ],
      },
    },
    traffic: [{ latestRevision: true, percent: 100 }],
  },
  status: { url: 'x' },
};

describe('site settings', () => {
  it('replaces every separate secret with the combined one, leaving the rest and the original alone', () => {
    const before = JSON.stringify(service);
    const traffic = [{ revisionName: 'site-00001', percent: 100 }];
    const next = withBundle(service, traffic);
    expect(next.spec.template.spec.containers[0].env).toEqual([
      { name: 'NODE_ENV', value: 'production' },
      { name: 'APP_SECRETS', valueFrom: { secretKeyRef: { name: 'portfolio-secrets', key: 'latest' } } },
    ]);
    expect(next.spec.template.metadata).toEqual({});
    expect(next.spec.traffic).toEqual(traffic);
    expect(separateSecrets(service).map((item: { name: string }) => item.name)).toEqual(['APP_URL', 'SESSION_SECRET']);
    expect(separateSecrets(next)).toEqual([]);
    expect(withBundle(next).spec.template.spec.containers[0].env).toEqual(next.spec.template.spec.containers[0].env);
    expect(JSON.stringify(service)).toBe(before);
  });
});
