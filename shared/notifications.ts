import type { NotificationRecord } from './types.ts';

export const VERIFIED_RESULT_DISPLAY_MS = 3000;

export type IslandVisualMode =
  | 'COMPACT_PENDING'
  | 'EXPANDED_PENDING'
  | 'EXPANDED_WIN'
  | 'EXPANDED_LOSS'
  | 'EXPANDED_VERIFICATION_ERROR';

export interface IslandViewModel {
  mode: IslandVisualMode;
  periodLast3: string;
  primaryLine: string;
  secondaryLine: string;
  isExpanded: boolean;
  showGreenCheckmark: boolean;
  autoDismissMs: number | null;
}

export function formatPeriodLast3(periodId: string | null | undefined): string {
  if (!periodId || periodId.trim().length === 0) return '---';
  const clean = periodId.trim();
  const last3 = clean.slice(-3);
  return last3.padStart(3, '0');
}

/**
 * Resolves exact visual state for the top-center floating result notification.
 * Strictly guarantees green checkmark is shown ONLY after verified WIN outcome,
 * never during RESULT PENDING or unverified states.
 */
export function resolveDynamicIslandView(
  notification: NotificationRecord | null,
  currentIssue: string | null,
  countdownSeconds: number,
): IslandViewModel {
  if (notification) {
    const periodLast3 = formatPeriodLast3(notification.periodId);

    if (notification.eventType === 'WIN') {
      return {
        mode: 'EXPANDED_WIN',
        periodLast3,
        primaryLine: `Period ID: ${periodLast3}`,
        secondaryLine: 'WIN',
        isExpanded: true,
        showGreenCheckmark: true,
        autoDismissMs: VERIFIED_RESULT_DISPLAY_MS,
      };
    }

    if (notification.eventType === 'LOSS') {
      return {
        mode: 'EXPANDED_LOSS',
        periodLast3,
        primaryLine: `Period ID: ${periodLast3}`,
        secondaryLine: 'LOSS',
        isExpanded: true,
        showGreenCheckmark: false,
        autoDismissMs: VERIFIED_RESULT_DISPLAY_MS,
      };
    }

    if (notification.eventType === 'RESULT_PENDING') {
      return {
        mode: 'EXPANDED_PENDING',
        periodLast3,
        primaryLine: `Period ID: ${periodLast3}`,
        secondaryLine: 'RESULT PENDING',
        isExpanded: true,
        showGreenCheckmark: false,
        autoDismissMs: null,
      };
    }

    if (notification.eventType === 'API_DISCONNECTED') {
      return {
        mode: 'EXPANDED_VERIFICATION_ERROR',
        periodLast3,
        primaryLine: `Period ID: ${periodLast3}`,
        secondaryLine: 'VERIFICATION PENDING',
        isExpanded: true,
        showGreenCheckmark: false,
        autoDismissMs: VERIFIED_RESULT_DISPLAY_MS,
      };
    }

    // API_RECOVERED or RESULT_VERIFIED without a locked prediction:
    // keep neutral pending/recovery display, NEVER show green WIN checkmark.
    return {
      mode: 'EXPANDED_VERIFICATION_ERROR',
      periodLast3,
      primaryLine: `Period ID: ${periodLast3}`,
      secondaryLine:
        notification.eventType === 'API_RECOVERED' ? 'SYNC RECOVERED' : 'RESULT PENDING',
      isExpanded: true,
      showGreenCheckmark: false,
      autoDismissMs: VERIFIED_RESULT_DISPLAY_MS,
    };
  }

  const activeLast3 = formatPeriodLast3(currentIssue);

  // When active window closes (00:00) and settlement is pending, expand into clean RESULT PENDING state
  if (currentIssue && countdownSeconds <= 0) {
    return {
      mode: 'EXPANDED_PENDING',
      periodLast3: activeLast3,
      primaryLine: `Period ID: ${activeLast3}`,
      secondaryLine: 'RESULT PENDING',
      isExpanded: true,
      showGreenCheckmark: false,
      autoDismissMs: null,
    };
  }

  return {
    mode: 'COMPACT_PENDING',
    periodLast3: activeLast3,
    primaryLine: `Period ID: ${activeLast3}`,
    secondaryLine: 'RESULT PENDING',
    isExpanded: false,
    showGreenCheckmark: false,
    autoDismissMs: null,
  };
}
