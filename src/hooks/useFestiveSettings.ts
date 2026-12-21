import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { DEFAULT_FESTIVE_SETTINGS, sanitizeFestiveSettings, type FestiveSettings } from '../utils/festiveCalendar';

/** Live portfolio_settings/festive (public read). Defaults apply until the owner saves once. */
export function useFestiveSettings(): { settings: FestiveSettings; loaded: boolean } {
  const [state, setState] = useState<{ settings: FestiveSettings; loaded: boolean }>({
    settings: DEFAULT_FESTIVE_SETTINGS,
    loaded: false,
  });

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'portfolio_settings', 'festive'),
      (snap) => setState({ settings: snap.exists() ? sanitizeFestiveSettings(snap.data()) : DEFAULT_FESTIVE_SETTINGS, loaded: true }),
      () => setState((prev) => ({ ...prev, loaded: true }))
    );
    return () => unsubscribe();
  }, []);

  return state;
}
