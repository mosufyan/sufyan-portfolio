import { describe, expect, it } from 'vitest';
import {
  extractDisplayMarkdownFromToolPayload,
  hasAssistantVisualFences,
  looksLikeBrokenDiagramDump,
  spokenIntroForVisualReply,
  stripAssistantVisualFences,
  voiceCaptionWithVisuals,
  VOICE_DIAGRAM_INTRO,
} from './assistantVisualMarkdown';

describe('assistantVisualMarkdown', () => {
  it('detects and strips visual fences for TTS', () => {
    const md = ['Hello', '```chart', '{"type":"bars","items":[]}', '```', 'Done'].join('\n');
    expect(hasAssistantVisualFences(md)).toBe(true);
    expect(stripAssistantVisualFences(md)).toBe('Hello Done');
  });

  it('extracts displayMarkdown from tool JSON', () => {
    const block = ['```mermaid', 'flowchart TB', '  A --> B', '```'].join('\n');
    expect(
      extractDisplayMarkdownFromToolPayload({
        displayMarkdown: `### Funnel\n\n${block}`,
      })
    ).toContain('```mermaid');
    expect(
      extractDisplayMarkdownFromToolPayload(JSON.stringify({ displayMarkdown: block }))
    ).toBe(block);
    // Live-call tools send this JSON as a string. Its text also contains the fences,
    // but with the line breaks still escaped, which used to freeze the captions.
    expect(
      extractDisplayMarkdownFromToolPayload(
        JSON.stringify({ site: { pageviews: 9 }, displayMarkdown: block })
      )
    ).toBe(block);
  });

  it('builds a short voice caption with diagrams and no narration', () => {
    const full = [
      'Inquiries were up this week with a strong reply rate.',
      '```chart',
      '{"type":"bars","items":[{"label":"Inquiries","value":12}]}',
      '```',
      '```mermaid',
      'flowchart TB',
      '  A --> B',
      '```',
    ].join('\n');
    const caption = voiceCaptionWithVisuals(full);
    expect(caption.startsWith(VOICE_DIAGRAM_INTRO)).toBe(true);
    expect(caption).toContain('```chart');
    expect(caption).toContain('```mermaid');
    expect(caption).not.toMatch(/Inquiries were up/i);
    expect(spokenIntroForVisualReply(full)).toBe(VOICE_DIAGRAM_INTRO);
  });

  it('flags broken unfenced diagram dumps from live transcripts', () => {
    expect(
      looksLikeBrokenDiagramDump(
        'fill:#451a03,stroke:#fbbf24,color:#e2e8f0 class A,D,G a class B,C b'
      )
    ).toBe(true);
    expect(looksLikeBrokenDiagramDump('mermaid flowchart TB A --> B classDef a fill:#083344')).toBe(
      true
    );
    expect(looksLikeBrokenDiagramDump('Inquiries were 12 this week.')).toBe(false);
    expect(
      looksLikeBrokenDiagramDump(['```mermaid', 'flowchart TB', '  A --> B', '```'].join('\n'))
    ).toBe(false);
  });
});
