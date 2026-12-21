import { useEffect, useState } from 'react';
import { parseArcadeRecords, type ArcadeRecords } from './records';

/** Loads anonymous site records when the owner has left them visible. */
export function useArcadeRecords(enabled: boolean, seed?: ArcadeRecords): ArcadeRecords {
  const [records, setRecords] = useState<ArcadeRecords>(seed ?? {});

  useEffect(() => {
    if (seed) {
      setRecords(seed);
      return;
    }
    if (!enabled) {
      setRecords({});
      return;
    }
    let cancelled = false;
    void fetch('/api/arcade/records')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setRecords(parseArcadeRecords(data));
      })
      .catch(() => {
        if (!cancelled) setRecords({});
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, seed]);

  return records;
}
