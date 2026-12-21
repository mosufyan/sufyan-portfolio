/** Draws the website's own social share card (src/utils/socialShareCardCanvas.ts) for the app to save. */
import { renderSocialShareCardPng, type ShareCardAccent, type ShareCardTheme } from '../../src/utils/socialShareCardCanvas';
import { SHARE_CARD_TRACKS } from '../../src/utils/ogShare';

Object.assign(window, {
  async shareCard(id: string, theme: ShareCardTheme, accent: ShareCardAccent, rtl: boolean, words: Record<string, string>) {
    const track = SHARE_CARD_TRACKS.find((t) => t.id === id);
    if (!track) return null;
    const missing = new Set<string>();
    const png = await renderSocialShareCardPng({
      track, theme, accent, dir: rtl ? 'rtl' : 'ltr',
      translate: (english) => { if (!(english in words)) missing.add(english); return words[english] ?? english; },
    });
    return { png, missing: [...missing] };
  },
});
