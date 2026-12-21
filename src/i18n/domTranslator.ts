import { translateDateText } from './dates';
import { fillNumberTemplate, normalizeSource, toNumberTemplate } from './normalize';
import { markRtlText, type SiteLocaleId } from './locales';

/**
 * Page-level translator for visitor UI and content (the Weglot pattern): React renders English,
 * this swaps every visible text node and text attribute for its translation from the active
 * dictionary, and keeps doing so as React updates the page.
 *
 * - Sources come from src/i18n/catalog.en.json; dictionaries map English → translation.
 * - Numbers are templated ("3 roles" → "{0} roles") so counts still match.
 * - Opt out with translate="no" (owner console, what visitors type, diagrams, code).
 * - Reversible: the English source of every touched node is kept, so switching language (or
 *   back to English) re-renders from the original text, never from a translation.
 */

const TEXT_ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'aria-description'] as const;
const SKIP_SELECTOR =
  '[translate="no"], .notranslate, script, style, noscript, code, pre, kbd, samp, [contenteditable="true"]';

/** English → translation lookup, with fallbacks so near-identical strings need one entry. */
export class Dictionary {
  private readonly exact: ReadonlyMap<string, string>;
  private readonly folded = new Map<string, string>();
  private readonly patterns: { re: RegExp; slots: number[]; out: string; weight: number }[] = [];
  private readonly cache = new Map<string, string | null>();

  constructor(
    readonly locale: SiteLocaleId,
    entries: Iterable<readonly [string, string]>,
  ) {
    this.exact = new Map(entries);
    // English variants keep their case; the other scripts have none, so "SKILLS" = "Skills".
    if (!locale.startsWith('en')) {
      for (const [source, out] of this.exact) {
        const key = source.toLowerCase();
        if (!this.folded.has(key)) this.folded.set(key, out);
      }
    }
    // "Add {0} to skill filters" also has to match words, not only numbers.
    for (const [source, out] of this.exact) {
      const literal = source.replace(/\{\d+\}/g, '');
      const weight = (literal.match(/\p{L}/gu) ?? []).length;
      if (literal === source || weight < 5) continue;
      const slots: number[] = [];
      const re = source
        .split(/(\{\d+\})/)
        .map((part, i, all) => {
          const slot = /^\{(\d+)\}$/.exec(part);
          if (!slot) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          slots.push(Number(slot[1]));
          // "{0} role{1}": a slot glued to a word is a plural ending, which may be empty.
          return /\p{L}$/u.test(all[i - 1] ?? '') ? '(.{0,160}?)' : '(.{1,160}?)';
        })
        .join('');
      this.patterns.push({ re: new RegExp(`^${re}$`, locale.startsWith('en') ? 'u' : 'iu'), slots, out, weight });
    }
    this.patterns.sort((a, b) => b.weight - a.weight); // most specific first
  }

  /** `source` must already be normalised. Null = no translation, show the English. */
  lookup(source: string): string | null {
    const hit = this.cache.get(source);
    if (hit !== undefined) return hit;
    const out = this.resolve(source);
    if (this.cache.size > 5000) this.cache.clear();
    this.cache.set(source, out);
    return out;
  }

  private direct(source: string): string | null {
    const out = this.exact.get(source) ?? this.folded.get(source.toLowerCase());
    if (out !== undefined) return out;
    if (!/\d/.test(source)) return null;
    const { template, values } = toNumberTemplate(source);
    const t = this.exact.get(template) ?? this.folded.get(template.toLowerCase());
    return t === undefined ? null : fillNumberTemplate(t, values);
  }

  private resolve(source: string): string | null {
    const direct = this.direct(source) ?? translateDateText(this.locale, source);
    if (direct !== null) return direct;

    for (const { re, slots, out } of this.patterns) {
      const hit = re.exec(source);
      if (!hit) continue;
      const values: string[] = [];
      slots.forEach((slot, i) => (values[slot] = this.lookup(hit[i + 1]) ?? hit[i + 1]));
      return fillNumberTemplate(out, values);
    }

    // "Cloud Security · San Jose, CA": translate the parts that are known.
    const parts = source.split(/( [·•|] )/);
    if (parts.length > 1) {
      let changed = false;
      const out = parts.map((part, i) => {
        const t = i % 2 === 0 && part ? this.lookup(part) : null;
        if (t !== null) changed = true;
        return t ?? part;
      });
      return changed ? out.join('') : null;
    }

    // "· Peers", "Quotes (", ". Check your inbox.": translate the words, keep the decoration.
    // Try the longest core first, since an entry may own its final "." or ")".
    const m = /^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u.exec(source);
    if (m && m[2] && (m[1] || m[3]) && m[1].length + m[3].length <= 12) {
      const [, lead, core, trail] = m;
      for (let i = 0; i <= lead.length; i++) {
        for (let j = trail.length; j >= 0; j--) {
          const text = lead.slice(i) + core + trail.slice(0, j);
          if (text === source || text !== text.trim()) continue;
          const out = this.direct(text) ?? translateDateText(this.locale, text);
          if (out !== null) return lead.slice(0, i) + out + trail.slice(j);
        }
      }
    }
    return null;
  }
}

export function translateText(dict: Dictionary, raw: string): string | null {
  const source = normalizeSource(raw);
  if (!source) return null;
  const out = dict.lookup(source);
  if (out === null) return null;
  const lead = /^\s*/.exec(raw)![0];
  const trail = /\s*$/.exec(raw)![0];
  return `${lead}${markRtlText(dict.locale, out)}${trail}`;
}

export class DomTranslator {
  private dict: Dictionary | null = null;
  private readonly textSource = new WeakMap<Text, string>();
  private readonly textWritten = new WeakMap<Text, string>();
  private readonly attrSource = new WeakMap<Element, Map<string, string>>();
  private readonly attrWritten = new WeakMap<Element, Map<string, string>>();
  private observer: MutationObserver | null = null;

  constructor(private readonly root: HTMLElement) {}

  /** Apply a dictionary (null = English). Re-translates everything from the English sources. */
  setDictionary(dict: Dictionary | null): void {
    if (dict === null && this.dict === null) return;
    this.dict = dict;
    this.walk(this.root);
    if (dict) this.observe();
    else this.disconnect();
  }

  disconnect(): void {
    this.observer?.disconnect();
    this.observer = null;
  }

  private observe(): void {
    if (this.observer) return;
    this.observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'characterData') this.text(r.target as Text);
        else if (r.type === 'attributes' && r.attributeName) {
          const el = r.target as Element;
          if (!this.skipped(el)) this.attr(el, r.attributeName);
        } else r.addedNodes.forEach((n) => this.walk(n));
      }
    });
    this.observer.observe(this.root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TEXT_ATTRS],
    });
  }

  private skipped(el: Element | null): boolean {
    return !el || el.closest(SKIP_SELECTOR) !== null;
  }

  private walk(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      this.text(node as Text);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (this.skipped(el)) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n) =>
        n.nodeType === Node.ELEMENT_NODE && (n as Element).matches(SKIP_SELECTOR)
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    });
    this.attrs(el);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === Node.TEXT_NODE) this.text(n as Text, true);
      else this.attrs(n as Element);
    }
  }

  private text(node: Text, parentChecked = false): void {
    const current = node.data;
    if (!current.trim()) return;
    // A textarea's text is what the visitor typed (its placeholder is still translated).
    if (node.parentElement?.tagName === 'TEXTAREA') return;
    if (!parentChecked && this.skipped(node.parentElement)) return;
    // Our own write → the English source is already recorded; otherwise React wrote new English.
    const source = this.textWritten.get(node) === current ? this.textSource.get(node)! : current;
    const out = this.dict ? translateText(this.dict, source) : null;
    if (out !== null) {
      this.textSource.set(node, source);
      this.textWritten.set(node, out);
    } else {
      this.textSource.delete(node);
      this.textWritten.delete(node);
    }
    const next = out ?? source;
    if (next !== current) node.data = next;
  }

  private attrs(el: Element): void {
    for (const name of TEXT_ATTRS) if (el.hasAttribute(name)) this.attr(el, name);
  }

  private attr(el: Element, name: string): void {
    const current = el.getAttribute(name);
    if (current === null || !current.trim()) return;
    let sources = this.attrSource.get(el);
    let written = this.attrWritten.get(el);
    const source = written?.get(name) === current ? sources!.get(name)! : current;
    const out = this.dict ? translateText(this.dict, source) : null;
    if (out !== null) {
      if (!sources) this.attrSource.set(el, (sources = new Map()));
      if (!written) this.attrWritten.set(el, (written = new Map()));
      sources.set(name, source);
      written.set(name, out);
    } else {
      sources?.delete(name);
      written?.delete(name);
    }
    const next = out ?? source;
    if (next !== current) el.setAttribute(name, next);
  }
}
