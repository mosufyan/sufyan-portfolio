import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  runOwnerAssistantAsk,
  sanitizeOwnerAssistantHistory,
} from './ownerAssistantLlm.ts';
import { __resetPendingActionsForTests } from './ownerAssistantPending.ts';
import { primaryOwnerAssistantToolContext } from './ownerAssistantTestContext.ts';

function ctx() {
  return primaryOwnerAssistantToolContext({
    settingsSnapshot: { enablePortfolioChat: true, incidentMode: false },
  });
}

describe('ownerAssistantLlm', () => {
  beforeEach(() => {
    __resetPendingActionsForTests();
  });

  it('returns final assistant reply when model responds without tools', async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: { role: 'assistant', content: 'Portfolio chat is enabled.' },
            finish_reason: 'stop',
          },
        ],
      })
    );
    const out = await runOwnerAssistantAsk('Is chat on?', {
      apiKey: 'test-key-abcdef',
      toolContext: ctx(),
      fetchImpl,
    });
    expect(out.reply).toContain('Portfolio chat');
    expect(out.pendingAction).toBeUndefined();
    expect(fetchImpl).toHaveBeenCalled();
  });

  it('appends reply locale instruction to the system prompt', async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: { role: 'assistant', content: 'ठीक है।' },
            finish_reason: 'stop',
          },
        ],
      })
    );
    await runOwnerAssistantAsk('Status?', {
      apiKey: 'test-key-abcdef',
      toolContext: ctx(),
      fetchImpl,
      replyLocaleInstruction: 'Reply in Hindi (हिन्दी) using a natural Indian Hindi accent.',
    });
    expect(fetchImpl).toHaveBeenCalled();
    const callArgs = fetchImpl.mock.calls[0] as unknown as [
      string,
      { body?: string } | undefined,
    ];
    const body = JSON.parse(String(callArgs[1]?.body || '{}')) as {
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.messages[0]?.role).toBe('system');
    expect(body.messages[0]?.content).toMatch(/Reply in Hindi/);
  });

  it('executes read tool then returns model summary', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          choices: [
            {
              message: {
                role: 'assistant',
                content: null,
                tool_calls: [
                  {
                    id: 'call_1',
                    type: 'function',
                    function: { name: 'settings.get', arguments: '{}' },
                  },
                ],
              },
              finish_reason: 'tool_calls',
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          choices: [
            {
              message: { role: 'assistant', content: 'Chat is currently enabled.' },
              finish_reason: 'stop',
            },
          ],
        })
      );

    const out = await runOwnerAssistantAsk('What are my site settings?', {
      apiKey: 'test-key-abcdef',
      toolContext: ctx(),
      fetchImpl,
    });
    expect(out.reply).toMatch(/enabled/i);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('surfaces pendingAction when write tool is invoked', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          choices: [
            {
              message: {
                role: 'assistant',
                content: null,
                tool_calls: [
                  {
                    id: 'call_w',
                    type: 'function',
                    function: {
                      name: 'settings.patch',
                      arguments: JSON.stringify({ patch: { enablePortfolioChat: false } }),
                    },
                  },
                ],
              },
              finish_reason: 'tool_calls',
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          choices: [
            {
              message: {
                role: 'assistant',
                content: 'Proposed disabling portfolio chat — confirm in the card.',
              },
              finish_reason: 'stop',
            },
          ],
        })
      );

    const toolContext = ctx();
    const out = await runOwnerAssistantAsk('Turn off portfolio chat', {
      apiKey: 'test-key-abcdef',
      toolContext,
      fetchImpl,
    });
    expect(out.pendingAction?.op).toBe('settings.patch');
    expect(toolContext.applySettingsPatch).not.toHaveBeenCalled();
    expect(out.reply).toMatch(/confirm/i);
  });

  it('falls back when api key missing', async () => {
    const out = await runOwnerAssistantAsk('Hello', {
      apiKey: '',
      toolContext: ctx(),
    });
    expect(out.reply).toMatch(/not configured|unavailable/i);
  });

  it('sanitizes history and drops invalid rows', () => {
    expect(
      sanitizeOwnerAssistantHistory([
        { role: 'user', content: 'Draft a reply' },
        { role: 'assistant', content: 'Draft ready for **MSG-1**\n- **Subject:** Re: Hi\n- **Body:** Thanks' },
        { role: 'system', content: 'ignore' },
        { role: 'user', content: '   ' },
        null,
      ])
    ).toEqual([
      { role: 'user', content: 'Draft a reply' },
      {
        role: 'assistant',
        content: 'Draft ready for **MSG-1**\n- **Subject:** Re: Hi\n- **Body:** Thanks',
      },
    ]);
  });

  it('forwards prior history into the model messages so post-reply can reuse draft ids', async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        choices: [
          {
            message: { role: 'assistant', content: 'Confirm card ready.' },
            finish_reason: 'stop',
          },
        ],
      })
    );
    await runOwnerAssistantAsk('ok post the reply', {
      apiKey: 'test-key-abcdef',
      toolContext: ctx(),
      fetchImpl,
      history: [
        { role: 'user', content: 'Draft an owner reply for the latest message' },
        {
          role: 'assistant',
          content:
            'Draft ready for **MSG-FE4C1A3F**\n- **Subject:** Re: Leadership\n- **Body:** Thanks for reaching out.',
        },
      ],
    });
    const callArgs = fetchImpl.mock.calls[0] as unknown as [
      string,
      { body?: string } | undefined,
    ];
    const body = JSON.parse(String(callArgs[1]?.body || '{}')) as {
      messages: Array<{ role: string; content: string | null }>;
    };
    expect(body.messages.map((m) => m.role)).toEqual([
      'system',
      'user',
      'assistant',
      'user',
    ]);
    expect(body.messages[1]?.content).toMatch(/Draft an owner reply/);
    expect(body.messages[2]?.content).toMatch(/MSG-FE4C1A3F/);
    expect(body.messages[3]?.content).toBe('ok post the reply');
    expect(body.messages[0]?.content).toMatch(/messages\.sendOwnerReply/);
  });
});