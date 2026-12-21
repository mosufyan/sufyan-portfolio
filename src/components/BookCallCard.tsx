import { ArrowUpRight, CalendarClock } from 'lucide-react';
import { motion } from 'motion/react';
import type { BookingAccess } from '../utils/booking';
import { trackEngagement } from '../utils/engagementTelemetry';
import { EASE_OUT_EXPO } from './MotionPrimitives';
import { useI18n } from '../i18n/I18nProvider';

interface BookCallCardProps {
  access: BookingAccess;
  /** Opens the OTP gate; used while the link is withheld. */
  onOpenGate?: () => void;
}

const CARD_CLASS =
  'w-full text-left cursor-pointer p-4 rounded-xl border border-emerald-500/30 bg-[#0d121f]/80 flex items-center justify-between gap-3 hover:border-emerald-400/60 transition-colors group';

/** Contact-section card for the owner's scheduling page: a new-tab link, or the OTP gate. */
export default function BookCallCard({ access, onOpenGate }: BookCallCardProps) {
  const { t } = useI18n();
  const content = (
    <>
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-emerald-400 shrink-0">
          <CalendarClock className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-mono uppercase text-slate-400">{t('contact.bookCall')}</div>
          <div className="text-xs sm:text-sm font-semibold text-white group-hover:text-emerald-400 transition-colors">
            {t('contact.bookCallSlot')}
          </div>
        </div>
      </div>
      <ArrowUpRight
        className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
        aria-hidden="true"
      />
    </>
  );
  const motionProps = {
    whileHover: { x: 4 },
    transition: { duration: 0.2, ease: EASE_OUT_EXPO },
    'data-testid': 'contact-book-call',
    className: CARD_CLASS,
  };
  if (access.mode === 'gated') {
    return (
      <motion.button type="button" aria-haspopup="dialog" onClick={onOpenGate} {...motionProps}>
        {content}
      </motion.button>
    );
  }
  return (
    <motion.a
      href={access.href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackEngagement('booking_click')}
      {...motionProps}
    >
      {content}
      <span className="sr-only">{t('contact.opensNewTab')}</span>
    </motion.a>
  );
}
