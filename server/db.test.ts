import test from 'node:test';
import assert from 'node:assert/strict';
import { TrxDatabase } from './db.ts';
import type { AuthoritativeSchedule, SettledResultRecord } from '../shared/types.ts';

function makeRecord(issueNumber: string, num: number, blockNumber: number): SettledResultRecord {
  return {
    issueNumber,
    number: num,
    classification: num >= 5 ? 'BIG' : 'SMALL',
    color: num % 2 === 0 ? 'red' : 'green',
    premium: String(num),
    sumValue: num,
    blockNumber,
    blockId: `000000000548${blockNumber.toString(16).padStart(8, '0')}`,
    blockTimestamp: 1796568000000 + blockNumber,
    verificationStatus: 'OFFICIAL_SETTLED',
    settledAtMs: 1796568000000 + blockNumber,
  };
}

test('TrxDatabase persists settled records idempotently without duplicates and paginates accurately', () => {
  const db = new TrxDatabase(':memory:');
  try {
    const schedule: AuthoritativeSchedule = {
      gameCode: 'TrxWinGo_1M',
      intervalMinute: 1,
      state: 1,
      previous: { issueNumber: '20261206103010035', startTime: 1000, endTime: 2000 },
      current: { issueNumber: '20261206103010036', startTime: 2000, endTime: 3000 },
      next: { issueNumber: '20261206103010037', startTime: 3000, endTime: 4000 },
      fetchedAtMs: 2500,
    };
    db.upsertSchedulePeriods(schedule);

    const batch: SettledResultRecord[] = [];
    for (let i = 1; i <= 35; i++) {
      const issue = `2026120610301${String(i).padStart(4, '0')}`;
      batch.push(makeRecord(issue, i % 10, 88631000 + i));
    }

    const firstInsert = db.upsertSettledResults(batch, 1796568055000);
    assert.equal(firstInsert, 35);

    // Re-inserting duplicate records must insert 0 new rows
    const duplicateInsert = db.upsertSettledResults(batch, 1796568055000);
    assert.equal(duplicateInsert, 0);
    assert.equal(db.getTotalResultCount(), 35);

    // Default 30 per page pagination
    const page1 = db.getHistoryPage({ page: 1, pageSize: 30 });
    assert.equal(page1.records.length, 30);
    assert.equal(page1.totalCount, 35);
    assert.equal(page1.totalPages, 2);
    assert.equal(page1.records[0].issueNumber, '20261206103010035');

    const page2 = db.getHistoryPage({ page: 2, pageSize: 30 });
    assert.equal(page2.records.length, 5);
    assert.equal(page2.records[4].issueNumber, '20261206103010001');

    // Classification filtering & search
    const onlyBig = db.getHistoryPage({ page: 1, pageSize: 30, classification: 'BIG' });
    assert.ok(onlyBig.records.every((r) => r.classification === 'BIG'));

    const searchMatch = db.getHistoryPage({ page: 1, pageSize: 30, search: '88631035' });
    assert.equal(searchMatch.totalCount, 1);
    assert.equal(searchMatch.records[0].issueNumber, '20261206103010035');

    // Chronological chart retrieval
    const recent10 = db.getRecentSettledRecords(10);
    assert.equal(recent10.length, 10);
    assert.equal(recent10[0].issueNumber, '20261206103010026');
    assert.equal(recent10[9].issueNumber, '20261206103010035');

    // TRON block enrichment & transaction ID persistence
    const unenriched = db.getUnenrichedBlocks(2);
    assert.equal(unenriched.length, 2);
    db.saveTronBlockVerification({
      blockNumber: 88631035,
      fullBlockId: '000000000548000000000000000000000000000000000000000000000548681f',
      blockTimestamp: 1796568035000,
      periodId: '20261206103010035',
      txCount: 2,
      txIds: ['tx_abc_1', 'tx_abc_2'],
      matchingStatus: 'EXACT_FULL_MATCH',
    });
    const tracked = db.getTrackedTronBlocks(1);
    assert.equal(tracked[0].blockNumber, 88631035);
    assert.equal(tracked[0].matchingStatus, 'EXACT_FULL_MATCH');
    assert.equal(tracked[0].txCount, 2);
    assert.deepEqual(tracked[0].sampleTxIds, ['tx_abc_1', 'tx_abc_2']);

    // Duplicate-proof notification logs
    const firstNotif = db.recordNotificationOnce({
      periodId: '20261206103010035',
      eventType: 'RESULT_VERIFIED',
      title: 'RESULT VERIFIED',
      subtitle: 'Period settled',
      predicted: null,
      actual: 'BIG',
      actualNumber: 5,
      verificationStatus: 'OFFICIAL_SETTLED',
    });
    assert.ok(firstNotif);
    const duplicateNotif = db.recordNotificationOnce({
      periodId: '20261206103010035',
      eventType: 'RESULT_VERIFIED',
      title: 'RESULT VERIFIED',
      subtitle: 'Period settled',
      predicted: null,
      actual: 'BIG',
      actualNumber: 5,
      verificationStatus: 'OFFICIAL_SETTLED',
    });
    assert.equal(duplicateNotif, null);
    assert.equal(db.getUnacknowledgedNotifications(10).length, 1);
    assert.equal(db.acknowledgeNotification(firstNotif.id), true);
    assert.equal(db.getUnacknowledgedNotifications(10).length, 0);
  } finally {
    db.close();
  }
});

test('TrxDatabase evaluates persisted predictions against exact settled periodId and prevents WIN/LOSS notification replay', () => {
  const db = new TrxDatabase(':memory:');
  try {
    // Verify missing prediction returns null without fabricating entries
    assert.equal(db.getPredictionForPeriod('TrxWinGo_1M', '20261206103010991'), null);
    assert.equal(db.settlePredictionIfPending('TrxWinGo_1M', '20261206103010991', 'BIG'), null);

    // Seed isolated in-memory test rows into private test DB
    (db as unknown as { db: { prepare: (sql: string) => { run: (...args: unknown[]) => unknown } } }).db
      .prepare(`
        INSERT INTO predictions (game_mode, period_id, prediction_value, calculation_version, status, created_at, locked_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run('TrxWinGo_1M', '20261206103010991', 'BIG', 'test-spec', 'LOCKED', 1000, 2000);

    (db as unknown as { db: { prepare: (sql: string) => { run: (...args: unknown[]) => unknown } } }).db
      .prepare(`
        INSERT INTO predictions (game_mode, period_id, prediction_value, calculation_version, status, created_at, locked_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run('TrxWinGo_1M', '20261206103010992', 'BIG', 'test-spec', 'LOCKED', 1000, 2000);

    db.upsertSettledResults(
      [makeRecord('20261206103010991', 8, 88631991), makeRecord('20261206103010992', 2, 88631992)],
      1796568055000,
    );

    const exact = db.getResultByIssueNumber('20261206103010991');
    assert.equal(exact?.classification, 'BIG');

    const winEval = db.settlePredictionIfPending('TrxWinGo_1M', '20261206103010991', 'BIG');
    assert.deepEqual(winEval, { predictionValue: 'BIG', status: 'WIN' });
    assert.equal(db.getPredictionForPeriod('TrxWinGo_1M', '20261206103010991')?.status, 'WIN');

    const lossEval = db.settlePredictionIfPending('TrxWinGo_1M', '20261206103010992', 'SMALL');
    assert.deepEqual(lossEval, { predictionValue: 'BIG', status: 'LOSS' });
    assert.equal(db.getPredictionForPeriod('TrxWinGo_1M', '20261206103010992')?.status, 'LOSS');

    const winNotif = db.recordNotificationOnce({
      periodId: '20261206103010991',
      eventType: 'WIN',
      title: 'Period ID: 991',
      subtitle: 'WIN',
      predicted: 'BIG',
      actual: 'BIG',
      actualNumber: 8,
      verificationStatus: 'OFFICIAL_SETTLED',
    });
    assert.ok(winNotif);
    assert.equal(db.acknowledgeNotification(winNotif.id), true);
    assert.equal(db.getUnacknowledgedNotifications(10).length, 0);
  } finally {
    db.close();
  }
});
