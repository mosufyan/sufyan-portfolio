import { type MouseEvent as ReactMouseEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Search,
  ShieldCheck,
  Terminal,
  Gamepad2,
  X,
} from 'lucide-react';
import {
  AnimatePresence,
  MotionValue,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/translate';
import LanguageMenu from './LanguageMenu';
import { useFirebase } from '../contexts/FirebaseContext';
import { visibleCaseStudies } from '../data/caseStudies';
import { useFitLevel } from '../hooks/useFitLevel';
import { OWNER_EMAIL } from '../utils/announcementValidation';
import { EASE_OUT_EXPO } from './MotionPrimitives';
import BrandMark from './BrandMark';
import ThemeAppearanceMenu from './ThemeAppearanceMenu';
import { toUserFacingError } from '../utils/userFacingError';

const CONSTELLATION_DOTS = 14;

function ConstellationDot({
  progress,
  threshold,
}: {
  progress: MotionValue<number>;
  threshold: number;
}) {
  const opacity = useTransform(
    progress,
    [Math.max(0, threshold - 0.04), threshold, Math.min(1, threshold + 0.12)],
    [0.12, 1, 0.28]
  );
  const scale = useTransform(
    progress,
    [Math.max(0, threshold - 0.04), threshold, Math.min(1, threshold + 0.14)],
    [0.55, 1.45, 0.8]
  );

  return (
    <motion.span
      aria-hidden="true"
      style={{ left: `${threshold * 100}%`, opacity, scale }}
      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.85)]"
    />
  );
}

function ActiveUnderline() {
  return (
    <motion.span
      layoutId="navbar-active-underline"
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-gradient-to-r from-cyan-400 to-sky-400 shadow-[0_0_10px_rgba(34,211,238,0.7)]"
    >
      <span className="absolute inset-0 rounded-full bg-cyan-300/40 blur-[3px]" />
    </motion.span>
  );
}

interface NavbarProps {
  onOpenResume: () => void;
  onOpenAnnouncements: () => void;
  onOpenCommandPalette: () => void;
  onOpenTerminal: () => void;
  /** Present only when the arcade is on and at least one game is enabled. */
  onOpenArcade?: () => void;
  ownerViewActive: boolean;
  onEnterOwnerConsole: () => void;
  onExitOwnerConsole: () => void;
  /** Festive effects switch; only passed while a festival is showing. */
  festiveControl?: ReactNode;
}

const NAV_LINKS = [
  { id: 'overview', label: 'Overview', href: '#overview' },
  { id: 'philosophy', label: 'Philosophy', href: '#philosophy' },
  { id: 'experience', label: 'Experience', href: '#experience' },
  { id: 'caseStudies', label: 'Case studies', href: '#case-studies' },
  { id: 'skills', label: 'Skills', href: '#skills' },
  { id: 'certifications', label: 'Certifications', href: '#certifications' },
  { id: 'honors', label: 'Honors', href: '#honors' },
  { id: 'education', label: 'Education', href: '#education' },
  { id: 'contact', label: 'Contact', href: '#contact' },
] as const;

export default function Navbar({
  onOpenResume,
  onOpenAnnouncements,
  onOpenCommandPalette,
  onOpenTerminal,
  onOpenArcade,
  ownerViewActive,
  onEnterOwnerConsole,
  onExitOwnerConsole,
  festiveControl,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('overview');
  const [themeWash, setThemeWash] = useState<'light' | 'dark' | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const { isLight } = useTheme();
  const { t, locale } = useI18n();
  const {
    user,
    authReady,
    isOwner,
    signInAsOwner,
    signOutOwner,
    portfolioSettings,
    effectivePortfolioSettings,
    announcements,
    cvDownloadLogs,
    contactMessageLogs,
  } = useFirebase();
  const features = effectivePortfolioSettings;
  const showCaseStudies = visibleCaseStudies(features).length > 0;
  const navLinks = useMemo(
    () => NAV_LINKS.filter((link) => link.href !== '#case-studies' || showCaseStudies),
    [showCaseStudies]
  );
  const shouldReduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  const handleThemeModeChange = (next: 'light' | 'dark') => {
    if (!shouldReduceMotion) {
      setThemeWash(next);
      window.setTimeout(() => setThemeWash(null), 520);
    }
  };

  const handleOwnerLogin = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInAsOwner();
      setMobileMenuOpen(false);
      onEnterOwnerConsole();
    } catch (err) {
      console.error('Owner sign-in failed:', err);
      const code =
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        typeof (err as { code?: unknown }).code === 'string'
          ? (err as { code: string }).code
          : '';
      const msg = toUserFacingError(err, 'Sign-in failed. Please try again.');
      const combined = `${code} ${err instanceof Error ? err.message : String(err)}`;
      const currentHost =
        typeof window !== 'undefined' ? window.location.hostname : 'this domain';

      if (combined.includes('unauthorized-domain')) {
        setAuthError(
          `This site (“${currentHost}”) isn’t authorized for sign-in yet. Ask the site owner to allow this domain in Firebase Authentication.`
        );
      } else if (
        combined.includes('popup-closed-by-user') ||
        combined.includes('cancelled-popup-request')
      ) {
        setAuthError('Sign-in popup was closed before completing.');
      } else if (combined.includes('popup-blocked')) {
        setAuthError(
          'Sign-in popup was blocked by your browser. Allow popups for this site and retry.'
        );
      } else if (combined.includes('operation-not-allowed')) {
        setAuthError(
          'Google Sign-In is not enabled in Firebase Authentication → Sign-in method.'
        );
      } else if (combined.includes('operation-not-supported-in-this-environment')) {
        setAuthError(
          'This browser blocked popup storage. Open the site in Chrome/Safari with cookies enabled and retry.'
        );
      } else if (combined.includes('network-request-failed')) {
        setAuthError(
          'Network error contacting Google Sign-In. Check your connection or ad-blocker and retry.'
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const scrollToSection = (
    e: ReactMouseEvent<HTMLAnchorElement>,
    sectionId: string,
    closeDrawer = false
  ) => {
    e.preventDefault();
    if (closeDrawer) {
      setMobileMenuOpen(false);
    }
    if (ownerViewActive) {
      onExitOwnerConsole();
      window.requestAnimationFrame(() => {
        const target = document.getElementById(sectionId);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
      return;
    }

    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    try {
      const nextHash = `#${sectionId}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${window.location.search}${nextHash}`
        );
      }
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (ownerViewActive) return;
    const sections = navLinks.map((link) => document.getElementById(link.href.slice(1))).filter(
      (el): el is HTMLElement => el !== null
    );
    if (sections.length === 0) return;

    const updateActiveOnScroll = () => {
      const scrollBottom = window.innerHeight + window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight - scrollBottom < 60) {
        setActiveSection('contact');
        return;
      }

      const offset = window.scrollY + 130;
      let current = sections[0].id;
      for (const sec of sections) {
        if (sec.offsetTop <= offset) {
          current = sec.id;
        }
      }
      setActiveSection(current);
    };

    updateActiveOnScroll();
    window.addEventListener('scroll', updateActiveOnScroll, { passive: true });
    return () => window.removeEventListener('scroll', updateActiveOnScroll);
  }, [ownerViewActive, navLinks]);

  // Close drawer when resizing up to desktop nav
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const onChange = () => {
      if (mq.matches) setMobileMenuOpen(false);
    };
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const consoleTotalCount = cvDownloadLogs.length + contactMessageLogs.length;

  // Every section link stays on one line. When long languages or the owner's extra Console button
  // leave too little room, the bar tightens step by step: buttons drop to icons (labels stay for
  // screen readers), then the links get smaller, and last the menu button takes over.
  const layoutKey = [locale, isOwner, ownerViewActive, consoleTotalCount, announcements.length].join('|');
  const { contentRef: navRef, siblingRef: actionsRef, level } = useFitLevel<HTMLElement, HTMLDivElement>(layoutKey, 3);
  const tight = level >= 1;
  const menuOnly = level >= 3;
  const labelClass = tight ? 'xl:sr-only' : '';
  const linkSizeClass =
    level === 0
      ? 'gap-2.5 2xl:gap-4 text-[13px] 2xl:text-sm'
      : level === 1
        ? 'gap-2 text-xs min-[1400px]:gap-2.5 min-[1400px]:text-[13px]'
        : 'gap-1.5 text-[11px]';

  return (
    <header className="navbar-chrome w-full border-b border-slate-800/80 bg-[#07090e]/90 backdrop-blur-md transition-all">
      <div className="page-shell flex items-center gap-2.5 sm:gap-3.5 xl:gap-5 h-14 sm:h-16 min-w-0">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            setMobileMenuOpen(false);
            if (ownerViewActive) {
              onExitOwnerConsole();
            }
            if (window.location.hash) {
              window.history.replaceState(
                {},
                '',
                `${window.location.pathname}${window.location.search}`
              );
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="group flex items-center shrink-0 text-slate-100 focus:outline-none"
          aria-label={t('nav.backToTop')}
          title={t('nav.backToTop')}
        >
          <BrandMark size="md" className="shadow-sm shadow-cyan-500/10" />
        </a>

        {/* Full desktop nav — xl+ only to avoid crush on tablets / small laptops */}
        <nav
          ref={navRef}
          data-testid="nav-links"
          className={`hidden flex-1 items-center justify-center-safe min-w-0 font-medium text-slate-400 px-1 ${
            menuOnly ? '' : 'xl:flex'
          } ${linkSizeClass}`}
        >
          {navLinks.map((link) => {
            const sectionId = link.href.slice(1);
            const isActive = !ownerViewActive && activeSection === sectionId;
            return (
              <a
                key={link.label}
                href={link.href}
                onClick={(e) => scrollToSection(e, sectionId)}
                className={`relative whitespace-nowrap py-1.5 transition-colors ${
                  isActive ? 'text-cyan-300' : 'hover:text-cyan-400'
                }`}
              >
                {t(`nav.${link.id}` as MessageKey)}
                {isActive && <ActiveUnderline />}
              </a>
            );
          })}
        </nav>

        <div
          ref={actionsRef}
          className="ms-auto flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0 xl:ps-3 xl:border-s xl:border-slate-800/70"
        >
          <LanguageMenu className="hidden xl:inline-flex" />
          {festiveControl}
          <ThemeAppearanceMenu onThemeModeChange={handleThemeModeChange} />

          {features.enableCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-700/90 bg-slate-900/70 text-xs font-mono text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors whitespace-nowrap shrink-0"
              title={t('nav.quickSearch')}
              aria-label={t('nav.openPalette')}
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden min-[2100px]:inline text-[11px] text-slate-400">⌘K</span>
            </button>
          )}

          {features.enableTerminal && (
            <button
              type="button"
              onClick={onOpenTerminal}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-700/90 bg-slate-900/70 text-xs font-mono text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors whitespace-nowrap shrink-0"
              title="Open Interactive Terminal (sufyanctl)"
              aria-label={t('nav.openTerminal')}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span className="hidden min-[2100px]:inline text-[11px] text-slate-400">CLI</span>
            </button>
          )}

          {onOpenArcade && (
            <button
              type="button"
              onClick={onOpenArcade}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap shrink-0"
              title="Play engineering mini-games"
              aria-label="Open the arcade"
              data-testid="nav-arcade"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Play</span>
            </button>
          )}

          {features.enableAnnouncements && (
            <button
              type="button"
              onClick={onOpenAnnouncements}
              className="hidden md:inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-700 bg-slate-900/60 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-600 transition-colors whitespace-nowrap shrink-0"
              title={t('nav.announcements')}
            >
              {tight && <Megaphone className="hidden xl:block w-3.5 h-3.5" />}
              <span className={`hidden min-[2100px]:inline ${labelClass}`}>{t('nav.announcements')}</span>
              <span className={`min-[2100px]:hidden ${labelClass}`}>{t('nav.news')}</span>
              {portfolioSettings.showAnnouncementsBadge && announcements.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-[10px] font-mono tabular-nums text-cyan-300">
                  {announcements.length}
                </span>
              )}
            </button>
          )}

          {/* Owner Auth / Full-Page Console Toggle */}
          {isOwner ? (
            <button
              type="button"
              onClick={ownerViewActive ? onExitOwnerConsole : onEnterOwnerConsole}
              className={`hidden sm:inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg border text-xs font-mono font-semibold transition-colors whitespace-nowrap shrink-0 ${
                ownerViewActive
                  ? 'border-cyan-400 bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                  : 'border-emerald-500/45 bg-emerald-950/35 text-emerald-300 hover:bg-emerald-900/50'
              }`}
              title={
                ownerViewActive
                  ? 'Return to Public Portfolio'
                  : 'Open Full-Page Owner Console'
              }
            >
              {ownerViewActive ? (
                <>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className={labelClass}>Portfolio</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className={labelClass}>Console</span>
                  {consoleTotalCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-[10px] tabular-nums">
                      {consoleTotalCount}
                    </span>
                  )}
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleOwnerLogin()}
              className="hidden md:inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-700/90 bg-slate-900/60 text-xs font-mono text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              title={t('nav.ownerSignIn')}
              aria-label={t('nav.ownerSignIn')}
            >
              {authBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span className="hidden min-[2100px]:inline">{t('nav.owner')}</span>
            </button>
          )}

          {features.enableResumeStudio && (
            <button
              type="button"
              onClick={onOpenResume}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-cyan-500/40 bg-cyan-950/30 hover:bg-cyan-900/50 text-xs font-semibold text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className={`hidden min-[2100px]:inline ${labelClass}`}>{t('nav.downloadCv')}</span>
              <span className={`min-[2100px]:hidden ${labelClass}`}>CV</span>
            </button>
          )}

          <a
            href="#contact"
            onClick={(e) => scrollToSection(e, 'contact')}
            className="hidden sm:inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
          >
            <Mail className="w-3.5 h-3.5" />
            <span className={`hidden min-[2100px]:inline ${labelClass}`}>{t('nav.getInTouch')}</span>
            <span className={`min-[2100px]:hidden ${labelClass}`}>{t('nav.contact')}</span>
          </a>

          {/* Phone / tablet / laptop-below-xl controls */}
          <div className={`flex items-center gap-1.5 sm:gap-2 shrink-0 ${menuOnly ? '' : 'xl:hidden'}`}>
            <ThemeAppearanceMenu compact onThemeModeChange={handleThemeModeChange} />
            {features.enableCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="sm:hidden inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-700/90 bg-slate-900/70 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors"
                aria-label={t('nav.openSearch')}
              >
                <Search className="w-4 h-4" />
              </button>
            )}
            {features.enableResumeStudio && (
              <button
                type="button"
                onClick={onOpenResume}
                className="sm:hidden inline-flex items-center justify-center h-9 px-3 rounded-lg border border-cyan-500/40 text-xs font-semibold text-cyan-300 bg-cyan-950/40 hover:bg-cyan-900/50 transition-colors"
              >
                CV
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors focus:outline-none"
              data-testid="nav-menu-button"
              aria-label={t('nav.toggleMenu')}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Non-owner or Firebase Auth diagnostic banner */}
      <AnimatePresence>
        {(authError || (authReady && user && !isOwner)) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="border-t border-amber-500/35 bg-amber-950/40 text-amber-200 overflow-hidden"
          >
            <div className="page-shell py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="leading-snug">
                {authError
                  ? authError
                  : `Signed in as ${user?.email}. Owner Console access is restricted to ${OWNER_EMAIL}.`}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {authReady && user && !isOwner && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleOwnerLogin()}
                      className="px-2.5 py-1 rounded border border-current/35 hover:opacity-80 cursor-pointer"
                    >
                      Switch Account
                    </button>
                    <button
                      type="button"
                      onClick={() => void signOutOwner()}
                      className="px-2.5 py-1 rounded border border-current/35 hover:opacity-80 cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </>
                )}
                {authError && (
                  <button
                    type="button"
                    onClick={() => setAuthError(null)}
                    aria-label="Dismiss auth notice"
                    className="p-1 rounded hover:bg-amber-900/40 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className={`${menuOnly ? '' : 'xl:hidden'} absolute top-full inset-x-0 z-50 overflow-hidden border-b border-slate-800 bg-[#07090e] shadow-2xl`}
          >
            <div className="page-shell pt-2 pb-4 space-y-2 max-h-[calc(100dvh-var(--site-chrome-offset))] overflow-y-auto overscroll-contain">
              <LanguageMenu variant="full" className="mt-2" />
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 py-2">
                {navLinks.map((link) => {
                  const sectionId = link.href.slice(1);
                  const isActive = !ownerViewActive && activeSection === sectionId;
                  return (
                    <a
                      key={link.label}
                      href={link.href}
                      onClick={(e) => scrollToSection(e, sectionId, true)}
                      className={`px-3 py-2.5 text-xs font-medium rounded-md transition-colors ${
                        isActive
                          ? 'text-cyan-300 bg-cyan-950/40 border border-cyan-500/30'
                          : 'text-slate-300 hover:bg-slate-800/80 border border-transparent'
                      }`}
                    >
                      {t(`nav.${link.id}` as MessageKey)}
                    </a>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
                {isOwner ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        if (ownerViewActive) {
                          onExitOwnerConsole();
                        } else {
                          onEnterOwnerConsole();
                        }
                      }}
                      className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border border-emerald-500/45 bg-emerald-950/35 text-xs font-mono font-semibold text-emerald-300"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {ownerViewActive
                          ? 'Return to Public Portfolio'
                          : `Open Owner Console (${consoleTotalCount})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onExitOwnerConsole();
                        void signOutOwner();
                      }}
                      className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-md border border-rose-500/35 bg-rose-950/30 text-xs font-mono text-rose-300"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{t('nav.signOut')}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleOwnerLogin()}
                    className="md:hidden w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border border-slate-700 bg-slate-900/60 text-xs font-mono text-slate-200 disabled:opacity-60"
                  >
                    {authBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    <span>{t('nav.ownerLogin')}</span>
                  </button>
                )}

                <div className="sm:hidden flex flex-col gap-2">
                  {onOpenArcade && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenArcade();
                      }}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 text-xs font-semibold text-cyan-300"
                      data-testid="nav-arcade-mobile"
                    >
                      <Gamepad2 className="w-3.5 h-3.5" />
                      Play a game
                    </button>
                  )}
                  {features.enableTerminal && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenTerminal();
                      }}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border border-slate-700 bg-slate-900/60 text-xs font-mono text-cyan-300"
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      Terminal (sufyanctl)
                    </button>
                  )}
                  {features.enableAnnouncements && (
                    <button
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenAnnouncements();
                      }}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border border-slate-700 bg-slate-900/60 text-xs font-medium text-slate-300"
                    >
                      <span>{t('nav.announcements')}</span>
                      {portfolioSettings.showAnnouncementsBadge && announcements.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-[10px] font-mono tabular-nums text-cyan-300">
                          {announcements.length}
                        </span>
                      )}
                    </button>
                  )}
                  {features.enableResumeStudio && (
                    <button
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenResume();
                      }}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-md bg-cyan-950/50 border border-cyan-500/40 text-xs font-semibold text-cyan-300"
                    >
                      <Download className="w-4 h-4" /> {t('nav.downloadExecutiveCv')}
                    </button>
                  )}
                  <a
                    href="#contact"
                    onClick={(e) => scrollToSection(e, 'contact', true)}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-md bg-cyan-500 text-xs font-semibold text-slate-950"
                  >
                    <Mail className="w-4 h-4" /> {t('nav.contactMohammed')}
                  </a>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scroll progress + constellation dots */}
      <div className="relative h-[3px] w-full bg-slate-800/40 overflow-visible">
        <motion.div
          style={{ scaleX }}
          className="absolute inset-y-0 left-0 w-full origin-left bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-500"
        />
        {!shouldReduceMotion && (
          <div className="pointer-events-none absolute inset-0">
            {Array.from({ length: CONSTELLATION_DOTS }, (_, i) => {
              const threshold = i / (CONSTELLATION_DOTS - 1);
              return (
                <ConstellationDot
                  key={i}
                  progress={scrollYProgress}
                  threshold={threshold}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Theme toggle ambient wash */}
      <AnimatePresence>
        {themeWash && (
          <motion.div
            key={themeWash}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.55, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
            className="pointer-events-none fixed inset-0 z-[45]"
            style={{
              background:
                themeWash === 'light'
                  ? 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(251,191,36,0.28), transparent 70%)'
                  : 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(34,211,238,0.22), transparent 70%)',
            }}
          />
        )}
      </AnimatePresence>
    </header>
  );
}
