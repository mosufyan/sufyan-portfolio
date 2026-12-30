import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { Wrench } from 'lucide-react';
import { useFirebase } from './contexts/FirebaseContext';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Philosophy from './components/Philosophy';
import Experience from './components/Experience';
import CaseStudies from './components/CaseStudies';
import Skills from './components/Skills';
import Certifications from './components/Certifications';
import Awards from './components/Awards';
import Education from './components/Education';
import Contact from './components/Contact';
import ArcadeSection from './components/ArcadeSection';
import { parseArcadeHash, playableArcadeGames, type ArcadeGameId } from './arcade/catalog';
import type { ArcadeEvent } from './arcade/types';
import Footer from './components/Footer';
import { startSiteInsights, type SiteInsightsHandle } from './utils/siteInsightsBeacon';
import AnnouncementsModal from './components/AnnouncementsModal';
import CredentialModal from './components/CredentialModal';
import CommandPalette from './components/CommandPalette';
import DesktopScrollRail from './components/DesktopScrollRail';
import UnifiedScrollHud, { type PortfolioReadingMode } from './components/UnifiedScrollHud';
import { resolveBookingAccess } from './utils/booking';
import OwnerSessionGuard from './components/OwnerSessionGuard';
import ChatWidget from './components/ChatWidget';
import BookingGate from './components/BookingGate';
import { FestiveBackdrop, FestiveBanner, FestiveNavToggle, useActiveFestival } from './components/FestiveTheme';
import AccessGateModal, {
  clearAccessUnlocked,
  getSessionReceipt,
  isAccessUnlocked,
  type AccessGateAction,
} from './components/AccessGateModal';
import { trackEngagement } from './utils/engagementTelemetry';
import { claimFirst, isOwnerDevice, markOwnerDevice, settleFirst } from './utils/uniqueVisitor';
import { Certification } from './data/portfolioData';
import { normalizeSelectedSkills, toggleSelectedSkill } from './utils/skillMatcher';
import OpenedOnce, { WindowLoading } from './components/OpenedOnce';
import { lazyWindow } from './utils/lazyWindow';
import { parseSharedSkills } from './utils/skillShare';
import {
  clearCvShareQueryFromBrowser,
  parseCvShareSearch,
  type ParsedCvShareConfig,
} from './utils/cvShareConfig';
import {
  parseOwnerConsoleHash,
  writeOwnerConsoleHash,
  type OwnerConsoleSectionId,
} from './utils/ownerConsoleRouting';

const ArcadeLauncher = lazyWindow(() => import('./arcade/ArcadeLauncher'));
const ResumeModal = lazyWindow(() => import('./components/ResumeModal'));
const EngineeringTerminal = lazyWindow(() => import('./components/EngineeringTerminal'));
const DigitalCardModal = lazyWindow(() => import('./components/DigitalCardModal'));
const RoleFitModal = lazyWindow(() => import('./components/RoleFitModal'));
const OwnerConsolePage = lazyWindow(() => import('./components/OwnerConsolePage'));
const SecurityArchitectureModal = lazyWindow(() => import('./components/SecurityArchitectureModal'));

function readSkillsFromUrl(): string[] {
  if (typeof window === 'undefined') return [];
  return parseSharedSkills(new URLSearchParams(window.location.search).getAll('skill'));
}

function writeSkillsToUrl(skills: string[]) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.delete('skill');
  for (const skill of skills) {
    url.searchParams.append('skill', skill);
  }
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
}

export default function App() {
  const { effectivePortfolioSettings, isOwner, authReady, user } = useFirebase();
  const [initialCvShare] = useState<ParsedCvShareConfig>(() =>
    typeof window !== 'undefined' ? parseCvShareSearch(window.location.search) : { shouldOpen: false }
  );
  const [ownerViewRequested, setOwnerViewRequested] = useState(() => {
    if (typeof window === 'undefined') return false;
    return parseOwnerConsoleHash(window.location.hash).open;
  });
  const [ownerConsoleSection, setOwnerConsoleSection] = useState<OwnerConsoleSectionId>(() => {
    if (typeof window === 'undefined') return 'profile';
    return parseOwnerConsoleHash(window.location.hash).section;
  });
  const [resumeOpen, setResumeOpen] = useState(() => initialCvShare.shouldOpen);
  const [announcementsOpen, setAnnouncementsOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [digitalCardOpen, setDigitalCardOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [bookingGateOpen, setBookingGateOpen] = useState(false);
  const [roleFitOpen, setRoleFitOpen] = useState(false);
  const [arcade, setArcade] = useState<{ open: boolean; game: ArcadeGameId | null }>(() =>
    typeof window === 'undefined' ? { open: false, game: null } : parseArcadeHash(window.location.hash)
  );
  const closeRoleFit = useCallback(() => setRoleFitOpen(false), []);
  const openBookingGate = useCallback(() => setBookingGateOpen(true), []);
  const closeBookingGate = useCallback(() => setBookingGateOpen(false), []);
  const [architectureGateAction, setArchitectureGateAction] = useState<AccessGateAction | null>(
    null
  );
  const [requireOtpForArchitectureRemote, setRequireOtpForArchitectureRemote] = useState(true);
  const [caseStudyGateAction, setCaseStudyGateAction] = useState<AccessGateAction | null>(null);
  const [requireOtpForCaseStudiesRemote, setRequireOtpForCaseStudiesRemote] = useState(true);
  const [roleFitGateAction, setRoleFitGateAction] = useState<AccessGateAction | null>(null);
  const [roleFitGateError, setRoleFitGateError] = useState<string | null>(null);
  const pendingCaseStudyOpenRef = useRef<(() => void) | null>(null);
  const [selectedCert, setSelectedCert] = useState<Certification | null>(null);
  const [selectedSkills, setSelectedSkillsState] = useState<string[]>(() => readSkillsFromUrl());
  const [focusedCompany, setFocusedCompany] = useState<{ name: string; seq: number } | null>(null);
  const [readingMode, setReadingMode] = useState<PortfolioReadingMode>(() => {
    if (typeof window === 'undefined') return 'deep';
    return new URLSearchParams(window.location.search).get('mode') === 'brief' ? 'brief' : 'deep';
  });

  const ownerViewActive = isOwner && ownerViewRequested;

  // Signed-in owner = available for live chat (console open OR browsing the public site).
  // Logout clears presence via signOutOwner → { online: false }.
  useEffect(() => {
    if (!isOwner || !user) return;
    let cancelled = false;
    const beat = async () => {
      try {
        const token = await user.getIdToken();
        if (cancelled) return;
        await fetch('/api/owner/presence', {
          method: 'POST',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ online: true }),
        });
      } catch {
        /* non-fatal */
      }
    };
    void beat();
    const id = window.setInterval(() => void beat(), 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [isOwner, user]);

  useEffect(() => {
    if (!isOwner && ownerViewRequested) {
      setOwnerViewRequested(false);
      writeOwnerConsoleHash(null);
    }
  }, [isOwner, ownerViewRequested]);

  const applyAccessConfig = useCallback(
    (cfg: {
      requireOtpForArchitecture?: boolean;
      enablePortfolioArchitecture?: boolean;
    } | null): { otpRequired: boolean; architectureEnabled: boolean } => {
      const architectureEnabled =
        typeof cfg?.enablePortfolioArchitecture === 'boolean'
          ? cfg.enablePortfolioArchitecture
          : effectivePortfolioSettings.enablePortfolioArchitecture;
      const otpRequired =
        typeof cfg?.requireOtpForArchitecture === 'boolean'
          ? cfg.requireOtpForArchitecture
          : requireOtpForArchitectureRemote;
      if (
        typeof cfg?.requireOtpForArchitecture === 'boolean' &&
        cfg.requireOtpForArchitecture !== requireOtpForArchitectureRemote
      ) {
        setRequireOtpForArchitectureRemote(cfg.requireOtpForArchitecture);
      }
      return { otpRequired, architectureEnabled };
    },
    [
      effectivePortfolioSettings.enablePortfolioArchitecture,
      requireOtpForArchitectureRemote,
    ]
  );

  const applyCaseStudyAccessConfig = useCallback(
    (cfg: {
      requireOtpForCaseStudies?: boolean;
      enableCaseStudies?: boolean;
    } | null): { otpRequired: boolean; caseStudiesEnabled: boolean } => {
      const caseStudiesEnabled =
        typeof cfg?.enableCaseStudies === 'boolean'
          ? cfg.enableCaseStudies
          : effectivePortfolioSettings.enableCaseStudies;
      // A missing or malformed config keeps the gate on.
      const otpRequired =
        typeof cfg?.requireOtpForCaseStudies === 'boolean' ? cfg.requireOtpForCaseStudies : true;
      if (
        typeof cfg?.requireOtpForCaseStudies === 'boolean' &&
        cfg.requireOtpForCaseStudies !== requireOtpForCaseStudiesRemote
      ) {
        setRequireOtpForCaseStudiesRemote(cfg.requireOtpForCaseStudies);
      }
      return { otpRequired, caseStudiesEnabled };
    },
    [effectivePortfolioSettings.enableCaseStudies, requireOtpForCaseStudiesRemote]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/access-config', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        applyAccessConfig(cfg);
        applyCaseStudyAccessConfig(cfg);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [applyAccessConfig, applyCaseStudyAccessConfig]);

  const clearArchitectureHash = useCallback(() => {
    if (typeof window === 'undefined') return;
    const id = window.location.hash.replace(/^#/, '').split('?')[0];
    if (id === 'security' || id === 'architecture') {
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
    }
  }, []);

  const confirmArchitectureOpen = useCallback(() => {
    setSecurityOpen((wasOpen) => {
      if (!wasOpen) {
        trackEngagement('architecture_view', getSessionReceipt('architecture'));
      }
      return true;
    });
  }, []);

  const requestArchitectureAccess = useCallback(
    (options?: { setHash?: boolean }) => {
      if (!effectivePortfolioSettings.enablePortfolioArchitecture) {
        setSecurityOpen(false);
        setArchitectureGateAction(null);
        clearArchitectureHash();
        return;
      }

      if (options?.setHash && typeof window !== 'undefined') {
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${window.location.search}#architecture`
        );
      }

      // Session unlock only — do not skip OTP for signed-in owners (same as CV AccessGate).
      if (isAccessUnlocked('architecture')) {
        setArchitectureGateAction(null);
        confirmArchitectureOpen();
        return;
      }

      // Cached flag true → show gate immediately; always re-check server so Site Controls apply
      // without a full reload (and so a stale "OTP off" cannot open the map).
      if (requireOtpForArchitectureRemote) {
        setSecurityOpen(false);
        setArchitectureGateAction('architecture');
      }

      void fetch('/api/access-config')
        .then((r) => (r.ok ? r.json() : null))
        .then((cfg) => {
          const { otpRequired, architectureEnabled } = applyAccessConfig(cfg);
          if (!architectureEnabled) {
            setSecurityOpen(false);
            setArchitectureGateAction(null);
            clearArchitectureHash();
            return;
          }
          if (isAccessUnlocked('architecture') || !otpRequired) {
            setArchitectureGateAction(null);
            confirmArchitectureOpen();
            return;
          }
          setSecurityOpen(false);
          setArchitectureGateAction('architecture');
        })
        .catch(() => {
          if (requireOtpForArchitectureRemote) {
            setSecurityOpen(false);
            setArchitectureGateAction('architecture');
            return;
          }
          // Fail closed when we cannot confirm OTP is off.
          setSecurityOpen(false);
          setArchitectureGateAction('architecture');
        });
    },
    [
      effectivePortfolioSettings.enablePortfolioArchitecture,
      requireOtpForArchitectureRemote,
      applyAccessConfig,
      clearArchitectureHash,
      confirmArchitectureOpen,
    ]
  );

  const requestCaseStudyAccess = useCallback(
    (onUnlocked: () => void) => {
      if (!effectivePortfolioSettings.enableCaseStudies) {
        pendingCaseStudyOpenRef.current = null;
        setCaseStudyGateAction(null);
        return;
      }

      // Session unlock only — do not skip OTP for signed-in owners (same as the architecture gate).
      if (isAccessUnlocked('casestudies')) {
        pendingCaseStudyOpenRef.current = null;
        setCaseStudyGateAction(null);
        onUnlocked();
        return;
      }

      pendingCaseStudyOpenRef.current = onUnlocked;
      if (requireOtpForCaseStudiesRemote) {
        setCaseStudyGateAction('casestudies');
      }

      const isCurrent = () => pendingCaseStudyOpenRef.current === onUnlocked;
      void fetch('/api/access-config')
        .then((r) => (r.ok ? r.json() : null))
        .then((cfg) => {
          if (!isCurrent()) return;
          const { otpRequired, caseStudiesEnabled } = applyCaseStudyAccessConfig(cfg);
          if (!caseStudiesEnabled) {
            pendingCaseStudyOpenRef.current = null;
            setCaseStudyGateAction(null);
            return;
          }
          if (isAccessUnlocked('casestudies') || !otpRequired) {
            pendingCaseStudyOpenRef.current = null;
            setCaseStudyGateAction(null);
            onUnlocked();
            return;
          }
          setCaseStudyGateAction('casestudies');
        })
        .catch(() => {
          // Fail closed when we cannot confirm OTP is off.
          if (!isCurrent()) return;
          setCaseStudyGateAction('casestudies');
        });
    },
    [
      effectivePortfolioSettings.enableCaseStudies,
      requireOtpForCaseStudiesRemote,
      applyCaseStudyAccessConfig,
    ]
  );

  const openRoleFit = useCallback(() => {
    // Session unlock only, like the other gates: signed-in owners verify too.
    if (isAccessUnlocked('rolefit')) {
      setRoleFitOpen(true);
      return;
    }
    setRoleFitGateError(null);
    void fetch('/api/access-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { requireOtpForRoleFit?: boolean } | null) => {
        // Only an explicit "off" skips the code; anything else keeps the gate.
        if (cfg?.requireOtpForRoleFit === false) setRoleFitOpen(true);
        else setRoleFitGateAction('rolefit');
      })
      .catch(() => setRoleFitGateAction('rolefit'));
  }, []);

  const reverifyRoleFit = useCallback(() => {
    clearAccessUnlocked('rolefit');
    setRoleFitOpen(false);
    setRoleFitGateError('Please verify your email to continue. Your job description is kept.');
    setRoleFitGateAction('rolefit');
  }, []);

  // Public `#architecture` / `#security` deep links for the portfolio architecture map
  useEffect(() => {
    const syncSecurityHash = () => {
      const id = window.location.hash.replace(/^#/, '').split('?')[0];
      if (id === 'security' || id === 'architecture') {
        requestArchitectureAccess();
      } else {
        setSecurityOpen(false);
        setArchitectureGateAction(null);
      }
    };
    syncSecurityHash();
    window.addEventListener('hashchange', syncSecurityHash);
    return () => window.removeEventListener('hashchange', syncSecurityHash);
  }, [requestArchitectureAccess]);

  // Restore / follow `#owner/<section>` deep links once auth is ready
  useEffect(() => {
    if (!authReady) return;
    const applyHash = () => {
      const parsed = parseOwnerConsoleHash(window.location.hash);
      if (parsed.open && isOwner) {
        setOwnerConsoleSection(parsed.section);
        setOwnerViewRequested(true);
      }
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, [authReady, isOwner]);

  const handleEnterOwnerConsole = useCallback(() => {
    setOwnerViewRequested(true);
    writeOwnerConsoleHash(ownerConsoleSection || 'profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [ownerConsoleSection]);

  const handleExitOwnerConsole = useCallback(() => {
    setOwnerViewRequested(false);
    writeOwnerConsoleHash(null);
  }, []);

  const setSelectedSkill = useCallback((skill: string | null) => {
    setSelectedSkillsState((prev) => {
      const next = toggleSelectedSkill(prev, skill);
      writeSkillsToUrl(next);
      return next;
    });
  }, []);

  const applySelectedSkills = useCallback((skills: string[]) => {
    const next = normalizeSelectedSkills(skills);
    setSelectedSkillsState(next);
    writeSkillsToUrl(next);
  }, []);

  // Sync browser back/forward navigation with ?skill= query parameter(s)
  useEffect(() => {
    const onPopState = () => {
      setSelectedSkillsState(readSkillsFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Smoothly scroll to Experience if visitor arrives via a ?skill=... deep link
  useEffect(() => {
    if (readSkillsFromUrl().length === 0 || window.location.hash) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById('experience');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, []);

  const features = effectivePortfolioSettings;
  const arcadeGames = useMemo(
    () => playableArcadeGames(features),
    [features.enableArcade, features.arcadeGamesEnabled, features.arcadeFeaturedGame]
  );
  const arcadeFeatured = arcadeGames.find((id) => id === features.arcadeFeaturedGame) ?? '';

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    if (!features.enableCommandPalette) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [features.enableCommandPalette]);

  // The owner's own visits must not inflate the visitor counts.
  useEffect(() => {
    if (isOwner) markOwnerDevice();
  }, [isOwner]);

  // Lightweight anonymous pageview beacon for owner SEO / funnel counters
  useEffect(() => {
    if (ownerViewActive || !features.enableSiteTelemetry || isOwnerDevice()) return;
    const first = claimFirst('pageview');
    const controller = new AbortController();
    void fetch('/api/telemetry/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'pageview', ...(first ? { first: true } : {}) }),
      signal: controller.signal,
      keepalive: true,
    })
      .then((res) => first && settleFirst('pageview', res.ok))
      .catch(() => first && settleFirst('pageview', false));
    return () => controller.abort();
  }, [ownerViewActive, features.enableSiteTelemetry]);

  const insightsRef = useRef<SiteInsightsHandle | null>(null);
  useEffect(() => {
    if (ownerViewActive || !features.enableSiteTelemetry || isOwnerDevice()) return;
    const handle = startSiteInsights();
    insightsRef.current = handle;
    return () => {
      handle.stop();
      insightsRef.current = null;
    };
  }, [ownerViewActive, features.enableSiteTelemetry]);

  useEffect(() => {
    insightsRef.current?.noteSkills(selectedSkills);
  }, [selectedSkills]);

  // Close overlays when the owner disables the underlying feature mid-session.
  useEffect(() => {
    if (!features.enableResumeStudio) setResumeOpen(false);
    if (!features.enableAnnouncements) setAnnouncementsOpen(false);
    if (!features.enableCommandPalette) setCommandPaletteOpen(false);
    if (!features.enableDigitalCard) setDigitalCardOpen(false);
    if (!features.enableRoleFit) {
      setRoleFitOpen(false);
      setRoleFitGateAction(null);
    }
    if (!features.enableTerminal) setTerminalOpen(false);
    if (!features.enablePortfolioArchitecture) {
      setSecurityOpen(false);
      setArchitectureGateAction(null);
      clearArchitectureHash();
    }
    if (!features.enableReadingModes && readingMode !== 'deep') setReadingMode('deep');
    if (!features.enableSkillFilter && selectedSkills.length > 0) {
      setSelectedSkillsState([]);
      writeSkillsToUrl([]);
    }
  }, [
    features.enableResumeStudio,
    features.enableAnnouncements,
    features.enableCommandPalette,
    features.enableDigitalCard,
    features.enableRoleFit,
    features.enableTerminal,
    features.enablePortfolioArchitecture,
    features.enableReadingModes,
    features.enableSkillFilter,
    readingMode,
    selectedSkills.length,
    clearArchitectureHash,
  ]);

  // Honor CV share deep links only when Resume Studio is enabled.
  useEffect(() => {
    if (!features.enableResumeStudio && resumeOpen && initialCvShare.shouldOpen) {
      setResumeOpen(false);
      clearCvShareQueryFromBrowser();
    }
  }, [features.enableResumeStudio, resumeOpen, initialCvShare.shouldOpen]);

  const openResume = useCallback(() => {
    if (!features.enableResumeStudio) return;
    setResumeOpen(true);
  }, [features.enableResumeStudio]);
  const openAnnouncements = useCallback(() => {
    if (!features.enableAnnouncements) return;
    setAnnouncementsOpen(true);
  }, [features.enableAnnouncements]);
  const openCommandPalette = useCallback(() => {
    if (!features.enableCommandPalette) return;
    setCommandPaletteOpen(true);
  }, [features.enableCommandPalette]);
  const openDigitalCard = useCallback(() => {
    if (!features.enableDigitalCard) return;
    setDigitalCardOpen(true);
  }, [features.enableDigitalCard]);
  const openTerminal = useCallback(() => {
    if (!features.enableTerminal) return;
    setTerminalOpen(true);
  }, [features.enableTerminal]);
  const writeArcadeHash = useCallback((game: ArcadeGameId | null | false) => {
    if (typeof window === 'undefined') return;
    const isArcadeHash = parseArcadeHash(window.location.hash).open;
    const base = `${window.location.pathname}${window.location.search}`;
    if (game === false) {
      if (isArcadeHash) window.history.replaceState({}, '', base);
      return;
    }
    window.history.replaceState({}, '', `${base}#arcade${game ? `/${game}` : ''}`);
  }, []);
  const openArcade = useCallback(
    (game: ArcadeGameId | null = null) => {
      if (arcadeGames.length === 0) return;
      // The launcher is not mounted while the owner console is open, so leave the console first.
      if (ownerViewActive) {
        setOwnerViewRequested(false);
        writeOwnerConsoleHash(null);
      }
      const target = game && arcadeGames.includes(game) ? game : null;
      setArcade({ open: true, game: target });
      writeArcadeHash(target);
      insightsRef.current?.noteArcade({ type: 'open' });
    },
    [arcadeGames, ownerViewActive, writeArcadeHash]
  );
  const selectArcadeGame = useCallback(
    (game: ArcadeGameId | null) => {
      setArcade({ open: true, game });
      writeArcadeHash(game);
    },
    [writeArcadeHash]
  );
  const closeArcade = useCallback(() => {
    setArcade({ open: false, game: null });
    writeArcadeHash(false);
  }, [writeArcadeHash]);
  const onArcadeEvent = useCallback((event: ArcadeEvent) => insightsRef.current?.noteArcade(event), []);

  // #arcade and #arcade/<game> links (shared or typed) open the arcade when it is on.
  useEffect(() => {
    const onHash = () => {
      const parsed = parseArcadeHash(window.location.hash);
      if (parsed.open) setArcade(parsed);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const openSecurity = useCallback(() => {
    requestArchitectureAccess({ setHash: true });
  }, [requestArchitectureAccess]);
  const closeSecurity = useCallback(() => {
    setSecurityOpen(false);
    if (typeof window !== 'undefined') {
      const id = window.location.hash.replace(/^#/, '').split('?')[0];
      if (id === 'security' || id === 'architecture') {
        window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
      }
    }
  }, []);
  const skillSelect = features.enableSkillFilter ? setSelectedSkill : () => {};
  const skillApply = features.enableSkillFilter ? applySelectedSkills : () => {};
  const activeSkills = features.enableSkillFilter ? selectedSkills : [];
  const activeReadingMode = features.enableReadingModes ? readingMode : 'deep';
  const changeReadingMode = features.enableReadingModes ? setReadingMode : undefined;

  const festive = useActiveFestival(!ownerViewActive);

  const handleFocusCompany = useCallback((companyName: string) => {
    setFocusedCompany((prev) => ({ name: companyName, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen print:min-h-0">
        {/* Portfolio chrome follows site theme; ResumeModal stays outside so CV export keeps its own dark/light toggle */}
        <div
          className={`site-theme isolate min-h-screen min-w-0 w-full overflow-x-clip bg-[#06080d] text-slate-200 transition-colors duration-300 ${
            festive.id && festive.effectsOn ? 'festive-on' : ''
          } ${festive.bannerVisible ? 'festive-banner-on' : ''}`}
        >
          {festive.id && festive.effectsOn && <FestiveBackdrop id={festive.id} />}
          <div className={resumeOpen ? 'print:hidden' : ''}>
            <div className="sticky top-0 z-40 print:hidden">
              <FestiveBanner active={festive} />
              {/* Navbar + menus must stack above the maintenance strip; otherwise the
                  banner paints over Appearance/dropdowns (same sticky context, later DOM). */}
              <div className="relative z-[55]">
                <Navbar
                  onOpenResume={openResume}
                  onOpenAnnouncements={openAnnouncements}
                  onOpenCommandPalette={openCommandPalette}
                  onOpenTerminal={openTerminal}
                  onOpenArcade={arcadeGames.length > 0 ? () => openArcade() : undefined}
                  ownerViewActive={ownerViewActive}
                  onEnterOwnerConsole={handleEnterOwnerConsole}
                  onExitOwnerConsole={handleExitOwnerConsole}
                  festiveControl={festive.id ? <FestiveNavToggle active={festive} /> : undefined}
                />
              </div>

              {!ownerViewActive && features.maintenanceMode && (
                <div
                  role="status"
                  className={`relative z-40 border-b backdrop-blur-md ${
                    features.incidentMode
                      ? 'border-rose-500/40 bg-rose-950/85 text-rose-100'
                      : 'border-amber-500/35 bg-amber-950/85 text-amber-200'
                  }`}
                >
                  <div className="page-shell py-2.5 flex flex-wrap items-center justify-center sm:justify-between gap-2 text-xs font-mono">
                    <div className="flex items-center gap-2 min-w-0">
                      <Wrench className="w-3.5 h-3.5 shrink-0" />
                      <span className="leading-snug">{features.maintenanceMessage}</span>
                    </div>
                    <span
                      className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border shrink-0 ${
                        features.incidentMode
                          ? 'border-rose-500/50 bg-rose-950/70 text-rose-200'
                          : 'border-amber-500/40 bg-amber-950/60 text-amber-300'
                      }`}
                    >
                      {features.incidentMode ? 'Incident Mode' : 'Maintenance Notice'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {ownerViewActive ? (
              // The owner console is English-only: keep it LTR even when a visitor locale is RTL.
              <div dir="ltr" lang="en" translate="no" className="contents">
                <Suspense fallback={<WindowLoading />}>
                  <OwnerConsolePage
                    onBackToPortfolio={handleExitOwnerConsole}
                    onOpenResume={openResume}
                    initialSection={ownerConsoleSection}
                  />
                </Suspense>
              </div>
            ) : (
              <>
                <main>
                  <Hero
                    onOpenResume={features.enableResumeStudio ? openResume : undefined}
                    onOpenDigitalCard={features.enableDigitalCard ? openDigitalCard : undefined}
                    onOpenRoleFit={features.enableRoleFit ? openRoleFit : undefined}
                    onApplySkills={features.enableSkillFilter ? skillApply : undefined}
                    readingMode={activeReadingMode}
                    onChangeReadingMode={changeReadingMode}
                  />
                  <Philosophy readingMode={activeReadingMode} />
                  <Experience
                    selectedSkills={activeSkills}
                    onSelectSkill={skillSelect}
                    onApplySkills={skillApply}
                    focusedCompany={focusedCompany}
                    readingMode={activeReadingMode}
                  />
                  <CaseStudies
                    readingMode={activeReadingMode}
                    requestAccess={requestCaseStudyAccess}
                  />
                  <Skills
                    selectedSkills={activeSkills}
                    onSelectSkill={skillSelect}
                    onApplySkills={skillApply}
                    readingMode={activeReadingMode}
                  />
                  <Certifications
                    selectedSkills={activeSkills}
                    onSelectSkill={skillSelect}
                    onSelectCertification={(cert) => setSelectedCert(cert)}
                    readingMode={activeReadingMode}
                  />
                  <Awards readingMode={activeReadingMode} />
                  <Education readingMode={activeReadingMode} />
                  <ArcadeSection
                    games={arcadeGames}
                    featured={arcadeFeatured}
                    onOpen={openArcade}
                    showRecords={features.showArcadeRecords && !features.incidentMode}
                  />
                  <Contact
                    onOpenBookingGate={openBookingGate}
                    onOpenDigitalCard={
                      features.enableDigitalCard ? openDigitalCard : undefined
                    }
                  />
                </main>

                <Footer
                  onOpenDigitalCard={features.enableDigitalCard ? openDigitalCard : undefined}
                  onOpenTerminal={features.enableTerminal ? openTerminal : undefined}
                  onOpenSecurity={
                    features.enablePortfolioArchitecture ? openSecurity : undefined
                  }
                />
              </>
            )}
          </div>

          {!ownerViewActive && (
            <>
              {features.enableScrollHud && <DesktopScrollRail />}
              {features.enableScrollHud && (
                <UnifiedScrollHud
                  readingMode={activeReadingMode}
                  onChangeReadingMode={changeReadingMode || (() => {})}
                  onOpenCommandPalette={openCommandPalette}
                />
              )}
              {features.enablePortfolioChat && <ChatWidget />}
            </>
          )}
        </div>

        {/* Outside site-theme so light remapping cannot wash out dark chrome.
            site-overlay still receives accent remaps (amber/cyan) site-wide. */}
        <div className="site-overlay">
          <OwnerSessionGuard />
          <CredentialModal
            certification={selectedCert}
            onClose={() => setSelectedCert(null)}
          />

          {features.enableAnnouncements && (
            <AnnouncementsModal
              isOpen={announcementsOpen}
              onClose={() => setAnnouncementsOpen(false)}
              onOpenOwnerConsole={handleEnterOwnerConsole}
            />
          )}

          {features.enableCommandPalette && (
            <CommandPalette
              isOpen={commandPaletteOpen}
              onClose={() => setCommandPaletteOpen(false)}
              onSelectSkill={skillSelect}
              onSelectCertification={(cert) => setSelectedCert(cert)}
              onFocusCompany={handleFocusCompany}
              onOpenResume={openResume}
              onOpenAnnouncements={openAnnouncements}
              onOpenDigitalCard={openDigitalCard}
              onOpenBookingGate={openBookingGate}
              onOpenRoleFit={features.enableRoleFit ? openRoleFit : undefined}
              onOpenTerminal={openTerminal}
              arcadeGames={arcadeGames}
              onOpenArcade={openArcade}
              onOpenOwnerConsole={handleEnterOwnerConsole}
            />
          )}

          {features.enableTerminal && (
            <OpenedOnce open={terminalOpen}>
              <EngineeringTerminal
                isOpen={terminalOpen}
                onClose={() => setTerminalOpen(false)}
                onOpenResume={openResume}
                onOpenDigitalCard={openDigitalCard}
              />
            </OpenedOnce>
          )}

          {features.enableRoleFit && (
            <OpenedOnce open={roleFitOpen}>
              <RoleFitModal
                isOpen={roleFitOpen}
                onClose={closeRoleFit}
                onAccessExpired={reverifyRoleFit}
                onBookCall={
                  resolveBookingAccess(features)
                    ? () => {
                        const access = resolveBookingAccess(features);
                        setRoleFitOpen(false);
                        if (!access) return;
                        if (access.mode === 'gated') {
                          openBookingGate();
                          return;
                        }
                        trackEngagement('booking_click');
                        window.open(access.href, '_blank', 'noopener,noreferrer');
                      }
                    : undefined
                }
              />
            </OpenedOnce>
          )}

          {features.enableDigitalCard && (
            <OpenedOnce open={digitalCardOpen}>
              <DigitalCardModal
                isOpen={digitalCardOpen}
                onClose={() => setDigitalCardOpen(false)}
              />
            </OpenedOnce>
          )}

          {features.enableResumeStudio && (
            <OpenedOnce open={resumeOpen}>
              <ResumeModal
                isOpen={resumeOpen}
                initialShareConfig={initialCvShare}
                onClose={() => {
                  setResumeOpen(false);
                  clearCvShareQueryFromBrowser();
                }}
              />
            </OpenedOnce>
          )}

          <AccessGateModal
            action={architectureGateAction}
            formatLabel="Portfolio Architecture"
            onClose={() => {
              setArchitectureGateAction(null);
              clearArchitectureHash();
            }}
            onVerified={() => {
              setArchitectureGateAction(null);
              confirmArchitectureOpen();
            }}
          />

          <AccessGateModal
            action={caseStudyGateAction}
            formatLabel="Case Studies"
            onClose={() => {
              pendingCaseStudyOpenRef.current = null;
              setCaseStudyGateAction(null);
            }}
            onVerified={() => {
              const open = pendingCaseStudyOpenRef.current;
              pendingCaseStudyOpenRef.current = null;
              setCaseStudyGateAction(null);
              open?.();
            }}
          />

          <AccessGateModal
            key={roleFitGateError ? 'rolefit-again' : 'rolefit'}
            action={roleFitGateAction}
            formatLabel="Role Fit Check"
            initialError={roleFitGateError}
            onClose={() => setRoleFitGateAction(null)}
            onVerified={() => {
              setRoleFitGateAction(null);
              setRoleFitGateError(null);
              setRoleFitOpen(true);
            }}
          />

          <BookingGate
            open={bookingGateOpen && effectivePortfolioSettings.enableBooking}
            onClose={closeBookingGate}
          />

          <OpenedOnce open={securityOpen}>
            <SecurityArchitectureModal open={securityOpen} onClose={closeSecurity} />
          </OpenedOnce>

          {arcade.open && arcadeGames.length > 0 && !ownerViewActive && (
            <Suspense fallback={null}>
              <ArcadeLauncher
                open
                games={arcadeGames}
                featured={arcadeFeatured}
                game={arcade.game}
                onSelectGame={selectArcadeGame}
                onClose={closeArcade}
                onEvent={onArcadeEvent}
                showRecords={features.showArcadeRecords && !features.incidentMode}
              />
            </Suspense>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
