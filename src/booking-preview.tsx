/**
 * Dev-only preview (booking-preview.html, not part of the production build): renders the real
 * Contact section, command palette, and Site Controls booking field with "Book a Call" switched
 * on, so the feature can be checked in every theme / accent / viewport without Firestore.
 *
 * Query: ?gate=1 (OTP gate on)&field=empty|valid|invalid&palette=1
 */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import Contact from './components/Contact';
import CommandPalette from './components/CommandPalette';
import BookingGate from './components/BookingGate';
import BookingLinkField from './components/BookingLinkField';
import { FirebaseContext, type FirebaseContextValue } from './contexts/FirebaseContext';
import { ThemeProvider, useTheme } from './theme/ThemeProvider';
import { DEFAULT_PORTFOLIO_SETTINGS } from './utils/ownerGovernance';
import './index.css';
import './theme/lightTheme.css';
import './theme/accentThemes.css';

const params = new URLSearchParams(window.location.search);
const settings = {
  ...DEFAULT_PORTFOLIO_SETTINGS,
  enableBooking: true,
  bookingUrl: 'https://cal.com/preview/30min',
  requireOtpForBooking: params.get('gate') === '1',
};

/** Settings come from above; every other member is a harmless async no-op. */
const mockFirebase = new Proxy(
  {
    user: null,
    authReady: true,
    isOwner: false,
    isPrimaryOwner: false,
    announcements: [],
    portfolioSettings: settings,
    effectivePortfolioSettings: settings,
    loadingSettings: false,
  } as Record<string, unknown>,
  { get: (target, key: string) => (key in target ? target[key] : async () => {}) }
) as unknown as FirebaseContextValue;

const FIELD_VALUES: Record<string, string> = {
  empty: '',
  valid: 'https://calendly.com/preview/intro',
  invalid: 'https://example.com/book',
};

function SiteControlsCard() {
  const { isLight } = useTheme();
  const [value, setValue] = useState(FIELD_VALUES[params.get('field') || 'valid'] ?? '');
  // Same classes as OwnerGovernancePanels (Site Controls).
  const rowCard = isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800/80 bg-[#070b14]';
  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400';
  const inputCls = isLight
    ? 'border-slate-300 bg-white text-slate-900 placeholder-slate-400 focus:border-sky-500'
    : 'border-slate-700 bg-[#070b14] text-slate-100 placeholder-slate-500 focus:border-cyan-500';
  return (
    <section
      id="site-controls-preview"
      className={`mx-auto max-w-3xl my-8 rounded-xl border p-4 ${
        isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#090d16]'
      }`}
    >
      <h2 className={`text-xs font-semibold mb-3 ${isLight ? 'text-slate-900' : 'text-white'}`}>
        Site Controls · Book a Call
      </h2>
      <BookingLinkField
        value={value}
        enabled
        onChange={setValue}
        isLight={isLight}
        className={`rounded-xl border p-3.5 space-y-1.5 ${rowCard}`}
        inputClassName={inputCls}
        mutedClassName={mutedCls}
      />
    </section>
  );
}

function BookingPreviewApp() {
  const [gateOpen, setGateOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(params.get('palette') === '1');
  return (
    <main className="min-h-screen">
      <Contact onOpenDigitalCard={() => {}} onOpenBookingGate={() => setGateOpen(true)} />
      <BookingGate open={gateOpen} onClose={() => setGateOpen(false)} />
      <div className="page-shell">
        <SiteControlsCard />
      </div>
      <CommandPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onSelectSkill={() => {}}
        onSelectCertification={() => {}}
        onFocusCompany={() => {}}
        onOpenResume={() => {}}
        onOpenAnnouncements={() => {}}
        onOpenBookingGate={() => setGateOpen(true)}
      />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <FirebaseContext.Provider value={mockFirebase}>
    <ThemeProvider>
      <BookingPreviewApp />
    </ThemeProvider>
  </FirebaseContext.Provider>
);
