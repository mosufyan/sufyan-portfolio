import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetAccessReceiptsForTests,
  markAccessUnlocked,
  setChatVisitorReceipt,
} from './accessReceipts';
import { findAnySessionReceipt, trackEngagement } from './engagementTelemetry';

function installMemorySessionStorage() {
  const store = new Map<string, string>();
  const sessionStorageMock = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
  vi.stubGlobal('window', { sessionStorage: sessionStorageMock });
  vi.stubGlobal('sessionStorage', sessionStorageMock);
}

beforeEach(() => {
  installMemorySessionStorage();
});

afterEach(() => {
  __resetAccessReceiptsForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('engagementTelemetry receipts', () => {
  it('findAnySessionReceipt reads live memory receipts, not dead storage keys', () => {
    sessionStorage.setItem('ms_cv_session_receipt', 'stale-storage-only');
    expect(findAnySessionReceipt()).toBeUndefined();
    markAccessUnlocked('pdf', 'live-cv-receipt');
    expect(findAnySessionReceipt()).toBe('live-cv-receipt');
  });

  it('trackEngagement attaches chat visitor receipt when no explicit receipt passed', () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    setChatVisitorReceipt('chat-live-receipt');
    trackEngagement('vcf_download');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(String(init.body)) as { type: string; receipt?: string };
    expect(body.type).toBe('vcf_download');
    expect(body.receipt).toBe('chat-live-receipt');
  });
});
