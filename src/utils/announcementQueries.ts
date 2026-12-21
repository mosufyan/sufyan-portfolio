import { collection, orderBy, query, where, type Firestore, type Query } from 'firebase/firestore';

/**
 * The rules compare against the server's clock and refuse the whole query if it reaches past it,
 * so ask for slightly earlier than the visitor's own clock, which may run a little fast.
 */
const CLOCK_MARGIN_MS = 60_000;

/**
 * Visitors' query for scheduled announcements whose publish time has passed.
 * Rules are not filters: every condition in isPubliclyListableAnnouncement() (firestore.rules)
 * must be guaranteed by a constraint here, including `scheduledAtMs > 0`.
 */
export function dueScheduledAnnouncementsQuery(db: Firestore, nowMs = Date.now()): Query {
  return query(
    collection(db, 'announcements'),
    where('status', '==', 'scheduled'),
    where('scheduledAtMs', '>', 0),
    where('scheduledAtMs', '<=', nowMs - CLOCK_MARGIN_MS),
    orderBy('scheduledAtMs', 'desc')
  );
}
