import { useLayoutEffect } from 'react';
import { useI18n } from '../../i18n/I18nProvider';

/**
 * Words drawn on a canvas are out of reach of the page translator, so games ask for them here.
 * The current translation is kept at module level: draw functions are plain functions, not hooks.
 */
let translateNow: (english: string) => string = (english) => english;

/** The visitor's-language version of a catalog string, for `fillText`. */
export const canvasText = (english: string): string => translateNow(english);

/** Keeps `canvasText` in the visitor's language while a game is on screen. */
export function useCanvasText(): void {
  const { translateSource } = useI18n();
  useLayoutEffect(() => {
    translateNow = translateSource;
  }, [translateSource]);
}
