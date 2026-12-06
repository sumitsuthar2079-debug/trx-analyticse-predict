import type {
  HighWeightedAnalysisPayload,
  PrimaryClassification,
  RawPatternObservation,
  SettledResultRecord,
} from './types.ts';

interface PatternMatcherDef {
  patternId: string;
  patternName: string;
  sequenceLabel: string;
  suffix: PrimaryClassification[];
}

const OBSERVED_PATTERNS: PatternMatcherDef[] = [
  {
    patternId: '3S',
    patternName: '3 Consecutive SMALL',
    sequenceLabel: 'S · S · S',
    suffix: ['SMALL', 'SMALL', 'SMALL'],
  },
  {
    patternId: '3B',
    patternName: '3 Consecutive BIG',
    sequenceLabel: 'B · B · B',
    suffix: ['BIG', 'BIG', 'BIG'],
  },
  {
    patternId: '2S',
    patternName: '2 Consecutive SMALL',
    sequenceLabel: 'S · S',
    suffix: ['SMALL', 'SMALL'],
  },
  {
    patternId: '2B',
    patternName: '2 Consecutive BIG',
    sequenceLabel: 'B · B',
    suffix: ['BIG', 'BIG'],
  },
  {
    patternId: 'SBSB',
    patternName: 'S-B-S-B Zigzag',
    sequenceLabel: 'S · B · S · B',
    suffix: ['SMALL', 'BIG', 'SMALL', 'BIG'],
  },
  {
    patternId: 'BSBS',
    patternName: 'B-S-B-S Zigzag',
    sequenceLabel: 'B · S · B · S',
    suffix: ['BIG', 'SMALL', 'BIG', 'SMALL'],
  },
];

function endsWithSequence(
  seq: PrimaryClassification[],
  endIndexInclusive: number,
  suffix: PrimaryClassification[],
): boolean {
  if (endIndexInclusive + 1 < suffix.length) return false;
  const start = endIndexInclusive - suffix.length + 1;
  for (let i = 0; i < suffix.length; i++) {
    if (seq[start + i] !== suffix[i]) return false;
  }
  return true;
}

/**
 * Computes factual descriptive pattern observations strictly from verified chronological records.
 * Keeps raw frequency observations separate from weighted aggregation.
 * Never invents arbitrary weights, thresholds, or predictions.
 */
export function computeRawPatternObservations(
  recordsInput: SettledResultRecord[],
): RawPatternObservation[] {
  const chronological = [...recordsInput].sort((a, b) =>
    a.issueNumber < b.issueNumber ? -1 : a.issueNumber > b.issueNumber ? 1 : 0,
  );
  const seq = chronological.map((r) => r.classification);
  const n = seq.length;

  return OBSERVED_PATTERNS.map((pat) => {
    let occurrenceCount = 0;
    let followingBigCount = 0;
    let followingSmallCount = 0;

    // Only count completed follow-up outcomes (strictly i < n - 1, no future leakage)
    for (let i = pat.suffix.length - 1; i < n; i++) {
      if (endsWithSequence(seq, i, pat.suffix)) {
        occurrenceCount++;
        if (i + 1 < n) {
          if (seq[i + 1] === 'BIG') followingBigCount++;
          else followingSmallCount++;
        }
      }
    }

    const sampleSize = followingBigCount + followingSmallCount;
    const followingBigPct =
      sampleSize > 0 ? Number(((followingBigCount / sampleSize) * 100).toFixed(1)) : 0;
    const followingSmallPct =
      sampleSize > 0 ? Number(((followingSmallCount / sampleSize) * 100).toFixed(1)) : 0;

    const currentlyActive = n >= pat.suffix.length && endsWithSequence(seq, n - 1, pat.suffix);

    return {
      patternId: pat.patternId,
      patternName: pat.patternName,
      sequenceLabel: pat.sequenceLabel,
      occurrenceCount,
      followingBigCount,
      followingSmallCount,
      followingBigPct,
      followingSmallPct,
      sampleSize,
      currentlyActive,
    };
  });
}

/**
 * High-Weighted Analysis wrapper.
 * Raw factual observations are computed from verified history, while weighted scores
 * remain explicitly unconfigured (INSUFFICIENT_DATA) until approved weights and
 * lock deadlines are supplied.
 */
export function buildAnalysisPayload(
  recordsInput: SettledResultRecord[],
  lastAnalyzedAtMs: number | null,
): HighWeightedAnalysisPayload {
  const observations = computeRawPatternObservations(recordsInput);
  return {
    status: 'INSUFFICIENT_DATA',
    sampleSize: recordsInput.length,
    bigWeightedScore: null,
    smallWeightedScore: null,
    confidence: null,
    lastAnalyzedAtMs,
    specMessage:
      'Raw historical pattern frequencies are measured from verified records. Weighted aggregation scores and predictions remain unconfigured until approved pattern weights, thresholds, and lock timing are provided.',
    observations,
  };
}
