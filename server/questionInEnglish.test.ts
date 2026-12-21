import { describe, expect, it, vi } from 'vitest';
import type { LlmRuntime } from './llm/runtime.ts';
import { answerPortfolioQuestionSmart } from './portfolioVector.ts';
import { questionInEnglish } from './questionInEnglish.ts';

const URDU = 'ان سے کیسے رابطہ کریں؟';
const fakeLlm = (reply: () => Promise<unknown>) => {
  const completeText = vi.fn(reply);
  return { completeText, llm: { isConfigured: () => true, completeText } as unknown as LlmRuntime };
};
const says = (content: string) => async () => ({ ok: true, message: { content } });

describe('questions in other scripts', () => {
  it('finds the contact details for an Urdu question', async () => {
    const { llm } = fakeLlm(says('How can I contact him?'));
    const { answer } = await answerPortfolioQuestionSmart(URDU, llm);
    expect(answer).toMatch(/\S+@\S+/);
    expect(answer).toContain('linkedin.com/in/');
  });

  it('does not call the AI for questions in Latin letters', async () => {
    const { llm, completeText } = fakeLlm(says('x'));
    expect(await questionInEnglish('¿Cómo contactar? AWS 2026', llm)).toBe('¿Cómo contactar? AWS 2026');
    expect(completeText).not.toHaveBeenCalled();
  });

  it('keeps the original question when the AI is off, fails or says nothing', async () => {
    expect(await questionInEnglish(URDU)).toBe(URDU);
    expect(await questionInEnglish(URDU, fakeLlm(async () => ({ ok: false, error: 'down' })).llm)).toBe(URDU);
    expect(await questionInEnglish(URDU, fakeLlm(async () => Promise.reject(new Error('down'))).llm)).toBe(URDU);
    expect(await questionInEnglish(URDU, fakeLlm(says('  ')).llm)).toBe(URDU);
  });
});
