import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useTheme } from '../theme/ThemeProvider';
import { useFestiveSettings } from '../hooks/useFestiveSettings';
import type { createFestiveScene } from '../festive/festiveScenes';
import {
  FESTIVALS,
  activeFestival,
  isFestivalId,
  withYear,
  isOwnWording,
  type FestivalId,
  type FestivalSettings,
} from '../utils/festiveCalendar';

const EFFECTS_KEY = 'festive-effects';
const DISMISS_KEY = 'festive-dismissed';

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

/** `?festive=<id>` previews a theme (owner Preview button); `?festive=off` hides it. */
function previewFromUrl(): FestivalId | 'off' | null {
  if (typeof window === 'undefined') return null;
  const value = new URLSearchParams(window.location.search).get('festive');
  if (value === 'off') return 'off';
  return isFestivalId(value) ? value : null;
}

export interface ActiveFestive {
  id: FestivalId | null;
  festival: FestivalSettings | null;
  now: Date;
  effectsOn: boolean;
  setEffectsOn: (on: boolean) => void;
  bannerVisible: boolean;
  dismissBanner: () => void;
}

export function useActiveFestival(enabled: boolean): ActiveFestive {
  const { settings } = useFestiveSettings();
  const [now, setNow] = useState(() => new Date());
  const [preview] = useState(previewFromUrl);
  const [effectsOn, setEffects] = useState(() => readStorage(EFFECTS_KEY) !== 'off');
  // A preview ignores earlier dismissals and doesn't store new ones, so the owner can always check the banner.
  const [dismissed, setDismissed] = useState(() => (preview ? null : readStorage(DISMISS_KEY)));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30 * 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const id = !enabled || preview === 'off' ? null : preview ?? activeFestival(settings, now);
  const festival = id ? settings.festivals[id] : null;
  const dismissToken = id ? `${id}:${now.getFullYear()}` : '';

  const setEffectsOn = useCallback((on: boolean) => {
    setEffects(on);
    writeStorage(EFFECTS_KEY, on ? null : 'off');
  }, []);
  const dismissBanner = useCallback(() => {
    setDismissed(dismissToken);
    if (!preview) writeStorage(DISMISS_KEY, dismissToken);
  }, [dismissToken, preview]);

  return {
    id,
    festival,
    now,
    effectsOn: Boolean(id) && effectsOn,
    setEffectsOn,
    bannerVisible: Boolean(id && festival && (festival.banner || preview)) && dismissed !== dismissToken,
    dismissBanner,
  };
}

/** Navbar switch for the festive scene, so it stays reachable after the greeting is dismissed. */
export function FestiveNavToggle({ active }: { active: ActiveFestive }) {
  if (!active.id) return null;
  const label = active.effectsOn ? 'Turn off festive effects' : 'Turn on festive effects';
  return (
    <button
      type="button"
      onClick={() => active.setEffectsOn(!active.effectsOn)}
      aria-pressed={active.effectsOn}
      aria-label={label}
      title={label}
      data-festive-toggle={active.id}
      className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
        active.effectsOn
          ? 'border-cyan-500/40 bg-cyan-950/30 hover:bg-cyan-900/50'
          : 'border-slate-700/90 bg-slate-900/70 hover:border-cyan-500/40'
      }`}
    >
      <span aria-hidden="true" className={`text-base leading-none transition ${active.effectsOn ? '' : 'opacity-45 grayscale'}`}>
        {FESTIVALS[active.id].emoji}
      </span>
      {!active.effectsOn && (
        <span aria-hidden="true" className="pointer-events-none absolute h-[2px] w-5 rotate-45 rounded-full bg-slate-400" />
      )}
    </button>
  );
}

/** Text direction of the page, following language changes. */
function useRtl(): boolean {
  const [rtl, setRtl] = useState(() => document.documentElement.dir === 'rtl');
  useEffect(() => {
    const update = () => setRtl(document.documentElement.dir === 'rtl');
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] });
    return () => observer.disconnect();
  }, []);
  return rtl;
}

/** Full-page animated scene behind the content (the page shell must be `isolate`). */
export function FestiveBackdrop({ id }: { id: FestivalId }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settleRef = useRef<HTMLDivElement>(null);
  const [wash, setWash] = useState('');
  const [settle, setSettle] = useState('');
  const rtl = useRtl();
  const { isLight } = useTheme();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let frame = 0;
    let last = 0;
    let start = 0;
    let scene: ReturnType<typeof createFestiveScene> | null = null;
    let create: typeof createFestiveScene | null = null;
    let disposed = false;
    let width = 0;
    let height = 0;

    const build = () => {
      if (!create) return;
      width = window.innerWidth;
      height = window.innerHeight;
      const phone = width < 640;
      const dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const header = document.querySelector('.navbar-chrome');
      const top = header ? Math.round(header.getBoundingClientRect().bottom) : phone ? 72 : 64;
      scene = create(id, ctx, { width, height, phone, light: isLight, top, rtl });
      setWash(scene.wash);
      setSettle(scene.settle);
    };

    const paint = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      scene?.draw(t);
    };

    const loop = (time: number) => {
      frame = requestAnimationFrame(loop);
      if (!start) start = time;
      // Scenes advance one step per frame; hold ~60 fps so high-refresh screens don't run fast.
      if (time - last < 15) return;
      last = time;
      paint(time - start);
    };

    const stillFrame = () => {
      // Settle particles across the screen, then show a single calm frame.
      for (let i = 0; i < 180; i++) paint(i * 16);
    };

    const run = () => {
      cancelAnimationFrame(frame);
      if (reduceMotion) stillFrame();
      else if (!document.hidden) frame = requestAnimationFrame(loop);
    };

    // Scenes load only on festival days, keeping them out of the main bundle.
    void import('../festive/festiveScenes').then((mod) => {
      if (disposed) return;
      create = mod.createFestiveScene;
      build();
      run();
    });

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (!scene || (window.innerWidth === width && Math.abs(window.innerHeight - height) < 120)) return;
        build();
        run();
      }, 200);
    };
    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(frame);
      else if (scene) run();
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [id, isLight, reduceMotion, rtl]);

  useEffect(() => {
    const el = settleRef.current;
    if (!el || !settle) return;
    const onScroll = () => {
      el.style.opacity = String(Math.min(1, window.scrollY / (window.innerHeight * 0.5)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [settle]);

  return (
    <div aria-hidden="true" className="festive-backdrop pointer-events-none fixed inset-0 -z-10 print:hidden" data-festival={id}>
      <div className="absolute inset-0" style={{ background: wash }} />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {settle && <div ref={settleRef} className="absolute inset-0" style={{ background: settle, opacity: 0 }} />}
    </div>
  );
}

/** Greeting pill under the header: translated default text, or the owner's own words. */
export function FestiveBanner({ active }: { active: ActiveFestive }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 240);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!active.id || !active.festival || !active.bannerVisible) return null;
  const info = FESTIVALS[active.id];
  const custom = Boolean(active.festival.title);
  const title = withYear(active.festival.title || info.title, active.now);
  const subtitle = withYear(custom ? active.festival.subtitle : active.festival.subtitle || info.subtitle, active.now);
  // Saved text that matches the default wording still has translations; only the owner's own words stay as typed.
  const ownTitle = isOwnWording(active.festival.title, info.title);
  const ownSubtitle = isOwnWording(active.festival.subtitle, info.subtitle);

  return (
    <div
      className={`festive-banner pointer-events-none absolute inset-x-0 top-full z-30 flex justify-center px-3 pt-2 transition-all duration-500 print:hidden ${
        scrolled ? '-translate-y-2 opacity-0' : 'opacity-100'
      }`}
    >
      <div
        role="status"
        data-festival={active.id}
        style={{
          background: `linear-gradient(110deg, ${info.colors[0]}, ${info.colors[1]} 55%, ${info.colors[2]})`,
          boxShadow: `0 10px 30px -12px ${info.glow}, 0 0 0 1px rgba(255,255,255,.14) inset`,
        }}
        className={`festive-banner-pill brand-on-color flex min-w-0 max-w-full items-center gap-2 sm:gap-3 rounded-full py-1.5 pl-3 pr-1.5 text-white backdrop-blur-md ${
          scrolled ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        <span aria-hidden="true" className="text-base sm:text-lg leading-none">{info.emoji}</span>
        <p className="min-w-0 truncate text-[13px] sm:text-sm leading-tight">
          <span className="festive-shine font-semibold" translate={ownTitle ? 'no' : undefined}>{title}</span>
          {subtitle && (
            <span className="hidden md:inline" style={{ color: 'rgba(255,255,255,.82)' }} translate={ownSubtitle ? 'no' : undefined}>
              {' · '}
              {subtitle}
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={() => active.setEffectsOn(!active.effectsOn)}
          aria-pressed={active.effectsOn}
          aria-label={active.effectsOn ? 'Turn off festive effects' : 'Turn on festive effects'}
          title={active.effectsOn ? 'Turn off festive effects' : 'Turn on festive effects'}
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
            active.effectsOn ? 'bg-white/20 hover:bg-white/30' : 'bg-black/25 opacity-60 hover:bg-black/35'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={active.dismissBanner}
          aria-label="Dismiss greeting"
          title="Dismiss greeting"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-black/20 hover:bg-black/35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
