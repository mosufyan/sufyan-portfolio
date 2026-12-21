/**
 * Owner Assistant answers about the published Portfolio Architecture: grounded text from the same
 * knowledge as the #architecture hub, the matching flow diagram and, for stack questions, a chart.
 */
import { ARCHITECTURE_INTEGRATIONS, INTEGRATION_CATEGORIES } from '../src/data/architectureIntegrations.ts';
import { listArchitectureKnowledgeChunks, type ArchitectureKnowledgeChunk } from '../src/data/architectureKnowledge.ts';
import { architectureFlowFor } from '../src/data/architectureFlows.ts';
import { chartFence } from '../src/utils/assistantCharts.ts';

const STACK_QUESTION = /\b(stack|integrations?|vendors?|services|tools|components|layers?|overview|architecture|built)\b/;

function rankChunks(question: string): ArchitectureKnowledgeChunk[] {
  const words = new Set(question.toLowerCase().match(/[a-z0-9+#.-]{2,}/g) || []);
  return listArchitectureKnowledgeChunks()
    .map((chunk) => {
      const topic = chunk.topic.toLowerCase();
      let score = chunk.keywords.filter((k) => words.has(k)).length;
      for (const w of words) if (w.length > 3 && topic.includes(w)) score += 2;
      return { chunk, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((row) => row.chunk);
}

export function integrationsByLayerChart(): string {
  const counts = new Map<string, number>();
  for (const row of ARCHITECTURE_INTEGRATIONS) {
    const label = INTEGRATION_CATEGORIES[row.category];
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return chartFence({
    type: 'bars',
    title: 'Integrations by layer',
    items: [...counts].map(([label, value]) => ({ label, value })),
  });
}

export function explainArchitecture(question: string): {
  answer: string;
  displayMarkdown: string;
  sources: string[];
  flow: string;
} {
  const q = question.toLowerCase();
  const ranked = rankChunks(question);
  const overview = listArchitectureKnowledgeChunks()[0]!;
  const picked = ranked.length > 0 ? ranked.slice(0, 3) : [overview];
  if (STACK_QUESTION.test(q) && !picked.includes(overview)) picked.unshift(overview);

  const flow = architectureFlowFor(question);
  const visuals = [`**${flow.title}**`, ['```mermaid', flow.chart, '```'].join('\n')];
  if (STACK_QUESTION.test(q)) visuals.push(integrationsByLayerChart());

  return {
    answer: picked.map((c) => `${c.topic}: ${c.text}`).join('\n\n'),
    displayMarkdown: visuals.join('\n\n'),
    sources: picked.map((c) => c.topic),
    flow: flow.id,
  };
}
