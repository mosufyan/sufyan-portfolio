import { Linkedin } from './icons/Linkedin';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Briefcase,
  Compass,
  CornerDownLeft,
  Cpu,
  Download,
  ExternalLink,
  GraduationCap,
  Mail,
  Megaphone,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  Gamepad2,
  Trophy,
  X
} from 'lucide-react';
import { ARCADE_GAME_LABELS, type ArcadeGameId } from '../arcade/catalog';
import { downloadVCard } from '../utils/vcard';
import { resolveBookingAccess } from '../utils/booking';
import { trackEngagement } from '../utils/engagementTelemetry';
import { AnimatePresence, motion } from 'motion/react';
import { useModalPlacement } from '../hooks/useModalPlacement';
import { Certification, PERSONAL_INFO } from '../data/portfolioData';
import { usePortfolioContent } from '../contexts/PortfolioContentContext';
import { useTheme } from '../theme/ThemeProvider';
import { useFirebase } from '../contexts/FirebaseContext';
import { visibleCaseStudies } from '../data/caseStudies';
import ModalHeaderScan from './ModalHeaderScan';
import { EASE_OUT_EXPO } from './MotionPrimitives';
import { useI18n } from '../i18n/I18nProvider';
import { en } from '../i18n/messages/en';
import type { MessageKey } from '../i18n/translate';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSkill: (skill: string | null) => void;
  onSelectCertification: (cert: Certification) => void;
  onFocusCompany: (company: string) => void;
  onOpenResume: () => void;
  onOpenAnnouncements: () => void;
  onOpenDigitalCard?: () => void;
  onOpenBookingGate?: () => void;
  onOpenRoleFit?: () => void;
  onOpenTerminal?: () => void;
  /** Playable arcade games, featured first; empty when the arcade is off. */
  arcadeGames?: ArcadeGameId[];
  onOpenArcade?: (game: ArcadeGameId | null) => void;
  onOpenOwnerConsole?: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Actions' | 'Sections' | 'Skills' | 'Experience' | 'Certifications' | 'Honors';
  title: string;
  subtitle: string;
  keywords: string;
  action: () => void;
}

export default function CommandPalette({
  isOpen,
  onClose,
  onSelectSkill,
  onSelectCertification,
  onFocusCompany,
  onOpenResume,
  onOpenAnnouncements,
  onOpenDigitalCard,
  onOpenBookingGate,
  onOpenRoleFit,
  onOpenTerminal,
  arcadeGames = [],
  onOpenArcade,
  onOpenOwnerConsole,
}: CommandPaletteProps) {
  const { t } = useI18n();
  const { isLight } = useTheme();
  const { isOwner, effectivePortfolioSettings } = useFirebase();
  const {
    awards: AWARDS,
    certifications: CERTIFICATIONS,
    recommendations: LINKEDIN_RECOMMENDATIONS,
    disciplines: TECHNICAL_DISCIPLINES,
    workExperience: WORK_EXPERIENCE,
  } = usePortfolioContent();
  const bookingAccess = resolveBookingAccess(effectivePortfolioSettings);
  const bookingEnabled = bookingAccess !== null;
  const bookingLink = bookingAccess?.mode === 'link' ? bookingAccess.href : null;
  const alignClass = useModalPlacement(isOpen);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const jumpToSection = (id: string) => {
    onClose();
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [
      {
        id: 'act-cv',
        group: 'Actions',
        title: 'Download, Print, or Copy ATS Official CV',
        subtitle: 'Open executive CV preview, PDF, Light Paper print & ATS text',
        keywords: 'resume pdf print download cv ats plain text light paper',
        action: () => {
          onClose();
          onOpenResume();
        },
      },
      {
        id: 'act-vcard',
        group: 'Actions',
        title: 'Open Digital Business Card & QR Code',
        subtitle: 'Scan QR for www.mohammedsufyan.com or save contact (.vcf)',
        keywords: 'qr code business card vcard vcf contact share',
        action: () => {
          onClose();
          if (onOpenDigitalCard) {
            onOpenDigitalCard();
          } else {
            downloadVCard();
          }
        },
      },
      ...(onOpenRoleFit
        ? [
            {
              id: 'act-role-fit',
              group: 'Actions' as const,
              title: 'Does he fit your role?',
              subtitle: 'Paste a job description and see the evidence',
              keywords: 'role fit job description jd match recruiter requirements hiring',
              action: () => {
                onClose();
                onOpenRoleFit();
              },
            },
          ]
        : []),
      ...(bookingEnabled
        ? [
            {
              id: 'act-book-call',
              group: 'Actions' as const,
              title: t('palette.bookCall'),
              subtitle: t('palette.bookCallHint'),
              keywords: 'book call meeting schedule calendar interview chat slot',
              action: () => {
                onClose();
                if (!bookingLink) {
                  onOpenBookingGate?.();
                  return;
                }
                trackEngagement('booking_click');
                window.open(bookingLink, '_blank', 'noopener,noreferrer');
              },
            },
          ]
        : []),
      {
        id: 'act-announcements',
        group: 'Actions',
        title: 'View Latest Career Announcements',
        subtitle: 'Cisco Systems Inc. STO launch, Databricks & ERS awards',
        keywords: 'news updates announcements',
        action: () => {
          onClose();
          onOpenAnnouncements();
        },
      },
      {
        id: 'act-email',
        group: 'Actions',
        title: `Copy Email (${PERSONAL_INFO.email})`,
        subtitle: 'Copy direct contact email to clipboard',
        keywords: 'contact mail email copy',
        action: () => {
          navigator.clipboard?.writeText(PERSONAL_INFO.email).catch(() => {});
          onClose();
        },
      },
      {
        id: 'act-linkedin-recs',
        group: 'Actions',
        title: 'View LinkedIn Recommendations',
        subtitle: 'Open peer & manager endorsements on LinkedIn',
        keywords: 'linkedin testimonials endorsements recommendations',
        action: () => {
          const anchor = document.createElement('a');
          anchor.href = 'https://www.linkedin.com/in/mohammed-sufyan/details/recommendations/';
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';
          anchor.click();
          onClose();
        },
      },
      {
        id: 'sec-overview',
        group: 'Sections',
        title: 'Overview & Executive Summary',
        subtitle: 'Hero metrics & quick actions',
        keywords: 'home top hero overview stats',
        action: () => jumpToSection('overview'),
      },
      {
        id: 'act-terminal',
        group: 'Actions',
        title: 'Launch Interactive Terminal (sufyanctl)',
        subtitle: 'Run CLI queries for certs, career trace, awards & vCard export',
        keywords: 'terminal cli shell console sufyanctl commands',
        action: () => {
          onClose();
          onOpenTerminal?.();
        },
      },
      ...(onOpenArcade && arcadeGames.length > 0
        ? [
            {
              id: 'act-arcade',
              group: 'Actions' as const,
              title: 'Open the Arcade',
              subtitle: `${arcadeGames.length} engineering mini-games`,
              keywords: 'arcade game games play fun break',
              action: () => {
                onClose();
                onOpenArcade(null);
              },
            },
            ...arcadeGames.map((game) => ({
              id: `act-arcade-${game}`,
              group: 'Actions' as const,
              title: `Play ${ARCADE_GAME_LABELS[game].title}`,
              subtitle: ARCADE_GAME_LABELS[game].blurb,
              keywords: `arcade game play ${ARCADE_GAME_LABELS[game].title.toLowerCase()} ${game.replace(/-/g, ' ')}`,
              action: () => {
                onClose();
                onOpenArcade(game);
              },
            })),
          ]
        : []),
      ...(isOwner && onOpenOwnerConsole
        ? [
            {
              id: 'act-owner-console',
              group: 'Actions' as const,
              title: 'Open Full-Page Owner Console',
              subtitle: 'Analytics, Light/Dark PDF export, message triage, rules & site toggles',
              keywords: 'owner admin console dashboard analytics settings triage audit',
              action: () => {
                onClose();
                onOpenOwnerConsole();
              },
            },
          ]
        : []),
      {
        id: 'sec-philosophy',
        group: 'Sections',
        title: 'Personal Profile & Engineering Philosophy',
        subtitle: 'Architectural pillars & guiding creed',
        keywords: 'philosophy about creed profile',
        action: () => jumpToSection('philosophy'),
      },
      {
        id: 'sec-experience',
        group: 'Sections',
        title: 'Professional Experience & Leadership',
        subtitle: `${PERSONAL_INFO.experienceYears} years across Cisco Systems Inc., HCL America Inc./HCLTech & TCS`,
        keywords: 'experience timeline career work history',
        action: () => jumpToSection('experience'),
      },
      ...(visibleCaseStudies(effectivePortfolioSettings).length > 0
        ? [
            {
              id: 'sec-case-studies',
              group: 'Sections' as const,
              title: 'Case studies',
              subtitle: 'Generic write-ups of published security-platform work',
              keywords: 'case studies projects security platform databricks vulnerability',
              action: () => jumpToSection('case-studies'),
            },
          ]
        : []),
      {
        id: 'sec-skills',
        group: 'Sections',
        title: 'Technical Skills & Disciplines',
        subtitle: 'AI, Python, Multi-Cloud, DevOps & Zero Trust',
        keywords: 'skills tech stack disciplines',
        action: () => jumpToSection('skills'),
      },
      {
        id: 'action-clear-skills',
        group: 'Actions',
        title: 'Clear all skill filters',
        subtitle: 'Reset multi-select cross-filtering on Experience & Certifications',
        keywords: 'clear reset skill filter skills remove',
        action: () => {
          onSelectSkill(null);
          jumpToSection('skills');
        },
      },
      {
        id: 'sec-certifications',
        group: 'Sections',
        title: 'Licenses & Official Certifications',
        subtitle: `${CERTIFICATIONS.length} verified credentials across AWS, Azure, GCP & Databricks`,
        keywords: 'certifications licenses credentials',
        action: () => jumpToSection('certifications'),
      },
      {
        id: 'sec-honors',
        group: 'Sections',
        title: 'Official Recognitions & Honors',
        subtitle: `${AWARDS.length} corporate awards & ${LINKEDIN_RECOMMENDATIONS.length} LinkedIn recommendations`,
        keywords: 'awards honors recognitions',
        action: () => jumpToSection('honors'),
      },
      {
        id: 'sec-education',
        group: 'Sections',
        title: 'Education & Scholastic Honors',
        subtitle: 'B.E. Computer Science (9.5/10 CGPA)',
        keywords: 'education university degree vtu',
        action: () => jumpToSection('education'),
      },
      {
        id: 'sec-contact',
        group: 'Sections',
        title: 'Transmit Message / Contact',
        subtitle: 'Direct secure inquiry form',
        keywords: 'contact message inquiry form',
        action: () => jumpToSection('contact'),
      },
    ];

    for (const comp of WORK_EXPERIENCE) {
      for (const role of comp.roles) {
        items.push({
          id: `exp-${comp.company}-${role.role}-${role.period}`,
          group: 'Experience',
          title: `${role.role} · ${comp.company}`,
          subtitle: `${role.period} · ${role.location}`,
          keywords: `${comp.company} ${role.role} ${role.domain || ''} ${role.technologies.join(' ')}`,
          action: () => {
            onFocusCompany(comp.company);
            jumpToSection('experience');
          },
        });
      }
    }

    const seenSkills = new Set<string>();
    for (const disc of TECHNICAL_DISCIPLINES) {
      for (const tech of disc.technologies) {
        if (seenSkills.has(tech)) continue;
        seenSkills.add(tech);
        items.push({
          id: `skill-${tech}`,
          group: 'Skills',
          title: `Add skill filter: ${tech}`,
          subtitle: `${disc.title} · Multi-select cross-filter Experience & Certifications`,
          keywords: `${tech} ${disc.title}`,
          action: () => {
            onSelectSkill(tech);
            jumpToSection('experience');
          },
        });
      }
    }

    for (const cert of CERTIFICATIONS) {
      items.push({
        id: `cert-${cert.id}`,
        group: 'Certifications',
        title: cert.title,
        subtitle: `${cert.issuer} · ${cert.issueDate}`,
        keywords: `${cert.title} ${cert.issuer} ${cert.skills.join(' ')} ${cert.credentialId || ''}`,
        action: () => {
          onClose();
          onSelectCertification(cert);
        },
      });
    }

    for (const award of AWARDS) {
      items.push({
        id: `award-${award.id}`,
        group: 'Honors',
        title: award.title,
        subtitle: `${award.organization} · ${award.date}`,
        keywords: `${award.title} ${award.organization} ${award.category} ${award.description}`,
        action: () => jumpToSection('honors'),
      });
    }

    for (const rec of LINKEDIN_RECOMMENDATIONS) {
      items.push({
        id: `rec-${rec.id}`,
        group: 'Honors',
        title: `Endorsement: ${rec.author}`,
        subtitle: `${rec.role} · ${rec.relationship}`,
        keywords: `${rec.author} ${rec.role} ${rec.relationship} ${rec.quote} recommendation endorsement`,
        action: () => jumpToSection('linkedin-recommendations'),
      });
    }

    return items;
  }, [AWARDS, CERTIFICATIONS, LINKEDIN_RECOMMENDATIONS, TECHNICAL_DISCIPLINES, WORK_EXPERIENCE, t, bookingEnabled, bookingLink, isOwner, onClose, onFocusCompany, onOpenAnnouncements, onOpenBookingGate, onOpenDigitalCard, onOpenRoleFit, onOpenOwnerConsole, onOpenResume, onOpenTerminal, arcadeGames, onOpenArcade, onSelectCertification, onSelectSkill, effectivePortfolioSettings]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allItems.slice(0, 14);
    }
    const terms = q.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => {
        // Match English data plus the labels the visitor actually sees in their language.
        const sectionId = item.id.startsWith('sec-') ? item.id.slice(4) : '';
        const localized = `${t(`palette.group.${item.group}`)} ${
          sectionId && `nav.${sectionId}` in en ? t(`nav.${sectionId}` as MessageKey) : ''
        }`;
        const hay = `${item.title} ${item.subtitle} ${item.keywords} ${item.group} ${localized}`.toLowerCase();
        return terms.every((term) => hay.includes(term));
      })
      .slice(0, 20);
  }, [allItems, query, t]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const activeEl = listRef.current?.querySelector(`[data-palette-index="${activeIndex}"]`);
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredItems.length > 0 ? (prev - 1 + filteredItems.length) % filteredItems.length : 0
      );
      return;
    }
    if (e.key === 'Enter' && filteredItems[activeIndex]) {
      e.preventDefault();
      filteredItems[activeIndex].action();
    }
  };

  const getGroupIcon = (group: PaletteItem['group'], id: string) => {
    if (id === 'act-cv') return <Download className="w-4 h-4 text-cyan-400" />;
    if (id === 'act-vcard') return <QrCode className="w-4 h-4 text-cyan-400" />;
    if (id === 'act-announcements') return <Megaphone className="w-4 h-4 text-cyan-400" />;
    if (id === 'act-email') return <Mail className="w-4 h-4 text-cyan-400" />;
    if (id === 'act-linkedin-recs') return <Linkedin className="w-4 h-4 text-cyan-400" />;
    if (id === 'act-terminal') return <Terminal className="w-4 h-4 text-cyan-400" />;
    if (id.startsWith('act-arcade')) return <Gamepad2 className="w-4 h-4 text-cyan-400" />;
    switch (group) {
      case 'Actions':
        return <Sparkles className="w-4 h-4 text-cyan-400" />;
      case 'Sections':
        if (id === 'sec-philosophy') return <Compass className="w-4 h-4 text-sky-400" />;
        if (id === 'sec-education') return <GraduationCap className="w-4 h-4 text-sky-400" />;
        return <Sparkles className="w-4 h-4 text-sky-400" />;
      case 'Skills':
        return <Cpu className="w-4 h-4 text-purple-400" />;
      case 'Experience':
        return <Briefcase className="w-4 h-4 text-cyan-400" />;
      case 'Certifications':
        return <ShieldCheck className="w-4 h-4 text-emerald-400" />;
      case 'Honors':
        return <Trophy className="w-4 h-4 text-amber-400" />;
      default:
        return <Award className="w-4 h-4 text-cyan-400" />;
    }
  };

  const panel = isLight
    ? 'border-slate-200 bg-white text-slate-800 shadow-2xl shadow-slate-300/40'
    : 'border-slate-700/80 bg-[#0a0f1c] text-slate-200 shadow-2xl shadow-cyan-950/40';
  const rowActive = isLight
    ? 'bg-sky-50 border border-sky-300 text-slate-900'
    : 'bg-cyan-500/15 border border-cyan-500/40 text-white';
  const rowIdle = isLight
    ? 'border border-transparent text-slate-700 hover:bg-slate-50'
    : 'border border-transparent text-slate-300 hover:bg-slate-900/70';
  const iconBox = isLight
    ? 'bg-slate-50 border-slate-200'
    : 'bg-[#0d1424] border-slate-800';
  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const subtitleCls = isLight ? 'text-slate-600' : 'text-slate-400';
  const metaCls = isLight ? 'text-slate-600' : 'text-slate-400';
  const accent = isLight ? 'text-sky-700' : 'text-cyan-400';
  const emptyCls = isLight ? 'text-slate-500' : 'text-slate-400';
  const footer = isLight
    ? 'border-slate-200 bg-slate-50 text-slate-500'
    : 'border-slate-800/80 bg-[#070b14] text-slate-400';
  const backdrop = isLight ? 'bg-slate-900/45' : 'bg-slate-950/80';

  const modal = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className={`site-overlay fixed inset-0 z-50 flex ${alignClass} justify-center backdrop-blur-sm px-2.5 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] overflow-y-auto print:hidden ${backdrop}`}
          role="dialog"
          aria-modal="true"
          aria-label={t('palette.aria')}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className={`command-palette modal-panel-h w-full max-w-2xl 2xl:max-w-3xl rounded-2xl border overflow-hidden flex flex-col [--modal-lg-max:44rem] ${panel}`}
          >
            {/* Search bar only — always dark for brand consistency */}
            <div className="relative shrink-0 flex items-center gap-3 px-4 py-3.5 border-b border-slate-800/90 bg-[#070b14]">
              <ModalHeaderScan active={isOpen} />
              <Search className="w-4 h-4 text-cyan-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('palette.placeholder')}
                aria-label={t('palette.searchAria')}
                className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-xs font-mono text-slate-400 hover:text-white px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label={t('palette.close')}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Results list — follows site theme */}
            <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-1">
              {filteredItems.length > 0 ? (
                filteredItems.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-palette-index={idx}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.action}
                      className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                        isActive ? rowActive : rowIdle
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${iconBox}`}>
                          {getGroupIcon(item.group, item.id)}
                        </div>
                        <div className="min-w-0">
                          <div className={`text-xs sm:text-sm font-medium truncate ${titleCls}`}>
                            {item.title}
                          </div>
                          <div className={`text-[11px] font-mono truncate ${subtitleCls}`}>
                            {item.subtitle}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-[10px] font-mono uppercase tracking-wider ${metaCls}`}>
                          {t(`palette.group.${item.group}`)}
                        </span>
                        {item.id === 'act-linkedin-recs' ? (
                          <ExternalLink className={`w-3.5 h-3.5 ${accent}`} />
                        ) : (
                          isActive && <CornerDownLeft className={`w-3.5 h-3.5 ${accent}`} />
                        )}
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className={`py-10 text-center text-xs font-mono ${emptyCls}`}>
                  No matches found for &ldquo;{query}&rdquo;. Try &ldquo;AWS&rdquo;, &ldquo;Project Atlas&rdquo;, &ldquo;Databricks&rdquo;, or &ldquo;CV&rdquo;.
                </div>
              )}
            </div>

            {/* Footer Hints — follows site theme */}
            <div className={`shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t text-[11px] font-mono ${footer}`}>
              <div className="flex items-center gap-3">
                <span>{t('palette.navigate')}</span>
                <span>{t('palette.open')}</span>
                <span>{t('palette.esc')}</span>
              </div>
              <span>⌘K / Ctrl+K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modal, document.body);
}
