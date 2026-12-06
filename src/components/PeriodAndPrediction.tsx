import { AlertTriangle, Clock, ShieldCheck, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import type {
  ConnectionState,
  DashboardStatePayload,
  HighWeightedAnalysisPayload,
} from '../../shared/types.ts';

interface PeriodAndPredictionProps {
  dashboard: DashboardStatePayload | null;
  analysis?: HighWeightedAnalysisPayload | null;
  countdownSeconds: number;
  progressPercent: number;
  connectionState: ConnectionState;
  isInitialLoading: boolean;
  clientNetworkError: string | null;
  onRetrySync: () => void;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatTimestamp(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function PeriodAndPrediction({
  dashboard,
  analysis,
  countdownSeconds,
  progressPercent,
  connectionState,
  isInitialLoading,
  clientNetworkError,
  onRetrySync,
}: PeriodAndPredictionProps) {
  const schedule = dashboard?.schedule ?? null;
  const latest = dashboard?.latestResult ?? null;
  const prediction = dashboard?.prediction ?? null;
  const verifiedSampleSize =
    analysis?.sampleSize ?? prediction?.verifiedSampleSize ?? dashboard?.totalStoredRecords ?? 0;
  const activePatternCount =
    analysis?.observations.filter((obs) => obs.currentlyActive).length ??
    prediction?.activePatternCount ??
    0;
  const predictionStatus = prediction?.status ?? 'ANALYZING';
  const predictedValue = prediction?.predicted ?? null;
  const outcomeColorClass =
    predictedValue === 'BIG'
      ? 'text-[#39B98A]'
      : predictedValue === 'SMALL'
        ? 'text-[#E87979]'
        : predictionStatus === 'ENGINE ERROR'
          ? 'text-[#E87979]'
          : predictionStatus === 'ANALYZING'
            ? 'text-[#9A8CFF]'
            : 'text-[#D6B879]';
  const displayError = clientNetworkError ?? dashboard?.lastError ?? null;
  const isDegraded =
    connectionState === 'DELAYED' ||
    connectionState === 'DISCONNECTED' ||
    connectionState === 'ERROR';

  return (
    <section id="overview" aria-labelledby="overview-heading" className="space-y-4">
      {isDegraded && displayError && (
        <div
          role="status"
          className="glass-panel flex flex-col gap-3 rounded-2xl border-[#E87979]/40 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E87979]" aria-hidden="true" />
            <div className="space-y-0.5 text-sm">
              <p className="font-medium text-[#F2EDE5]">
                Connection {connectionState.toLowerCase()} — displaying last verified snapshot
              </p>
              <p className="text-xs text-[#777487]">{displayError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetrySync}
            className="min-h-[40px] shrink-0 self-start whitespace-nowrap rounded-full border border-[#D6B879]/35 bg-[#211E2B] px-4 py-2 text-xs font-medium text-[#D6B879] hover:border-[#D6B879]/65 sm:self-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6B879]"
          >
            Reconnect Now
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
        {/* Left: Current Active Period & Live Countdown */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="glass-panel flex flex-col justify-between rounded-2xl p-5 sm:p-6 lg:col-span-7"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#777487]">
              <h1 id="overview-heading" className="text-sm font-semibold text-[#F2EDE5]">
                Current Active Period
              </h1>
              <span className="font-mono tabular-nums">
                {schedule ? `${schedule.gameCode} · 60s` : 'TrxWinGo_1M · 60s'}
              </span>
            </div>

            {isInitialLoading && !schedule ? (
              <div className="mt-6 space-y-5" aria-busy="true" aria-label="Loading live period">
                <div className="h-10 w-64 animate-pulse rounded-xl bg-[#211E2B]" />
                <div className="h-2 w-full animate-pulse rounded-full bg-[#211E2B]" />
                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="h-14 animate-pulse rounded-xl bg-[#211E2B]" />
                  <div className="h-14 animate-pulse rounded-xl bg-[#211E2B]" />
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs text-[#777487]">Authoritative Issue Number</p>
                    <p
                      data-testid="current-period-id"
                      className="mt-1 truncate font-mono text-2xl font-bold tracking-tight text-[#F2EDE5] tabular-nums sm:text-3xl"
                    >
                      {schedule?.current.issueNumber ?? 'Unavailable'}
                    </p>
                    <p className="mt-1.5 font-mono text-xs text-[#777487] tabular-nums">
                      Start {formatTimestamp(schedule?.current.startTime)} · End{' '}
                      {formatTimestamp(schedule?.current.endTime)}
                    </p>
                  </div>

                  <div className="shrink-0 sm:text-right">
                    <p className="flex items-center gap-1.5 text-xs text-[#777487] sm:justify-end">
                      <Clock className="h-3.5 w-3.5 text-[#D6B879]" aria-hidden="true" />
                      <span>Countdown</span>
                    </p>
                    <p
                      data-testid="countdown-timer"
                      className={`mt-1 font-mono text-4xl font-bold tracking-tight tabular-nums sm:text-5xl ${
                        countdownSeconds <= 5 ? 'text-[#E87979]' : 'text-[#D6B879]'
                      }`}
                    >
                      {formatCountdown(countdownSeconds)}
                    </p>
                  </div>
                </div>

                {/* Period Progress Bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#111019]/80">
                  <div
                    className="h-full origin-left rounded-full bg-gradient-to-r from-[#D6B879] via-[#9A8CFF] to-[#39B98A] transition-transform duration-200"
                    style={{
                      transform: `scaleX(${Math.max(0.01, progressPercent / 100)})`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Previous / Next Period & Latest Official Outcome Strip */}
          <div className="mt-6 space-y-4 border-t border-[#D6B879]/15 pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="min-w-0">
                <p className="text-xs text-[#777487]">Previous Period</p>
                <p
                  data-testid="previous-period-id"
                  className="mt-0.5 truncate font-mono text-xs font-medium text-[#F2EDE5] tabular-nums sm:text-sm"
                >
                  {schedule?.previous.issueNumber ?? '—'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[#777487]">Next Scheduled</p>
                <p
                  data-testid="next-period-id"
                  className="mt-0.5 truncate font-mono text-xs font-medium text-[#F2EDE5] tabular-nums sm:text-sm"
                >
                  {schedule?.next.issueNumber ?? '—'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[#777487]">Last Settled Outcome</p>
                {latest ? (
                  <p className="mt-0.5 truncate font-mono text-xs font-semibold tabular-nums sm:text-sm">
                    <span className="text-[#F2EDE5]">{latest.number}</span>{' '}
                    <span className={latest.classification === 'BIG' ? 'text-[#39B98A]' : 'text-[#E87979]'}>
                      {latest.classification}
                    </span>{' '}
                    <span className="text-[#777487]">· #{latest.blockNumber.toLocaleString()}</span>
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-[#777487]">Waiting for feed</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#777487] font-mono tabular-nums">
              <span data-testid="last-sync-time">
                Last sync: {formatTimestamp(dashboard?.lastSuccessfulSyncMs)}
              </span>
              <span data-testid="stored-record-count">
                {dashboard?.totalStoredRecords ?? 0} verified records stored
              </span>
            </div>
          </div>
        </motion.div>

        {/* Right: Prediction System Panel (Beside Current Active Period) */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.05 }}
          data-testid="prediction-panel"
          className="glass-panel flex flex-col justify-between rounded-2xl p-5 sm:p-6 lg:col-span-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F2EDE5]">
                <Sparkles className="h-4 w-4 text-[#D6B879]" aria-hidden="true" />
                <span>Period Prediction</span>
              </h2>
              <span className="font-mono text-xs text-[#D6B879]" data-testid="prediction-status">
                {predictionStatus}
              </span>
            </div>

            <div className="mt-5 rounded-xl border border-[#D6B879]/15 bg-[#111019]/55 p-4">
              <div className="flex items-center justify-between gap-2 text-xs text-[#777487]">
                <span>Target Period ID</span>
                <span className="font-mono text-[#F2EDE5] tabular-nums" data-testid="prediction-period-id">
                  {prediction?.periodId ?? schedule?.current.issueNumber ?? '—'}
                </span>
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-3">
                <div>
                  <p className="text-xs text-[#777487]">
                    {predictedValue ? 'Predicted Outcome' : 'Engine State'}
                  </p>
                  <p
                    data-testid="prediction-outcome"
                    className={`mt-1 font-mono text-2xl font-bold tracking-tight ${outcomeColorClass}`}
                  >
                    {predictedValue ?? predictionStatus}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#777487]">Confidence</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#777487] tabular-nums">
                    {prediction?.confidence !== null && prediction?.confidence !== undefined
                      ? `${prediction.confidence}%`
                      : 'Awaiting Spec'}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#D6B879]/10 pt-2.5 font-mono text-[11px] text-[#A29EB3] tabular-nums">
                <span data-testid="prediction-sample-size">
                  Verified Sample: {verifiedSampleSize}
                </span>
                <span data-testid="prediction-active-patterns">
                  Active Raw Patterns: {activePatternCount}
                </span>
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-[#777487]" data-testid="prediction-reason">
                {prediction?.statusReason ??
                  'No prediction is generated without approved pattern weights, thresholds, and lock deadline rules.'}
              </p>
            </div>

            {/* BIG / SMALL Weighted Score Slots */}
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="glass-subpanel rounded-xl p-3">
                <p className="text-[#777487]">BIG Weighted Score</p>
                <p className="mt-1 font-mono text-base font-semibold text-[#39B98A] tabular-nums">
                  {prediction?.bigWeightedScore ?? 'Awaiting Weights'}
                </p>
              </div>
              <div className="glass-subpanel rounded-xl p-3">
                <p className="text-[#777487]">SMALL Weighted Score</p>
                <p className="mt-1 font-mono text-base font-semibold text-[#E87979] tabular-nums">
                  {prediction?.smallWeightedScore ?? 'Awaiting Weights'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#D6B879]/15 pt-3.5 text-xs text-[#777487]">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#9A8CFF]" aria-hidden="true" />
              <span>{prediction?.lockStatus ?? 'Awaiting Lock Deadline Spec'}</span>
            </span>
            <span className="font-mono tabular-nums">
              Analyzed: {formatTimestamp(analysis?.lastAnalyzedAtMs ?? prediction?.analysisTimestampMs)}
            </span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
