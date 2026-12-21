import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  CalendarClock,
  CheckCircle2,
  CircleDot,
  ClipboardCheck,
  ClipboardCopy,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { useModalPlacement } from '../hooks/useModalPlacement';
import { viteTurnstileSiteKey } from '../vitePublicEnv.ts';
import { getSessionReceipt } from '../utils/accessReceipts';
import BrandMark from './BrandMark';
import ModalHeaderScan from './ModalHeaderScan';
import { EASE_OUT_EXPO } from './MotionPrimitives';

type Status = 'met' | 'partial' | 'gap';

interface RoleFitResult {
  verdict: 'strong' | 'good' | 'partial';
  score: number;
  summary: string;
  requirements: Array<{ requirement: string; status: Status; evidence: string }>;
}

interface RoleFitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBookCall?: () => void;
  /** The server wants a fresh email code; what was pasted is kept for the retry. */
  onAccessExpired?: () => void;
}

const MIN_CHARS = 80;
const MAX_CHARS = 8000;

const SAMPLE_JD = `Senior Software Engineer — Security Data Platforms (Hybrid, San Jose)
- 10+ years of enterprise software engineering experience
- Architect multi-cloud infrastructure across AWS, Azure, and GCP
- Build security data platforms and pipelines on Databricks
- Design Zero Trust architecture and cloud governance controls
- Strong Python engineering with FastAPI, asyncio, and Django
- Run containerized services on Kubernetes with Terraform
- Build agentic AI workflows with RAG, vector databases, and LLM orchestration
- Certifications in AWS, Azure, GCP, or Databricks preferred
- Bachelor's degree in Computer Science or Engineering`;

export default function RoleFitModal({ isOpen, onClose, onBookCall, onAccessExpired }: RoleFitModalProps) {
  const { isLight } = useTheme();
  const { dir, locale } = useI18n();
  const alignClass = useModalPlacement(isOpen);
  const [jd, setJd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RoleFitResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState(() => viteTurnstileSiteKey());
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || turnstileSiteKey) return;
    fetch('/api/access-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { turnstileSiteKey?: string } | null) => {
        if (cfg?.turnstileSiteKey) setTurnstileSiteKey(cfg.turnstileSiteKey);
      })
      .catch(() => undefined);
  }, [isOpen, turnstileSiteKey]);

  useEffect(() => {
    if (!isOpen || !turnstileSiteKey || result) return;
    let cancelled = false;
    const render = () => {
      if (cancelled || !window.turnstile || !turnstileRef.current) return;
      try {
        if (widgetIdRef.current) window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
          sitekey: turnstileSiteKey,
          theme: isLight ? 'light' : 'dark',
          callback: (token: string) => setTurnstileToken(token),
          'expired-callback': () => setTurnstileToken(''),
          'error-callback': () => setTurnstileToken(''),
        });
      } catch {
        /* the form explains the missing check */
      }
    };
    if (window.turnstile) {
      render();
    } else {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]'
      );
      if (existing) {
        existing.addEventListener('load', render, { once: true });
      } else {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = render;
        document.head.appendChild(script);
      }
    }
    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          /* ignore */
        }
      }
      widgetIdRef.current = null;
      setTurnstileToken('');
    };
  }, [isOpen, turnstileSiteKey, isLight, result]);

  const trimmed = jd.trim();
  const tooShort = trimmed.length < MIN_CHARS;

  const submit = async () => {
    if (tooShort || busy) return;
    if (turnstileSiteKey && !turnstileToken) {
      setError('Please complete the quick security check first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/role-fit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobDescription: trimmed,
          locale,
          turnstileToken: turnstileToken || undefined,
          sessionReceipt: getSessionReceipt('rolefit') || undefined,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as Partial<RoleFitResult> & { error?: string };
      if (res.status === 401 && onAccessExpired) {
        onAccessExpired();
        return;
      }
      if (!res.ok || !Array.isArray(body.requirements)) {
        throw new Error(body.error || 'Unable to check the role right now. Please try again.');
      }
      setResult(body as RoleFitResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to check the role right now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const copyReport = async () => {
    if (!result) return;
    const lines = [
      `Role fit: ${result.score}%`,
      result.summary,
      '',
      ...result.requirements.map((r) => `[${r.status.toUpperCase()}] ${r.requirement} — ${r.evidence}`),
      '',
      'https://www.mohammedsufyan.com/',
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  const reset = () => {
    setResult(null);
    setError('');
  };

  const surface = isLight ? 'border-slate-200 bg-white' : 'border-slate-700/80 bg-[#080b13]';
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';
  const strong = isLight ? 'text-slate-900' : 'text-white';
  const accentText = isLight ? 'text-sky-700' : 'text-cyan-300';
  const primaryBtn = isLight
    ? 'bg-sky-600 hover:bg-sky-700 text-white'
    : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950';
  const ghostBtn = isLight
    ? 'border-slate-300 text-slate-700 hover:border-sky-400 hover:text-sky-800'
    : 'border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-100';

  const statusMeta: Record<Status, { label: string; icon: typeof CheckCircle2; cls: string }> = {
    met: {
      label: 'Matches',
      icon: CheckCircle2,
      cls: isLight ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
    },
    partial: {
      label: 'Related',
      icon: CircleDot,
      cls: isLight ? 'text-amber-800 bg-amber-50 border-amber-200' : 'text-amber-300 bg-amber-500/10 border-amber-500/30',
    },
    gap: {
      label: 'Not shown',
      icon: XCircle,
      cls: isLight ? 'text-rose-700 bg-rose-50 border-rose-200' : 'text-rose-300 bg-rose-500/10 border-rose-500/30',
    },
  };

  const verdictLabel =
    result?.verdict === 'strong' ? 'Strong fit' : result?.verdict === 'good' ? 'Good fit' : 'Partial fit';

  const modal = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Role fit check"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          dir={dir}
          className={`site-overlay fixed inset-0 z-50 flex ${alignClass} justify-center p-2.5 sm:p-5 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-black/80 backdrop-blur-md overflow-y-auto print:hidden`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            onClick={(e) => e.stopPropagation()}
            className={`modal-panel-h relative w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${surface}`}
          >
            <div className="relative shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 sm:py-3.5 border-b border-slate-800/90 bg-[#0b101b]">
              <ModalHeaderScan active={isOpen} />
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandMark size="sm" />
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-sm sm:text-base text-white">Does he fit your role?</h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    Paste a job description · evidence from the portfolio, requirement by requirement
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close role fit check"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-4">
              {!result ? (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="role-fit-jd" className={`text-xs font-semibold ${strong}`}>
                        Job description
                      </label>
                      <button
                        type="button"
                        onClick={() => setJd(SAMPLE_JD)}
                        className={`text-[11px] font-mono underline-offset-2 hover:underline cursor-pointer ${accentText}`}
                      >
                        Try a sample
                      </button>
                    </div>
                    <textarea
                      id="role-fit-jd"
                      translate="no"
                      value={jd}
                      onChange={(e) => setJd(e.target.value.slice(0, MAX_CHARS))}
                      rows={9}
                      placeholder="Paste the requirements or the whole posting…"
                      className={`w-full resize-y rounded-xl border px-3 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 ${
                        isLight
                          ? 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:ring-sky-400/50'
                          : 'border-slate-700 bg-[#0b1220] text-slate-100 placeholder:text-slate-500 focus:ring-cyan-500/40'
                      }`}
                    />
                    <div className={`flex justify-between text-[10px] font-mono ${muted}`}>
                      <span>Only compared with the published portfolio. Nothing you paste is stored.</span>
                      <span className="tabular-nums shrink-0 ps-2">
                        {trimmed.length}/{MAX_CHARS}
                      </span>
                    </div>
                  </div>

                  {turnstileSiteKey && <div ref={turnstileRef} className="min-h-[65px]" />}

                  {error && (
                    <p
                      role="alert"
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        isLight ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                      }`}
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => void submit()}
                    disabled={tooShort || busy}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${primaryBtn}`}
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    {busy ? 'Checking…' : 'Check the fit'}
                  </button>
                  {tooShort && trimmed.length > 0 && (
                    <p className={`text-[11px] ${muted}`}>Add a little more of the job description to compare.</p>
                  )}
                </>
              ) : (
                <>
                  <div className={`rounded-xl border p-3.5 sm:p-4 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#0b1220]'}`}>
                    <div className="flex flex-wrap items-center gap-3">
                      <div
                        className="relative h-14 w-14 shrink-0 rounded-full"
                        style={{
                          background: `conic-gradient(${isLight ? '#0284c7' : '#22d3ee'} ${result.score * 3.6}deg, ${
                            isLight ? '#e2e8f0' : '#1e293b'
                          } 0deg)`,
                        }}
                        aria-hidden
                      >
                        <div
                          className={`absolute inset-1.5 rounded-full flex items-center justify-center text-sm font-display font-bold tabular-nums ${
                            isLight ? 'bg-slate-50 text-slate-900' : 'bg-[#0b1220] text-white'
                          }`}
                        >
                          {result.score}%
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className={`text-base font-display font-bold ${strong}`}>{verdictLabel}</div>
                        <p className={`text-xs leading-relaxed mt-0.5 ${isLight ? 'text-slate-700' : 'text-slate-300'}`} translate="no">
                          {result.summary}
                        </p>
                      </div>
                    </div>
                  </div>

                  <ul className="space-y-2" aria-label="Requirements">
                    {result.requirements.map((r, i) => {
                      const meta = statusMeta[r.status];
                      const Icon = meta.icon;
                      return (
                        <li
                          key={`${i}-${r.requirement}`}
                          className={`rounded-xl border p-3 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className={`text-xs font-semibold leading-snug ${strong}`} translate="no">
                              {r.requirement}
                            </span>
                            <span
                              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-mono ${meta.cls}`}
                            >
                              <Icon className="w-3 h-3" />
                              {meta.label}
                            </span>
                          </div>
                          <p className={`mt-1 text-[11px] leading-relaxed ${muted}`} translate="no">
                            {r.evidence}
                          </p>
                        </li>
                      );
                    })}
                  </ul>

                  <p className={`text-[10px] ${muted}`}>
                    Generated from the public portfolio only. “Not shown” means the portfolio does not mention it, not
                    that the experience is missing.
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {onBookCall && (
                      <button
                        type="button"
                        onClick={onBookCall}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${primaryBtn}`}
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        Book a call
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void copyReport()}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs cursor-pointer ${ghostBtn}`}
                    >
                      {copied ? <ClipboardCheck className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied!' : 'Copy report'}
                    </button>
                    <button
                      type="button"
                      onClick={reset}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs cursor-pointer ${ghostBtn}`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Check another role
                    </button>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(modal, document.body);
}
