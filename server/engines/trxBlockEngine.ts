import type { EnginePlaceholderStatus, SettledResultRecord } from '../../shared/types.ts';

/**
 * UNTOUCHED INTEGRATION PLACEHOLDER: TRX Blockchain Calculation Engine
 *
 * Per critical preservation rules, no block gaps, period-to-block mappings,
 * or hash matching rules have been invented or assumed here.
 * Official settled blockNumber, blockId, and blockTimestamp values from the
 * history feed are persisted verbatim in the database for future verification.
 */
export const TRX_BLOCKCHAIN_ENGINE_PLACEHOLDER: EnginePlaceholderStatus = {
  moduleId: 'trx-blockchain-engine',
  name: 'TRX Blockchain & Hash Verification Engine',
  status: 'AWAITING_ORIGINAL_SPEC',
  message:
    'Preserved as an untouched integration placeholder. Original period-to-block mapping, block gap rules, and hash matching logic will be wired without modification once provided.',
  preservedUntouched: true,
};

export interface TrxBlockVerificationOutput {
  status: 'AWAITING_ORIGINAL_SPEC';
  periodId: string;
  blockNumber: number | null;
  blockId: string | null;
  matchStatus: 'UNVERIFIED_PLACEHOLDER';
}

export function verifyTrxBlockPlaceholder(
  record: Pick<SettledResultRecord, 'issueNumber' | 'blockNumber' | 'blockId'>,
): TrxBlockVerificationOutput {
  return {
    status: 'AWAITING_ORIGINAL_SPEC',
    periodId: record.issueNumber,
    blockNumber: record.blockNumber ?? null,
    blockId: record.blockId ?? null,
    matchStatus: 'UNVERIFIED_PLACEHOLDER',
  };
}
