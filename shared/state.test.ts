import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VERIFIED_RESULT_DISPLAY_MS,
  formatPeriodLast3,
  resolveDynamicIslandView,
} from './notifications.ts';
import { resolvePredictionState } from './predictionState.ts';
import type { AuthoritativeSchedule, NotificationRecord, SettledResultRecord } from './types.ts';

function makeSchedule(currentIssue: string): AuthoritativeSchedule {
  return {
    gameCode: 'TrxWinGo_1M',
    intervalMinute: 1,
    state: 1,
    previous: { issueNumber: '20261206103010920', startTime: 1000, endTime: 2000 },
    current: { issueNumber: currentIssue, startTime: 2000, endTime: 3000 },
    next: { issueNumber: '20261206103010922', startTime: 3000, endTime: 4000 },
    fetchedAtMs: 2500,
  };
}

function makeNotif(
  eventType: NotificationRecord['eventType'],
  periodId: string,
): NotificationRecord {
  return {
    id: 42,
    periodId,
    eventType,
    title: `Period ID: ${periodId.slice(-3)}`,
    subtitle: eventType,
    predicted: eventType === 'WIN' ? 'BIG' : eventType === 'LOSS' ? 'SMALL' : null,
    actual: eventType === 'WIN' || eventType === 'LOSS' ? 'BIG' : null,
    actualNumber: eventType === 'WIN' || eventType === 'LOSS' ? 8 : null,
    verificationStatus: 'OFFICIAL_SETTLED',
    acknowledged: false,
    createdAtMs: 1796568000000,
  };
}

test('resolveDynamicIslandView enforces exact 3000ms verified hold and zero green checkmarks during pending states', () => {
  assert.equal(VERIFIED_RESULT_DISPLAY_MS, 3000);
  assert.equal(formatPeriodLast3('20261206103010921'), '921');
  assert.equal(formatPeriodLast3(null), '---');

  // Compact pending state during active countdown
  const compact = resolveDynamicIslandView(null, '20261206103010921', 25);
  assert.equal(compact.mode, 'COMPACT_PENDING');
  assert.equal(compact.isExpanded, false);
  assert.equal(compact.showGreenCheckmark, false);
  assert.equal(compact.primaryLine, 'Period ID: 921');
  assert.equal(compact.secondaryLine, 'RESULT PENDING');

  // Expanded pending when timer reaches 00:00 waiting for settlement
  const zeroExpanded = resolveDynamicIslandView(null, '20261206103010921', 0);
  assert.equal(zeroExpanded.mode, 'EXPANDED_PENDING');
  assert.equal(zeroExpanded.isExpanded, true);
  assert.equal(zeroExpanded.showGreenCheckmark, false);
  assert.equal(zeroExpanded.autoDismissMs, null);

  // Explicit RESULT_PENDING notification never shows green checkmark
  const pendingNotif = resolveDynamicIslandView(
    makeNotif('RESULT_PENDING', '20261206103010921'),
    '20261206103010921',
    10,
  );
  assert.equal(pendingNotif.mode, 'EXPANDED_PENDING');
  assert.equal(pendingNotif.showGreenCheckmark, false);
  assert.equal(pendingNotif.secondaryLine, 'RESULT PENDING');

  // Verified WIN shows green checkmark and holds for exact 3000ms
  const winView = resolveDynamicIslandView(
    makeNotif('WIN', '20261206103010920'),
    '20261206103010921',
    55,
  );
  assert.equal(winView.mode, 'EXPANDED_WIN');
  assert.equal(winView.primaryLine, 'Period ID: 920');
  assert.equal(winView.secondaryLine, 'WIN');
  assert.equal(winView.showGreenCheckmark, true);
  assert.equal(winView.autoDismissMs, 3000);

  // Verified LOSS shows no green checkmark and holds for exact 3000ms
  const lossView = resolveDynamicIslandView(
    makeNotif('LOSS', '20261206103010920'),
    '20261206103010921',
    55,
  );
  assert.equal(lossView.mode, 'EXPANDED_LOSS');
  assert.equal(lossView.primaryLine, 'Period ID: 920');
  assert.equal(lossView.secondaryLine, 'LOSS');
  assert.equal(lossView.showGreenCheckmark, false);
  assert.equal(lossView.autoDismissMs, 3000);
});

test('resolvePredictionState transitions deterministically across lifecycle states without inventing predictions', () => {
  const schedule = makeSchedule('20261206103010921');

  const engineErr = resolvePredictionState({
    schedule: null,
    countdownSeconds: 0,
    connectionState: 'DISCONNECTED',
    engineStatus: 'AWAITING_ORIGINAL_SPEC',
    analysisSampleSize: 0,
    activePatternCount: 0,
    analysisTimestampMs: null,
    persistedPrediction: null,
    matchingSettledResult: null,
  });
  assert.equal(engineErr.status, 'ENGINE ERROR');
  assert.equal(engineErr.predicted, null);

  const analyzing = resolvePredictionState({
    schedule,
    countdownSeconds: 45,
    connectionState: 'LIVE',
    engineStatus: 'AWAITING_ORIGINAL_SPEC',
    analysisSampleSize: 0,
    activePatternCount: 0,
    analysisTimestampMs: null,
    persistedPrediction: null,
    matchingSettledResult: null,
  });
  assert.equal(analyzing.status, 'ANALYZING');
  assert.equal(analyzing.predicted, null);

  const insufficient = resolvePredictionState({
    schedule,
    countdownSeconds: 32,
    connectionState: 'LIVE',
    engineStatus: 'AWAITING_ORIGINAL_SPEC',
    analysisSampleSize: 48,
    activePatternCount: 2,
    analysisTimestampMs: 1796568000000,
    persistedPrediction: null,
    matchingSettledResult: null,
  });
  assert.equal(insufficient.status, 'INSUFFICIENT DATA');
  assert.equal(insufficient.periodId, '20261206103010921');
  assert.equal(insufficient.predicted, null);
  assert.equal(insufficient.verifiedSampleSize, 48);
  assert.equal(insufficient.activePatternCount, 2);

  const locked = resolvePredictionState({
    schedule,
    countdownSeconds: 8,
    connectionState: 'LIVE',
    engineStatus: 'READY',
    analysisSampleSize: 48,
    activePatternCount: 2,
    analysisTimestampMs: 1796568000000,
    persistedPrediction: {
      periodId: '20261206103010921',
      predictionValue: 'BIG',
      calculationVersion: 'v1',
      status: 'LOCKED',
      lockedAt: 1796568050000,
    },
    matchingSettledResult: null,
  });
  assert.equal(locked.status, 'LOCKED');
  assert.equal(locked.predicted, 'BIG');

  const settled: SettledResultRecord = {
    issueNumber: '20261206103010921',
    number: 7,
    classification: 'BIG',
    color: 'green',
    premium: '7',
    sumValue: 7,
    blockNumber: 88631921,
    blockId: '000000000548abc',
    blockTimestamp: 1796568060000,
    verificationStatus: 'OFFICIAL_SETTLED',
    settledAtMs: 1796568060000,
  };
  const verified = resolvePredictionState({
    schedule,
    countdownSeconds: 0,
    connectionState: 'LIVE',
    engineStatus: 'READY',
    analysisSampleSize: 49,
    activePatternCount: 1,
    analysisTimestampMs: 1796568060000,
    persistedPrediction: {
      periodId: '20261206103010921',
      predictionValue: 'BIG',
      calculationVersion: 'v1',
      status: 'WIN',
      lockedAt: 1796568050000,
    },
    matchingSettledResult: settled,
  });
  assert.equal(verified.status, 'VERIFIED');
  assert.equal(verified.predictionOutcome, 'WIN');
  assert.equal(verified.actualOutcome, 'BIG');
});
