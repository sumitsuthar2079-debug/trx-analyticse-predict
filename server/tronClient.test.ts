import test from 'node:test';
import assert from 'node:assert/strict';
import { compareOfficialAndTronBlock } from './tronClient.ts';

test('compareOfficialAndTronBlock identifies exact full matches, suffix-only partial matches, and mismatches', () => {
  const fullId = '000000000548682f3d4d862155e2e6404ce377e20f27162a394843b67a4db099';

  assert.equal(
    compareOfficialAndTronBlock(88631343, fullId, {
      blockNumber: 88631343,
      fullBlockId: fullId,
    }),
    'EXACT_FULL_MATCH',
  );

  assert.equal(
    compareOfficialAndTronBlock(88631343, 'b67a4db099', {
      blockNumber: 88631343,
      fullBlockId: fullId,
    }),
    'PARTIAL_SUFFIX_MATCH',
  );

  assert.equal(
    compareOfficialAndTronBlock(88631343, '0000deadbeef', {
      blockNumber: 88631343,
      fullBlockId: fullId,
    }),
    'MISMATCH',
  );

  assert.equal(compareOfficialAndTronBlock(88631343, fullId, null), 'PENDING_TRON_CHECK');
});
