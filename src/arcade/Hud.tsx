import { useRef } from 'react';

export interface HudItem {
  id: string;
  label: string;
  initial?: string;
  /** The number the player watches most. */
  main?: boolean;
  /** Dropped when the screen is too narrow to fit everything. */
  extra?: boolean;
}

export interface Hud {
  refs: React.MutableRefObject<Record<string, HTMLElement | null>>;
  /** Change a value without re-rendering the game; safe to call every frame. */
  set: (id: string, text: string) => void;
}

export function useHud(): Hud {
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const shown = useRef<Record<string, string>>({});
  const hud = useRef<Hud | null>(null);
  hud.current ??= {
    refs,
    set: (id, text) => {
      if (shown.current[id] === text || !refs.current[id]) return;
      shown.current[id] = text;
      refs.current[id]!.textContent = text;
    },
  };
  return hud.current;
}

/** Score line above the action games. Real text, so it is translated, crisp and readable aloud. */
export function HudBar({ hud, items, className = '' }: { hud: Hud; items: HudItem[]; className?: string }) {
  return (
    <dl className={`flex min-w-0 items-stretch justify-center gap-1.5 sm:gap-2 ${className}`}>
      {items.map((item) => (
        <div
          key={item.id}
          className={`arcade-slab min-w-0 flex-col items-center justify-center px-2.5 py-1 sm:min-w-24 sm:px-4 ${item.extra ? 'hidden sm:flex' : 'flex'}`}
        >
          <dt className="max-w-full truncate text-[11px] font-semibold text-[var(--arcade-muted)] sm:text-xs">{item.label}</dt>
          <dd
            ref={(el) => {
              hud.refs.current[item.id] = el;
            }}
            translate="no"
            className={`font-bold tabular-nums leading-tight ${item.main ? 'text-xl text-[var(--arcade-accent)] sm:text-2xl' : 'text-base text-[var(--arcade-ink)] sm:text-lg'}`}
          >
            {item.initial ?? '0'}
          </dd>
        </div>
      ))}
    </dl>
  );
}
