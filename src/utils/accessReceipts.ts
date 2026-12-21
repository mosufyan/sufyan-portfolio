/**
 * Access-gate unlock flags + HMAC receipts.
 * Unlock flags may live in sessionStorage for UX; receipts stay memory-only (XSS-resistant).
 * Unlock is only valid when a live memory receipt is present.
 */

export type AccessGateAction =
  | 'pdf'
  | 'print'
  | 'ats'
  | 'install'
  | 'architecture'
  | 'casestudies'
  | 'rolefit'
  | 'booking';

/** @deprecated Prefer CV_EXPORT_UNLOCK_KEY / PWA_INSTALL_UNLOCK_KEY — kept for session migration */
export const ACCESS_UNLOCK_STORAGE_KEY = 'ms_cv_download_unlocked';
export const CV_EXPORT_UNLOCK_KEY = 'ms_cv_export_unlocked';
export const PWA_INSTALL_UNLOCK_KEY = 'ms_pwa_install_unlocked';
export const ARCHITECTURE_UNLOCK_KEY = 'ms_architecture_unlocked';
export const CASE_STUDIES_UNLOCK_KEY = 'ms_casestudies_unlocked';
export const ROLE_FIT_UNLOCK_KEY = 'ms_rolefit_unlocked';
export const BOOKING_UNLOCK_KEY = 'ms_booking_unlocked';
export const CV_SESSION_RECEIPT_KEY = 'ms_cv_session_receipt';
export const PWA_SESSION_RECEIPT_KEY = 'ms_pwa_session_receipt';
export const ARCHITECTURE_SESSION_RECEIPT_KEY = 'ms_architecture_session_receipt';
export const CASE_STUDIES_SESSION_RECEIPT_KEY = 'ms_casestudies_session_receipt';
export const ROLE_FIT_SESSION_RECEIPT_KEY = 'ms_rolefit_session_receipt';
export const BOOKING_SESSION_RECEIPT_KEY = 'ms_booking_session_receipt';

const memoryReceipts = new Map<string, string>();

/** Live-chat visitor receipt (set by ChatWidget; never persisted to storage). */
let chatVisitorReceipt: string | null = null;

function readStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function removeStorage(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function receiptMemoryKey(action: AccessGateAction): string {
  if (action === 'install') return PWA_SESSION_RECEIPT_KEY;
  if (action === 'architecture') return ARCHITECTURE_SESSION_RECEIPT_KEY;
  if (action === 'casestudies') return CASE_STUDIES_SESSION_RECEIPT_KEY;
  if (action === 'rolefit') return ROLE_FIT_SESSION_RECEIPT_KEY;
  if (action === 'booking') return BOOKING_SESSION_RECEIPT_KEY;
  return CV_SESSION_RECEIPT_KEY;
}

function hasUnlockFlag(action: AccessGateAction): boolean {
  if (action === 'install') {
    return readStorage(PWA_INSTALL_UNLOCK_KEY) === '1';
  }
  if (action === 'architecture') {
    return readStorage(ARCHITECTURE_UNLOCK_KEY) === '1';
  }
  if (action === 'casestudies') {
    return readStorage(CASE_STUDIES_UNLOCK_KEY) === '1';
  }
  if (action === 'rolefit') {
    return readStorage(ROLE_FIT_UNLOCK_KEY) === '1';
  }
  if (action === 'booking') {
    return readStorage(BOOKING_UNLOCK_KEY) === '1';
  }
  return (
    readStorage(CV_EXPORT_UNLOCK_KEY) === '1' || readStorage(ACCESS_UNLOCK_STORAGE_KEY) === '1'
  );
}

export function getSessionReceipt(action: AccessGateAction = 'pdf'): string | null {
  return memoryReceipts.get(receiptMemoryKey(action)) || null;
}

/**
 * True only when unlock flag AND live memory receipt exist.
 * Stale flags after refresh (receipt lost) are cleared automatically.
 */
export function isAccessUnlocked(action: AccessGateAction = 'pdf'): boolean {
  if (!hasUnlockFlag(action)) return false;
  const receipt = getSessionReceipt(action);
  if (!receipt) {
    clearAccessUnlocked(action);
    return false;
  }
  return true;
}

export function markAccessUnlocked(action: AccessGateAction, sessionReceipt?: string): void {
  if (action === 'install') {
    writeStorage(PWA_INSTALL_UNLOCK_KEY, '1');
    if (sessionReceipt) memoryReceipts.set(PWA_SESSION_RECEIPT_KEY, sessionReceipt);
    return;
  }
  if (action === 'architecture') {
    writeStorage(ARCHITECTURE_UNLOCK_KEY, '1');
    if (sessionReceipt) memoryReceipts.set(ARCHITECTURE_SESSION_RECEIPT_KEY, sessionReceipt);
    return;
  }
  if (action === 'casestudies') {
    writeStorage(CASE_STUDIES_UNLOCK_KEY, '1');
    if (sessionReceipt) memoryReceipts.set(CASE_STUDIES_SESSION_RECEIPT_KEY, sessionReceipt);
    return;
  }
  if (action === 'rolefit') {
    writeStorage(ROLE_FIT_UNLOCK_KEY, '1');
    if (sessionReceipt) memoryReceipts.set(ROLE_FIT_SESSION_RECEIPT_KEY, sessionReceipt);
    return;
  }
  if (action === 'booking') {
    writeStorage(BOOKING_UNLOCK_KEY, '1');
    if (sessionReceipt) memoryReceipts.set(BOOKING_SESSION_RECEIPT_KEY, sessionReceipt);
    return;
  }
  writeStorage(CV_EXPORT_UNLOCK_KEY, '1');
  if (sessionReceipt) memoryReceipts.set(CV_SESSION_RECEIPT_KEY, sessionReceipt);
  removeStorage(ACCESS_UNLOCK_STORAGE_KEY);
  // Drop any legacy receipt tokens previously written to sessionStorage.
  removeStorage(CV_SESSION_RECEIPT_KEY);
  removeStorage(PWA_SESSION_RECEIPT_KEY);
}

export function clearAccessUnlocked(action: AccessGateAction = 'pdf'): void {
  if (action === 'install') {
    removeStorage(PWA_INSTALL_UNLOCK_KEY);
    memoryReceipts.delete(PWA_SESSION_RECEIPT_KEY);
    removeStorage(PWA_SESSION_RECEIPT_KEY);
    return;
  }
  if (action === 'architecture') {
    removeStorage(ARCHITECTURE_UNLOCK_KEY);
    memoryReceipts.delete(ARCHITECTURE_SESSION_RECEIPT_KEY);
    removeStorage(ARCHITECTURE_SESSION_RECEIPT_KEY);
    return;
  }
  if (action === 'casestudies') {
    removeStorage(CASE_STUDIES_UNLOCK_KEY);
    memoryReceipts.delete(CASE_STUDIES_SESSION_RECEIPT_KEY);
    return;
  }
  if (action === 'rolefit') {
    removeStorage(ROLE_FIT_UNLOCK_KEY);
    memoryReceipts.delete(ROLE_FIT_SESSION_RECEIPT_KEY);
    return;
  }
  if (action === 'booking') {
    removeStorage(BOOKING_UNLOCK_KEY);
    memoryReceipts.delete(BOOKING_SESSION_RECEIPT_KEY);
    return;
  }
  removeStorage(CV_EXPORT_UNLOCK_KEY);
  removeStorage(ACCESS_UNLOCK_STORAGE_KEY);
  memoryReceipts.delete(CV_SESSION_RECEIPT_KEY);
  removeStorage(CV_SESSION_RECEIPT_KEY);
}

export function setChatVisitorReceipt(receipt: string | null): void {
  chatVisitorReceipt = receipt && receipt.trim() ? receipt.trim().slice(0, 4096) : null;
}

export function getChatVisitorReceipt(): string | null {
  return chatVisitorReceipt;
}

/** Best-effort receipt for engagement unique-email attribution. */
export function findAnyLiveReceipt(): string | undefined {
  for (const action of ['architecture', 'casestudies', 'rolefit', 'booking', 'pdf', 'install'] as const) {
    const r = getSessionReceipt(action);
    if (r && r.trim()) return r.trim().slice(0, 4096);
  }
  if (chatVisitorReceipt) return chatVisitorReceipt;
  return undefined;
}

/** Test helper — wipe in-memory receipt state. */
export function __resetAccessReceiptsForTests(): void {
  memoryReceipts.clear();
  chatVisitorReceipt = null;
}
