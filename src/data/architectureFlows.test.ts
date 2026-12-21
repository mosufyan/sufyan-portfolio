import { describe, expect, it } from 'vitest';
import { ARCHITECTURE_FLOWS, architectureFlowFor } from './architectureFlows';

describe('architectureFlowFor', () => {
  it.each([
    ['How does the email OTP work?', 'otp'],
    ['Explain push-to-talk', 'ptt'],
    ['How does Live S2S work?', 's2s'],
    ['How is the role fit matcher built?', 'role-fit'],
    ['Where do Web Vitals go?', 'insights'],
    ['How does restore from backup work?', 'backup'],
    ['How does the chat RAG work?', 'chat'],
    ['How are the arcade games loaded?', 'arcade'],
    ['Show the overall architecture', 'system'],
    ['Something unrelated', 'system'],
  ])('%s → %s', (question, id) => {
    expect(architectureFlowFor(question).id).toBe(id);
  });

  it('every flow is a Mermaid diagram', () => {
    for (const flow of ARCHITECTURE_FLOWS) {
      expect(flow.chart).toMatch(/^(flowchart|sequenceDiagram)\b/);
    }
  });
});
