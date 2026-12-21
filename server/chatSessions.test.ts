import { describe, expect, it, beforeEach } from 'vitest';
import {
  appendChatMessage,
  appendChatSystemNotice,
  clearOwnerPresence,
  closeChatSession,
  createChatSession,
  getChatSession,
  getChatStats,
  isOwnerOnline,
  listChatSessions,
  publicSessionView,
  setChatSessionLocale,
  startNewChatThread,
  touchOwnerPresence,
} from './chatSessions.ts';

describe('chatSessions', () => {
  beforeEach(() => {
    // Close leftover open sessions from prior tests in-process.
    for (const s of listChatSessions()) {
      if (s.status !== 'closed') closeChatSession(s.sessionId);
    }
  });

  it('creates sessions with welcome, customer fields, and public view', () => {
    const session = createChatSession({
      visitorName: 'Alex Recruiter',
      visitorEmail: 'alex@Example.com',
      ipAddress: '203.0.113.5',
      userAgent: 'vitest',
      company: 'Cisco',
      interest: 'Principal Security',
      openingMessage: 'Interested in a Principal Security role.',
    });
    expect(session.sessionId).toMatch(/^CHAT-/);
    expect(session.visitorEmail).toBe('alex@example.com');
    expect(session.company).toBe('Cisco');
    expect(session.interest).toBe('Principal Security');
    expect(session.messages.some((m) => m.role === 'system')).toBe(true);
    expect(session.messages.some((m) => m.role === 'visitor')).toBe(true);
    const view = publicSessionView(session);
    expect(view.sessionId).toBe(session.sessionId);
    expect(view.company).toBe('Cisco');
    expect(view.messages.length).toBeGreaterThanOrEqual(2);
  });

  it('appends owner replies and closes sessions', () => {
    const session = createChatSession({
      visitorName: 'Pat',
      visitorEmail: 'pat@example.com',
      ipAddress: '198.51.100.2',
      userAgent: 'vitest',
    });
    const withMsg = appendChatMessage(session.sessionId, 'visitor', 'Are you free next week?');
    expect(withMsg?.messages.at(-1)?.role).toBe('visitor');
    const replied = appendChatMessage(session.sessionId, 'owner', 'Yes — happy to connect.');
    expect(replied?.status).toBe('active');
    const closed = closeChatSession(session.sessionId);
    expect(closed?.status).toBe('closed');
    expect(appendChatMessage(session.sessionId, 'visitor', 'more')).toBeNull();
    expect(getChatSession(session.sessionId)?.status).toBe('closed');
  });

  it('tracks owner presence and aggregate stats', () => {
    touchOwnerPresence(Date.now());
    const stats = getChatStats();
    expect(stats.ownerOnline).toBe(true);
    expect(typeof stats.botQuestions).toBe('number');
    expect(typeof stats.liveSessions).toBe('number');
    expect(stats.openSessions).toBeGreaterThanOrEqual(0);
  });

  it('stores visitor locale and bumps locale usage once per change', () => {
    const session = createChatSession({
      visitorName: 'Locale Visitor',
      visitorEmail: 'locale@example.com',
      ipAddress: '198.51.100.9',
      userAgent: 'vitest',
    });
    const before = getChatStats().localeUsage['hi-IN'] || 0;
    expect(setChatSessionLocale(session.sessionId, 'hi-IN')?.locale).toBe('hi-IN');
    expect(setChatSessionLocale(session.sessionId, 'hi-IN')?.locale).toBe('hi-IN');
    expect(getChatStats().localeUsage['hi-IN']).toBe(before + 1);
    expect(publicSessionView(getChatSession(session.sessionId)!).locale).toBe('hi-IN');
  });

  it('clears owner online immediately on explicit offline', () => {
    touchOwnerPresence(Date.now());
    expect(isOwnerOnline()).toBe(true);
    clearOwnerPresence();
    expect(isOwnerOnline()).toBe(false);
  });

  it('tags PTT/S2S channels and dedupes rapid identical captions', () => {
    const session = createChatSession({
      visitorName: 'Voice User',
      visitorEmail: 'voice@example.com',
      ipAddress: '203.0.113.40',
      userAgent: 'vitest',
    });
    appendChatMessage(session.sessionId, 'visitor', 'Tell me about Cisco', { channel: 'ptt' });
    appendChatMessage(session.sessionId, 'bot', 'Cisco tenure highlights…', { channel: 'ptt' });
    appendChatSystemNotice(session.sessionId, 'Live speech-to-speech started (5 min window).', {
      channel: 's2s',
    });
    appendChatMessage(session.sessionId, 'visitor', 'What certs?', { channel: 's2s' });
    // Identical caption within dedupe window should not double-append.
    appendChatMessage(session.sessionId, 'visitor', 'What certs?', { channel: 's2s' });
    const view = publicSessionView(getChatSession(session.sessionId)!);
    const ptt = view.messages.filter((m) => m.channel === 'ptt');
    const s2s = view.messages.filter((m) => m.channel === 's2s');
    expect(ptt.length).toBe(2);
    expect(s2s.some((m) => /speech-to-speech started/i.test(m.text))).toBe(true);
    expect(s2s.filter((m) => m.text === 'What certs?').length).toBe(1);
  });

  it('coalesces progressive S2S captions into one owner-visible bubble', () => {
    const session = createChatSession({
      visitorName: 'Live User',
      visitorEmail: 'live@example.com',
      ipAddress: '203.0.113.41',
      userAgent: 'vitest',
    });
    appendChatMessage(session.sessionId, 'visitor', 'Tell me about', { channel: 's2s' });
    appendChatMessage(session.sessionId, 'visitor', 'Tell me about multi-cloud', {
      channel: 's2s',
    });
    appendChatMessage(session.sessionId, 'bot', 'He works across', { channel: 's2s' });
    appendChatMessage(session.sessionId, 'bot', 'He works across AWS, Azure, and GCP.', {
      channel: 's2s',
    });
    const view = publicSessionView(getChatSession(session.sessionId)!);
    const s2s = view.messages.filter((m) => m.channel === 's2s');
    expect(s2s.filter((m) => m.role === 'visitor')).toHaveLength(1);
    expect(s2s.find((m) => m.role === 'visitor')?.text).toBe('Tell me about multi-cloud');
    expect(s2s.filter((m) => m.role === 'bot')).toHaveLength(1);
    expect(s2s.find((m) => m.role === 'bot')?.text).toBe(
      'He works across AWS, Azure, and GCP.'
    );
  });

  it('starts a new visitor thread while keeping prior messages for the owner', () => {
    const session = createChatSession({
      visitorName: 'Sam Visitor',
      visitorEmail: 'sam@example.com',
      ipAddress: '203.0.113.9',
      userAgent: 'vitest',
    });
    appendChatMessage(session.sessionId, 'visitor', 'What certifications does he hold?');
    appendChatMessage(session.sessionId, 'bot', 'AWS, Azure, and more.');
    const beforeCount = getChatSession(session.sessionId)?.messages.length || 0;
    const reset = startNewChatThread(session.sessionId);
    expect(reset).not.toBeNull();
    expect(reset!.messages.length).toBeGreaterThan(beforeCount);
    const visitorView = publicSessionView(reset!, { threadOnly: true });
    const ownerView = publicSessionView(reset!);
    expect(visitorView.messages.some((m) => m.text.includes('What certifications does he hold?'))).toBe(
      false
    );
    expect(visitorView.messages.some((m) => /new chat started/i.test(m.text))).toBe(true);
    expect(ownerView.messages.some((m) => m.text.includes('What certifications does he hold?'))).toBe(
      true
    );
    expect(ownerView.messages.length).toBeGreaterThan(visitorView.messages.length);
  });
});
