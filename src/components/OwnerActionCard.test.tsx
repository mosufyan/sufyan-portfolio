import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import OwnerActionCard from './OwnerActionCard';

it('shows a red card without JSON for a high-risk change', () => {
  const props = {
    action: { actionId: 'a', area: 'settings', op: 'settings.patch', summary: '', before: { requireOtpForCv: true }, after: { requireOtpForCv: false }, risk: 'high', expiresAtMs: 0, actorUid: 'o' },
    isLight: false,
    busy: false,
    onConfirm: () => undefined,
    onCancel: () => undefined,
  };
  const html = renderToStaticMarkup(<OwnerActionCard {...(props as unknown as Parameters<typeof OwnerActionCard>[0])} />);
  expect(html).toContain('data-risk="high"');
  expect(html).toContain('Confirm');
  expect(html).not.toMatch(/requireOtpForCv|\{&quot;/);
});
