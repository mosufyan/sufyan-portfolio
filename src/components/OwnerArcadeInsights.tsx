import { Gamepad2 } from 'lucide-react';
import type { InsightsSummary } from '../utils/siteInsights';

/** Owner Insights → Arcade: who played which game, and the best score each game has seen. */
export default function OwnerArcadeInsights({
  arcade,
  isLight,
}: {
  arcade: InsightsSummary['arcade'] | null;
  isLight: boolean;
}) {
  const card = isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#090d16]';
  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400';
  const rowCls = isLight ? 'border-slate-100' : 'border-slate-800/70';
  const games = arcade?.games ?? [];
  const maxPlayers = Math.max(1, ...games.map((g) => g.players));
  const totals = [
    { label: 'Players', value: arcade?.players ?? 0 },
    { label: 'Opens', value: arcade?.opens ?? 0 },
    { label: 'Plays', value: arcade?.plays ?? 0 },
  ];

  return (
    <div className={`rounded-xl border p-4 ${card}`} data-testid="insights-arcade">
      <h4 className={`text-xs font-display font-bold flex items-center gap-1.5 ${titleCls}`}>
        <Gamepad2 className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
        Arcade
      </h4>
      <dl className="mt-2 grid grid-cols-3 gap-2" data-testid="insights-arcade-totals">
        {totals.map((t) => (
          <div key={t.label} className={`rounded-lg border px-2.5 py-2 ${rowCls}`}>
            <dt className={`truncate text-[10px] uppercase tracking-wide ${mutedCls}`}>{t.label}</dt>
            <dd className={`text-lg font-display font-bold tabular-nums ${titleCls}`}>{t.value.toLocaleString('en-US')}</dd>
          </div>
        ))}
      </dl>
      {games.length ? (
        <>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-[11px]">
              <caption className="sr-only">Arcade activity per game</caption>
              <thead>
                <tr className={`text-left ${mutedCls}`}>
                  <th scope="col" className="py-1 pr-2 font-medium">
                    Game
                  </th>
                  <th scope="col" className="py-1 px-2 font-medium">
                    Players
                  </th>
                  <th scope="col" className="py-1 px-2 text-right font-medium">
                    Plays
                  </th>
                  <th scope="col" className="hidden py-1 px-2 text-right font-medium sm:table-cell">
                    Finished
                  </th>
                  <th scope="col" className="hidden py-1 px-2 text-right font-medium sm:table-cell">
                    Avg run
                  </th>
                  <th scope="col" className="py-1 pl-2 text-right font-medium">
                    Top score
                  </th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {games.map((g) => (
                  <tr key={g.id} className={`border-t ${rowCls}`} data-testid={`insights-arcade-${g.id}`}>
                    <th scope="row" className={`py-1.5 pr-2 text-left font-sans font-medium ${titleCls}`}>
                      {g.label}
                    </th>
                    <td className={`py-1.5 px-2 ${titleCls}`}>
                      <span className="flex items-center gap-2">
                        <span className="min-w-6 text-right">{g.players}</span>
                        <span className={`hidden h-1.5 w-16 overflow-hidden rounded-full sm:block ${isLight ? 'bg-slate-100' : 'bg-slate-800'}`} aria-hidden="true">
                          <span className="block h-full rounded-full bg-cyan-400" style={{ width: `${(g.players / maxPlayers) * 100}%` }} />
                        </span>
                      </span>
                    </td>
                    <td className={`py-1.5 px-2 text-right ${mutedCls}`}>{g.plays}</td>
                    <td className={`hidden py-1.5 px-2 text-right sm:table-cell ${mutedCls}`}>{g.finishes}</td>
                    <td className={`hidden py-1.5 px-2 text-right sm:table-cell ${mutedCls}`}>
                      {g.avgSeconds ? `${g.avgSeconds}s` : '—'}
                    </td>
                    <td className={`py-1.5 pl-2 text-right font-semibold ${titleCls}`}>
                      {g.topScore ? g.topScore.toLocaleString('en-US') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={`mt-2 text-[10px] leading-relaxed ${mutedCls}`}>
            Players count each browser once, with no visitor id. Top scores are reported by visitors&apos; browsers and
            capped at each game&apos;s real maximum.
          </p>
        </>
      ) : (
        <p className={`mt-2 text-[11px] ${mutedCls}`}>No games played yet. Turn the arcade on in Site Controls.</p>
      )}
    </div>
  );
}
