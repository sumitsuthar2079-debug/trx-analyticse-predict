import type {
  AuthoritativeSchedule,
  ConnectionState,
  CurrentPredictionState,
  PrimaryClassification,
  SettledResultRecord,
} from './types.ts';

export interface PersistedPredictionSnapshot {
  periodId: string;
  predictionValue: PrimaryClassification;
  calculationVersion: string;
  status: 'PENDING' | 'LOCKED' | 'WIN' | 'LOSS' | 'UNVERIFIED';
  lockedAt: number | null;
}

export interface ResolvePredictionInput {
  schedule: AuthoritativeSchedule | null;
  countdownSeconds: number;
  connectionState: ConnectionState;
  engineStatus: 'AWAITING_ORIGINAL_SPEC' | 'READY' | 'ERROR';
  analysisSampleSize: number;
  activePatternCount: number;
  analysisTimestampMs: number | null;
  persistedPrediction: PersistedPredictionSnapshot | null;
  matchingSettledResult: SettledResultRecord | null;
}

/**
 * Pure deterministic prediction lifecycle state resolver.
 * Never invents weights, confidence scores, lock deadlines, or fallback predictions.
 */
export function resolvePredictionState(input: ResolvePredictionInput): CurrentPredictionState {
  const periodId = input.schedule?.current.issueNumber ?? null;

  if (input.engineStatus === 'ERROR') {
    return {
      periodId,
      predicted: null,
      status: 'ENGINE ERROR',
      bigWeightedScore: null,
      smallWeightedScore: null,
      confidence: null,
      analysisTimestampMs: input.analysisTimestampMs,
      lockStatus: 'Engine Error',
      statusReason: 'Pattern engine reported an error while evaluating verified records.',
      verifiedSampleSize: input.analysisSampleSize,
      activePatternCount: input.activePatternCount,
      actualOutcome: null,
      predictionOutcome: null,
    };
  }

  if (
    !input.schedule &&
    (input.connectionState === 'DISCONNECTED' || input.connectionState === 'ERROR')
  ) {
    return {
      periodId: null,
      predicted: null,
      status: 'ENGINE ERROR',
      bigWeightedScore: null,
      smallWeightedScore: null,
      confidence: null,
      analysisTimestampMs: input.analysisTimestampMs,
      lockStatus: 'Schedule Feed Offline',
      statusReason: 'Waiting for authoritative TrxWinGo_1M schedule feed to recover.',
      verifiedSampleSize: input.analysisSampleSize,
      activePatternCount: input.activePatternCount,
      actualOutcome: null,
      predictionOutcome: null,
    };
  }

  if (!input.schedule || input.analysisSampleSize === 0) {
    return {
      periodId,
      predicted: null,
      status: 'ANALYZING',
      bigWeightedScore: null,
      smallWeightedScore: null,
      confidence: null,
      analysisTimestampMs: input.analysisTimestampMs,
      lockStatus: 'Synchronizing Verified History',
      statusReason: 'Collecting live TrxWinGo_1M schedule and verified historical records.',
      verifiedSampleSize: input.analysisSampleSize,
      activePatternCount: input.activePatternCount,
      actualOutcome: null,
      predictionOutcome: null,
    };
  }

  // If a real persisted prediction exists for the exact current period
  if (input.persistedPrediction && input.persistedPrediction.periodId === periodId) {
    const settled = input.matchingSettledResult;
    if (
      settled &&
      settled.issueNumber === periodId &&
      (input.persistedPrediction.status === 'WIN' ||
        input.persistedPrediction.status === 'LOSS' ||
        input.persistedPrediction.status === 'LOCKED')
    ) {
      const outcome: 'WIN' | 'LOSS' =
        input.persistedPrediction.predictionValue === settled.classification ? 'WIN' : 'LOSS';
      return {
        periodId,
        predicted: input.persistedPrediction.predictionValue,
        status: 'VERIFIED',
        bigWeightedScore: null,
        smallWeightedScore: null,
        confidence: null,
        analysisTimestampMs: input.analysisTimestampMs,
        lockStatus: `Verified (${outcome})`,
        statusReason: `Official result ${settled.number} (${settled.classification}) verified against locked prediction.`,
        verifiedSampleSize: input.analysisSampleSize,
        activePatternCount: input.activePatternCount,
        actualOutcome: settled.classification,
        predictionOutcome: outcome,
      };
    }

    if (input.countdownSeconds <= 0) {
      return {
        periodId,
        predicted: input.persistedPrediction.predictionValue,
        status: 'RESULT PENDING',
        bigWeightedScore: null,
        smallWeightedScore: null,
        confidence: null,
        analysisTimestampMs: input.analysisTimestampMs,
        lockStatus: 'Locked · Settlement Pending',
        statusReason: 'Period closed. Waiting for official TrxWinGo_1M settlement verification.',
        verifiedSampleSize: input.analysisSampleSize,
        activePatternCount: input.activePatternCount,
        actualOutcome: null,
        predictionOutcome: null,
      };
    }

    const isLocked = input.persistedPrediction.status === 'LOCKED';
    return {
      periodId,
      predicted: input.persistedPrediction.predictionValue,
      status: isLocked ? 'LOCKED' : 'READY',
      bigWeightedScore: null,
      smallWeightedScore: null,
      confidence: null,
      analysisTimestampMs: input.analysisTimestampMs,
      lockStatus: isLocked ? 'Locked for Current Period' : 'Ready (Unlocked)',
      statusReason: isLocked
        ? 'Prediction locked for active period prior to settlement.'
        : 'Signal prepared from approved pattern rules; awaiting lock threshold.',
      verifiedSampleSize: input.analysisSampleSize,
      activePatternCount: input.activePatternCount,
      actualOutcome: null,
      predictionOutcome: null,
    };
  }

  // When period timer hits 00:00 while waiting for next schedule/settlement
  if (input.countdownSeconds <= 0) {
    return {
      periodId,
      predicted: null,
      status: 'RESULT PENDING',
      bigWeightedScore: null,
      smallWeightedScore: null,
      confidence: null,
      analysisTimestampMs: input.analysisTimestampMs,
      lockStatus: 'Awaiting Official Settlement',
      statusReason: 'Active window ended. Waiting for official period settlement and next schedule.',
      verifiedSampleSize: input.analysisSampleSize,
      activePatternCount: input.activePatternCount,
      actualOutcome: null,
      predictionOutcome: null,
    };
  }

  // Default honest state while Pattern Engine awaits approved weights & lock timing
  return {
    periodId,
    predicted: null,
    status: 'INSUFFICIENT DATA',
    bigWeightedScore: null,
    smallWeightedScore: null,
    confidence: null,
    analysisTimestampMs: input.analysisTimestampMs,
    lockStatus: 'Awaiting Lock Deadline Spec',
    statusReason: `Analyzing ${input.analysisSampleSize} verified records (${input.activePatternCount} active raw pattern${input.activePatternCount === 1 ? '' : 's'}). Prediction emission awaits approved weights & lock deadline rules.`,
    verifiedSampleSize: input.analysisSampleSize,
    activePatternCount: input.activePatternCount,
    actualOutcome: null,
    predictionOutcome: null,
  };
}
