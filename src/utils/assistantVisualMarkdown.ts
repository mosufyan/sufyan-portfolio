/**
 * Helpers so text / PTT / S2S can show ```chart``` / ```mermaid``` in the UI
 * while spoken TTS stays short and fence-free.
 *
 * Voice (PTT / live): keep a short generic intro + diagram fences only —
 * do not narrate the chart contents.
 */

const VISUAL_FENCE_RE = /```(?:mermaid|chart)[\s\S]*?```/gi;

export const VOICE_DIAGRAM_INTRO = 'Here is the diagram for you to analyze.';

/** True when the text includes chart or mermaid fences the rich UI can render. */
export function hasAssistantVisualFences(text: string): boolean {
  return /```(?:mermaid|chart)/i.test(text || '');
}

/** Only the chart/mermaid blocks of a reply. */
export function assistantVisualBlocks(text: string): string[] {
  return String(text || '').match(VISUAL_FENCE_RE) || [];
}

/** The reply without its chart/mermaid blocks; line breaks are kept. */
export function withoutAssistantVisuals(text: string): string {
  return String(text || '').replace(VISUAL_FENCE_RE, '').replace(/\n{3,}/g, '\n\n').trim();
}

/** Remove fenced chart/mermaid (and other code fences) for spoken TTS. */
export function stripAssistantVisualFences(text: string): string {
  return String(text || '')
    .replace(VISUAL_FENCE_RE, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pull displayMarkdown from owner realtime tool JSON (funnel.summary etc.).
 * Also accepts a bare markdown string that already contains visual fences.
 */
export function extractDisplayMarkdownFromToolPayload(payload: unknown): string | null {
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (!trimmed) return null;
    // Unpack JSON first: its text also contains the fences, with the line breaks still escaped.
    try {
      return extractDisplayMarkdownFromToolPayload(JSON.parse(trimmed));
    } catch {
      return hasAssistantVisualFences(trimmed) ? trimmed : null;
    }
  }
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  if (typeof record.displayMarkdown === 'string' && record.displayMarkdown.trim()) {
    return record.displayMarkdown.trim();
  }
  if (typeof record.answer === 'string' && hasAssistantVisualFences(record.answer)) {
    return record.answer.trim();
  }
  return null;
}

/**
 * PTT / live-call caption body: short generic line + chart/mermaid fences only.
 * Text chat should keep the fuller prose reply instead.
 */
export function voiceCaptionWithVisuals(fullReply: string): string {
  const text = String(fullReply || '').trim();
  if (!text) return VOICE_DIAGRAM_INTRO;
  if (!hasAssistantVisualFences(text)) return text;
  const fences = text.match(VISUAL_FENCE_RE) || [];
  if (!fences.length) return `${VOICE_DIAGRAM_INTRO}\n\n${text}`;
  return [VOICE_DIAGRAM_INTRO, '', ...fences].join('\n');
}

/** Spoken line when visuals are present — never read the diagram aloud. */
export function spokenIntroForVisualReply(fullReply: string): string {
  if (hasAssistantVisualFences(fullReply)) return VOICE_DIAGRAM_INTRO;
  return stripAssistantVisualFences(fullReply);
}

/**
 * Realtime models sometimes dump classDef / unfenced flowchart lines into the
 * audio transcript. Those should not replace proper diagram captions.
 */
export function looksLikeBrokenDiagramDump(text: string): boolean {
  const t = String(text || '').trim();
  if (!t) return false;
  if (hasAssistantVisualFences(t)) return false;
  if (/```/.test(t)) return false;
  return (
    /\bclassDef\b/i.test(t) ||
    /\bflowchart\s+(TB|LR|TD|RL)\b/i.test(t) ||
    (/^\s*chart\s*\{/i.test(t) && /\bitems\s*:/i.test(t)) ||
    (/fill:#[0-9a-f]{3,8}/i.test(t) && /\bclass\s+[A-Z0-9,]+\b/i.test(t))
  );
}
