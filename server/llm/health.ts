import type {
  AiFailureKind,
  AiProviderId,
  AiSwitchRecord,
} from '../../src/utils/aiProviders.ts';

export const HARD_PAUSE_MS = 15 * 60_000;
export const SOFT_PAUSE_MS = 60_000;
const SOFT_FAILURE_LIMIT = 3;
const SOFT_FAILURE_WINDOW_MS = 2 * 60_000;
const REFRESH_MS = 15_000;

export interface ProviderHealthState {
  pausedUntilMs: number;
  reason?: AiFailureKind;
  recentFailures: number;
  lastFailureAtMs?: number;
  lastOkAtMs?: number;
  /** Time of the last pause or resume, so replicas keep the newest one. */
  changedAtMs: number;
}

interface HealthSnapshot {
  providers: Record<AiProviderId, ProviderHealthState>;
  lastSwitch: AiSwitchRecord | null;
}

/** Shared store (Redis) so every Cloud Run instance skips a provider that is out of credits. */
export interface HealthStore {
  load(): Promise<unknown>;
  save(value: HealthSnapshot): Promise<unknown>;
}

const fresh = (): ProviderHealthState => ({ pausedUntilMs: 0, recentFailures: 0, changedAtMs: 0 });

export class ProviderHealth {
  private state: HealthSnapshot = {
    providers: { grok: fresh(), claude: fresh() },
    lastSwitch: null,
  };
  private refreshedAtMs = 0;
  private readonly store?: HealthStore;
  private readonly now: () => number;

  constructor(store?: HealthStore, now: () => number = Date.now) {
    this.store = store;
    this.now = now;
  }

  get(id: AiProviderId): ProviderHealthState {
    return this.state.providers[id];
  }

  get lastSwitch(): AiSwitchRecord | null {
    return this.state.lastSwitch;
  }

  isPaused(id: AiProviderId): boolean {
    return this.get(id).pausedUntilMs > this.now();
  }

  recordSuccess(id: AiProviderId): void {
    const s = this.get(id);
    const wasPaused = s.pausedUntilMs > 0;
    s.lastOkAtMs = this.now();
    s.recentFailures = 0;
    s.pausedUntilMs = 0;
    s.reason = undefined;
    if (wasPaused) {
      s.changedAtMs = this.now();
      this.persist();
    }
  }

  /** @returns true when this failure newly paused the provider. */
  recordFailure(id: AiProviderId, kind: AiFailureKind): boolean {
    const s = this.get(id);
    const now = this.now();
    const alreadyPaused = this.isPaused(id);
    const recent = s.lastFailureAtMs && now - s.lastFailureAtMs < SOFT_FAILURE_WINDOW_MS;
    s.lastFailureAtMs = now;
    s.reason = kind;

    let pauseMs = 0;
    if (kind === 'credits' || kind === 'auth') {
      pauseMs = HARD_PAUSE_MS;
    } else if (kind === 'rate_limit' || kind === 'timeout' || kind === 'unavailable') {
      s.recentFailures = (recent ? s.recentFailures : 0) + 1;
      if (s.recentFailures >= SOFT_FAILURE_LIMIT) pauseMs = SOFT_PAUSE_MS;
    }
    // bad_model, bad_request, refusal, empty: about one request or one assistant's model id,
    // so they must not take the provider away from the other assistants.
    if (!pauseMs) return false;
    s.pausedUntilMs = now + pauseMs;
    s.changedAtMs = now;
    this.persist();
    return !alreadyPaused;
  }

  recordSwitch(record: AiSwitchRecord): void {
    this.state.lastSwitch = record;
    this.persist();
  }

  /** Pull pauses and resumes other instances recorded (at most every 15 s). */
  async refresh(force = false): Promise<void> {
    if (!this.store || (!force && this.now() - this.refreshedAtMs < REFRESH_MS)) return;
    this.refreshedAtMs = this.now();
    const remote = (await this.store.load().catch(() => null)) as Partial<HealthSnapshot> | null;
    if (!remote || typeof remote !== 'object') return;
    for (const id of ['grok', 'claude'] as const) {
      const theirs = remote.providers?.[id];
      if (theirs && Number(theirs.changedAtMs) > this.get(id).changedAtMs) {
        this.state.providers[id] = { ...fresh(), ...theirs };
      }
    }
    const theirSwitch = remote.lastSwitch;
    if (theirSwitch && Number(theirSwitch.atMs) > (this.state.lastSwitch?.atMs ?? 0)) {
      this.state.lastSwitch = theirSwitch;
    }
  }

  private persist(): void {
    void this.store?.save(structuredClone(this.state)).catch(() => undefined);
  }
}
