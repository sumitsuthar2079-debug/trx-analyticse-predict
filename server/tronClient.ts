import type { BlockMatchingStatus } from '../shared/types.ts';

export const TRONGRID_GET_BLOCK_BY_NUM_URL =
  'https://api.trongrid.io/wallet/getblockbynum';

const TRON_TIMEOUT_MS = 6000;

export interface TronMainnetBlockData {
  blockNumber: number;
  fullBlockId: string;
  blockTimestamp: number;
  txCount: number;
  txIds: string[];
  latencyMs: number;
}

/**
 * Documented TRON Mainnet block collector via TronGrid `/wallet/getblockbynum`.
 * Kept strictly separate from period-to-block mapping or prediction logic.
 */
export async function fetchTronBlockByNumber(
  blockNumber: number,
): Promise<TronMainnetBlockData> {
  if (!Number.isInteger(blockNumber) || blockNumber <= 0) {
    throw new Error(`Invalid TRON block number: ${blockNumber}`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TRON_TIMEOUT_MS);
  const startedAt = Date.now();

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    const apiKey = process.env.TRONGRID_API_KEY?.trim();
    if (apiKey) {
      headers['TRON-PRO-API-KEY'] = apiKey;
    }

    const res = await fetch(TRONGRID_GET_BLOCK_BY_NUM_URL, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify({ num: blockNumber }),
    });

    const latencyMs = Date.now() - startedAt;
    if (res.status === 429) {
      throw new Error('TRON Mainnet rate limit (HTTP 429)');
    }
    if (!res.ok) {
      throw new Error(`TRON Mainnet HTTP ${res.status} ${res.statusText}`);
    }

    const payload = (await res.json()) as Record<string, unknown>;
    const fullBlockId =
      typeof payload.blockID === 'string' ? payload.blockID.trim() : '';
    const header = payload.block_header as
      | { raw_data?: { number?: unknown; timestamp?: unknown } }
      | undefined;
    const rawNum = Number(header?.raw_data?.number);
    const rawTs = Number(header?.raw_data?.timestamp);

    if (!fullBlockId || !Number.isFinite(rawNum) || rawNum !== blockNumber) {
      throw new Error(`TRON Mainnet returned incomplete or mismatched block for #${blockNumber}`);
    }

    const txs = Array.isArray(payload.transactions) ? payload.transactions : [];
    const txIds: string[] = [];
    for (const tx of txs) {
      if (tx && typeof tx === 'object') {
        const txID = (tx as Record<string, unknown>).txID;
        if (typeof txID === 'string' && txID.trim().length > 0) {
          txIds.push(txID.trim());
        }
      }
      if (txIds.length >= 40) break;
    }

    return {
      blockNumber: rawNum,
      fullBlockId,
      blockTimestamp: Number.isFinite(rawTs) ? rawTs : 0,
      txCount: txs.length,
      txIds,
      latencyMs,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Compares official settled block metadata against TRON Mainnet block data.
 * Prefers exact block number and full 64-char block ID; labels shortened suffix matches
 * explicitly as PARTIAL_SUFFIX_MATCH.
 */
export function compareOfficialAndTronBlock(
  officialBlockNumber: number,
  officialBlockId: string,
  tronBlock: Pick<TronMainnetBlockData, 'blockNumber' | 'fullBlockId'> | null,
): BlockMatchingStatus {
  if (!tronBlock) {
    return 'PENDING_TRON_CHECK';
  }
  const cleanOfficial = officialBlockId.trim().toLowerCase();
  const cleanTron = tronBlock.fullBlockId.trim().toLowerCase();

  if (tronBlock.blockNumber === officialBlockNumber && cleanOfficial === cleanTron) {
    return 'EXACT_FULL_MATCH';
  }

  if (
    tronBlock.blockNumber === officialBlockNumber &&
    cleanOfficial.length > 0 &&
    cleanOfficial.length < cleanTron.length &&
    cleanTron.endsWith(cleanOfficial)
  ) {
    return 'PARTIAL_SUFFIX_MATCH';
  }

  return 'MISMATCH';
}
