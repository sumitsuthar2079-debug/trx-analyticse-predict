import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAnalysisPayload, computeRawPatternObservations } from './patterns.ts';
import type { PrimaryClassification, SettledResultRecord } from './types.ts';

function makeSequenceRecords(seq: PrimaryClassification[]): SettledResultRecord[] {
  return seq.map((cls, idx) => ({
    issueNumber: `2026120610301${String(idx + 1).padStart(4, '0')}`,
    number: cls === 'BIG' ? 7 : 2,
    classification: cls,
    color: cls === 'BIG' ? 'green' : 'red',
    premium: cls === 'BIG' ? '7' : '2',
    sumValue: cls === 'BIG' ? 7 : 2,
    blockNumber: 88631000 + idx,
    blockId: `000000000548${idx.toString(16).padStart(8, '0')}`,
    blockTimestamp: 1796568000000 + idx * 60000,
    verificationStatus: 'OFFICIAL_SETTLED',
    settledAtMs: 1796568000000 + idx * 60000,
  }));
}

test('computeRawPatternObservations counts factual occurrences and conditional follow-ups without future leakage', () => {
  const records = makeSequenceRecords([
    'SMALL',
    'SMALL',
    'SMALL',
    'BIG',
    'SMALL',
    'BIG',
    'SMALL',
    'BIG',
  ]);

  const obs = computeRawPatternObservations(records);
  const pat3S = obs.find((o) => o.patternId === '3S');
  const patSBSB = obs.find((o) => o.patternId === 'SBSB');

  assert.ok(pat3S);
  assert.equal(pat3S.occurrenceCount, 1);
  assert.equal(pat3S.followingBigCount, 1);
  assert.equal(pat3S.followingSmallCount, 0);
  assert.equal(pat3S.sampleSize, 1);
  assert.equal(pat3S.currentlyActive, false);

  assert.ok(patSBSB);
  assert.equal(patSBSB.occurrenceCount, 2);
  assert.equal(patSBSB.followingSmallCount, 1);
  assert.equal(patSBSB.followingBigCount, 0);
  assert.equal(patSBSB.sampleSize, 1);
  assert.equal(patSBSB.currentlyActive, true);
});

test('buildAnalysisPayload keeps weighted scores null and status INSUFFICIENT_DATA', () => {
  const records = makeSequenceRecords(['BIG', 'BIG', 'SMALL']);
  const payload = buildAnalysisPayload(records, 1796568055000);
  assert.equal(payload.status, 'INSUFFICIENT_DATA');
  assert.equal(payload.bigWeightedScore, null);
  assert.equal(payload.smallWeightedScore, null);
  assert.equal(payload.sampleSize, 3);
});
