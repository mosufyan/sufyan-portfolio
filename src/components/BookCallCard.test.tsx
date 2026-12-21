import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import BookCallCard from './BookCallCard';

// Firebase cannot initialise with CI's blank config.
vi.mock('../contexts/FirebaseContext', () => ({ useFirebase: () => ({}) }));
vi.mock('../firebase', () => ({ db: {} }));

describe('BookCallCard', () => {
  it('links to the scheduling page in a new tab without leaking the opener', () => {
    const html = renderToStaticMarkup(<BookCallCard access={{ mode: 'link', href: 'https://cal.com/someone/30min' }} />);
    expect(html).toContain('href="https://cal.com/someone/30min"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Book a Call');
    expect(html).toContain('(opens in a new tab)');
  });

  it('is a button without any link while the OTP gate is on', () => {
    const html = renderToStaticMarkup(<BookCallCard access={{ mode: 'gated' }} />);
    expect(html).toContain('<button');
    expect(html).not.toContain('href');
    expect(html).toContain('Book a Call');
  });
});
