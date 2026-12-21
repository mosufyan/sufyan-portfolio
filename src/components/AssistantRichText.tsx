/**
 * Safe rich text for assistant chat bubbles + voice captions.
 * Supports headings, paragraphs, ul/ol, tables, quotes, **bold** / *italic* / `code`,
 * markdown + bare URLs/emails, fenced code, and ```mermaid diagrams.
 * Never injects raw HTML from the model.
 */
import { lazy, Suspense, type ReactNode } from 'react';
import { assistantTextDirection, prepareAssistantDisplayText } from '../utils/assistantDisplayText';
import { PERSONAL_INFO } from '../data/portfolioData';

const SecurityMermaidChart = lazy(() => import('./SecurityMermaidChart'));
const AssistantMetricChart = lazy(() => import('./AssistantMetricChart'));

type Props = {
  text: string;
  className?: string;
  /** Compact spacing for voice captions. */
  compact?: boolean;
};

type Block =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'quote'; paragraphs: string[] }
  | { type: 'code'; lang: string; code: string }
  | { type: 'mermaid'; code: string }
  | { type: 'chart'; code: string };

const CONTACT = {
  email: PERSONAL_INFO.email,
  linkedin: PERSONAL_INFO.linkedin,
};

function isSafeHref(href: string): boolean {
  return /^(https?:\/\/|mailto:)/i.test(href.trim());
}

function linkNode(href: string, label: string, key: string): ReactNode {
  const trimmed = href.trim();
  if (!isSafeHref(trimmed)) return label;
  return (
    <a
      key={key}
      href={trimmed}
      target={trimmed.startsWith('mailto:') ? undefined : '_blank'}
      rel={trimmed.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
      className="underline decoration-cyan-400/70 underline-offset-2 break-all hover:decoration-cyan-300"
    >
      {label}
    </a>
  );
}

/** Inline: code, bold, italic, [label](url), bare URLs, emails. */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re =
    /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[([^\]]+)\]\(([^)]+)\)|https?:\/\/(?:(?![<>)"\]])[\x21-\x7e])+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${i++}`;
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-black/25 px-1 py-0.5 font-mono text-[0.92em] text-cyan-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-inherit">
          {renderInline(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {renderInline(token.slice(1, -1), `${key}-i`)}
        </em>
      );
    } else if (match[2] != null && match[3] != null) {
      const href = match[3].trim();
      const label = match[2];
      const normalized = href.includes('@') && !href.includes('://') ? `mailto:${href}` : href;
      nodes.push(linkNode(normalized, label, key));
    } else if (/^https?:\/\//i.test(token)) {
      const clean = token.replace(/[),.;!?]+$/g, '');
      const trail = token.slice(clean.length);
      nodes.push(linkNode(clean, clean, key));
      if (trail) nodes.push(trail);
    } else if (token.includes('@')) {
      nodes.push(linkNode(`mailto:${token}`, token, key));
    } else {
      nodes.push(token);
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function isUl(line: string): boolean {
  return /^[-*•]\s+/.test(line.trim());
}

function isOl(line: string): boolean {
  return /^\d+[.)]\s+/.test(line.trim());
}

function ulText(line: string): string {
  return line.trim().replace(/^[-*•]\s+/, '');
}

function olText(line: string): string {
  return line.trim().replace(/^\d+[.)]\s+/, '');
}

const isRow = (line = '') => /^\|.*\|$/.test(line.trim());
const isTable = (lines: string[], i: number) =>
  isRow(lines[i]) && /^\|(\s*:?-+:?\s*\|)+$/.test((lines[i + 1] || '').trim());
const cells = (line: string) =>
  line.trim().slice(1, -1).split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
const isQuote = (line: string) => /^>/.test(line.trim());

/** Live replies may put a whole chart on one line or mid-sentence: give its fences their own lines. */
const VISUAL_FENCE = /[ \t]*```(chart|mermaid)\b([\s\S]*?)```/gi;

function parseBlocks(src: string): Block[] {
  const lines = src
    .replace(VISUAL_FENCE, (_match, lang: string, body: string) => `\n\`\`\`${lang}\n${body.trim()}\n\`\`\`\n`)
    .split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const startedAt = i;
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    const fence = trimmed.match(/^```(\w+)?\s*$/);
    if (fence) {
      const lang = (fence[1] || '').toLowerCase();
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // closing fence
      const code = body.join('\n').trim();
      if (lang === 'mermaid') blocks.push({ type: 'mermaid', code });
      else if (lang === 'chart') blocks.push({ type: 'chart', code });
      else blocks.push({ type: 'code', lang, code });
      continue;
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      blocks.push({
        type: 'heading',
        level: heading[1].length as 1 | 2 | 3,
        text: heading[2].trim(),
      });
      i += 1;
      continue;
    }

    if (isTable(lines, i)) {
      const head = cells(raw);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && isRow(lines[i]); i += 1) rows.push(cells(lines[i]));
      blocks.push({ type: 'table', head, rows });
      continue;
    }

    if (isQuote(raw)) {
      const quoted: string[] = [];
      for (; i < lines.length && isQuote(lines[i]); i += 1) quoted.push(lines[i].trim().replace(/^>\s?/, ''));
      blocks.push({
        type: 'quote',
        paragraphs: quoted.join('\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
      });
      continue;
    }

    if (isUl(raw)) {
      const items: string[] = [];
      while (i < lines.length && isUl(lines[i])) {
        items.push(ulText(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    if (isOl(raw)) {
      const items: string[] = [];
      while (i < lines.length && isOl(lines[i])) {
        items.push(olText(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const para: string[] = [];
    while (
      i < lines.length &&
      // Always take the first line: one that no block above accepted would otherwise loop forever.
      (!para.length ||
        (lines[i].trim() &&
          !isUl(lines[i]) &&
          !isOl(lines[i]) &&
          !isQuote(lines[i]) &&
          !isTable(lines, i) &&
          !/^\s*```/.test(lines[i]) &&
          !/^#{1,3}\s+/.test(lines[i].trim())))
    ) {
      para.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: para.join(' ') });

    // A line no block consumed would otherwise spin forever and freeze the page.
    if (i === startedAt) {
      blocks.push({ type: 'paragraph', text: trimmed });
      i += 1;
    }
  }

  return blocks;
}

export default function AssistantRichText({ text, className, compact }: Props) {
  const normalized = prepareAssistantDisplayText(text, CONTACT).trim();
  if (!normalized) return null;

  const blocks = parseBlocks(normalized);
  const spaceY = compact ? 'space-y-1' : 'space-y-1.5';

  return (
    <div
      dir={assistantTextDirection(normalized)}
      className={`min-w-0 max-w-full ${spaceY} ${className || ''}`.trim()}
    >
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const Tag = block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5';
          return (
            <Tag
              key={`h-${idx}`}
              className={`font-semibold leading-snug text-inherit ${
                block.level === 1 ? 'text-sm' : 'text-xs'
              }`}
            >
              {renderInline(block.text, `h-${idx}`)}
            </Tag>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul
              key={`ul-${idx}`}
              className="my-0.5 list-disc space-y-1 ps-4 marker:text-cyan-400/80"
            >
              {block.items.map((item, j) => (
                <li key={`uli-${idx}-${j}`} className="leading-relaxed">
                  {renderInline(item, `uli-${idx}-${j}`)}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol
              key={`ol-${idx}`}
              className="my-0.5 list-decimal space-y-1 ps-4 marker:text-cyan-400/80"
            >
              {block.items.map((item, j) => (
                <li key={`oli-${idx}-${j}`} className="leading-relaxed">
                  {renderInline(item, `oli-${idx}-${j}`)}
                </li>
              ))}
            </ol>
          );
        }
        if (block.type === 'table') {
          return (
            <div key={`t-${idx}`} className="my-1 w-full max-w-full overflow-x-auto">
              <table className="w-full border-collapse text-start">
                <thead>
                  <tr>
                    {block.head.map((cell, j) => (
                      <th key={j} className="border-b border-slate-500/50 px-2 py-1 text-start font-semibold">
                        {renderInline(cell, `t-${idx}-h-${j}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((cellsInRow, r) => (
                    <tr key={r}>
                      {cellsInRow.map((cell, j) => (
                        <td key={j} className="border-b border-slate-500/25 px-2 py-1 align-top">
                          {renderInline(cell, `t-${idx}-${r}-${j}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === 'quote') {
          return (
            <blockquote key={`q-${idx}`} className="my-1 space-y-2 border-s-2 border-cyan-500/60 ps-3">
              {block.paragraphs.map((paragraph, j) => (
                <p key={j} className="my-0 whitespace-pre-line leading-relaxed">
                  {renderInline(paragraph, `q-${idx}-${j}`)}
                </p>
              ))}
            </blockquote>
          );
        }
        if (block.type === 'code') {
          return (
            <pre
              key={`code-${idx}`}
              className="my-1 max-h-48 w-full min-w-0 max-w-full overflow-x-auto overflow-y-auto rounded-lg border border-white/10 bg-black/35 p-2 font-mono text-[10px] leading-relaxed text-slate-200"
            >
              <code className="break-all whitespace-pre-wrap sm:break-normal sm:whitespace-pre">
                {block.code}
              </code>
            </pre>
          );
        }
        if (block.type === 'mermaid') {
          return (
            <div
              key={`mmd-${idx}`}
              className="my-1 w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain assistant-chart rounded-lg border p-1.5 sm:p-2"
            >
              <Suspense
                fallback={
                  <p className="text-[10px] font-mono text-slate-400">Loading diagram…</p>
                }
              >
                <SecurityMermaidChart
                  chart={block.code}
                  className="w-full min-w-0 max-w-full"
                  minWidth={/^\s*sequenceDiagram/.test(block.code) ? 560 : undefined}
                />
              </Suspense>
            </div>
          );
        }
        if (block.type === 'chart') {
          return (
            <div key={`chart-${idx}`} className="w-full min-w-0 max-w-full">
              <Suspense
                fallback={<p className="text-[10px] font-mono text-slate-400">Loading chart…</p>}
              >
                <AssistantMetricChart raw={block.code} />
              </Suspense>
            </div>
          );
        }
        return (
          <p key={`p-${idx}`} className="my-0 leading-relaxed">
            {renderInline(block.text, `p-${idx}`)}
          </p>
        );
      })}
    </div>
  );
}
