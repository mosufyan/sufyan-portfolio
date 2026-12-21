import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ARCHITECTURE_UNLOCK_KEY,
  CASE_STUDIES_UNLOCK_KEY,
  CV_EXPORT_UNLOCK_KEY,
  __resetAccessReceiptsForTests,
  clearAccessUnlocked,
  findAnyLiveReceipt,
  getSessionReceipt,
  isAccessUnlocked,
  markAccessUnlocked,
  setChatVisitorReceipt,
} from './accessReceipts';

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
  return sessionStorageMock;
}

beforeEach(() => {
  installMemorySessionStorage();
});

afterEach(() => {
  __resetAccessReceiptsForTests();
  vi.unstubAllGlobals();
});

describe('accessReceipts unlock ↔ receipt coupling', () => {
  it('is locked when neither flag nor receipt exist', () => {
    expect(isAccessUnlocked('architecture')).toBe(false);
    expect(isAccessUnlocked('pdf')).toBe(false);
  });

  it('unlocks only when flag and live receipt are both present', () => {
    markAccessUnlocked('architecture', 'receipt-arch-1');
    expect(isAccessUnlocked('architecture')).toBe(true);
    expect(getSessionReceipt('architecture')).toBe('receipt-arch-1');
  });

  it('treats stale sessionStorage unlock without memory receipt as locked and clears flag', () => {
    sessionStorage.setItem(ARCHITECTURE_UNLOCK_KEY, '1');
    sessionStorage.setItem(CV_EXPORT_UNLOCK_KEY, '1');
    expect(getSessionReceipt('architecture')).toBeNull();
    expect(isAccessUnlocked('architecture')).toBe(false);
    expect(sessionStorage.getItem(ARCHITECTURE_UNLOCK_KEY)).toBeNull();
    expect(isAccessUnlocked('pdf')).toBe(false);
    expect(sessionStorage.getItem(CV_EXPORT_UNLOCK_KEY)).toBeNull();
  });

  it('clearAccessUnlocked drops both flag and receipt', () => {
    markAccessUnlocked('pdf', 'receipt-cv');
    clearAccessUnlocked('pdf');
    expect(isAccessUnlocked('pdf')).toBe(false);
    expect(getSessionReceipt('pdf')).toBeNull();
  });

  it('keeps the case-studies unlock independent of the architecture unlock', () => {
    markAccessUnlocked('architecture', 'arch-receipt');
    expect(isAccessUnlocked('casestudies')).toBe(false);
    markAccessUnlocked('casestudies', 'cs-receipt');
    expect(isAccessUnlocked('casestudies')).toBe(true);
    expect(getSessionReceipt('casestudies')).toBe('cs-receipt');
    expect(sessionStorage.getItem(CASE_STUDIES_UNLOCK_KEY)).toBe('1');
    clearAccessUnlocked('casestudies');
    expect(isAccessUnlocked('casestudies')).toBe(false);
    expect(sessionStorage.getItem(CASE_STUDIES_UNLOCK_KEY)).toBeNull();
    expect(isAccessUnlocked('architecture')).toBe(true);
  });

  it('keeps the role-fit unlock independent of the other gates', () => {
    markAccessUnlocked('casestudies', 'cs-receipt');
    expect(isAccessUnlocked('rolefit')).toBe(false);
    markAccessUnlocked('rolefit', 'fit-receipt');
    expect(getSessionReceipt('rolefit')).toBe('fit-receipt');
    clearAccessUnlocked('rolefit');
    expect(isAccessUnlocked('rolefit')).toBe(false);
    expect(isAccessUnlocked('casestudies')).toBe(true);
  });

  it('treats a stale case-studies flag without a memory receipt as locked', () => {
    sessionStorage.setItem(CASE_STUDIES_UNLOCK_KEY, '1');
    expect(isAccessUnlocked('casestudies')).toBe(false);
    expect(sessionStorage.getItem(CASE_STUDIES_UNLOCK_KEY)).toBeNull();
  });

  it('findAnyLiveReceipt prefers access receipts then chat', () => {
    expect(findAnyLiveReceipt()).toBeUndefined();
    setChatVisitorReceipt('chat-receipt');
    expect(findAnyLiveReceipt()).toBe('chat-receipt');
    markAccessUnlocked('architecture', 'arch-receipt');
    expect(findAnyLiveReceipt()).toBe('arch-receipt');
  });
});
