import { BOOKING_URL_MAX_LENGTH, bookingUrlError } from '../utils/booking';

interface BookingLinkFieldProps {
  value: string;
  /** Whether the Book a Call switch is on (drives the "hidden until saved" hint). */
  enabled: boolean;
  onChange: (value: string) => void;
  isLight: boolean;
  className: string;
  inputClassName: string;
  mutedClassName: string;
}

/** Site Controls field for the public "Book a Call" scheduling link. */
export default function BookingLinkField({
  value,
  enabled,
  onChange,
  isLight,
  className,
  inputClassName,
  mutedClassName,
}: BookingLinkFieldProps) {
  const error = bookingUrlError(value);
  const hint =
    error ||
    (enabled && !value.trim()
      ? 'Book a Call is on, but stays hidden until a link is saved.'
      : 'Visitors open this link in a new tab. Clicks are counted in Owner KPIs.');

  return (
    <div className={className}>
      <label
        htmlFor="site-controls-booking-url"
        className={`block text-[10px] font-mono uppercase ${mutedClassName}`}
      >
        Booking Link (Cal.com, Calendly, Google Calendar, …)
      </label>
      <input
        id="site-controls-booking-url"
        type="url"
        inputMode="url"
        maxLength={BOOKING_URL_MAX_LENGTH}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://cal.com/your-name/30min"
        aria-invalid={Boolean(error)}
        aria-describedby="site-controls-booking-url-hint"
        className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputClassName}`}
      />
      <p
        id="site-controls-booking-url-hint"
        className={`text-[11px] ${
          error ? (isLight ? 'text-rose-700' : 'text-rose-300') : mutedClassName
        }`}
      >
        {hint}
      </p>
    </div>
  );
}
