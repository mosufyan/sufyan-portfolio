/** Draws the website's own CV page (src/components/ResumeModal.tsx) so the app can save it as a PDF. */
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import ResumeModal from '../../src/components/ResumeModal';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const w = window as Any;
const WIDTH = 1024;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let mounted = false;

interface Config {
  preset: string; sections: Record<string, boolean>; order: string[];
  experienceDepth: string; skillsDepth: string; certsDepth: string; awardsDepth: string;
  theme: 'dark' | 'light'; density: string; accent: string; radars: boolean;
}

/** The content the page reads: the app's copy, with the owner's live edits already in it. */
function setContent(c: Any) {
  const pick = (items: Any[], ids: string[]) => ids.map((id) => items.find((x) => x.id === id)).filter(Boolean);
  const groups = (list: Any[], key: string, items: Any[], field: string, more: Any) => {
    const out = list.map(({ [key]: ids, ...g }: Any) => ({ ...g, [field]: pick(items, ids) }));
    const seen = new Set(out.flatMap((g: Any) => g[field].map((x: Any) => x.id)));
    const rest = items.filter((x) => !seen.has(x.id));
    return rest.length ? [...out, { ...more, [field]: rest }] : out;
  };
  const org = c.awardGroups.map((g: Any) => ({ ...g, awardIds: c.awards.filter((a: Any) => g.awardIds.includes(a.id) || a.organization === g.organization).map((a: Any) => a.id) }));
  w.cvContent = {
    disciplines: c.disciplines, workExperience: c.experience, certifications: c.certifications, awards: c.awards, recommendations: c.recommendations, stats: c.stats,
    certificationCategories: groups(c.certificationCategories, 'certIds', c.certifications, 'certs', { id: 'more', name: 'More', description: '' }),
    awardsByOrganization: groups(org, 'awardIds', c.awards, 'awards', { organization: 'More', tagline: '' }),
  };
}

/** Same page rules as the website's PDF: 8 x 9 mm margins, headings stay with what follows, cards are never cut. */
function plan(doc: HTMLElement) {
  const mm = 194 / WIDTH, top = 9, max = 297 - 9 - 7, room = max - top, gap = 2.5;
  const slices: { page: number; y: number; top: number; height: number }[] = [];
  let page = 0, y = top;
  for (const section of doc.querySelectorAll<HTMLElement>('[data-pdf-section]')) {
    const found = [...section.querySelectorAll<HTMLElement>('[data-pdf-block]')];
    const blocks = (found.length ? found : [section]).map((el) => ({ el, box: el.getBoundingClientRect(), keep: el.hasAttribute('data-pdf-keep-next') })).filter((b) => b.box.height > 1);
    blocks.forEach((b, i) => {
      const h = b.box.height * mm;
      let need = h;
      if (b.keep) {
        let chain = h;
        for (let n = i + 1; n < blocks.length; n++) {
          const next = blocks[n].box.height * mm;
          chain += gap + (blocks[n].keep ? next : Math.min(next, 52));
          if (!blocks[n].keep) break;
        }
        if (chain <= room) need = chain;
      }
      if (y + need > max && y > top + 1) { page++; y = top; }
      const parts: [number, number][] = [];
      if (h > room) {
        let start = 0, end = 0;
        for (const s of b.el.querySelectorAll<HTMLElement>('[data-pdf-subblock]')) {
          const r = s.getBoundingClientRect(), at = r.top - b.box.top, stop = Math.min(b.box.height, at + r.height);
          if ((stop - start) * mm > room && end > start) { parts.push([start, end]); start = at; }
          end = Math.max(end, stop);
        }
        if (end > start) parts.push([start, b.box.height]);
        else for (let p = 0; p < b.box.height; p += room / mm) parts.push([p, Math.min(b.box.height, p + room / mm)]);
      } else parts.push([0, b.box.height]);
      parts.forEach(([from, to], n) => {
        const size = (to - from) * mm;
        if (y + size > max && y > top + 1) { page++; y = top; }
        slices.push({ page, y, top: b.box.top + window.scrollY + from, height: to - from });
        y += size + (n === parts.length - 1 ? gap : 1.5);
      });
    });
  }
  return slices;
}

Object.assign(window, {
  async cvPage(config: Config, content: Any, rtl: boolean, words: Record<string, string>) {
    setContent(content);
    w.cvTheme = { theme: config.theme, isLight: config.theme === 'light', accent: config.accent === 'amber' ? 'amber' : 'cyan' };
    if (!mounted) {
      mounted = true;
      const host = document.createElement('div');
      document.body.append(host);
      flushSync(() => createRoot(host).render(createElement(ResumeModal, { isOpen: true, onClose() {} })));
      await wait(0);
    }
    flushSync(() => {
      const s = w.cv;
      s.setPreset(config.preset); s.setCvTheme(config.theme); s.setPrintDensity(config.density); s.setCvAccent(config.accent);
      s.setSectionOrder([...config.order]); s.setShowInfographics(config.radars);
      s.setConfig({ sections: config.sections, experienceDepth: config.experienceDepth, skillsDepth: config.skillsDepth, certsDepth: config.certsDepth, awardsDepth: config.awardsDepth });
    });
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    await Promise.race([document.fonts.ready, wait(4000)]);
    const source = w.cv.contentRef.current as HTMLElement;
    for (let n = 0; config.radars && n < 40 && !source.querySelector('img[alt^="QR code"]'); n++) await wait(50);

    document.getElementById('pdf-clone-host')?.remove();
    const light = config.theme === 'light', host = document.createElement('div');
    host.id = 'pdf-clone-host'; host.className = 'pdf-capture';
    host.setAttribute('data-cv-density', config.density);
    const paper = light ? '#ffffff' : '#06080d';
    host.style.cssText = `position:absolute;left:0;top:0;width:${WIDTH}px;background:${paper};color:${light ? '#0f172a' : '#e2e8f0'}`;
    document.documentElement.style.backgroundColor = document.body.style.backgroundColor = paper;
    const doc = source.cloneNode(true) as HTMLElement;
    doc.querySelectorAll('[data-pdf-ignore]').forEach((el) => el.remove());
    Object.assign(doc.style, { width: `${WIDTH}px`, maxHeight: 'none', overflow: 'visible', backgroundColor: paper });
    host.append(doc); document.body.append(host);

    const missing = new Set<string>();
    const walk = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode() as Text | null; t; t = walk.nextNode() as Text | null) {
      const key = t.data.replace(/\s+/g, ' ').trim();
      if (!/\p{L}/u.test(key) || t.parentElement?.closest('[translate="no"], .notranslate, style')) continue;
      if (key in words) t.data = t.data.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, a, b) => a + words[key] + b);
      else missing.add(key);
    }
    await Promise.all([...doc.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
    await Promise.race([document.fonts.ready, wait(4000)]);
    return {
      slices: plan(doc), missing: [...missing],
      words: w.cv.pageTelemetry.words, minutes: w.cv.pageTelemetry.scanMins,
      links: [...doc.querySelectorAll<HTMLAnchorElement>('a[href]')].map((a) => { const r = a.getBoundingClientRect(); return { url: a.href, x: r.left, top: r.top + window.scrollY, width: r.width, height: r.height }; }).filter((l) => l.width > 0),
    };
  },
});
