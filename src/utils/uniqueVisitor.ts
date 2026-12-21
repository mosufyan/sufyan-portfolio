/**
 * Counts each browser once per action without identifying anyone.
 * The browser remembers which actions were already counted and sends only `first: true`;
 * no visitor ID is created or sent.
 */

// The suffix changes with the server's counting period, so a reset counts every browser afresh.
const COUNTED_KEY = 'ms_counted_actions_2';
const OWNER_DEVICE_KEY = 'ms_owner_device';

/** Counted or being sent right now, so a quick second click is not "first" again. */
const claimed = new Set<string>();

function readCounted(): string[] | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(COUNTED_KEY) || '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
  } catch (error) {
    return error instanceof SyntaxError ? [] : null;
  }
}

/** True when this browser has never been counted for the action. Unknown (storage blocked) is false. */
export function claimFirst(action: string): boolean {
  const counted = readCounted();
  if (!counted || counted.includes(action) || claimed.has(action)) return false;
  claimed.add(action);
  return true;
}

/** Keep the claim once the server accepted it, or release it so the next attempt can count. */
export function settleFirst(action: string, accepted: boolean): void {
  if (!accepted) {
    claimed.delete(action);
    return;
  }
  try {
    const counted = readCounted() ?? [];
    if (!counted.includes(action)) {
      window.localStorage.setItem(COUNTED_KEY, JSON.stringify([...counted, action]));
    }
  } catch {
    /* storage full or blocked: the in-memory claim still holds for this page */
  }
}

/** Remember that the owner signs in on this browser, so their own visits are not counted. */
export function markOwnerDevice(): void {
  try {
    window.localStorage.setItem(OWNER_DEVICE_KEY, '1');
  } catch {
    /* non-fatal */
  }
}

export function isOwnerDevice(): boolean {
  try {
    return window.localStorage.getItem(OWNER_DEVICE_KEY) === '1';
  } catch {
    return false;
  }
}
