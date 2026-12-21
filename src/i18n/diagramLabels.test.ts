import { describe, expect, it } from 'vitest';
import { diagramLabels, mapDiagramLabels } from './diagramLabels';

const FLOW = `flowchart LR
  S["🗂️ Security data"] --> I["🔁 Ingest and standardize"]
  I -->|retry| Q[("Queue")]
  class S visitor`;

const SEQ = `sequenceDiagram
  autonumber
  actor T as STO team
  participant API as Platform API
  T->>API: Request a platform service
  API-->>T: Service response
  Note over T,API: Retries are idempotent
  alt Downstream slow
  API-)T: Accepted for later
  end`;

describe('diagram labels', () => {
  it('lists flowchart and sequence labels without emoji or syntax', () => {
    expect(diagramLabels(FLOW)).toEqual(['Security data', 'Ingest and standardize', 'Queue', 'retry']);
    expect(diagramLabels(SEQ)).toEqual([
      'STO team',
      'Platform API',
      'Request a platform service',
      'Service response',
      'Accepted for later',
      'Retries are idempotent',
      'Downstream slow',
    ]);
  });

  it('swaps labels and keeps emoji, ids and classes', () => {
    const out = mapDiagramLabels(FLOW, (s) => `«${s}»`);
    expect(out).toContain('S["🗂️ «Security data»"]');
    expect(out).toContain('-->|«retry»|');
    expect(out).toContain('class S visitor');
  });

  it('keeps Mermaid syntax characters out of translated sequence text', () => {
    const out = mapDiagramLabels(SEQ, () => 'a; b # "c"');
    expect(out).toContain('T->>API: a, b , "c"');
    expect(out).not.toMatch(/: .*[;#]/);
  });
});
