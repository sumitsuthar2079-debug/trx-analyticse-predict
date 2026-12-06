import type { EnginePlaceholderStatus, SettledResultRecord } from '../../shared/types.ts';

/**
 * UNTOUCHED INTEGRATION PLACEHOLDER: Pattern Engine
 *
 * Per critical preservation rules, no pattern formulas, weights, thresholds,
 * sequence rules, or prediction deadlines have been invented here.
 * Replace or wire this adapter once the original calculation specification
 * and historical regression fixtures are provided.
 */
export const PATTERN_ENGINE_PLACEHOLDER: EnginePlaceholderStatus = {
  moduleId: 'pattern-engine',
  name: 'Pattern & Prediction Engine',
  status: 'AWAITING_ORIGINAL_SPEC',
  message:
    'Preserved as an untouched integration placeholder. Original pattern weights, sequence rules, thresholds, and lock deadline will be wired without modification once provided.',
  preservedUntouched: true,
};

export interface PatternEngineOutput {
  status: 'AWAITING_ORIGINAL_SPEC';
  periodId: string;
  prediction: null;
  calculationVersion: null;
}

export function evaluatePatternEnginePlaceholder(
  periodId: string,
  _verifiedHistory: SettledResultRecord[],
): PatternEngineOutput {
  return {
    status: 'AWAITING_ORIGINAL_SPEC',
    periodId,
    prediction: null,
    calculationVersion: null,
  };
}
