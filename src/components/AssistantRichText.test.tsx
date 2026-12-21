import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AssistantRichText from './AssistantRichText';
import { statsCharts } from '../utils/ownerAssistantVisuals';
import { extractDisplayMarkdownFromToolPayload, voiceCaptionWithVisuals } from '../utils/assistantVisualMarkdown';

describe('AssistantRichText', () => {
  it('renders bold labels and bullet lists instead of raw markdown', () => {
    const html = renderToStaticMarkup(
      <AssistantRichText
        text={[
          'I can help with Owner Console areas:',
          '',
          '- **Site settings** — toggles and quotas',
          '- **Access rules** — allow/block lists',
          '',
          'Tell me what to check.',
        ].join('\n')}
      />
    );

    expect(html).toContain('<strong');
    expect(html).toContain('Site settings');
    expect(html).toContain('<ul');
    expect(html).toContain('<li');
    expect(html).not.toContain('**Site settings**');
  });

  it('autolinks emails and https URLs', () => {
    const html = renderToStaticMarkup(
      <AssistantRichText text="Email sufyan.net@gmail.com or https://www.linkedin.com/in/mohammed-sufyan" />
    );
    expect(html).toContain('mailto:sufyan.net@gmail.com');
    expect(html).toContain('https://www.linkedin.com/in/mohammed-sufyan');
    expect(html).toContain('<a ');
  });

  it('renders markdown links and numbered lists', () => {
    const html = renderToStaticMarkup(
      <AssistantRichText
        text={[
          '## Contact',
          '1. [Email](mailto:sufyan.net@gmail.com)',
          '2. [LinkedIn](https://www.linkedin.com/in/mohammed-sufyan)',
        ].join('\n')}
      />
    );
    expect(html).toMatch(/<h[45]/);
    expect(html).toContain('<ol');
    expect(html).toContain('mailto:sufyan.net@gmail.com');
  });

  it('renders fenced code without executing HTML', () => {
    const html = renderToStaticMarkup(
      <AssistantRichText text={'```\n<script>alert(1)</script>\n```'} />
    );
    expect(html).toContain('<pre');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>alert');
  });

  it('restores spoken email before linking', () => {
    const html = renderToStaticMarkup(
      <AssistantRichText text="Reach him at sufyan dot net at gmail dot com" />
    );
    expect(html).toContain('mailto:sufyan.net@gmail.com');
    expect(html).not.toMatch(/dot net at gmail/i);
  });

  it('renders markdown links nested inside bold', () => {
    const html = renderToStaticMarkup(
      <AssistantRichText text="Email **[sufyan.net@gmail.com](mailto:sufyan.net@gmail.com)** today" />
    );
    expect(html).toContain('<strong');
    expect(html).toContain('mailto:sufyan.net@gmail.com');
    expect(html).toContain('<a ');
    expect(html).not.toContain('](mailto:');
  });

  it('keeps mermaid and chart wrappers fluid (no fixed min width)', () => {
    const mermaidHtml = renderToStaticMarkup(
      <AssistantRichText
        text={['```mermaid', 'flowchart LR', '  A --> B', '```'].join('\n')}
      />
    );
    expect(mermaidHtml).toContain('w-full');
    expect(mermaidHtml).toContain('min-w-0');
    expect(mermaidHtml).toContain('max-w-full');
    expect(mermaidHtml).not.toContain('min-w-[16rem]');

    const chartHtml = renderToStaticMarkup(
      <AssistantRichText
        text={[
          '```chart',
          JSON.stringify({
            type: 'bars',
            title: 'Funnel',
            items: [{ label: 'Views', value: 10 }],
          }),
          '```',
        ].join('\n')}
      />
    );
    expect(chartHtml).toContain('w-full');
    expect(chartHtml).toContain('min-w-0');
    expect(chartHtml).toContain('max-w-full');
  });
});

describe('links next to other scripts', () => {
  it('keeps Urdu punctuation out of the link', () => {
    const html = renderToStaticMarkup(<AssistantRichText text="لنک https://www.linkedin.com/in/mohammed-sufyan۔ شکریہ" />);
    expect(html).toContain('href="https://www.linkedin.com/in/mohammed-sufyan"');
    expect(html).toContain('dir="rtl"');
  });
});

describe('tables and quoted drafts', () => {
  it('draws them instead of showing the symbols', () => {
    const html = renderToStaticMarkup(
      <AssistantRichText text={'Views:\n| Page | Total |\n|---|---:|\n| Home | **12** |\n\n> Hi Alex,\n>\n> Thursday works.\nNot sent yet.'} />
    );
    expect(html).toContain('<th');
    expect(html).toMatch(/<td[^>]*><strong[^>]*>12<\/strong><\/td>/);
    expect(html).toContain('<blockquote');
    expect(html).not.toMatch(/\||&gt;|---/);
  });
});

describe('replies that once froze the page', () => {
  const chart = '{"type":"stats","items":[{"label":"Page views","value":9}]}';

  it('unpacks the charts of a live call tool result', () => {
    const displayMarkdown = statsCharts('overview', { site: { pageviews: 9 }, inquiries: { total: 3 } });
    const output = JSON.stringify({ site: { pageviews: 9 }, displayMarkdown });
    expect(extractDisplayMarkdownFromToolPayload(output)).toBe(displayMarkdown);
    const html = renderToStaticMarkup(
      <AssistantRichText text={voiceCaptionWithVisuals(extractDisplayMarkdownFromToolPayload(output)!)} />
    );
    expect(chartCount(html)).toBe(2);
  });

  it.each([
    ['a chart on one line', '```chart ' + chart + '```'],
    ['a chart inside a sentence', 'Summary: ```chart ' + chart + '``` Anything else?'],
  ])('draws %s', (_name, text) => {
    const html = renderToStaticMarkup(<AssistantRichText text={text} />);
    expect(chartCount(html)).toBe(1);
    expect(html).not.toContain('```');
  });

  it.each(['```chart ' + chart, '```js x```', '``` x', '#', '# ', '-', '1.', '>', '|', '```'])('finishes on %j', (text) => {
    expect(() => renderToStaticMarkup(<AssistantRichText text={`Hi\n${text}\nbye`} />)).not.toThrow();
  });

  it('keeps a dollar sign in a chart title instead of treating it as a replacement token', () => {
    const html = renderToStaticMarkup(
      <AssistantRichText text={'```chart {"type":"stats","title":"Spend $1","items":[{"label":"Cloud","value":7}]}```'} />
    );
    expect(chartCount(html)).toBe(1);
    expect(html).toMatch(/Spend \$1|Loading chart/);
    expect(html).not.toContain('```');
  });
});

function chartCount(html: string): number {
  return (html.match(/data-chart="/g) || html.match(/Loading chart/g) || []).length;
}
