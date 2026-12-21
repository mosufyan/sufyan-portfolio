import { describe, expect, it } from 'vitest';
import { matchedSiteRecord, parseArcadeRecords, publicArcadeRecords } from './records';

describe('arcade records', () => {
  it('keeps known positive scores and drops everything else', () => {
    expect(
      parseArcadeRecords({
        records: { techle: 600, 'packet-runner': 12_000, bogus: 9, 'code-typer': 0, 'query-lab': 1e12 },
      })
    ).toEqual({ techle: 600, 'packet-runner': 12_000, 'query-lab': 900 });
  });

  it('publishes only enabled games that already have a finished score', () => {
    expect(
      publicArcadeRecords(
        { techle: { topScore: 480 }, 'code-typer': { topScore: 0 }, 'packet-runner': { topScore: 900 } },
        ['techle', 'code-typer']
      )
    ).toEqual({ techle: 480 });
  });

  it('treats an equal personal best as a matched site record', () => {
    expect(matchedSiteRecord(600, 600)).toBe(true);
    expect(matchedSiteRecord(500, 600)).toBe(false);
    expect(matchedSiteRecord(0, 0)).toBe(false);
  });
});
