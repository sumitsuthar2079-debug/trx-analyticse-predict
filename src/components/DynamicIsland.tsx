import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { resolveDynamicIslandView } from '../../shared/notifications.ts';
import type { ConnectionState, NotificationRecord } from '../../shared/types.ts';

interface DynamicIslandProps {
  notification: NotificationRecord | null;
  currentIssue: string | null;
  countdownSeconds: number;
  connectionState: ConnectionState;
  onDismiss: (id: number) => void;
}

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DynamicIsland({
  notification,
  currentIssue,
  countdownSeconds,
  connectionState,
  onDismiss,
}: DynamicIslandProps) {
  const prefersReducedMotion = useReducedMotion();
  const view = resolveDynamicIslandView(notification, currentIssue, countdownSeconds);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const notificationId = notification?.id ?? null;
  const autoDismissMs = view.autoDismissMs;

  // Verified result (WIN / LOSS) displays for exact 3000ms then collapses & acknowledges
  useEffect(() => {
    if (notificationId === null || autoDismissMs === null) return;
    const timer = setTimeout(() => {
      onDismissRef.current(notificationId);
    }, autoDismissMs);
    return () => clearTimeout(timer);
  }, [notificationId, autoDismissMs]);

  const springTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 360, damping: 28, mass: 0.85 };

  const expandedBorderColor = (() => {
    switch (view.mode) {
      case 'EXPANDED_WIN':
        return 'rgba(36, 199, 106, 0.50)';
      case 'EXPANDED_LOSS':
        return 'rgba(232, 121, 121, 0.50)';
      case 'EXPANDED_PENDING':
      case 'EXPANDED_VERIFICATION_ERROR':
      default:
        return 'rgba(214, 184, 121, 0.36)';
    }
  })();

  const statusColorClass = (() => {
    switch (view.mode) {
      case 'EXPANDED_WIN':
        return 'text-[#24C76A]';
      case 'EXPANDED_LOSS':
        return 'text-[#E87979]';
      case 'EXPANDED_PENDING':
      case 'EXPANDED_VERIFICATION_ERROR':
      default:
        return 'text-[#D6B879]';
    }
  })();

  return (
    <div
      className="pointer-events-none sticky top-[82px] md:top-[62px] z-20 flex justify-center px-3"
      aria-live="polite"
      data-testid="dynamic-island-container"
    >
      <AnimatePresence mode="wait">
        {view.isExpanded ? (
          <motion.div
            key={`expanded-${view.mode}-${notification?.id ?? view.periodLast3}`}
            layout
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: -8 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -8 }}
            transition={springTransition}
            style={{ borderColor: expandedBorderColor }}
            className="pointer-events-auto flex w-full max-w-[336px] items-center justify-between gap-3 rounded-[28px] border bg-[#050505] px-4 py-3 text-[#FFFFFF] shadow-[0_18px_48px_rgba(0,0,0,0.82)]"
            role="status"
            data-testid="island-expanded"
            data-mode={view.mode}
          >
            <div className="flex min-w-0 items-center gap-3.5">
              {/* Left: Large white-outlined circular status icon */}
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#FFFFFF] bg-[#050505]">
                {view.mode === 'EXPANDED_WIN' && (
                  <svg
                    viewBox="0 0 28 28"
                    className="h-7 w-7"
                    fill="none"
                    aria-hidden="true"
                    data-testid="island-win-checkmark"
                  >
                    <motion.path
                      d="M6.5 14.5L11.5 19.5L21.5 8.5"
                      stroke="#24C76A"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: prefersReducedMotion ? 1 : 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: prefersReducedMotion ? 0.01 : 0.42, ease: 'easeOut' }}
                    />
                  </svg>
                )}

                {view.mode === 'EXPANDED_LOSS' && (
                  <svg
                    viewBox="0 0 28 28"
                    className="h-6 w-6"
                    fill="none"
                    aria-hidden="true"
                    data-testid="island-loss-icon"
                  >
                    <motion.path
                      d="M8.5 8.5L19.5 19.5M19.5 8.5L8.5 19.5"
                      stroke="#E87979"
                      strokeWidth="3"
                      strokeLinecap="round"
                      initial={{ pathLength: prefersReducedMotion ? 1 : 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: prefersReducedMotion ? 0.01 : 0.36, ease: 'easeOut' }}
                    />
                  </svg>
                )}

                {view.mode === 'EXPANDED_PENDING' && (
                  <svg
                    viewBox="0 0 28 28"
                    className={`h-6 w-6 ${prefersReducedMotion ? '' : 'animate-spin'}`}
                    fill="none"
                    aria-hidden="true"
                    data-testid="island-pending-icon"
                  >
                    <circle
                      cx="14"
                      cy="14"
                      r="8.5"
                      stroke="rgba(214, 184, 121, 0.25)"
                      strokeWidth="2.5"
                    />
                    <path
                      d="M14 5.5A8.5 8.5 0 0 1 22.5 14"
                      stroke="#D6B879"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                )}

                {view.mode === 'EXPANDED_VERIFICATION_ERROR' && (
                  <svg
                    viewBox="0 0 28 28"
                    className="h-6 w-6"
                    fill="none"
                    aria-hidden="true"
                    data-testid="island-error-icon"
                  >
                    <path
                      d="M14 8.5V15.5"
                      stroke="#D6B879"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <circle cx="14" cy="19.5" r="1.6" fill="#D6B879" />
                  </svg>
                )}
              </div>

              {/* Right: Period ID last 3 digits + Outcome/Pending text */}
              <div className="min-w-0">
                <p
                  data-testid="island-period-line"
                  className="truncate font-mono text-sm font-semibold tracking-tight text-[#FFFFFF] tabular-nums"
                >
                  {view.primaryLine}
                </p>
                <p
                  data-testid="island-status-line"
                  className={`mt-0.5 truncate text-xs font-bold tracking-[0.08em] uppercase ${statusColorClass}`}
                >
                  {view.secondaryLine}
                </p>
              </div>
            </div>

            {notification && (
              <button
                type="button"
                onClick={() => onDismiss(notification.id)}
                aria-label="Dismiss notification"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="compact-pending-pill"
            layout
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0.88, scale: 0.96 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
            transition={springTransition}
            data-testid="island-compact"
            data-mode={view.mode}
            className="pointer-events-auto inline-flex h-8 items-center gap-2.5 rounded-full border border-white/18 bg-[#050505] px-3.5 font-mono text-[11px] text-[#FFFFFF] shadow-[0_10px_30px_rgba(0,0,0,0.72)] tabular-nums"
          >
            {/* Compact white-outlined pending circle (no green checkmark) */}
            <span
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#FFFFFF]"
              aria-hidden="true"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connectionState === 'DISCONNECTED' || connectionState === 'ERROR'
                    ? 'bg-[#E87979]'
                    : 'bg-[#D6B879]'
                } ${prefersReducedMotion ? '' : 'animate-pulse'}`}
              />
            </span>
            <span data-testid="island-compact-period" className="font-semibold text-[#FFFFFF]">
              {view.primaryLine}
            </span>
            <span className="text-white/35" aria-hidden="true">·</span>
            <span data-testid="island-compact-status" className="text-[#D6B879] font-medium">
              {view.secondaryLine}
            </span>
            <span className="text-white/35" aria-hidden="true">·</span>
            <span className={countdownSeconds <= 5 ? 'text-[#E87979] font-semibold' : 'text-white/85'}>
              {formatSec(countdownSeconds)}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
