import { lazy, type ComponentType } from 'react';

const RELOADED_AT = 'lazy-window-reloaded-at';

/**
 * Loads a window's code the first time it is shown.
 * After a release, a tab opened before it asks for files that no longer exist: reload once to get the new
 * version. A second failure within a minute is a real fault, so it goes to the page's error screen.
 */
export async function loadOrReload<T>(load: () => Promise<T>, reload = () => window.location.reload()): Promise<T> {
  try {
    return await load();
  } catch (error) {
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(RELOADED_AT)) || 0;
      if (Date.now() - last > 60_000) sessionStorage.setItem(RELOADED_AT, String(Date.now()));
    } catch {
      throw error; // Without storage a reload could repeat for ever.
    }
    if (Date.now() - last <= 60_000) throw error;
    reload();
    return new Promise<T>(() => {});
  }
}

export const lazyWindow = <P extends object>(load: () => Promise<{ default: ComponentType<P> }>) =>
  lazy(() => loadOrReload(load));
