export type PrimaryClassification = 'BIG' | 'SMALL';

export type ConnectionState =
  | 'LIVE'
  | 'CONNECTING'
  | 'DELAYED'
  | 'DISCONNECTED'
  | 'ERROR';

export interface ScheduleSlot {
  issueNumber: string;
  startTime: number;
  endTime: number;
}

export interface AuthoritativeSchedule {
  gameCode: string;
  intervalMinute: number;
  state: number;
  previous: ScheduleSlot;
  current: ScheduleSlot;
  next: ScheduleSlot;
  fetchedAtMs: number;
}

export interface SettledResultRecord {
  issueNumber: string;
  number: number;
  classification: PrimaryClassification;
  color: string;
  premium: string;
  sumValue: number;
  blockNumber: number;
  blockId: string;
  blockTimestamp: number;
  verificationStatus: 'OFFICIAL_SETTLED';
  settledAtMs: number;
}

export interface EnginePlaceholderStatus {
  moduleId: 'pattern-engine' | 'trx-blockchain-engine';
  name: string;
  status: 'AWAITING_ORIGINAL_SPEC';
  message: string;
  preservedUntouched: true;
}

export type BlockMatchingStatus =
  | 'EXACT_FULL_MATCH'
  | 'PARTIAL_SUFFIX_MATCH'
  | 'MISMATCH'
  | 'PENDING_TRON_CHECK';

export interface TronBlockRecord {
  blockNumber: number;
  fullBlockId: string;
  hashTail: string;
  blockTimestamp: number;
  txCount: number;
  sampleTxIds: string[];
  associatedPeriodId: string;
  matchingStatus: BlockMatchingStatus;
  lastSyncMs: number;
}

export interface RawPatternObservation {
  patternId: string;
  patternName: string;
  sequenceLabel: string;
  occurrenceCount: number;
  followingBigCount: number;
  followingSmallCount: number;
  followingBigPct: number;
  followingSmallPct: number;
  sampleSize: number;
  currentlyActive: boolean;
}

export interface HighWeightedAnalysisPayload {
  status: 'INSUFFICIENT_DATA';
  sampleSize: number;
  bigWeightedScore: null;
  smallWeightedScore: null;
  confidence: null;
  lastAnalyzedAtMs: number | null;
  specMessage: string;
  observations: RawPatternObservation[];
}

export type PredictionLifecycleStatus =
  | 'ANALYZING'
  | 'READY'
  | 'LOCKED'
  | 'RESULT PENDING'
  | 'VERIFIED'
  | 'INSUFFICIENT DATA'
  | 'ENGINE ERROR';

export interface CurrentPredictionState {
  periodId: string | null;
  predicted: PrimaryClassification | null;
  status: PredictionLifecycleStatus;
  bigWeightedScore: number | null;
  smallWeightedScore: number | null;
  confidence: number | null;
  analysisTimestampMs: number | null;
  lockStatus: string;
  statusReason: string;
  verifiedSampleSize: number;
  activePatternCount: number;
  actualOutcome: PrimaryClassification | null;
  predictionOutcome: 'WIN' | 'LOSS' | null;
}

export type NotificationEventType =
  | 'WIN'
  | 'LOSS'
  | 'RESULT_VERIFIED'
  | 'RESULT_PENDING'
  | 'API_DISCONNECTED'
  | 'API_RECOVERED';

export interface NotificationRecord {
  id: number;
  periodId: string;
  eventType: NotificationEventType;
  title: string;
  subtitle: string;
  predicted: PrimaryClassification | null;
  actual: PrimaryClassification | null;
  actualNumber: number | null;
  verificationStatus: string;
  acknowledged: boolean;
  createdAtMs: number;
}

export interface DashboardStatePayload {
  connectionState: ConnectionState;
  lastError: string | null;
  lastSuccessfulSyncMs: number | null;
  lastScheduleSyncMs: number | null;
  lastHistorySyncMs: number | null;
  lastTronSyncMs: number | null;
  serverTimeMs: number;
  consecutiveFailures: number;
  totalStoredRecords: number;
  schedule: AuthoritativeSchedule | null;
  latestResult: SettledResultRecord | null;
  prediction: CurrentPredictionState;
  engines: {
    pattern: EnginePlaceholderStatus;
    trxBlockchain: EnginePlaceholderStatus;
  };
}

export interface HistoryPageResponse {
  records: SettledResultRecord[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  lastSuccessfulSyncMs: number | null;
}

export interface SequencePoint {
  issueNumber: string;
  shortPeriod: string;
  number: number;
  classification: PrimaryClassification;
  color: string;
  blockNumber: number;
  blockTimestamp: number;
}

export interface RollingRatioPoint {
  issueNumber: string;
  shortPeriod: string;
  rolling5BigPct: number;
  rolling10BigPct: number;
}

export interface StreakRun {
  classification: PrimaryClassification;
  length: number;
  startIssue: string;
  endIssue: string;
}

export interface DigitFrequency {
  digit: number;
  classification: PrimaryClassification;
  count: number;
  percentage: number;
}

export interface ChartAnalytics {
  sampleSize: number;
  bigCount: number;
  smallCount: number;
  bigPercentage: number;
  smallPercentage: number;
  currentStreak: {
    classification: PrimaryClassification | null;
    length: number;
  };
  longestBigStreak: number;
  longestSmallStreak: number;
  alternationCount: number;
  alternationRatePct: number;
  continuityCount: number;
  continuityRatePct: number;
  sequence: SequencePoint[];
  rollingTrend: RollingRatioPoint[];
  streakDistribution: Array<{ length: number; bigRuns: number; smallRuns: number }>;
  digitDistribution: DigitFrequency[];
}

export interface SyncLogEntry {
  id: number;
  endpoint: string;
  status: 'SUCCESS' | 'ERROR';
  httpStatus: number | null;
  recordsSynced: number;
  latencyMs: number;
  errorMessage: string | null;
  createdAtMs: number;
}
