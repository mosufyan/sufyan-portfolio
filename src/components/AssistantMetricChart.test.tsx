import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AssistantMetricChart from './AssistantMetricChart';

describe('AssistantMetricChart', () => {
  it('renders fluid bar chart markup for narrow chat panes', () => {
    const html = renderToStaticMarkup(
      <AssistantMetricChart
        raw={JSON.stringify({
          type: 'bars',
          title: 'Pipeline',
          unit: 'hits',
          items: [
            { label: 'Views', value: 120 },
            { label: 'Chats', value: 40 },
          ],
        })}
      />
    );
    expect(html).toContain('Pipeline');
    expect(html).toContain('w-full');
    expect(html).toContain('min-w-0');
    expect(html).toContain('max-w-full');
    expect(html).toContain('Views');
  });

  it('stacks donut legend fluidly for mobile widths', () => {
    const html = renderToStaticMarkup(
      <AssistantMetricChart
        raw={JSON.stringify({
          type: 'donut',
          title: 'Mix',
          items: [
            { label: 'A', value: 2 },
            { label: 'B', value: 3 },
          ],
        })}
      />
    );
    expect(html).toContain('flex-col');
    expect(html).toContain('sm:flex-row');
    expect(html).toContain('Mix');
  });
});
