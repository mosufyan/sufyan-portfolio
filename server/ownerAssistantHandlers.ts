import { refreshLivePortfolioContent } from './livePortfolioContent.ts';
import type { Request, Response } from 'express';
import { describeOwnerAction } from '../src/utils/ownerAssistantActions.ts';
import {
  DEFAULT_VOICE_LOCALE_ID,
  resolveVoiceLocaleId,
  voiceLocaleReplyInstruction,
  type VoiceLocaleId,
} from '../src/utils/voiceLocales.ts';
import type { RateLimitNamespace } from './distributedStore.ts';
import { bumpMetric, structuredLog } from './observability.ts';
import {
  cancelPendingAction,
  consumePendingAction,
  getPendingAction,
} from './ownerAssistantPending.ts';
import {
  runOwnerAssistantAsk,
  type OwnerAssistantAskOptions,
  sanitizeOwnerAssistantHistory,
} from './ownerAssistantLlm.ts';
import {
  executeOwnerAssistantRealtimeToolCall,
  isOwnerAssistantRealtimeConfigured,
  mintOwnerAssistantRealtimeClientSecret,
  runOwnerAssistantTurn,
} from './ownerAssistantVoice.ts';
import { isVoiceSttConfigured } from './voiceStt.ts';
import { isVoiceTtsConfigured } from './voiceTts.ts';
import {
  confirmOwnerAssistantPending,
  type OwnerAssistantToolContext,
} from './ownerAssistantTools.ts';
import {
  buildOwnerAssistantFollowUps,
  buildOwnerAssistantWriteFollowUps,
  listOwnerAssistantSuggestions,
} from './ownerAssistantFollowUps.ts';

export type ConsoleActorOk = {
  ok: true;
  uid: string;
  email: string;
  role: 'owner' | 'delegate';
  via: 'session' | 'idToken';
};

export type ConsoleActorErr = { ok: false; error: string; code?: string };

export interface OwnerAssistantHandlerDeps {
  verifyActor: (req: Request, res: Response) => Promise<ConsoleActorOk | ConsoleActorErr>;
  featureEnabled: () => boolean;
  resolveToolContext: (actor: ConsoleActorOk) => Promise<OwnerAssistantToolContext>;
  runAsk: typeof runOwnerAssistantAsk;
  rejectOrigin: (req: Request, res: Response) => boolean;
  enforceRateLimit: (
    res: Response,
    namespace: RateLimitNamespace,
    key: string,
    options: { maxRequests?: number; error: string }
  ) => Promise<boolean>;
  /** Grok ⇄ Claude failover for written replies. */
  llm?: OwnerAssistantAskOptions['llm'];
  grokApiKey?: string;
  voiceAgentEnabled?: () => boolean;
  voiceRealtimeEnabled?: () => boolean;
  voiceRealtimeModel?: () => string;
  voiceTtsVoiceId?: () => string;
  runVoiceTurn?: typeof runOwnerAssistantTurn;
  delegatesAssistantEnabled?: () => boolean;
  /** Resolve request locale against Site Controls visitor-enabled list. */
  resolveVoiceLocale?: (requested: unknown) => VoiceLocaleId;
}

const DELEGATE_ASSISTANT_DISABLED_ERROR =
  'Owner assistant is not enabled for delegate admins.';

function respondDelegateAssistantDisabled(res: Response): void {
  res.status(403).json({ error: DELEGATE_ASSISTANT_DISABLED_ERROR });
}

function isDelegateAssistantBlocked(
  authCheck: ConsoleActorOk,
  deps: OwnerAssistantHandlerDeps
): boolean {
  return (
    authCheck.role === 'delegate' &&
    !(deps.delegatesAssistantEnabled?.() ?? false)
  );
}

function parseJsonBody(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? (req.body as Record<string, unknown>)
    : {};
}

function resolveOwnerAssistantLocale(
  deps: OwnerAssistantHandlerDeps,
  requested: unknown
): VoiceLocaleId {
  if (deps.resolveVoiceLocale) return deps.resolveVoiceLocale(requested);
  return resolveVoiceLocaleId(requested, [DEFAULT_VOICE_LOCALE_ID], DEFAULT_VOICE_LOCALE_ID);
}

export async function handleOwnerAssistantAsk(
  req: Request,
  res: Response,
  deps: OwnerAssistantHandlerDeps
): Promise<void> {
  try {
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'Content-Type must be application/json.' });
      return;
    }
    if (deps.rejectOrigin(req, res)) return;

    const authCheck = await deps.verifyActor(req, res);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (!deps.featureEnabled()) {
      res.status(503).json({ error: 'Owner assistant is disabled.' });
      return;
    }
    if (isDelegateAssistantBlocked(authCheck, deps)) {
      respondDelegateAssistantDisabled(res);
      return;
    }
    if (
      await deps.enforceRateLimit(res, 'chat', `owner-assistant-ask:${authCheck.uid}`, {
        maxRequests: 40,
        error: 'Owner assistant rate limit exceeded.',
      })
    ) {
      return;
    }

    const raw = parseJsonBody(req);
    const message = typeof raw.message === 'string' ? raw.message.trim() : '';
    if (message.length < 1 || message.length > 4000) {
      res.status(400).json({ error: 'Message must be 1–4000 characters.' });
      return;
    }
    const history = sanitizeOwnerAssistantHistory(raw.history);
    const localeId = resolveOwnerAssistantLocale(deps, raw.locale);

    const toolContext = await deps.resolveToolContext(authCheck);
    const result = await deps.runAsk(message, {
      llm: deps.llm,
      apiKey: deps.grokApiKey || process.env.GROK_API_KEY || '',
      toolContext,
      replyLocaleInstruction: voiceLocaleReplyInstruction(localeId),
      history,
    });
    bumpMetric('ownerAssistantAsks');
    structuredLog('info', 'owner_assistant_ask', {
      uid: authCheck.uid,
      role: authCheck.role,
      provider: result.provider,
      locale: localeId,
      historyTurns: history.length,
      pending: Boolean(result.pendingAction?.actionId),
      pendingOp: result.pendingAction?.op,
    });
    res.status(200).json({
      reply: result.reply,
      pendingAction: result.pendingAction,
      provider: result.provider,
      locale: localeId,
      suggestions: listOwnerAssistantSuggestions(),
      followUps: buildOwnerAssistantFollowUps(message, {
        pendingOp: result.pendingAction?.op,
        assistantReply: result.reply,
      }),
    });
  } catch {
    res.status(500).json({ error: 'Unable to run owner assistant.' });
  }
}

export async function handleOwnerAssistantConfirm(
  req: Request,
  res: Response,
  deps: OwnerAssistantHandlerDeps
): Promise<void> {
  try {
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'Content-Type must be application/json.' });
      return;
    }
    if (deps.rejectOrigin(req, res)) return;

    const authCheck = await deps.verifyActor(req, res);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (!deps.featureEnabled()) {
      res.status(503).json({ error: 'Owner assistant is disabled.' });
      return;
    }
    if (isDelegateAssistantBlocked(authCheck, deps)) {
      respondDelegateAssistantDisabled(res);
      return;
    }
    if (
      await deps.enforceRateLimit(res, 'chat', `owner-assistant-confirm:${authCheck.uid}`, {
        maxRequests: 30,
        error: 'Owner assistant confirm rate limit exceeded.',
      })
    ) {
      return;
    }

    const raw = parseJsonBody(req);
    const actionId = typeof raw.actionId === 'string' ? raw.actionId.trim() : '';
    if (!actionId) {
      res.status(400).json({ error: 'actionId is required.' });
      return;
    }

    const pending = await getPendingAction(actionId, authCheck.uid);
    if (!pending) {
      res.status(404).json({ error: 'Pending action not found or expired.' });
      return;
    }

    const consumed = await consumePendingAction(actionId, authCheck.uid);
    if (!consumed) {
      res.status(409).json({ error: 'Pending action was already consumed or expired.' });
      return;
    }

    const toolContext = await deps.resolveToolContext(authCheck);
    const confirmed = await confirmOwnerAssistantPending(consumed, toolContext);
    if (confirmed.ok) void refreshLivePortfolioContent();
    if (!confirmed.ok) {
      const status =
        confirmed.code === 'permission_denied'
          ? 403
          : confirmed.code === 'validation_error'
            ? 400
            : 500;
      const error =
        confirmed.code === 'apply_failed'
          ? `${confirmed.error} The pending action was already claimed; propose the change again.`
          : confirmed.error;
      res.status(status).json({ error });
      return;
    }

    bumpMetric('ownerAssistantConfirms');
    structuredLog('info', 'owner_assistant_confirm', {
      uid: authCheck.uid,
      role: authCheck.role,
      actionId: consumed.actionId,
      op: consumed.op,
      area: consumed.area,
    });
    res.status(200).json({
      ok: true,
      actionId: consumed.actionId,
      op: consumed.op,
      reply: describeOwnerAction(consumed).done,
      followUps: buildOwnerAssistantWriteFollowUps({
        writeStage: 'applied',
        op: consumed.op,
      }),
    });
  } catch {
    res.status(500).json({ error: 'Unable to confirm owner assistant action.' });
  }
}

export type OwnerAssistantVoiceTurnInput = {
  buffer: Buffer;
  mimeType: string;
  filename?: string;
  locale?: unknown;
  /** JSON array of earlier turns. */
  history?: unknown;
};

function parseVoiceHistory(raw: unknown) {
  if (typeof raw !== 'string' || !raw) return [];
  try {
    return sanitizeOwnerAssistantHistory(JSON.parse(raw));
  } catch {
    return [];
  }
}

export async function handleOwnerAssistantVoiceTurn(
  req: Request,
  res: Response,
  deps: OwnerAssistantHandlerDeps,
  parsed: OwnerAssistantVoiceTurnInput
): Promise<void> {
  try {
    if (deps.rejectOrigin(req, res)) return;

    const authCheck = await deps.verifyActor(req, res);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (!deps.featureEnabled()) {
      res.status(503).json({ error: 'Owner assistant is disabled.' });
      return;
    }
    if (isDelegateAssistantBlocked(authCheck, deps)) {
      respondDelegateAssistantDisabled(res);
      return;
    }
    if (deps.voiceAgentEnabled && !deps.voiceAgentEnabled()) {
      res.status(503).json({ error: 'Owner assistant voice is disabled.' });
      return;
    }
    if (!isVoiceSttConfigured(deps.grokApiKey || process.env.GROK_API_KEY)) {
      res.status(503).json({ error: 'Voice speech recognition is not configured.' });
      return;
    }
    if (
      await deps.enforceRateLimit(res, 'chat', `owner-assistant-voice:${authCheck.uid}`, {
        maxRequests: 25,
        error: 'Owner assistant voice rate limit exceeded.',
      })
    ) {
      return;
    }

    const localeId = resolveOwnerAssistantLocale(deps, parsed.locale);
    const toolContext = await deps.resolveToolContext(authCheck);
    const runVoice = deps.runVoiceTurn ?? runOwnerAssistantTurn;
    const turn = await runVoice({
      audio: parsed.buffer,
      mimeType: parsed.mimeType,
      filename: parsed.filename,
      enableCloudTts: isVoiceTtsConfigured(deps.grokApiKey || process.env.GROK_API_KEY),
      llm: deps.llm,
      apiKey: deps.grokApiKey || process.env.GROK_API_KEY || '',
      toolContext,
      localeId,
      history: parseVoiceHistory(parsed.history),
    });

    if (!turn.ok) {
      const status = turn.transcript && turn.error?.includes('longer') ? 400 : 503;
      res.status(status).json({
        error: turn.error || 'Unable to process voice turn.',
        transcript: turn.transcript,
      });
      return;
    }

    bumpMetric('ownerAssistantVoiceTurns');
    structuredLog('info', 'owner_assistant_voice_turn', {
      uid: authCheck.uid,
      role: authCheck.role,
      provider: turn.provider,
      locale: localeId,
      pending: Boolean(turn.pendingAction?.actionId),
      pendingOp: turn.pendingAction?.op,
    });
    res.status(200).json({
      transcript: turn.transcript,
      reply: turn.reply,
      pendingAction: turn.pendingAction,
      provider: turn.provider,
      locale: localeId,
      audioBase64: turn.audioBase64,
      audioMimeType: turn.audioMimeType,
      ttsProvider: turn.ttsProvider,
      suggestions: listOwnerAssistantSuggestions(),
      followUps: buildOwnerAssistantFollowUps((turn.transcript || '').trim(), {
        pendingOp: turn.pendingAction?.op,
        assistantReply: turn.reply,
      }),
    });
  } catch {
    res.status(500).json({ error: 'Unable to run owner assistant voice turn.' });
  }
}

export async function handleOwnerAssistantRealtimeSession(
  req: Request,
  res: Response,
  deps: OwnerAssistantHandlerDeps
): Promise<void> {
  try {
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'Content-Type must be application/json.' });
      return;
    }
    if (deps.rejectOrigin(req, res)) return;

    const authCheck = await deps.verifyActor(req, res);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (!deps.featureEnabled()) {
      res.status(503).json({ error: 'Owner assistant is disabled.' });
      return;
    }
    if (isDelegateAssistantBlocked(authCheck, deps)) {
      respondDelegateAssistantDisabled(res);
      return;
    }
    if (deps.voiceAgentEnabled && !deps.voiceAgentEnabled()) {
      res.status(503).json({ error: 'Owner assistant voice is disabled.' });
      return;
    }
    if (deps.voiceRealtimeEnabled && !deps.voiceRealtimeEnabled()) {
      res.status(503).json({ error: 'Live speech-to-speech is disabled in Site Controls.' });
      return;
    }
    if (!isOwnerAssistantRealtimeConfigured(deps.grokApiKey || process.env.GROK_API_KEY)) {
      res.status(503).json({ error: 'Live speech-to-speech is not configured.' });
      return;
    }
    if (
      await deps.enforceRateLimit(res, 'chat', `owner-assistant-rt:${authCheck.uid}`, {
        maxRequests: 15,
        error: 'Owner assistant live voice session rate limit exceeded.',
      })
    ) {
      return;
    }

    const raw = parseJsonBody(req);
    const localeId = resolveOwnerAssistantLocale(deps, raw.locale);
    const minted = await mintOwnerAssistantRealtimeClientSecret({
      apiKey: deps.grokApiKey || process.env.GROK_API_KEY || '',
      model: deps.voiceRealtimeModel?.() || undefined,
      voice: deps.voiceTtsVoiceId?.() || undefined,
      localeId,
    });
    if (!minted.ok || !minted.token) {
      res.status(502).json({ error: minted.error || 'Unable to start live voice session.' });
      return;
    }

    bumpMetric('ownerAssistantRealtimeSessions');
    structuredLog('info', 'owner_assistant_realtime_session', {
      uid: authCheck.uid,
      role: authCheck.role,
      model: minted.model,
      locale: localeId,
    });
    res.status(200).json({
      ok: true,
      token: minted.token,
      expiresAt: minted.expiresAt,
      model: minted.model,
      voice: minted.voice,
      locale: localeId,
      instructions: minted.instructions,
      tools: minted.tools,
      wsUrl: minted.wsUrl,
    });
  } catch {
    res.status(500).json({ error: 'Unable to start owner assistant live voice session.' });
  }
}

export async function handleOwnerAssistantRealtimeTool(
  req: Request,
  res: Response,
  deps: OwnerAssistantHandlerDeps
): Promise<void> {
  try {
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'Content-Type must be application/json.' });
      return;
    }
    if (deps.rejectOrigin(req, res)) return;

    const authCheck = await deps.verifyActor(req, res);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (!deps.featureEnabled()) {
      res.status(503).json({ error: 'Owner assistant is disabled.' });
      return;
    }
    if (isDelegateAssistantBlocked(authCheck, deps)) {
      respondDelegateAssistantDisabled(res);
      return;
    }
    if (deps.voiceAgentEnabled && !deps.voiceAgentEnabled()) {
      res.status(503).json({ error: 'Owner assistant voice is disabled.' });
      return;
    }
    if (deps.voiceRealtimeEnabled && !deps.voiceRealtimeEnabled()) {
      res.status(503).json({ error: 'Live speech-to-speech is disabled in Site Controls.' });
      return;
    }
    if (
      await deps.enforceRateLimit(res, 'chat', `owner-assistant-rt-tool:${authCheck.uid}`, {
        maxRequests: 120,
        error: 'Owner assistant live voice tool rate limit exceeded.',
      })
    ) {
      return;
    }

    const raw = parseJsonBody(req);
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length > 80) {
      res.status(400).json({ error: 'name is required.' });
      return;
    }
    let args: Record<string, unknown> = {};
    if (raw.arguments && typeof raw.arguments === 'object' && !Array.isArray(raw.arguments)) {
      args = raw.arguments as Record<string, unknown>;
    }

    const toolContext = await deps.resolveToolContext(authCheck);
    const executed = await executeOwnerAssistantRealtimeToolCall(name, args, toolContext);
    structuredLog('info', 'owner_assistant_realtime_tool', {
      tool: name,
      pending: Boolean(executed.pendingAction),
      failed: executed.output.startsWith('{"error"'),
    });
    res.status(200).json({
      ok: true,
      output: executed.output,
      pendingAction: executed.pendingAction,
    });
  } catch {
    res.status(500).json({ error: 'Unable to run owner assistant live voice tool.' });
  }
}

export async function handleOwnerAssistantCancel(
  req: Request,
  res: Response,
  deps: OwnerAssistantHandlerDeps
): Promise<void> {
  try {
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'Content-Type must be application/json.' });
      return;
    }
    if (deps.rejectOrigin(req, res)) return;

    const authCheck = await deps.verifyActor(req, res);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (!deps.featureEnabled()) {
      res.status(503).json({ error: 'Owner assistant is disabled.' });
      return;
    }
    if (isDelegateAssistantBlocked(authCheck, deps)) {
      respondDelegateAssistantDisabled(res);
      return;
    }

    const raw = parseJsonBody(req);
    const actionId = typeof raw.actionId === 'string' ? raw.actionId.trim() : '';
    if (!actionId) {
      res.status(400).json({ error: 'actionId is required.' });
      return;
    }

    const pending = await getPendingAction(actionId, authCheck.uid);
    if (!pending) {
      res.status(404).json({ error: 'Pending action not found or expired.' });
      return;
    }

    const ctx = await deps.resolveToolContext(authCheck);
    const cancelled = await cancelPendingAction(actionId, authCheck.uid);
    if (!cancelled) {
      res.status(404).json({ error: 'Pending action not found or expired.' });
      return;
    }
    await ctx.recordAudit('owner_assistant_cancelled', `Cancelled ${actionId}`.slice(0, 240));
    bumpMetric('ownerAssistantCancels');
    structuredLog('info', 'owner_assistant_cancel', {
      uid: authCheck.uid,
      role: authCheck.role,
      actionId,
      op: pending.op,
    });
    res.status(200).json({
      ok: true,
      actionId,
      op: pending.op,
      reply: describeOwnerAction(pending).cancelled,
      followUps: buildOwnerAssistantWriteFollowUps({
        writeStage: 'cancelled',
        op: pending.op,
      }),
    });
  } catch {
    res.status(500).json({ error: 'Unable to cancel owner assistant action.' });
  }
}