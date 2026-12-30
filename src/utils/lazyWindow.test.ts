import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadOrReload } from './lazyWindow';

describe('loadOrReload', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  });
  const missing = () => Promise.reject(new Error('Failed to fetch dynamically imported module'));

  it('returns the loaded window without reloading', async () => {
    const reload = vi.fn();
    await expect(loadOrReload(async () => 'window', reload)).resolves.toBe('window');
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads once when the file is gone, then reports the error instead of looping', async () => {
    const reload = vi.fn();
    void loadOrReload(missing, reload);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    await expect(loadOrReload(missing, reload)).rejects.toThrow('dynamically imported');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('never reloads when it cannot remember that it did', async () => {
    vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => {} });
    const reload = vi.fn();
    await expect(loadOrReload(missing, reload)).rejects.toThrow('dynamically imported');
    expect(reload).not.toHaveBeenCalled();
  });
});
