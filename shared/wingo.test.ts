import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyDigit,
  computeChartMetrics,
  computeCountdownSeconds,
  isNewerSchedule,
  parseHistoryResponse,
  parseScheduleResponse,
} from './wingo.ts';

test('classifyDigit classifies 0-4 as SMALL and 5-9 as BIG', () => {
  for (let d = 0; d <= 4; d++) {
    assert.equal(classifyDigit(d), 'SMALL');
    assert.equal(classifyDigit(String(d)), 'SMALL');
  }
  for (let d = 5; d <= 9; d++) {
    assert.equal(classifyDigit(d), 'BIG');
    assert.equal(classifyDigit(String(d)), 'BIG');
  }
  assert.throws(() => classifyDigit(10));
  assert.throws(() => classifyDigit(-1));
  assert.throws(() => classifyDigit('abc'));
});

test('parseScheduleResponse parses valid TrxWinGo_1M payload and rejects 30S', () => {
  const validPayload = {
    gameCode: 'TrxWinGo_1M',
    intervalMinute: 1.0,
    state: 1,
    previous: {
      issueNumber: '20261206103010881',
      startTime: 1796568000000,
      endTime: 1796568060000,
    },
    current: {
      issueNumber: '20261206103010882',
      startTime: 1796568060000,
      endTime: 1796568120000,
    },
    next: {
      issueNumber: '20261206103010883',
      startTime: 1796568120000,
      endTime: 1796568180000,
    },
  };

  const parsed = parseScheduleResponse(validPayload, 1796568090000);
  assert.equal(parsed.gameCode, 'TrxWinGo_1M');
  assert.equal(parsed.current.issueNumber, '20261206103010882');
  assert.equal(parsed.previous.issueNumber, '20261206103010881');
  assert.equal(parsed.next.issueNumber, '20261206103010883');

  assert.throws(() =>
    parseScheduleResponse({
      ...validPayload,
      gameCode: 'TrxWinGo_30S',
      intervalMinute: 0.5,
    }),
  );
});

test('isNewerSchedule rejects stale schedule responses', () => {
  const newer = parseScheduleResponse(
    {
      gameCode: 'TrxWinGo_1M',
      intervalMinute: 1,
      state: 1,
      previous: { issueNumber: '20261206103010882', startTime: 1000, endTime: 2000 },
      current: { issueNumber: '20261206103010883', startTime: 2000, endTime: 3000 },
      next: { issueNumber: '20261206103010884', startTime: 3000, endTime: 4000 },
    },
    2500,
  );
  const older = parseScheduleResponse(
    {
      gameCode: 'TrxWinGo_1M',
      intervalMinute: 1,
      state: 1,
      previous: { issueNumber: '20261206103010881', startTime: 0, endTime: 1000 },
      current: { issueNumber: '20261206103010882', startTime: 1000, endTime: 2000 },
      next: { issueNumber: '20261206103010883', startTime: 2000, endTime: 3000 },
    },
    2600,
  );

  assert.equal(isNewerSchedule(newer, null), true);
  assert.equal(isNewerSchedule(older, newer), false);
  assert.equal(isNewerSchedule(newer, older), true);
});

test('computeCountdownSeconds synchronizes cleanly and never returns negative values', () => {
  assert.equal(computeCountdownSeconds(1796568120000, 1796568060000), 60);
  assert.equal(computeCountdownSeconds(1796568120000, 1796568119100), 1);
  assert.equal(computeCountdownSeconds(1796568120000, 1796568120000), 0);
  assert.equal(computeCountdownSeconds(1796568120000, 1796568125000), 0);
});

test('parseHistoryResponse deduplicates issueNumber and sorts newest first', () => {
  const sample = {
    code: 0,
    msg: 'Succeed',
    serviceTime: 1796568055143,
    data: {
      list: [
        {
          issueNumber: '20261206103010880',
          number: '5',
          color: 'green,violet',
          premium: '5',
          sum: 5,
          blockId: '000000000548677b60fe333fd5f0001d12c5222d0d3ada5a45d4501e66eed6a5',
          blockNumber: 88631163,
          blockTimestamp: 1796567994000,
        },
        {
          issueNumber: '20261206103010881',
          number: '3',
          color: 'green',
          premium: '3',
          sum: 3,
          blockId: '000000000548678f4df67f7fa4e2791727cccd736892890214fe05ad73e53a93',
          blockNumber: 88631183,
          blockTimestamp: 1796568054000,
        },
        {
          issueNumber: '20261206103010881',
          number: '3',
          color: 'green',
          premium: '3',
          sum: 3,
          blockId: '000000000548678f4df67f7fa4e2791727cccd736892890214fe05ad73e53a93',
          blockNumber: 88631183,
          blockTimestamp: 1796568054000,
        },
      ],
    },
  };

  const parsed = parseHistoryResponse(sample);
  assert.equal(parsed.records.length, 2);
  assert.equal(parsed.records[0].issueNumber, '20261206103010881');
  assert.equal(parsed.records[0].classification, 'SMALL');
  assert.equal(parsed.records[1].issueNumber, '20261206103010880');
  assert.equal(parsed.records[1].classification, 'BIG');
  assert.equal(parsed.serviceTimeMs, 1796568055143);
});

test('computeChartMetrics computes accurate distributions, streaks, and transitions', () => {
  const base = {
    color: 'green',
    premium: '0',
    sumValue: 0,
    blockId: 'abc',
    verificationStatus: 'OFFICIAL_SETTLED' as const,
  };
  const records = [
    { ...base, issueNumber: '1001', number: 2, classification: 'SMALL' as const, blockNumber: 1, blockTimestamp: 1000, settledAtMs: 1000 },
    { ...base, issueNumber: '1002', number: 4, classification: 'SMALL' as const, blockNumber: 2, blockTimestamp: 2000, settledAtMs: 2000 },
    { ...base, issueNumber: '1003', number: 7, classification: 'BIG' as const, blockNumber: 3, blockTimestamp: 3000, settledAtMs: 3000 },
    { ...base, issueNumber: '1004', number: 8, classification: 'BIG' as const, blockNumber: 4, blockTimestamp: 4000, settledAtMs: 4000 },
    { ...base, issueNumber: '1005', number: 9, classification: 'BIG' as const, blockNumber: 5, blockTimestamp: 5000, settledAtMs: 5000 },
  ];

  const metrics = computeChartMetrics(records);
  assert.equal(metrics.sampleSize, 5);
  assert.equal(metrics.smallCount, 2);
  assert.equal(metrics.bigCount, 3);
  assert.equal(metrics.bigPercentage, 60);
  assert.equal(metrics.smallPercentage, 40);
  assert.equal(metrics.currentStreak.classification, 'BIG');
  assert.equal(metrics.currentStreak.length, 3);
  assert.equal(metrics.longestBigStreak, 3);
  assert.equal(metrics.longestSmallStreak, 2);
  assert.equal(metrics.alternationCount, 1);
  assert.equal(metrics.continuityCount, 3);
  assert.equal(metrics.sequence[0].issueNumber, '1001');
  assert.equal(metrics.sequence[4].issueNumber, '1005');
});
