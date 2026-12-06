import { computeRawPatternObservations } from '../shared/patterns.ts';
import { resolvePredictionState } from '../shared/predictionState.ts';
import { computeCountdownSeconds, isNewerSchedule } from '../shared/wingo.ts';
import type {
  AuthoritativeSchedule,
  ConnectionState,
  DashboardStatePayload,
} from '../shared/types.ts';
import {
  HISTORY_ENDPOINT,
  SCHEDULE_ENDPOINT,
  fetchAuthoritativeSchedule,
  fetchOfficialHistory,
} from './apiClient.ts';
import type { TrxDatabase } from './db.ts';
import {
  PATTERN_ENGINE_PLACEHOLDER,
  evaluatePatternEnginePlaceholder,
} from './engines/patternEngine.ts';
import { TRX_BLOCKCHAIN_ENGINE_PLACEHOLDER } from './engines/trxBlockEngine.ts';
import {
  TRONGRID_GET_BLOCK_BY_NUM_URL,
  compareOfficialAndTronBlock,
  fetchTronBlockByNumber,
} from './tronClient.ts';

const STALE_THRESHOLD_MS = 15_000;
const NORMAL_POLL_MS = 4_000;
const BOUNDARY_POLL_MS = 1_800;

export class TrxSyncService {
  private readonly db: TrxDatabase;
  private schedule: AuthoritativeSchedule | null = null;
  private connectionState: ConnectionState = 'CONNECTING';
  private lastError: string | null = null;
  private lastSuccessfulSyncMs: number | null = null;
  private lastScheduleSyncMs: number | null = null;
  private lastHistorySyncMs: number | null = null;
  private lastTronSyncMs: number | null = null;
  private consecutiveFailures = 0;
  private serverClockOffsetMs = 0;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private syncInFlight: Promise<void> | null = null;
  private stopped = false;
  private hasCompletedInitialSeed = false;
  private cachedAnalysisSampleSize = 0;
  private cachedActivePatternCount = 0;

  constructor(db: TrxDatabase) {
    this.db = db;
    this.refreshAnalysisSummary();
  }

  private refreshAnalysisSummary(): void {
    const recentRecords = this.db.getRecentSettledRecords(500);
    const observations = computeRawPatternObservations(recentRecords);
    this.cachedAnalysisSampleSize = recentRecords.length;
    this.cachedActivePatternCount = observations.filter((obs) => obs.currentlyActive).length;
  }

  public start(): void {
    this.stopped = false;
    void this.syncNow('startup').finally(() => {
      if (!this.stopped) {
        this.scheduleNextPoll();
      }
    });
  }

  public stop(): void {
    this.stopped = true;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  public async syncNow(_reason: string = 'manual'): Promise<DashboardStatePayload> {
    if (this.syncInFlight) {
      await this.syncInFlight;
      return this.getDashboardState();
    }

    this.syncInFlight = this.executeSyncCycle().finally(() => {
      this.syncInFlight = null;
    });

    await this.syncInFlight;
    return this.getDashboardState();
  }

  private async executeSyncCycle(): Promise<void> {
    const previousState = this.connectionState;
    if (this.lastSuccessfulSyncMs === null) {
      this.connectionState = 'CONNECTING';
    }

    let scheduleOk = false;
    let historyOk = false;
    let cycleError: string | null = null;

    // 1. Fetch authoritative 1M schedule
    try {
      const { schedule, metrics } = await fetchAuthoritativeSchedule();
      if (metrics.serverDateMs !== null) {
        const estimatedServerNow =
          metrics.serverDateMs + 500 + Math.round(metrics.latencyMs / 2);
        this.serverClockOffsetMs = estimatedServerNow - Date.now();
      }
      if (isNewerSchedule(schedule, this.schedule)) {
        this.schedule = schedule;
        this.db.upsertSchedulePeriods(schedule);
      }
      this.lastScheduleSyncMs = Date.now();
      scheduleOk = true;
      this.db.recordSyncLog({
        endpoint: SCHEDULE_ENDPOINT,
        status: 'SUCCESS',
        httpStatus: metrics.httpStatus,
        recordsSynced: 3,
        latencyMs: metrics.latencyMs,
        errorMessage: null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      cycleError = `Schedule sync failed: ${message}`;
      this.db.recordSyncLog({
        endpoint: SCHEDULE_ENDPOINT,
        status: 'ERROR',
        httpStatus: null,
        recordsSynced: 0,
        latencyMs: 0,
        errorMessage: message,
      });
    }

    // 2. Fetch official settled history & reconcile missed periods
    try {
      const { records, serviceTimeMs, metrics } = await fetchOfficialHistory();
      const inserted = this.db.upsertSettledResults(records, serviceTimeMs);
      this.lastHistorySyncMs = Date.now();
      historyOk = true;
      this.refreshAnalysisSummary();
      this.db.recordSyncLog({
        endpoint: HISTORY_ENDPOINT,
        status: 'SUCCESS',
        httpStatus: metrics.httpStatus,
        recordsSynced: inserted,
        latencyMs: metrics.latencyMs,
        errorMessage: null,
      });

      // Evaluate any persisted prediction only after official settlement verification
      if (records.length > 0) {
        const newest = records[0];
        const settledPrediction = this.db.settlePredictionIfPending(
          'TrxWinGo_1M',
          newest.issueNumber,
          newest.classification,
        );

        if (this.hasCompletedInitialSeed && settledPrediction) {
          this.db.recordNotificationOnce({
            periodId: newest.issueNumber,
            eventType: settledPrediction.status,
            title: `Period ID: ${newest.issueNumber.slice(-3)}`,
            subtitle: settledPrediction.status,
            predicted: settledPrediction.predictionValue,
            actual: newest.classification,
            actualNumber: newest.number,
            verificationStatus: 'OFFICIAL_SETTLED',
          });
        }
      }
      this.hasCompletedInitialSeed = true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      cycleError = cycleError
        ? `${cycleError}; History sync failed: ${message}`
        : `History sync failed: ${message}`;
      this.db.recordSyncLog({
        endpoint: HISTORY_ENDPOINT,
        status: 'ERROR',
        httpStatus: null,
        recordsSynced: 0,
        latencyMs: 0,
        errorMessage: message,
      });
    }

    // 3. Enrich unverified TRON Mainnet blocks (rate-limit aware: max 2 blocks per cycle)
    await this.enrichTronMainnetBlocks();

    if (scheduleOk && historyOk) {
      this.lastSuccessfulSyncMs = Date.now();
      this.consecutiveFailures = 0;
      this.lastError = null;
      this.connectionState = 'LIVE';

      if (previousState === 'DISCONNECTED' || previousState === 'ERROR') {
        const periodKey = this.schedule?.current.issueNumber ?? '000';
        this.db.recordNotificationOnce({
          periodId: periodKey,
          eventType: 'API_RECOVERED',
          title: `Period ID: ${periodKey.slice(-3)}`,
          subtitle: 'Live synchronization restored with official TrxWinGo_1M feed',
          predicted: null,
          actual: null,
          actualNumber: null,
          verificationStatus: 'LIVE',
        });
      }
    } else if (scheduleOk || historyOk) {
      this.lastSuccessfulSyncMs = Date.now();
      this.consecutiveFailures++;
      this.lastError = cycleError;
      this.connectionState = 'DELAYED';
    } else {
      this.consecutiveFailures++;
      this.lastError = cycleError ?? 'Unable to reach official TRX WinGo endpoints';
      this.connectionState = this.consecutiveFailures >= 3 ? 'DISCONNECTED' : 'ERROR';

      if (this.connectionState === 'DISCONNECTED' && previousState !== 'DISCONNECTED') {
        const periodKey = this.schedule?.current.issueNumber ?? '000';
        this.db.recordNotificationOnce({
          periodId: periodKey,
          eventType: 'API_DISCONNECTED',
          title: `Period ID: ${periodKey.slice(-3)}`,
          subtitle: 'Preserving last verified snapshot while retrying',
          predicted: null,
          actual: null,
          actualNumber: null,
          verificationStatus: 'DISCONNECTED',
        });
      }
    }
  }

  private async enrichTronMainnetBlocks(): Promise<void> {
    const pending = this.db.getUnenrichedBlocks(2);
    if (pending.length === 0) return;

    for (const block of pending) {
      try {
        const tronBlock = await fetchTronBlockByNumber(block.blockNumber);
        const matchingStatus = compareOfficialAndTronBlock(
          block.blockNumber,
          block.blockId,
          tronBlock,
        );
        this.db.saveTronBlockVerification({
          blockNumber: tronBlock.blockNumber,
          fullBlockId: tronBlock.fullBlockId,
          blockTimestamp: tronBlock.blockTimestamp,
          periodId: block.periodId,
          txCount: tronBlock.txCount,
          txIds: tronBlock.txIds,
          matchingStatus,
        });
        this.lastTronSyncMs = Date.now();
        this.db.recordSyncLog({
          endpoint: TRONGRID_GET_BLOCK_BY_NUM_URL,
          status: 'SUCCESS',
          httpStatus: 200,
          recordsSynced: 1,
          latencyMs: tronBlock.latencyMs,
          errorMessage: null,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.db.recordSyncLog({
          endpoint: TRONGRID_GET_BLOCK_BY_NUM_URL,
          status: 'ERROR',
          httpStatus: null,
          recordsSynced: 0,
          latencyMs: 0,
          errorMessage: message,
        });
        // Stop enriching remaining queue on transient TronGrid failure / rate-limit
        break;
      }
    }
  }

  private scheduleNextPoll(): void {
    if (this.stopped) return;

    let delayMs = NORMAL_POLL_MS;
    if (this.consecutiveFailures > 0) {
      delayMs = Math.min(20_000, 2_000 * Math.pow(2, Math.min(this.consecutiveFailures - 1, 3)));
    } else if (this.schedule) {
      const serverNow = this.getServerNowMs();
      const remainingMs = this.schedule.current.endTime - serverNow;
      if (remainingMs <= 5_000) {
        delayMs = BOUNDARY_POLL_MS;
      }
    }

    this.pollTimer = setTimeout(() => {
      void this.syncNow('poll').finally(() => {
        if (!this.stopped) {
          this.scheduleNextPoll();
        }
      });
    }, delayMs);
  }

  public getServerNowMs(): number {
    return Date.now() + this.serverClockOffsetMs;
  }

  public getDashboardState(): DashboardStatePayload {
    const now = Date.now();
    let effectiveConnectionState: ConnectionState = this.connectionState;

    if (
      effectiveConnectionState === 'LIVE' &&
      this.lastSuccessfulSyncMs !== null &&
      now - this.lastSuccessfulSyncMs > STALE_THRESHOLD_MS
    ) {
      effectiveConnectionState = 'DELAYED';
    }

    const serverNowMs = this.getServerNowMs();
    const currentIssue = this.schedule?.current.issueNumber ?? null;
    const countdownSeconds = this.schedule
      ? computeCountdownSeconds(this.schedule.current.endTime, serverNowMs)
      : 0;
    const engineOutput = currentIssue
      ? evaluatePatternEnginePlaceholder(currentIssue, [])
      : null;
    const persistedPrediction = currentIssue
      ? this.db.getPredictionForPeriod('TrxWinGo_1M', currentIssue)
      : null;
    const matchingSettledResult = currentIssue
      ? this.db.getResultByIssueNumber(currentIssue)
      : null;

    const prediction = resolvePredictionState({
      schedule: this.schedule,
      countdownSeconds,
      connectionState: effectiveConnectionState,
      engineStatus: engineOutput?.status ?? 'AWAITING_ORIGINAL_SPEC',
      analysisSampleSize: this.cachedAnalysisSampleSize,
      activePatternCount: this.cachedActivePatternCount,
      analysisTimestampMs: this.lastHistorySyncMs,
      persistedPrediction,
      matchingSettledResult,
    });

    return {
      connectionState: effectiveConnectionState,
      lastError: this.lastError,
      lastSuccessfulSyncMs: this.lastSuccessfulSyncMs,
      lastScheduleSyncMs: this.lastScheduleSyncMs,
      lastHistorySyncMs: this.lastHistorySyncMs,
      lastTronSyncMs: this.lastTronSyncMs,
      serverTimeMs: serverNowMs,
      consecutiveFailures: this.consecutiveFailures,
      totalStoredRecords: this.db.getTotalResultCount(),
      schedule: this.schedule,
      latestResult: this.db.getLatestResult(),
      prediction,
      engines: {
        pattern: PATTERN_ENGINE_PLACEHOLDER,
        trxBlockchain: TRX_BLOCKCHAIN_ENGINE_PLACEHOLDER,
      },
    };
  }
}
