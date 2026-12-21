import { describe, expect, it, vi } from 'vitest';
import { primaryOwnerAssistantToolContext } from './ownerAssistantTestContext.ts';
import { executeOwnerAssistantTool } from './ownerAssistantTools.ts';
import { sanitizeOwnerAssistantHistory } from './ownerAssistantLlm.ts';
import { searchContactMessages } from './ownerAssistantOps.ts';

const inquiry = (messageId: string, senderName: string, triageStatus: string, createdAtMs: number) =>
  ({
    messageId,
    senderName,
    senderEmail: `${senderName.split(' ')[0].toLowerCase()}@example.com`,
    subject: 'Platform role',
    message: 'Are you free for a call on Tuesday?',
    triageStatus,
    ownerNote: '',
    createdAtMs,
    createdAtIso: new Date(createdAtMs).toISOString(),
  }) as never;

const inquiries = [
  inquiry('m3', 'Priya Nair', 'replied', 3000),
  inquiry('m2', 'Alex Morgan', 'new', 2000),
  inquiry('m1', 'Alex Stone', 'new', 1000),
];
const chats = [
  { sessionId: 'chat-1', status: 'active', visitorName: 'Sam Lee', visitorEmail: 'sam@example.com', updatedAtMs: 1, messages: [{ role: 'visitor', text: 'Is Thursday possible?' }] },
  { sessionId: 'chat-2', status: 'closed', visitorName: 'Kim Park', visitorEmail: 'kim@example.com', updatedAtMs: 2, messages: [] },
];

const context = (writeReplyText = vi.fn(async (_input: { system: string; user: string }): Promise<string | null> => 'Hi, Tuesday works.')) =>
  primaryOwnerAssistantToolContext({
    writeReplyText,
    messagesSearch: async (args: Record<string, unknown>) => searchContactMessages(inquiries, args),
    messagesGet: async (id: string) => {
      const item = (inquiries as Array<{ messageId: string }>).find((m) => m.messageId === id);
      return item ? { ok: true as const, item: item as never } : { ok: false as const, error: 'Inquiry not found.' };
    },
    chatListSessions: async () => ({ stats: {}, sessions: chats }),
    chatGetTranscript: async (id: string) => {
      const session = chats.find((c) => c.sessionId === id);
      return session ? { ok: true as const, session } : { ok: false as const, error: 'Chat session not found.' };
    },
  });

const read = async (name: string, args: Record<string, unknown>, ctx = context()) => {
  const result = await executeOwnerAssistantTool(name, args, ctx);
  if (!result.ok || result.kind !== 'read') throw new Error(JSON.stringify(result));
  return result.data as Record<string, unknown>;
};

describe('drafting replies', () => {
  it('writes the draft from the inquiry and the owner’s wishes', async () => {
    const write = vi.fn(async (_input: { system: string; user: string }): Promise<string | null> => 'Hi Priya, yes.');
    const draft = await read('messages.draftOwnerReply', { messageId: 'Priya', instructions: 'Say yes' }, context(write));
    expect(draft).toMatchObject({ messageId: 'm3', body: 'Hi Priya, yes.' });
    expect(write.mock.calls[0][0].user).toContain('Are you free for a call on Tuesday?');
    expect(write.mock.calls[0][0].user).toContain('Say yes');
  });

  it('falls back to a standard reply, and says so, when no AI answers', async () => {
    const draft = await read('messages.draftOwnerReply', { messageId: 'm3' }, context(vi.fn(async () => null)));
    expect(draft.body).toBeTruthy();
    expect(draft.note).toMatch(/unavailable/);
  });

  it.each([
    ['latest', 'm3'],
    ['the latest unreplied inquiry', 'm2'],
    ['priya@example.com', 'm3'],
    ['latest message from Alex Morgan', 'm2'],
  ])('finds an inquiry by "%s"', async (messageId, expected) => {
    expect(await read('messages.get', { messageId })).toMatchObject({ messageId: expected });
  });

  it('asks which one when several people match', async () => {
    const result = await executeOwnerAssistantTool('messages.draftOwnerReply', { messageId: 'Alex' }, context());
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/Several match.*m2.*m1/) });
  });

  it('drafts a chat reply, then sends it to the same chat only after Confirm', async () => {
    const ctx = context();
    expect(await read('chat.draftReply', { sessionId: 'Sam' }, ctx)).toMatchObject({ sessionId: 'chat-1', body: 'Hi, Tuesday works.' });
    const sent = await executeOwnerAssistantTool('chat.ownerReply', { sessionId: 'Sam', text: 'Yes' }, ctx);
    expect(sent).toMatchObject({ ok: true, kind: 'pending', pending: { payload: { sessionId: 'chat-1', text: 'Yes' } } });
    expect(ctx.applyChatOwnerReply).not.toHaveBeenCalled();
  });

  it('refuses to reply in a closed chat before asking for Confirm', async () => {
    const result = await executeOwnerAssistantTool('chat.ownerReply', { sessionId: 'Kim', text: 'Hi' }, context());
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/closed/) });
  });

  it('never deletes without being told which one', async () => {
    for (const [name, key] of [['messages.delete', 'messageId'], ['chat.deleteSession', 'sessionId']]) {
      expect(await executeOwnerAssistantTool(name, { [key]: '' }, context())).toMatchObject({ ok: false });
    }
    expect(await executeOwnerAssistantTool('chat.deleteSession', { sessionId: 'chat-2' }, context())).toMatchObject({
      pending: { risk: 'high' },
    });
  });

  it('keeps the newest turns of a long conversation', () => {
    const turns = Array.from({ length: 8 }, (_, i) => ({ role: 'assistant', content: `${i}`.padEnd(4000, '.') }));
    expect(sanitizeOwnerAssistantHistory(turns).map((t) => t.content[0])).toEqual(['5', '6', '7']);
  });
});
