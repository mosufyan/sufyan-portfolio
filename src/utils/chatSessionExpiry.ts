/** Shared live-chat session expiry / gone detection for ChatWidget. */

export const CHAT_SESSION_EXPIRED_MESSAGE =
  'Your verified session expired. Please verify your email again to continue.';

export function isSessionExpiredResponse(
  status: number,
  data: { code?: string; error?: string } | null | undefined
): boolean {
  if (status === 404) return true;
  if (status !== 401) return false;
  const code = (data?.code || '').toLowerCase();
  if (code === 'session_expired') return true;
  const err = (data?.error || '').toLowerCase();
  return (
    err.includes('expired') ||
    err.includes('re-verify') ||
    err.includes('verify your email') ||
    err.includes('receipt required')
  );
}
