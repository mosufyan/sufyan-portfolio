import { describe, expect, it } from 'vitest';
import { ARCADE_GAME_IDS } from './catalog';
import { answerArcadeHelp, arcadeKnowledgeChunks, isArcadeHelpQuestion } from './knowledge';

describe('arcade assistant help', () => {
  it('explains how to play a named game, including touch and keyboard', () => {
    const answer = answerArcadeHelp('How do I play Firewall Defender on a phone?');
    expect(answer?.answer).toMatch(/Touch:/);
    expect(answer?.answer).toMatch(/shoot/i);
    expect(answer?.answer).toMatch(/Keyboard:/);
  });

  it('lists the arcade when no game is named', () => {
    const answer = answerArcadeHelp('What games are in the arcade and how do I play?');
    expect(answer?.answer).toContain('Trace Hunt');
    expect(answer?.answer).toContain(String(ARCADE_GAME_IDS.length));
  });

  it('ignores unrelated portfolio questions', () => {
    expect(isArcadeHelpQuestion('What is his current role at Cisco?')).toBe(false);
    expect(answerArcadeHelp('What is his current role at Cisco?')).toBeNull();
  });

  it('publishes one knowledge chunk per game', () => {
    expect(arcadeKnowledgeChunks()).toHaveLength(ARCADE_GAME_IDS.length + 1);
  });
});
