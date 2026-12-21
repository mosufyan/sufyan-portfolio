import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, CalendarClock, Loader2, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useModalPlacement } from '../hooks/useModalPlacement';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { clearAccessUnlocked, getSessionReceipt, isAccessUnlocked } from '../utils/accessReceipts';
import { normalizeBookingUrl } from '../utils/booking';
import { trackEngagement } from '../utils/engagementTelemetry';
import AccessGateModal from './AccessGateModal';

interface BookingGateProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Email-OTP gate in front of the scheduling link. The server returns the link only for a verified
 * receipt; the visitor then clicks through, because browsers block a new tab opened without a click.
 */
export default function BookingGate({ open, onClose }: BookingGateProps) {
  const { t } = useI18n();
  const { isLight } = useTheme();
  const [verified, setVerified] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const alignClass = useModalPlacement(open && verified);
  useFocusTrap(open && verified, panelRef, { onEscape: onClose });

  const loadLink = useCallback(async (signal?: AbortSignal) => {
    setError('');
    setLink('');
    try {
      const res = await fetch('/api/booking-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionReceipt: getSessionReceipt('booking') }),
        signal,
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (signal?.aborted) return;
      if (res.status === 401) {
        clearAccessUnlocked('booking');
        setGateError(data.error || 'Session verification expired. Please re-verify.');
        setVerified(false);
        return;
      }
      const url = res.ok ? normalizeBookingUrl(data.url) : '';
      if (url) setLink(url);
      else setError(data.error || 'Unable to open the booking page. Please retry.');
    } catch {
      if (!signal?.aborted) setError('Unable to open the booking page. Please retry.');
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setGateError(null);
    setVerified(isAccessUnlocked('booking'));
  }, [open]);

  useEffect(() => {
    if (!open || !verified) return;
    const controller = new AbortController();
    void loadLink(controller.signal);
    return () => controller.abort();
  }, [open, verified, loadLink]);

  return (
    <>
      <AccessGateModal
        key={gateError ?? 'gate'}
        action={open && !verified && !isAccessUnlocked('booking') ? 'booking' : null}
        formatLabel="Book a Call"
        initialError={gateError}
        onClose={onClose}
        onVerified={() => {
          setGateError(null);
          setVerified(true);
        }}
      />
      {open &&
        verified &&
        createPortal(
          <div
            onClick={onClose}
            className={`site-overlay fixed inset-0 z-[60] flex ${alignClass} justify-center p-2.5 sm:p-5 backdrop-blur-sm overflow-y-auto print:hidden ${
              isLight ? 'bg-slate-900/45' : 'bg-black/80'
            }`}
          >
            <div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="booking-ready-title"
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-2xl border shadow-2xl p-5 sm:p-6 space-y-4 ${
                isLight ? 'border-slate-200 bg-white' : 'border-slate-700 bg-[#0d121f]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CalendarClock
                    className={`w-5 h-5 shrink-0 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}
                    aria-hidden="true"
                  />
                  <h3
                    id="booking-ready-title"
                    className={`font-display font-bold text-base ${isLight ? 'text-slate-900' : 'text-white'}`}
                  >
                    {t('contact.bookCall')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close booking dialog"
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isLight ? 'text-slate-500 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p
                role="status"
                className={`text-xs sm:text-sm ${isLight ? 'text-slate-600' : 'text-slate-300'}`}
              >
                {error || 'Email verified. Choose a time on the scheduling page.'}
              </p>
              {link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="booking-open-link"
                  onClick={() => {
                    trackEngagement('booking_click', getSessionReceipt('booking'));
                    onClose();
                  }}
                  className="w-full flex items-center justify-center gap-2 py-3 px-6 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs sm:text-sm transition-colors"
                >
                  <span>{t('contact.bookCallSlot')}</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  <span className="sr-only">{t('contact.opensNewTab')}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled={!error}
                  onClick={() => void loadLink()}
                  className="w-full flex items-center justify-center gap-2 py-3 px-6 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs sm:text-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {error ? (
                    'Try again'
                  ) : (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Loading the scheduling page</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
