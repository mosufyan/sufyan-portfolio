import { Suspense, useState, type ReactNode } from 'react';

export function WindowLoading() {
  return (
    <div aria-hidden="true" data-window-loading className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none">
      <span className="h-9 w-9 rounded-full border-2 border-slate-500/40 border-t-cyan-400 motion-safe:animate-spin" />
    </div>
  );
}

/** Renders a lazy window from its first opening on, so its code loads only when needed and closing still animates. */
export default function OpenedOnce({ open, children }: { open: boolean; children: ReactNode }) {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return opened || open ? <Suspense fallback={open ? <WindowLoading /> : null}>{children}</Suspense> : null;
}
