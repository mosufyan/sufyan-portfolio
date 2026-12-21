import { describe, expect, it, vi } from 'vitest';

vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn() }));
vi.mock('../firebase', () => ({ db: {} }));

const { parseOverrideEntries } = await import('./siteDictionary');

describe('parseOverrideEntries', () => {
  it('keeps valid entries and drops malformed ones', () => {
    expect(parseOverrideEntries({ entries: { a: { s: 'Hi', t: 'नमस्ते' }, b: { s: 'x' }, c: null, d: { s: 'y', t: '' } } }))
      .toEqual({ Hi: 'नमस्ते' });
    expect(parseOverrideEntries(undefined)).toEqual({});
    expect(parseOverrideEntries({ entries: 'no' })).toEqual({});
  });
});
