import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Steps from 0 up to `maxLevel` until `contentRef`'s children fit its width, so the caller can use a
 * tighter layout at each level. Starts again from 0 whenever `key` (language, signed-in state…) or the
 * window width changes; in between it only ever tightens, so it cannot flicker between two layouts.
 */
export function useFitLevel<C extends HTMLElement, S extends HTMLElement>(key: string, maxLevel: number) {
  const contentRef = useRef<C>(null);
  const siblingRef = useRef<S>(null);
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 0 : window.innerWidth));
  const [fit, setFit] = useState({ key: '', level: 0 });
  const fullKey = `${key}|${width}`;
  const level = fit.key === fullKey ? fit.level : 0;

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content || level >= maxLevel) return;
    const measure = () => {
      if (content.scrollWidth > content.clientWidth) setFit({ key: fullKey, level: level + 1 });
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    // Late changes: web fonts, translated labels, a badge appearing.
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    if (siblingRef.current) observer.observe(siblingRef.current);
    return () => observer.disconnect();
  }, [fullKey, level, maxLevel]);

  return { contentRef, siblingRef, level };
}
