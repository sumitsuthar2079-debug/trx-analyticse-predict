import type {
  AuthoritativeSchedule,
  ChartAnalytics,
  DigitFrequency,
  PrimaryClassification,
  RollingRatioPoint,
  ScheduleSlot,
  SettledResultRecord,
  StreakRun,
} from './types.ts';

export const EXPECTED_GAME_CODE = 'TrxWinGo_1M';
export const EXPECTED_INTERVAL_MINUTE = 1;

/**
 * Standard TRX WinGo digit classification rule:
 * Digits 0-4 => SMALL, Digits 5-9 => BIG.
 */
export function classifyDigit(digitInput: number | string): PrimaryClassification {
  const num = typeof digitInput === 'number' ? digitInput : Number.parseInt(String(digitInput).trim(), 10);
  if (!Number.isInteger(num) || num < 0 || num > 9) {
    throw new Error(`Invalid WinGo digit: ${String(digitInput)}`);
  }
  return num >= 5 ? 'BIG' : 'SMALL';
}

function parseScheduleSlot(raw: unknown, label: string): ScheduleSlot {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`Missing schedule slot: ${label}`);
  }
  const slot = raw as Record<string, unknown>;
  const issueNumber = typeof slot.issueNumber === 'string' ? slot.issueNumber.trim() : '';
  const startTime = Number(slot.startTime);
  const endTime = Number(slot.endTime);

  if (!issueNumber) {
    throw new Error(`Invalid issueNumber in ${label}`);
  }
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) {
    throw new Error(`Invalid timestamps in ${label}`);
  }

  return {
    issueNumber,
    startTime,
    endTime,
  };
}

/**
 * Validates and parses the authoritative TrxWinGo_1M.json schedule response.
 * Rejects 30S or mismatched game codes to keep 1M data strictly isolated.
 */
export function parseScheduleResponse(
  raw: unknown,
  fetchedAtMs: number = Date.now(),
): AuthoritativeSchedule {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Schedule API payload must be an object');
  }
  const obj = raw as Record<string, unknown>;
  const gameCode = typeof obj.gameCode === 'string' ? obj.gameCode.trim() : '';
  const intervalMinute = Number(obj.intervalMinute);
  const state = Number(obj.state);

  if (gameCode !== EXPECTED_GAME_CODE) {
    throw new Error(`Unexpected gameCode "${gameCode}"; expected "${EXPECTED_GAME_CODE}"`);
  }
  if (!Number.isFinite(intervalMinute) || intervalMinute !== EXPECTED_INTERVAL_MINUTE) {
    throw new Error(`Unexpected intervalMinute "${String(obj.intervalMinute)}"; expected ${EXPECTED_INTERVAL_MINUTE}`);
  }
  if (!Number.isFinite(state)) {
    throw new Error('Missing schedule state');
  }

  const previous = parseScheduleSlot(obj.previous, 'previous');
  const current = parseScheduleSlot(obj.current, 'current');
  const next = parseScheduleSlot(obj.next, 'next');

  if (current.issueNumber === next.issueNumber) {
    throw new Error('Schedule current and next issueNumber must differ');
  }

  return {
    gameCode,
    intervalMinute,
    state,
    previous,
    current,
    next,
    fetchedAtMs,
  };
}

/**
 * Prevents older API responses from overwriting newer schedule state.
 */
export function isNewerSchedule(
  incoming: AuthoritativeSchedule,
  existing: AuthoritativeSchedule | null,
): boolean {
  if (!existing) return true;
  if (incoming.current.endTime > existing.current.endTime) return true;
  if (incoming.current.endTime < existing.current.endTime) return false;
  if (incoming.current.issueNumber > existing.current.issueNumber) return true;
  if (incoming.current.issueNumber < existing.current.issueNumber) return false;
  return incoming.fetchedAtMs >= existing.fetchedAtMs;
}

/**
 * Computes remaining countdown seconds using server-adjusted time.
 * Clamped strictly to >= 0 to prevent negative countdown values.
 */
export function computeCountdownSeconds(endTimeMs: number, referenceNowMs: number): number {
  if (!Number.isFinite(endTimeMs) || !Number.isFinite(referenceNowMs)) {
    return 0;
  }
  const diffMs = endTimeMs - referenceNowMs;
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 1000);
}

/**
 * Validates and parses GetHistoryIssuePage.json response into deduplicated settled records
 * ordered newest-first.
 */
export function parseHistoryResponse(raw: unknown): {
  records: SettledResultRecord[];
  serviceTimeMs: number | null;
} {
  if (!raw || typeof raw !== 'object') {
    throw new Error('History API payload must be an object');
  }
  const root = raw as Record<string, unknown>;
  const code = Number(root.code);
  if (code !== 0) {
    throw new Error(`History API error code: ${String(root.code)} (${String(root.msg ?? 'unknown')})`);
  }

  const serviceTimeRaw = Number(root.serviceTime);
  const serviceTimeMs = Number.isFinite(serviceTimeRaw) && serviceTimeRaw > 0 ? serviceTimeRaw : null;

  const data = root.data as Record<string, unknown> | undefined;
  const list = data && Array.isArray(data.list) ? data.list : null;
  if (!list) {
    throw new Error('History API response missing data.list array');
  }

  const seenIssues = new Set<string>();
  const records: SettledResultRecord[] = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const issueNumber = typeof row.issueNumber === 'string' ? row.issueNumber.trim() : '';
    if (!issueNumber || seenIssues.has(issueNumber)) continue;

    const digit = Number.parseInt(String(row.number ?? ''), 10);
    if (!Number.isInteger(digit) || digit < 0 || digit > 9) continue;

    const blockNumber = Number(row.blockNumber);
    const blockId = typeof row.blockId === 'string' ? row.blockId.trim() : '';
    const blockTimestamp = Number(row.blockTimestamp);

    if (!Number.isFinite(blockNumber) || !blockId || !Number.isFinite(blockTimestamp)) {
      continue;
    }

    seenIssues.add(issueNumber);
    records.push({
      issueNumber,
      number: digit,
      classification: classifyDigit(digit),
      color: typeof row.color === 'string' ? row.color.trim() : '',
      premium: typeof row.premium === 'string' ? row.premium.trim() : String(digit),
      sumValue: Number.isFinite(Number(row.sum)) ? Number(row.sum) : digit,
      blockNumber,
      blockId,
      blockTimestamp,
      verificationStatus: 'OFFICIAL_SETTLED',
      settledAtMs: blockTimestamp,
    });
  }

  records.sort((a, b) => (a.issueNumber < b.issueNumber ? 1 : a.issueNumber > b.issueNumber ? -1 : 0));
  return { records, serviceTimeMs };
}

/**
 * Pure descriptive statistics computed strictly from verified chronological settled records.
 * Expects records sorted oldest -> newest (or sorts defensively by issueNumber ascending).
 * Does NOT compute pattern weights, predictions, or blockchain hash formulas.
 */
export function computeChartMetrics(recordsInput: SettledResultRecord[]): ChartAnalytics {
  const chronological = [...recordsInput].sort((a, b) =>
    a.issueNumber < b.issueNumber ? -1 : a.issueNumber > b.issueNumber ? 1 : 0,
  );

  const sampleSize = chronological.length;
  if (sampleSize === 0) {
    return {
      sampleSize: 0,
      bigCount: 0,
      smallCount: 0,
      bigPercentage: 0,
      smallPercentage: 0,
      currentStreak: { classification: null, length: 0 },
      longestBigStreak: 0,
      longestSmallStreak: 0,
      alternationCount: 0,
      alternationRatePct: 0,
      continuityCount: 0,
      continuityRatePct: 0,
      sequence: [],
      rollingTrend: [],
      streakDistribution: [],
      digitDistribution: Array.from({ length: 10 }, (_, digit) => ({
        digit,
        classification: classifyDigit(digit),
        count: 0,
        percentage: 0,
      })),
    };
  }

  let bigCount = 0;
  let smallCount = 0;
  const digitCounts = new Array<number>(10).fill(0);

  const runs: StreakRun[] = [];
  let activeRun: StreakRun | null = null;
  let alternationCount = 0;
  let continuityCount = 0;

  for (let i = 0; i < chronological.length; i++) {
    const rec = chronological[i];
    if (rec.classification === 'BIG') {
      bigCount++;
    } else {
      smallCount++;
    }
    digitCounts[rec.number]++;

    if (i > 0) {
      if (chronological[i - 1].classification === rec.classification) {
        continuityCount++;
      } else {
        alternationCount++;
      }
    }

    if (!activeRun || activeRun.classification !== rec.classification) {
      if (activeRun) runs.push(activeRun);
      activeRun = {
        classification: rec.classification,
        length: 1,
        startIssue: rec.issueNumber,
        endIssue: rec.issueNumber,
      };
    } else {
      activeRun.length++;
      activeRun.endIssue = rec.issueNumber;
    }
  }
  if (activeRun) runs.push(activeRun);

  let longestBigStreak = 0;
  let longestSmallStreak = 0;
  const streakMap = new Map<number, { bigRuns: number; smallRuns: number }>();

  for (const run of runs) {
    if (run.classification === 'BIG') {
      if (run.length > longestBigStreak) longestBigStreak = run.length;
    } else {
      if (run.length > longestSmallStreak) longestSmallStreak = run.length;
    }
    const bucket = streakMap.get(run.length) ?? { bigRuns: 0, smallRuns: 0 };
    if (run.classification === 'BIG') bucket.bigRuns++;
    else bucket.smallRuns++;
    streakMap.set(run.length, bucket);
  }

  const streakDistribution = Array.from(streakMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([length, counts]) => ({
      length,
      bigRuns: counts.bigRuns,
      smallRuns: counts.smallRuns,
    }));

  const lastRun = runs[runs.length - 1];
  const transitions = Math.max(0, sampleSize - 1);

  const sequence = chronological.map((r) => ({
    issueNumber: r.issueNumber,
    shortPeriod: r.issueNumber.slice(-4),
    number: r.number,
    classification: r.classification,
    color: r.color,
    blockNumber: r.blockNumber,
    blockTimestamp: r.blockTimestamp,
  }));

  const rollingTrend: RollingRatioPoint[] = chronological.map((r, idx) => {
    const slice5 = chronological.slice(Math.max(0, idx - 4), idx + 1);
    const slice10 = chronological.slice(Math.max(0, idx - 9), idx + 1);
    const big5 = slice5.filter((x) => x.classification === 'BIG').length;
    const big10 = slice10.filter((x) => x.classification === 'BIG').length;
    return {
      issueNumber: r.issueNumber,
      shortPeriod: r.issueNumber.slice(-4),
      rolling5BigPct: Number(((big5 / slice5.length) * 100).toFixed(1)),
      rolling10BigPct: Number(((big10 / slice10.length) * 100).toFixed(1)),
    };
  });

  const digitDistribution: DigitFrequency[] = digitCounts.map((count, digit) => ({
    digit,
    classification: classifyDigit(digit),
    count,
    percentage: Number(((count / sampleSize) * 100).toFixed(1)),
  }));

  return {
    sampleSize,
    bigCount,
    smallCount,
    bigPercentage: Number(((bigCount / sampleSize) * 100).toFixed(1)),
    smallPercentage: Number(((smallCount / sampleSize) * 100).toFixed(1)),
    currentStreak: {
      classification: lastRun.classification,
      length: lastRun.length,
    },
    longestBigStreak,
    longestSmallStreak,
    alternationCount,
    alternationRatePct: transitions > 0 ? Number(((alternationCount / transitions) * 100).toFixed(1)) : 0,
    continuityCount,
    continuityRatePct: transitions > 0 ? Number(((continuityCount / transitions) * 100).toFixed(1)) : 0,
    sequence,
    rollingTrend,
    streakDistribution,
    digitDistribution,
  };
}
