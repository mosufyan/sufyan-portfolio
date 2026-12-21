/**
 * Client helper for durable engagement beacons (Architecture, PWA, Digital Card).
 * Server persists via owner_metrics/site — never secrets, optional receipt for unique emails.
 */

import { findAnyLiveReceipt } from './accessReceipts';
import { claimFirst, isOwnerDevice, settleFirst } from './uniqueVisitor';

export type EngagementEventType =
  | 'architecture_view'
  | 'pwa_install'
  | 'vcf_download'
  | 'qr_download'
  | 'social_card_download'
  | 'booking_click';

/** Best-effort receipt from any unlock / live-chat surface (memory only). */
export function findAnySessionReceipt(): string | undefined {
  return findAnyLiveReceipt();
}

export function trackEngagement(
  type: EngagementEventType,
  receipt?: string | null
): void {
  if (typeof window === 'undefined' || isOwnerDevice()) return;
  const body: { type: EngagementEventType; receipt?: string; first?: true } = { type };
  const r = (receipt && receipt.trim()) || findAnySessionReceipt();
  if (r) body.receipt = r;
  const first = claimFirst(type);
  if (first) body.first = true;
  void fetch('/api/engagement/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  })
    .then((res) => first && settleFirst(type, res.ok))
    .catch(() => first && settleFirst(type, false));
}
