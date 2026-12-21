/**
 * Visible labels inside Mermaid flowchart / sequence sources. The extractor adds them to the
 * catalog; diagrams that opt in swap them for the visitor's language before Mermaid draws.
 */

const FLOW_LABEL = /([[({])"([^"]+)"([\])}])/g;
const EDGE_LABEL = /\|([^|\n]+)\|/g;
const SEQ_NAME = /^(\s*(?:participant|actor)\s+\S+\s+as\s+)(.+)$/gm;
const SEQ_MESSAGE = /^(\s*\w+\s*--?(?:>>|>|x|\))[+-]?\s*\w+\s*:\s*)(.+)$/gm;
const SEQ_NOTE = /^(\s*Note\s+(?:over|left of|right of)\s+[^:\n]+:\s*)(.+)$/gm;
const SEQ_BLOCK = /^(\s*(?:loop|alt|else|opt|par|and|critical|break)\s+)(.+)$/gm;

/** Leading emoji / symbols stay as drawn; only the words are looked up. */
function mapWords(label: string, translate: (english: string) => string, quoted: boolean): string {
  const [, prefix, words] = /^([^\p{L}\p{N}]*)([\s\S]*)$/u.exec(label) ?? ['', '', label];
  if (!words.trim()) return label;
  let out = translate(words.trim());
  // Characters Mermaid treats as syntax inside a label.
  out = out.replace(/"/g, quoted ? "'" : '"').replace(/[;#]/g, quoted ? '$&' : ',');
  return `${prefix}${out}`;
}

export function mapDiagramLabels(chart: string, translate: (english: string) => string): string {
  if (/^\s*sequenceDiagram\b/.test(chart)) {
    return chart
      .replace(SEQ_NAME, (_, head: string, label: string) => head + mapWords(label, translate, false))
      .replace(SEQ_MESSAGE, (_, head: string, label: string) => head + mapWords(label, translate, false))
      .replace(SEQ_NOTE, (_, head: string, label: string) => head + mapWords(label, translate, false))
      .replace(SEQ_BLOCK, (_, head: string, label: string) => head + mapWords(label, translate, false));
  }
  if (/^\s*(flowchart|graph)\b/.test(chart)) {
    return chart
      .replace(FLOW_LABEL, (_, open: string, label: string, close: string) => `${open}"${mapWords(label, translate, true)}"${close}`)
      .replace(EDGE_LABEL, (_, label: string) => `|${mapWords(label, translate, true)}|`);
  }
  return chart;
}

/** English labels in a diagram, without their leading emoji. */
export function diagramLabels(chart: string): string[] {
  const found: string[] = [];
  mapDiagramLabels(chart, (english) => {
    found.push(english);
    return english;
  });
  return found;
}
