import { useLayoutEffect, useRef, useState } from 'react';

export type ModalVerticalAlign = 'start' | 'center' | 'end';

interface InteractionSnapshot {
  clientY: number;
  viewportHeight: number;
  timestamp: number;
  kind: 'pointer' | 'keyboard';
}

let lastInteraction: InteractionSnapshot | null = null;
let listenersInstalled = false;

function viewportHeight(): number {
  const visual = window.visualViewport?.height;
  return Math.max(visual || 0, window.innerHeight, 1);
}

function ensureInteractionListeners() {
  if (listenersInstalled || typeof window === 'undefined') return;
  listenersInstalled = true;

  const recordPointer = (e: PointerEvent) => {
    lastInteraction = {
      clientY: e.clientY,
      viewportHeight: viewportHeight(),
      timestamp: Date.now(),
      kind: 'pointer',
    };
  };

  const recordKeydown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.key === '/' || e.key === 'Enter' || e.key === ' ') {
      const isShortcut = e.metaKey || e.ctrlKey || e.key === '/';
      const vh = viewportHeight();
      let y = vh * 0.5;

      if (!isShortcut && document.activeElement instanceof HTMLElement) {
        const rect = document.activeElement.getBoundingClientRect();
        if (rect.height > 0 && rect.top >= 0 && rect.top <= vh) {
          y = rect.top + rect.height / 2;
        }
      }

      lastInteraction = {
        clientY: y,
        viewportHeight: vh,
        timestamp: Date.now(),
        kind: isShortcut ? 'keyboard' : 'pointer',
      };
    }
  };

  window.addEventListener('pointerdown', recordPointer, { capture: true, passive: true });
  window.addEventListener('keydown', recordKeydown, { capture: true, passive: true });
}

if (typeof window !== 'undefined') {
  ensureInteractionListeners();
}

function resolveModalVerticalAlign(): ModalVerticalAlign {
  if (typeof window === 'undefined') return 'center';
  ensureInteractionListeners();

  const vh = viewportHeight();
  // Narrow phones: prefer center so nearly full-height panels don't leave a
  // large empty band above a bottom-docked sheet.
  const preferCenterOnPhone = window.matchMedia('(max-width: 1023px)').matches;

  if (lastInteraction && Date.now() - lastInteraction.timestamp < 1200) {
    if (lastInteraction.kind === 'keyboard') {
      return 'center';
    }
    const ratio = lastInteraction.clientY / Math.max(lastInteraction.viewportHeight, 1);
    if (preferCenterOnPhone) {
      if (ratio >= 0.72) return 'end';
      if (ratio <= 0.22) return 'start';
      return 'center';
    }
    if (ratio >= 0.56) return 'end';
    if (ratio >= 0.38) return 'center';
    return 'start';
  }

  if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
    const rect = document.activeElement.getBoundingClientRect();
    if (rect.height > 0) {
      const ratio = (rect.top + rect.height / 2) / vh;
      if (preferCenterOnPhone) {
        if (ratio >= 0.72) return 'end';
        if (ratio <= 0.22) return 'start';
        return 'center';
      }
      if (ratio >= 0.56) return 'end';
      if (ratio >= 0.38) return 'center';
      return 'start';
    }
  }

  return preferCenterOnPhone ? 'center' : 'start';
}

const ALIGN_CLASS_MAP: Record<ModalVerticalAlign, string> = {
  start: 'items-start lg:items-center',
  center: 'items-center',
  end: 'items-end lg:items-center',
};

/**
 * Resolves vertical alignment before paint when a modal opens and preserves it until
 * exit completes so modals never jump while closing or get clipped off-screen:
 * - Phone & Tablet (< lg): prefers center for mid-screen triggers so nearly
 *   full-height panels don't leave a large empty band; still docks to the
 *   edges for clearly top/bottom triggers (#contact / Footer).
 * - Desktop & Big TV (lg+): always centers smoothly (`lg:items-center`).
 */
export function useModalPlacement(isOpen: boolean): string {
  const [align, setAlign] = useState<ModalVerticalAlign>(() =>
    isOpen ? resolveModalVerticalAlign() : 'center'
  );
  const prevOpenRef = useRef(isOpen);

  useLayoutEffect(() => {
    if (isOpen && !prevOpenRef.current) {
      setAlign(resolveModalVerticalAlign());
    }
    prevOpenRef.current = isOpen;
  }, [isOpen]);

  return ALIGN_CLASS_MAP[align];
}
