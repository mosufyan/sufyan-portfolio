import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import OwnerArcadeInsights from './OwnerArcadeInsights';

describe('OwnerArcadeInsights', () => {
  it('shows totals and players, plays, finishes, average run and top score per game', () => {
    const html = renderToStaticMarkup(
      <OwnerArcadeInsights
        isLight={false}
        arcade={{
          opens: 40,
          plays: 31,
          players: 12,
          games: [
            { id: 'techle', label: 'Techle', players: 9, plays: 20, finishes: 18, avgSeconds: 95, topScore: 600 },
            { id: 'packet-runner', label: 'Packet Runner', players: 4, plays: 11, finishes: 11, avgSeconds: 0, topScore: 12_480 },
          ],
        }}
      />
    );
    expect(html).toContain('Players');
    expect(html).toContain('>12<');
    expect(html).toContain('>40<');
    expect(html).toContain('>31<');
    expect(html).toContain('Techle');
    expect(html).toContain('95s');
    expect(html).toContain('12,480');
    expect(html).toContain('—');
    expect(html).toContain('no visitor id');
  });

  it('explains how to get data when nothing has been played', () => {
    const html = renderToStaticMarkup(<OwnerArcadeInsights isLight arcade={null} />);
    expect(html).toContain('No games played yet');
    expect(html).not.toContain('<table');
  });
});
